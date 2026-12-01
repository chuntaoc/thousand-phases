// Save slots, save codes, permanent progress and player settings.  AEML, NTUST
import { GameState } from './state';

export type Cmd = 'ok' | 'back' | 'schedule' | 'status' | 'chart' | 'save' | 'load' | 'options' | 'pause' | 'help' | 'fullscreen';
export const CMDS: Cmd[] = ['ok', 'back', 'schedule', 'status', 'chart', 'save', 'load', 'options', 'pause', 'help', 'fullscreen'];
export const DEFAULT_KEYS: Record<Cmd, string> = {
  ok: 'Enter', back: 'Escape', schedule: 's', status: 'd', chart: 'c', save: 'F5', load: 'F9', options: 'o', pause: 'p', help: 'h', fullscreen: 'f',
};

export interface Settings {
  lang: 'zh' | 'both' | 'en';
  bgm: boolean;
  sfx: boolean;
  volBgm: number;
  volSfx: number;
  fullscreen: boolean;
  renderer: 'webgpu' | 'webgl' | 'canvas';
  quality: 's' | 'm' | 'h';
  joystick: boolean;
  hints: boolean;
  fx: boolean;
  textSpeed: number; // characters per frame, 0 = instant
  keys: Record<Cmd, string>;
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'zh', bgm: false, sfx: true, volBgm: 0.6, volSfx: 0.7, fullscreen: false, renderer: 'webgpu', quality: 's',
  joystick: false, hints: true, fx: true, textSpeed: 2, keys: { ...DEFAULT_KEYS },
};

export interface Meta {
  endings: string[];
  album: string[];
  runs: number;
  inherit?: { stat: string; value: number };
  settings: Settings;
  introSeen: boolean;
}

const META_KEY = 'tp-meta';
export const SLOTS = [0, 1, 2, 3, 4, 5]; // 0 = auto save
const slotKey = (i: number) => `tp-save-${i}`;

function get(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function set(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage unavailable: progress lives only in memory this session */
  }
}

export function loadMeta(): Meta {
  const def: Meta = { endings: [], album: [], runs: 0, settings: { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } }, introSeen: false };
  try {
    const raw = JSON.parse(get(META_KEY) || '{}');
    const m: Meta = { ...def, ...raw, settings: { ...def.settings, ...(raw.settings ?? {}), keys: { ...DEFAULT_KEYS, ...(raw.settings?.keys ?? {}) } } };
    // repair values a damaged or hand-edited store might hold
    const st = m.settings;
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      if (typeof st[k] !== typeof DEFAULT_SETTINGS[k]) (st as unknown as Record<string, unknown>)[k] = DEFAULT_SETTINGS[k];
    }
    if (!Array.isArray(m.endings)) m.endings = [];
    if (!Array.isArray(m.album)) m.album = [];
    return m;
  } catch {
    return def;
  }
}

export function saveMeta(m: Meta) {
  set(META_KEY, JSON.stringify(m));
}

export interface SlotInfo { at: number; s: GameState; thumb?: string }

export function saveSlot(i: number, s: GameState, thumb?: string) {
  set(slotKey(i), JSON.stringify({ at: Date.now(), s, thumb }));
}

export function loadSlot(i: number): SlotInfo | null {
  try {
    const raw = get(slotKey(i));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function deleteSlot(i: number) {
  try {
    localStorage.removeItem(slotKey(i));
  } catch {
    /* ignore */
  }
}

// save codes carry a checksum so a hand-edited code is rejected
function sum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export function exportCode(s: GameState): string {
  const json = JSON.stringify(s);
  const b = btoa(unescape(encodeURIComponent(json)));
  return `TP1.${sum('AEML-NTUST' + b)}.${b}`;
}

export function importCode(code: string): GameState | null {
  try {
    const [tag, chk, b] = code.trim().split('.');
    if (tag !== 'TP1' || sum('AEML-NTUST' + b) !== chk) return null;
    const s = JSON.parse(decodeURIComponent(escape(atob(b))));
    return s && s.v === 1 ? (s as GameState) : null;
  } catch {
    return null;
  }
}
