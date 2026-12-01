// Runtime text lookup. All human-readable text lives in the HTML page (injected at build time
// from src/i18n/dict.ts by the l10n Vite plugin), so the JavaScript bundle stays pure ASCII and
// survives Blogger's habit of turning non-ASCII characters into numeric character references.
// Quiz keys (prefix "q.") are stored encoded and decoded here on demand.
//
// AEML, NTUST - Thousand Phases: Spirit Forge Academy

export type Lang = 'zh' | 'both' | 'en';

const zh = new Map<string, string>();
const en = new Map<string, string>();
let mode: Lang = 'zh';

export const ENC_KEY = 'AEML-NTUST-CEE-ThousandPhases';

/** XOR + base64 decoding of an encoded dictionary value */
export function decode(v: string): string {
  if (!v.startsWith('enc:')) return v;
  const bin = atob(v.slice(4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ ENC_KEY.charCodeAt(i % ENC_KEY.length);
  return new TextDecoder().decode(bytes);
}

/** read the dictionary from the page */
export function loadFromDom(root: ParentNode = document) {
  for (const lang of ['zh', 'en'] as const) {
    const host = root.querySelector(`#tp-l10n [data-lang="${lang}"]`);
    if (!host) continue;
    const map = lang === 'zh' ? zh : en;
    host.querySelectorAll('[data-k]').forEach((el) => map.set(el.getAttribute('data-k')!, el.textContent ?? ''));
  }
}

/** used by tests and the dev fallback */
export function loadFromObject(d: Record<string, [string, string]>) {
  for (const [k, [z, e]] of Object.entries(d)) {
    zh.set(k, z);
    en.set(k, e);
  }
}

export function setLang(l: Lang) {
  mode = l;
  document?.documentElement?.setAttribute('lang', l === 'en' ? 'en' : 'zh-Hant-TW');
}
export function getLang(): Lang {
  return mode;
}

function fill(s: string, vars?: Record<string, string | number>): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : `{${k}}`));
}

export function tz(key: string, vars?: Record<string, string | number>): string {
  return fill(decode(zh.get(key) ?? en.get(key) ?? key), vars);
}
export function te(key: string, vars?: Record<string, string | number>): string {
  return fill(decode(en.get(key) ?? zh.get(key) ?? key), vars);
}

/** text in the current language; bilingual mode joins both (short labels on one line) */
export function t(key: string, vars?: Record<string, string | number>): string {
  if (mode === 'zh') return tz(key, vars);
  if (mode === 'en') return te(key, vars);
  const a = tz(key, vars);
  const b = te(key, vars);
  if (a === b) return a;
  return a.length <= 14 && !a.includes('\n') ? `${a} / ${b}` : `${a}\n${b}`;
}

/** short label: bilingual mode stacks the English under the Chinese as small text (HTML) */
export function tl(key: string, vars?: Record<string, string | number>): string {
  if (mode !== 'both') return esc(t(key, vars));
  const a = tz(key, vars);
  const b = te(key, vars);
  return a === b ? esc(a) : `${esc(a)}<span class="en">${esc(b)}</span>`;
}

export function has(key: string): boolean {
  return zh.has(key) || en.has(key);
}

export function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
