// Anonymous gameplay telemetry (GDD §18): on by default, one-line notice + opt-out in Settings.
// Name, nickname and full birthday never leave the device; only zodiac and birth month are sent.
// Set ENDPOINT to the Google Apps Script web-app URL to start collecting.
export const ENDPOINT = '';

const KEY_OPT = 'tp-telemetry-off';
const KEY_DEV = 'tp-device';
const KEY_Q = 'tp-telemetry-queue';

function device(): string {
  let id = safeGet(KEY_DEV);
  if (!id) {
    id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    safeSet(KEY_DEV, id);
  }
  return id;
}

function safeGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function safeSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage unavailable */
  }
}

export function telemetryEnabled(): boolean {
  return safeGet(KEY_OPT) !== '1';
}
export function setTelemetry(on: boolean) {
  safeSet(KEY_OPT, on ? '0' : '1');
}

let queue: unknown[] = [];
try {
  queue = JSON.parse(safeGet(KEY_Q) || '[]');
} catch {
  queue = [];
}

export function track(event: string, data: Record<string, unknown>) {
  if (!telemetryEnabled()) return;
  queue.push({ e: event, t: Date.now(), d: data });
  if (queue.length > 500) queue = queue.slice(-500);
  safeSet(KEY_Q, JSON.stringify(queue));
}

export function context(info: { zodiac: string; birthM: number; gender: string; base: string }) {
  track('context', {
    ...info,
    ua: navigator.userAgent,
    webgpu: 'gpu' in navigator,
    w: window.innerWidth,
    h: window.innerHeight,
  });
}

/** sent once a month of game time and on page hide */
export function flush() {
  if (!ENDPOINT || !telemetryEnabled() || !queue.length) return;
  const body = JSON.stringify({ device: device(), v: 1, events: queue });
  let ok = false;
  try {
    ok = navigator.sendBeacon?.(ENDPOINT, body) ?? false;
  } catch {
    ok = false;
  }
  if (!ok) {
    fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', body }).catch(() => undefined);
  }
  queue = [];
  safeSet(KEY_Q, '[]');
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush);
}
