/**
 * ============================================================================
 * PORTAL PASTORAL ESFER SALESIANOS · AUTOMATIZACIÓN GOOGLE APPS SCRIPT (v4)
 * ============================================================================
 * Módulos incluidos en esta versión:
 *  1. Verificación de conexión ("ping")
 *  2. Respaldo automático en PDF de Cartas Descriptivas + Planta Física en Drive
 *  3. Respaldo completo en JSON de la base de datos en Google Drive
 *  4. Correos automáticos: Resumen Semanal, Recordatorio 48h Equipo,
 *     Recordatorio 48h Familias Inscritas, Aviso Planta Física, Confirmación
 *     de Inscripciones, Cartas Descriptivas y Reporte de Puntualidad (Nómina)
 *  5. Asistente IA (Google Gemini) para: Sesiones MJS, Audio y Minutas de
 *     Reuniones, Asistente del Calendario y Resumen Ejecutivo de Evaluaciones
 *  6. Feed sincronizable .ics (Google Calendar / Apple Calendar) en doGet(e)
 * ============================================================================
 */

// 1) Claves secretas compartidas con el Portal Pastoral
//    (En Administración -> Respaldos y Automatización puedes generarlas o copiarlas)
const SECRET_KEY = 'PEGA_AQUI_TU_SECRET_KEY';
const PUBLIC_MAILER_KEY = 'PEGA_AQUI_TU_PUBLIC_MAILER_KEY';

// 2) Carpeta raíz en Google Drive
const ROOT_FOLDER_NAME = 'Respaldos Portal Pastoral ESFER';

// 3) Datos del proyecto Firebase (para leer en vivo en recordatorios programados)
const FIREBASE_PROJECT_ID = 'portal-pastoral-esferv2';
const PORTAL_PUBLIC_URL = 'https://portal-pastoral-esferv2.web.app';
const LOGO_ESFER_URL = 'https://portal-pastoral-esferv2.web.app/assets/logo-esfer.png';
const LOGO_PASTORAL_URL = 'https://portal-pastoral-esferv2.web.app/assets/logo-pastoral.png';
const TIMEZONE = 'America/Chihuahua';

/**
 * Punto de entrada HTTP POST llamado desde el Portal Pastoral
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const data = JSON.parse(raw);

    const action = String((data && data.action) || '').trim();
    const incomingSecret = String((data && data.secret) || '').trim();
    const isAdminSecret = Boolean(SECRET_KEY) && incomingSecret === SECRET_KEY;
    const isPublicMailerSecret =
      Boolean(PUBLIC_MAILER_KEY) &&
      incomingSecret === PUBLIC_MAILER_KEY &&
      action === 'sendRegistrationConfirmation';

    if (!data || (!isAdminSecret && !isPublicMailerSecret)) {
      return jsonResponse({
        ok: false,
        error: 'Clave secreta inválida o acción no autorizada.',
      });
    }

    if (action === 'ping') {
      const root = getOrCreateFolder_(DriveApp.getRootFolder(), ROOT_FOLDER_NAME);
      return jsonResponse({
        ok: true,
        message: 'Conexión exitosa con Google Drive',
        folderName: root.getName(),
        folderUrl: root.getUrl(),
      });
    }

    if (action === 'backupCartaPdf') {
      return jsonResponse(handleBackupCartaPdf_(data.carta, data.logos));
    }

    if (action === 'backupFullDb') {
      return jsonResponse(handleBackupFullDb_(data.payload));
    }

    if (action === 'testWeeklyDigest') {
      const result = runWeeklyDigest_(data.overrideRecipients || '');
      return jsonResponse(result);
    }

    if (action === 'testUpcomingReminders') {
      const result = runUpcomingEventReminders_(data.overrideRecipients || '', true);
      return jsonResponse(result);
    }

    if (action === 'sendCartaEmail') {
      return jsonResponse(
        handleSendCartaEmail_(
          data.carta,
          data.logos,
          data.recipients || '',
          data.plantaRecipients || '',
          data.customMessage || ''
        )
      );
    }

    if (action === 'sendRegistrationConfirmation') {
      return jsonResponse(
        handleSendRegistrationConfirmation_(data.event, data.registration, data.config)
      );
    }

    if (action === 'sendPayrollReportPdf') {
      return jsonResponse(
        handleSendPayrollReportPdf_(data.report, data.recipients || '', data.logos || {})
      );
    }

    if (action === 'testMonthlySummary') {
      return jsonResponse(runMonthlyExecutiveSummary_(data.overrideRecipients || '', true));
    }

    if (action === 'testParticipantReminders') {
      return jsonResponse(runParticipantUpcomingReminders_(data.overrideRecipients || '', true));
    }

    if (action === 'testPlantaFisicaReminders') {
      return jsonResponse(runPlantaFisicaReminders_(data.overrideRecipients || '', true));
    }

    if (action === 'generateMjsSession') {
      return jsonResponse(handleGenerateMjsSession_(data));
    }

    if (action === 'transcribeMeetingAudio') {
      return jsonResponse(handleTranscribeMeetingAudio_(data));
    }

    if (action === 'generateMeetingMinutes') {
      return jsonResponse(handleGenerateMeetingMinutes_(data));
    }

    if (action === 'runAiJsonPrompt') {
      return jsonResponse(handleRunAiJsonPrompt_(data));
    }

    if (action === 'syncGoogleCalendarEvent') {
      return jsonResponse(handleSyncGoogleCalendarEvent_(data));
    }

    if (action === 'syncGoogleCalendarBatch') {
      return jsonResponse(handleSyncGoogleCalendarBatch_(data));
    }

    return jsonResponse({ ok: false, error: 'Acción no reconocida: ' + action });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

/**
 * Permite comprobar estado en navegador o entregar feed .ics sincronizable (?action=ics)
 */
function escapeIcs_(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function parseIcsTimePart_(rawTime, fallbackHhMm) {
  const m = String(rawTime || '').match(/(\d{1,2}):(\d{2})/);
  const hh = m ? Math.min(23, Math.max(0, Number(m[1]))) : Number(fallbackHhMm.slice(0, 2));
  const mm = m ? Math.min(59, Math.max(0, Number(m[2]))) : Number(fallbackHhMm.slice(3, 5));
  return String(hh).padStart(2, '0') + String(mm).padStart(2, '0') + '00';
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (params.action === 'ics') {
      const scope = String(params.scope || 'public');
      const props = PropertiesService.getScriptProperties();
      const expectedToken = String(props.getProperty('ICS_FEED_TOKEN') || '').trim();
      const includePrivate =
        scope === 'team' && Boolean(expectedToken) && String(params.token || '') === expectedToken;

      if (scope === 'team' && !includePrivate) {
        return ContentService.createTextOutput('Token de calendario inválido.').setMimeType(
          ContentService.MimeType.TEXT
        );
      }

      const state = fetchPortalStateFromFirestore_();
      const events = buildUnifiedEventsFromState_(state).filter(function (ev) {
        if (!ev || !/^\d{4}-\d{2}-\d{2}$/.test(String(ev.date || ''))) return false;
        if (!includePrivate && ev.visibility !== 'publico') return false;
        if (params.plantel && ev.plantel !== params.plantel) return false;
        return true;
      });

      const dtStamp = Utilities.formatDate(new Date(), 'UTC', "yyyyMMdd'T'HHmmss'Z'");
      const lines = [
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
        const dStr = String(ev.date).replace(/-/g, '');
        const dEndStr =
          ev.endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(ev.endDate)) && ev.endDate >= ev.date
            ? String(ev.endDate).replace(/-/g, '')
            : dStr;
        const hasTime = /\d{1,2}:\d{2}/.test(String(ev.startTime || ''));
        const st = parseIcsTimePart_(ev.startTime, '09:00');
        let et = parseIcsTimePart_(ev.endTime || ev.startTime, '11:00');
        if (dStr === dEndStr && et < st) {
          const endHh = Math.min(23, Number(st.slice(0, 2)) + 2);
          et = String(endHh).padStart(2, '0') + st.slice(2, 4) + '00';
        }

        lines.push('BEGIN:VEVENT');
        lines.push('UID:' + String(ev.id || dStr).replace(/[^a-zA-Z0-9._-]/g, '_') + '@portal-pastoral-esfer');
        lines.push('DTSTAMP:' + dtStamp);
        if (hasTime) {
          lines.push('DTSTART;TZID=' + TIMEZONE + ':' + dStr + 'T' + st);
          lines.push('DTEND;TZID=' + TIMEZONE + ':' + dEndStr + 'T' + et);
        } else {
          const nextDay = formatIsoDate_(addDays_(new Date(ev.endDate && ev.endDate >= ev.date ? ev.endDate + 'T12:00:00' : ev.date + 'T12:00:00'), 1)).replace(/-/g, '');
          lines.push('DTSTART;VALUE=DATE:' + dStr);
          lines.push('DTEND;VALUE=DATE:' + nextDay);
        }
        lines.push('SUMMARY:' + escapeIcs_(String(ev.title || 'Evento') + ' (' + String(ev.plantel || 'General') + ')'));
        if (ev.description) {
          lines.push('DESCRIPTION:' + escapeIcs_(ev.description));
        }
        if (ev.location) {
          lines.push('LOCATION:' + escapeIcs_(ev.location));
        }
        lines.push('STATUS:CONFIRMED');
        lines.push('END:VEVENT');
      });

      lines.push('END:VCALENDAR');
      const output = ContentService.createTextOutput(lines.join('\r\n'));
      if (params.preview === '1') {
        return output.setMimeType(ContentService.MimeType.TEXT);
      }
      return output
        .setMimeType(ContentService.MimeType.ICAL)
        .downloadAsFile('calendario-pastoral.ics');
    }

    return jsonResponse({
      ok: true,
      service: 'Portal Pastoral ESFER Salesianos · Automatización Drive + Recordatorios + IA + Feed ICS v4',
      status: 'activo',
    });
  } catch (err) {
    return ContentService.createTextOutput(
      'ERROR_DO_GET: ' + (err && err.stack ? err.stack : String(err))
    ).setMimeType(ContentService.MimeType.TEXT);
  }
}

// ============================================================================
// INSTALADOR DE DISPARADORES AUTOMÁTICOS (EJECUTAR 1 SOLA VEZ EN APPS SCRIPT)
// ============================================================================

/**
 * Selecciona esta función arriba en el editor de Apps Script y pulsa "Ejecutar" UNA sola vez.
 * Configura automáticamente:
 *  - Resumen semanal: todos los lunes entre 7:00 y 8:00 a.m.
 *  - Recordatorio 48 h antes: todos los días entre 8:00 y 9:00 a.m.
 */
function instalarDisparadoresAutomaticos() {
  const managed = {
    sendWeeklyDigest: true,
    sendUpcomingEventReminders: true,
    runWeeklyFullBackup: true,
    sendMonthlyExecutiveSummary: true,
    sendParticipantUpcomingReminders: true,
    sendPlantaFisicaReminders: true,
    syncAllPortalEventsToGoogleCalendar: true,
  };
  const existing = ScriptApp.getProjectTriggers();
  existing.forEach(function (t) {
    if (managed[t.getHandlerFunction()]) {
      ScriptApp.deleteTrigger(t);
    }
  });

  // 1) Resumen semanal: todos los lunes entre 7:00 y 8:00 a.m.
  ScriptApp.newTrigger('sendWeeklyDigest')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(7)
    .create();

  // 2) Recordatorio 48 h antes al equipo: todos los días entre 8:00 y 9:00 a.m.
  ScriptApp.newTrigger('sendUpcomingEventReminders')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .create();

  // 3) Respaldo completo semanal en Drive: todos los domingos entre 11:00 p.m. y medianoche
  ScriptApp.newTrigger('runWeeklyFullBackup')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SUNDAY)
    .atHour(23)
    .create();

  // 4) Corte mensual de evidencias: día 1 de cada mes entre 8:00 y 9:00 a.m.
  ScriptApp.newTrigger('sendMonthlyExecutiveSummary')
    .timeBased()
    .onMonthDay(1)
    .atHour(8)
    .create();

  // 5) Recordatorio 48 h antes a familias/alumnos inscritos: diario ~9:00 a.m.
  ScriptApp.newTrigger('sendParticipantUpcomingReminders')
    .timeBased()
    .everyDays(1)
    .atHour(9)
    .create();

  // 6) Aviso automático a Planta Física (1 a 5 días antes): diario ~9:00 a.m.
  ScriptApp.newTrigger('sendPlantaFisicaReminders')
    .timeBased()
    .everyDays(1)
    .atHour(9)
    .create();

  // 7) Respaldo de sincronización instantánea hacia Google Calendar cada 30 min
  ScriptApp.newTrigger('syncAllPortalEventsToGoogleCalendar')
    .timeBased()
    .everyMinutes(30)
    .create();

  Logger.log('7 disparadores instalados correctamente.');
}

function syncAllPortalEventsToGoogleCalendar() {
  Logger.log(JSON.stringify(runFullGoogleCalendarBackupSync_()));
}

function sendParticipantUpcomingReminders() {
  Logger.log(JSON.stringify(runParticipantUpcomingReminders_('', false)));
}

function sendPlantaFisicaReminders() {
  Logger.log(JSON.stringify(runPlantaFisicaReminders_('', false)));
}

/**
 * Función ejecutada automáticamente cada lunes por el disparador
 */
