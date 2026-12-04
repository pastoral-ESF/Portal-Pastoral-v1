// Importador nativo de Cartas Descriptivas en Word (.docx) para Portal Pastoral ESFER Salesianos.
// Lee directamente word/document.xml del archivo .docx (sin librerías externas) y extrae:
//  - Datos Generales (Plantel, Fecha, Nombre, Lugar, Diseña, Objetivo)
//  - Horario de la Actividad (convirtiendo horas 12h/24h a HH:MM)
//  - Comisiones (¿Qué?, ¿Quién?, ¿Cómo?, ¿Con qué?)
//  - Requisición de Servicios / Planta Física (si viene incluida en el documento)

const SPANISH_MONTHS = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

function normText(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrae el texto UTF-8 de "word/document.xml" desde un ArrayBuffer de un archivo .docx (ZIP).
 * Usa el Directorio Central del ZIP para garantizar compatibilidad con Microsoft Word,
 * Google Docs, LibreOffice y Apple Pages.
 */
async function extractWordDocumentXml(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);

  // Buscar firma End of Central Directory (0x06054b50) desde el final
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('El archivo no parece ser un documento Word (.docx) válido.');
  }

  const cdEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');

  for (let i = 0; i < cdEntries; i += 1) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const compressionMethod = view.getUint16(cdOffset + 10, true);
    const compressedSize = view.getUint32(cdOffset + 20, true);
    const fileNameLength = view.getUint16(cdOffset + 28, true);
    const extraLength = view.getUint16(cdOffset + 30, true);
    const commentLength = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const fileName = decoder.decode(
      bytes.subarray(cdOffset + 46, cdOffset + 46 + fileNameLength)
    );

    if (fileName === 'word/document.xml') {
      const localNameLen = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressedData = bytes.subarray(dataStart, dataStart + compressedSize);

      if (compressionMethod === 0) {
        return decoder.decode(compressedData);
      }
      if (compressionMethod === 8) {
        if (typeof DecompressionStream === 'undefined') {
          throw new Error('Tu navegador no soporta descompresión directa de archivos .docx.');
        }
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([compressedData]).stream().pipeThrough(ds);
        return await new Response(stream).text();
      }
      throw new Error(`Método de compresión ZIP no soportado (${compressionMethod}).`);
    }

    cdOffset += 46 + fileNameLength + extraLength + commentLength;
  }

  throw new Error('No se encontró el contenido principal (word/document.xml) dentro del archivo.');
}

/**
 * Extrae todas las filas de todas las tablas de word/document.xml como arreglos de texto por celda.
 */
function extractTableRowsFromXml(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const tables = Array.from(doc.getElementsByTagName('w:tbl'));
  const allRows = [];

  const getCellText = (tc) => {
    const paragraphs = Array.from(tc.getElementsByTagName('w:p'));
    const lines = paragraphs
      .map((p) => {
        const texts = Array.from(p.getElementsByTagName('w:t')).map((t) => t.textContent || '');
        return texts.join('').trim();
      })
      .filter(Boolean);
    return lines.join('\n').trim();
  };

  tables.forEach((tbl) => {
    const rows = Array.from(tbl.childNodes).filter((n) => n.nodeName === 'w:tr');
    rows.forEach((tr) => {
      const cells = Array.from(tr.childNodes)
        .filter((n) => n.nodeName === 'w:tc')
        .map(getCellText);
      if (cells.some((c) => c.length > 0)) {
        allRows.push(cells);
      }
    });
  });

  return allRows;
}

function normalizePlantelFromDoc(raw = '') {
  const v = normText(raw);
  if (!v) return 'General';
  const hasG = v.includes('glandorff') || v.includes('glrandorff');
  const hasK = v.includes('kennedy');
  const hasC = v.includes('cordilleras');
  const count = [hasG, hasK, hasC].filter(Boolean).length;
  if (count > 1 || v.includes('3 planteles') || v.includes('tres planteles') || v.includes('todos') || v.includes('general')) {
    return 'General';
  }
  if (hasG) return 'Glandorff';
  if (hasK) return 'Kennedy';
  if (hasC) return 'Cordilleras';
  if (v.includes('tsjb') || v.includes('templo')) return 'TSJB (Templo San Juan Bosco)';
  return 'General';
}

function parseSpanishDate(raw = '') {
  const str = String(raw || '').trim();
  if (!str) return '';

  // 1) YYYY-MM-DD
  const iso = str.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // 2) DD/MM/YYYY o DD-MM-YYYY
  const dmy = str.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
  }

  // 3) "09 diciembre del 2026" o "12 octubre 2026" o "12 de octubre"
  const norm = normText(str);
  const monthNames = Object.keys(SPANISH_MONTHS).join('|');
  const rx = new RegExp(`(\\d{1,2})\\s*(?:de\\s+)?(${monthNames})(?:\\s*(?:de|del)?\\s*(\\d{4}))?`);
  const m = norm.match(rx);
  if (m) {
    const day = Number(m[1]);
    const month = SPANISH_MONTHS[m[2]];
    const year = m[3] ? Number(m[3]) : (month >= 8 ? 2026 : 2027);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return '';
}

