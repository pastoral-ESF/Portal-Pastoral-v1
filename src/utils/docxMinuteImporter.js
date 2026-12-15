// Importador de Minutas de Reuniones desde Word (.docx) o texto plano / pegado de Word y Google Docs.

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

async function extractWordDocumentXml(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);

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

  throw new Error('No se encontró contenido dentro del documento Word (.docx).');
}

function getParagraphText(pEl) {
  const texts = Array.from(pEl.getElementsByTagNameNS('*', 't')).map((t) => t.textContent || '');
  return texts.join('').replace(/\s+/g, ' ').trim();
}

function extractOrderedLinesFromXml(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const body = doc.getElementsByTagNameNS('*', 'body')[0];
  if (!body) return [];

  const lines = [];
  Array.from(body.childNodes).forEach((node) => {
    if (node.localName === 'p') {
      const txt = getParagraphText(node);
      if (txt) lines.push(txt);
    } else if (node.localName === 'tbl') {
      const rows = Array.from(node.getElementsByTagNameNS('*', 'tr'));
      rows.forEach((tr) => {
        const cells = Array.from(tr.getElementsByTagNameNS('*', 'tc'))
          .map((tc) =>
            Array.from(tc.getElementsByTagNameNS('*', 'p'))
              .map(getParagraphText)
              .filter(Boolean)
              .join(' ')
              .trim()
          )
          .filter(Boolean);
        if (cells.length === 2) {
          lines.push(`${cells[0]}: ${cells[1]}`);
        } else if (cells.length > 0) {
          lines.push(cells.join(' · '));
        }
      });
    }
  });
  return lines;
}

