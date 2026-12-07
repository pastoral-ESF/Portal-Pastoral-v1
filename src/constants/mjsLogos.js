// Logos oficiales del Movimiento Juvenil Salesiano (MJS) y sus asociaciones.
// Forofos y ECOS no tienen logo propio y retornan null para mostrar insignia alternativa.

export const MJS_MAIN_LOGO = '/logos/mjs/mjs.png';

const ASSOCIATION_LOGO_RULES = [
  { pattern: /\bads\b|domingo savio/, src: '/logos/mjs/ads.png' },
  { pattern: /\bpdb\b|pandillas/, src: '/logos/mjs/pdb.png' },
  { pattern: /acolit/, src: '/logos/mjs/acolitos.png' },
  { pattern: /coro/, src: '/logos/mjs/coros.png' },
  { pattern: /realsa|representantes/, src: '/logos/mjs/realsa.png' },
  { pattern: /grumis/, src: '/logos/mjs/grumis.png' },
  { pattern: /forofos/, src: '/logos/mjs/forofos.png' },
  { pattern: /\becos\b/, src: '/logos/mjs/ecos.png' },
  { pattern: /\bcjdb\b|centro juvenil/, src: '/logos/mjs/cjdb.png' },
];

export function getMjsAssociationLogo(name = '') {
  const normalized = String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (!normalized) return null;
  const match = ASSOCIATION_LOGO_RULES.find((rule) => rule.pattern.test(normalized));
  return match ? match.src : null;
}
