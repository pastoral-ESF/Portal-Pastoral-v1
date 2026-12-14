// Servicio cliente para comunicar el Portal Pastoral con Google Apps Script
// Permite probar conexión, respaldar Cartas Descriptivas (+ Planta Física) en PDF
// y subir respaldos completos de la base de datos a Google Drive.

import { getDimensionById, getSubdimensionById } from '../constants/esaCatalog';
import { getPepsalAreaById, getPepsalRetoById } from '../constants/pepsalCatalog';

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

async function callAppsScript(config, action, extraPayload = {}) {
  const url = String(config?.googleAutomationUrl || '').trim();
  const secret = String(config?.googleAutomationSecret || '').trim();

  if (!url) {
    throw new Error('Primero configura la URL de la Aplicación Web de Google Apps Script.');
  }
  if (!secret) {
    throw new Error('Falta ingresar la clave secreta (SECRET_KEY).');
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
};