function convertTo24hTime(raw = '') {
  const matches = String(raw || '').match(/\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?/gi) || [];
  const to24 = (token) => {
    const m = token.match(/(\d{1,2}):(\d{2})\s*(a|p)?/i);
    if (!m) return '';
    let h = Number(m[1]);
    const min = m[2];
    const meridiem = (m[3] || '').toLowerCase();
    if (meridiem === 'p' && h < 12) h += 12;
    if (meridiem === 'a' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${min}`;
  };
  const parsed = matches.map(to24).filter(Boolean);
  if (parsed.length >= 2) return `${parsed[0]} - ${parsed[1]}`;
  if (parsed.length === 1) return parsed[0];
  return String(raw || '').trim();
}

function stripLabelPrefix(cellText, labelRegex) {
  return String(cellText || '').replace(labelRegex, '').trim();
}

/**
 * Parsea un archivo Word (.docx) de Carta Descriptiva ESFER y devuelve un objeto
 * listo para prellenar el formulario de CartaPlannerView.
 */
export async function parseCartaDocxFile(file) {
  if (!file) throw new Error('No se seleccionó ningún archivo.');
  const nameLower = String(file.name || '').toLowerCase();
  if (!nameLower.endsWith('.docx')) {
    throw new Error('Por favor selecciona un archivo de Word en formato .docx.');
  }

  const buffer = await file.arrayBuffer();
  const xmlText = await extractWordDocumentXml(buffer);
  const rows = extractTableRowsFromXml(xmlText);

  if (rows.length === 0) {
    throw new Error('No se encontraron tablas dentro del documento Word.');
  }

  let section = 'header'; // 'header' | 'schedule' | 'commissions' | 'planta'
  let currentCommissionStage = 'Previo';
  let plantel = 'General';
  let date = '';
  let name = '';
  let location = '';
  let designer = '';
  let objective = '';
  const schedule = [];
  const commissions = [];
  const plantaItems = [];

  const now = Date.now();

  rows.forEach((cells, rowIdx) => {
    const joinedNorm = normText(cells.join(' '));
    const firstNorm = normText(cells[0] || '');

    // Detectar cambios de sección
    if (joinedNorm.includes('horario de la actividad')) {
      section = 'schedule';
      return;
    }
    if (
      firstNorm.startsWith('comisiones') ||
      joinedNorm.includes('desarrollo de actividades') ||
      (firstNorm.includes('que?') && joinedNorm.includes('quien?') && joinedNorm.includes('como?'))
    ) {
      section = 'commissions';
      return;
    }
    if (
      joinedNorm.includes('requisicion especifica') ||
      joinedNorm.includes('lista del material o mobiliario') ||
      (joinedNorm.includes('planta fisica') && joinedNorm.includes('mobiliario'))
    ) {
      section = 'planta';
      return;
    }

    // 1) SECCIÓN DATOS GENERALES
    if (section === 'header') {
      cells.forEach((cell, cIdx) => {
        const cNorm = normText(cell);
        const nextCell = cells[cIdx + 1] || '';

        if (cNorm.startsWith('plantel')) {
          const val = stripLabelPrefix(cell, /^plantel\s*[:.]?\s*/i) || nextCell;
          if (val) plantel = normalizePlantelFromDoc(val);
        } else if (cNorm.startsWith('fecha de la experiencia') || cNorm.startsWith('fecha:')) {
          const val = stripLabelPrefix(cell, /^fecha(?:\s+de\s+la\s+experiencia)?\s*[:.]?\s*/i) || nextCell;
          const parsed = parseSpanishDate(val);
          if (parsed) date = parsed;
        } else if (cNorm.startsWith('nombre de la experiencia') || cNorm.startsWith('nombre:')) {
          const val = stripLabelPrefix(cell, /^nombre(?:\s+de\s+la\s+experiencia)?\s*[:.]?\s*/i) || nextCell;
          if (val) name = val.replace(/\n+/g, ' ').trim();
        } else if (cNorm.startsWith('lugar')) {
          const val = stripLabelPrefix(cell, /^lugar\s*[:.]?\s*/i) || nextCell;
          if (val) location = val.replace(/\n+/g, ' ').trim();
        } else if (cNorm.startsWith('disena la experiencia') || cNorm.startsWith('disenador')) {
          const val = stripLabelPrefix(cell, /^dise[ñn]a(?:dor)?(?:\s+la\s+experiencia)?\s*[:.]?\s*/i) || nextCell;
          if (val) designer = val.replace(/\n+/g, ' ').trim();
        } else if (cNorm.startsWith('objetivo')) {
          const val = stripLabelPrefix(cell, /^objetivos?\s*[:.]?\s*/i) || nextCell;
          if (val) objective = val.trim();
        }
      });
      return;
    }

    // 2) SECCIÓN HORARIO DE LA ACTIVIDAD
    if (section === 'schedule') {
      if (firstNorm === 'hora' || (firstNorm.includes('hora') && joinedNorm.includes('sucede'))) {
        return;
      }
      if (cells.length >= 2) {
        const timeFormatted = convertTo24hTime(cells[0] || '');
        const what = (cells[1] || '').trim();
        const where = (cells[2] || '').trim();
        const responsible = (cells[3] || '').trim();
        if (timeFormatted || what) {
          schedule.push({
            id: `sch-imp-${now}-${rowIdx}`,
            time: timeFormatted,
            what,
            where,
            responsible,
          });
        }
      }
      return;
    }

    // 3) SECCIÓN COMISIONES
    if (section === 'commissions') {
      if (firstNorm === 'previo') {
        currentCommissionStage = 'Previo';
        return;
      }
      if (firstNorm === 'durante') {
        currentCommissionStage = 'Durante';
        return;
      }
      if (firstNorm === 'despues') {
        currentCommissionStage = 'Después';
        return;
      }
      if (
        (firstNorm.includes('comisiones') && joinedNorm.includes('responsable')) ||
        (firstNorm.includes('que?') && joinedNorm.includes('como?'))
      ) {
        return;
      }
      if (cells.length >= 2) {
        const what = (cells[0] || '').trim();
        const who = (cells[1] || '').trim();
        const how = (cells[2] || '').trim();
        const material = (cells[3] || '').trim();
        if (what || who || how) {
          commissions.push({
            id: `com-imp-${now}-${rowIdx}`,
            stage: currentCommissionStage,
            what: what.replace(/\n+/g, ' '),
            who: who.replace(/\n+/g, ', '),
            how,
            material,
          });
        }
      }
      return;
    }

    // 4) SECCIÓN REQUISICIÓN / PLANTA FÍSICA
    if (section === 'planta') {
      if (firstNorm.includes('material') && joinedNorm.includes('cantidad')) return;
      const matLines = String(cells[0] || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const qtyLines = String(cells[1] || '')
        .split('\n')
        .map((s) => s.trim());
      const obsLines = String(cells[2] || '')
        .split('\n')
        .map((s) => s.trim());

      if (matLines.length > 1 && matLines.length === qtyLines.filter(Boolean).length) {
        matLines.forEach((m, idx) => {
          plantaItems.push({
            id: `pf-imp-${now}-${rowIdx}-${idx}`,
            material: m,
            quantity: qtyLines[idx] || '',
            observations: obsLines[idx] || '',
          });
        });
      } else if (matLines.length > 0) {
        plantaItems.push({
          id: `pf-imp-${now}-${rowIdx}`,
          material: matLines.join(', '),
          quantity: qtyLines.filter(Boolean).join(', '),
          observations: obsLines.filter(Boolean).join(', '),
        });
      }
    }
  });

  // Derivar hora de inicio y fin a partir de las filas del horario
  const firstTimeMatch = schedule[0]?.time?.match(/(\d{2}:\d{2})/);
  const lastTimeMatch = schedule[schedule.length - 1]?.time?.match(/(\d{2}:\d{2})(?!.*\d{2}:\d{2})/);
  const startTime = firstTimeMatch ? firstTimeMatch[1] : '09:00';
  const endTime = lastTimeMatch ? lastTimeMatch[1] : '12:00';

  const fallbackName = String(file.name || '').replace(/\.docx$/i, '').trim();

  return {
    plantel,
    date: date || new Date().toISOString().slice(0, 10),
    startTime,
    endTime,
    name: name || fallbackName,
    location,
    designer,
    responsibleName: designer,
    objective,
    schedule:
      schedule.length > 0
        ? schedule
        : [{ id: `sch-imp-${now}-0`, time: '09:00 - 09:30', what: '', where: '', responsible: '' }],
    commissions: commissions.length > 0 ? commissions : null,
    plantaFisica:
      plantaItems.length > 0
        ? {
            enabled: true,
            plantel,
            date: date || '',
            manager: designer,
            location,
            reason: name || fallbackName,
            time: [startTime, endTime].filter(Boolean).join(' - '),
            items: plantaItems,
            notes: '',
          }
        : null,
  };
}
