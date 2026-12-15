// Servicio cliente para comunicar el Portal Pastoral con Google Apps Script
// Permite probar conexión, respaldar Cartas Descriptivas (+ Planta Física) en PDF
// y subir respaldos completos de la base de datos a Google Drive.

import { getDimensionById, getSubdimensionById } from '../constants/esaCatalog';
import { PEPSAL_AREAS, getPepsalAreaById, getPepsalRetoById } from '../constants/pepsalCatalog';
import {
  buildMeetingMinutesPrompt,
  normalizeMeetingAiResult,
} from './meetingAiHelpers';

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
};
