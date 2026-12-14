import {
  getFullStudentName,
  evaluateConfirmationStatus,
} from '../services/sacramentsAdminService';

export function escapeHtml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function openPrintableWindow(title, htmlBody) {
  const win = window.open('', '_blank', 'width=980,height=760');
  if (!win) return false;
  win.document.open();
  win.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 24px;
      background: #fff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #1A235A;
      padding-bottom: 10px;
      margin-bottom: 18px;
    }
    .header h1 {
      margin: 0;
      font-size: 18px;
      color: #1A235A;
    }
    .header p {
      margin: 3px 0 0;
      font-size: 11px;
      color: #475569;
    }
    .meta {
      text-align: right;
      font-size: 11px;
      color: #475569;
    }
    .group-block {
      margin-bottom: 22px;
      page-break-inside: avoid;
    }
    .group-title {
      background: #1A235A;
      color: #fff;
      padding: 6px 10px;
      font-size: 13px;
      font-weight: 700;
      border-radius: 6px 6px 0 0;
      display: flex;
      justify-content: space-between;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #f1f5f9;
      color: #1e293b;
      font-weight: 700;
      font-size: 10px;
      text-transform: uppercase;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
    }
    .b-ok { background: #dcfce7; color: #166534; }
    .b-pay { background: #fef3c7; color: #92400e; }
    .b-miss { background: #ffe4e6; color: #9f1239; }
    .footer {
      margin-top: 24px;
      border-top: 1px solid #e2e8f0;
      padding-top: 8px;
      font-size: 10px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 10mm; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:14px;text-align:right;">
    <button onclick="window.print()" style="background:#1A235A;color:#fff;border:none;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer;">
      Imprimir / Guardar PDF
    </button>
  </div>
  ${htmlBody}
  <div class="footer">
    <span>Departamento de Pastoral · ESFER Salesianos</span>
    <span>Generado: ${new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' })}</span>
  </div>
</body>
</html>`);
  win.document.close();
  return true;
}

export function printBySalonList({
  filteredRecords,
  activePlanteles,
  sacramentTitle,
  childSingular,
  childCap,
  isFirstCommunion,
  plantelFilter,
}) {
  const grouped = new Map();
  filteredRecords.forEach((r) => {
    const key = `${r.plantel || activePlanteles[0]} · ${r.gradeGroup || 'Sin grupo'}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(r);
  });

  const blocksHtml = Array.from(grouped.entries())
    .map(([groupLabel, list]) => {
      const rowsHtml = list
        .map((rec, idx) => {
          const ev = evaluateConfirmationStatus(rec);
          const badgeClass =
            ev.status === 'ready' ? 'b-ok' : ev.status === 'pending_payment' ? 'b-pay' : 'b-miss';
          const missingNote =
            ev.missingDocs.length > 0
              ? `<div style="font-size:9px;color:#9f1239;margin-top:2px;">Falta: ${escapeHtml(ev.missingDocs.join(', '))}</div>`
              : '';
          return `<tr>
            <td style="text-align:center;width:30px;">${idx + 1}</td>
            <td><strong>${escapeHtml(getFullStudentName(rec))}</strong></td>
            <td>${escapeHtml(rec.sponsorName || '—')}<div style="font-size:9px;color:#64748b;">${escapeHtml(rec.sponsorMaritalStatus || '')}</div></td>
            <td>${escapeHtml(rec.parentName || '—')}</td>
            <td style="white-space:nowrap;">${escapeHtml(rec.contactPhone || '—')}</td>
            <td><span class="badge ${badgeClass}">${escapeHtml(ev.shortLabel)}</span>${missingNote}</td>
          </tr>`;
        })
        .join('');

      return `<div class="group-block">
        <div class="group-title">
          <span>${escapeHtml(sacramentTitle)} · ${escapeHtml(groupLabel)}</span>
          <span>${list.length} ${list.length === 1 ? childSingular : isFirstCommunion ? 'niños' : 'alumnos'}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>${escapeHtml(childCap)}</th>
              <th>Padrino / Madrina</th>
              <th>Papá / Mamá</th>
              <th>Teléfono</th>
              <th>Estatus</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>`;
    })
    .join('');

  const htmlBody = `
    <div class="header">
      <div>
        <h1>Listas por Salón · ${escapeHtml(sacramentTitle)}</h1>
        <p>Departamento de Pastoral · ESFER Salesianos</p>
      </div>
      <div class="meta">
        <div><strong>Plantel:</strong> ${escapeHtml(plantelFilter)}</div>
        <div><strong>Total listado:</strong> ${filteredRecords.length}</div>
      </div>
    </div>
    ${blocksHtml}
  `;

  return openPrintableWindow(`Listas por Salón - ${sacramentTitle}`, htmlBody);
}

export function printMissingSacramentsReport({
  pendingList,
  sacramentTitle,
  childCap,
  isFirstCommunion,
  plantelFilter,
}) {
  const rowsHtml = pendingList
    .map((rec, idx) => {
      const ev = evaluateConfirmationStatus(rec);
      const pendingItems = [...ev.missingDocs];
      if (!rec.paid) {
        if (isFirstCommunion) {
          pendingItems.push('Confirmar pago');
        } else {
          pendingItems.push(
            rec.paymentSlipDelivered ? 'Confirmar pago (papeleta entregada)' : 'Papeleta y pago'
          );
        }
      }
      if (ev.warnings.length > 0) {
        ev.warnings.forEach((w) => pendingItems.push(`Dato faltante: ${w}`));
      }

      return `<tr>
        <td style="text-align:center;width:30px;">${idx + 1}</td>
        <td><strong>${escapeHtml(getFullStudentName(rec))}</strong><div style="font-size:9px;color:#64748b;">${escapeHtml(rec.plantel)} · ${escapeHtml(rec.gradeGroup)}</div></td>
        <td>${escapeHtml(rec.parentName || '—')}</td>
        <td style="white-space:nowrap;">${escapeHtml(rec.contactPhone || 'Sin teléfono')}</td>
        <td style="color:#9f1239;font-weight:600;">${escapeHtml(pendingItems.join(' · '))}</td>
      </tr>`;
    })
    .join('');

  const htmlBody = `
    <div class="header">
      <div>
        <h1>Reporte de Faltantes · ${escapeHtml(sacramentTitle)}</h1>
        <p>${
          isFirstCommunion
            ? 'Documentos pendientes y pagos por confirmar'
            : 'Documentos pendientes, papeletas y pagos por confirmar'
        }</p>
      </div>
      <div class="meta">
        <div><strong>Plantel:</strong> ${escapeHtml(plantelFilter)}</div>
        <div><strong>Pendientes:</strong> ${pendingList.length}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>No.</th>
          <th>${escapeHtml(childCap)} / Grupo</th>
          <th>Papá / Mamá</th>
          <th>Teléfono</th>
          <th>Pendientes</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;

  return openPrintableWindow(`Reporte de Faltantes - ${sacramentTitle}`, htmlBody);
}
