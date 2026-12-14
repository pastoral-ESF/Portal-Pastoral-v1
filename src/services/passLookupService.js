// Servicio de índices privados por clave exacta (sin listados públicos):
// - passLookup/{sha256(contacto|folio)}: recuperación en "Mis pases"
// - dedupeKeys/{sha256(...)}: candado antiduplicados y tope de pases por alumno
// - eventCounters/{eventId}: conteo numérico de cupo sin exponer registros

import { doc, getDoc, setDoc, increment } from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';
import {
  sha256Hex,
  buildPassLookupHash,
  normalizeContactForLookup,
  normalizeFolioForLookup,
} from '../utils/cryptoHelpers';
import { registrationService } from './registrationService';
import { transportPermitService } from './transportPermitService';

const LOCAL_LOOKUP_KEY = 'portal_pastoral_pass_lookup_v1';
const LOCAL_DEDUPE_KEY = 'portal_pastoral_dedupe_keys_v1';
const LOCAL_COUNTERS_KEY = 'portal_pastoral_event_counters_v1';

function readLocalMap(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalMap(storageKey, obj) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(obj));
  } catch {
    // ignore quota errors
  }
}

export function extractContactsForLookup(kind, record = {}) {
  const candidates =
    kind === 'permit'
      ? [record.parentEmail, record.emergencyPhone]
      : [record.email, record.phone, record.emergencyPhone];

  const unique = new Set();
  candidates.forEach((raw) => {
    const norm = normalizeContactForLookup(raw);
    if (!norm) return;
    if (norm.includes('@') || norm.length >= 10) {
      unique.add(norm);
    }
  });
  return Array.from(unique);
}

