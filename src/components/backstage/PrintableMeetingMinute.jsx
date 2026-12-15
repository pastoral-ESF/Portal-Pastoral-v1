// Utilidad de impresión / PDF oficial para Minutas de Reuniones de Pastoral ESFER

function escapeHtml(str = '') {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function openPrintableMeetingMinute(minute = {}) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) return;

  const attendees = [
    ...(Array.isArray(minute.attendees) ? minute.attendees : []),
    minute.customAttendees || '',
  ]
    .filter(Boolean)
    .join(', ');

  const agenda = Array.isArray(minute.agendaPoints) ? minute.agendaPoints : [];
  const keyTopics = Array.isArray(minute.keyTopics) ? minute.keyTopics : [];
  const agreements = Array.isArray(minute.agreements) ? minute.agreements : [];

  const agendaHtml = agenda
    .map(
      (pt, i) => `
      <tr>
        <td style="text-align:center;font-weight:700;">${i + 1}</td>
        <td><strong>${escapeHtml(pt.title)}</strong>${
          pt.notes ? `<div style="color:#475569;font-size:10px;margin-top:2px;">${escapeHtml(pt.notes)}</div>` : ''
        }</td>
        <td>${escapeHtml(pt.date || '—')}</td>
        <td>${escapeHtml(pt.plantel || 'General')}</td>
      </tr>`
    )
    .join('');

  const agreementsHtml = agreements
    .map(
      (a, i) => `
      <tr>
        <td style="text-align:center;font-weight:700;">${i + 1}</td>
        <td><strong>${escapeHtml(a.title)}</strong></td>
        <td>${escapeHtml(a.responsible || 'Equipo Pastoral')}</td>
        <td style="white-space:nowrap;">${escapeHtml(a.dueDate || 'Por definir')}</td>
        <td>${escapeHtml(a.plantel || 'General')}</td>
      </tr>`
    )
    .join('');

  const topicsHtml = keyTopics
    .map((t) => `<li style="margin-bottom:4px;">${escapeHtml(t)}</li>`)
    .join('');

  win.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Minuta · ${escapeHtml(minute.title || 'Reunión de Pastoral')}</title>
  <style>
    @page { size: letter; margin: 13mm; }
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 0; color: #0f172a; font-size: 11px; line-height: 1.4; }
    .hdr { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #2B3890; padding-bottom: 8px; margin-bottom: 12px; }
    .hdr img { height: 48px; width: auto; object-fit: contain; }
    .hdr-mid { text-align: center; flex: 1; padding: 0 12px; }
    .hdr-kicker { font-size: 9.5px; font-weight: 800; color: #2B3890; text-transform: uppercase; letter-spacing: 0.6px; }
    .hdr-title { font-size: 16px; font-weight: 900; color: #141D4F; margin: 2px 0 0; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 800; font-size: 10px; text-transform: uppercase; color: #141D4F; }
    .sec { background: #141D4F; color: #fff; font-weight: 800; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.5px; padding: 5px 10px; margin-top: 10px; }
    .box { border: 1px solid #cbd5e1; padding: 8px 10px; margin-bottom: 10px; white-space: pre-wrap; }
    .toolbar { background: #141D4F; color: #fff; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }
    .btn { background: #F5C451; color: #141D4F; border: none; border-radius: 8px; padding: 7px 14px; font-weight: 800; cursor: pointer; font-size: 12px; }
    @media print { .toolbar { display: none; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>Vista previa de Minuta Oficial · Equipo de Pastoral</span>
    <button class="btn" onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>

  <div class="hdr">
    <img src="${origin}/assets/logo-esfer.webp" alt="ESFER" />
    <div class="hdr-mid">
      <div class="hdr-kicker">Departamento de Pastoral · ESFER Salesianos Chihuahua · Uso Interno</div>
      <div class="hdr-title">${escapeHtml(minute.title || 'Minuta de Reunión Pastoral')}</div>
    </div>
    <img src="${origin}/assets/logo-pastoral.webp" alt="Pastoral" />
  </div>

  <table>
    <tr>
      <th style="width:18%;">Fecha</th>
      <td style="width:32%;">${escapeHtml(minute.date || '—')}</td>
      <th style="width:18%;">Horario</th>
      <td style="width:32%;">${escapeHtml([minute.startTime, minute.endTime].filter(Boolean).join(' - ') || '—')}</td>
    </tr>
    <tr>
      <th>Plantel / Sede</th>
      <td>${escapeHtml(minute.plantel || 'General')}${minute.location ? ` · ${escapeHtml(minute.location)}` : ''}</td>
      <th>Estatus</th>
      <td>${escapeHtml(minute.status || 'Borrador')}</td>
    </tr>
    <tr>
      <th>Asistentes</th>
      <td colspan="3">${escapeHtml(attendees || 'Equipo Pastoral')}</td>
    </tr>
  </table>

  ${
    minute.executiveSummary
      ? `<div class="sec">Resumen Ejecutivo</div><div class="box">${escapeHtml(minute.executiveSummary)}</div>`
      : ''
  }

  ${
    topicsHtml
      ? `<div class="sec">Temas Clave Tratados</div><div class="box"><ul style="margin:0;padding-left:18px;">${topicsHtml}</ul></div>`
      : ''
  }

  ${
    agendaHtml
      ? `<div class="sec">Orden del Día y Eventos Revisados</div>
         <table>
           <thead><tr><th style="width:6%;">#</th><th>Tema / Evento</th><th style="width:16%;">Fecha</th><th style="width:16%;">Plantel</th></tr></thead>
           <tbody>${agendaHtml}</tbody>
         </table>`
      : ''
  }

  <div class="sec">Acuerdos y Compromisos</div>
  <table>
    <thead><tr><th style="width:6%;">#</th><th>Acuerdo / Acción</th><th style="width:22%;">Responsable</th><th style="width:15%;">Fecha</th><th style="width:15%;">Plantel</th></tr></thead>
    <tbody>${agreementsHtml || '<tr><td colspan="5" style="text-align:center;color:#64748b;">Sin acuerdos registrados</td></tr>'}</tbody>
  </table>

  ${
    minute.needsText
      ? `<div class="sec">Necesidades Detectadas</div><div class="box">${escapeHtml(minute.needsText)}</div>`
      : ''
  }

  ${
    minute.manualNotes
      ? `<div class="sec">Notas Adicionales</div><div class="box">${escapeHtml(minute.manualNotes)}</div>`
      : ''
  }

  ${
    minute.nextMeetingDate || minute.nextMeetingFocus
      ? `<div class="sec">Seguimiento / Próxima Reunión</div>
         <div class="box">${minute.nextMeetingDate ? `<strong>Fecha tentativa:</strong> ${escapeHtml(minute.nextMeetingDate)}\n` : ''}${escapeHtml(minute.nextMeetingFocus || '')}</div>`
      : ''
  }

  <div style="margin-top:24px;display:flex;justify-content:space-between;font-size:10px;color:#475569;">
    <span>Elaboró: ${escapeHtml(minute.createdByName || 'Equipo de Pastoral')}</span>
    <span>ESFER Salesianos Chihuahua · Documento Interno del Equipo Pastoral</span>
  </div>
</body>
</html>`);
  win.document.close();
}
