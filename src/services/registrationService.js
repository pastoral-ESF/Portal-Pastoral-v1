// Servicio independiente para inscripciones a eventos (colección Firestore "registrations")
// Permite que participantes se registren sin iniciar sesión y que Pastoral administre listas y pase de lista.

import {
  collection,
  addDoc,
  setDoc,
  updateDoc,
  getDoc,
  getDocs,
  deleteDoc,
  doc,
  query,
  where,
  orderBy,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';
import { random5DigitCode } from '../utils/cryptoHelpers';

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
  'Coros',
  'Realsa',
  'Grumis',
  'Forofos',
  'ECOS',
  'CJDB',
  'Invitado / Aún no pertenezco',
];

export const SHIRT_SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export const DEFAULT_ACCESS_PASS_CONFIG = {
  enabled: false,
  allowAlumni: false,
  requireApprovalForAlumni: true,
  requireStudentRoster: true,
  maxPassesPerStudent: 4,
  gatePinEnabled: false,
  gatePin: '',
  sessions: [
    { id: 'ses-lunes', label: 'Lunes por la tarde' },
    { id: 'ses-viernes', label: 'Viernes por la tarde' },
  ],
};

export function generatePassCode(prefix = 'ESFER') {
  return `${prefix}-${random5DigitCode()}`;
}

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

  async getRegistrationById(regId) {
    if (!regId) return null;
    if (isFirebaseConfigured && firestoreDb) {
      const snap = await getDoc(doc(firestoreDb, 'registrations', regId));
      return snap.exists() ? { id: snap.id, ...snap.data() } : null;
    }
    return readLocalRegistrations().find((r) => r.id === regId) || null;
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

  async recordSessionCheckIn(regId, existingCheckIns = {}, sessionId = 'general') {
    const prev = existingCheckIns?.[sessionId] || null;
    const nextCheckIns = {
      ...(existingCheckIns || {}),
      [sessionId]: {
        checkedInAt: new Date().toISOString(),
        firstCheckedInAt: prev?.firstCheckedInAt || new Date().toISOString(),
        count: (prev?.count || 0) + 1,
      },
    };
    await this.updateRegistration(regId, {
      attended: true,
      checkIns: nextCheckIns,
    });
    return nextCheckIns;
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
  return `${window.location.origin}/registro/#registro=${encodeURIComponent(eventId)}`;
}

export function buildGateScannerLink(eventId) {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/#puerta=${encodeURIComponent(eventId)}`;
}

export function buildPublicPassLink(regId) {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/#pase=${encodeURIComponent(regId)}`;
}
