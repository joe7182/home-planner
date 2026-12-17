// Text and page sizes of the PDFs Chrome prints (the report and the electrical drawing set print tests).
import zlib from 'node:zlib';

// ---- minimal text extraction from the PDFs Chrome (Skia) prints, for the print tests only: pages in order, the text of each
// page from its content streams, glyphs mapped back to Unicode through each font's ToUnicode CMap. Enough to find words
// and numbers; not a general PDF reader (no encryption, object streams or compressed xref, which Skia does not write).
export function objects(buf) {
  const s = buf.toString('latin1'); const out = new Map(); const re = /(\d+) 0 obj\b/g; let m;
  while ((m = re.exec(s))) {
    const start = m.index + m[0].length; const end = s.indexOf('endobj', start); if (end < 0) break;
    const body = s.slice(start, end); const si = body.search(/stream\r?\n/);
    let dict = body, stream = null;
    if (si >= 0 && /^\s*<</.test(body)) {
      dict = body.slice(0, si); const off = start + si + body.slice(si).match(/stream\r?\n/)[0].length;
      const len = /\/Length (\d+)/.exec(dict); const raw = buf.subarray(off, len ? off + +len[1] : start + body.indexOf('endstream'));
      stream = /\/FlateDecode/.test(dict) ? zlib.inflateSync(raw) : raw;
    }
    out.set(+m[1], { dict, stream }); re.lastIndex = end;
  }
  return out;
}
const refs = (s) => [...String(s).matchAll(/(\d+) 0 R/g)].map((x) => +x[1]);

function cmapOf(buf) {
  const s = buf.toString('latin1'); const map = new Map(); const u = (h) => { let r = ''; for (let i = 0; i + 4 <= h.length; i += 4) r += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return r; };
  for (const b of s.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const x of b[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>/g)) map.set(parseInt(x[1], 16), u(x[2]));
  for (const b of s.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const x of b[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]*>|\[[^\]]*\])/g)) {
    const a = parseInt(x[1], 16), z = parseInt(x[2], 16);
    if (x[3][0] === '[') { const arr = [...x[3].matchAll(/<([0-9A-Fa-f]*)>/g)].map((y) => u(y[1])); for (let g = a; g <= z; g++) map.set(g, arr[g - a] || ''); }
    else { const h = x[3].slice(1, -1); const base = parseInt(h.slice(-4), 16); const pre = u(h.slice(0, -4)); for (let g = a; g <= z; g++) map.set(g, pre + String.fromCharCode(base + g - a)); }
  }
  return map;
}

/** @returns {string[]} the text of each page, in page order (runs placed by a new text matrix are joined by a space). */
export function pdfPages(buf) {
  const O = objects(buf); const get = (n) => O.get(n) || { dict: '', stream: null };
  const rootPages = [...O.entries()].find(([, o]) => /\/Type\s*\/Pages\b/.test(o.dict) && !/\/Parent/.test(o.dict));
  const pages = []; const walkP = (n) => { const d = get(n).dict; if (/\/Type\s*\/Pages\b/.test(d)) { const k = /\/Kids\s*\[([^\]]*)\]/.exec(d); for (const r of refs(k ? k[1] : '')) walkP(r); } else pages.push(n); };
  if (rootPages) walkP(rootPages[0]);
  const cmaps = new Map(); const fontMap = (n) => { if (!cmaps.has(n)) { const tu = /\/ToUnicode (\d+) 0 R/.exec(get(n).dict); cmaps.set(n, tu ? cmapOf(get(+tu[1]).stream) : new Map()); } return cmaps.get(n); };
  return pages.map((pn) => {
    const pd = get(pn).dict; let res = /\/Resources\s*(\d+) 0 R/.exec(pd); res = res ? get(+res[1]).dict : pd;
    let fd = /\/Font\s*(\d+) 0 R/.exec(res); fd = fd ? get(+fd[1]).dict : ((/\/Font\s*<<([\s\S]*?)>>/.exec(res) || [])[1] || '');
    const fonts = Object.fromEntries([...fd.matchAll(/\/(\w+)\s+(\d+) 0 R/g)].map((x) => [x[1], +x[2]]));
    const c = /\/Contents\s*(\[[^\]]*\]|\d+ 0 R)/.exec(pd); let text = ''; let map = new Map();
    for (const cn of refs(c ? c[1] : '')) {
      const s = (get(cn).stream || Buffer.alloc(0)).toString('latin1');
      for (const tok of s.matchAll(/\/(\w+)\s+[\d.]+\s+Tf|<([0-9A-Fa-f]*)>\s*Tj|\[((?:[^\]])*)\]\s*TJ|\bTm\b|\bBT\b/g)) {
        if (tok[1]) { map = fontMap(fonts[tok[1]]); continue; }
        const hexes = tok[2] != null ? [tok[2]] : tok[3] != null ? [...tok[3].matchAll(/<([0-9A-Fa-f]*)>/g)].map((x) => x[1]) : null;
        if (!hexes) { text += ' '; continue; }
        for (const h of hexes) for (let i = 0; i + 4 <= h.length; i += 4) text += map.get(parseInt(h.slice(i, i + 4), 16)) ?? '';
      }
    }
    return text.replace(/\s+/g, ' ').trim();
  });
}

/** Each page's size in PDF points [w, h], in page order (from its MediaBox, or its parent's). */
export function pdfPageSizes(buf) {
  const O = objects(buf); const get = (n) => O.get(n) || { dict: '', stream: null };
  const rootPages = [...O.entries()].find(([, o]) => /\/Type\s*\/Pages\b/.test(o.dict) && !/\/Parent/.test(o.dict));
  const box = (d) => { const m = /\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/.exec(d); return m ? [+m[3] - +m[1], +m[4] - +m[2]] : null; };
  const out = []; const walk = (n, inherited) => { const d = get(n).dict; const b = box(d) || inherited;
    if (/\/Type\s*\/Pages\b/.test(d)) { const k = /\/Kids\s*\[([^\]]*)\]/.exec(d); for (const r of refs(k ? k[1] : '')) walk(r, b); } else out.push(b); };
  if (rootPages) walk(rootPages[0], null);
  return out;
}
