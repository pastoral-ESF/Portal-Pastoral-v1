// Servicio de Autenticación Híbrido: Firebase Authentication + Respaldo Local Demo (solo en desarrollo)
// En producción usa Firebase Auth + perfiles en Firestore (colección "users").

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from 'firebase/auth';
import { doc, getDoc, setDoc, collection, getDocs } from 'firebase/firestore';
import { auth, firestoreDb, isFirebaseConfigured } from './firebase';
import { ROLES, isPastoralTeamRole } from '../constants/config';

const LOCAL_SESSION_KEY = 'portal_pastoral_local_user_v1';
const NO_ACCESS_MSG =
  'Tu cuenta aún no tiene acceso. Pide a Coordinación de Pastoral que la active.';
const PENDING_EMAIL_VERIFICATION_MSG =
  'Tu correo aún no ha sido verificado. Revisa tu bandeja de entrada o carpeta de Spam, haz clic en el enlace de verificación y vuelve a intentar Iniciar Sesión.';

// Usuarios de demostración: existen únicamente en modo desarrollo (nunca en el build de producción)
export const DEMO_USERS = import.meta.env.DEV
  ? [
      {
        uid: 'demo-sdb',
        email: 'sdb@esfer.edu.mx',
        password: '1859',
        name: 'P. Francisco Origel, SDB',
        role: ROLES.SDB,
        plantel: 'General',
      },
      {
        uid: 'demo-general',
        email: 'coordinacion@esfer.edu.mx',
        password: '1859',
        name: 'Coordinador de Pastoral',
        role: ROLES.COORDINADOR,
        plantel: 'General',
      },
      {
        uid: 'demo-glandorff',
        email: 'glandorff@esfer.edu.mx',
        password: '1859',
        name: 'Mariana Chávez (Glandorff)',
        role: ROLES.AUXILIAR,
        plantel: 'Glandorff',
      },
      {
        uid: 'demo-kennedy',
        email: 'kennedy@esfer.edu.mx',
        password: '1859',
        name: 'Diego Armendáriz (Kennedy)',
        role: ROLES.AUXILIAR,
        plantel: 'Kennedy',
      },
      {
        uid: 'demo-cordilleras',
        email: 'cordilleras@esfer.edu.mx',
        password: '1859',
        name: 'Sofía Trevizo (Cordilleras)',
        role: ROLES.AUXILIAR,
        plantel: 'Cordilleras',
      },
      {
        uid: 'demo-animador',
        email: 'animador@esfer.edu.mx',
        password: '2026',
        name: 'Animador MJS',
        role: ROLES.ANIMADOR,
        plantel: 'Kennedy',
      },
    ]
  : [];

