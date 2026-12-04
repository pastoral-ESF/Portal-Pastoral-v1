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
      imageUrlToDataUri(`${base}assets/logo-esfer.png`, 140),
      imageUrlToDataUri(`${base}assets/logo-pastoral.png`, 140),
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
};