export const passLookupService = {
  /**
   * Crea documentos en `passLookup/{hash}` con los únicos campos permitidos:
   * `{ kind, refId, createdAt }`. Idempotente: no falla si ya existen.
   */
  async indexRecord({ kind, record }) {
    if (!record?.id || (kind !== 'registration' && kind !== 'permit')) {
      return { created: 0, skipped: 0 };
    }
    const folio = kind === 'permit' ? record.permitCode : record.passCode;
    if (!normalizeFolioForLookup(folio)) {
      return { created: 0, skipped: 0 };
    }
    const contacts = extractContactsForLookup(kind, record);
    if (contacts.length === 0) return { created: 0, skipped: 0 };

    const createdAt = record.createdAt || record.registeredAt || new Date().toISOString();
    const payload = { kind, refId: record.id, createdAt };

    let created = 0;
    let skipped = 0;

    for (const contact of contacts) {
      const hash = await buildPassLookupHash(contact, folio);
      if (!hash) continue;

      if (isFirebaseConfigured && firestoreDb) {
        try {
          const ref = doc(firestoreDb, 'passLookup', hash);
          const existing = await getDoc(ref);
          if (existing.exists()) {
            skipped += 1;
            continue;
          }
          await setDoc(ref, payload);
          created += 1;
        } catch {
          skipped += 1;
        }
      } else {
        const map = readLocalMap(LOCAL_LOOKUP_KEY);
        if (map[hash]) {
          skipped += 1;
        } else {
          map[hash] = payload;
          writeLocalMap(LOCAL_LOOKUP_KEY, map);
          created += 1;
        }
      }
    }

    return { created, skipped };
  },

  /**
   * Busca un pase en `passLookup/{hash}` a partir de correo/teléfono + folio,
   * y luego lee únicamente el documento autorizado por `getRegistrationById` / `getPermitById`.
   */
  async findPassByContactAndFolio(contact, folio) {
    const hash = await buildPassLookupHash(contact, folio);
    if (!hash) return null;

    let entry = null;
    if (isFirebaseConfigured && firestoreDb) {
      const snap = await getDoc(doc(firestoreDb, 'passLookup', hash));
      if (!snap.exists()) return null;
      entry = snap.data();
    } else {
      const map = readLocalMap(LOCAL_LOOKUP_KEY);
      entry = map[hash] || null;
    }

    if (!entry?.refId || !entry?.kind) return null;

    if (entry.kind === 'permit') {
      const permit = await transportPermitService.getPermitById(entry.refId);
      if (!permit) return null;
      return { kind: 'permit', data: permit };
    }

    const reg = await registrationService.getRegistrationById(entry.refId);
    if (!reg) return null;
    return { kind: 'registration', data: reg };
  },

  /**
   * Solo equipo SDB / Coordinador: recorre `registrations` y `transportPermits`
   * para poblar de forma idempotente el índice `passLookup` en registros antiguos.
   */
  async rebuildPassLookupIndex({ onProgress } = {}) {
    const [permits, regs] = await Promise.all([
      transportPermitService.listAllPermits(),
      registrationService.listAllRegistrations(),
    ]);
    const validRegs = (regs || []).filter((r) => Boolean(r.passCode));
    const validPermits = (permits || []).filter((p) => Boolean(p.permitCode));
    const totalRecords = validPermits.length + validRegs.length;

    let processed = 0;
    let createdEntries = 0;
    let skippedExisting = 0;

    for (const p of validPermits) {
      const res = await this.indexRecord({ kind: 'permit', record: p });
      createdEntries += res.created;
      skippedExisting += res.skipped;
      processed += 1;
      onProgress?.({ processed, totalRecords });
    }

    for (const r of validRegs) {
      const res = await this.indexRecord({ kind: 'registration', record: r });
      createdEntries += res.created;
      skippedExisting += res.skipped;
      processed += 1;
      onProgress?.({ processed, totalRecords });
    }

    return { totalRecords, createdEntries, skippedExisting };
  },

  /**
   * Verifica sin escribir si una clave de deduplicación ya existe.
   */
  async checkDedupeKey(rawKey) {
    const hash = await sha256Hex(rawKey);
    if (isFirebaseConfigured && firestoreDb) {
      const snap = await getDoc(doc(firestoreDb, 'dedupeKeys', hash));
      return snap.exists() ? { exists: true, hash, data: snap.data() } : { exists: false, hash };
    }
    const map = readLocalMap(LOCAL_DEDUPE_KEY);
    return map[hash] ? { exists: true, hash, data: map[hash] } : { exists: false, hash };
  },

  /**
   * Intenta reclamar una clave atómica en `dedupeKeys/{hash}`.
   * Devuelve `{ claimed: true }` si era nueva, o `{ claimed: false, existing }` si ya existía.
   */
  async claimDedupeKey(rawKey, { kind = 'lock', refId = '', folio = '' } = {}) {
    const hash = await sha256Hex(rawKey);
    const payload = {
      kind: String(kind || 'lock'),
      refId: String(refId || ''),
      folio: String(folio || ''),
      createdAt: new Date().toISOString(),
    };

    if (isFirebaseConfigured && firestoreDb) {
      const ref = doc(firestoreDb, 'dedupeKeys', hash);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        return { claimed: false, hash, existing: snap.data() };
      }
      try {
        await setDoc(ref, payload);
        return { claimed: true, hash };
      } catch (err) {
        // Si otro usuario la creó al mismo instante, las reglas rechazan update con permission-denied
        if (err?.code === 'permission-denied' || err?.code === 'already-exists') {
          const after = await getDoc(ref).catch(() => null);
          return { claimed: false, hash, existing: after?.exists() ? after.data() : null };
        }
        throw err;
      }
    }

    const map = readLocalMap(LOCAL_DEDUPE_KEY);
    if (map[hash]) {
      return { claimed: false, hash, existing: map[hash] };
    }
    map[hash] = payload;
    writeLocalMap(LOCAL_DEDUPE_KEY, map);
    return { claimed: true, hash };
  },

  /**
   * Contador numérico de cupo por evento (`eventCounters/{eventId}`) sin exponer inscripciones.
   */
  async getEventCounter(eventId) {
    if (!eventId) return 0;
    if (isFirebaseConfigured && firestoreDb) {
      try {
        const snap = await getDoc(doc(firestoreDb, 'eventCounters', eventId));
        return snap.exists() ? Number(snap.data()?.count || 0) : 0;
      } catch {
        return 0;
      }
    }
    const map = readLocalMap(LOCAL_COUNTERS_KEY);
    return Number(map[eventId]?.count || 0);
  },

  async incrementEventCounter(eventId) {
    if (!eventId) return;
    const now = new Date().toISOString();
    if (isFirebaseConfigured && firestoreDb) {
      const ref = doc(firestoreDb, 'eventCounters', eventId);
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await setDoc(ref, { count: increment(1), updatedAt: now }, { merge: true });
        } else {
          await setDoc(ref, { count: 1, updatedAt: now });
        }
      } catch {
        // No bloquear inscripción si el contador ya fue actualizado simultáneamente
      }
      return;
    }
    const map = readLocalMap(LOCAL_COUNTERS_KEY);
    const prev = Number(map[eventId]?.count || 0);
    map[eventId] = { count: prev + 1, updatedAt: now };
    writeLocalMap(LOCAL_COUNTERS_KEY, map);
  },
};
