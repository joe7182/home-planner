// Readable display of structured values (lists, tables, sets of ranges) in "Values used" and in the trace panel, instead
// of raw JSON (reviewer, Phase 4a). Pure: returns HTML. Names come from the dictionaries where they exist (a registry key
// → its row name, a room kind → its word); anything else shows as written.
import { asmName } from '../../i18n/asm-name.js';
import { fmtNum } from './trace.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
// up to 4 decimals, no trailing zeros
const num = (v) => fmtNum(Number(v.toFixed(Math.abs(v) >= 100 ? 0 : 4)), Math.abs(v) >= 100 ? 0 : (String(Number(v.toFixed(4))).split('.')[1] || '').length);
const pair = (v) => Array.isArray(v) && v.length === 2 && v.every(isNum);

/** Words for a key inside a structured value: a registry key → its row name, a room kind or electrical group → its
 *  word, else the key as written. */
export function keyName(k, t) {
  const named = asmName(k, t); if (named) return named;
  for (const p of ['readable.key.', 'ed.kind.', 'elb.type.', 'trace.val.', 'pv.load.', 'pv.batt.']) { try { return t(p + k); } catch { /* next */ } }
  return String(k);
}

function scalar(v, t) {
  if (isNum(v)) return `<span class="ltr">${esc(num(v))}</span>`;
  if (typeof v === 'boolean') return v ? '✓' : '✗';
  if (v == null) return '–';
  if (pair(v)) return `<span class="ltr">${esc(num(v[0]))} – ${esc(num(v[1]))}</span>`;
  if (Array.isArray(v) && v.length && v.every(pair)) return `<span class="ltr">${v.map((p) => esc(num(p[0]) + '–' + num(p[1]))).join(', ')}</span>`;
  if (Array.isArray(v) && v.every(Array.isArray)) return v.map((r) => scalar(r, t)).join('; ');
  if (Array.isArray(v) && v.every((x) => isNum(x) || typeof x === 'string')) return `<span class="ltr">${v.map((x) => esc(isNum(x) ? num(x) : x)).join(', ')}</span>`;
  if (typeof v === 'object' && !Array.isArray(v)) return Object.entries(v).map(([k, x]) => `${esc(keyName(k, t))} ${scalar(x, t)}`).join(' · ');
  return esc(typeof v === 'string' ? v : JSON.stringify(v));
}

/** The plan generator's rules: [id, text, pattern, switchable] → one line per rule, in the user's language. */
function rules(v, t) {
  const pat = (p) => (p === 'both' ? t('readable.rule.both') : t('site.o.pattern.' + p));
  return `<ol class="rd-list">${v.map(([id, , p, sw]) => `<li><b class="ltr">${esc(id)}</b> ${esc(t('site.rule.' + id))} <span class="note">(${esc(pat(p))}${sw ? '' : ' · ' + esc(t('readable.rule.fixed'))})</span></li>`).join('')}</ol>`;
}

/**
 * HTML for a value. @param key the registry key (or null) @param t the language's t()
 * Numbers stay numbers; a list of numbers is a line; {name: [low, high]} is one line per name; {name: number|object}
 * is one line per name; a table (list of equal-length number rows) is a small table; gen.rules is its rules.
 */
export function readableValue(key, v, t) {
  if (key === 'gen.rules' && Array.isArray(v)) return rules(v, t);
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const ents = Object.entries(v);
    return `<ul class="rd-list">${ents.map(([k, x]) => `<li>${esc(keyName(k, t))}: ${scalar(x, t)}</li>`).join('')}</ul>`;
  }
  if (Array.isArray(v) && v.length && v.every((r) => Array.isArray(r) && r.length === v[0].length)) {
    return `<table class="rd-table ltr"><tbody>${v.map((r) => `<tr>${r.map((x) => `<td>${isNum(x) ? esc(num(x)) : esc(keyName(x, t))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  return scalar(v, t);
}

/** True when a value is structured (shown by readableValue, not as one number). */
export const isStructured = (v) => !!v && typeof v === 'object';
