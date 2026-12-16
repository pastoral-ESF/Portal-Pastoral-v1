// Servicio cliente para comunicar el Portal Pastoral con Google Apps Script
// Permite probar conexión, respaldar Cartas Descriptivas (+ Planta Física) en PDF
// y subir respaldos completos de la base de datos a Google Drive.

import { getDimensionById, getSubdimensionById } from '../constants/esaCatalog';
import { PEPSAL_AREAS, getPepsalAreaById, getPepsalRetoById } from '../constants/pepsalCatalog';
import {
  buildMeetingMinutesPrompt,
  normalizeMeetingAiResult,
} from './meetingAiHelpers';
import {
  buildCalendarAiQueryPrompt,
  normalizeCalendarAiQueryResult,
  buildCalendarAiPlanPrompt,
  normalizeCalendarAiPlanResult,
  buildCalendarAiExtractPrompt,
  normalizeCalendarAiExtractResult,
} from '../utils/calendarAiHelpers';
import {
  buildEvaluationSummaryPrompt,
  normalizeEvaluationSummaryResult,
} from '../utils/evaluationAiHelpers';

const VALID_MJS_GAME_MOMENTS = [
  'Bienvenida / Rompehielos',
  'Durante el tema',
  'Dinámica central',
  'Cierre',
];

export const APPS_SCRIPT_GEMINI_SNIPPET = `// =========================================================================
// AGREGAR EN TU GOOGLE APPS SCRIPT (pastoral@esfersalesianos.edu.mx)
// 1. En el menú izquierdo: Configuración del proyecto (engrane) ->
//    Propiedades de la secuencia de comandos -> Agregar propiedad:
//    Propiedad: GEMINI_API_KEY   |   Valor: <tu API Key de Google AI Studio>
// 2. Dentro de tu doPost(e), agrega:
//    if (action === 'generateMjsSession') {
//      return jsonResponse(handleGenerateMjsSession_(data));
//    }
// 3. Implementa (Gestionar implementaciones -> Editar -> Nueva versión).
// =========================================================================

function discoverGeminiFlashModels_(apiKey) {
  try {
    var listRes = UrlFetchApp.fetch(
      'https://generativelanguage.googleapis.com/v1beta/models',
      {
        method: 'get',
        headers: { 'x-goog-api-key': apiKey },
        muteHttpExceptions: true
      }
    );
    if (listRes.getResponseCode() !== 200) return [];
    var data = JSON.parse(listRes.getContentText());
    var models = Array.isArray(data && data.models) ? data.models : [];
    var ids = [];
    for (var i = 0; i < models.length; i++) {
      var m = models[i];
      var methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
      var name = String(m.name || '').replace(/^models\\//, '');
      if (methods.indexOf('generateContent') !== -1 && /flash/i.test(name) && !/lite|image|tts|audio/i.test(name)) {
        ids.push(name);
      }
    }
    return ids.reverse();
  } catch (e) {
    return [];
  }
}

function handleGenerateMjsSession_(data) {
  var props = PropertiesService.getScriptProperties();
  var apiKey = String(props.getProperty('GEMINI_API_KEY') || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      error: 'Falta configurar GEMINI_API_KEY en Propiedades del Script de Google Apps Script.'
    };
  }

  var prompt = String((data && data.prompt) || '').trim();
  if (!prompt) {
    return { ok: false, error: 'Falta el prompt para generar la sesión MJS.' };
  }

  var models = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest'];
  var discovered = false;
  var lastError = 'No se pudo obtener respuesta de Gemini.';

  for (var i = 0; i < models.length; i++) {
    var model = models[i];
    var endpoint =
      'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) +
      ':generateContent';

    var payload = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.75,
        responseMimeType: 'application/json'
      }
    };

    var res = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': apiKey },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    var code = res.getResponseCode();
    var bodyText = res.getContentText();
    if (code >= 200 && code < 300) {
      var json = JSON.parse(bodyText);
      var raw =
        (json &&
          json.candidates &&
          json.candidates[0] &&
          json.candidates[0].content &&
          json.candidates[0].content.parts &&
          json.candidates[0].content.parts[0] &&
          json.candidates[0].content.parts[0].text) ||
        '';
      var clean = String(raw)
        .replace(/^\\s*\`\`\`json\\s*/i, '')
        .replace(/^\\s*\`\`\`\\s*/i, '')
        .replace(/\\s*\`\`\`\\s*$/i, '')
        .trim();
      var session = JSON.parse(clean);
      return { ok: true, model: model, session: session };
    }

    lastError = 'Gemini HTTP ' + code + ': ' + bodyText.slice(0, 250);
    if (code === 404 && !discovered && i === models.length - 1) {
      discovered = true;
      var extra = discoverGeminiFlashModels_(apiKey);
      for (var j = 0; j < extra.length; j++) {
        if (models.indexOf(extra[j]) === -1) models.push(extra[j]);
      }
    } else if (code !== 404) {
      break;
    }
  }

  return { ok: false, error: lastError };
}`;

