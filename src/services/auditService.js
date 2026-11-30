// Servicio de Bitácora de Cambios (colección Firestore "activityLogs")
// Registra automáticamente las acciones relevantes del equipo para trazabilidad y auditoría.

import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';
import { ROLE_LABELS } from '../constants/config';

const LOCAL_AUDIT_KEY = 'portal_pastoral_audit_logs_v1';
const MAX_LOCAL_LOGS = 300;

function readLocalLogs() {
  try {
    const raw = window.localStorage.getItem(LOCAL_AUDIT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalLogs(list) {
  try {
    window.localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(list.slice(0, MAX_LOCAL_LOGS)));
  } catch {
    // ignore quota error
  }
}

export const auditService = {
  async logActivity({
    actor = null,
    module = 'General',
    action = 'Editó',
    targetTitle = '',
    details = '',
    plantel = '',
  }) {
    const entry = JSON.parse(
      JSON.stringify({
        actorUid: actor?.uid || '',
        actorName: actor?.name || 'Equipo de Pastoral',
        actorEmail: actor?.email || '',
        actorRole: ROLE_LABELS[actor?.role] || actor?.role || 'Pastoral',
        actorPlantel: actor?.plantel || 'General',
        module,
        action,
        targetTitle: String(targetTitle || '').trim(),
        details: String(details || '').trim(),
        plantel: plantel || actor?.plantel || 'General',
        createdAt: new Date().toISOString(),
      })
    );

    const localItem = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...entry,
    };
    writeLocalLogs([localItem, ...readLocalLogs()]);

    if (isFirebaseConfigured && firestoreDb) {
      try {
        const ref = await addDoc(collection(firestoreDb, 'activityLogs'), entry);
        return { id: ref.id, ...entry };
      } catch (err) {
        console.warn('No se pudo registrar en activityLogs:', err);
      }
    }
    return localItem;
  },

  async listLogs(maxItems = 300) {
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(
        collection(firestoreDb, 'activityLogs'),
        orderBy('createdAt', 'desc'),
        limit(maxItems)
      );
      const snap = await getDocs(q);
      const remoteList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      writeLocalLogs(remoteList);
      return remoteList;
    }
    return readLocalLogs().slice(0, maxItems);
  },
};
