// Keyboard commands with user-defined bindings, arrow-key focus navigation and the on-screen joystick.
import { Cmd } from '../game/save';
import { app } from './ctx';
import { tl } from '../i18n/i18n';

type Handler = (cmd: Cmd) => boolean | void;
const handlers: Handler[] = [];

/** register a handler; the most recent one gets first chance. Returns an unregister function. */
export function onCmd(h: Handler): () => void {
  handlers.unshift(h);
  return () => {
    const i = handlers.indexOf(h);
    if (i >= 0) handlers.splice(i, 1);
  };
}

export function fire(cmd: Cmd) {
  if (cmd === 'ok') {
    const el = document.activeElement as HTMLElement | null;
    if (el && el.tagName === 'BUTTON' && isInTopLayer(el)) {
      el.click();
      return;
    }
  }
  // while a dialog is open, Back closes it and screen-level commands are held back
  const ov = document.querySelectorAll<HTMLElement>('.overlay');
  if (ov.length) {
    const top = ov[ov.length - 1];
    if (cmd === 'back') {
      const labels = ['ui.cancel', 'ui.close', 'ui.back'].map((k) => tl(k));
      const all = Array.from(top.querySelectorAll<HTMLButtonElement>('button'));
      const b = top.querySelector<HTMLButtonElement>('[data-back]') ?? all.filter((x) => labels.includes(x.innerHTML)).pop() ?? all.filter((x) => x.classList.contains('ghost')).pop();
      if (b) { b.click(); return; }
    }
    if (cmd !== 'pause' && cmd !== 'fullscreen' && cmd !== 'help' && cmd !== 'ok' && cmd !== 'back') return;
  }
  for (const h of handlers.slice()) if (h(cmd) === true) return;
}

function topLayer(): HTMLElement {
  const ov = document.querySelectorAll<HTMLElement>('.overlay');
  return ov.length ? ov[ov.length - 1] : (document.querySelector('#vp') as HTMLElement) ?? document.body;
}

function isInTopLayer(el: HTMLElement) {
  return topLayer().contains(el);
}

/** move focus to the nearest visible button in a direction */
export function moveFocus(dx: number, dy: number) {
  const layer = topLayer();
  const items = Array.from(layer.querySelectorAll<HTMLElement>('button:not([disabled]), input, select')).filter((e) => e.offsetParent !== null);
  if (!items.length) return;
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !items.includes(cur)) {
    items[0].focus();
    return;
  }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const e of items) {
    if (e === cur) continue;
    const b = e.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const vx = bx - ax, vy = by - ay;
    const along = vx * dx + vy * dy;
    if (along <= 2) continue;
    const across = Math.abs(vx * dy) + Math.abs(vy * dx);
    const score = along + across * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  best?.focus();
}

export function keyName(e: KeyboardEvent): string {
  return e.key.length === 1 ? e.key.toLowerCase() : e.key;
}

let capturing: ((k: string) => void) | null = null;
export function captureNextKey(cb: (k: string) => void) {
  capturing = cb;
}

export function installKeyboard() {
  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (capturing) {
      e.preventDefault();
      const cb = capturing;
      capturing = null;
      cb(k);
      return;
    }
    const tag = (e.target as HTMLElement)?.tagName;
    const typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
    if (!typing) {
      if (k === 'ArrowLeft') { moveFocus(-1, 0); e.preventDefault(); return; }
      if (k === 'ArrowRight') { moveFocus(1, 0); e.preventDefault(); return; }
      if (k === 'ArrowUp') { moveFocus(0, -1); e.preventDefault(); return; }
      if (k === 'ArrowDown') { moveFocus(0, 1); e.preventDefault(); return; }
    }
    const keys = app.meta.settings.keys;
    for (const [cmd, key] of Object.entries(keys) as [Cmd, string][]) {
      if (key === k) {
        if (typing && cmd !== 'back' && cmd !== 'ok') return;
        if (typing && cmd === 'ok') return;
        e.preventDefault();
        fire(cmd);
        return;
      }
    }
  });
}

// ------------------------------------------------------------------ on-screen joystick

let pad: HTMLElement | null = null;
export function setJoystick(on: boolean) {
  if (!on) {
    pad?.remove();
    pad = null;
    return;
  }
  if (pad) return;
  pad = document.createElement('div');
  pad.className = 'joystick';
  pad.setAttribute('data-owner', 'AEML, NTUST');
  const mk = (cls: string, label: string, fn: () => void) => {
    const b = document.createElement('div');
    b.className = `jb ${cls}`;
    b.textContent = label;
    b.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      fn();
    });
    return b;
  };
  const dpad = document.createElement('div');
  dpad.className = 'dpad';
  dpad.append(
    mk('up', '▲', () => moveFocus(0, -1)),
    mk('left', '◀', () => moveFocus(-1, 0)),
    mk('right', '▶', () => moveFocus(1, 0)),
    mk('down', '▼', () => moveFocus(0, 1)),
  );
  const btns = document.createElement('div');
  btns.className = 'abtns';
  btns.append(mk('a', 'A', () => fire('ok')), mk('b', 'B', () => fire('back')), mk('m', '☰', () => fire('options')));
  pad.append(dpad, btns);
  document.body.append(pad);
}
