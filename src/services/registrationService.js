// Servicio independiente para inscripciones a eventos (colección Firestore "registrations")
// Permite que participantes se registren sin iniciar sesión y que Pastoral administre listas y pase de lista.

import {
  collection,
  addDoc,
  setDoc,
  updateDoc,
  getDocs,
  deleteDoc,
  doc,
  query,
  where,
  orderBy,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

const LOCAL_REGS_KEY = 'portal_pastoral_registrations_v1';

export const DEFAULT_REGISTRATION_FIELDS = {
  askPlantel: true,
  askAge: false,
  askLevel: true,
  askGradeGroup: true,
  askAudience: true,
  askMjsGroup: false,
  askPhone: true,
  askEmail: false,
  askEmergencyPhone: false,
  askMedicalNotes: false,
  askShirtSize: false,
  trackPermission: false,
  trackPayment: false,
};

export const REGISTRATION_LEVEL_OPTIONS = [
  'Preescolar',
  'Primaria',
  'Secundaria',
  'Preparatoria',
  'Universitario / Profesionista',
  'General / Transversal',
];

export const REGISTRATION_MJS_OPTIONS = [
  'ads (Amigos de Domingo Savio)',
  'PDB (Pandillas Don Bosco)',
  'Acólitos',
  'Realsa',
  'Grumis',
  'Forofos',
  'ECOS',
  'CJDB',
  'Invitado / Aún no pertenezco',
];

export const SHIRT_SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

function readLocalRegistrations() {
  try {
    const raw = window.localStorage.getItem(LOCAL_REGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalRegistrations(list) {
  try {
    window.localStorage.setItem(LOCAL_REGS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export const registrationService = {
  async submitRegistration(payload) {
    const clean = JSON.parse(
      JSON.stringify({
        ...payload,
        attended: false,
        permissionSigned: false,
        paid: false,
        registeredAt: new Date().toISOString(),
      })
    );

    if (isFirebaseConfigured && firestoreDb) {
      const ref = await addDoc(collection(firestoreDb, 'registrations'), clean);
      return { id: ref.id, ...clean };
    }

    const localItem = {
      id: `reg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...clean,
    };
    const all = [localItem, ...readLocalRegistrations()];
    writeLocalRegistrations(all);
    return localItem;
  },

  async listAllRegistrations() {
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(
        collection(firestoreDb, 'registrations'),
        orderBy('registeredAt', 'desc')
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return readLocalRegistrations();
  },

  async listEventRegistrations(eventId) {
    if (!eventId) return [];
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(
        collection(firestoreDb, 'registrations'),
        where('eventId', '==', eventId)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(b.registeredAt || '').localeCompare(String(a.registeredAt || '')));
    }
    return readLocalRegistrations().filter((r) => r.eventId === eventId);
  },

  async updateRegistration(regId, updates) {
    const clean = JSON.parse(JSON.stringify({ ...updates, updatedAt: new Date().toISOString() }));
    if (isFirebaseConfigured && firestoreDb) {
      await updateDoc(doc(firestoreDb, 'registrations', regId), clean);
      return;
    }
    const next = readLocalRegistrations().map((r) =>
      r.id === regId ? { ...r, ...clean } : r
    );
    writeLocalRegistrations(next);
  },

  async deleteRegistration(regId) {
    if (isFirebaseConfigured && firestoreDb) {
      await deleteDoc(doc(firestoreDb, 'registrations', regId));
      return;
    }
    const filtered = readLocalRegistrations().filter((r) => r.id !== regId);
    writeLocalRegistrations(filtered);
  },

  async importRegistrations(list = []) {
    if (!Array.isArray(list) || list.length === 0) return 0;

    if (isFirebaseConfigured && firestoreDb) {
      let imported = 0;
      for (const item of list) {
        const { id, ...rest } = item || {};
        const clean = JSON.parse(JSON.stringify(rest));
        if (id) {
          await setDoc(doc(firestoreDb, 'registrations', String(id)), clean, { merge: true });
        } else {
          await addDoc(collection(firestoreDb, 'registrations'), clean);
        }
        imported += 1;
      }
      return imported;
    }

    const existing = readLocalRegistrations();
    const existingIds = new Set(existing.map((r) => r.id));
    const merged = [
      ...list.filter((item) => item && !existingIds.has(item.id)),
      ...existing,
    ];
    writeLocalRegistrations(merged);
    return list.length;
  },
};

export function buildRegistrationLink(eventId) {
  if (typeof window === 'undefined') return '';
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#registro=${encodeURIComponent(eventId)}`;
}
