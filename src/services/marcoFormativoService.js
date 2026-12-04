// Servicio independiente para el Estudio del Marco Formativo
// Colección Firestore: "marcoFormativoResponses"
// Permite envío público del personal sin iniciar sesión y análisis/gestión desde el Backstage.

import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  query,
  orderBy,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

const LOCAL_MARCO_KEY = 'portal_pastoral_marco_formativo_v1';

function readLocalResponses() {
  try {
    const raw = window.localStorage.getItem(LOCAL_MARCO_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalResponses(list) {
  try {
    window.localStorage.setItem(LOCAL_MARCO_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export const marcoFormativoService = {
  async submitResponse(payload) {
    const clean = JSON.parse(
      JSON.stringify({
        ...payload,
        submittedAt: new Date().toISOString(),
      })
    );

    if (isFirebaseConfigured && firestoreDb) {
      const ref = await addDoc(collection(firestoreDb, 'marcoFormativoResponses'), clean);
      return { id: ref.id, ...clean };
    }

    const localItem = {
      id: `mf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...clean,
    };
    const all = [localItem, ...readLocalResponses()];
    writeLocalResponses(all);
    return localItem;
  },

  async listAllResponses() {
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(
        collection(firestoreDb, 'marcoFormativoResponses'),
        orderBy('submittedAt', 'desc')
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return readLocalResponses();
  },

  async deleteResponse(responseId) {
    if (isFirebaseConfigured && firestoreDb) {
      await deleteDoc(doc(firestoreDb, 'marcoFormativoResponses', responseId));
      return;
    }
    const filtered = readLocalResponses().filter((r) => r.id !== responseId);
    writeLocalResponses(filtered);
  },
};

export function buildMarcoFormativoLink() {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/estudio/#estudio=marco-formativo`;
}