async function fetchOrCreateFirebaseProfile(firebaseUser) {
  const cleanEmail = (firebaseUser.email || '').trim().toLowerCase();
  const userRef = doc(firestoreDb, 'users', firebaseUser.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const data = snap.data();
    return {
      uid: firebaseUser.uid,
      email: firebaseUser.email || cleanEmail,
      name: data.name || firebaseUser.displayName || cleanEmail.split('@')[0] || 'Usuario',
      role: data.role || ROLES.SIN_ACCESO,
      plantel: data.plantel || 'General',
      mjsAssociations: Array.isArray(data.mjsAssociations) ? data.mjsAssociations : [],
      authSource: 'firebase',
    };
  }

  // Verificar si el correo corresponde a un Animador MJS autorizado antes de crear el perfil
  let animatorAuth = null;
  if (cleanEmail) {
    try {
      const authSnap = await getDoc(doc(firestoreDb, 'mjsAuthorizedAnimators', cleanEmail));
      if (authSnap.exists() && authSnap.data()?.authorized === true) {
        animatorAuth = authSnap.data();
      }
    } catch {
      // ignore
    }
  }

  if (animatorAuth) {
    if (!firebaseUser.emailVerified) {
      return {
        uid: firebaseUser.uid,
        email: cleanEmail,
        name: animatorAuth.name || firebaseUser.displayName || cleanEmail.split('@')[0],
        role: ROLES.SIN_ACCESO,
        plantel: animatorAuth.plantel || 'General',
        mjsAssociations: Array.isArray(animatorAuth.associations)
          ? animatorAuth.associations
          : [],
        pendingEmailVerification: true,
        authSource: 'firebase',
      };
    }

    const now = new Date().toISOString();
    const profile = {
      uid: firebaseUser.uid,
      email: cleanEmail,
      name: animatorAuth.name || firebaseUser.displayName || cleanEmail.split('@')[0],
      role: ROLES.ANIMADOR,
      plantel: animatorAuth.plantel || 'General',
      mjsAssociations: Array.isArray(animatorAuth.associations)
        ? animatorAuth.associations
        : [],
      createdAt: now,
      updatedAt: now,
    };

    try {
      await firebaseUser.getIdToken(true);
      await setDoc(userRef, profile, { merge: true });
    } catch (err) {
      console.warn('No se pudo crear perfil de animador en Firestore:', err);
      return { ...profile, role: ROLES.SIN_ACCESO, authSource: 'firebase' };
    }

    return { ...profile, authSource: 'firebase' };
  }

  // Usuario sin perfil asignado ni autorización de animador: NO se crea documento en Firestore ni se otorga acceso
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email || cleanEmail,
    name: firebaseUser.displayName || cleanEmail.split('@')[0] || 'Usuario',
    role: ROLES.SIN_ACCESO,
    plantel: 'General',
    mjsAssociations: [],
    authSource: 'firebase',
  };
}

