// Utilidades compartidas de saneamiento y validación para formularios públicos

/**
 * Permite únicamente letras (incluyendo acentos y ñ), espacios, punto, guion y apóstrofe.
 * Elimina números y símbolos inválidos mientras el usuario escribe.
 */
export function sanitizeNameInput(value = '') {
  return String(value || '')
    .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s.'-]/g, '')
    .replace(/\s{2,}/g, ' ');
}

/**
 * Valida que sea un nombre completo real (mínimo nombre y apellido, sin repeticiones absurdas).
 * Devuelve null si es válido, o un mensaje de error claro en español.
 */
export function validateFullName(value = '', fieldLabel = 'el nombre completo') {
  const clean = String(value || '').trim().replace(/\s+/g, ' ');
  if (!clean) {
    return `Escribe ${fieldLabel}.`;
  }
  if (/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s.'-]/.test(clean)) {
    return `En ${fieldLabel} escribe solo letras (sin números ni símbolos).`;
  }
  if (/(.)\1{3,}/i.test(clean.replace(/\s/g, ''))) {
    return `Verifica ${fieldLabel}: parece contener letras repetidas sin sentido.`;
  }
  const words = clean
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, ''))
    .filter((w) => w.length >= 2);
  if (words.length < 2) {
    return `Escribe ${fieldLabel} completo (al menos nombre y apellido).`;
  }
  return null;
}

/**
 * Permite únicamente dígitos y limita a 10 caracteres (teléfono México).
 * Si el usuario pega un número con prefijo +52 / 52 (12 dígitos), conserva los últimos 10.
 */
export function sanitizePhoneInput(value = '') {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('52')) {
    digits = digits.slice(2);
  }
  return digits.slice(0, 10);
}

/**
 * Valida que el teléfono tenga exactamente 10 dígitos reales (bloquea 0000000000, 1234567890, etc.).
 * Devuelve null si es válido, o un mensaje de error claro en español.
 */
export function validateMexicanPhone(value = '', fieldLabel = 'el teléfono') {
  const digits = sanitizePhoneInput(value);
  if (!digits) {
    return `Escribe ${fieldLabel} (10 dígitos).`;
  }
  if (digits.length !== 10) {
    return `Verifica ${fieldLabel}: debe tener exactamente 10 dígitos (llevas ${digits.length}).`;
  }
  if (
    /^(\d)\1{9}$/.test(digits) ||
    digits === '1234567890' ||
    digits === '0123456789' ||
    digits === '9876543210'
  ) {
    return `Verifica ${fieldLabel}: ingresa un número telefónico real de 10 dígitos.`;
  }
  return null;
}
