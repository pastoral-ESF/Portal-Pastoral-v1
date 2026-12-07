// Servicio independiente para el Directorio Interno del MJS (Colección Firestore: "mjsDirectory")
// Permite autorregistro público sin sesión (como Inscripciones) y gestión exclusiva para Coordinación de Pastoral.

import {
  collection,
  addDoc,
  updateDoc,
  setDoc,
  getDocs,
  deleteDoc,
  doc,
  query,
  orderBy,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

const LOCAL_MJS_DIR_KEY = 'portal_pastoral_mjs_directory_v1';

export const MJS_DIRECTORY_ASSOCIATIONS = [
  'ads (Amigos de Domingo Savio)',
  'PDB (Pandillas Don Bosco)',
  'Acólitos',
  'Coros',
  'Realsa',
  'Grumis',
  'Forofos',
  'ECOS',
  'CJDB',
];

export const MJS_DIRECTORY_ROLES = [
  'Integrante',
  'Animador',
  'Coordinador juvenil',
  'Asesor / Acompañante',
];

export const MJS_DIRECTORY_PLANTELES = [
  'Glandorff',
  'Kennedy',
  'Cordilleras',
  'TSJB (Templo San Juan Bosco)',
  'Otro / Invitado',
];

function readLocalDirectory() {
  try {
    const raw = window.localStorage.getItem(LOCAL_MJS_DIR_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalDirectory(list) {
  try {
    window.localStorage.setItem(LOCAL_MJS_DIR_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function buildFullName({ firstName = '', paternalLastName = '', maternalLastName = '' }) {
  return [firstName, paternalLastName, maternalLastName]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' ');
}

export function normalizePersonKey(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Redimensiona y recorta al centro una foto (cámara o galería) a un cuadrado 256x256 JPEG (~15 KB)
 * para guardarla en Firestore de forma ligera y rápida.
 */
export function compressMemberPhoto(file, size = 256, quality = 0.78) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('Selecciona un archivo de imagen válido (JPG, PNG o WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('No se pudo procesar la imagen.'));
      img.onload = () => {
        try {
          const minSide = Math.min(img.naturalWidth, img.naturalHeight);
          const sx = Math.floor((img.naturalWidth - minSide) / 2);
          const sy = Math.floor((img.naturalHeight - minSide) / 2);
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          reject(new Error('No se pudo comprimir la foto.'));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export const mjsDirectoryService = {
  async addMember(payload) {
    const fullName = buildFullName(payload);
    const clean = JSON.parse(
      JSON.stringify({
        ...payload,
        fullName,
        associations: Array.isArray(payload.associations) ? payload.associations : [],
        createdAt: new Date().toISOString(),
      })
    );

    if (isFirebaseConfigured && firestoreDb) {
      const ref = await addDoc(collection(firestoreDb, 'mjsDirectory'), clean);
      return { id: ref.id, ...clean };
    }

    const localItem = {
      id: `mjs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...clean,
    };
    const all = [localItem, ...readLocalDirectory()];
    writeLocalDirectory(all);
    return localItem;
  },

  async listAllMembers() {
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(
        collection(firestoreDb, 'mjsDirectory'),
        orderBy('createdAt', 'desc')
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return readLocalDirectory();
  },

  async updateMember(memberId, updates) {
    const fullName =
      updates.firstName !== undefined ||
      updates.paternalLastName !== undefined ||
      updates.maternalLastName !== undefined
        ? buildFullName(updates)
        : updates.fullName;
    const clean = JSON.parse(
      JSON.stringify({
        ...updates,
        ...(fullName ? { fullName } : {}),
        updatedAt: new Date().toISOString(),
      })
    );

    if (isFirebaseConfigured && firestoreDb) {
      await updateDoc(doc(firestoreDb, 'mjsDirectory', memberId), clean);
      return;
    }

    const next = readLocalDirectory().map((m) =>
      m.id === memberId ? { ...m, ...clean } : m
    );
    writeLocalDirectory(next);
  },

  async deleteMember(memberId) {
    if (isFirebaseConfigured && firestoreDb) {
      await deleteDoc(doc(firestoreDb, 'mjsDirectory', memberId));
      return;
    }
    const filtered = readLocalDirectory().filter((m) => m.id !== memberId);
    writeLocalDirectory(filtered);
  },

  async setAnimatorAppAccess(member, authorized) {
    const cleanEmail = String(member?.email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Este integrante necesita tener un correo electrónico guardado primero.');
    }

    const now = new Date().toISOString();
    await this.updateMember(member.id, { appAccessAuthorized: Boolean(authorized) });

    if (isFirebaseConfigured && firestoreDb) {
      const authRef = doc(firestoreDb, 'mjsAuthorizedAnimators', cleanEmail);
      if (authorized) {
        await setDoc(authRef, {
          email: cleanEmail,
          memberId: member.id,
          name: member.fullName || buildFullName(member),
          plantel: member.plantel || 'General',
          associations: Array.isArray(member.associations) ? member.associations : [],
          authorized: true,
          updatedAt: now,
        });
      } else {
        await deleteDoc(authRef);
      }
    }
  },
};

export function buildMjsDirectoryLink() {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/mjs-registro/#directorio-mjs`;
}
