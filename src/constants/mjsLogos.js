// Logos oficiales del Movimiento Juvenil Salesiano (MJS) y sus asociaciones.
// Forofos y ECOS no tienen logo propio y retornan null para mostrar insignia alternativa.

export const MJS_MAIN_LOGO = '/logos/mjs/mjs.webp';

const ASSOCIATION_LOGO_RULES = [
  { pattern: /\bads\b|domingo savio/, src: '/logos/mjs/ads.webp' },
  { pattern: /\bpdb\b|pandillas/, src: '/logos/mjs/pdb.webp' },
  { pattern: /acolit/, src: '/logos/mjs/acolitos.webp' },
  { pattern: /coro/, src: '/logos/mjs/coros.webp' },
  { pattern: /realsa|representantes/, src: '/logos/mjs/realsa.webp' },
  { pattern: /grumis/, src: '/logos/mjs/grumis.webp' },
  { pattern: /forofos/, src: '/logos/mjs/forofos.webp' },
  { pattern: /\becos\b/, src: '/logos/mjs/ecos.webp' },
  { pattern: /\bcjdb\b|centro juvenil/, src: '/logos/mjs/cjdb.webp' },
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