export const authService = {
  isFirebaseMode() {
    return isFirebaseConfigured;
  },

  async login({ email, password, expectedRole }) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPassword = (password || '').trim();

    if (isFirebaseConfigured && auth) {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
      try {
        await cred.user.reload();
      } catch {
        // ignore reload failure
      }
      const profile = await fetchOrCreateFirebaseProfile(cred.user);

      if (profile.role === ROLES.SIN_ACCESO) {
        await signOut(auth);
        if (profile.pendingEmailVerification) {
          const err = new Error(PENDING_EMAIL_VERIFICATION_MSG);
          err.code = 'auth/email-not-verified';
          throw err;
        }
        throw new Error(NO_ACCESS_MSG);
      }

      if (expectedRole === 'pastoral' && !isPastoralTeamRole(profile.role)) {
        await signOut(auth);
        throw new Error(
          profile.role === ROLES.ANIMADOR
            ? 'Tu cuenta está registrada como Animador MJS. Selecciona el perfil "Animador MJS" para ingresar.'
            : NO_ACCESS_MSG
        );
      }

      if (expectedRole === ROLES.ANIMADOR && profile.role !== ROLES.ANIMADOR && !isPastoralTeamRole(profile.role)) {
        await signOut(auth);
        throw new Error(NO_ACCESS_MSG);
      }

      return profile;
    }

    // Modo demostración local: estrictamente deshabilitado en producción
    if (!import.meta.env.DEV) {
      throw new Error(
        'El acceso requiere conexión a Firebase Authentication configurada.'
      );
    }

    const found = DEMO_USERS.find(
      (u) => u.email.toLowerCase() === cleanEmail && u.password === cleanPassword
    );

    if (!found) {
      throw new Error(
        'Correo o contraseña incorrectos. En modo desarrollo puedes usar los accesos de prueba listados abajo.'
      );
    }

    if (expectedRole === 'pastoral' && !isPastoralTeamRole(found.role)) {
      throw new Error(
        'Esta cuenta es de Animador MJS. Selecciona el perfil "Animador MJS" para iniciar sesión.'
      );
    }

    const sessionUser = {
      uid: found.uid,
      email: found.email,
      name: found.name,
      role: expectedRole === ROLES.ANIMADOR ? ROLES.ANIMADOR : found.role,
      plantel: found.plantel,
      authSource: 'demo',
    };

    try {
      window.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(sessionUser));
    } catch {
      // ignore storage errors
    }

    return sessionUser;
  },

  async activateAnimatorAccount({ email, password }) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPassword = (password || '').trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Escribe un correo electrónico válido.');
    }
    if (cleanPassword.length < 6) {
      throw new Error('Tu contraseña debe tener al menos 6 caracteres.');
    }

    if (isFirebaseConfigured && auth && firestoreDb) {
      // 1. Verificar que el correo esté autorizado por Coordinación en el Directorio MJS
      const authDocRef = doc(firestoreDb, 'mjsAuthorizedAnimators', cleanEmail);
      let authSnap;
      try {
        authSnap = await getDoc(authDocRef);
      } catch (err) {
        console.error('Error leyendo mjsAuthorizedAnimators:', err);
        throw new Error(
          `No se pudo verificar tu autorización (${err?.code || 'red'}). Intenta de nuevo en unos segundos.`
        );
      }
      if (!authSnap.exists() || authSnap.data()?.authorized !== true) {
        throw new Error(
          'Este correo aún no está autorizado como Animador MJS. Pide a Coordinación de Pastoral que active tu acceso en el Directorio MJS.'
        );
      }

      const authData = authSnap.data();

      // 2. Crear cuenta en Firebase Authentication
      let cred;
      try {
        cred = await createUserWithEmailAndPassword(auth, cleanEmail, cleanPassword);
      } catch (err) {
        console.error('Error en createUserWithEmailAndPassword:', err);
        if (err?.code === 'auth/email-already-in-use') {
          throw new Error(
            'Este correo ya tiene una cuenta activada. Cambia a "Ya tengo cuenta" e ingresa con tu contraseña.'
          );
        }
        if (err?.code === 'auth/weak-password') {
          throw new Error('La contraseña es muy débil. Usa al menos 6 caracteres.');
        }
        if (err?.code === 'auth/invalid-email') {
          throw new Error('El formato del correo electrónico no es válido.');
        }
        if (
          err?.code === 'auth/operation-not-allowed' ||
          err?.code === 'auth/admin-restricted-operation'
        ) {
          throw new Error(
            'La creación de cuentas está bloqueada en Firebase Authentication. En Firebase Console → Authentication → Settings → User actions, activa "Enable create (sign-up)".'
          );
        }
        throw new Error(
          `Error de autenticación (${err?.code || 'desconocido'}). Verifica tu correo e intenta de nuevo.`
        );
      }

      // 3. Enviar correo de verificación; el perfil en /users se creará al verificar el correo (regla canSelfActivate)
      try {
        await sendEmailVerification(cred.user);
      } catch (err) {
        console.warn('No se pudo enviar correo de verificación:', err);
      }
      await signOut(auth).catch(() => {});
      return {
        pendingEmailVerification: true,
        email: cleanEmail,
        name: authData.name || cleanEmail.split('@')[0],
      };
    }

    throw new Error('La activación de cuentas de animadores requiere conexión a Firebase.');
  },

  async resendAnimatorVerificationEmail({ email, password }) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPassword = (password || '').trim();
    if (!cleanEmail || !cleanPassword) {
      throw new Error('Escribe tu correo y contraseña para reenviar el enlace de verificación.');
    }
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Se requiere conexión a Firebase Authentication.');
    }
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
    try {
      await cred.user.reload();
      if (cred.user.emailVerified) {
        const profile = await fetchOrCreateFirebaseProfile(cred.user);
        if (profile.role !== ROLES.SIN_ACCESO) {
          return { alreadyVerified: true, user: profile };
        }
      }
      await sendEmailVerification(cred.user);
      return { sent: true, email: cleanEmail };
    } finally {
      if (!auth.currentUser?.emailVerified) {
        await signOut(auth).catch(() => {});
      }
    }
  },

  async verifyCurrentPassword(password) {
    const cleanPassword = (password || '').trim();
    if (!cleanPassword) {
      throw new Error('Ingresa tu contraseña para confirmar.');
    }

    if (isFirebaseConfigured && auth) {
      const user = auth.currentUser;
      if (!user || !user.email) {
        throw new Error('No hay una sesión activa válida. Vuelve a iniciar sesión.');
      }
      try {
        const credential = EmailAuthProvider.credential(user.email, cleanPassword);
        await reauthenticateWithCredential(user, credential);
        return true;
      } catch {
        throw new Error('Contraseña incorrecta. No se eliminó ninguna respuesta.');
      }
    }

    // Respaldo modo demo local: solo en desarrollo
    if (import.meta.env.DEV) {
      try {
        const raw = window.localStorage.getItem(LOCAL_SESSION_KEY);
        const localUser = raw ? JSON.parse(raw) : null;
        const found = DEMO_USERS.find((u) => u.email === localUser?.email);
        if (found && found.password === cleanPassword) return true;
      } catch {
        // ignore
      }
    }
    throw new Error('Contraseña incorrecta. No se eliminó ninguna respuesta.');
  },

  async logout() {
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    }
    try {
      window.localStorage.removeItem(LOCAL_SESSION_KEY);
    } catch {
      // ignore
    }
  },

  getLocalSession() {
    if (!import.meta.env.DEV) return null;
    try {
      const raw = window.localStorage.getItem(LOCAL_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async listUsers() {
    if (isFirebaseConfigured && firestoreDb) {
      const snap = await getDocs(collection(firestoreDb, 'users'));
      return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
    }
    return import.meta.env.DEV ? DEMO_USERS.map(({ password, ...rest }) => rest) : [];
  },

  /**
   * Cuando un usuario edita su propio perfil (`isAdminEdit = false`),
   * únicamente envía `name` y `updatedAt` (coincidiendo con las reglas de /users).
   * Cambiar `role`, `plantel` o `mjsAssociations` queda exclusivo para SDB/Coordinador (`isAdminEdit = true`).
   */
  async saveUserProfile(uid, updates, { isAdminEdit = false } = {}) {
    const cleanUpdates = isAdminEdit
      ? {
          name: (updates.name || '').trim(),
          plantel: updates.plantel || 'General',
          ...(updates.role ? { role: updates.role } : {}),
          ...(Array.isArray(updates.mjsAssociations)
            ? { mjsAssociations: updates.mjsAssociations }
            : {}),
          updatedAt: new Date().toISOString(),
        }
      : {
          name: (updates.name || '').trim(),
          updatedAt: new Date().toISOString(),
        };

    if (isFirebaseConfigured && firestoreDb) {
      const userRef = doc(firestoreDb, 'users', uid);
      await setDoc(userRef, cleanUpdates, { merge: true });
      return cleanUpdates;
    }

    if (import.meta.env.DEV) {
      const current = this.getLocalSession();
      if (current && current.uid === uid) {
        const merged = { ...current, ...cleanUpdates };
        try {
          window.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
      }
    }
    return cleanUpdates;
  },

  subscribe(callback) {
    if (isFirebaseConfigured && auth) {
      return onAuthStateChanged(auth, async (fbUser) => {
        if (!fbUser) {
          callback(null);
          return;
        }
        try {
          const profile = await fetchOrCreateFirebaseProfile(fbUser);
          callback(profile);
        } catch {
          callback({
            uid: fbUser.uid,
            email: fbUser.email,
            name: fbUser.email?.split('@')[0] || 'Usuario',
            role: ROLES.SIN_ACCESO,
            plantel: 'General',
            mjsAssociations: [],
            authSource: 'firebase',
          });
        }
      });
    }

    // En modo local (solo en desarrollo), restaurar sesión si existe
    callback(import.meta.env.DEV ? this.getLocalSession() : null);
    return () => {};
  },
};
