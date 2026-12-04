// Servicio independiente para el Estudio sobre el MJS (Colección Firestore: "mjsStudyResponses")
// Envío anónimo sin sesión; consulta y análisis exclusivo para Coordinación de Pastoral.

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

const LOCAL_MJS_STUDY_KEY = 'portal_pastoral_mjs_study_v1';

function readLocalStudy() {
  try {
    const raw = window.localStorage.getItem(LOCAL_MJS_STUDY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalStudy(list) {
  try {
    window.localStorage.setItem(LOCAL_MJS_STUDY_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export const mjsStudyService = {
  async submitResponse(payload) {
    const clean = JSON.parse(
      JSON.stringify({
        ...payload,
        submittedAt: new Date().toISOString(),
      })
    );

    if (isFirebaseConfigured && firestoreDb) {
      const ref = await addDoc(collection(firestoreDb, 'mjsStudyResponses'), clean);
      return { id: ref.id, ...clean };
    }

    const localItem = {
      id: `mjs-st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...clean,
    };
    const all = [localItem, ...readLocalStudy()];
    writeLocalStudy(all);
    return localItem;
  },

  async listAllResponses() {
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(
        collection(firestoreDb, 'mjsStudyResponses'),
        orderBy('submittedAt', 'desc')
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return readLocalStudy();
  },

  async deleteResponse(respId) {
    if (isFirebaseConfigured && firestoreDb) {
      await deleteDoc(doc(firestoreDb, 'mjsStudyResponses', respId));
      return;
    }
    const filtered = readLocalStudy().filter((r) => r.id !== respId);
    writeLocalStudy(filtered);
  },
};

export function buildMjsStudyLink() {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/estudio-mjs/#estudio-mjs`;
}
