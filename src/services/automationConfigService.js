// Servicio seguro para almacenar y leer las credenciales privadas de Google Apps Script
// en `portalPrivate/automation` (legible solo por personal autenticado con perfil `isStaff`,
// editable solo por SDB / Coordinación `isAdmin`).
// Nunca guarda `googleAutomationSecret` dentro de `portal_pastoral/state_v1`.

import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  updateDoc,
  deleteField,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

const PRIVATE_DOC_PATH = ['portalPrivate', 'automation'];
const STATE_DOC_PATH = ['portal_pastoral', 'state_v1'];
const LOCAL_PRIVATE_AUTOMATION_KEY = 'portal_pastoral_private_automation_v1';

function readLocalPrivateConfig() {
  try {
    const raw = window.localStorage.getItem(LOCAL_PRIVATE_AUTOMATION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalPrivateConfig(cfg) {
  try {
    window.localStorage.setItem(LOCAL_PRIVATE_AUTOMATION_KEY, JSON.stringify(cfg || {}));
  } catch {
    // ignore storage quota errors
  }
}

function sanitizePrivateConfig(raw = {}) {
  return {
    googleAutomationUrl: String(raw.googleAutomationUrl || '').trim(),
    googleAutomationSecret: String(raw.googleAutomationSecret || '').trim(),
    googlePublicMailerSecret: String(raw.googlePublicMailerSecret || '').trim(),
    calendarFeedToken: String(raw.calendarFeedToken || '').trim(),
  };
}

export function generateStrongSecret(length = 36) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_';
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(length);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  }
  return Array.from({ length }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join(
    ''
  );
}

export const automationConfigService = {
  getLocal() {
    return sanitizePrivateConfig(readLocalPrivateConfig());
  },

  subscribe(onChange) {
    const local = this.getLocal();
    onChange(local);

    if (!isFirebaseConfigured || !firestoreDb) {
      return () => {};
    }

    const ref = doc(firestoreDb, ...PRIVATE_DOC_PATH);
    let active = true;

    getDoc(ref)
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const clean = sanitizePrivateConfig(snap.data());
        writeLocalPrivateConfig(clean);
        onChange(clean);
      })
      .catch(() => {});

    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!active || !snap.exists()) return;
        const clean = sanitizePrivateConfig(snap.data());
        writeLocalPrivateConfig(clean);
        onChange(clean);
      },
      () => {}
    );

    return () => {
      active = false;
      unsub();
    };
  },

  async savePrivateConfig(rawConfig) {
    const clean = sanitizePrivateConfig(rawConfig);
    writeLocalPrivateConfig(clean);

    if (isFirebaseConfigured && firestoreDb) {
      const ref = doc(firestoreDb, ...PRIVATE_DOC_PATH);
      await setDoc(
        ref,
        {
          ...clean,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      // Limpiar la clave secreta heredada de `portal_pastoral/state_v1` para que no quede pública
      const stateRef = doc(firestoreDb, ...STATE_DOC_PATH);
      await updateDoc(stateRef, {
        'portalSettings.googleAutomationSecret': deleteField(),
      }).catch(() => {});
    }

    return clean;
  },

  async scrubLegacySecretFromPublicState() {
    if (!isFirebaseConfigured || !firestoreDb) return;
    const stateRef = doc(firestoreDb, ...STATE_DOC_PATH);
    await updateDoc(stateRef, {
      'portalSettings.googleAutomationSecret': deleteField(),
    }).catch(() => {});
  },
};