function sendWeeklyDigest() {
  const res = runWeeklyDigest_('');
  Logger.log(JSON.stringify(res));
}

/**
 * Función ejecutada automáticamente cada mañana por el disparador
 */
function sendUpcomingEventReminders() {
  const res = runUpcomingEventReminders_('', false);
  Logger.log(JSON.stringify(res));
}

/**
 * Función ejecutada automáticamente cada domingo a las 11:00 p.m. por el disparador
 */
function runWeeklyFullBackup() {
  const state = fetchPortalStateFromFirestore_();
  const evaluations = fetchFirestoreCollection_('evaluations');
  const registrations = fetchFirestoreCollection_('registrations');
  const marcoFormativo = fetchFirestoreCollection_('marcoFormativoResponses');

  const payload = {
    format: 'portal-pastoral-esfer-backup',
    version: 2,
    automatic: true,
    exportedAt: new Date().toISOString(),
    db: state,
    evaluations: evaluations,
    registrations: registrations,
    marcoFormativo: marcoFormativo,
  };

  const res = handleBackupFullDb_(payload);
  Logger.log('Respaldo semanal automático: ' + JSON.stringify(res));
}

/**
 * Función ejecutada automáticamente el día 1 de cada mes por el disparador
 */
function sendMonthlyExecutiveSummary() {
  const res = runMonthlyExecutiveSummary_('', false);
  Logger.log(JSON.stringify(res));
}

// ============================================================================
// LÓGICA DE RECORDATORIOS PROGRAMADOS (LEYENDO FIRESTORE EN VIVO)
// ============================================================================

function runWeeklyDigest_(overrideRecipients) {
  const state = fetchPortalStateFromFirestore_();
  const settings = state.portalSettings || {};
  const recipients = parseEmailList_(overrideRecipients || settings.reminderTeamEmails || '');

  if (recipients.length === 0) {
    return {
      ok: false,
      error: 'No hay correos configurados en "Correos para recordatorios" dentro del Portal Pastoral.',
    };
  }

  const todayStr = formatIsoDate_(new Date());
  const in7DaysStr = formatIsoDate_(addDays_(new Date(), 7));
  const in21DaysStr = formatIsoDate_(addDays_(new Date(), 21));

  const unified = buildUnifiedEventsFromState_(state);
  const weekEvents = unified.filter(function (ev) {
    return ev.date && ev.date >= todayStr && ev.date <= in7DaysStr;
  });

  const pendingCartas = (state.cartasDescriptivas || []).filter(function (c) {
    return (c.status || 'En planeación') === 'En planeación' && (!c.date || (c.date >= todayStr && c.date <= in21DaysStr));
  });

  const pendingTasks = (state.tasks || []).filter(function (t) {
    return !t.done;
  }).slice(0, 12);

  const html = buildWeeklyDigestEmailHtml_(todayStr, in7DaysStr, weekEvents, pendingCartas, pendingTasks);
  const subject = '📅 Resumen Semanal Pastoral ESFER (' + todayStr + ' al ' + in7DaysStr + ')';

  MailApp.sendEmail({
    to: recipients.join(','),
    subject: subject,
    htmlBody: html,
    name: 'Portal Pastoral ESFER Salesianos',
  });

  return {
    ok: true,
    message: 'Resumen semanal enviado a ' + recipients.length + ' correo(s) (' + weekEvents.length + ' eventos, ' + pendingTasks.length + ' pendientes).',
    recipients: recipients,
  };
}

function runUpcomingEventReminders_(overrideRecipients, forceSendIfEmpty) {
  const state = fetchPortalStateFromFirestore_();
  const settings = state.portalSettings || {};
  const finalRecipients = parseEmailList_(overrideRecipients || settings.reminderTeamEmails || '');

  if (finalRecipients.length === 0) {
    return {
      ok: false,
      error: 'No hay correos configurados en "Correos del equipo de Pastoral" dentro del Portal Pastoral.',
    };
  }

  const tomorrowStr = formatIsoDate_(addDays_(new Date(), 1));
  const dayAfterStr = formatIsoDate_(addDays_(new Date(), 2));

  const unified = buildUnifiedEventsFromState_(state);
  const upcoming = unified.filter(function (ev) {
    return ev.date === tomorrowStr || ev.date === dayAfterStr;
  });

  if (upcoming.length === 0 && !forceSendIfEmpty) {
    return {
      ok: true,
      skipped: true,
      message: 'Sin eventos para las próximas 48 horas (' + tomorrowStr + ' - ' + dayAfterStr + '). No se envió correo.',
    };
  }

  const html = buildUpcomingEmailHtml_(tomorrowStr, dayAfterStr, upcoming);
  const subject = upcoming.length > 0
    ? '⏰ Recordatorio 48 h · ' + upcoming.length + ' actividad(es) próxima(s) — Pastoral ESFER'
    : '⏰ Prueba de Recordatorio 48 h — Sin eventos próximos (Pastoral ESFER)';

  MailApp.sendEmail({
    to: finalRecipients.join(','),
    subject: subject,
    htmlBody: html,
    name: 'Portal Pastoral ESFER Salesianos',
  });

  return {
    ok: true,
    message: 'Recordatorio 48 h enviado a ' + finalRecipients.length + ' correo(s) (' + upcoming.length + ' actividad(es) encontradas).',
    recipients: finalRecipients,
  };
}

function buildWeeklyDigestEmailHtml_(fromDate, toDate, weekEvents, pendingCartas, pendingTasks) {
  const eventRows = weekEvents.map(function (ev) {
    return (
      '<tr>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#1A235A;white-space:nowrap;">' + esc_(ev.date) + (ev.startTime ? '<br/><span style="font-weight:400;color:#64748b;font-size:11px;">' + esc_(ev.startTime) + '</span>' : '') + '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;"><strong>' + esc_(ev.title) + '</strong>' + (ev.location ? '<br/><span style="color:#64748b;font-size:11px;">📍 ' + esc_(ev.location) + '</span>' : '') + '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:12px;">' + esc_(ev.plantel || 'General') + '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:11px;">' + esc_(ev.status || 'Programado') + '</td>' +
      '</tr>'
    );
  }).join('');

  const cartaItems = pendingCartas.map(function (c) {
    return '<li style="margin-bottom:6px;"><strong>' + esc_(c.name) + '</strong> (' + esc_(c.plantel || 'General') + ' · ' + esc_(c.date || 'Sin fecha') + ')</li>';
  }).join('');

  const taskItems = pendingTasks.map(function (t) {
    return '<li style="margin-bottom:6px;"><strong>' + esc_(t.title) + '</strong>' + (t.dueDate ? ' <span style="color:#b45309;">(Vence: ' + esc_(t.dueDate) + ')</span>' : '') + (t.plantel ? ' · ' + esc_(t.plantel) : '') + '</li>';
  }).join('');

  return (
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;background:#f8fafc;padding:20px;">' +
      '<div style="background:linear-gradient(135deg,#1A235A,#2B3890);color:#ffffff;padding:20px 24px;border-radius:16px 16px 0 0;">' +
        '<div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#FBBF24;">Departamento de Pastoral · ESFER Salesianos</div>' +
        '<h1 style="margin:6px 0 4px;font-size:20px;">Resumen Semanal de Actividades</h1>' +
        '<div style="font-size:12px;color:#e0e7ff;">Del ' + esc_(fromDate) + ' al ' + esc_(toDate) + '</div>' +
      '</div>' +
      '<div style="background:#ffffff;padding:20px 24px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 16px 16px;color:#1e293b;font-size:13px;line-height:1.5;">' +
        '<h2 style="font-size:14px;color:#1A235A;margin:0 0 10px;">📆 Agenda de esta semana (' + weekEvents.length + ')</h2>' +
        (weekEvents.length > 0
          ? '<table style="width:100%;border-collapse:collapse;margin-bottom:18px;font-size:12px;"><thead><tr style="background:#f1f5f9;text-align:left;"><th style="padding:7px 10px;">Fecha</th><th style="padding:7px 10px;">Actividad</th><th style="padding:7px 10px;">Plantel</th><th style="padding:7px 10px;">Estatus</th></tr></thead><tbody>' + eventRows + '</tbody></table>'
          : '<p style="color:#64748b;margin:0 0 18px;">No hay actividades registradas para los próximos 7 días.</p>') +

        '<h2 style="font-size:14px;color:#b45309;margin:0 0 8px;">📝 Cartas Descriptivas pendientes de aprobar (' + pendingCartas.length + ')</h2>' +
        (pendingCartas.length > 0
          ? '<ul style="padding-left:18px;margin:0 0 18px;font-size:12px;">' + cartaItems + '</ul>'
          : '<p style="color:#64748b;margin:0 0 18px;">¡Todas las cartas próximas están aprobadas!</p>') +

        '<h2 style="font-size:14px;color:#1A235A;margin:0 0 8px;">✅ Pendientes activos (' + pendingTasks.length + ')</h2>' +
        (pendingTasks.length > 0
          ? '<ul style="padding-left:18px;margin:0 0 20px;font-size:12px;">' + taskItems + '</ul>'
          : '<p style="color:#64748b;margin:0 0 20px;">No hay pendientes sin completar.</p>') +

        '<div style="text-align:center;margin-top:20px;">' +
          '<a href="' + PORTAL_PUBLIC_URL + '" style="display:inline-block;background:#2B3890;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:11px 22px;border-radius:10px;">Abrir Portal Pastoral</a>' +
        '</div>' +
      '</div>' +
    '</div>'
  );
}

function buildUpcomingEmailHtml_(tomorrowStr, dayAfterStr, upcoming) {
  const cards = upcoming.map(function (ev) {
    const labelDia = ev.date === tomorrowStr ? 'MAÑANA' : 'EN 2 DÍAS';
    const commissionsHtml = (ev.commissions || [])
      .filter(function (c) { return (c.who || '').trim() || (c.how || '').trim(); })
      .map(function (c) {
        return '<li><strong>' + esc_(c.what) + ':</strong> ' + esc_(c.who || 'Sin asignar') + (c.material ? ' · Material: ' + esc_(c.material) : '') + '</li>';
      }).join('');

    const plantaHtml = ev.plantaFisica && ev.plantaFisica.enabled !== false
      ? '<div style="margin-top:8px;padding:8px 10px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;font-size:12px;color:#065f46;"><strong>🔧 Requiere Planta Física:</strong> ' +
          (ev.plantaFisica.items || []).filter(function (i) { return i.quantity && String(i.quantity).toUpperCase() !== 'NO'; }).map(function (i) { return esc_(i.material) + ' (' + esc_(i.quantity) + ')'; }).join(', ') +
        '</div>'
      : '';

    return (
      '<div style="border:1px solid #cbd5e1;border-left:4px solid #2B3890;border-radius:10px;padding:14px;margin-bottom:14px;background:#ffffff;">' +
        '<div style="font-size:10px;font-weight:800;color:#2B3890;text-transform:uppercase;">' + labelDia + ' · ' + esc_(ev.date) + (ev.startTime ? ' · ' + esc_(ev.startTime) : '') + ' · Plantel ' + esc_(ev.plantel || 'General') + '</div>' +
        '<div style="font-size:15px;font-weight:800;color:#0f172a;margin:4px 0;">' + esc_(ev.title) + '</div>' +
        (ev.location ? '<div style="font-size:12px;color:#475569;">📍 Lugar: ' + esc_(ev.location) + '</div>' : '') +
        (ev.responsibleName ? '<div style="font-size:12px;color:#475569;">👤 Responsable(s): ' + esc_(ev.responsibleName) + '</div>' : '') +
        (commissionsHtml ? '<div style="margin-top:8px;font-size:12px;"><strong>Comisiones:</strong><ul style="margin:4px 0 0;padding-left:18px;">' + commissionsHtml + '</ul></div>' : '') +
        plantaHtml +
      '</div>'
    );
  }).join('');

  return (
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;background:#f8fafc;padding:20px;">' +
      '<div style="background:linear-gradient(135deg,#065f46,#047857);color:#ffffff;padding:20px 24px;border-radius:16px 16px 0 0;">' +
        '<div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#a7f3d0;">Recordatorio Automático · 48 horas antes</div>' +
        '<h1 style="margin:6px 0 4px;font-size:20px;">Actividades Próximas · Pastoral ESFER</h1>' +
        '<div style="font-size:12px;color:#d1fae5;">Fechas revisadas: ' + esc_(tomorrowStr) + ' y ' + esc_(dayAfterStr) + '</div>' +
      '</div>' +
      '<div style="background:#f8fafc;padding:18px 20px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 16px 16px;color:#1e293b;">' +
        (upcoming.length > 0
          ? cards
          : '<div style="background:#ffffff;border-radius:10px;padding:16px;text-align:center;color:#64748b;font-size:13px;">No hay actividades programadas para mañana ni pasado mañana. (Este correo solo se envió porque ejecutaste una prueba manual).</div>') +
        '<div style="text-align:center;margin-top:14px;">' +
          '<a href="' + PORTAL_PUBLIC_URL + '" style="display:inline-block;background:#2B3890;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:10px 20px;border-radius:10px;">Ver en Portal Pastoral</a>' +
        '</div>' +
      '</div>' +
    '</div>'
  );
}

// ============================================================================
// LECTOR EN VIVO DE FIRESTORE REST API (state_v1)
// ============================================================================

