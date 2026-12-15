// Utilidades y constructores de prompts para el Asistente IA del Calendario Pastoral

import { EVENT_CATEGORIES } from '../constants/config';

const PASTORAL_KEYWORDS = [
  'pastoral',
  'mjs',
  'misa',
  'retiro',
  'sacramento',
  'confirmaci',
  'comuni',
  'viacrucis',
  'posada',
  'buenos días',
  'buenos dias',
  'eucarist',
  'liturg',
  'pascua',
  'adviento',
  'cuaresma',
  'oraci',
  'formaci',
  'tsjb',
  'don bosco',
  'mazzarello',
  'salesian',
  'capilla',
  'espiritual',
];

export function isPastoralEventHeuristic(ev = {}) {
  if (ev.source === 'carta') return true;
  const cat = String(ev.category || '').toLowerCase();
  if (
    [
      'pastoral',
      'misa',
      'mjs',
      'retiro',
      'sacramentos',
      'formación / pláticas',
      'tsjb / liturgia',
      'cep',
      'comunidad sdb',
      'inspectorial',
      'actividad pastoral',
      'experiencia pastoral',
    ].includes(cat)
  ) {
    return true;
  }
  const haystack = `${ev.title || ''} ${ev.description || ''} ${ev.location || ''}`.toLowerCase();
  return PASTORAL_KEYWORDS.some((kw) => haystack.includes(kw));
}

