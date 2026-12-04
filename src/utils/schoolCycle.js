// Utilidades de Ciclos Escolares (Agosto - Julio) para Portal Pastoral ESFER Salesianos

export const DEFAULT_ACTIVE_CYCLE = '2026-2027';

/**
 * Calcula el ciclo escolar (ej. "2026-2027") a partir de una fecha ISO "YYYY-MM-DD".
 * Agosto a Diciembre -> YYYY-(YYYY+1)
 * Enero a Julio      -> (YYYY-1)-YYYY
 */
export function getCycleFromDate(isoDate = '') {
  const match = String(isoDate || '').match(/^(\d{4})-(\d{2})/);
  if (!match) return DEFAULT_ACTIVE_CYCLE;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!year || !month) return DEFAULT_ACTIVE_CYCLE;
  if (month >= 8) return `${year}-${year + 1}`;
  return `${year - 1}-${year}`;
}

export function getItemCycle(item) {
  if (!item) return DEFAULT_ACTIVE_CYCLE;
  if (item.cycleId && /^\d{4}-\d{4}$/.test(String(item.cycleId))) {
    return String(item.cycleId);
  }
  return getCycleFromDate(item.date || item.eventDate || item.createdAt || '');
}

export function getNextCycle(cycleId = DEFAULT_ACTIVE_CYCLE) {
  const match = String(cycleId || '').match(/^(\d{4})-(\d{4})$/);
  if (!match) return '2027-2028';
  const y1 = Number(match[1]) + 1;
  const y2 = Number(match[2]) + 1;
  return `${y1}-${y2}`;
}

export function collectAvailableCycles(cartas = [], quickEvents = []) {
  const set = new Set([DEFAULT_ACTIVE_CYCLE, getNextCycle(DEFAULT_ACTIVE_CYCLE)]);
  (cartas || []).forEach((c) => set.add(getItemCycle(c)));
  (quickEvents || []).forEach((e) => set.add(getItemCycle(e)));
  return Array.from(set).sort();
}

function parseIsoParts(isoDate = '') {
  const match = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return {
    y: Number(match[1]),
    m: Number(match[2]),
    d: Number(match[3]),
  };
}

function formatUtcIso(dateObj) {
  const y = dateObj.getUTCFullYear();
  const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Suma exactamente N días a una fecha ISO (por defecto 364 días = 52 semanas exactas,
 * conservando exactamente el mismo día de la semana).
 */
export function shiftIsoDateByDays(isoDate = '', days = 364) {
  const parts = parseIsoParts(isoDate);
  if (!parts) return isoDate || '';
  const dt = new Date(Date.UTC(parts.y, parts.m - 1, parts.d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUtcIso(dt);
}

/**
 * Suma +1 año manteniendo el mismo mes y día (ideal para fiestas salesianas / fechas fijas).
 */
export function shiftIsoDateByOneYear(isoDate = '') {
  const parts = parseIsoParts(isoDate);
  if (!parts) return isoDate || '';
  const dt = new Date(Date.UTC(parts.y + 1, parts.m - 1, parts.d));
  return formatUtcIso(dt);
}

/**
 * Detecta si una actividad corresponde a una fiesta fija salesiana/litúrgica.
 */
export function isFixedFeastActivity(title = '', isoDate = '') {
  const fixedMonthDays = new Set([
    '01-31', // San Juan Bosco
    '05-24', // María Auxiliadora
    '08-16', // Nacimiento de Don Bosco
    '12-12', // Virgen de Guadalupe
    '11-02', // Fieles Difuntos
    '05-06', // Domingo Savio
    '05-13', // Madre Mazzarello
    '01-24', // San Francisco de Sales
  ]);
  const md = String(isoDate || '').slice(5, 10);
  if (fixedMonthDays.has(md)) return true;
  const norm = String(title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return /don bosco|auxiliadora|guadalupe|domingo savio|mazzarello|navidad|posada/.test(norm);
}

export function getWeekdayName(isoDate = '') {
  const parts = parseIsoParts(isoDate);
  if (!parts) return '';
  const dt = new Date(Date.UTC(parts.y, parts.m - 1, parts.d));
  const names = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  return names[dt.getUTCDay()] || '';
}

export function getWeekendWarning(isoDate = '') {
  const parts = parseIsoParts(isoDate);
  if (!parts) return '';
  const dt = new Date(Date.UTC(parts.y, parts.m - 1, parts.d));
  const day = dt.getUTCDay();
  if (day === 6) return 'Cae en sábado';
  if (day === 0) return 'Cae en domingo';
  return '';
}
