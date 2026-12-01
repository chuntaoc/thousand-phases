import { t } from '../i18n/i18n';
// Tiny DOM helpers, modal dialogs and toasts.
import { sfx } from '../audio/audio';

/** dialogs live inside the scaled 16:9 viewport so they scale with it */
export function layerHost(): HTMLElement {
  return (document.getElementById('vp') as HTMLElement) ?? document.body;
}

type Child = Node | string | null | undefined | false;
interface Props {
  class?: string;
  text?: string;
  html?: string;
  style?: string;
  on?: Partial<Record<keyof HTMLElementEventMap, (e: Event) => void>>;
  attrs?: Record<string, string | number | boolean>;
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.text != null) el.textContent = props.text;
  if (props.html != null) el.innerHTML = props.html;
  if (props.style) el.setAttribute('style', props.style);
  if (props.attrs) for (const [k, v] of Object.entries(props.attrs)) {
    if (v === false) continue;
    el.setAttribute(k, v === true ? '' : String(v));
  }
  if (props.on) for (const [k, fn] of Object.entries(props.on)) el.addEventListener(k, fn as EventListener);
  for (const c of children) if (c) el.append(c);
  return el;
}

export function btn(label: string, onClick: () => void, cls = '', disabled = false, title = ''): HTMLButtonElement {
  const b = h('button', { class: cls, html: label, attrs: { disabled, title } });
  b.addEventListener('click', () => {
    sfx('click');
    onClick();
  });
  return b;
}

export interface ModalAction {
  label: string;
  primary?: boolean;
  /** return false to keep the modal open */
  onClick?: () => boolean | void;
}

export function modal(opts: { title?: string; speaker?: string; body?: Node | string; actions?: ModalAction[]; wide?: boolean; dismissable?: boolean }): Promise<number> {
  return new Promise((resolve) => {
    const overlay = h('div', { class: 'overlay' });
    const box = h('div', { class: `modal${opts.wide ? ' wide' : ''}`, attrs: { role: 'dialog', 'aria-modal': 'true' } });
    if (opts.speaker) box.append(h('div', { class: 'speaker', text: opts.speaker }));
    if (opts.title) box.append(h('h2', { text: opts.title }));
    if (opts.body != null) box.append(typeof opts.body === 'string' ? h('div', { class: 'body', text: opts.body }) : opts.body);
    const acts = opts.actions ?? [{ label: t('ui.confirm'), primary: true }];
    if (acts.length) {
      const row = h('div', { class: 'btns' });
      acts.forEach((a, i) => {
        row.append(btn(a.label, () => {
          if (a.onClick && a.onClick() === false) return;
          close(i);
        }, a.primary ? 'primary' : ''));
      });
      box.append(row);
    }
    const close = (i: number) => {
      overlay.remove();
      resolve(i);
    };
    if (opts.dismissable) overlay.addEventListener('click', (e) => { if (e.target === overlay) close(-1); });
    overlay.append(box);
    layerHost().append(overlay);
    (box.querySelector('button.primary') as HTMLButtonElement | null)?.focus();
  });
}

/** modal whose body manages its own buttons; call done(value) to close */
export function customModal<T>(build: (done: (v: T) => void) => Node, wide = false): Promise<T> {
  return new Promise((resolve) => {
    const overlay = h('div', { class: 'overlay' });
    const box = h('div', { class: `modal${wide ? ' wide' : ''}`, attrs: { role: 'dialog', 'aria-modal': 'true' } });
    const done = (v: T) => {
      overlay.remove();
      resolve(v);
    };
    box.append(build(done));
    overlay.append(box);
    layerHost().append(overlay);
    setTimeout(() => (box.querySelector('button.primary, button') as HTMLButtonElement | null)?.focus(), 30);
  });
}

let toastTimer = 0;
export function toast(msg: string) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', text: msg });
  layerHost().append(t);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), 2600);
}