function parseJsonSafe(raw) {
  if (raw && typeof raw === 'object') return raw;
  const cleaned = String(raw || '')
    .replace(/^\s*```json\s*/i, '')
    .replace(/^\s*```\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const slice = start !== -1 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  return JSON.parse(slice);
}

function summarizeEventsForPrompt(events = [], limit = 140) {
  const sorted = [...events]
    .filter((e) => e && e.date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  return sorted
    .slice(0, limit)
    .map((e) => {
      const time = [e.startTime, e.endTime].filter(Boolean).join('-') || 'Todo el día';
      const pastoralTag = isPastoralEventHeuristic(e) ? 'PASTORAL' : 'GENERAL/ESCOLAR';
      return `- [${e.id || ''}] ${e.date} (${time}) | ${e.title} | Plantel: ${
        e.plantel || 'General'
      } | Cat: ${e.category || 'Sin categoría'} | Tipo: ${pastoralTag} | Vis: ${
        e.visibility || 'interno'
      }${e.location ? ` | Lugar: ${e.location}` : ''}`;
    })
    .join('\n');
}

export function buildCalendarAiQueryPrompt({
  question = '',
  events = [],
  referenceMonthLabel = '',
  plantelFilter = 'Todos',
} = {}) {
  const eventsText = summarizeEventsForPrompt(events, 160);
  return [
    'Eres el Asistente de Planeación Pastoral de ESFER Salesianos Chihuahua.',
    'Analiza la lista de eventos del calendario proporcionada abajo y responde en español con precisión.',
    '',
    'CONTEXTO:',
    `- Mes/rango en pantalla: ${referenceMonthLabel || 'Calendario actual'}`,
    `- Filtro de plantel activo: ${plantelFilter}`,
    `- Total de eventos entregados para análisis: ${Math.min(events.length, 160)} de ${events.length}`,
    '',
    'EVENTOS EN CALENDARIO:',
    eventsText || '(No hay eventos en el rango seleccionado)',
    '',
    'SOLICITUD DEL USUARIO:',
    String(question || '').trim() || 'Extrae únicamente los eventos estrictamente de Pastoral y ordénalos por fecha.',
    '',
    'INSTRUCCIONES DE SALIDA (DEVUELVE SOLO JSON VÁLIDO):',
    '{',
    '  "headline": "Título corto y claro del resumen",',
    '  "answer": "Respuesta clara en español explicando lo encontrado, agrupado o analizado",',
    '  "matchedEvents": [',
    '    {',
    '      "id": "id exacto del evento si existe en la lista",',
    '      "date": "YYYY-MM-DD",',
    '      "time": "HH:mm - HH:mm o Todo el día",',
    '      "title": "Nombre del evento",',
    '      "plantel": "Plantel",',
    '      "category": "Categoría",',
    '      "reason": "Por qué coincide o nota breve"',
    '    }',
    '  ],',
    '  "freeSlots": [',
    '    { "date": "YYYY-MM-DD", "note": "Por qué es buena fecha sin empalmes (si el usuario pidió buscar huecos)" }',
    '  ],',
    '  "whatsappText": "Mensaje limpio con viñetas listo para copiar y mandar por WhatsApp"',
    '}',
  ].join('\n');
}

export function normalizeCalendarAiQueryResult(raw) {
  const obj = parseJsonSafe(raw);
  return {
    headline: String(obj.headline || 'Consulta de Calendario Pastoral').trim(),
    answer: String(obj.answer || '').trim(),
    matchedEvents: Array.isArray(obj.matchedEvents)
      ? obj.matchedEvents.map((e) => ({
          id: String(e?.id || ''),
          date: String(e?.date || ''),
          time: String(e?.time || ''),
          title: String(e?.title || ''),
          plantel: String(e?.plantel || 'General'),
          category: String(e?.category || 'Pastoral'),
          reason: String(e?.reason || ''),
        }))
      : [],
    freeSlots: Array.isArray(obj.freeSlots)
      ? obj.freeSlots.map((f) => ({
          date: String(f?.date || ''),
          note: String(f?.note || ''),
        }))
      : [],
    whatsappText: String(obj.whatsappText || '').trim(),
  };
}

export function buildCalendarAiPlanPrompt({
  idea = '',
  targetMonth = '',
  plantel = 'General',
  category = 'Pastoral',
  eventsInMonth = [],
} = {}) {
  const occupiedText = summarizeEventsForPrompt(eventsInMonth, 90);
  return [
    'Eres un coordinador experto en Pastoral Salesiana de ESFER Salesianos Chihuahua.',
    'Ayuda al equipo a planear un evento pastoral completo y elige o valida una fecha que NO se empalme con actividades grandes del mismo plantel.',
    '',
    'PETICIÓN DEL EQUIPO:',
    `- Descripción / idea del evento: ${String(idea || '').trim()}`,
    `- Mes objetivo: ${targetMonth || 'Próximo mes disponible'}`,
    `- Plantel preferido: ${plantel}`,
    `- Categoría sugerida: ${category}`,
    '',
    'ACTIVIDADES YA PROGRAMADAS EN ESE RANGO:',
    occupiedText || '(Sin eventos previos registrados en ese mes)',
    '',
    `Categorías válidas en la plataforma: ${EVENT_CATEGORIES.join(', ')}`,
    '',
    'DEVUELVE ÚNICAMENTE UN OBJETO JSON VÁLIDO CON ESTA ESTRUCTURA:',
    '{',
    '  "title": "Nombre atractivo y claro del evento",',
    '  "date": "YYYY-MM-DD",',
    '  "startTime": "09:00",',
    '  "endTime": "12:00",',
    '  "plantel": "Glandorff | Kennedy | Cordilleras | General | TSJB (Templo San Juan Bosco)",',
    '  "category": "Una categoría válida",',
    '  "location": "Espacio sugerido dentro del plantel",',
    '  "visibility": "publico | interno",',
    '  "description": "Descripción clara para calendario y papás/equipo",',
    '  "objective": "Objetivo pastoral específico",',
    '  "conflictNote": "Explicación breve de por qué esa fecha es viable y si choca con algo",',
    '  "scheduleItems": [',
    '    { "time": "09:00 - 09:20", "activity": "Momento o actividad", "responsible": "Rol sugerido" }',
    '  ],',
    '  "plantaItems": [',
    '    { "material": "Ej. Sillas, micrófonos, proyector", "quantity": "Cantidad estimada" }',
    '  ],',
    '  "commissions": [',
    '    { "what": "Nombre de comisión", "how": "Qué debe preparar antes y durante" }',
    '  ]',
    '}',
  ].join('\n');
}

export function normalizeCalendarAiPlanResult(raw) {
  const obj = parseJsonSafe(raw);
  return {
    title: String(obj.title || 'Evento Pastoral').trim(),
    date: String(obj.date || '').slice(0, 10),
    startTime: String(obj.startTime || '09:00').slice(0, 5),
    endTime: String(obj.endTime || '12:00').slice(0, 5),
    plantel: String(obj.plantel || 'General').trim(),
    category: EVENT_CATEGORIES.includes(obj.category) ? obj.category : 'Pastoral',
    location: String(obj.location || '').trim(),
    visibility: obj.visibility === 'publico' ? 'publico' : 'interno',
    description: String(obj.description || '').trim(),
    objective: String(obj.objective || '').trim(),
    conflictNote: String(obj.conflictNote || '').trim(),
    scheduleItems: Array.isArray(obj.scheduleItems)
      ? obj.scheduleItems.map((s) => ({
          time: String(s?.time || ''),
          activity: String(s?.activity || ''),
          responsible: String(s?.responsible || ''),
        }))
      : [],
    plantaItems: Array.isArray(obj.plantaItems)
      ? obj.plantaItems.map((p) => ({
          material: String(p?.material || ''),
          quantity: String(p?.quantity || '1'),
        }))
      : [],
    commissions: Array.isArray(obj.commissions)
      ? obj.commissions.map((c) => ({
          what: String(c?.what || ''),
          how: String(c?.how || ''),
        }))
      : [],
  };
}

export function buildCalendarAiExtractPrompt({
  rawText = '',
  defaultYear = '2026',
  defaultPlantel = 'General',
} = {}) {
  return [
    'Extrae todos los eventos o fechas importantes del siguiente texto (circular escolar, tabla, mensaje o itinerario).',
    `Año por defecto si no se menciona: ${defaultYear}. Plantel por defecto: ${defaultPlantel}.`,
    `Categorías válidas: ${EVENT_CATEGORIES.join(', ')}.`,
    '',
    'TEXTO FUENTE:',
    String(rawText || '').trim(),
    '',
    'DEVUELVE SOLO JSON VÁLIDO:',
    '{',
    '  "events": [',
    '    {',
    '      "title": "Nombre del evento",',
    '      "date": "YYYY-MM-DD",',
    '      "startTime": "09:00",',
    '      "endTime": "11:00",',
    '      "plantel": "Glandorff | Kennedy | Cordilleras | General | TSJB (Templo San Juan Bosco)",',
    '      "category": "Categoría válida",',
    '      "location": "",',
    '      "description": "",',
    '      "visibility": "interno"',
    '    }',
    '  ]',
    '}',
  ].join('\n');
}

export function normalizeCalendarAiExtractResult(raw) {
  const obj = parseJsonSafe(raw);
  const list = Array.isArray(obj.events) ? obj.events : [];
  return list
    .filter((e) => e && e.title && e.date)
    .map((e) => ({
      title: String(e.title).trim(),
      date: String(e.date).slice(0, 10),
      startTime: String(e.startTime || '').slice(0, 5),
      endTime: String(e.endTime || '').slice(0, 5),
      plantel: String(e.plantel || 'General').trim(),
      category: EVENT_CATEGORIES.includes(e.category) ? e.category : 'Pastoral',
      location: String(e.location || '').trim(),
      description: String(e.description || '').trim(),
      visibility: e.visibility === 'publico' ? 'publico' : 'interno',
    }));
}