function fetchPortalStateFromFirestore_() {
  const url =
    'https://firestore.googleapis.com/v1/projects/' +
    FIREBASE_PROJECT_ID +
    '/databases/(default)/documents/portal_pastoral/state_v1';
  const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) {
    throw new Error('No se pudo leer Firestore (HTTP ' + resp.getResponseCode() + ').');
  }
  const json = JSON.parse(resp.getContentText());
  const state = decodeFirestoreFields_(json.fields || {});
  const isSharded = Boolean(state.portalSettings && state.portalSettings.shardedCollectionsReady);

  if (isSharded || !Array.isArray(state.cartasDescriptivas) || state.cartasDescriptivas.length === 0) {
    const shardedCartas = fetchFirestoreCollection_('portalCartas');
    if (shardedCartas.length > 0 || isSharded) state.cartasDescriptivas = shardedCartas;
  }
  if (isSharded || !Array.isArray(state.quickEvents) || state.quickEvents.length === 0) {
    const shardedQuick = fetchFirestoreCollection_('portalQuickEvents');
    if (shardedQuick.length > 0 || isSharded) state.quickEvents = shardedQuick;
  }
  if (isSharded || !Array.isArray(state.tasks) || state.tasks.length === 0) {
    const shardedTasks = fetchFirestoreCollection_('portalTasks');
    if (shardedTasks.length > 0 || isSharded) state.tasks = shardedTasks;
  }
  return state;
}

function fetchFirestoreCollection_(collectionName) {
  const results = [];
  let pageToken = '';
  try {
    do {
      let url =
        'https://firestore.googleapis.com/v1/projects/' +
        FIREBASE_PROJECT_ID +
        '/databases/(default)/documents/' +
        encodeURIComponent(collectionName) +
        '?pageSize=300';
      if (pageToken) {
        url += '&pageToken=' + encodeURIComponent(pageToken);
      }
      const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (resp.getResponseCode() !== 200) break;
      const json = JSON.parse(resp.getContentText());
      const docs = Array.isArray(json.documents) ? json.documents : [];
      docs.forEach(function (d) {
        const parts = String(d.name || '').split('/');
        const id = parts[parts.length - 1] || '';
        const decoded = decodeFirestoreFields_(d.fields || {});
        decoded.id = id;
        results.push(decoded);
      });
      pageToken = json.nextPageToken || '';
    } while (pageToken);
  } catch (e) {
    Logger.log('No se pudo leer colección ' + collectionName + ': ' + e);
  }
  return results;
}

// ============================================================================
// CONFIRMACIÓN AUTOMÁTICA POR CORREO AL INSCRIBIRSE (#3)
// ============================================================================

