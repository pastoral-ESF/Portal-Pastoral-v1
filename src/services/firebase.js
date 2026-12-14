// Inicialización de Firebase (Authentication + Firestore)
// Lee automáticamente las variables de entorno de Vite (.env).
// Si aún no están configuradas, la app opera en modo local/demo sin romperse.

import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, getFirestore } from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId
);

const recaptchaEnterpriseSiteKey = (
  import.meta.env.VITE_RECAPTCHA_ENTERPRISE_KEY || '6LeWjkcuAAAAAKZ3QlZuX1cctR39uJcjkGYV_b6c'
).trim();

let app = null;
let auth = null;
let firestoreDb = null;
let appCheck = null;

if (isFirebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  if (typeof window !== 'undefined' && recaptchaEnterpriseSiteKey) {
    try {
      appCheck = initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(recaptchaEnterpriseSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch (err) {
      console.warn('No se pudo inicializar Firebase App Check:', err);
    }
  }
  auth = getAuth(app);
  try {
    firestoreDb = initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    firestoreDb = getFirestore(app);
  }
}

export { app, auth, firestoreDb, appCheck };
