// Servicio independiente para el Buzón Público de Acompañamiento (colección Firestore "publicInbox")
// Sin sesión: solo crear (`allow create: if smallDoc()`).
// Equipo pastoral (`isTeam()`): leer, marcar atendida y eliminar desde el Backstage.

import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

const LOCAL_INBOX_KEY = 'portal_pastoral_public_inbox_v1';

function readLocalInbox() {
  try {
    const raw = window.localStorage.getItem(LOCAL_INBOX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalInbox(list) {
  try {
    window.localStorage.setItem(LOCAL_INBOX_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export const publicInboxService = {
  async submitMessage(msg) {
    const clean = JSON.parse(
      JSON.stringify({
        senderName: String(msg?.senderName || 'Anónimo').trim() || 'Anónimo',
        contact: String(msg?.contact || '').trim(),
        plantel: String(msg?.plantel || 'General').trim() || 'General',
        level: String(msg?.level || '').trim(),
        topic: String(msg?.topic || 'Acompañamiento').trim(),
        message: String(msg?.message || '').trim(),
        status: 'Nuevo',
        createdAt: new Date().toISOString(),
      })
    );

    if (isFirebaseConfigured && firestoreDb) {
      const ref = await addDoc(collection(firestoreDb, 'publicInbox'), clean);
      return { id: ref.id, ...clean, _source: 'publicInbox' };
    }

    const created = {
      id: `inbox-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...clean,
      _source: 'publicInbox',
    };
    writeLocalInbox([created, ...readLocalInbox()]);
    return created;
  },

  async listMessages() {
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(collection(firestoreDb, 'publicInbox'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data(), _source: 'publicInbox' }));
    }
    return readLocalInbox();
  },

  async updateMessageStatus(id, nextStatus) {
    if (!id) return;
    const payload = { status: nextStatus, updatedAt: new Date().toISOString() };
    if (isFirebaseConfigured && firestoreDb) {
      await updateDoc(doc(firestoreDb, 'publicInbox', id), payload);
      return;
    }
    writeLocalInbox(readLocalInbox().map((m) => (m.id === id ? { ...m, ...payload } : m)));
  },

  async deleteMessage(id) {
    if (!id) return;
    if (isFirebaseConfigured && firestoreDb) {
      await deleteDoc(doc(firestoreDb, 'publicInbox', id));
      return;
    }
    writeLocalInbox(readLocalInbox().filter((m) => m.id !== id));
  },
};