export function buildMjsAiPrompt({
  topic = '',
  association = '',
  plantel = '',
  level = '',
  durationMinutes = '60',
  pepsalAreaId = '',
  extraNotes = '',
} = {}) {
  const pepsalArea = pepsalAreaId ? getPepsalAreaById(pepsalAreaId) : null;
  const pepsalListText = PEPSAL_AREAS.map(
    (a) => `- "${a.id}": ${a.name} (${a.objective})`
  ).join('\n');

  return [
    'Eres un asesor de Pastoral Juvenil Salesiana (Movimiento Juvenil Salesiano - MJS) de ESFER Salesianos Chihuahua.',
    'Diseña una sesión formativa práctica, alegre, juvenil y fiel al Sistema Preventivo de Don Bosco (Razón, Religión y Amorevolezza).',
    '',
    'DATOS DE CONTEXTO:',
    `- Tema o idea central: ${String(topic || '').trim() || 'Propón un tema formativo salesiano relevante'}`,
    `- Asociación MJS: ${association || 'Movimiento Juvenil Salesiano'}`,
    `- Plantel: ${plantel || 'ESFER Salesianos Chihuahua'}`,
    level ? `- Nivel / Edad del grupo: ${level}` : '- Nivel / Edad: adapta el lenguaje al grupo escolar de la asociación',
    `- Duración aproximada total: ${durationMinutes || 60} minutos`,
    pepsalArea
      ? `- Dimensión PEPSAL sugerida: ${pepsalArea.id} (${pepsalArea.name})`
      : '- Dimensión PEPSAL: elige la más adecuada según el tema',
    extraNotes ? `- Notas o realidad del grupo: ${String(extraNotes).trim()}` : '',
    '',
    'CATÁLOGO DE DIMENSIONES PEPSAL OFICIALES (usa exactamente uno de estos IDs en "pepsalAreaId"):',
    pepsalListText,
    '',
    'MOMENTOS VÁLIDOS PARA JUEGOS/DINÁMICAS (usa exactamente uno en cada juego):',
    VALID_MJS_GAME_MOMENTS.map((m) => `- "${m}"`).join('\n'),
    '',
    'DEVUELVE EXCLUSIVAMENTE UN OBJETO JSON VÁLIDO (sin texto adicional ni markdown) con esta estructura exacta:',
    '{',
    '  "title": "Título atractivo de la sesión",',
    '  "objective": "Objetivo formativo claro en 1 o 2 oraciones (verbo en infinitivo + finalidad pastoral)",',
    '  "pepsalAreaId": "PEPSAL-EP | PEPSAL-EC | PEPSAL-EA | PEPSAL-VOC",',
    '  "pepsalNote": "Explicación breve de cómo conecta con la dimensión PEPSAL elegida",',
    '  "materials": "Lista separada por comas de todos los materiales necesarios",',
    '  "bibleQuote": "Cita bíblica o frase de Don Bosco (ej. Jn 15, 12-17)",',
    '  "ubicacion": "1. Ubicación (Ver): cómo introducir el tema desde la realidad concreta y preguntas disparadoras para los muchachos",',
    '  "iluminacion": "2. Iluminación (Juzgar): desarrollo del mensaje desde el Evangelio, la Iglesia y el carisma de Don Bosco, en lenguaje cercano",',
    '  "apropiacion": "3. Apropiación (Actuar): actividad práctica, preguntas para compartir en equipo y compromiso concreto de la semana",',
    '  "celebracion": "4. Celebración (Orar): oración guiada, signo simbólico breve y canto o agradecimiento final",',
    '  "games": [',
    '    {',
    '      "name": "Nombre del juego o dinámica",',
    '      "moment": "Bienvenida / Rompehielos",',
    '      "duration": "15 min",',
    '      "materials": "Materiales del juego o Ninguno",',
    '      "explanation": "Reglas paso a paso claras y seguras para animadores"',
    '    }',
    '  ]',
    '}',
    '',
    'Incluye al menos 2 juegos o dinámicas acordes a la duración y edad.',
  ]
    .filter(Boolean)
    .join('\n');
}

