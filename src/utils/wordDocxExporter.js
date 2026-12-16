// Generador nativo de archivos Word (.docx / OOXML) sin dependencias externas
// Produce un paquete ZIP estándar (STORE + CRC32) con word/document.xml válido
// compatible con Microsoft Word, Google Docs, Apple Pages y LibreOffice.

function escapeXml(text = '') {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipStore(entries = []) {
  const encoder = new TextEncoder();
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  entries.forEach(({ name, content }) => {
    const nameBytes = encoder.encode(name);
    const dataBytes = content instanceof Uint8Array ? content : encoder.encode(content);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORE (uncompressed)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  });

  const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  localChunks.forEach((c) => {
    result.set(c, pos);
    pos += c.length;
  });
  centralChunks.forEach((c) => {
    result.set(c, pos);
    pos += c.length;
  });
  result.set(eocd, pos);
  return result;
}

function wParagraph(text, { bold = false, italic = false, size = 21, color = '1E293B', spaceAfter = 120, spaceBefore = 0 } = {}) {
  const lines = String(text || '').split(/\r?\n/);
  const runs = lines
    .map((line, i) => {
      const br = i > 0 ? '<w:br/>' : '';
      return `${br}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`;
    })
    .join('');

  return `<w:p><w:pPr><w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${
    bold ? '<w:b/>' : ''
  }${italic ? '<w:i/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr>${runs}</w:r></w:p>`;
}

function wHeading(text, { size = 26, color = '1A235A', spaceBefore = 220, spaceAfter = 100 } = {}) {
  return wParagraph(text, { bold: true, size, color, spaceBefore, spaceAfter });
}

function wTable(headers = [], rows = [], colWidths = []) {
  const defaultWidth = Math.floor(10080 / Math.max(1, headers.length));
  const widths = headers.map((_, i) => colWidths[i] || defaultWidth);
  const gridCols = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');

  const cellBorders =
    '<w:tcBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tcBorders>';
  const cellMargins =
    '<w:tcMar><w:top w:w="90" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar>';

  const headerRow = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${headers
    .map(
      (h, i) =>
        `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="1A235A"/>${cellBorders}${cellMargins}</w:tcPr>${wParagraph(
          h,
          { bold: true, size: 19, color: 'FFFFFF', spaceAfter: 0 }
        )}</w:tc>`
    )
    .join('')}</w:tr>`;

  const bodyRows = rows
    .map((row, rIdx) => {
      const fill = rIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
      return `<w:tr>${headers
        .map(
          (_, i) =>
            `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>${cellBorders}${cellMargins}</w:tcPr>${wParagraph(
              row[i] || '—',
              { bold: i === 0, size: 19, color: '1E293B', spaceAfter: 0 }
            )}</w:tc>`
        )
        .join('')}</w:tr>`;
    })
    .join('');

  return `<w:tbl><w:tblPr><w:tblW w:w="10080" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${headerRow}${bodyRows}</w:tbl>`;
}

export function buildDocxBytes({ title = 'Documento Pastoral', subtitle = '', sections = [] } = {}) {
  const bodyParts = [
    wParagraph('ESFER SALESIANOS CHIHUAHUA · DEPARTAMENTO DE PASTORAL', {
      bold: true,
      size: 18,
      color: '2B3890',
      spaceAfter: 60,
    }),
    wHeading(title, { size: 32, color: '141D4F', spaceBefore: 0, spaceAfter: 80 }),
  ];

  if (subtitle) {
    bodyParts.push(wParagraph(subtitle, { size: 20, color: '475569', spaceAfter: 180 }));
  }

  sections.forEach((sec) => {
    if (!sec) return;
    if (sec.heading) {
      bodyParts.push(wHeading(sec.heading));
    }
    if (sec.text) {
      bodyParts.push(wParagraph(sec.text));
    }
    if (Array.isArray(sec.bullets) && sec.bullets.length > 0) {
      sec.bullets.forEach((b) => {
        bodyParts.push(wParagraph(`• ${b}`, { spaceAfter: 70 }));
      });
    }
    if (sec.table && Array.isArray(sec.table.headers) && Array.isArray(sec.table.rows)) {
      bodyParts.push(wTable(sec.table.headers, sec.table.rows, sec.table.colWidths || []));
      bodyParts.push(wParagraph('', { spaceAfter: 100 }));
    }
  });

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  return buildZipStore([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: relsXml },
    { name: 'word/document.xml', content: documentXml },
  ]);
}

export function downloadDocxFile({ fileName = 'reporte-pastoral.docx', title, subtitle, sections }) {
  const bytes = buildDocxBytes({ title, subtitle, sections });
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = fileName.endsWith('.docx') ? fileName : `${fileName}.docx`;
  link.href = url;
  link.setAttribute('download', safeName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
