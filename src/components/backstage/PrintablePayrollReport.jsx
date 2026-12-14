// Generador de PDF oficial (vía impresión limpia) del Reporte de Puntualidad y Asistencia
// Departamento de Pastoral · ESFER Salesianos Chihuahua

import { evaluateStaffQuincena } from '../../services/payrollAttendanceService';

function esc(s = '') {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatShortDate(iso = '') {
  if (!iso) return '—';
  const [y, m, d] = String(iso).split('-');
  if (!y || !m || !d) return iso;
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${Number(d)} ${months[Number(m) - 1] || m} ${y}`;
}

export function buildPayrollRowsForExport(report) {
  const entries = Array.isArray(report?.entries) ? report.entries : [];
  return entries.map((entry, idx) => {
    const ev = evaluateStaffQuincena(entry.incidents || [], entry.bonoOverride || null);
    const commentParts = [];
    if (ev.autoComment) {
      commentParts.push(ev.autoComment);
    }
    if (entry.customComment && entry.customComment.trim()) {
      const custom = entry.customComment.trim();
      if (!commentParts.includes(custom)) {
        commentParts.push(custom);
      }
    }
    return {
      no: idx + 1,
      name: entry.name || '',
      plantel: entry.plantel || '',
      retardos: ev.hasRetardos ? 'SI' : 'NO',
      cuandoRetardos: ev.retardoDays || '',
      tiempo: ev.tiempoText || '',
      faltas: ev.hasFaltas ? 'SI' : 'NO',
      faltasJustificadasOnly: !ev.hasUnjustifiedFaltas && ev.justifiedCount > 0,
      cuandoFaltas: ev.faltaDays || '',
      bono: ev.finalBono ? 'SI' : 'NO',
      bonoNote: ev.finalBono && ev.descuentoPesos > 0 ? `(-$${ev.descuentoPesos})` : '',
      descuentoDias: ev.descuentoDias,
      comentarios: commentParts.join(' · '),
    };
  });
}

export function openPayrollReportPrintWindow(report, coordinatorName = '') {
  if (!report) return;
  const origin = window.location.origin;
  const rows = buildPayrollRowsForExport(report);
  const w = window.open('', '_blank', 'width=1050,height=780');
  if (!w) return;

  const todayStr = new Date().toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  w.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Reporte de Puntualidad y Asistencia · ${esc(report.startDate)} al ${esc(report.endDate)}</title>
  <style>
    @page { size: letter landscape; margin: 0.55in; }
    * { box-sizing: border-box; font-family: "Segoe UI", system-ui, sans-serif; }
    body { margin: 0; color: #1e293b; font-size: 11.5px; line-height: 1.4; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #2B3890; padding-bottom: 10px; margin-bottom: 14px; }
    .hdr img { height: 48px; width: auto; object-fit: contain; }
    .hdr-mid { text-align: center; flex: 1; padding: 0 14px; }
    .hdr-mid .tag { font-size: 10px; font-weight: 800; color: #2B3890; text-transform: uppercase; letter-spacing: 0.08em; }
    .hdr-mid h1 { margin: 2px 0 0; font-size: 18px; font-weight: 900; color: #141D4F; text-transform: uppercase; }
    .meta-bar { display: flex; justify-content: space-between; align-items: center; background: #F1F5F9; border: 1px solid #CBD5E1; border-radius: 10px; padding: 8px 14px; margin-bottom: 14px; font-size: 12px; }
    .meta-bar strong { color: #141D4F; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #141D4F; color: #FFFFFF; font-weight: 800; text-transform: uppercase; font-size: 9.5px; letter-spacing: 0.04em; padding: 8px 6px; border: 1px solid #141D4F; text-align: center; }
    td { padding: 7px 6px; border: 1px solid #CBD5E1; vertical-align: middle; }
    tr:nth-child(even) td { background: #F8FAFC; }
    .c { text-align: center; }
    .b { font-weight: 800; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-weight: 900; font-size: 10px; }
    .pill-si { background: #DCFCE7; color: #166534; }
    .pill-no { background: #FEE2E2; color: #991B1B; }
    .pill-warn { background: #FEF3C7; color: #92400E; }
    .pill-muted { background: #F1F5F9; color: #475569; }
    .sig-row { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 34px; gap: 40px; }
    .sig-box { width: 260px; text-align: center; }
    .sig-line { border-top: 1.5px solid #334155; padding-top: 5px; font-size: 11px; font-weight: 700; color: #1e293b; }
    .foot { margin-top: 14px; font-size: 9.5px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="hdr">
    <img src="${origin}/assets/logo-esfer.webp" alt="ESFER Salesianos" />
    <div class="hdr-mid">
      <div class="tag">Departamento de Pastoral · ESFER Salesianos Chihuahua</div>
      <h1>Reporte de Puntualidad y Asistencia</h1>
    </div>
    <img src="${origin}/assets/logo-pastoral.webp" alt="Pastoral" onload="setTimeout(()=>window.print(), 250)" />
  </div>

  <div class="meta-bar">
    <div><strong>Periodo:</strong> Del ${esc(formatShortDate(report.startDate))} al ${esc(formatShortDate(report.endDate))}</div>
    <div><strong>Tipo de personal:</strong> Tiempo Completo</div>
    <div><strong>Fecha de emisión:</strong> ${esc(todayStr)}</div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:32px;">No.</th>
        <th style="text-align:left;">Nombre</th>
        <th style="width:115px;">Plantel</th>
        <th style="width:66px;">Retardos</th>
        <th style="width:85px;">¿Cuándo?</th>
        <th style="width:74px;">Tiempo</th>
        <th style="width:58px;">Faltas</th>
        <th style="width:78px;">¿Cuándo?</th>
        <th style="width:76px;">Bono</th>
        <th style="text-align:left;">Comentarios</th>
      </tr>
    </thead>
    <tbody>
      ${rows
        .map(
          (r) => `<tr>
            <td class="c b">${r.no}</td>
            <td class="b">${esc(r.name)}</td>
            <td class="c">${esc(r.plantel)}</td>
            <td class="c"><span class="pill ${r.retardos === 'SI' ? 'pill-warn' : 'pill-muted'}">${r.retardos}</span></td>
            <td class="c">${esc(r.cuandoRetardos || '—')}</td>
            <td class="c">${esc(r.tiempo || '—')}</td>
            <td class="c"><span class="pill ${
              r.faltas === 'SI'
                ? r.faltasJustificadasOnly
                  ? 'pill-warn'
                  : 'pill-no'
                : 'pill-muted'
            }">${r.faltas}${r.faltasJustificadasOnly ? ' (Just.)' : ''}</span></td>
            <td class="c">${esc(r.cuandoFaltas || '—')}</td>
            <td class="c"><span class="pill ${r.bono === 'SI' ? 'pill-si' : 'pill-no'}">${r.bono}${r.bonoNote ? ' ' + esc(r.bonoNote) : ''}</span></td>
            <td style="text-align:left;font-size:10.5px;">${esc(r.comentarios || '—')}</td>
          </tr>`
        )
        .join('')}
    </tbody>
  </table>

  ${
    report.generalNotes && report.generalNotes.trim()
      ? `<div style="margin-top:12px;border:1px solid #CBD5E1;background:#F8FAFC;border-radius:8px;padding:8px 12px;font-size:11px;">
          <strong style="color:#141D4F;">Observaciones generales del periodo:</strong> ${esc(report.generalNotes.trim())}
        </div>`
      : ''
  }

  <div class="sig-row">
    <div class="sig-box">
      <div class="sig-line">${esc(coordinatorName || 'Responsable de Departamento')}<br/><span style="font-weight:500;color:#64748b;">Departamento de Pastoral · ESFER Salesianos</span></div>
    </div>
    <div class="sig-box">
      <div class="sig-line">Recibido Contabilidad / Estudios y Disciplina<br/><span style="font-weight:500;color:#64748b;">Nombre y firma</span></div>
    </div>
  </div>

  <div class="foot">Lineamientos Oficiales Tiempo Completo · 1 retardo: -$10 · 2 retardos: -$20 · 3+ retardos o retardo de 30 min o más / falta / permiso sin goce: sin bono.</div>
</body>
</html>`);
  w.document.close();
}
