// Schedule tables (tables.js) as an Excel workbook (Office Open XML, .xlsx), written by hand: no package.
//   toXLSX(tables, { lang, title, date }) → Uint8Array
// The file is a ZIP archive of stored (uncompressed) entries, each with its CRC-32, local header, central directory
// record and the end record; file names are flagged UTF-8 (bit 11). Parts:
//   [Content_Types].xml, _rels/.rels, docProps/core.xml (title, date), docProps/app.xml, xl/workbook.xml,
//   xl/_rels/workbook.xml.rels, xl/styles.xml, xl/worksheets/sheet1.xml … (one sheet per table, in order).
// A sheet: row 1 = column labels with units (bold), frozen so it stays in view; one row per table row; the totals row
// in bold; an empty row; one row per note (in column A). Text cells are inline strings (t="inlineStr"); number cells
// are numbers at full precision (shown with the number format: grouping and the column's decimals 0 or 2). An empty
// cell is left out (never 0). Arabic (lang 'ar'): the sheet view is right-to-left (rightToLeft="1").
// Sheet names: the table title without []:*?/\ , cut to 31 characters, made unique. `date` (Date, ISO text or ms) is
// the document date and the time stamp of the ZIP entries; nothing here reads the clock.
import { headerLabel } from './csv.js';

const enc = new TextEncoder();

// ------------------------------------------------------------------------------------------------ CRC-32 and ZIP
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
/** CRC-32 (ISO 3309 / ZIP) of a byte array. */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** MS-DOS time and date of a moment (UTC parts; years before 1980 are clamped to 1980-01-01). */
function dosTime(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1980) return { time: 0, date: (0 << 9) | (1 << 5) | 1 };
  return {
    time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1),
    date: ((Math.min(2107, d.getUTCFullYear()) - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(),
  };
}

/**
 * A ZIP archive of stored entries. files: [{ name, data: Uint8Array | string }].
 * @returns Uint8Array
 */
export function zipStored(files, date) {
  const { time, date: dd } = dosTime(date);
  const parts = []; const central = []; let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name); const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data; const crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, time, true); h.setUint16(12, dd, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
    h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, time, true); c.setUint16(14, dd, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true);
    c.setUint32(38, 0, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, x) => s + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(4, 0, true); e.setUint16(6, 0, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, offset, true); e.setUint16(20, 0, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let p = 0;
  for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}

// ------------------------------------------------------------------------------------------------ XML pieces
/** XML text: escaped, and characters XML 1.0 does not allow removed. */
export function xmlText(s) {
  return String(s ?? '').replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
/** Column letters of a 0-based index: 0 → A, 25 → Z, 26 → AA. */
export function colName(i) { let s = ''; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

/** Sheet names: no []:*?/\ , not empty, at most 31 characters, no apostrophe at either end, unique (case-blind). */
export function sheetNames(titles) {
  const used = new Set(); const out = [];
  titles.forEach((t, i) => {
    let base = String(t ?? '').replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '') || 'Sheet' + (i + 1);
    let name = [...base].slice(0, 31).join(''); let k = 2;
    while (used.has(name.toLowerCase())) { const suf = ' (' + k++ + ')'; name = [...base].slice(0, 31 - suf.length).join('') + suf; }
    used.add(name.toLowerCase()); out.push(name);
  });
  return out;
}

// styles: 0 default · 1 bold (header, totals text) · 2 number 2 decimals · 3 number 0 decimals · 4 bold number 2 · 5 bold number 0
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
<xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const strCell = (ref, s, style = 0) => `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${xmlText(s)}</t></is></c>`;
const numCell = (ref, v, style) => `<c r="${ref}" s="${style}"><v>${String(v)}</v></c>`;

/** One worksheet XML for a table. */
export function sheetXml(table, { rtl = false } = {}) {
  const cols = table.columns; const rowsXml = []; let r = 1;
  const last = colName(Math.max(0, cols.length - 1));
  rowsXml.push(`<row r="${r}">${cols.map((c, i) => strCell(colName(i) + r, headerLabel(c), 1)).join('')}</row>`);
  const dataRow = (row, bold) => {
    r++; const cells = [];
    cols.forEach((c, i) => {
      const v = row[c.key]; const ref = colName(i) + r;
      if (c.type === 'number') { if (typeof v === 'number' && Number.isFinite(v)) cells.push(numCell(ref, v, (c.digits ?? 2) === 0 ? (bold ? 5 : 3) : (bold ? 4 : 2))); }
      else if (v != null && String(v) !== '') cells.push(strCell(ref, v, bold ? 1 : 0));
    });
    rowsXml.push(`<row r="${r}">${cells.join('')}</row>`);
  };
  for (const row of table.rows) dataRow(row, row._kind === 'subtotal' || row._kind === 'board');
  if (table.totals) dataRow(table.totals, true);
  if (table.notes && table.notes.length) { r++; for (const n of table.notes) { r++; rowsXml.push(`<row r="${r}">${strCell('A' + r, n)}</row>`); } }
  const width = (c) => Math.max(8, Math.min(50, [...headerLabel(c)].length + 2));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${last}${r}"/>
<sheetViews><sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${width(c)}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rowsXml.join('')}</sheetData>
</worksheet>`;
}

const toDate = (d) => (d instanceof Date ? d : d == null ? null : new Date(d));
const w3cdtf = (d) => (d && !Number.isNaN(d.getTime()) ? d.toISOString().replace(/\.\d{3}Z$/, 'Z') : null);

/** The workbook: one sheet per table. */
export function toXLSX(tables, { lang = 'ar', title = '', date } = {}) {
  const d = toDate(date); const names = sheetNames(tables.map((t) => t.title)); const rtl = lang === 'ar';
  const n = tables.length;
  const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${tables.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n')}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;
  const when = w3cdtf(d);
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${xmlText(title)}</dc:title><dc:language>${xmlText(lang)}</dc:language>${when ? `<dcterms:created xsi:type="dcterms:W3CDTF">${when}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${when}</dcterms:modified>` : ''}
</cp:coreProperties>`;
  const app = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>home-planner-v3</Application></Properties>`;
  const wb = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<bookViews><workbookView/></bookViews>
<sheets>${names.map((nm, i) => `<sheet name="${xmlText(nm)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
</workbook>`;
  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${tables.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n')}
<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
  const files = [
    { name: '[Content_Types].xml', data: ct }, { name: '_rels/.rels', data: rels },
    { name: 'docProps/core.xml', data: core }, { name: 'docProps/app.xml', data: app },
    { name: 'xl/workbook.xml', data: wb }, { name: 'xl/_rels/workbook.xml.rels', data: wbRels }, { name: 'xl/styles.xml', data: STYLES },
    ...tables.map((t, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(t, { rtl }) })),
  ];
  return zipStored(files, d);
}
