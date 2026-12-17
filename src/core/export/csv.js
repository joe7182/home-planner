// One schedule table (tables.js) as CSV text.
//   toCSV(table, { lang }) → string
// Format (RFC 4180):
//   - UTF-8 with a byte order mark (U+FEFF first), so Excel opens Arabic text correctly; comma separator; CRLF line ends
//     (the last line ends with CRLF too).
//   - A field is quoted ("…") when it holds a comma, a semicolon, a double quote, CR or LF, or starts or ends with a space; a double
//     quote inside is written twice.
//   - Line 1: the column labels, with the unit in brackets: "Design current (A)".
//   - Then one line per row, then the totals row (if the table has one), then an empty line and one line per note
//     (each note is one field).
//   - Numbers: dot as decimal mark, no thousands separator, rounded to the column's `digits` (default 2) for display;
//     no trailing zeros (2.50 → "2.5"), never "-0". The full value stays in the table data and in the XLSX file.
//     An empty cell (no value, e.g. a cost without a price) is an empty field, never 0.
//   - A text cell that starts with = + - @ or a tab is written with a leading apostrophe ('), so a spreadsheet does
//     not run it as a formula (room names are the user's own text). Numbers are never changed this way.
// `lang` is accepted for symmetry with toXLSX; the words are already in the table (made with that language's t).
// "CSV for Excel" (Phase 5b): opts.sep and opts.decimal. Excel opens a double-clicked CSV with the list separator of
// the computer's region, which is ';' where the decimal mark is a comma. A browser cannot read that Windows setting, so
// the UI guesses it from the browser's number format (csvFormatFor) and lets the user switch. No "sep=" first line:
// it breaks other programs that read the file.

export const BOM = '﻿';

/** A number as CSV text: rounded to `digits`, dot decimal (or `decimal`), no grouping; '' for no value. */
export function csvNumber(v, digits = 2, decimal = '.') {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '';
  const r = Number(v.toFixed(Math.max(0, Math.min(10, digits))));
  const s = Object.is(r, -0) || r === 0 ? '0' : String(r);
  return decimal === '.' ? s : s.replace('.', decimal);
}

/** Separator and decimal mark of a "CSV for Excel" file, from the region's decimal mark (',' → ';' and ','). */
export const csvFormatFor = (decimalMark) => (decimalMark === ',' ? { sep: ';', decimal: ',' } : { sep: ',', decimal: '.' });

/** One field, quoted when needed. */
export function csvField(s, sep = ',') {
  s = s == null ? '' : String(s);
  if (/[",;\r\n]/.test(s) || s.includes(sep) || /^\s|\s$/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

const guard = (s) => (/^[=+\-@\t]/.test(s) ? "'" + s : s);

function cells(table, row, decimal) {
  return table.columns.map((c) => {
    const v = row[c.key];
    if (c.type === 'number') return csvNumber(v, c.digits ?? 2, decimal);
    return v == null ? '' : guard(String(v));
  });
}

export const headerLabel = (c) => (c.unit ? `${c.label} (${c.unit})` : c.label);

export function toCSV(table, { lang, sep = ',', decimal = '.' } = {}) { void lang;
  if (!(sep === ',' && decimal === '.') && !(sep === ';' && decimal === ',')) throw new Error('toCSV: use "," with "." or ";" with ","');
  const lines = [table.columns.map(headerLabel)];
  for (const r of table.rows) lines.push(cells(table, r, decimal));
  if (table.totals) lines.push(cells(table, table.totals, decimal));
  if (table.notes && table.notes.length) { lines.push(['']); for (const n of table.notes) lines.push([String(n)]); }
  return BOM + lines.map((l) => l.map((f) => csvField(f, sep)).join(sep)).join('\r\n') + '\r\n';
}
