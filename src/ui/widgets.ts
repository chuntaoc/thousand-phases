// Frame scaling, the message box, floating numbers and small shared helpers.
import { h, layerHost } from './dom';
import { app } from './ctx';
import { onCmd } from './input';
import { sfx } from '../audio/audio';
import { t, tl, getLang, tz, te } from '../i18n/i18n';
import { calendar } from '../game/state';

/** keep a 16:9 frame centered in the window; the 1920x1080 viewport is scaled into it */
export function fitFrame() {
  const frame = document.getElementById('frame')!;
  const vp = document.getElementById('vp')!;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const w = Math.min(W, (H * 16) / 9);
  const hh = (w * 9) / 16;
  frame.style.width = `${w}px`;
  frame.style.height = `${hh}px`;
  vp.style.transform = `scale(${w / 1920})`;
  const hint = document.getElementById('rotate-hint')!;
  hint.hidden = !(H > W * 1.15 && W < 900);
  app.stage.resize();
}

const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function monthLabel(m: number) {
  return t('month', { m, mn: MONTH_EN[m - 1] });
}

export function dateLabel(turn: number) {
  const c = calendar(turn);
  return `${t(`year.${c.year}`)} ${t(`term.${c.termKey}`)}`;
}

/** text in the current language with name substitution; picks a random variant key */
export function variant(prefix: string, n: number, vars: Record<string, string | number>): string {
  return t(`${prefix}.${Math.floor(Math.random() * n)}`, vars);
}

let msgEl: HTMLElement | null = null;

/** show lines one page at a time in the message box; resolves when the player confirms the last page */
export function say(pages: string[], who?: string, hint?: string): Promise<void> {
  return new Promise((resolve) => {
    msgEl?.remove();
    const box = h('div', { class: 'msg orn', attrs: { role: 'status', 'aria-live': 'polite' } });
    const whoEl = who ? h('div', { class: 'who orn', text: who }) : null;
    const txt = h('div', { class: 'txt' });
    const nxt = h('div', { class: 'next', text: '▼' });
    box.append(...[whoEl, txt, nxt].filter(Boolean) as HTMLElement[]);
    layerHost().append(box);
    msgEl = box;
    let i = 0;
    let typing = 0;
    let full = '';
    const speed = app.meta.settings.textSpeed;
    const show = () => {
      full = pages[i];
      txt.textContent = '';
      if (hint && i === pages.length - 1) {
        // the hint is appended under the last page
      }
      let k = 0;
      window.clearInterval(typing);
      if (!speed || app.paused) {
        txt.textContent = full;
        addHint();
        return;
      }
      typing = window.setInterval(() => {
        if (app.paused) return;
        k += speed;
        txt.textContent = full.slice(0, k);
        if (k >= full.length) {
          window.clearInterval(typing);
          typing = 0;
          addHint();
        }
      }, 16);
    };
    const addHint = () => {
      if (hint && i === pages.length - 1 && !txt.querySelector('.hint')) txt.append(h('span', { class: 'hint', text: hint }));
    };
    const advance = () => {
      if (app.paused) return;
      if (typing) {
        window.clearInterval(typing);
        typing = 0;
        txt.textContent = full;
        addHint();
        return;
      }
      sfx('page');
      i++;
      if (i >= pages.length) {
        off();
        box.remove();
        if (msgEl === box) msgEl = null;
        resolve();
        return;
      }
      show();
    };
    box.addEventListener('click', advance);
    const off = onCmd((cmd) => {
      if (document.querySelector('.overlay')) return false;
      if (cmd === 'ok' || cmd === 'back') {
        advance();
        return true;
      }
      return false;
    });
    show();
  });
}

export function clearMsg() {
  msgEl?.remove();
  msgEl = null;
}

export function floaters(deltas: { label: string; v: number }[]) {
  const host = layerHost();
  let wrap = host.querySelector('.floaters') as HTMLElement | null;
  if (!wrap) {
    wrap = h('div', { class: 'floaters' });
    host.append(wrap);
  }
  deltas.forEach((d, i) => {
    const f = h('div', { class: `floater ${d.v >= 0 ? 'up' : 'down'}`, text: `${d.label} ${d.v >= 0 ? '+' : ''}${d.v}` });
    f.style.animationDelay = `${i * 0.18}s`;
    wrap!.append(f);
    setTimeout(() => f.remove(), 3200 + i * 180);
  });
}

/** bilingual-aware heading HTML */
export function heading(key: string, vars?: Record<string, string | number>) {
  return tl(key, vars);
}

export function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

export function bothOr(key: string) {
  return getLang() === 'both' ? `${tz(key)} ${te(key)}` : t(key);
}
