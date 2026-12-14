// Generador imprimible (PDF) de Papeleta de Pago · Sacramento de la Confirmación 2027
// Exclusivo para Confirmaciones (Kennedy y Cordilleras) · 2 papeletas por hoja carta

import { getFullStudentName } from '../../services/sacramentsAdminService';

function esc(s = '') {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildConfirmationFolio(rec = {}, fallbackIndex = 1) {
  const prefix = rec.plantel === 'Cordilleras' ? 'COR' : 'KEN';
  // Si el id tiene sufijo numérico (ej. conf-ken-08), aprovecharlo para que el folio sea estable
  const match = String(rec.id || '').match(/(\d+)$/);
  const num = match ? match[1].padStart(2, '0') : String(fallbackIndex).padStart(2, '0');
  return `CONF-${prefix}-2027-${num}`;
}

function renderSingleSlipHtml(rec, folio, origin, copyLabel = '') {
  const studentName = getFullStudentName(rec);
  const parentName = String(rec.parentName || '').trim();
  const groupText = [rec.gradeGroup, rec.plantel ? `Plantel ${rec.plantel}` : '']
    .filter(Boolean)
    .join(' · ');

  return `
    <div class="slip">
      <div class="slip-header">
        <div class="logo-left">
          <img src="${origin}/assets/logo-esfer.webp" alt="ESFER Salesianos" />
        </div>
        <div class="title-center">
          <h1>Papeleta de Pago</h1>
          <div class="subtitle">Sacramento de la Confirmación 2027</div>
        </div>
        <div class="logo-right">
          <img src="${origin}/assets/logo-pastoral.webp" alt="Departamento de Pastoral" />
        </div>
      </div>

      <div class="folio-row">
        <div><strong>Folio:</strong> <span class="val">${esc(folio)}</span></div>
        ${copyLabel ? `<div class="copy-tag">${esc(copyLabel)}</div>` : ''}
      </div>

      <div class="section-heading">Datos del pago</div>

      <div class="fields">
        <div class="field-line">
          <span class="lbl">Recibí de:</span>
          <span class="val">${parentName ? esc(parentName) : '<span class="blank-line">&nbsp;</span>'}</span>
        </div>
        <div class="field-line">
          <span class="lbl">Nombre del Confirmando:</span>
          <span class="val bold">${esc(studentName)}</span>
        </div>
        <div class="field-line">
          <span class="lbl">Grupo:</span>
          <span class="val">${esc(groupText || '—')}</span>
        </div>
        <div class="concept-line">
          Por concepto: Pago de inscripción Sacramento de Confirmación 2027
        </div>
        <div class="amount-line">
          La cantidad de <strong>$400.00 (Cuatrocientos pesos m/n)</strong> en efectivo
        </div>
        <div class="note-line">
          Conserve esta papeleta para cualquier aclaración.
        </div>
      </div>

      <div class="sig-grid">
        <div class="sig-col">
          <div class="sig-line"></div>
          <div class="sig-label">Firma de quien recibe</div>
        </div>
        <div class="sig-col sig-seal">
          <div class="sig-label">Sello</div>
        </div>
        <div class="sig-col">
          <div class="sig-line"></div>
          <div class="sig-label">Firma de quien paga</div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Abre una ventana limpia lista para imprimir / guardar en PDF las papeletas de pago.
 * @param {Array} records - Alumnos de Confirmación a imprimir
 * @param {Object} options
 * @param {'duplicate_per_page'|'two_students_per_page'} options.layoutMode
 */
export function openConfirmationPaymentSlipsPrintWindow(
  records = [],
  { layoutMode = 'duplicate_per_page' } = {}
) {
  if (!Array.isArray(records) || records.length === 0) return false;
  const origin = window.location.origin;
  const win = window.open('', '_blank', 'width=900,height=820');
  if (!win) return false;

  const pagesHtml = [];

  if (layoutMode === 'two_students_per_page') {
    for (let i = 0; i < records.length; i += 2) {
      const first = records[i];
      const second = records[i + 1] || null;
      const topHtml = renderSingleSlipHtml(
        first,
        buildConfirmationFolio(first, i + 1),
        origin,
        ''
      );
      const bottomHtml = second
        ? renderSingleSlipHtml(
            second,
            buildConfirmationFolio(second, i + 2),
            origin,
            ''
          )
        : '<div class="slip slip-empty"></div>';

      pagesHtml.push(`
        <div class="sheet">
          ${topHtml}
          <div class="cut-line"></div>
          ${bottomHtml}
        </div>
      `);
    }
  } else {
    // 1 hoja por alumno: arriba Copia Familia, abajo Copia Pastoral (idéntico al PDF oficial)
    records.forEach((rec, idx) => {
      const folio = buildConfirmationFolio(rec, idx + 1);
      pagesHtml.push(`
        <div class="sheet">
          ${renderSingleSlipHtml(rec, folio, origin, 'Copia Familia')}
          <div class="cut-line"></div>
          ${renderSingleSlipHtml(rec, folio, origin, 'Copia Pastoral')}
        </div>
      `);
    });
  }

  const docTitle =
    records.length === 1
      ? `Papeleta de Pago - ${getFullStudentName(records[0])}`
      : `Papeletas de Pago - Confirmaciones (${records.length})`;

  win.document.open();
  win.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${esc(docTitle)}</title>
  <style>
    @page {
      size: letter portrait;
      margin: 0.45in 0.6in;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 16px;
      font-family: "Calibri", "Segoe UI", system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 780px;
      margin: 0 auto 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #1A235A;
      color: #fff;
      padding: 10px 16px;
      border-radius: 12px;
      font-size: 13px;
    }
    .toolbar button {
      background: #fff;
      color: #1A235A;
      border: none;
      padding: 8px 16px;
      border-radius: 8px;
      font-weight: 800;
      cursor: pointer;
    }
    .sheet {
      width: 100%;
      max-width: 780px;
      min-height: 9.8in;
      margin: 0 auto 20px;
      background: #fff;
      padding: 26px 36px;
      border-radius: 10px;
      box-shadow: 0 2px 12px rgba(15, 23, 42, 0.08);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
    }
    .sheet:last-child {
      page-break-after: auto;
    }
    .slip {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 6px 0;
    }
    .slip-empty {
      visibility: hidden;
    }
    .slip-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
    }
    .logo-left img {
      height: 44px;
      width: auto;
      object-fit: contain;
    }
    .logo-right img {
      height: 62px;
      width: auto;
      object-fit: contain;
    }
    .title-center {
      text-align: center;
      flex: 1;
    }
    .title-center h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
      color: #000;
    }
    .title-center .subtitle {
      margin-top: 2px;
      font-size: 14px;
      font-style: italic;
      color: #1e293b;
    }
    .folio-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 13.5px;
      margin-bottom: 6px;
    }
    .copy-tag {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #475569;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      padding: 2px 8px;
    }
    .section-heading {
      font-size: 13.5px;
      font-weight: 800;
      margin-bottom: 5px;
      color: #000;
    }
    .fields {
      font-size: 13.5px;
      line-height: 1.55;
    }
    .field-line {
      display: flex;
      gap: 6px;
      align-items: baseline;
    }
    .field-line .lbl {
      white-space: nowrap;
      color: #0f172a;
    }
    .field-line .val {
      color: #0f172a;
      flex: 1;
    }
    .field-line .val.bold {
      font-weight: 700;
    }
    .blank-line {
      display: inline-block;
      width: 260px;
      border-bottom: 1px solid #64748b;
    }
    .concept-line,
    .amount-line {
      margin-top: 2px;
    }
    .note-line {
      margin-top: 3px;
      font-size: 11px;
      font-style: italic;
      color: #334155;
    }
    .sig-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 24px;
      margin-top: 34px;
      padding-bottom: 6px;
    }
    .sig-col {
      flex: 1;
      text-align: center;
    }
    .sig-seal {
      flex: 0.6;
    }
    .sig-line {
      border-top: 1.2px solid #0f172a;
      margin-bottom: 4px;
    }
    .sig-label {
      font-size: 13px;
      color: #0f172a;
    }
    .cut-line {
      border-top: 2px solid #000;
      margin: 22px 0;
    }
    @media print {
      body {
        background: #fff;
        padding: 0;
      }
      .toolbar {
        display: none !important;
      }
      .sheet {
        max-width: none;
        min-height: 9.9in;
        margin: 0;
        padding: 0;
        border-radius: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${esc(docTitle)}</strong> · ${pagesHtml.length} hoja${pagesHtml.length === 1 ? '' : 's'} carta</span>
    <button onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>
  ${pagesHtml.join('')}
</body>
</html>`);
  win.document.close();
  return true;
}
