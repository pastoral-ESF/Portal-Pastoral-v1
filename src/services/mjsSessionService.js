// Servicio independiente para el Planeador de Sesiones del MJS (Colección Firestore: "mjsSessions")
// Usado por Animadores MJS (filtrados por su asociación) y por el Equipo de Pastoral / Coordinación.

import {
  collection,
  addDoc,
  updateDoc,
  getDocs,
  deleteDoc,
  doc,
  query,
  orderBy,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

const LOCAL_MJS_SESSIONS_KEY = 'portal_pastoral_mjs_sessions_v1';

export const MJS_SESSION_PLANTELES = [
  'Glandorff',
  'Kennedy',
  'Cordilleras',
  'TSJB (Templo San Juan Bosco)',
];

export const MJS_GAME_MOMENTS = [
  'Bienvenida / Rompehielos',
  'Durante el tema',
  'Dinámica central',
  'Cierre',
];

export const PDB_GLANDORFF_LEVELS = [
  'Soñadores (4° primaria)',
  'Saltimbanquis (5° primaria)',
  'Buscadores (6° primaria)',
];

export const ADS_KENNEDY_LEVELS = [
  'Amigos (1° Secundaria)',
  'Servidores (2° Secundaria)',
  'Solidarios (3° Secundaria)',
];

/**
 * Devuelve los niveles aplicables únicamente para:
 * - PDB (Pandillas Don Bosco) en Glandorff
 * - ads (Amigos de Domingo Savio) en Kennedy
 */
export function getLevelsForSession(association = '', plantel = '') {
  const assocNorm = String(association || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const plantelNorm = String(plantel || '').trim().toLowerCase();

  if ((assocNorm.includes('pdb') || assocNorm.includes('pandillas')) && plantelNorm === 'glandorff') {
    return PDB_GLANDORFF_LEVELS;
  }
  if ((assocNorm.startsWith('ads') || assocNorm.includes('domingo savio')) && plantelNorm === 'kennedy') {
    return ADS_KENNEDY_LEVELS;
  }
  return [];
}

function readLocalSessions() {
  try {
    const raw = window.localStorage.getItem(LOCAL_MJS_SESSIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalSessions(list) {
  try {
    window.localStorage.setItem(LOCAL_MJS_SESSIONS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export const mjsSessionService = {
  async listAllSessions() {
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(
        collection(firestoreDb, 'mjsSessions'),
        orderBy('date', 'desc')
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return readLocalSessions();
  },

  async saveSession(payload) {
    const now = new Date().toISOString();
    const { id, ...rest } = payload;
    const clean = JSON.parse(
      JSON.stringify({
        ...rest,
        updatedAt: now,
        ...(id ? {} : { createdAt: now }),
      })
    );

    if (isFirebaseConfigured && firestoreDb) {
      if (id) {
        await updateDoc(doc(firestoreDb, 'mjsSessions', id), clean);
        return { id, ...clean };
      }
      const ref = await addDoc(collection(firestoreDb, 'mjsSessions'), clean);
      return { id: ref.id, ...clean };
    }

    const all = readLocalSessions();
    if (id) {
      const updated = all.map((s) => (s.id === id ? { ...s, ...clean } : s));
      writeLocalSessions(updated);
      return { id, ...clean };
    }
    const created = {
      id: `mjs-ses-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...clean,
    };
    writeLocalSessions([created, ...all]);
    return created;
  },

  async deleteSession(sessionId) {
    if (isFirebaseConfigured && firestoreDb) {
      await deleteDoc(doc(firestoreDb, 'mjsSessions', sessionId));
      return;
    }
    const filtered = readLocalSessions().filter((s) => s.id !== sessionId);
    writeLocalSessions(filtered);
  },
};
