// Origin and integrity marks.  AEML, NTUST — Thousand Phases: Spirit Forge Academy
// Browser code can always be copied; these checks make an altered or re-hosted copy identifiable:
//  1. the text dictionary in the page must match the build-time fingerprint,
//  2. the credit line must be present and unchanged,
//  3. the page should be served from an official host.
// If a check fails, the game still runs but shows a permanent notice and stamps every image.

declare const __L10N_HASH__: string;
declare const __BUILD_ID__: string;

export const OWNER = 'AEML, NTUST';
export const OWNER_FULL = 'NTUST CEE Advanced Engineering Materials Laboratory (AEML, NTUST)';
export const BUILD_ID: string = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'AEML-NTUST-dev';
const CREDIT_FP = '1097bf0f';
const OFFICIAL_HOSTS = ['chuntaoc.github.io', 'concrete.tw', 'concrete.support', 'localhost', '127.0.0.1', 'claude.ai', 'claudeusercontent.com', 'blogspot.com', 'blogger.com', ''];

function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

export function creditFingerprint(text: string) {
  return fnv('AEML' + text.trim()).slice(0, 8);
}

export interface Integrity { ok: boolean; reasons: string[] }

export function verify(): Integrity {
  const reasons: string[] = [];
  let sig = '';
  for (const lang of ['zh', 'en']) {
    document.querySelectorAll(`#tp-l10n [data-lang="${lang}"] [data-k]`).forEach((el) => {
      sig += `${el.getAttribute('data-k')}=${el.textContent}\n`;
    });
  }
  if (typeof __L10N_HASH__ !== 'undefined' && fnv(sig) !== __L10N_HASH__) reasons.push('text');
  const credit = document.getElementById('tp-credit')?.textContent ?? '';
  if (!credit.includes('AEML') || creditFingerprint(credit) !== CREDIT_FP) reasons.push('credit');
  const host = location.hostname;
  if (!OFFICIAL_HOSTS.some((h) => host === h || host.endsWith('.' + h))) reasons.push('host');
  return { ok: reasons.length === 0, reasons };
}

/** tiny corner mark on generated images (micrographs, diploma) */
export function stamp(c: HTMLCanvasElement, tampered: boolean) {
  const g = c.getContext('2d');
  if (!g) return;
  g.save();
  g.font = `${Math.max(9, Math.round(c.width / 40))}px sans-serif`;
  g.fillStyle = tampered ? 'rgba(255,60,60,0.9)' : 'rgba(255,255,255,0.45)';
  g.textAlign = 'right';
  g.fillText(tampered ? 'UNOFFICIAL COPY - AEML, NTUST' : 'AEML, NTUST', c.width - 6, c.height - 6);
  g.restore();
}