function handleSendRegistrationConfirmation_(ev, reg, cfg) {
  const email = String((reg && reg.email) || '').trim();
  if (!email || email.indexOf('@') < 1) {
    return { ok: true, skipped: true, message: 'Participante sin correo electrónico.' };
  }
  if (!ev || !ev.title) {
    return { ok: false, error: 'Faltan datos del evento.' };
  }

  const fecha = ev.date || '';
  const horario = [ev.startTime, ev.endTime].filter(Boolean).join(' - ');
  const lugar = ev.location || ('Plantel ' + (ev.plantel || 'General'));
  const instrucciones = (cfg && cfg.instructions) ? String(cfg.instructions).trim() : '';
  const requierePermiso = Boolean(cfg && cfg.fields && cfg.fields.trackPermission);

  const emailBadge = (cfg && cfg.emailBadge) ? String(cfg.emailBadge).trim() : 'Confirmación de Inscripción · Pastoral ESFER';
  const emailHeading = (cfg && cfg.emailHeading) ? String(cfg.emailHeading).trim() : '¡Inscripción Confirmada!';
  const emailHeaderBg = (cfg && cfg.emailHeaderBg) ? String(cfg.emailHeaderBg).trim() : 'linear-gradient(135deg,#065f46,#047857)';
  const emailIntro = (cfg && cfg.emailIntro)
    ? esc_(String(cfg.emailIntro).trim())
    : 'Hola <strong>' + esc_(reg.fullName || 'participante') + '</strong>, tu registro quedó confirmado correctamente. Aquí tienes los detalles del evento:';
  const emailSubject = (cfg && cfg.emailSubject)
    ? String(cfg.emailSubject).trim()
    : '✅ Confirmación de Inscripción · ' + ev.title + ' — Pastoral ESFER';
  const instructionsLabel = (cfg && cfg.emailInstructionsLabel) ? String(cfg.emailInstructionsLabel).trim() : 'Indicaciones:';

  const extraRows = Array.isArray(reg && reg.customAnswers)
    ? reg.customAnswers
        .filter(function (c) { return c && c.label && c.value; })
        .map(function (c) {
          return '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">' + esc_(c.label) + '</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(c.value) + '</td></tr>';
        })
        .join('')
    : '';

  const html =
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:20px;">' +
      '<div style="background:' + emailHeaderBg + ';color:#ffffff;padding:20px 24px;border-radius:16px 16px 0 0;">' +
        '<div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#fde047;">' + esc_(emailBadge) + '</div>' +
        '<h1 style="margin:6px 0 4px;font-size:20px;">' + esc_(emailHeading) + '</h1>' +
        '<div style="font-size:13px;color:#e0e7ff;">' + esc_(ev.title) + '</div>' +
      '</div>' +
      '<div style="background:#ffffff;padding:20px 24px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 16px 16px;color:#1e293b;font-size:13px;line-height:1.55;">' +
        '<p style="margin:0 0 12px;">' + emailIntro + '</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:16px;">' +
          (fecha ? '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;width:32%;">Fecha</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(fecha) + '</td></tr>' : '') +
          (horario ? '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">Hora</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(horario) + '</td></tr>' : '') +
          '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">Lugar</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(lugar) + '</td></tr>' +
          (reg.plantel ? '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">Plantel</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(reg.plantel) + '</td></tr>' : '') +
          (reg.level || reg.gradeGroup ? '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">Grupo</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_([reg.level, reg.gradeGroup].filter(Boolean).join(' · ')) + '</td></tr>' : '') +
          (reg.mjsGroup ? '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">MJS</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(reg.mjsGroup) + '</td></tr>' : '') +
          extraRows +
        '</table>' +
        (instrucciones ? '<div style="background:#f1f5f9;border-left:4px solid #2B3890;padding:10px 14px;border-radius:6px;margin-bottom:14px;font-size:12.5px;"><strong>' + esc_(instructionsLabel) + '</strong><br/>' + esc_(instrucciones) + '</div>' : '') +
        (requierePermiso ? '<div style="background:#fffbeb;border:1px solid #fcd34d;padding:10px 14px;border-radius:8px;margin-bottom:14px;font-size:12px;color:#92400e;"><strong>📄 Recordatorio importante:</strong> Esta actividad requiere entregar el formato de autorización firmado por padre, madre o tutor.</div>' : '') +
        '<p style="font-size:12px;color:#64748b;margin:0;text-align:center;"><em>«La caridad es paciente, la caridad es benigna»</em><br/>Departamento de Pastoral · ESFER Salesianos Chihuahua</p>' +
      '</div>' +
    '</div>';

  MailApp.sendEmail({
    to: email,
    subject: emailSubject,
    htmlBody: html,
    name: 'Departamento de Pastoral · ESFER Salesianos',
  });

  return { ok: true, message: 'Correo de confirmación enviado a ' + email };
}

function handleSendPayrollReportPdf_(report, recipientsRaw, logos) {
  const recipients = parseEmailList_(recipientsRaw || '');
  if (recipients.length === 0) {
    return { ok: false, error: 'Indica al menos un correo destinatario (Contabilidad / Estudios).' };
  }
  if (!report || !Array.isArray(report.rows)) {
    return { ok: false, error: 'Faltan los datos del reporte de puntualidad.' };
  }

  const startDate = String(report.startDate || '');
  const endDate = String(report.endDate || '');
  const coordName = String(report.coordinatorName || 'Departamento de Pastoral');
  const esferLogo = logos && logos.esfer ? '<img src="' + logos.esfer + '" style="height:44px;width:auto;" />' : '';
  const pastoralLogo = logos && logos.pastoral ? '<img src="' + logos.pastoral + '" style="height:44px;width:auto;" />' : '';

  const rowsHtml = report.rows.map(function (r) {
    const bonoBg = r.bono === 'SI' ? '#DCFCE7' : '#FEE2E2';
    const bonoFg = r.bono === 'SI' ? '#166534' : '#991B1B';
    const retBg = r.retardos === 'SI' ? '#FEF3C7' : '#F1F5F9';
    const retFg = r.retardos === 'SI' ? '#92400E' : '#475569';
    const falBg = r.faltas === 'SI' ? '#FEE2E2' : '#F1F5F9';
    const falFg = r.faltas === 'SI' ? '#991B1B' : '#475569';
    return '<tr>' +
      '<td style="padding:6px;border:1px solid #cbd5e1;text-align:center;font-weight:700;">' + esc_(r.no) + '</td>' +
      '<td style="padding:6px;border:1px solid #cbd5e1;font-weight:700;">' + esc_(r.name) + '</td>' +
      '<td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">' + esc_(r.plantel) + '</td>' +
      '<td style="padding:6px;border:1px solid #cbd5e1;text-align:center;"><span style="background:' + retBg + ';color:' + retFg + ';padding:2px 7px;border-radius:10px;font-weight:800;font-size:10px;">' + esc_(r.retardos) + '</span></td>' +
      '<td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">' + esc_(r.cuandoRetardos || '—') + '</td>' +
      '<td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">' + esc_(r.tiempo || '—') + '</td>' +
      '<td style="padding:6px;border:1px solid #cbd5e1;text-align:center;"><span style="background:' + falBg + ';color:' + falFg + ';padding:2px 7px;border-radius:10px;font-weight:800;font-size:10px;">' + esc_(r.faltas) + '</span></td>' +
      '<td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">' + esc_(r.cuandoFaltas || '—') + '</td>' +
      '<td style="padding:6px;border:1px solid #cbd5e1;text-align:center;"><span style="background:' + bonoBg + ';color:' + bonoFg + ';padding:2px 7px;border-radius:10px;font-weight:800;font-size:10px;">' + esc_(r.bono + (r.bonoNote ? ' ' + r.bonoNote : '')) + '</span></td>' +
      '<td style="padding:6px;border:1px solid #cbd5e1;">' + esc_(r.comentarios || '') + '</td>' +
    '</tr>';
  }).join('');

  const pdfHtml =
    '<!doctype html><html><head><meta charset="utf-8"><style>' +
    '@page{size:letter landscape;margin:0.5in;}' +
    'body{font-family:Arial,Helvetica,sans-serif;color:#1e293b;font-size:11px;}' +
    '</style></head><body>' +
    '<table style="width:100%;border-bottom:3px solid #2B3890;padding-bottom:8px;margin-bottom:12px;"><tr>' +
      '<td style="width:140px;">' + esferLogo + '</td>' +
      '<td style="text-align:center;"><div style="font-size:10px;font-weight:800;color:#2B3890;text-transform:uppercase;">Departamento de Pastoral · ESFER Salesianos Chihuahua</div>' +
      '<div style="font-size:17px;font-weight:900;color:#141D4F;margin-top:2px;">REPORTE DE PUNTUALIDAD Y ASISTENCIA</div></td>' +
      '<td style="width:140px;text-align:right;">' + pastoralLogo + '</td>' +
    '</tr></table>' +
    '<div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:7px 12px;margin-bottom:12px;font-size:11.5px;">' +
      '<strong>Periodo:</strong> Del ' + esc_(startDate) + ' al ' + esc_(endDate) + ' &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Personal:</strong> Tiempo Completo' +
    '</div>' +
    '<table style="width:100%;border-collapse:collapse;font-size:10.5px;">' +
      '<thead><tr style="background:#141D4F;color:#ffffff;">' +
        '<th style="padding:7px 5px;border:1px solid #141D4F;">No.</th>' +
        '<th style="padding:7px 5px;border:1px solid #141D4F;text-align:left;">Nombre</th>' +
        '<th style="padding:7px 5px;border:1px solid #141D4F;">Plantel</th>' +
        '<th style="padding:7px 5px;border:1px solid #141D4F;">Retardos</th>' +
        '<th style="padding:7px 5px;border:1px solid #141D4F;">¿Cuándo?</th>' +
        '<th style="padding:7px 5px;border:1px solid #141D4F;">Tiempo</th>' +
        '<th style="padding:7px 5px;border:1px solid #141D4F;">Faltas</th>' +
        '<th style="padding:7px 5px;border:1px solid #141D4F;">¿Cuándo?</th>' +
        '<th style="padding:7px 5px;border:1px solid #141D4F;">Bono</th>' +
        '<th style="padding:7px 5px;border:1px solid #141D4F;text-align:left;">Comentarios</th>' +
      '</tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
    '<div style="margin-top:28px;font-size:10.5px;color:#334155;">' +
      '<strong>Elaboró:</strong> ' + esc_(coordName) + ' · Departamento de Pastoral · ESFER Salesianos Chihuahua' +
    '</div></body></html>';

  const fileName = 'Reporte-Puntualidad-Pastoral-' + startDate + '-al-' + endDate + '.pdf';
  const pdfBlob = Utilities.newBlob(pdfHtml, 'text/html', fileName).getAs('application/pdf');
  pdfBlob.setName(fileName);

  const emailHtml =
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:20px;">' +
      '<div style="background:linear-gradient(135deg,#141D4F,#2B3890);color:#ffffff;padding:18px 22px;border-radius:14px 14px 0 0;">' +
        '<div style="font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#fde047;">Departamento de Pastoral · ESFER Salesianos</div>' +
        '<h1 style="margin:6px 0 4px;font-size:18px;">Reporte de Puntualidad y Asistencia</h1>' +
        '<div style="font-size:12.5px;color:#e0e7ff;">Periodo: Del ' + esc_(startDate) + ' al ' + esc_(endDate) + '</div>' +
      '</div>' +
      '<div style="background:#ffffff;padding:18px 22px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 14px 14px;color:#1e293b;font-size:13px;line-height:1.55;">' +
        '<p style="margin:0 0 10px;">Estimados compañeros de <strong>Contabilidad</strong> y <strong>Estudios / Disciplina</strong>:</p>' +
        '<p style="margin:0 0 12px;">Adjuntamos en formato <strong>PDF</strong> el Reporte de Puntualidad y Asistencia del Departamento de Pastoral correspondiente al periodo del <strong>' + esc_(startDate) + '</strong> al <strong>' + esc_(endDate) + '</strong>.</p>' +
        '<p style="margin:0;font-size:12px;color:#64748b;">Saludos cordiales,<br/><strong>' + esc_(coordName) + '</strong> · Departamento de Pastoral · ESFER Salesianos Chihuahua</p>' +
      '</div>' +
    '</div>';

  MailApp.sendEmail({
    to: recipients.join(','),
    subject: 'Reporte de Puntualidad y Asistencia · Pastoral (' + startDate + ' al ' + endDate + ')',
    htmlBody: emailHtml,
    attachments: [pdfBlob],
    name: 'Departamento de Pastoral · ESFER Salesianos',
  });

  return { ok: true, message: 'Reporte PDF enviado a ' + recipients.join(', ') };
}

// ============================================================================
// CORTE MENSUAL AUTOMÁTICO DE EVIDENCIAS (#5)
// ============================================================================

function runMonthlyExecutiveSummary_(overrideRecipients, useCurrentMonth) {
  const state = fetchPortalStateFromFirestore_();
  const settings = state.portalSettings || {};
  const recipients = parseEmailList_(overrideRecipients || settings.reminderTeamEmails || '');

  if (recipients.length === 0) {
    return {
      ok: false,
      error: 'No hay correos configurados en "Correos del equipo de Pastoral" dentro del Portal Pastoral.',
    };
  }

  const now = new Date();
  const targetYear = useCurrentMonth
    ? now.getFullYear()
    : (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());
  const targetMonth = useCurrentMonth
    ? now.getMonth()
    : (now.getMonth() === 0 ? 11 : now.getMonth() - 1);

  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];
  const monthPrefix = targetYear + '-' + String(targetMonth + 1).padStart(2, '0');
  const monthLabel = monthNames[targetMonth] + ' ' + targetYear;

  const cartas = (Array.isArray(state.cartasDescriptivas) ? state.cartasDescriptivas : []).filter(function (c) {
    return String(c.date || '').indexOf(monthPrefix) === 0;
  });
  const byPlantel = {};
  cartas.forEach(function (c) {
    const p = c.plantel === 'Otro' && c.customPlantel ? c.customPlantel : (c.plantel || 'General');
    byPlantel[p] = (byPlantel[p] || 0) + 1;
  });

  const allEvals = fetchFirestoreCollection_('evaluations');
  const monthEvals = allEvals.filter(function (e) {
    return String(e.submittedAt || e.eventDate || '').indexOf(monthPrefix) === 0;
  });
  const evalRatings = monthEvals.map(function (e) { return Number(e.averageRating || 0); }).filter(function (n) { return n > 0; });
  const avgEval = evalRatings.length > 0
    ? (evalRatings.reduce(function (a, b) { return a + b; }, 0) / evalRatings.length).toFixed(2)
    : '—';

  const allRegs = fetchFirestoreCollection_('registrations');
  const monthRegs = allRegs.filter(function (r) {
    return String(r.registeredAt || r.eventDate || '').indexOf(monthPrefix) === 0;
  });
  const attendedRegs = monthRegs.filter(function (r) { return Boolean(r.attended); }).length;

  const allMarco = fetchFirestoreCollection_('marcoFormativoResponses');
  const gradesSet = {};
  allMarco.forEach(function (m) {
    if (m.grade) gradesSet[m.grade] = true;
  });
  const coveredGrades = Object.keys(gradesSet).length;

  const plantelRows = Object.keys(byPlantel).map(function (p) {
    return '<tr><td style="padding:6px 10px;border:1px solid #e2e8f0;font-weight:700;">' + esc_(p) + '</td><td style="padding:6px 10px;border:1px solid #e2e8f0;text-align:center;font-weight:800;color:#2B3890;">' + byPlantel[p] + '</td></tr>';
  }).join('');

  const html =
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;background:#f8fafc;padding:20px;">' +
      '<div style="background:linear-gradient(135deg,#1A235A,#2B3890);color:#ffffff;padding:22px 24px;border-radius:16px 16px 0 0;">' +
        '<div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#FBBF24;">Corte Mensual de Evidencias · Pastoral ESFER</div>' +
        '<h1 style="margin:6px 0 4px;font-size:21px;">Resumen Ejecutivo · ' + esc_(monthLabel) + '</h1>' +
        '<div style="font-size:12px;color:#e0e7ff;">Consolidado automático de actividades, evaluaciones, inscripciones y Marco Formativo</div>' +
      '</div>' +
      '<div style="background:#ffffff;padding:20px 24px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 16px 16px;color:#1e293b;font-size:13px;line-height:1.5;">' +
        '<table style="width:100%;border-collapse:separate;border-spacing:8px;margin:0 -8px 16px;"><tr>' +
          '<td style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:12px;padding:12px;text-align:center;width:25%;"><div style="font-size:22px;font-weight:900;color:#1A235A;">' + cartas.length + '</div><div style="font-size:10px;font-weight:700;color:#4338ca;text-transform:uppercase;">Cartas del mes</div></td>' +
          '<td style="background:#fef3c7;border:1px solid #fde68a;border-radius:12px;padding:12px;text-align:center;width:25%;"><div style="font-size:22px;font-weight:900;color:#92400e;">' + monthEvals.length + '</div><div style="font-size:10px;font-weight:700;color:#b45309;text-transform:uppercase;">Evaluaciones (Prom. ' + avgEval + ')</div></td>' +
          '<td style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;padding:12px;text-align:center;width:25%;"><div style="font-size:22px;font-weight:900;color:#065f46;">' + monthRegs.length + '</div><div style="font-size:10px;font-weight:700;color:#047857;text-transform:uppercase;">Inscritos (' + attendedRegs + ' asist.)</div></td>' +
          '<td style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;padding:12px;text-align:center;width:25%;"><div style="font-size:22px;font-weight:900;color:#0f172a;">' + coveredGrades + '/18</div><div style="font-size:10px;font-weight:700;color:#475569;text-transform:uppercase;">Marco Formativo (' + allMarco.length + ')</div></td>' +
        '</tr></table>' +
        '<h2 style="font-size:14px;color:#1A235A;margin:0 0 8px;">🏫 Cartas Descriptivas por Plantel (' + esc_(monthLabel) + ')</h2>' +
        (plantelRows
          ? '<table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:18px;"><thead><tr style="background:#f1f5f9;text-align:left;"><th style="padding:6px 10px;border:1px solid #e2e8f0;">Plantel</th><th style="padding:6px 10px;border:1px solid #e2e8f0;text-align:center;width:30%;">Actividades</th></tr></thead><tbody>' + plantelRows + '</tbody></table>'
          : '<p style="color:#64748b;font-size:12px;margin:0 0 18px;">Sin Cartas Descriptivas fechadas en ' + esc_(monthLabel) + '.</p>') +
        '<div style="text-align:center;margin-top:16px;">' +
          '<a href="' + PORTAL_PUBLIC_URL + '" style="display:inline-block;background:#2B3890;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:11px 22px;border-radius:10px;">Ver detalles en Portal Pastoral</a>' +
        '</div>' +
      '</div>' +
    '</div>';

  MailApp.sendEmail({
    to: recipients.join(','),
    subject: '📊 Corte Mensual de Evidencias · ' + monthLabel + ' — Pastoral ESFER',
    htmlBody: html,
    name: 'Portal Pastoral ESFER Salesianos',
  });

  return {
    ok: true,
    message: 'Corte mensual (' + monthLabel + ') enviado a ' + recipients.length + ' correo(s).',
  };
}

function decodeFirestoreFields_(fields) {
  const out = {};
  Object.keys(fields || {}).forEach(function (k) {
    out[k] = decodeFirestoreValue_(fields[k]);
  });
  return out;
}

function decodeFirestoreValue_(val) {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map(decodeFirestoreValue_);
  }
  if ('mapValue' in val) {
    return decodeFirestoreFields_(val.mapValue.fields || {});
  }
  return null;
}

function buildUnifiedEventsFromState_(state) {
  const cartas = Array.isArray(state.cartasDescriptivas) ? state.cartasDescriptivas : [];
  const linked = {};
  cartas.forEach(function (c) {
    if (c.linkedQuickEventId) linked[c.linkedQuickEventId] = true;
  });

  const fromCartas = cartas.map(function (c) {
    return {
      id: c.id,
      title: c.name || 'Actividad',
      date: c.date || '',
      endDate: c.endDate || '',
      startTime: c.startTime || '',
      endTime: c.endTime || '',
      description: c.objective || '',
      visibility: c.visibility || 'interno',
      plantel: c.plantel === 'Otro' && c.customPlantel ? c.customPlantel : (c.plantel || 'General'),
      location: c.location || '',
      status: c.status || 'En planeación',
      responsibleName: Array.isArray(c.responsibleNames) && c.responsibleNames.length
        ? c.responsibleNames.join(', ')
        : (c.responsibleName || c.designer || ''),
      commissions: c.commissions || [],
      plantaFisica: c.plantaFisica || null,
    };
  });

  const fromQuick = (Array.isArray(state.quickEvents) ? state.quickEvents : [])
    .filter(function (e) { return !linked[e.id]; })
    .map(function (e) {
      return {
        id: e.id,
        title: e.title || 'Evento',
        date: e.date || '',
        endDate: e.endDate || '',
        startTime: e.startTime || '',
        endTime: e.endTime || '',
        description: e.description || '',
        visibility: e.visibility || 'interno',
        plantel: e.plantel || 'General',
        location: e.location || '',
        status: e.status || 'Programado',
        responsibleName: '',
        commissions: [],
        plantaFisica: null,
      };
    });

  return fromCartas.concat(fromQuick).sort(function (a, b) {
    return String(a.date || '').localeCompare(String(b.date || ''));
  });
}

function parseEmailList_(str) {
  return String(str || '')
    .split(/[,;\n]+/)
    .map(function (s) { return s.trim(); })
    .filter(function (s) { return s.indexOf('@') > 0; });
}

function formatIsoDate_(date) {
  return Utilities.formatDate(date, TIMEZONE, 'yyyy-MM-dd');
}

function addDays_(date, days) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

// ============================================================================
// ENVÍO AUTOMÁTICO POR CORREO: CARTA DESCRIPTIVA + PLANTA FÍSICA (CON PDF)
// ============================================================================

function handleSendCartaEmail_(carta, clientLogos, recipientsRaw, plantaRecipientsRaw, customMessage) {
  if (!carta || !carta.name) {
    return { ok: false, error: 'Faltan los datos de la Carta Descriptiva.' };
  }

  const cartaRecipients = parseEmailList_(recipientsRaw);
  const plantaRecipients = parseEmailList_(plantaRecipientsRaw);
  const hasPlanta = Boolean(carta.plantaFisica && carta.plantaFisica.enabled !== false);

  if (cartaRecipients.length === 0 && (!hasPlanta || plantaRecipients.length === 0)) {
    return {
      ok: false,
      error: 'Agrega al menos un correo destinatario válido para enviar la Carta Descriptiva.',
    };
  }

  const displayPlantel =
    carta.plantel === 'Otro' && carta.customPlantel ? carta.customPlantel : (carta.plantel || 'General');
  const datePrefix = String(carta.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const safeTitle = sanitizeFileName_(carta.name);

  const logos = {
    esfer: (clientLogos && clientLogos.esfer) ? clientLogos.esfer : fetchLogoDataUri_(LOGO_ESFER_URL),
    pastoral: (clientLogos && clientLogos.pastoral) ? clientLogos.pastoral : fetchLogoDataUri_(LOGO_PASTORAL_URL),
  };

  const sentCartaTo = [];
  const sentPlantaTo = [];

  if (cartaRecipients.length > 0) {
    const cartaFileName = datePrefix + '_' + safeTitle + '.pdf';
    const cartaHtml = buildCartaHtml_(carta, logos);
    const cartaBlob = Utilities.newBlob(cartaHtml, 'text/html', 'carta.html').getAs('application/pdf');
    cartaBlob.setName(cartaFileName);

    const emailHtml = buildCartaNotificationEmailHtml_(carta, displayPlantel, customMessage);
    MailApp.sendEmail({
      to: cartaRecipients.join(','),
      subject: '📋 Carta Descriptiva · ' + carta.name + ' (' + displayPlantel + ' · ' + datePrefix + ')',
      htmlBody: emailHtml,
      attachments: [cartaBlob],
      name: 'Departamento de Pastoral · ESFER Salesianos',
    });
    cartaRecipients.forEach(function (e) { sentCartaTo.push(e); });
  }

  if (hasPlanta && plantaRecipients.length > 0) {
    const pf = carta.plantaFisica;
    const plantaFileName = datePrefix + '_PlantaFisica_' + safeTitle + '.pdf';
    const plantaHtml = buildPlantaFisicaStandaloneHtml_(carta, pf, logos);
    const plantaBlob = Utilities.newBlob(plantaHtml, 'text/html', 'planta.html').getAs('application/pdf');
    plantaBlob.setName(plantaFileName);

    const pfEmailHtml = buildPlantaNotificationEmailHtml_(carta, pf, displayPlantel, customMessage);
    MailApp.sendEmail({
      to: plantaRecipients.join(','),
      subject: '🔧 Solicitud Planta Física · ' + carta.name + ' (' + displayPlantel + ' · ' + datePrefix + ')',
      htmlBody: pfEmailHtml,
      attachments: [plantaBlob],
      name: 'Departamento de Pastoral · ESFER Salesianos',
    });
    plantaRecipients.forEach(function (e) { sentPlantaTo.push(e); });
  }

  const parts = [];
  if (sentCartaTo.length > 0) parts.push('Carta enviada a ' + sentCartaTo.length + ' correo(s)');
  if (sentPlantaTo.length > 0) parts.push('Planta Física enviada a ' + sentPlantaTo.length + ' correo(s)');

  return {
    ok: true,
    sentCartaTo: sentCartaTo,
    sentPlantaTo: sentPlantaTo,
    message: parts.join(' · '),
  };
}

function buildCartaNotificationEmailHtml_(c, displayPlantel, customMessage) {
  const fecha = c.endDate && c.endDate > c.date ? (c.date + ' al ' + c.endDate) : (c.date || '');
  const horario = [c.startTime, c.endTime].filter(Boolean).join(' - ');
  const responsables = Array.isArray(c.responsibleNames) && c.responsibleNames.length
    ? c.responsibleNames.join(', ')
    : (c.responsibleName || c.designer || '—');

  return (
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:620px;margin:0 auto;background:#f8fafc;padding:20px;">' +
      '<div style="background:linear-gradient(135deg,#1A235A,#2B3890);color:#ffffff;padding:20px 24px;border-radius:16px 16px 0 0;">' +
        '<div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#FBBF24;">Departamento de Pastoral · ESFER Salesianos</div>' +
        '<h1 style="margin:6px 0 4px;font-size:19px;">' + esc_(c.name || '') + '</h1>' +
        '<div style="font-size:12px;color:#e0e7ff;">Plantel ' + esc_(displayPlantel) + ' · ' + esc_(c.status || 'En planeación') + '</div>' +
      '</div>' +
      '<div style="background:#ffffff;padding:20px 24px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 16px 16px;color:#1e293b;font-size:13px;line-height:1.5;">' +
        (customMessage ? '<div style="background:#eef2ff;border-left:4px solid #2B3890;padding:10px 14px;border-radius:6px;margin-bottom:16px;font-size:12.5px;color:#1e293b;">' + esc_(customMessage) + '</div>' : '') +
        '<p style="margin:0 0 12px;">Te compartimos adjunta en formato PDF la <strong>Carta Descriptiva oficial</strong> de la siguiente actividad:</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:16px;">' +
          '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;width:28%;">Fecha</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(fecha || '—') + '</td></tr>' +
          '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">Horario</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(horario || '—') + '</td></tr>' +
          '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">Lugar</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(c.location || '—') + '</td></tr>' +
          '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">Responsable(s)</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(responsables) + '</td></tr>' +
          '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">Objetivo</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(c.objective || '—') + '</td></tr>' +
        '</table>' +
        '<p style="font-size:12px;color:#64748b;margin:0;">📎 El archivo PDF adjunto contiene el horario completo, comisiones y (si aplica) la solicitud de Planta Física.</p>' +
      '</div>' +
    '</div>'
  );
}

function buildPlantaNotificationEmailHtml_(c, pf, displayPlantel, customMessage) {
  const dateVal = pf.date || (c.endDate && c.endDate > c.date ? (c.date + ' al ' + c.endDate) : (c.date || ''));
  const timeVal = pf.time || [c.startTime, c.endTime].filter(Boolean).join(' - ');
  const itemRows = (pf.items || [])
    .filter(function (it) { return it.material && (it.quantity || it.observations); })
    .map(function (it) {
      return '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;font-weight:700;">' + esc_(it.material) + '</td><td style="padding:6px 8px;border:1px solid #e2e8f0;text-align:center;">' + esc_(it.quantity || '—') + '</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(it.observations || '—') + '</td></tr>';
    }).join('');

  return (
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:620px;margin:0 auto;background:#f8fafc;padding:20px;">' +
      '<div style="background:linear-gradient(135deg,#065f46,#047857);color:#ffffff;padding:20px 24px;border-radius:16px 16px 0 0;">' +
        '<div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#a7f3d0;">Solicitud de Eventos · Planta Física</div>' +
        '<h1 style="margin:6px 0 4px;font-size:19px;">' + esc_(pf.reason || c.name || '') + '</h1>' +
        '<div style="font-size:12px;color:#d1fae5;">Plantel ' + esc_(displayPlantel) + ' · ' + esc_(dateVal) + '</div>' +
      '</div>' +
      '<div style="background:#ffffff;padding:20px 24px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 16px 16px;color:#1e293b;font-size:13px;line-height:1.5;">' +
        (customMessage ? '<div style="background:#ecfdf5;border-left:4px solid #047857;padding:10px 14px;border-radius:6px;margin-bottom:16px;font-size:12.5px;">' + esc_(customMessage) + '</div>' : '') +
        '<p style="margin:0 0 12px;">Solicitamos de su valioso apoyo con el siguiente mobiliario/equipo (se adjunta formato oficial en PDF):</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:14px;">' +
          '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;width:28%;">Fecha y Hora</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(dateVal) + (timeVal ? ' · ' + esc_(timeVal) : '') + '</td></tr>' +
          '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">Lugar</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(pf.location || c.location || '—') + '</td></tr>' +
          '<tr><td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:700;">Encargado</td><td style="padding:6px 8px;border:1px solid #e2e8f0;">' + esc_(pf.manager || c.responsibleName || c.designer || '—') + '</td></tr>' +
        '</table>' +
        (itemRows ? '<table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;"><thead><tr style="background:#ecfdf5;text-align:left;"><th style="padding:6px 8px;border:1px solid #e2e8f0;">Material</th><th style="padding:6px 8px;border:1px solid #e2e8f0;">Cantidad</th><th style="padding:6px 8px;border:1px solid #e2e8f0;">Observaciones</th></tr></thead><tbody>' + itemRows + '</tbody></table>' : '') +
        (pf.notes ? '<p style="font-size:12px;margin:0 0 10px;"><strong>Notas:</strong> ' + esc_(pf.notes) + '</p>' : '') +
        '<p style="font-size:12px;color:#64748b;margin:0;">¡Muchas gracias por su apoyo!</p>' +
      '</div>' +
    '</div>'
  );
}

// ============================================================================
// RESPALDO 1: CARTA DESCRIPTIVA (+ PLANTA FÍSICA) EN PDF EN GOOGLE DRIVE
// ============================================================================

function handleBackupCartaPdf_(carta, clientLogos) {
  if (!carta || !carta.name) {
    return { ok: false, error: 'Faltan los datos de la Carta Descriptiva.' };
  }

  const root = getOrCreateFolder_(DriveApp.getRootFolder(), ROOT_FOLDER_NAME);
  const cartasRoot = getOrCreateFolder_(root, 'Cartas Descriptivas');
  const datePrefix = String(carta.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const cycleName = 'Ciclo ' + resolveCycleFromCarta_(carta, datePrefix);
  const cycleCartasFolder = getOrCreateFolder_(cartasRoot, cycleName);
  const plantelName = sanitizeFolderName_(
    carta.plantel === 'Otro' && carta.customPlantel ? carta.customPlantel : carta.plantel || 'General'
  );
  const plantelFolder = getOrCreateFolder_(cycleCartasFolder, plantelName);

  const safeTitle = sanitizeFileName_(carta.name);
  const cartaFileName = datePrefix + '_' + safeTitle + '.pdf';

  const logos = {
    esfer: (clientLogos && clientLogos.esfer) ? clientLogos.esfer : fetchLogoDataUri_(LOGO_ESFER_URL),
    pastoral: (clientLogos && clientLogos.pastoral) ? clientLogos.pastoral : fetchLogoDataUri_(LOGO_PASTORAL_URL),
  };

  const cartaHtml = buildCartaHtml_(carta, logos);
  const cartaBlob = Utilities.newBlob(cartaHtml, 'text/html', 'carta.html').getAs('application/pdf');
  cartaBlob.setName(cartaFileName);

  const cartaFile = saveOrReplaceFile_(plantelFolder, cartaFileName, cartaBlob);

  let plantaFileUrl = '';
  let plantaFileName = '';

  if (carta.plantaFisica && carta.plantaFisica.enabled !== false) {
    const plantaRoot = getOrCreateFolder_(root, 'Planta Física');
    const cyclePlantaFolder = getOrCreateFolder_(plantaRoot, cycleName);
    const plantaPlantelFolder = getOrCreateFolder_(cyclePlantaFolder, plantelName);
    plantaFileName = datePrefix + '_PlantaFisica_' + safeTitle + '.pdf';

    const plantaHtml = buildPlantaFisicaStandaloneHtml_(carta, carta.plantaFisica, logos);
    const plantaBlob = Utilities.newBlob(plantaHtml, 'text/html', 'planta.html').getAs('application/pdf');
    plantaBlob.setName(plantaFileName);

    const plantaFile = saveOrReplaceFile_(plantaPlantelFolder, plantaFileName, plantaBlob);
    plantaFileUrl = plantaFile.getUrl();
  }

  return {
    ok: true,
    cartaFileName: cartaFileName,
    cartaFileUrl: cartaFile.getUrl(),
    plantaFileName: plantaFileName,
    plantaFileUrl: plantaFileUrl,
    folderUrl: plantelFolder.getUrl(),
  };
}

// ============================================================================
// RESPALDO 2: BASE DE DATOS COMPLETA (JSON) EN GOOGLE DRIVE
// ============================================================================

function handleBackupFullDb_(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Payload de respaldo vacío.' };
  }

  const root = getOrCreateFolder_(DriveApp.getRootFolder(), ROOT_FOLDER_NAME);
  const dbFolder = getOrCreateFolder_(root, 'Respaldos de Base de Datos');

  const now = new Date();
  const stamp = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd_HH-mm');
  const fileName = 'respaldo-portal-pastoral-' + stamp + '.json';

  const jsonString = JSON.stringify(payload, null, 2);
  const blob = Utilities.newBlob(jsonString, 'application/json', fileName);
  const file = saveOrReplaceFile_(dbFolder, fileName, blob);

  return {
    ok: true,
    fileName: fileName,
    fileUrl: file.getUrl(),
    folderUrl: dbFolder.getUrl(),
  };
}

// ============================================================================
// PLANTILLAS HTML -> PDF (FIELES A PrintableCarta.jsx y PrintablePlantaFisica.jsx)
// ============================================================================

function buildCartaHtml_(c, logos) {
  const displayPlantel =
    c.plantel === 'Otro' && c.customPlantel ? c.customPlantel : (c.plantel || 'General');
  const fechaStr =
    (c.date || '') +
    (c.endDate && c.endDate > c.date ? ' al ' + c.endDate : '') +
    (c.startTime ? ' (' + c.startTime + ' - ' + (c.endTime || '') + ')' : '');
  const calendarioLabel = c.visibility === 'publico' ? 'Evento Público' : 'Evento Interno';

  const esaDim = c.esaDimensionName || c.esaDimensionId || 'Sin asignar';
  const esaSub = c.esaSubdimensionName ? ' — ' + c.esaSubdimensionName : '';
  const pepsalArea = c.pepsalAreaName || c.pepsalAreaId || 'Sin asignar';
  const pepsalReto = c.pepsalRetoLabel ? ' · ' + c.pepsalRetoLabel : '';

  const scheduleRows = (c.schedule || []).map(function (row) {
    return (
      '<tr>' +
        '<td style="font-weight:600;">' + esc_(row.time || '') + '</td>' +
        '<td>' + esc_(row.what || '') + '</td>' +
        '<td>' + esc_(row.where || '') + '</td>' +
        '<td>' + esc_(row.responsible || '') + '</td>' +
      '</tr>'
    );
  }).join('');

  const rawCommissions = c.commissions || [];
  const hasStages = rawCommissions.some(function (r) { return Boolean(r.stage); });
  let commissionRows = '';
  if (!hasStages) {
    commissionRows = rawCommissions.map(function (row) {
      return (
        '<tr>' +
          '<td style="font-weight:700;background:#f8fafc;">' + esc_(row.what || '') + '</td>' +
          '<td>' + esc_(row.who || '') + '</td>' +
          '<td>' + esc_(row.how || '') + '</td>' +
          '<td>' + esc_(row.material || '') + '</td>' +
        '</tr>'
      );
    }).join('');
  } else {
    ['Previo', 'Durante', 'Después'].forEach(function (st) {
      const items = rawCommissions.filter(function (r) { return (r.stage || 'Previo') === st; });
      if (items.length === 0) return;
      commissionRows +=
        '<tr><td colspan="4" style="background:#e2e8f0;text-align:center;font-weight:800;text-transform:uppercase;letter-spacing:0.5px;color:#1A235A;font-size:9.5px;padding:4px 8px;">' + esc_(st) + '</td></tr>';
      items.forEach(function (row) {
        commissionRows +=
          '<tr>' +
            '<td style="font-weight:700;background:#f8fafc;">' + esc_(row.what || '') + '</td>' +
            '<td>' + esc_(row.who || '') + '</td>' +
            '<td>' + esc_(row.how || '') + '</td>' +
            '<td>' + esc_(row.material || '') + '</td>' +
          '</tr>';
      });
    });
  }

  const logoEsferTag = logos && logos.esfer
    ? '<img src="' + logos.esfer + '" style="height:44px;width:auto;display:block;" />'
    : '';

  const plantaSection =
    c.plantaFisica && c.plantaFisica.enabled !== false
      ? '<div style="page-break-before:always;">' + buildPlantaFisicaBody_(c, c.plantaFisica, logos) + '</div>'
      : '';

  return (
    '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><style>' +
      '@page{size:letter;margin:12mm;}' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;font-size:10.5px;line-height:1.35;margin:0;padding:0;background:#ffffff;}' +
      'table{border-collapse:collapse;width:100%;}' +
      '.header-tbl{border-bottom:2px solid #2B3890;margin-bottom:12px;}' +
      '.header-tbl td{border:none;padding:0 0 8px 0;vertical-align:middle;}' +
      '.main-title{font-size:15px;font-weight:900;color:#1A235A;text-transform:uppercase;margin:0;letter-spacing:-0.2px;}' +
      '.main-sub{font-size:9.5px;font-weight:600;color:#475569;margin:2px 0 0 0;}' +
      '.meta-right{text-align:right;font-size:9.5px;color:#475569;line-height:1.45;}' +
      '.meta-right strong{color:#1e293b;}' +
      '.grid-tbl{margin-bottom:12px;}' +
      '.grid-tbl td{border:1px solid #94a3b8;padding:5px 8px;vertical-align:top;}' +
      '.lbl{background:#f1f5f9;font-weight:700;color:#0f172a;}' +
      '.sec-bar-blue{background:#2B3890;color:#ffffff;font-weight:800;text-transform:uppercase;letter-spacing:0.4px;padding:5px 10px;font-size:10.5px;}' +
      '.sec-bar-deep{background:#1A235A;color:#ffffff;font-weight:800;text-transform:uppercase;letter-spacing:0.4px;padding:5px 10px;font-size:10.5px;}' +
      '.data-tbl{margin-bottom:14px;}' +
      '.data-tbl th{background:#f1f5f9;color:#0f172a;font-weight:700;text-align:left;border:1px solid #94a3b8;padding:5px 8px;}' +
      '.data-tbl td{border:1px solid #94a3b8;padding:5px 8px;vertical-align:top;}' +
      '.sig-tbl{margin-top:34px;page-break-inside:avoid;}' +
      '.sig-tbl td{border:none;width:50%;text-align:center;padding:0 24px;vertical-align:top;}' +
      '.sig-line{border-top:1px solid #64748b;padding-top:5px;font-weight:700;color:#0f172a;}' +
      '.sig-sub{font-size:9.5px;color:#64748b;margin-top:2px;}' +
    '</style></head><body>' +
      '<table class="header-tbl"><tr>' +
        '<td style="width:65%;">' +
          '<table style="width:auto;"><tr>' +
            (logoEsferTag ? '<td style="border:none;padding:0 10px 0 0;vertical-align:middle;">' + logoEsferTag + '</td>' : '') +
            '<td style="border:none;padding:0;vertical-align:middle;">' +
              '<p class="main-title">ESFER SALESIANOS — Carta descriptiva</p>' +
              '<p class="main-sub">Departamento de Pastoral · Chihuahua, Chih.</p>' +
            '</td>' +
          '</tr></table>' +
        '</td>' +
        '<td class="meta-right" style="width:35%;">' +
          '<div><strong>Plantel / Sede:</strong> ' + esc_(displayPlantel) + '</div>' +
          '<div><strong>Estatus:</strong> ' + esc_(c.status || 'En planeación') + '</div>' +
          '<div><strong>Calendario:</strong> ' + esc_(calendarioLabel) + '</div>' +
        '</td>' +
      '</tr></table>' +

      '<table class="grid-tbl">' +
        '<tr>' +
          '<td class="lbl" style="width:22%;">NOMBRE DE LA EXPERIENCIA</td>' +
          '<td colspan="3" style="font-weight:800;font-size:11.5px;">' + esc_(c.name || '') + '</td>' +
        '</tr>' +
        '<tr>' +
          '<td class="lbl">PLANTEL / SEDE</td>' +
          '<td style="width:28%;">' + esc_(displayPlantel) + '</td>' +
          '<td class="lbl" style="width:20%;">FECHA Y HORARIO</td>' +
          '<td>' + esc_(fechaStr) + '</td>' +
        '</tr>' +
        '<tr>' +
          '<td class="lbl">LUGAR</td>' +
          '<td>' + esc_(c.location || '') + '</td>' +
          '<td class="lbl">DISEÑA LA EXPERIENCIA</td>' +
          '<td>' + esc_(c.designer || '') + '</td>' +
        '</tr>' +
        '<tr>' +
          '<td class="lbl">OBJETIVO</td>' +
          '<td colspan="3">' + esc_(c.objective || '') + '</td>' +
        '</tr>' +
        '<tr>' +
          '<td class="lbl">VINCULACIÓN MODELO ESA</td>' +
          '<td colspan="3"><strong>' + esc_(esaDim) + '</strong>' + esc_(esaSub) + '</td>' +
        '</tr>' +
        '<tr>' +
          '<td class="lbl">CONEXIÓN CON PEPSAL (CICLO 26-27)</td>' +
          '<td colspan="3">' +
            '<div><strong>Dimensión CEP:</strong> ' + esc_(pepsalArea) + esc_(pepsalReto) + '</div>' +
            (c.pepsalIntervention ? '<div style="margin-top:2px;"><strong>Intervención:</strong> ' + esc_(c.pepsalIntervention) + '</div>' : '') +
            (c.pepsalObjective ? '<div style="margin-top:2px;color:#334155;"><strong>Enfoque:</strong> ' + esc_(c.pepsalObjective) + '</div>' : '') +
          '</td>' +
        '</tr>' +
      '</table>' +

      '<div class="sec-bar-blue">HORARIO DE LA ACTIVIDAD</div>' +
      '<table class="data-tbl">' +
        '<thead><tr>' +
          '<th style="width:16%;">Hora</th>' +
          '<th style="width:42%;">¿Qué sucede?</th>' +
          '<th style="width:21%;">¿Dónde?</th>' +
          '<th style="width:21%;">Responsable</th>' +
        '</tr></thead>' +
        '<tbody>' + (scheduleRows || '<tr><td colspan="4">&nbsp;</td></tr>') + '</tbody>' +
      '</table>' +

      '<div class="sec-bar-deep">COMISIONES</div>' +
      '<table class="data-tbl">' +
        '<thead><tr>' +
          '<th style="width:22%;">¿Qué?</th>' +
          '<th style="width:20%;">Responsable (¿Quién?)</th>' +
          '<th style="width:34%;">Proceso (¿Cómo?)</th>' +
          '<th style="width:24%;">Material (¿Con qué?)</th>' +
        '</tr></thead>' +
        '<tbody>' + (commissionRows || '<tr><td colspan="4">&nbsp;</td></tr>') + '</tbody>' +
      '</table>' +

      '<table class="sig-tbl"><tr>' +
        '<td>' +
          '<div class="sig-line">' + esc_(c.designer || 'Diseña la experiencia') + '</div>' +
          '<div class="sig-sub">Responsable de Planeación</div>' +
        '</td>' +
        '<td>' +
          '<div class="sig-line">Vo. Bo. Departamento de Pastoral / Dirección</div>' +
          '<div class="sig-sub">ESFER Salesianos Chihuahua' + (c.approvedBy ? ' · Aprobada por ' + esc_(c.approvedBy) : '') + '</div>' +
        '</td>' +
      '</tr></table>' +

      plantaSection +
    '</body></html>'
  );
}

function buildPlantaFisicaBody_(carta, pf, logos) {
  const displayPlantel =
    pf.plantel === 'Otro' && pf.customPlantel
      ? pf.customPlantel
      : (pf.plantel || (carta.plantel === 'Otro' && carta.customPlantel ? carta.customPlantel : carta.plantel) || 'ESFER Salesianos');

  const dateVal =
    pf.date ||
    (carta.endDate && carta.endDate > carta.date ? (carta.date + ' al ' + carta.endDate) : (carta.date || ''));
  const managerVal = pf.manager || carta.responsibleName || carta.designer || '';
  const locationVal = pf.location || carta.location || '';
  const reasonVal = pf.reason || carta.name || '';
  const timeVal = pf.time || [carta.startTime, carta.endTime].filter(Boolean).join(' - ');

  const items = Array.isArray(pf.items) ? pf.items : [];
  const extraBlankRows = Math.max(0, 9 - items.length);

  const logoEsferTag = logos && logos.esfer
    ? '<img src="' + logos.esfer + '" style="height:52px;width:auto;display:inline-block;" />'
    : '';
  const logoPastoralTag = logos && logos.pastoral
    ? '<img src="' + logos.pastoral + '" style="height:58px;width:auto;display:inline-block;" />'
    : '';

  const itemRows = items.map(function (item) {
    return (
      '<tr>' +
        '<td style="border:1px solid #1e293b;padding:5px 10px;font-weight:600;">' + esc_(item.material || '') + '</td>' +
        '<td style="border:1px solid #1e293b;padding:5px 10px;text-align:center;">' + esc_(item.quantity || '') + '</td>' +
        '<td style="border:1px solid #1e293b;padding:5px 10px;">' + esc_(item.observations || '') + '</td>' +
      '</tr>'
    );
  }).join('');

  let blankRows = '';
  for (let i = 0; i < extraBlankRows; i++) {
    blankRows +=
      '<tr>' +
        '<td style="border:1px solid #1e293b;padding:8px 10px;">&nbsp;</td>' +
        '<td style="border:1px solid #1e293b;padding:8px 10px;">&nbsp;</td>' +
        '<td style="border:1px solid #1e293b;padding:8px 10px;">&nbsp;</td>' +
      '</tr>';
  }

  return (
    '<table style="width:100%;border-collapse:collapse;border:1px solid #1e293b;font-size:11.5px;color:#0f172a;">' +
      '<tbody>' +
        '<tr>' +
          '<td style="border:1px solid #1e293b;padding:10px;width:28%;text-align:center;vertical-align:middle;">' + logoEsferTag + '</td>' +
          '<td style="border:1px solid #1e293b;padding:10px;width:44%;text-align:center;vertical-align:middle;">' +
            '<div style="font-size:16px;font-weight:700;color:#0f172a;">Solicitud de eventos Planta Física</div>' +
          '</td>' +
          '<td style="border:1px solid #1e293b;padding:10px;width:28%;text-align:center;vertical-align:middle;">' + logoPastoralTag + '</td>' +
        '</tr>' +
        '<tr>' +
          '<td colspan="3" style="border:1px solid #1e293b;padding:7px 10px;text-align:center;font-size:14px;font-weight:600;">' + esc_(displayPlantel) + '</td>' +
        '</tr>' +
        '<tr><td colspan="3" style="border:1px solid #1e293b;height:16px;">&nbsp;</td></tr>' +
        '<tr><td style="border:1px solid #1e293b;padding:6px 10px;font-weight:600;width:22%;">Fecha</td><td colspan="2" style="border:1px solid #1e293b;padding:6px 10px;">' + esc_(dateVal) + '</td></tr>' +
        '<tr><td style="border:1px solid #1e293b;padding:6px 10px;font-weight:600;">Encargado</td><td colspan="2" style="border:1px solid #1e293b;padding:6px 10px;">' + esc_(managerVal) + '</td></tr>' +
        '<tr><td style="border:1px solid #1e293b;padding:6px 10px;font-weight:600;">Lugar</td><td colspan="2" style="border:1px solid #1e293b;padding:6px 10px;">' + esc_(locationVal) + '</td></tr>' +
        '<tr><td style="border:1px solid #1e293b;padding:6px 10px;font-weight:600;">Motivo</td><td colspan="2" style="border:1px solid #1e293b;padding:6px 10px;">' + esc_(reasonVal) + '</td></tr>' +
        '<tr><td style="border:1px solid #1e293b;padding:6px 10px;font-weight:600;">Hora</td><td colspan="2" style="border:1px solid #1e293b;padding:6px 10px;">' + esc_(timeVal) + '</td></tr>' +
        '<tr><td colspan="3" style="border:1px solid #1e293b;padding:6px 10px;text-align:center;font-weight:600;background:#f8fafc;">Mobiliario</td></tr>' +
        '<tr>' +
          '<td style="border:1px solid #1e293b;padding:6px 10px;font-weight:600;width:22%;">Material</td>' +
          '<td style="border:1px solid #1e293b;padding:6px 10px;font-weight:600;width:16%;">Cantidad</td>' +
          '<td style="border:1px solid #1e293b;padding:6px 10px;font-weight:600;width:62%;">Observaciones</td>' +
        '</tr>' +
        itemRows +
        blankRows +
        '<tr><td colspan="3" style="border:1px solid #1e293b;padding:6px 10px;text-align:center;font-weight:600;background:#f8fafc;">Notas</td></tr>' +
        '<tr><td colspan="3" style="border:1px solid #1e293b;padding:10px;min-height:44px;vertical-align:top;">' + (pf.notes ? esc_(pf.notes) : '&nbsp;') + '</td></tr>' +
      '</tbody>' +
    '</table>'
  );
}

function buildPlantaFisicaStandaloneHtml_(carta, pf, logos) {
  return (
    '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><style>' +
      '@page{size:letter;margin:12mm;}' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:0;padding:0;background:#ffffff;}' +
    '</style></head><body>' +
      buildPlantaFisicaBody_(carta, pf, logos) +
    '</body></html>'
  );
}

// ============================================================================
// UTILIDADES
// ============================================================================

function fetchLogoDataUri_(url) {
  try {
    const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (resp.getResponseCode() !== 200) return '';
    const blob = resp.getBlob();
    const mime = blob.getContentType() || 'image/png';
    return 'data:' + mime + ';base64,' + Utilities.base64Encode(blob.getBytes());
  } catch (e) {
    return '';
  }
}

function resolveCycleFromCarta_(carta, datePrefix) {
  if (carta && carta.cycleId && /^\d{4}-\d{4}$/.test(String(carta.cycleId))) {
    return String(carta.cycleId);
  }
  const m = String(datePrefix || '').match(/^(\d{4})-(\d{2})/);
  if (!m) return '2026-2027';
  const y = Number(m[1]);
  const mo = Number(m[2]);
  return mo >= 8 ? (y + '-' + (y + 1)) : ((y - 1) + '-' + y);
}

function getOrCreateFolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent.createFolder(name);
}

function saveOrReplaceFile_(folder, fileName, blob) {
  const existing = folder.getFilesByName(fileName);
  while (existing.hasNext()) {
    existing.next().setTrashed(true);
  }
  return folder.createFile(blob);
}

function sanitizeFileName_(str) {
  return String(str || 'Sin_titulo')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'Sin_titulo';
}

function sanitizeFolderName_(str) {
  return String(str || 'General').replace(/[\\/:*?"<>|]/g, '-').trim() || 'General';
}

function esc_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br/>');
}

// ============================================================================
// RECORDATORIO 48H A FAMILIAS INSCRITAS Y AVISO A PLANTA FÍSICA
// ============================================================================

function runParticipantUpcomingReminders_(overrideTestEmail, forceIfEmpty) {
  const state = fetchPortalStateFromFirestore_();
  const settings = state.portalSettings || {};
  if (!overrideTestEmail && settings.autoRemindRegistered48h === false) {
    return { ok: true, skipped: true, message: 'Recordatorio a familias desactivado.' };
  }
  const tomorrow = formatIsoDate_(addDays_(new Date(), 1));
  const dayAfter = formatIsoDate_(addDays_(new Date(), 2));
  const events = buildUnifiedEventsFromState_(state).filter(function (ev) {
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

  const eventIds = {};
  events.forEach(function (e) { eventIds[e.id] = e; });
  const regs = fetchFirestoreCollection_('registrations');
  let sent = 0;
  const testRecipients = parseEmailList_(overrideTestEmail || '');

  regs.forEach(function (r) {
    const ev = eventIds[r.eventId];
    if (!ev) return;
    const toEmail = testRecipients.length > 0 ? testRecipients[0] : String(r.email || '').trim();
    if (!toEmail || toEmail.indexOf('@') < 1) return;
    if (testRecipients.length > 0 && sent >= 1) return;
    MailApp.sendEmail({
      to: toEmail,
      subject: '⏰ Recordatorio · ' + ev.title + ' (' + ev.date + ') — Pastoral ESFER',
      htmlBody:
        '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:18px;background:#f8fafc;">' +
          '<div style="background:#1A235A;color:#fff;padding:16px 20px;border-radius:12px 12px 0 0;">' +
            '<div style="font-size:11px;color:#fde047;font-weight:700;">RECORDATORIO 48 HORAS ANTES</div>' +
            '<h2 style="margin:4px 0 0;font-size:18px;">' + esc_(ev.title) + '</h2>' +
          '</div>' +
          '<div style="background:#fff;padding:18px 20px;border:1px solid #e2e8f0;border-radius:0 0 12px 12px;font-size:13px;color:#1e293b;">' +
            '<p>Hola <strong>' + esc_(r.fullName || 'familia') + '</strong>, te recordamos los detalles de tu actividad:</p>' +
            '<ul>' +
              '<li><strong>Fecha:</strong> ' + esc_(ev.date) + '</li>' +
              (ev.startTime ? '<li><strong>Horario:</strong> ' + esc_(ev.startTime) + (ev.endTime ? ' - ' + esc_(ev.endTime) : '') + '</li>' : '') +
              (ev.location ? '<li><strong>Lugar:</strong> ' + esc_(ev.location) + '</li>' : '') +
              (r.passCode ? '<li><strong>Folio de pase:</strong> ' + esc_(r.passCode) + '</li>' : '') +
            '</ul>' +
            '<p><a href="' + PORTAL_PUBLIC_URL + '/#/mis-pases">Consultar mis pases en línea</a></p>' +
          '</div>' +
        '</div>',
      name: 'Departamento de Pastoral · ESFER Salesianos',
    });
    sent++;
  });

  if (sent === 0 && forceIfEmpty && overrideTestEmail) {
    MailApp.sendEmail({
      to: overrideTestEmail,
      subject: 'Prueba Recordatorio 48h a Familias (Sin inscritos en próximos eventos)',
      htmlBody: '<p>Hay eventos en los próximos 2 días, pero aún no tienen registros con correo (o las reglas privadas bloquearon la lectura directa sin OAuth).</p>',
      name: 'Portal Pastoral ESFER Salesianos',
    });
    return { ok: true, message: 'Correo de prueba enviado a ' + overrideTestEmail + '.' };
  }

  return { ok: true, message: 'Recordatorio 48h enviado a ' + sent + ' participante(s).' };
}

function runPlantaFisicaReminders_(overrideRecipients, forceIfEmpty) {
  const state = fetchPortalStateFromFirestore_();
  const settings = state.portalSettings || {};
  if (!overrideRecipients && settings.autoRemindPlantaFisica === false) {
    return { ok: true, skipped: true, message: 'Aviso automático a Planta Física desactivado.' };
  }
  const minDate = formatIsoDate_(addDays_(new Date(), 1));
  const maxDate = formatIsoDate_(addDays_(new Date(), 5));
  const cartas = (state.cartasDescriptivas || []).filter(function (c) {
    return (
      c.status === 'Aprobado' &&
      c.date >= minDate &&
      c.date <= maxDate &&
      c.plantaFisica &&
      c.plantaFisica.enabled !== false &&
      Array.isArray(c.plantaFisica.items) &&
      c.plantaFisica.items.some(function (i) {
        return i.quantity && String(i.quantity).toUpperCase() !== 'NO';
      })
    );
  });
  if (cartas.length === 0) {
    if (forceIfEmpty && overrideRecipients) {
      MailApp.sendEmail({
        to: overrideRecipients,
        subject: 'Prueba Aviso Planta Física (Sin actividades próximas)',
        htmlBody: '<p>No hay Cartas Descriptivas aprobadas con requerimientos de Planta Física entre ' + esc_(minDate) + ' y ' + esc_(maxDate) + '.</p>',
        name: 'Portal Pastoral ESFER Salesianos',
      });
      return { ok: true, message: 'Prueba de Planta Física enviada a ' + overrideRecipients + '.' };
    }
    return { ok: true, skipped: true, message: 'No hay cartas aprobadas con Planta Física en los próximos 5 días.' };
  }
  let sent = 0;
  const overrideList = parseEmailList_(overrideRecipients || '');
  const pfMap = settings.plantaFisicaEmails || {};
  cartas.forEach(function (c) {
    const recipients = overrideList.length > 0 ? overrideList : parseEmailList_(pfMap[c.plantel] || pfMap.General || '');
    if (recipients.length === 0) return;
    const rows = c.plantaFisica.items
      .filter(function (i) { return i.quantity && String(i.quantity).toUpperCase() !== 'NO'; })
      .map(function (i) { return '<li><strong>' + esc_(i.material) + ':</strong> ' + esc_(i.quantity) + '</li>'; })
      .join('');
    MailApp.sendEmail({
      to: recipients.join(','),
      subject: '🔧 Solicitud Planta Física (' + c.date + ') · ' + c.name + ' [' + (c.plantel || 'General') + ']',
      htmlBody:
        '<div style="font-family:Arial,sans-serif;font-size:13px;">' +
          '<h3>Recordatorio de requerimientos de Planta Física</h3>' +
          '<p><strong>Actividad:</strong> ' + esc_(c.name) + '<br/><strong>Fecha:</strong> ' + esc_(c.date) + ' · ' + esc_(c.startTime || '') + '<br/><strong>Lugar:</strong> ' + esc_(c.location || '') + '</p>' +
          '<ul>' + rows + '</ul>' +
        '</div>',
      name: 'Portal Pastoral ESFER Salesianos',
    });
    sent++;
  });
  return { ok: true, message: 'Aviso de Planta Física enviado para ' + sent + ' actividad(es).' };
}

// ============================================================================
// MÓDULO ASISTENTE IA (GOOGLE GEMINI · REQUIERE GEMINI_API_KEY EN PROPIEDADES)
// ============================================================================

function discoverGeminiFlashModels_(apiKey) {
  try {
    const listRes = UrlFetchApp.fetch(
      'https://generativelanguage.googleapis.com/v1beta/models',
      {
        method: 'get',
        headers: { 'x-goog-api-key': apiKey },
        muteHttpExceptions: true,
      }
    );
    if (listRes.getResponseCode() !== 200) return [];
    const data = JSON.parse(listRes.getContentText());
    const models = Array.isArray(data && data.models) ? data.models : [];
    const ids = [];
    for (let i = 0; i < models.length; i++) {
      const m = models[i];
      const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
      const name = String(m.name || '').replace(/^models\//, '');
      if (methods.indexOf('generateContent') !== -1 && /flash/i.test(name) && !/lite|image|tts|audio/i.test(name)) {
        ids.push(name);
      }
    }
    return ids.reverse();
  } catch (e) {
    return [];
  }
}

function callGeminiWithFallback_(apiKey, contents, generationConfig) {
  const models = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest'];
  let discovered = false;
  let lastError = 'No se pudo obtener respuesta de Gemini.';

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const endpoint =
      'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) +
      ':generateContent';

    const res = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': apiKey },
      payload: JSON.stringify({
        contents: contents,
        generationConfig: generationConfig || { temperature: 0.45 },
      }),
      muteHttpExceptions: true,
    });

    const code = res.getResponseCode();
    const bodyText = res.getContentText();
    if (code >= 200 && code < 300) {
      const json = JSON.parse(bodyText);
      const raw =
        (json &&
          json.candidates &&
          json.candidates[0] &&
          json.candidates[0].content &&
          json.candidates[0].content.parts &&
          json.candidates[0].content.parts[0] &&
          json.candidates[0].content.parts[0].text) ||
        '';
      return { ok: true, model: model, text: String(raw || '').trim() };
    }

    lastError = 'Gemini HTTP ' + code + ': ' + bodyText.slice(0, 250);
    const isRetryable = code === 404 || code === 429 || code === 500 || code === 502 || code === 503 || code === 504;
    if (!isRetryable) {
      break;
    }
    if (!discovered && i === models.length - 1) {
      discovered = true;
      const extra = discoverGeminiFlashModels_(apiKey);
      for (let j = 0; j < extra.length; j++) {
        if (models.indexOf(extra[j]) === -1) models.push(extra[j]);
      }
    }
    if (i < models.length - 1) {
      Utilities.sleep(450);
    }
  }
  return { ok: false, error: lastError };
}

function handleGenerateMjsSession_(data) {
  const apiKey = String(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '').trim();
  if (!apiKey) return { ok: false, error: 'Falta GEMINI_API_KEY en Propiedades del Script.' };
  const prompt = String((data && data.prompt) || '').trim();
  if (!prompt) return { ok: false, error: 'Falta el prompt para generar la sesión MJS.' };
  const out = callGeminiWithFallback_(
    apiKey,
    [{ role: 'user', parts: [{ text: prompt }] }],
    { temperature: 0.75, responseMimeType: 'application/json' }
  );
  if (!out.ok) return out;
  const clean = out.text.replace(/^\s*```json\s*/i, '').replace(/^\s*```\s*/i, '').replace(/\s*```\s*$/i, '').trim();
  return { ok: true, model: out.model, session: JSON.parse(clean) };
}

function handleTranscribeMeetingAudio_(data) {
  const apiKey = String(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '').trim();
  if (!apiKey) return { ok: false, error: 'Falta GEMINI_API_KEY en Propiedades del Script.' };
  const audioBase64 = String((data && data.audioBase64) || '').trim();
  const mimeType = String((data && data.mimeType) || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const blockIndex = Number((data && data.blockIndex) || 1);
  const meetingTitle = String((data && data.meetingTitle) || 'Reunión de Pastoral').trim();
  if (!audioBase64) return { ok: false, error: 'Falta el bloque de audio para transcribir.' };

  const prompt =
    'Transcribe en español de México este audio presencial correspondiente al bloque #' +
    blockIndex +
    ' de la reunión "' +
    meetingTitle +
    '" del Departamento de Pastoral (ESFER Salesianos Chihuahua). ' +
    'Separa por párrafos claros según cambios de tema o intervención (sin inventar datos ni nombres que no se escuchen). ' +
    'Si hay frases poco audibles, indícalo brevemente con [inaudible]. Devuelve solo la transcripción limpia en texto plano.';

  const out = callGeminiWithFallback_(
    apiKey,
    [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType: mimeType, data: audioBase64 } }] }],
    { temperature: 0.2 }
  );
  if (!out.ok) return out;
  return { ok: true, model: out.model, transcript: out.text };
}

function handleGenerateMeetingMinutes_(data) {
  const apiKey = String(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '').trim();
  if (!apiKey) return { ok: false, error: 'Falta GEMINI_API_KEY en Propiedades del Script.' };
  const prompt = String((data && data.prompt) || '').trim();
  if (!prompt) return { ok: false, error: 'Falta el prompt para generar la minuta y presentación.' };
  const out = callGeminiWithFallback_(
    apiKey,
    [{ role: 'user', parts: [{ text: prompt }] }],
    { temperature: 0.45, responseMimeType: 'application/json' }
  );
  if (!out.ok) return out;
  const clean = out.text.replace(/^\s*```json\s*/i, '').replace(/^\s*```\s*/i, '').replace(/\s*```\s*$/i, '').trim();
  return { ok: true, model: out.model, result: JSON.parse(clean) };
}

function handleRunAiJsonPrompt_(data) {
  const apiKey = String(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '').trim();
  if (!apiKey) return { ok: false, error: 'Falta GEMINI_API_KEY en Propiedades del Script.' };
  const prompt = String((data && data.prompt) || '').trim();
  if (!prompt) return { ok: false, error: 'Falta el prompt.' };
  const out = callGeminiWithFallback_(
    apiKey,
    [{ role: 'user', parts: [{ text: prompt }] }],
    { temperature: 0.45, responseMimeType: 'application/json' }
  );
  if (!out.ok) return out;
  const clean = out.text.replace(/^\s*```json\s*/i, '').replace(/^\s*```\s*/i, '').replace(/\s*```\s*$/i, '').trim();
  return { ok: true, model: out.model, result: JSON.parse(clean) };
}

// ============================================================================
// SINCRONIZACIÓN INSTANTÁNEA EN GOOGLE CALENDAR NATIVO (CalendarApp)
// ============================================================================

function resolveGoogleCalendar_(calendarIdOverride) {
  const calId = String(
    calendarIdOverride ||
    PropertiesService.getScriptProperties().getProperty('TEAM_GOOGLE_CALENDAR_ID') ||
    ''
  ).trim();
  if (!calId) {
    throw new Error('Falta configurar el ID de Google Calendar del Equipo (TEAM_GOOGLE_CALENDAR_ID).');
  }
  const cal = CalendarApp.getCalendarById(calId);
  if (!cal) {
    throw new Error('No se pudo abrir el calendario "' + calId + '". Verifica que exista y pertenezca o esté compartido con permiso de edición a esta cuenta.');
  }
  return cal;
}

function parseChihuahuaDateTime_(dateStr, timeStr, fallbackHhMm) {
  const m = String(timeStr || '').match(/(\d{1,2}):(\d{2})/);
  const hh = m ? Math.min(23, Math.max(0, Number(m[1]))) : Number(fallbackHhMm.slice(0, 2));
  const mm = m ? Math.min(59, Math.max(0, Number(m[2]))) : Number(fallbackHhMm.slice(3, 5));
  const hhmm = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  return Utilities.parseDate(String(dateStr).slice(0, 10) + ' ' + hhmm, TIMEZONE, 'yyyy-MM-dd HH:mm');
}

function buildCalendarEventPayload_(ev) {
  const dateStr = String((ev && ev.date) || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const endDateStr =
    ev.endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(ev.endDate)) && ev.endDate >= dateStr
      ? String(ev.endDate).slice(0, 10)
      : dateStr;
  const title = String(ev.title || 'Evento Pastoral').trim() + ' (' + String(ev.plantel || 'General') + ')';
  const description = [
    ev.description || '',
    ev.category ? 'Categoría: ' + ev.category : '',
    ev.plantel ? 'Plantel: ' + ev.plantel : '',
    ev.visibility === 'publico' ? 'Visibilidad: Público' : 'Visibilidad: Interno',
  ].filter(Boolean).join('\n');
  const location = String(ev.location || '').trim();
  const hasTime = /\d{1,2}:\d{2}/.test(String(ev.startTime || ''));

  let startDt;
  let endDt;
  if (hasTime) {
    startDt = parseChihuahuaDateTime_(dateStr, ev.startTime, '09:00');
    endDt = parseChihuahuaDateTime_(endDateStr, ev.endTime || ev.startTime, '11:00');
    if (endDt.getTime() <= startDt.getTime()) {
      endDt = new Date(startDt.getTime() + 2 * 60 * 60 * 1000);
    }
  } else {
    startDt = parseChihuahuaDateTime_(dateStr, '00:00', '00:00');
    const endDayBase = parseChihuahuaDateTime_(endDateStr, '00:00', '00:00');
    endDt = new Date(endDayBase.getTime() + 24 * 60 * 60 * 1000);
  }

  const hash = [
    title,
    hasTime ? 'T' : 'D',
    startDt.getTime(),
    endDt.getTime(),
    location,
    description,
  ].join('|');

  return {
    id: String(ev.id || ''),
    title: title,
    description: description,
    location: location,
    isAllDay: !hasTime,
    startDt: startDt,
    endDt: endDt,
    hash: hash,
  };
}

function buildCalendarTagMap_(cal) {
  const winStart = new Date('2025-01-01T00:00:00Z');
  const winEnd = new Date('2029-12-31T23:59:59Z');
  const existing = cal.getEvents(winStart, winEnd);
  const map = {};
  existing.forEach(function (gEv) {
    const pid = String(gEv.getTag('portalEventId') || '').trim();
    if (!pid) return;
    if (map[pid]) {
      // Limpia posible duplicado antiguo
      try { gEv.deleteEvent(); } catch (e) {}
      return;
    }
    map[pid] = gEv;
  });
  return map;
}

function upsertOneCalendarEvent_(cal, ev, tagMap) {
  const payload = buildCalendarEventPayload_(ev);
  if (!payload || !payload.id) return 'skipped';
  const existing = tagMap[payload.id] || null;

  if (existing) {
    const prevHash = String(existing.getTag('portalSyncHash') || '');
    if (prevHash === payload.hash) return 'unchanged';

    if (Boolean(existing.isAllDayEvent()) !== payload.isAllDay) {
      existing.deleteEvent();
    } else {
      existing.setTitle(payload.title);
      if (payload.isAllDay) {
        existing.setAllDayDates(payload.startDt, payload.endDt);
      } else {
        existing.setTime(payload.startDt, payload.endDt);
      }
      existing.setDescription(payload.description);
      existing.setLocation(payload.location);
      existing.setTag('portalSyncHash', payload.hash);
      Utilities.sleep(140);
      return 'updated';
    }
  }

  const created = payload.isAllDay
    ? cal.createAllDayEvent(payload.title, payload.startDt, payload.endDt, {
        description: payload.description,
        location: payload.location,
      })
    : cal.createEvent(payload.title, payload.startDt, payload.endDt, {
        description: payload.description,
        location: payload.location,
      });
  created.setTag('portalEventId', payload.id);
  created.setTag('portalSyncHash', payload.hash);
  tagMap[payload.id] = created;
  Utilities.sleep(140);
  return existing ? 'updated' : 'created';
}

function handleSyncGoogleCalendarEvent_(data) {
  const cal = resolveGoogleCalendar_(data && data.calendarId);
  const op = String((data && data.operation) || 'upsert');
  const ev = (data && data.event) || {};
  const targetId = String(ev.id || (data && data.eventId) || '').trim();
  if (!targetId) {
    return { ok: false, error: 'Falta el ID del evento.' };
  }

  const tagMap = buildCalendarTagMap_(cal);
  if (op === 'delete') {
    const existing = tagMap[targetId];
    if (existing) {
      existing.deleteEvent();
      return { ok: true, operation: 'deleted', id: targetId };
    }
    return { ok: true, operation: 'not_found', id: targetId };
  }

  const status = upsertOneCalendarEvent_(cal, ev, tagMap);
  return { ok: true, operation: status, id: targetId };
}

function isCalendarRateLimitError_(err) {
  const msg = String(err && err.message ? err.message : err || '').toLowerCase();
  return (
    msg.indexOf('demasiados calendarios o eventos') !== -1 ||
    msg.indexOf('too many calendars or calendar events') !== -1 ||
    msg.indexOf('service invoked too many times') !== -1 ||
    msg.indexOf('rate limit') !== -1
  );
}

function handleSyncGoogleCalendarBatch_(data) {
  const cal = resolveGoogleCalendar_(data && data.calendarId);
  const events = Array.isArray(data && data.events) ? data.events : [];
  const tagMap = buildCalendarTagMap_(cal);
  const stats = { created: 0, updated: 0, unchanged: 0, skipped: 0, deletedOrphans: 0 };
  let rateLimited = false;
  let rateLimitMessage = '';

  for (let i = 0; i < events.length; i++) {
    try {
      const res = upsertOneCalendarEvent_(cal, events[i], tagMap);
      if (stats[res] !== undefined) stats[res]++;
    } catch (err) {
      if (isCalendarRateLimitError_(err)) {
        rateLimited = true;
        rateLimitMessage = err && err.message ? err.message : String(err);
        break;
      }
      throw err;
    }
  }

  if (!rateLimited && data && data.purgeOrphans && Array.isArray(data.allValidIds)) {
    const validSet = {};
    data.allValidIds.forEach(function (id) { validSet[String(id)] = true; });
    const pids = Object.keys(tagMap);
    for (let j = 0; j < pids.length; j++) {
      const pid = pids[j];
      if (!validSet[pid]) {
        try {
          tagMap[pid].deleteEvent();
          stats.deletedOrphans++;
          Utilities.sleep(100);
        } catch (err) {
          if (isCalendarRateLimitError_(err)) {
            rateLimited = true;
            rateLimitMessage = err && err.message ? err.message : String(err);
            break;
          }
        }
      }
    }
  }

  return {
    ok: true,
    rateLimited: rateLimited,
    rateLimitMessage: rateLimitMessage,
    stats: stats,
  };
}

function runFullGoogleCalendarBackupSync_() {
  const state = fetchPortalStateFromFirestore_();
  const settings = state.portalSettings || {};
  const calId = String(
    PropertiesService.getScriptProperties().getProperty('TEAM_GOOGLE_CALENDAR_ID') ||
    settings.googleTeamCalendarId ||
    ''
  ).trim();
  if (!calId) {
    return { ok: true, skipped: true, message: 'Sin TEAM_GOOGLE_CALENDAR_ID configurado.' };
  }
  const cal = resolveGoogleCalendar_(calId);
  const tagMap = buildCalendarTagMap_(cal);
  const todayIso = formatIsoDate_(new Date());
  // Prioriza eventos futuros (hoy en adelante) antes que históricos
  const events = buildUnifiedEventsFromState_(state).sort(function (a, b) {
    const aUp = String(a.date || '') >= todayIso ? 0 : 1;
    const bUp = String(b.date || '') >= todayIso ? 0 : 1;
    if (aUp !== bUp) return aUp - bUp;
    return String(a.date || '').localeCompare(String(b.date || ''));
  });
  const validSet = {};
  const stats = { created: 0, updated: 0, unchanged: 0, deletedOrphans: 0 };
  let mutations = 0;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev && ev.id) validSet[String(ev.id)] = true;
    const payload = buildCalendarEventPayload_(ev);
    if (!payload || !payload.id) continue;
    const existing = tagMap[payload.id];
    if (existing && String(existing.getTag('portalSyncHash') || '') === payload.hash) {
      stats.unchanged++;
      continue;
    }
    if (mutations >= 25) break; // Lotes suaves de 25 para no saturar la cuota de Google Calendar
    try {
      const res = upsertOneCalendarEvent_(cal, ev, tagMap);
      if (stats[res] !== undefined) stats[res]++;
      mutations++;
    } catch (err) {
      if (isCalendarRateLimitError_(err)) break;
      throw err;
    }
  }

  if (mutations < 25) {
    const pids = Object.keys(tagMap);
    for (let j = 0; j < pids.length; j++) {
      const pid = pids[j];
      if (!validSet[pid] && mutations < 30) {
        try {
          tagMap[pid].deleteEvent();
          stats.deletedOrphans++;
          mutations++;
          Utilities.sleep(100);
        } catch (err) {
          if (isCalendarRateLimitError_(err)) break;
        }
      }
    }
  }

  return { ok: true, stats: stats };
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
