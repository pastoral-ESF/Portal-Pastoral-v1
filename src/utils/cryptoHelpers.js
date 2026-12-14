// Utilidades criptográficas, tokens seguros, normalización de contactos y cartera local del dispositivo

const DEVICE_WALLET_KEY = 'portal_pastoral_device_wallet_v1';

/**
 * Calcula el hash SHA-256 en hexadecimal minúsculas usando Web Crypto API.
 */
export async function sha256Hex(text = '') {
  const input = String(text || '');
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Genera una cadena aleatoria criptográficamente segura (mínimo 32 caracteres).
 */
export function randomSecureToken(byteLength = 24) {
  const bytes = new Uint8Array(Math.max(16, byteLength));
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Genera un número entero de 5 dígitos (10000–99999) usando crypto.getRandomValues.
 */
export function random5DigitCode() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return 10000 + (buf[0] % 90000);
}

/**
 * Normaliza un correo (minúsculas, sin espacios) o teléfono (últimos 10 dígitos).
 */
export function normalizeContactForLookup(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.includes('@')) {
    return s.toLowerCase().replace(/\s+/g, '');
  }
  const digits = s.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

/**
 * Normaliza un folio de pase/permiso eliminando separadores y convirtiendo a mayúsculas.
 */
export function normalizeFolioForLookup(raw = '') {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Normaliza texto/nombre para claves de deduplicación.
 */
export function normalizeKeyText(raw = '') {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Calcula la clave SHA-256 para passLookup: sha256(contactoNormalizado + "|" + folioNormalizado).
 */
export async function buildPassLookupHash(contact = '', folio = '') {
  const normContact = normalizeContactForLookup(contact);
  const normFolio = normalizeFolioForLookup(folio);
  if (!normContact || !normFolio) return '';
  return sha256Hex(`${normContact}|${normFolio}`);
}

/**
 * Guarda en localStorage la referencia mínima de un registro/permiso creado en este celular.
 */
export function saveDevicePassRef({ kind, id }) {
  if (typeof window === 'undefined' || !id || (kind !== 'registration' && kind !== 'permit')) {
    return [];
  }
  try {
    const existing = getDevicePassRefs();
    const filtered = existing.filter((item) => !(item.kind === kind && item.id === id));
    const next = [{ kind, id }, ...filtered].slice(0, 40);
    window.localStorage.setItem(DEVICE_WALLET_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function getDevicePassRefs() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DEVICE_WALLET_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        item.id.trim() &&
        (item.kind === 'registration' || item.kind === 'permit')
    );
  } catch {
    return [];
  }
}

export function clearDevicePassRefs() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DEVICE_WALLET_KEY);
  } catch {
    // ignore
  }
}
