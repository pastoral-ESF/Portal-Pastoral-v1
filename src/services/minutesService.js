// Servicio privado para Reuniones y Minutas del Equipo Pastoral (Colección: "pastoralMinutes").
// Regla en Firestore: solo SDB, Coordinación y Auxiliares (`isTeam()`). Bloqueado para Animadores y público.

import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  doc,
  query,
  orderBy,
  onSnapshot,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

const COLLECTION_NAME = 'pastoralMinutes';
const LOCAL_MINUTES_KEY = 'portal_pastoral_minutes_v1';

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function getSuggestedMonthlyMeetingTitle(dateIso = '') {
  const parts = String(dateIso || '').split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (y && m >= 1 && m <= 12) {
    return `Reunión Mensual de Pastoral · ${MONTH_NAMES_ES[m - 1]} ${y}`;
  }
  const now = new Date();
  return `Reunión Mensual de Pastoral · ${MONTH_NAMES_ES[now.getMonth()]} ${now.getFullYear()}`;
}

export function createBlankMinute(authorUser = null) {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: null,
    title: getSuggestedMonthlyMeetingTitle(today),
    date: today,
    startTime: '09:00',
    endTime: '10:30',
    plantel: authorUser?.plantel && authorUser.plantel !== 'General' ? authorUser.plantel : 'General',
    location: 'Sala de Pastoral',
    attendees: authorUser?.name ? [authorUser.name] : [],
    customAttendees: '',
    agendaPoints: [],
    transcriptText: '',
    manualNotes: '',
    executiveSummary: '',
    keyTopics: [],
    agreements: [],
    needsText: '',
    nextMeetingDate: '',
    nextMeetingFocus: '',
    slides: [],
    status: 'Borrador', // 'Borrador' | 'Finalizada'
    archived: false,
    createdByUid: authorUser?.uid || '',
    createdByName: authorUser?.name || '',
    createdByEmail: authorUser?.email || '',
  };
}

function readLocalMinutes() {
  try {
    const raw = window.localStorage.getItem(LOCAL_MINUTES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalMinutes(list) {
  try {
    window.localStorage.setItem(LOCAL_MINUTES_KEY, JSON.stringify(list || []));
  } catch {
    // ignore quota errors
  }
}

function sortMinutes(list = []) {
  return [...list].sort((a, b) => {
    const d = String(b?.date || '').localeCompare(String(a?.date || ''));
    if (d !== 0) return d;
    return String(b?.updatedAt || b?.createdAt || '').localeCompare(
      String(a?.updatedAt || a?.createdAt || '')
    );
  });
}

export const minutesService = {
  async listAll() {
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(collection(firestoreDb, COLLECTION_NAME), orderBy('date', 'desc'));
      const snap = await getDocs(q);
      return sortMinutes(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }
    return sortMinutes(readLocalMinutes());
  },

  subscribe(onData) {
    if (!isFirebaseConfigured || !firestoreDb) {
      onData(sortMinutes(readLocalMinutes()));
      return () => {};
    }
    const q = query(collection(firestoreDb, COLLECTION_NAME), orderBy('date', 'desc'));
    return onSnapshot(
      q,
      (snap) => {
        const list = sortMinutes(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        writeLocalMinutes(list);
        onData(list);
      },
      (err) => {
        console.warn('Error suscribiéndose a pastoralMinutes:', err);
      }
    );
  },

  async save(payload) {
    const now = new Date().toISOString();
    const { id, ...rest } = payload || {};
    const clean = JSON.parse(
      JSON.stringify({
        ...rest,
        updatedAt: now,
        ...(id ? {} : { createdAt: now }),
      })
    );

    if (isFirebaseConfigured && firestoreDb) {
      if (id) {
        await updateDoc(doc(firestoreDb, COLLECTION_NAME, id), clean);
        return { id, ...clean };
      }
      const ref = await addDoc(collection(firestoreDb, COLLECTION_NAME), clean);
      return { id: ref.id, ...clean };
    }

    const all = readLocalMinutes();
    if (id) {
      const updated = all.map((m) => (m.id === id ? { ...m, ...clean } : m));
      writeLocalMinutes(updated);
      return { id, ...clean };
    }
    const created = {
      id: `min-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...clean,
    };
    writeLocalMinutes([created, ...all]);
    return created;
  },

  async toggleArchive(minuteId, archived) {
    if (!minuteId) return;
    const now = new Date().toISOString();
    if (isFirebaseConfigured && firestoreDb) {
      await updateDoc(doc(firestoreDb, COLLECTION_NAME, minuteId), {
        archived: Boolean(archived),
        updatedAt: now,
      });
      return;
    }
    const all = readLocalMinutes().map((m) =>
      m.id === minuteId ? { ...m, archived: Boolean(archived), updatedAt: now } : m
    );
    writeLocalMinutes(all);
  },

  async remove(minuteId) {
    if (!minuteId) return;
    if (isFirebaseConfigured && firestoreDb) {
      await deleteDoc(doc(firestoreDb, COLLECTION_NAME, minuteId));
      return;
    }
    writeLocalMinutes(readLocalMinutes().filter((m) => m.id !== minuteId));
  },
};