export function normalizeMjsAiSuggestion(rawInput) {
  let obj = rawInput;
  if (typeof rawInput === 'string') {
    const cleaned = rawInput
      .replace(/^\s*```json\s*/i, '')
      .replace(/^\s*```\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    const jsonSlice =
      firstBrace !== -1 && lastBrace > firstBrace
        ? cleaned.slice(firstBrace, lastBrace + 1)
        : cleaned;
    obj = JSON.parse(jsonSlice);
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('La respuesta de IA no tiene el formato JSON esperado.');
  }

  const validAreaIds = new Set(PEPSAL_AREAS.map((a) => a.id));
  const pepsalAreaId = validAreaIds.has(String(obj.pepsalAreaId || '').trim())
    ? String(obj.pepsalAreaId).trim()
    : '';

  const gamesRaw = Array.isArray(obj.games) ? obj.games : [];
  const games = gamesRaw
    .map((g, idx) => {
      const momentCandidate = String(g?.moment || '').trim();
      const moment = VALID_MJS_GAME_MOMENTS.includes(momentCandidate)
        ? momentCandidate
        : VALID_MJS_GAME_MOMENTS[0];
      return {
        id: `g-ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        name: String(g?.name || '').trim(),
        moment,
        duration: String(g?.duration || '').trim(),
        materials: String(g?.materials || '').trim(),
        explanation: String(g?.explanation || '').trim(),
      };
    })
    .filter((g) => g.name || g.explanation);

  return {
    title: String(obj.title || '').trim(),
    objective: String(obj.objective || '').trim(),
    pepsalAreaId,
    pepsalNote: String(obj.pepsalNote || '').trim(),
    materials: String(obj.materials || '').trim(),
    bibleQuote: String(obj.bibleQuote || '').trim(),
    ubicacion: String(obj.ubicacion || '').trim(),
    iluminacion: String(obj.iluminacion || '').trim(),
    apropiacion: String(obj.apropiacion || '').trim(),
    celebracion: String(obj.celebracion || '').trim(),
    games,
  };
}

let cachedLogosPromise = null;

function imageUrlToDataUri(src, maxHeight = 140) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      resolve('');
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const ratio = img.naturalHeight > maxHeight ? maxHeight / img.naturalHeight : 1;
        const w = Math.max(1, Math.round(img.naturalWidth * ratio));
        const h = Math.max(1, Math.round(img.naturalHeight * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = src;
  });
}

function getInlineLogos() {
  if (!cachedLogosPromise) {
    const base = import.meta.env.BASE_URL || '/';
    cachedLogosPromise = Promise.all([
      imageUrlToDataUri(`${base}assets/logo-esfer.webp`, 140),
      imageUrlToDataUri(`${base}assets/logo-pastoral.webp`, 140),
    ]).then(([esfer, pastoral]) => ({ esfer, pastoral }));
  }
  return cachedLogosPromise;
}

const PUBLIC_APPS_SCRIPT_ACTIONS = new Set(['sendRegistrationConfirmation']);

async function callAppsScript(config, action, extraPayload = {}) {
  const url = String(config?.googleAutomationUrl || '').trim();
  const adminSecret = String(config?.googleAutomationSecret || '').trim();
  const publicSecret = String(config?.googlePublicMailerSecret || '').trim();
  const secret = PUBLIC_APPS_SCRIPT_ACTIONS.has(action)
    ? publicSecret || adminSecret
    : adminSecret;

  if (!url) {
    throw new Error('Primero configura la URL de la Aplicación Web de Google Apps Script.');
  }
  if (!secret) {
    throw new Error(
      PUBLIC_APPS_SCRIPT_ACTIONS.has(action)
        ? 'Falta configurar la clave pública de envío de correos.'
        : 'Falta ingresar la clave secreta privada del equipo (SECRET_KEY).'
    );
  }

  // Usar text/plain evita el preflight CORS (OPTIONS) en Google Apps Script
  // y permite leer la respuesta JSON devuelta por ContentService.
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      secret,
      action,
      ...extraPayload,
    }),
  });

  if (!response.ok) {
    throw new Error(`Error HTTP ${response.status} al conectar con Google Apps Script.`);
  }

  const result = await response.json();
  if (!result || result.ok !== true) {
    throw new Error(result?.error || 'Google Apps Script devolvió un error inesperado.');
  }
  return result;
}

function enrichCartaWithCatalogs(carta) {
  const dim = getDimensionById(carta?.esaDimensionId);
  const sub = getSubdimensionById(carta?.esaSubdimensionId);
  const pepsalArea = getPepsalAreaById(carta?.pepsalAreaId);
  const pepsalReto = getPepsalRetoById(carta?.pepsalRetoId);
  return {
    ...carta,
    esaDimensionName: dim ? dim.name : 'Sin asignar',
    esaSubdimensionName: sub ? sub.name : '',
    pepsalAreaName: pepsalArea ? pepsalArea.name : 'Sin asignar',
    pepsalRetoLabel: pepsalReto ? `Reto ${pepsalReto.number}: ${pepsalReto.title}` : '',
  };
}

export const automationService = {
  isConfigured(portalSettings) {
    return Boolean(
      String(portalSettings?.googleAutomationUrl || '').trim() &&
        (String(portalSettings?.googleAutomationSecret || '').trim() ||
          String(portalSettings?.googlePublicMailerSecret || '').trim())
    );
  },

  isStaffConfigured(portalSettings) {
    return Boolean(
      String(portalSettings?.googleAutomationUrl || '').trim() &&
        String(portalSettings?.googleAutomationSecret || '').trim()
    );
  },

  async ping(portalSettings) {
    return callAppsScript(portalSettings, 'ping');
  },

  async backupCartaPdf(portalSettings, carta) {
    const enrichedCarta = enrichCartaWithCatalogs(carta);
    const logos = await getInlineLogos();
    return callAppsScript(portalSettings, 'backupCartaPdf', {
      carta: enrichedCarta,
      logos,
    });
  },

  async sendCartaEmail(
    portalSettings,
    carta,
    { recipients = '', plantaRecipients = '', customMessage = '' } = {}
  ) {
    const enrichedCarta = enrichCartaWithCatalogs(carta);
    const logos = await getInlineLogos();
    return callAppsScript(portalSettings, 'sendCartaEmail', {
      carta: enrichedCarta,
      logos,
      recipients,
      plantaRecipients,
      customMessage,
    });
  },

  async backupFullDb(portalSettings, payload) {
    return callAppsScript(portalSettings, 'backupFullDb', { payload });
  },

  async testWeeklyDigest(portalSettings, overrideRecipients = '') {
    return callAppsScript(portalSettings, 'testWeeklyDigest', { overrideRecipients });
  },

  async testUpcomingReminders(portalSettings, overrideRecipients = '') {
    return callAppsScript(portalSettings, 'testUpcomingReminders', { overrideRecipients });
  },

  async testMonthlySummary(portalSettings, overrideRecipients = '') {
    return callAppsScript(portalSettings, 'testMonthlySummary', { overrideRecipients });
  },

  async sendRegistrationConfirmation(portalSettings, { event, registration, config }) {
    return callAppsScript(portalSettings, 'sendRegistrationConfirmation', {
      event,
      registration,
      config,
    });
  },

  async sendPayrollReportPdf(portalSettings, { report, recipients = '' }) {
    const logos = await getInlineLogos();
    return callAppsScript(portalSettings, 'sendPayrollReportPdf', {
      report,
      recipients,
      logos,
    });
  },

  async notifyParentGateMovement(portalSettings, { permit, campaignSettings = {}, movement }) {
    if (!permit || !movement?.type) {
      return { sent: false, reason: 'Sin datos de movimiento' };
    }
    if (campaignSettings?.notifyParentOnScan === false) {
      return { sent: false, reason: 'Avisos por correo desactivados en Configurar' };
    }
    if (permit.participantType === 'adult') {
      return { sent: false, reason: 'Participante mayor de edad (no envía aviso a papás)' };
    }
    const toEmail = String(permit.parentEmail || '').trim();
    if (!toEmail || !toEmail.includes('@')) {
      return { sent: false, reason: 'Permiso sin correo de papá/mamá registrado' };
    }
    if (!this.isConfigured(portalSettings)) {
      return { sent: false, reason: 'Google Apps Script no configurado en Administración' };
    }

    const isEntry = movement.type === 'ENTRADA';
    const isExitReturn = campaignSettings?.scanOrder === 'exit_return';
    const dt = movement.at ? new Date(movement.at) : new Date();
    const timeStr = dt.toLocaleTimeString('es-MX', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    const dateStr = dt.toLocaleDateString('es-MX', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const eventTitle = campaignSettings?.eventTitle || permit.eventTitle || 'Actividad Pastoral';
    const location = campaignSettings?.locationText || permit.locationText || '';

    const emailTitle = isExitReturn
      ? isEntry
        ? `🏫 REGRESO AL PLANTEL (${timeStr}) · ${permit.studentName} · ${eventTitle}`
        : `🚌 SALIDA DEL PLANTEL (${timeStr}) · ${permit.studentName} · ${eventTitle}`
      : isEntry
        ? `✅ ENTRADA registrada (${timeStr}) · ${permit.studentName} · ${eventTitle}`
        : `👋 SALIDA registrada (${timeStr}) · ${permit.studentName} · ${eventTitle}`;

    const movementLabel = isExitReturn
      ? isEntry
        ? 'REGRESO AL PLANTEL'
        : 'SALIDA DEL PLANTEL'
      : isEntry
        ? 'ENTRADA a la actividad'
        : 'SALIDA de la actividad';

    const emailInstructions = isExitReturn
      ? isEntry
        ? `Hola ${permit.parentName || 'familia'}: te confirmamos que ${permit.studentName} regresó al plantel de "${eventTitle}" hoy a las ${timeStr}. ¡Gracias por tu confianza en ESFER Salesianos!`
        : `Hola ${permit.parentName || 'familia'}: te confirmamos que ${permit.studentName} salió del plantel rumbo a "${location || eventTitle}" (${eventTitle}) hoy a las ${timeStr}. Al regresar al plantel te enviaremos otro aviso.`
      : isEntry
        ? `Hola ${permit.parentName || 'familia'}: te confirmamos que ${permit.studentName} registró su ENTRADA a "${eventTitle}" hoy a las ${timeStr}${location ? ` en ${location}` : ''}. ¡Gracias por tu confianza en ESFER Salesianos!`
        : `Hola ${permit.parentName || 'familia'}: te informamos que ${permit.studentName} registró su SALIDA de "${eventTitle}" hoy a las ${timeStr}${location ? ` (${location})` : ''}. Si tienes alguna duda, comunícate con el Departamento de Pastoral.`;

    const emailHeading = isExitReturn
      ? isEntry
        ? '🏫 Regreso al Plantel Registrado'
        : '🚌 Salida del Plantel Registrada'
      : isEntry
        ? '✅ Entrada Registrada'
        : '👋 Salida Registrada';

    const emailHeaderBg = isEntry
      ? 'linear-gradient(135deg,#065f46,#047857)'
      : 'linear-gradient(135deg,#141D4F,#2B3890)';

    await this.sendRegistrationConfirmation(portalSettings, {
      event: {
        id: campaignSettings?.id || permit.campaignId || 'puerta',
        title: eventTitle,
        date: dateStr,
        startTime: timeStr,
        endTime: '',
        location: location || 'ESFER Salesianos Chihuahua',
        plantel: permit.plantel || 'General',
      },
      registration: {
        id: permit.id || '',
        fullName: permit.parentName || `Familia de ${permit.studentName}`,
        email: toEmail,
        plantel: permit.plantel || '',
        gradeGroup: permit.gradeGroup || '',
        customAnswers: [
          { id: 'alumno', label: 'Alumno(a)', value: permit.studentName || '' },
          { id: 'movimiento', label: 'Movimiento', value: movementLabel },
          { id: 'folio', label: 'Folio del pase', value: permit.permitCode || '' },
        ],
      },
      config: {
        emailSubject: `${emailTitle} — Pastoral ESFER`,
        emailBadge: 'Control de Puerta · Pastoral ESFER Salesianos',
        emailHeading,
        emailHeaderBg,
        emailIntro: emailInstructions,
        emailInstructionsLabel: 'Aviso de Pastoral:',
        instructions: 'Si tienes alguna duda sobre este movimiento, comunícate con el Departamento de Pastoral.',
      },
    });
    return { sent: true, email: toEmail };
  },

  async generateMjsSessionSuggestion(portalSettings, params = {}) {
    const prompt = buildMjsAiPrompt(params);
    const result = await callAppsScript(portalSettings, 'generateMjsSession', {
      topic: params.topic || '',
      association: params.association || '',
      plantel: params.plantel || '',
      level: params.level || '',
      durationMinutes: params.durationMinutes || '60',
      pepsalAreaId: params.pepsalAreaId || '',
      extraNotes: params.extraNotes || '',
      prompt,
    });
    const normalized = normalizeMjsAiSuggestion(result.session || result.data || result.text);
    return {
      model: result.model || 'gemini',
      session: normalized,
    };
  },

  async transcribeMeetingAudio(
    portalSettings,
    { audioBase64, mimeType = 'audio/webm', blockIndex = 1, meetingTitle = '' }
  ) {
    const result = await callAppsScript(portalSettings, 'transcribeMeetingAudio', {
      audioBase64,
      mimeType,
      blockIndex,
      meetingTitle,
    });
    return {
      model: result.model || 'gemini',
      transcript: String(result.transcript || '').trim(),
    };
  },

  async generateMeetingMinutes(portalSettings, minute = {}) {
    const prompt = buildMeetingMinutesPrompt(minute);
    const result = await callAppsScript(portalSettings, 'generateMeetingMinutes', {
      meetingTitle: minute.title || '',
      prompt,
    });
    const normalized = normalizeMeetingAiResult(result.result || result.data || result.text);
    return {
      model: result.model || 'gemini',
      ...normalized,
    };
  },

  async runCalendarAiQuery(portalSettings, params = {}) {
    const prompt = buildCalendarAiQueryPrompt(params);
    const result = await callAppsScript(portalSettings, 'runAiJsonPrompt', {
      task: 'calendarQuery',
      prompt,
    });
    return {
      model: result.model || 'gemini',
      data: normalizeCalendarAiQueryResult(result.result || result.data || result.text),
    };
  },

  async runCalendarAiPlan(portalSettings, params = {}) {
    const prompt = buildCalendarAiPlanPrompt(params);
    const result = await callAppsScript(portalSettings, 'runAiJsonPrompt', {
      task: 'calendarPlan',
      prompt,
    });
    return {
      model: result.model || 'gemini',
      data: normalizeCalendarAiPlanResult(result.result || result.data || result.text),
    };
  },

  async runCalendarAiExtract(portalSettings, params = {}) {
    const prompt = buildCalendarAiExtractPrompt(params);
    const result = await callAppsScript(portalSettings, 'runAiJsonPrompt', {
      task: 'calendarExtract',
      prompt,
    });
    return {
      model: result.model || 'gemini',
      events: normalizeCalendarAiExtractResult(result.result || result.data || result.text),
    };
  },

  async generateEvaluationSummary(portalSettings, params = {}) {
    const prompt = buildEvaluationSummaryPrompt(params);
    const result = await callAppsScript(portalSettings, 'runAiJsonPrompt', {
      task: 'evaluationSummary',
      prompt,
    });
    return {
      model: result.model || 'gemini',
      summary: normalizeEvaluationSummaryResult(result.result || result.data || result.text),
    };
  },

  async testParticipantReminders(portalSettings, overrideRecipients = '') {
    return callAppsScript(portalSettings, 'testParticipantReminders', { overrideRecipients });
  },

  async testPlantaFisicaReminders(portalSettings, overrideRecipients = '') {
    return callAppsScript(portalSettings, 'testPlantaFisicaReminders', { overrideRecipients });
  },

  getCalendarFeedUrls(portalSettings, plantel = '') {
    const baseUrl = String(portalSettings?.googleAutomationUrl || '').trim();
    const feedToken = String(portalSettings?.calendarFeedToken || '').trim();
    const pParam =
      plantel && plantel !== 'Todos' ? '&plantel=' + encodeURIComponent(plantel) : '';
    const publicHttps = baseUrl ? `${baseUrl}?action=ics&scope=public${pParam}` : '';
    const teamHttps =
      baseUrl && feedToken
        ? `${baseUrl}?action=ics&scope=team&token=${encodeURIComponent(feedToken)}${pParam}`
        : '';
    return {
      publicHttps,
      publicWebcal: publicHttps.replace(/^https?:\/\//i, 'webcal://'),
      teamHttps,
      teamWebcal: teamHttps.replace(/^https?:\/\//i, 'webcal://'),
    };
  },

  isGoogleCalendarInstantConfigured(portalSettings) {
    return Boolean(
      this.isStaffConfigured(portalSettings) &&
        String(portalSettings?.googleTeamCalendarId || '').trim()
    );
  },

  async syncGoogleCalendarEvent(portalSettings, { operation = 'upsert', event = {} } = {}) {
    return callAppsScript(portalSettings, 'syncGoogleCalendarEvent', {
      calendarId: String(portalSettings?.googleTeamCalendarId || '').trim(),
      operation,
      event,
    });
  },

  async syncGoogleCalendarBatch(
    portalSettings,
    { events = [], purgeOrphans = false, allValidIds = [] } = {}
  ) {
    return callAppsScript(portalSettings, 'syncGoogleCalendarBatch', {
      calendarId: String(portalSettings?.googleTeamCalendarId || '').trim(),
      events,
      purgeOrphans,
      allValidIds,
    });
  },
};

export const APPS_SCRIPT_CALENDAR_EVAL_ICS_SNIPPET = `// ============================================================================
// MÓDULO AVANZADO: IA (Calendario + Evaluaciones) + Recordatorios 48h Familias
//                  + Aviso Planta Física + Feed .ics Sincronizable
// ============================================================================
// 1. Pega tu token privado del feed en Propiedades del Script o aquí:
//    const ICS_FEED_TOKEN = '<EL MISMO TOKEN DE ADMINISTRACIÓN>';
// 2. En doPost(e), agrega:
//    if (action === 'runAiJsonPrompt') return jsonResponse(handleRunAiJsonPrompt_(data));
//    if (action === 'testParticipantReminders') return jsonResponse(runParticipantUpcomingReminders_(data.overrideRecipients || '', true));
//    if (action === 'testPlantaFisicaReminders') return jsonResponse(runPlantaFisicaReminders_(data.overrideRecipients || '', true));
// 3. En instalarDisparadoresAutomaticos(), agrega estos 2 disparadores diarios:
//    ScriptApp.newTrigger('sendParticipantUpcomingReminders').timeBased().everyDays(1).atHour(9).create();
//    ScriptApp.newTrigger('sendPlantaFisicaReminders').timeBased().everyDays(1).atHour(9).create();
// 4. Reemplaza tu doGet(e) actual por el doGet(e) de abajo y vuelve a Implementar -> Nueva versión.

function handleRunAiJsonPrompt_(data) {
  var props = PropertiesService.getScriptProperties();
  var apiKey = String(props.getProperty('GEMINI_API_KEY') || '').trim();
  if (!apiKey) {
    return { ok: false, error: 'Falta GEMINI_API_KEY en Propiedades del Script.' };
  }
  var prompt = String((data && data.prompt) || '').trim();
  if (!prompt) return { ok: false, error: 'Falta el prompt.' };

  var models = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest'];
  var discovered = false;
  var lastError = 'No se pudo conectar con Gemini.';

  for (var i = 0; i < models.length; i++) {
    var model = models[i];
    var endpoint =
      'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) +
      ':generateContent';
    var res = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': apiKey },
      payload: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.45, responseMimeType: 'application/json' },
      }),
      muteHttpExceptions: true,
    });
    var code = res.getResponseCode();
    var bodyText = res.getContentText();
    if (code >= 200 && code < 300) {
      var json = JSON.parse(bodyText);
      var raw =
        (json && json.candidates && json.candidates[0] && json.candidates[0].content &&
          json.candidates[0].content.parts && json.candidates[0].content.parts[0] &&
          json.candidates[0].content.parts[0].text) || '{}';
      var clean = String(raw).replace(/^\\s*\`\`\`json\\s*/i, '').replace(/\\s*\`\`\`\\s*$/i, '').trim();
      return { ok: true, model: model, result: JSON.parse(clean) };
    }
    lastError = 'Gemini HTTP ' + code + ': ' + bodyText.slice(0, 220);
    var isRetryable = code === 404 || code === 429 || code === 500 || code === 502 || code === 503 || code === 504;
    if (!isRetryable) {
      break;
    }
    if (!discovered && i === models.length - 1) {
      discovered = true;
      var extra = discoverGeminiFlashModels_(apiKey);
      for (var j = 0; j < extra.length; j++) {
        if (models.indexOf(extra[j]) === -1) models.push(extra[j]);
      }
    }
    if (i < models.length - 1) {
      Utilities.sleep(450);
    }
  }
  return { ok: false, error: lastError };
}

function sendParticipantUpcomingReminders() {
  Logger.log(JSON.stringify(runParticipantUpcomingReminders_('', false)));
}

function sendPlantaFisicaReminders() {
  Logger.log(JSON.stringify(runPlantaFisicaReminders_('', false)));
}

function runParticipantUpcomingReminders_(overrideTestEmail, forceIfEmpty) {
  var state = fetchPortalStateFromFirestore_();
  var settings = state.portalSettings || {};
  if (!overrideTestEmail && settings.autoRemindRegistered48h === false) {
    return { ok: true, skipped: true, message: 'Recordatorio a familias desactivado.' };
  }
  var tomorrow = formatIsoDate_(addDays_(new Date(), 1));
  var dayAfter = formatIsoDate_(addDays_(new Date(), 2));
  var events = buildUnifiedEventsFromState_(state).filter(function (ev) {
    return ev.date === tomorrow || ev.date === dayAfter;
  });
  if (events.length === 0) {
    if (forceIfEmpty && overrideTestEmail) {
      MailApp.sendEmail({
        to: overrideTestEmail,
        subject: 'Prueba Recordatorio 48h a Familias (Sin eventos próximos)',
        htmlBody: '<p>No hay actividades registradas para mañana ni pasado mañana.</p>',
        name: 'Portal Pastoral ESFER Salesianos',
      });
      return { ok: true, message: 'Prueba enviada a ' + overrideTestEmail + ' (sin eventos próximos).' };
    }
    return { ok: true, skipped: true, message: 'Sin eventos próximos en 48 h.' };
  }

  var eventIds = {};
  events.forEach(function (e) { eventIds[e.id] = e; });
  var regs = fetchFirestoreCollection_('registrations');
  var sent = 0;
  var testRecipients = parseEmailList_(overrideTestEmail || '');

  regs.forEach(function (r) {
    var ev = eventIds[r.eventId];
    if (!ev) return;
    var toEmail = testRecipients.length > 0 ? testRecipients[0] : String(r.email || '').trim();
    if (!toEmail || toEmail.indexOf('@') < 1) return;
    if (testRecipients.length > 0 && sent >= 1) return;
    MailApp.sendEmail({
      to: toEmail,
      subject: '⏰ Recordatorio · ' + ev.title + ' (' + ev.date + ') — Pastoral ESFER',
      htmlBody:
        '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:18px;background:#f8fafc;">' +
        '<div style="background:#1A235A;color:#fff;padding:16px 20px;border-radius:12px 12px 0 0;">' +
        '<div style="font-size:11px;color:#fde047;font-weight:700;">RECORDATORIO 48 HORAS ANTES</div>' +
        '<h2 style="margin:4px 0 0;font-size:18px;">' + esc_(ev.title) + '</h2></div>' +
        '<div style="background:#fff;padding:18px 20px;border:1px solid #e2e8f0;border-radius:0 0 12px 12px;font-size:13px;color:#1e293b;">' +
        '<p>Hola <strong>' + esc_(r.fullName || 'familia') + '</strong>, te recordamos los detalles de tu actividad:</p>' +
        '<ul><li><strong>Fecha:</strong> ' + esc_(ev.date) + '</li>' +
        (ev.startTime ? '<li><strong>Horario:</strong> ' + esc_(ev.startTime) + (ev.endTime ? ' - ' + esc_(ev.endTime) : '') + '</li>' : '') +
        (ev.location ? '<li><strong>Lugar:</strong> ' + esc_(ev.location) + '</li>' : '') +
        (r.passCode ? '<li><strong>Folio de pase:</strong> ' + esc_(r.passCode) + '</li>' : '') + '</ul>' +
        '<p><a href="' + PORTAL_PUBLIC_URL + '/#/mis-pases">Consultar mis pases en línea</a></p>' +
        '</div></div>',
      name: 'Departamento de Pastoral · ESFER Salesianos',
    });
    sent++;
  });
  return { ok: true, message: 'Recordatorio 48h enviado a ' + sent + ' participante(s).' };
}

function runPlantaFisicaReminders_(overrideRecipients, forceIfEmpty) {
  var state = fetchPortalStateFromFirestore_();
  var settings = state.portalSettings || {};
  if (!overrideRecipients && settings.autoRemindPlantaFisica === false) {
    return { ok: true, skipped: true, message: 'Aviso automático a Planta Física desactivado.' };
  }
  var minDate = formatIsoDate_(addDays_(new Date(), 1));
  var maxDate = formatIsoDate_(addDays_(new Date(), 5));
  var cartas = (state.cartasDescriptivas || []).filter(function (c) {
    return c.status === 'Aprobado' && c.date >= minDate && c.date <= maxDate &&
      c.plantaFisica && c.plantaFisica.enabled !== false &&
      Array.isArray(c.plantaFisica.items) && c.plantaFisica.items.some(function (i) {
        return i.quantity && String(i.quantity).toUpperCase() !== 'NO';
      });
  });
  if (cartas.length === 0) {
    return { ok: true, skipped: true, message: 'No hay cartas aprobadas con Planta Física en los próximos 5 días.' };
  }
  var sent = 0;
  var overrideList = parseEmailList_(overrideRecipients || '');
  var pfMap = settings.plantaFisicaEmails || {};
  cartas.forEach(function (c) {
    var recipients = overrideList.length > 0 ? overrideList : parseEmailList_(pfMap[c.plantel] || pfMap.General || '');
    if (recipients.length === 0) return;
    var rows = c.plantaFisica.items.filter(function (i) {
      return i.quantity && String(i.quantity).toUpperCase() !== 'NO';
    }).map(function (i) {
      return '<li><strong>' + esc_(i.material) + ':</strong> ' + esc_(i.quantity) + '</li>';
    }).join('');
    MailApp.sendEmail({
      to: recipients.join(','),
      subject: '🔧 Solicitud Planta Física (' + c.date + ') · ' + c.name + ' [' + (c.plantel || 'General') + ']',
      htmlBody: '<div style="font-family:Arial,sans-serif;font-size:13px;"><h3>Recordatorio de requerimientos de Planta Física</h3>' +
        '<p><strong>Actividad:</strong> ' + esc_(c.name) + '<br/><strong>Fecha:</strong> ' + esc_(c.date) + ' · ' + esc_(c.startTime || '') + '<br/><strong>Lugar:</strong> ' + esc_(c.location || '') + '</p>' +
        '<ul>' + rows + '</ul></div>',
      name: 'Portal Pastoral ESFER Salesianos',
    });
    sent++;
  });
  return { ok: true, message: 'Aviso de Planta Física enviado para ' + sent + ' actividad(es).' };
}

function escapeIcsSnippet_(text) {
  return String(text || '').replace(/\\\\/g, '\\\\\\\\').replace(/;/g, '\\\\;').replace(/,/g, '\\\\,').replace(/\\r?\\n/g, '\\\\n');
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.action === 'ics') {
    var scope = String(params.scope || 'public');
    var props = PropertiesService.getScriptProperties();
    var expectedToken = String(props.getProperty('ICS_FEED_TOKEN') || '').trim();
    var includePrivate = scope === 'team' && expectedToken && String(params.token || '') === expectedToken;
    if (scope === 'team' && !includePrivate) {
      return ContentService.createTextOutput('Token de calendario inválido.').setMimeType(ContentService.MimeType.TEXT);
    }
    var state = fetchPortalStateFromFirestore_();
    var events = buildUnifiedEventsFromState_(state).filter(function (ev) {
      if (!ev || !/^\\d{4}-\\d{2}-\\d{2}$/.test(String(ev.date || ''))) return false;
      if (!includePrivate && ev.visibility !== 'publico') return false;
      if (params.plantel && ev.plantel !== params.plantel) return false;
      return true;
    });
    var dtStamp = Utilities.formatDate(new Date(), 'UTC', "yyyyMMdd'T'HHmmss'Z'");
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//ESFER Salesianos//Portal Pastoral Sync//ES',
      'X-WR-CALNAME:' + (includePrivate ? 'Pastoral ESFER (Equipo)' : 'Pastoral ESFER Chihuahua'),
      'X-WR-TIMEZONE:' + TIMEZONE,
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VTIMEZONE',
      'TZID:' + TIMEZONE,
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:-0600',
      'TZOFFSETTO:-0600',
      'TZNAME:CST',
      'END:STANDARD',
      'END:VTIMEZONE',
    ];
    events.forEach(function (ev) {
      var dStr = String(ev.date).replace(/-/g, '');
      var mS = String(ev.startTime || '').match(/(\\d{1,2}):(\\d{2})/);
      var mE = String(ev.endTime || ev.startTime || '').match(/(\\d{1,2}):(\\d{2})/);
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + String(ev.id || dStr).replace(/[^a-zA-Z0-9._-]/g, '_') + '@portal-pastoral-esfer');
      lines.push('DTSTAMP:' + dtStamp);
      if (mS) {
        var st = String(mS[1]).padStart(2, '0') + String(mS[2]).padStart(2, '0') + '00';
        var et = mE ? String(mE[1]).padStart(2, '0') + String(mE[2]).padStart(2, '0') + '00' : '110000';
        lines.push('DTSTART;TZID=' + TIMEZONE + ':' + dStr + 'T' + st);
        lines.push('DTEND;TZID=' + TIMEZONE + ':' + dStr + 'T' + et);
      } else {
        lines.push('DTSTART;VALUE=DATE:' + dStr);
        lines.push('DTEND;VALUE=DATE:' + formatIsoDate_(addDays_(new Date(ev.date + 'T12:00:00'), 1)).replace(/-/g, ''));
      }
      lines.push('SUMMARY:' + escapeIcsSnippet_(String(ev.title || 'Evento') + ' (' + String(ev.plantel || 'General') + ')'));
      if (ev.location) lines.push('LOCATION:' + escapeIcsSnippet_(ev.location));
      lines.push('STATUS:CONFIRMED');
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    var output = ContentService.createTextOutput(lines.join('\\r\\n'));
    if (params.preview === '1') return output.setMimeType(ContentService.MimeType.TEXT);
    return output.setMimeType(ContentService.MimeType.ICAL).downloadAsFile('calendario-pastoral.ics');
  }
  return jsonResponse({
    ok: true,
    service: 'Portal Pastoral ESFER Salesianos · Automatización Drive + Recordatorios + Feed ICS',
    status: 'activo',
  });
}`;
