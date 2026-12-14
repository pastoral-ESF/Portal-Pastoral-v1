// Servicio de Candado Biométrico local mediante WebAuthn (Face ID, Touch ID, Huella, Windows Hello).
// Nunca almacena contraseñas: solo guarda el ID de credencial WebAuthn vinculado al dispositivo actual.

const STORAGE_KEY = 'portal_pastoral_biometric_lock_v1';
export const BIOMETRIC_AUTO_LOCK_MS = 5 * 60 * 1000; // 5 minutos en segundo plano

function readStore() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(next) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function bufferToBase64Url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(base64Url) {
  const padded = String(base64Url || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(String(base64Url || '').length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function randomChallenge() {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  return bytes;
}

function detectDeviceLabel() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  if (/iphone/i.test(ua)) return 'iPhone (Face ID / Touch ID)';
  if (/ipad/i.test(ua)) return 'iPad (Face ID / Touch ID)';
  if (/android/i.test(ua)) return 'Android (Biometría)';
  if (/macintosh|mac os/i.test(ua)) return 'Mac (Touch ID)';
  if (/windows/i.test(ua)) return 'Windows Hello';
  return 'Este dispositivo';
}

export const biometricLockService = {
  async isSupported() {
    try {
      if (
        typeof window === 'undefined' ||
        !window.isSecureContext ||
        !window.PublicKeyCredential ||
        !navigator.credentials
      ) {
        return false;
      }
      if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') {
        return false;
      }
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      return false;
    }
  },

  isEnrolledForUser(uid) {
    if (!uid) return false;
    const store = readStore();
    return Boolean(store[uid]?.credentialId);
  },

  getEnrollmentInfo(uid) {
    if (!uid) return null;
    const store = readStore();
    return store[uid]?.credentialId ? store[uid] : null;
  },

  async enroll(user) {
    if (!user?.uid) {
      throw new Error('No se encontró una sesión activa para vincular la biometría.');
    }
    const available = await this.isSupported();
    if (!available) {
      throw new Error(
        'Este dispositivo no cuenta con sensor biométrico compatible (Face ID, Huella o Windows Hello).'
      );
    }

    const userIdBytes = new TextEncoder().encode(String(user.uid));
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge: randomChallenge(),
        rp: {
          name: 'Portal Pastoral · ESFER Salesianos',
          id: window.location.hostname,
        },
        user: {
          id: userIdBytes,
          name: user.email || user.uid,
          displayName: user.name || 'Equipo Pastoral ESFER',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256 (Safari iOS / Android / Windows)
          { type: 'public-key', alg: -257 }, // RS256 (compatibilidad adicional)
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    });

    if (!credential?.rawId) {
      throw new Error('No se recibió una credencial biométrica del dispositivo.');
    }

    const entry = {
      credentialId: bufferToBase64Url(credential.rawId),
      enrolledAt: new Date().toISOString(),
      deviceLabel: detectDeviceLabel(),
    };
    const store = readStore();
    store[user.uid] = entry;
    writeStore(store);
    window.dispatchEvent(new Event('esfer-biometric-changed'));
    return entry;
  },

  async verify(uid) {
    const info = this.getEnrollmentInfo(uid);
    if (!info?.credentialId) {
      throw new Error('No hay biometría configurada en este dispositivo.');
    }

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: randomChallenge(),
        rpId: window.location.hostname,
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToBuffer(info.credentialId),
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });

    if (!assertion) {
      throw new Error('La verificación biométrica no se completó.');
    }
    return true;
  },

  remove(uid) {
    if (!uid) return;
    const store = readStore();
    if (store[uid]) {
      delete store[uid];
      writeStore(store);
      window.dispatchEvent(new Event('esfer-biometric-changed'));
    }
  },
};
