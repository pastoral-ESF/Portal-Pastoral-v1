// Servicio para generar y consultar manifiestos mínimos de puerta (`gateManifests/{token}`)
// Permite que voluntarios sin cuenta busquen por nombre/folio en puerta sin listar colecciones completas
// y sin exponer teléfonos, correos, domicilios ni datos médicos/INE.

import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';
import { randomSecureToken } from '../utils/cryptoHelpers';

const LOCAL_MANIFESTS_KEY = 'portal_pastoral_gate_manifests_v1';
// Límite conservador por documento (< 850 KB para mantenerse holgado debajo del límite 1 MB de Firestore)
const MAX_CHUNK_BYTES = 750 * 1024;

function readLocalManifests() {
  try {
    const raw = window.localStorage.getItem(LOCAL_MANIFESTS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalManifests(map) {
  try {
    window.localStorage.setItem(LOCAL_MANIFESTS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function sanitizePermitForManifest(p = {}) {
  return {
    id: p.id || '',
    permitCode: p.permitCode || '',
    studentName: p.studentName || '',
    plantel: p.plantel || '',
    gradeGroup: p.gradeGroup || '',
    mode: p.mode || '',
    retiroTransport: p.retiroTransport || '',
    approvalStatus: p.approvalStatus || 'approved',
    permanenceDates: Array.isArray(p.permanenceDates) ? p.permanenceDates : [],
    stayAtCordilleras: Boolean(p.stayAtCordilleras),
  };
}

export function sanitizeRegistrationForManifest(r = {}) {
  return {
    id: r.id || '',
    passCode: r.passCode || '',
    fullName: r.fullName || '',
    studentName: r.studentName || '',
    plantel: r.plantel || '',
    gradeGroup: r.gradeGroup || '',
    visitorType: r.visitorType || '',
    approvalStatus: r.approvalStatus || 'approved',
    allowedSessionIds: Array.isArray(r.allowedSessionIds) ? r.allowedSessionIds : [],
    allowedSessionLabels: Array.isArray(r.allowedSessionLabels) ? r.allowedSessionLabels : [],
  };
}

function splitEntriesIntoChunks(entries = []) {
  const chunks = [];
  let current = [];
  let currentBytes = 0;

  for (const item of entries) {
    const itemBytes = new TextEncoder().encode(JSON.stringify(item)).length + 2;
    if (current.length > 0 && currentBytes + itemBytes > MAX_CHUNK_BYTES) {
      chunks.push(current);
      current = [item];
      currentBytes = itemBytes;
    } else {
      current.push(item);
      currentBytes += itemBytes;
    }
  }
  if (current.length > 0 || chunks.length === 0) {
    chunks.push(current);
  }
  return chunks;
}

export function buildManifestGateLink(token) {
  if (typeof window === 'undefined' || !token) return '';
  return `${window.location.origin}/#/puerta/${encodeURIComponent(token)}`;
}

export const gateManifestService = {
  async deleteManifest(token) {
    if (!token) return;
    if (isFirebaseConfigured && firestoreDb) {
      try {
        const ref = doc(firestoreDb, 'gateManifests', token);
        const snap = await getDoc(ref);
        if (snap.exists() && Array.isArray(snap.data()?.chunkTokens)) {
          await Promise.all(
            snap.data().chunkTokens.map((ct) =>
              deleteDoc(doc(firestoreDb, 'gateManifests', ct)).catch(() => {})
            )
          );
        }
        await deleteDoc(ref);
      } catch {
        // ignore if already gone
      }
      return;
    }
    const map = readLocalManifests();
    const existing = map[token];
    if (existing?.chunkTokens) {
      existing.chunkTokens.forEach((ct) => delete map[ct]);
    }
    delete map[token];
    writeLocalManifests(map);
  },

  /**
   * Publica o actualiza un manifiesto en `gateManifests/{token}`.
   * Si `forceNewToken` es true, genera un token nuevo (>= 48 chars) y elimina el anterior.
   */
  async publishManifest({
    existingToken = '',
    forceNewToken = false,
    kind = 'permit',
    scopeId = '',
    eventTitle = '',
    scanOrder = 'entry_exit',
    askTransportOption = false,
    sessions = [],
    entries = [],
  }) {
    const token =
      !forceNewToken && existingToken && existingToken.length >= 32
        ? existingToken
        : randomSecureToken(24);

    if (forceNewToken && existingToken && existingToken !== token) {
      await this.deleteManifest(existingToken);
    }

    const sanitizedEntries =
      kind === 'permit'
        ? entries.map(sanitizePermitForManifest)
        : entries.map(sanitizeRegistrationForManifest);

    const chunks = splitEntriesIntoChunks(sanitizedEntries);
    const now = new Date().toISOString();

    const basePayload = {
      kind,
      scopeId,
      eventTitle,
      scanOrder,
      askTransportOption: Boolean(askTransportOption),
      sessions: Array.isArray(sessions) ? sessions : [],
      totalEntries: sanitizedEntries.length,
      updatedAt: now,
    };

    if (chunks.length <= 1) {
      const docData = {
        ...basePayload,
        chunked: false,
        chunkTokens: [],
        entries: chunks[0] || [],
      };
      if (isFirebaseConfigured && firestoreDb) {
        await setDoc(doc(firestoreDb, 'gateManifests', token), docData);
      } else {
        const map = readLocalManifests();
        map[token] = docData;
        writeLocalManifests(map);
      }
      return { token, chunkCount: 1, totalEntries: sanitizedEntries.length };
    }

    // Campaña grande (> 750 KB): dividir en sub-documentos gateManifests/{token}_1, _2, ...
    const chunkTokens = chunks.map((_, idx) => `${token}_${idx + 1}`);
    const rootDoc = {
      ...basePayload,
      chunked: true,
      chunkTokens,
      entries: [],
    };

    if (isFirebaseConfigured && firestoreDb) {
      await Promise.all(
        chunks.map((chunkEntries, idx) =>
          setDoc(doc(firestoreDb, 'gateManifests', chunkTokens[idx]), {
            kind,
            parentToken: token,
            chunkIndex: idx + 1,
            entries: chunkEntries,
            updatedAt: now,
          })
        )
      );
      await setDoc(doc(firestoreDb, 'gateManifests', token), rootDoc);
    } else {
      const map = readLocalManifests();
      chunks.forEach((chunkEntries, idx) => {
        map[chunkTokens[idx]] = {
          kind,
          parentToken: token,
          chunkIndex: idx + 1,
          entries: chunkEntries,
          updatedAt: now,
        };
      });
      map[token] = rootDoc;
      writeLocalManifests(map);
    }

    return { token, chunkCount: chunks.length, totalEntries: sanitizedEntries.length };
  },

  async fetchManifestByToken(token) {
    if (!token) return null;
    if (isFirebaseConfigured && firestoreDb) {
      const snap = await getDoc(doc(firestoreDb, 'gateManifests', token));
      if (!snap.exists()) return null;
      const data = snap.data();
      if (data.chunked && Array.isArray(data.chunkTokens) && data.chunkTokens.length > 0) {
        const chunkSnaps = await Promise.all(
          data.chunkTokens.map((ct) => getDoc(doc(firestoreDb, 'gateManifests', ct)))
        );
        const mergedEntries = chunkSnaps
          .filter((cs) => cs.exists())
          .flatMap((cs) => (Array.isArray(cs.data()?.entries) ? cs.data().entries : []));
        return { token, ...data, entries: mergedEntries };
      }
      return { token, ...data };
    }

    const map = readLocalManifests();
    const data = map[token];
    if (!data) return null;
    if (data.chunked && Array.isArray(data.chunkTokens)) {
      const mergedEntries = data.chunkTokens.flatMap((ct) => map[ct]?.entries || []);
      return { token, ...data, entries: mergedEntries };
    }
    return { token, ...data };
  },
};
