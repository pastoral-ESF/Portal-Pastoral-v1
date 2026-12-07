// Importador nativo de Sesiones MJS en Word (.docx) para Portal Pastoral ESFER Salesianos.
// Funciona tanto con documentos redactados en párrafos libres (sin tablas) como con tablas.

import { MJS_DIRECTORY_ASSOCIATIONS } from '../services/mjsDirectoryService';
import {
  MJS_SESSION_PLANTELES,
  PDB_GLANDORFF_LEVELS,
  ADS_KENNEDY_LEVELS,
} from '../services/mjsSessionService';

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

  throw new Error('No se encontró el contenido principal (word/document.xml) dentro del archivo.');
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
  const children = Array.from(body.childNodes);
  children.forEach((node) => {
    const localName = node.localName;
    if (localName === 'p') {
      const txt = getParagraphText(node);
      if (txt) lines.push(txt);
    } else if (localName === 'tbl') {
      const rows = Array.from(node.getElementsByTagNameNS('*', 'tr'));
      rows.forEach((tr) => {
        const cells = Array.from(tr.getElementsByTagNameNS('*', 'tc')).map((tc) => {
          const ps = Array.from(tc.getElementsByTagNameNS('*', 'p'))
            .map(getParagraphText)
            .filter(Boolean);
          return ps.join('\n').trim();
        });
        const nonEmpty = cells.filter(Boolean);
        if (nonEmpty.length === 2) {
          lines.push(`${nonEmpty[0]}: ${nonEmpty[1]}`);
        } else if (nonEmpty.length > 0) {
          lines.push(nonEmpty.join(' — '));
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
  const spanish = norm.match(
    /(\d{1,2})\s+de\s+([a-z]+)(?:\s+(?:de|del)\s+(\d{4}))?/
  );
  if (spanish && SPANISH_MONTHS[spanish[2]]) {
    const y = spanish[3] || String(new Date().getFullYear());
    const m = String(SPANISH_MONTHS[spanish[2]]).padStart(2, '0');
    const d = String(spanish[1]).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

function matchAssociation(text = '') {
  const norm = normText(text);
  if (!norm) return '';
  if (/\bads\b|domingo savio/.test(norm)) return MJS_DIRECTORY_ASSOCIATIONS[0];
  if (/\bpdb\b|pandillas/.test(norm)) return MJS_DIRECTORY_ASSOCIATIONS[1];
  if (/acolit/.test(norm)) return MJS_DIRECTORY_ASSOCIATIONS[2];
  if (/coro/.test(norm)) return MJS_DIRECTORY_ASSOCIATIONS[3];
  if (/realsa|representantes/.test(norm)) return MJS_DIRECTORY_ASSOCIATIONS[4];
  if (/grumis/.test(norm)) return MJS_DIRECTORY_ASSOCIATIONS[5];
  if (/forofos/.test(norm)) return MJS_DIRECTORY_ASSOCIATIONS[6];
  if (/\becos\b/.test(norm)) return MJS_DIRECTORY_ASSOCIATIONS[7];
  if (/\bcjdb\b|centro juvenil/.test(norm)) return MJS_DIRECTORY_ASSOCIATIONS[8];
  return '';
}

function matchPlantel(text = '') {
  const norm = normText(text);
  if (norm.includes('glandorff')) return MJS_SESSION_PLANTELES[0];
  if (norm.includes('kennedy')) return MJS_SESSION_PLANTELES[1];
  if (norm.includes('cordilleras')) return MJS_SESSION_PLANTELES[2];
  if (norm.includes('tsjb') || norm.includes('templo')) return MJS_SESSION_PLANTELES[3];
  return '';
}

function matchLevel(text = '') {
  const norm = normText(text);
  const all = [...PDB_GLANDORFF_LEVELS, ...ADS_KENNEDY_LEVELS];
  for (const lv of all) {
    const key = normText(lv.split('(')[0]);
    if (norm.includes(key)) return lv;
  }
  return '';
}

function matchPepsalAreaId(text = '') {
  const norm = normText(text);
  if (/educacion en la fe|evangelizacion|fe\b/.test(norm)) return 'PEPSAL-EF';
  if (/educativo[\s-]*cultural|cultura/.test(norm)) return 'PEPSAL-EC';
  if (/asociativ|espiritu de familia|mjs/.test(norm)) return 'PEPSAL-EA';
  if (/vocacional|proyecto de vida/.test(norm)) return 'PEPSAL-VOC';
  return '';
}

const SECTION_PATTERNS = [
  { key: 'title', regex: /^(?:titulo(?:\s+del\s+tema)?|tema(?:\s+de\s+la\s+sesion)?|nombre\s+de\s+la\s+sesion)\s*[:.-]?\s*(.*)$/i },
  { key: 'date', regex: /^fecha(?:\s+de\s+la\s+sesion)?\s*[:.-]?\s*(.*)$/i },
  { key: 'association', regex: /^(?:asociacion(?:\s+mjs)?|grupo(?:\s+mjs)?)\s*[:.-]?\s*(.*)$/i },
  { key: 'plantel', regex: /^(?:plantel|sede)\s*[:.-]?\s*(.*)$/i },
  { key: 'level', regex: /^(?:nivel|etapa|grado)\s*[:.-]?\s*(.*)$/i },
  { key: 'animators', regex: /^(?:animadores|responsables|imparte|encargados)\s*[:.-]?\s*(.*)$/i },
  { key: 'objective', regex: /^objetivo(?:\s+general|\s+de\s+la\s+sesion)?\s*[:.-]?\s*(.*)$/i },
  { key: 'pepsal', regex: /^(?:relacion\s+con\s+(?:el\s+)?pepsal|pepsal|conexion\s+pepsal)\s*[:.-]?\s*(.*)$/i },
  { key: 'materials', regex: /^(?:materiales(?:\s+generales)?|recursos)\s*[:.-]?\s*(.*)$/i },
  { key: 'games', regex: /^(?:\d+[\s.)-]+)?(?:juegos?(?:\s+y\s+dinamicas)?|dinamicas?(?:\s+y\s+juegos)?|rompehielos)\s*[:.-]?\s*(.*)$/i },
  { key: 'ubicacion', regex: /^(?:\d+[\s.)-]+)?(?:ubicacion|ver\s*\(?ubicacion\)?|realidad)\s*[:.-]?\s*(.*)$/i },
  { key: 'iluminacion', regex: /^(?:\d+[\s.)-]+)?(?:iluminacion|juzgar\s*\(?iluminacion\)?|palabra\s+de\s+dios)\s*[:.-]?\s*(.*)$/i },
  { key: 'bibleQuote', regex: /^(?:cita\s+biblica|lectura\s+biblica|evangelio)\s*[:.-]?\s*(.*)$/i },
  { key: 'apropiacion', regex: /^(?:\d+[\s.)-]+)?(?:apropiacion|actuar\s*\(?apropiacion\)?|compromiso)\s*[:.-]?\s*(.*)$/i },
  { key: 'celebracion', regex: /^(?:\d+[\s.)-]+)?(?:celebracion|oracion(?:\s+final)?)\s*[:.-]?\s*(.*)$/i },
  { key: 'annexes', regex: /^(?:\d+[\s.)-]+)?(?:anexos?|material\s+adicional|enlaces?)\s*[:.-]?\s*(.*)$/i },
];

export async function importMjsSessionFromDocx(file) {
  if (!file || !String(file.name || '').toLowerCase().endsWith('.docx')) {
    throw new Error('Selecciona un archivo de Word con extensión .docx.');
  }

  const buffer = await file.arrayBuffer();
  const xmlText = await extractWordDocumentXml(buffer);
  const lines = extractOrderedLinesFromXml(xmlText);

  if (lines.length === 0) {
    throw new Error('No se encontró texto legible dentro del documento Word.');
  }

  const buckets = {
    title: [],
    date: [],
    association: [],
    plantel: [],
    level: [],
    animators: [],
    objective: [],
    pepsal: [],
    materials: [],
    games: [],
    ubicacion: [],
    iluminacion: [],
    bibleQuote: [],
    apropiacion: [],
    celebracion: [],
    annexes: [],
    unassigned: [],
  };

  let activeSection = null;

  for (const line of lines) {
    const cleanLine = line.trim();
    if (!cleanLine) continue;

    // Quitar acentos solo para probar encabezado
    const normHead = cleanLine
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    let matched = false;
    for (const pat of SECTION_PATTERNS) {
      const m = normHead.match(pat.regex);
      if (m) {
        activeSection = pat.key;
        // Recuperar el resto preservando acentos originales
        const colonIdx = cleanLine.indexOf(':');
        let rest = '';
        if (colonIdx !== -1 && colonIdx < 38) {
          rest = cleanLine.slice(colonIdx + 1).trim();
        } else if (m[1] && m[1].trim()) {
          rest = cleanLine.slice(cleanLine.length - m[1].length).trim();
        }
        if (rest) buckets[activeSection].push(rest);
        matched = true;
        break;
      }
    }

    if (!matched) {
      if (activeSection) {
        buckets[activeSection].push(cleanLine);
      } else {
        buckets.unassigned.push(cleanLine);
      }
    }
  }

  // Fallback de título: primera línea no asignada o nombre del archivo
  const fallbackTitle =
    buckets.title.join(' ').trim() ||
    buckets.unassigned[0] ||
    file.name.replace(/\.docx$/i, '').replace(/[_-]+/g, ' ').trim();

  const fullTextJoined = lines.join(' ');
  const parsedDate =
    parseFlexibleDate(buckets.date.join(' ')) || parseFlexibleDate(buckets.unassigned.join(' '));
  const parsedAssociation =
    matchAssociation(buckets.association.join(' ')) || matchAssociation(fullTextJoined);
  const parsedPlantel =
    matchPlantel(buckets.plantel.join(' ')) || matchPlantel(fullTextJoined);
  const parsedLevel =
    matchLevel(buckets.level.join(' ')) || matchLevel(fullTextJoined);
  const pepsalRaw = buckets.pepsal.join('\n').trim();
  const parsedPepsalAreaId = matchPepsalAreaId(pepsalRaw);

  // Construir lista de juegos a partir de los párrafos bajo "games"
  const games = [];
  if (buckets.games.length > 0) {
    buckets.games.forEach((gLine, idx) => {
      const sepMatch = gLine.match(/^([^:—-]{2,60})\s*[:—-]\s*(.+)$/);
      if (sepMatch) {
        games.push({
          id: `g-${Date.now()}-${idx}`,
          name: sepMatch[1].replace(/^[\d•*-]+\s*/, '').trim(),
          moment: 'Bienvenida / Rompehielos',
          duration: '',
          materials: '',
          explanation: sepMatch[2].trim(),
        });
      } else if (games.length > 0 && gLine.length > 45) {
        games[games.length - 1].explanation = [
          games[games.length - 1].explanation,
          gLine,
        ]
          .filter(Boolean)
          .join('\n');
      } else {
        games.push({
          id: `g-${Date.now()}-${idx}`,
          name: gLine.length <= 55 ? gLine.replace(/^[\d•*-]+\s*/, '').trim() : `Juego ${games.length + 1}`,
          moment: 'Bienvenida / Rompehielos',
          duration: '',
          materials: '',
          explanation: gLine.length <= 55 ? '' : gLine,
        });
      }
    });
  }

  // Construir anexos detectando URLs
  const annexes = [];
  buckets.annexes.forEach((aLine, idx) => {
    const urlMatch = aLine.match(/https?:\/\/[^\s)]+/i);
    const url = urlMatch ? urlMatch[0] : '';
    const title = aLine.replace(url, '').replace(/[:—-]+$/, '').trim() || (url ? 'Material de apoyo' : aLine);
    annexes.push({
      id: `ax-${Date.now()}-${idx}`,
      title,
      url,
      notes: url ? '' : aLine,
    });
  });

  // Si no se detectaron las 4 secciones explícitas pero sí había contenido libre, ponerlo en Ubicación como respaldo
  let ubicacion = buckets.ubicacion.join('\n\n').trim();
  const iluminacion = buckets.iluminacion.join('\n\n').trim();
  const apropiacion = buckets.apropiacion.join('\n\n').trim();
  const celebracion = buckets.celebracion.join('\n\n').trim();

  if (!ubicacion && !iluminacion && !apropiacion && !celebracion && buckets.unassigned.length > 1) {
    ubicacion = buckets.unassigned.slice(1).join('\n\n').trim();
  }

  return {
    title: fallbackTitle,
    date: parsedDate,
    association: parsedAssociation,
    plantel: parsedPlantel,
    level: parsedLevel,
    animators: buckets.animators.join(', ').trim(),
    objective: buckets.objective.join('\n').trim(),
    pepsalAreaId: parsedPepsalAreaId,
    pepsalNote: pepsalRaw,
    materials: buckets.materials.join(', ').trim(),
    games,
    ubicacion,
    iluminacion,
    bibleQuote: buckets.bibleQuote.join(' ').trim(),
    apropiacion,
    celebracion,
    annexes,
  };
}