function parseFlexibleDate(text = '') {
  const raw = String(text || '').trim();
  const iso = raw.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const dmy = raw.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (dmy) {
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const norm = normText(raw);
  const spanish = norm.match(/(\d{1,2})\s+de\s+([a-z]+)(?:\s+(?:de|del)\s+(\d{4}))?/);
  if (spanish && SPANISH_MONTHS[spanish[2]]) {
    const y = spanish[3] || String(new Date().getFullYear());
    const m = String(SPANISH_MONTHS[spanish[2]]).padStart(2, '0');
    const d = String(spanish[1]).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

function matchPlantel(text = '') {
  const norm = normText(text);
  if (norm.includes('glandorff')) return 'Glandorff';
  if (norm.includes('kennedy')) return 'Kennedy';
  if (norm.includes('cordilleras')) return 'Cordilleras';
  return '';
}

function detectSectionHeader(line = '') {
  const norm = normText(line).replace(/[:\-—.]+$/, '');
  if (/^(orden del dia|agenda|puntos a tratar|temas|asuntos)$/.test(norm)) return 'agenda';
  if (/^(acuerdos|compromisos|tareas|acciones|resoluciones|acuerdos y compromisos)$/.test(norm)) {
    return 'agreements';
  }
  if (/^(necesidades|requerimientos|pendientes|materiales|presupuesto)$/.test(norm)) return 'needs';
  if (/^(resumen|resumen ejecutivo|sintesis|conclusiones)$/.test(norm)) return 'summary';
  if (/^(notas|observaciones|desarrollo|comentarios)$/.test(norm)) return 'notes';
  if (/^(proxima reunion|siguiente reunion|seguimiento)$/.test(norm)) return 'next';
  return '';
}

export function parseMinuteFromText(rawText = '', fallbackFileName = '') {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let title = '';
  let date = '';
  let plantel = '';
  let location = '';
  let customAttendees = '';
  let nextMeetingFocus = '';

  const sectionBuckets = {
    agenda: [],
    agreements: [],
    needs: [],
    summary: [],
    notes: [],
  };

  let activeSection = 'notes';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const norm = normText(line);

    const headerKind = detectSectionHeader(line);
    if (headerKind) {
      activeSection = headerKind;
      continue;
    }

    if (!title && i <= 2 && !/^(fecha|asistentes|lugar|plantel|hora)\s*:/.test(norm)) {
      title = line.replace(/^minuta\s*[:\-—]\s*/i, '').trim();
      continue;
    }

    if (/^(titulo|tema|reunion|junta)\s*:/.test(norm)) {
      title = line.split(':').slice(1).join(':').trim() || title;
      continue;
    }

    if (/^(fecha)\s*:/.test(norm) || (!date && i < 6 && parseFlexibleDate(line))) {
      const parsed = parseFlexibleDate(line);
      if (parsed) {
        date = parsed;
        if (/^fecha\s*:/.test(norm)) continue;
      }
    }

    if (/^(asistentes|participantes|presentes|equipo)\s*:/.test(norm)) {
      customAttendees = [customAttendees, line.split(':').slice(1).join(':').trim()]
        .filter(Boolean)
        .join(', ');
      continue;
    }

    if (/^(plantel|sede)\s*:/.test(norm)) {
      plantel = matchPlantel(line) || plantel;
      continue;
    }

    if (/^(lugar|sala)\s*:/.test(norm)) {
      location = line.split(':').slice(1).join(':').trim();
      continue;
    }

    if (!plantel) {
      const p = matchPlantel(line);
      if (p) plantel = p;
    }

    if (activeSection === 'next') {
      nextMeetingFocus = [nextMeetingFocus, line].filter(Boolean).join(' · ');
    } else if (sectionBuckets[activeSection]) {
      sectionBuckets[activeSection].push(line);
    } else {
      sectionBuckets.notes.push(line);
    }
  }

  if (!title && fallbackFileName) {
    title = fallbackFileName
      .replace(/\.(docx|txt|md)$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim();
  }

  const stripBullet = (s = '') => s.replace(/^[-•*\d.)]+\s*/, '').trim();

  const agendaPoints = sectionBuckets.agenda
    .map(stripBullet)
    .filter(Boolean)
    .map((pt, idx) => ({
      id: `pt-imp-${Date.now()}-${idx}`,
      title: pt,
      sourceType: 'manual',
      sourceId: '',
      date: date || '',
      plantel: plantel || 'General',
      notes: '',
      done: false,
    }));

  const agreements = sectionBuckets.agreements
    .map(stripBullet)
    .filter(Boolean)
    .map((ag, idx) => ({
      id: `agr-imp-${Date.now()}-${idx}`,
      title: ag,
      responsible: 'Equipo Pastoral',
      dueDate: '',
      plantel: plantel || 'General',
      sentToTasks: false,
      taskId: '',
    }));

  return {
    title: title || 'Minuta importada',
    date: date || new Date().toISOString().slice(0, 10),
    plantel: plantel || 'General',
    location,
    customAttendees,
    agendaPoints,
    agreements,
    needsText: sectionBuckets.needs.map(stripBullet).join('\n'),
    executiveSummary: sectionBuckets.summary.join('\n'),
    manualNotes: sectionBuckets.notes.join('\n'),
    nextMeetingFocus,
    rawText: lines.join('\n'),
  };
}

export async function extractTextFromMinuteFile(file) {
  if (!file) throw new Error('No se seleccionó archivo.');
  const name = file.name || '';
  if (/\.docx$/i.test(name)) {
    const buffer = await file.arrayBuffer();
    const xml = await extractWordDocumentXml(buffer);
    const lines = extractOrderedLinesFromXml(xml);
    return lines.join('\n');
  }
  if (/\.(txt|md|csv)$/i.test(name)) {
    return await file.text();
  }
  throw new Error('Formato no soportado. Usa un archivo Word (.docx) o texto (.txt / .md).');
}

export async function importMinuteFromFile(file) {
  const rawText = await extractTextFromMinuteFile(file);
  if (!rawText.trim()) {
    throw new Error('El documento parece estar vacío o no contiene texto legible.');
  }
  return parseMinuteFromText(rawText, file.name);
}
