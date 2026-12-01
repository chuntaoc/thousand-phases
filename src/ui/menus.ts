// Options, save / load, album, ending gallery, microscope, manual, pause, fullscreen.  AEML, NTUST
import { h, btn, modal, customModal, toast } from './dom';
import { app, persistMeta } from './ctx';
import { setVolumes, setAudioEnabled, pauseAudio, sfx } from '../audio/audio';
import { t, tl, setLang } from '../i18n/i18n';
import { captureNextKey, setJoystick } from './input';
import { CMDS, Cmd, DEFAULT_KEYS, SLOTS, loadSlot, saveSlot, deleteSlot, exportCode, importCode } from '../game/save';
import { calendar } from '../game/state';
import { ALBUM } from '../game/album';
import { ENDINGS, endingName, endingCareer, endingHint } from '../game/endings';
import { renderMicrograph, constituentLegend } from '../render/micrograph';
import { Material } from '../engine/micro';
import { newMaterial } from '../engine/process';
import { setTelemetry, telemetryEnabled } from '../game/telemetry';
import { stamp, OWNER_FULL, BUILD_ID } from '../integrity';
import { tampered } from './state-flags';
import { refreshHome, restartGame, startPlay } from './home';
import { dateLabel, monthLabel } from './widgets';

/** apply settings that touch the page: language, audio, joystick, effects */
export function applySettings() {
  const s = app.meta.settings;
  setLang(s.lang);
  setVolumes({ bgm: s.volBgm, sfx: s.volSfx });
  setAudioEnabled({ bgm: s.bgm, sfx: s.sfx });
  setJoystick(s.joystick);
  app.stage.fxEnabled = s.fx;
}

export async function toggleFullscreen(force?: boolean) {
  const want = force ?? !document.fullscreenElement;
  try {
    if (want && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    else if (!want && document.fullscreenElement) await document.exitFullscreen();
    app.meta.settings.fullscreen = want;
    persistMeta();
  } catch {
    toast(t('ui.noFullscreen'));
  }
}

export function togglePause() {
  app.paused = !app.paused;
  app.stage.pause(app.paused);
  pauseAudio(app.paused);
  const host = document.getElementById('vp')!;
  host.querySelector('.pause-banner')?.remove();
  if (app.paused) {
    const b = h('div', { class: 'pause-banner', html: `PAUSE<div class="small" style="font-size:30px;letter-spacing:0">${t('ui.pauseHint')}</div>` });
    b.addEventListener('click', () => togglePause());
    host.append(b);
  }
}

// ------------------------------------------------------------------ options

export function showOptions(inGame: boolean) {
  customModal<void>((done) => {
    const s = app.meta.settings;
    const save = () => { persistMeta(); applySettings(); };
    const seg = <T extends string>(opts: [T, string][], cur: () => T, set: (v: T) => void) => {
      const box = h('div', { class: 'seg' });
      const draw = () => {
        box.innerHTML = '';
        for (const [v, label] of opts) box.append(btn(label, () => { set(v); save(); draw(); }, cur() === v ? 'on' : ''));
      };
      draw();
      return box;
    };
    const onOff = (get: () => boolean, set: (v: boolean) => void) => seg([['1', t('ui.on')], ['0', t('ui.off')]], () => (get() ? '1' : '0'), (v) => set(v === '1'));
    const slider = (get: () => number, set: (v: number) => void) => {
      const r = h('input', { attrs: { type: 'range', min: 0, max: 1, step: 0.05, value: get() } });
      r.addEventListener('input', () => { set(+r.value); save(); });
      return r;
    };
    const keys = h('div', { class: 'keys' });
    const drawKeys = () => {
      keys.innerHTML = '';
      for (const c of CMDS) {
        keys.append(btn(`${t(`cmd.${c}`)}: <b>${s.keys[c]}</b>`, () => {
          toast(t('ui.pressKey'));
          captureNextKey((k) => { s.keys[c as Cmd] = k; save(); drawKeys(); });
        }));
      }
      keys.append(btn(t('ui.resetKeys'), () => { s.keys = { ...DEFAULT_KEYS }; save(); drawKeys(); }));
    };
    drawKeys();
    const grid = h('div', { class: 'opt' },
      h('div', { class: 'k', text: t('opt.lang') }), seg([['zh', '中文'], ['both', '中文 / English'], ['en', 'English']], () => s.lang, (v) => { s.lang = v; }),
      h('div', { class: 'k', text: t('opt.bgm') }), h('div', { class: 'row' }, onOff(() => s.bgm, (v) => (s.bgm = v)), h('span', { class: 'small', text: t('opt.bgmNote') })),
      h('div', { class: 'k', text: t('opt.volBgm') }), slider(() => s.volBgm, (v) => (s.volBgm = v)),
      h('div', { class: 'k', text: t('opt.sfx') }), onOff(() => s.sfx, (v) => (s.sfx = v)),
      h('div', { class: 'k', text: t('opt.volSfx') }), slider(() => s.volSfx, (v) => { s.volSfx = v; sfx('click'); }),
      h('div', { class: 'k', text: t('opt.fullscreen') }), onOff(() => !!document.fullscreenElement, (v) => { toggleFullscreen(v); }),
      h('div', { class: 'k', text: t('opt.renderer') }), h('div', { class: 'row' },
        seg([['webgpu', t('opt.webgpu')], ['webgl', t('opt.webgl')], ['canvas', t('opt.software')]], () => s.renderer, (v) => { s.renderer = v; app.stage.reinit(v); }),
        h('span', { class: 'small', text: t('opt.now', { r: app.stage.renderer }) })),
      h('div', { class: 'k', text: t('opt.quality') }), seg([['s', t('opt.q.s')], ['m', t('opt.q.m')], ['h', t('opt.q.h')]], () => s.quality, (v) => { s.quality = v; app.stage.setQuality(v); }),
      h('div', { class: 'k', text: t('opt.fx') }), onOff(() => s.fx, (v) => (s.fx = v)),
      h('div', { class: 'k', text: t('opt.textSpeed') }), seg([['0', t('opt.instant')], ['1', t('opt.slow')], ['2', t('opt.normal')], ['4', t('opt.fast')]], () => String(s.textSpeed) as '0', (v) => (s.textSpeed = +v)),
      h('div', { class: 'k', text: t('opt.hints') }), onOff(() => s.hints, (v) => (s.hints = v)),
      h('div', { class: 'k', text: t('opt.joystick') }), onOff(() => s.joystick, (v) => (s.joystick = v)),
      h('div', { class: 'k', text: t('opt.telemetry') }), h('div', { class: 'row' }, onOff(() => telemetryEnabled(), (v) => setTelemetry(v)), h('span', { class: 'small', text: t('ui.notice') })),
      h('div', { class: 'k', text: t('opt.keys') }), keys,
    );
    const actions = h('div', { class: 'btns' },
      btn(tl('ui.pause'), () => { done(); togglePause(); }),
      inGame ? btn(tl('ui.save'), () => { done(); showSaveMenu(); }) : null,
      btn(tl('ui.load'), () => { done(); showLoadMenu(); }),
      inGame ? btn(tl('ui.restart'), () => { done(); restartGame(); }) : null,
      inGame ? btn(tl('ui.toTitle'), async () => {
        done();
        const r = await modal({ body: t('ui.toTitleQ'), actions: [{ label: tl('ui.cancel') }, { label: tl('ui.confirm'), primary: true }] });
        if (r === 1) import('./title').then((m) => m.showTitle());
      }) : null,
      btn(tl('ui.close'), () => { done(); refreshHome(); if (!inGame) import('./title').then((m) => m.showTitle()); }, 'primary'),
    );
    return h('div', {}, h('h2', { html: tl('ui.options') }), grid, actions);
  }, true);
}

// ------------------------------------------------------------------ save / load

function slotLabel(i: number) {
  return i === 0 ? t('ui.autoSave') : t('ui.slot', { n: i });
}

function slotRow(i: number, mode: 'save' | 'load', done: () => void, redraw: () => void): HTMLElement {
  const d = loadSlot(i);
  const thumb = d?.thumb ? h('img', { attrs: { src: d.thumb, alt: '' }, style: 'width:150px;height:84px;object-fit:cover;border-radius:6px;border:2px solid var(--gold-dim)' }) : h('div', { style: 'width:150px;height:84px;border-radius:6px;background:rgba(0,0,0,.4);border:2px solid var(--gold-dim)' });
  const info = d
    ? `${d.s.name}・${dateLabel(Math.min(d.s.turn, 137))} ${monthLabel(calendar(Math.min(d.s.turn, 137)).month)}・${new Date(d.at).toLocaleString()}`
    : t('ui.empty');
  const row = h('div', { class: 'row orn', style: 'padding:6px 14px;margin-bottom:8px' }, thumb, h('div', { style: 'flex:1' }, h('b', { text: slotLabel(i) }), h('div', { class: 'small', text: info })));
  if (mode === 'save' && i > 0) {
    row.append(btn(tl('ui.save'), () => {
      saveSlot(i, app.s!, app.stage.snapshot() ?? undefined);
      toast(t('ui.saved', { s: slotLabel(i) }));
      done();
    }, 'primary'));
  }
  if (mode === 'load') {
    row.append(btn(tl('ui.load'), () => {
      if (!d) return;
      app.s = d.s;
      done();
      startPlay(false);
    }, 'primary', !d));
  }
  if (d && i > 0) row.append(btn(t('ui.delete'), async () => {
    const r = await modal({ body: t('ui.deleteQ', { s: slotLabel(i) }), actions: [{ label: tl('ui.cancel') }, { label: tl('ui.confirm'), primary: true }] });
    if (r === 1) { deleteSlot(i); redraw(); }
  }, 'ghost'));
  return row;
}

function slotsModal(mode: 'save' | 'load') {
  customModal<void>((done) => {
    const list = h('div', { class: 'col' });
    const draw = () => {
      list.innerHTML = '';
      for (const i of SLOTS) if (mode === 'load' || i > 0) list.append(slotRow(i, mode, done, draw));
    };
    draw();
    const code = h('input', { attrs: { placeholder: t('ui.codePh') }, style: 'flex:1' });
    const codeRow = mode === 'load'
      ? h('div', { class: 'row' }, code, btn(t('ui.loadCode'), () => {
        const s = importCode(code.value);
        if (!s) return toast(t('ui.badCode'));
        app.s = s;
        done();
        startPlay(false);
      }))
      : h('div', { class: 'row' }, btn(t('ui.copyCode'), () => {
        const c = exportCode(app.s!);
        navigator.clipboard?.writeText(c).then(() => toast(t('ui.copied')), () => { code.value = c; });
        code.value = c;
      }), code);
    return h('div', {}, h('h2', { html: tl(mode === 'save' ? 'ui.save' : 'ui.load') }), list, h('div', { class: 'small', style: 'margin-top:12px', text: t('ui.codeNote') }), codeRow, h('div', { class: 'btns' }, btn(tl('ui.close'), () => done(), 'primary')));
  }, true);
}

export function showSaveMenu() {
  if (!app.s) return;
  slotsModal('save');
}
export function showLoadMenu() {
  slotsModal('load');
}

// ------------------------------------------------------------------ microscope, album, gallery

export function microscopeBody(m: Material, title = ''): HTMLElement {
  let zoom = 1;
  let etched = true;
  let ox = 0, oy = 0;
  const view = h('div', { class: 'micro-view' });
  const bar = h('div', { class: 'scale-bar' });
  const apply = () => {
    const c = view.querySelector('canvas') as HTMLCanvasElement | null;
    if (c) c.style.transform = `translate(${ox}px, ${oy}px) scale(${zoom})`;
    bar.innerHTML = `<i style="width:80px"></i>${Math.round(100 / zoom)} μm (${100 * zoom}×)`;
  };
  const draw = () => {
    view.querySelector('canvas')?.remove();
    const c = renderMicrograph(m, { size: 640, etched });
    stamp(c, tampered());
    view.prepend(c);
    apply();
  };
  view.append(bar);
  let drag: { x: number; y: number } | null = null;
  view.addEventListener('pointerdown', (e) => { drag = { x: e.clientX - ox, y: e.clientY - oy }; view.setPointerCapture(e.pointerId); });
  view.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const w = view.clientWidth;
    ox = Math.min(0, Math.max(w - w * zoom, e.clientX - drag.x));
    oy = Math.min(0, Math.max(w - w * zoom, e.clientY - drag.y));
    apply();
  });
  view.addEventListener('pointerup', () => (drag = null));
  draw();
  const legend = h('div', { class: 'col small' });
  for (const l of constituentLegend(m)) legend.append(h('div', { text: t('ui.legendLine', { n: t(l.name), m: (l.mass * 100).toFixed(0), v: (l.vol * 100).toFixed(0) }) }));
  return h('div', { class: 'row', style: 'align-items:flex-start' },
    view,
    h('div', { class: 'col', style: 'flex:1;min-width:300px' },
      title ? h('h2', { text: title }) : null,
      h('div', { class: 'row' },
        btn('−', () => { zoom = Math.max(1, zoom / 2); ox = oy = 0; apply(); }),
        btn('＋', () => { zoom = Math.min(8, zoom * 2); apply(); }),
        btn(t('ui.etch'), () => { etched = !etched; draw(); }),
      ),
      legend,
      h('div', { class: 'small muted', text: t('ui.microNote') }),
    ),
  );
}

function sampleFor(id: string): Material {
  const m = newMaterial(id.startsWith('fe') ? 'Fe' : id.startsWith('cu') ? 'Cu' : 'Pb');
  const set = (sys: Material['sys'], C: number, extra: Partial<Material> = {}) => { m.sys = sys; m.C = C; Object.assign(m, extra); };
  const table: Record<string, () => void> = {
    'fe-hypo-low': () => set('FeC', 0.15), 'fe-hypo-mid': () => set('FeC', 0.4), 'fe-eutectoid': () => set('FeC', 0.76),
    'fe-eutectoid-fine': () => set('FeC', 0.76, { finePearlite: true }), 'fe-hyper': () => set('FeC', 1.2), 'fe-austenite': () => set('FeC', 0.6, { T: 900 }),
    'fe-white': () => set('FeC', 3.5), 'fe-grey': () => set('FeC', 3.5, { graphite: true }), 'fe-martensite': () => set('FeC', 0.6, { martensite: true }),
    'fe-bainite': () => set('FeC', 0.6, { bainite: true }), 'cuni-homog': () => set('CuNi', 35), 'cuni-cored-light': () => set('CuNi', 35, { H: 0.75 }),
    'cuni-cored': () => set('CuNi', 35, { H: 0.4 }), 'cuni-annealed': () => set('CuNi', 35, { H: 1 }), 'pb-alpha': () => set('PbSn', 1.5),
    'pb-precip': () => set('PbSn', 10), 'pb-hypo': () => set('PbSn', 40), 'pb-eutectic': () => set('PbSn', 61.9), 'pb-hyper': () => set('PbSn', 80),
    'cuzn-alpha': () => set('CuZn', 30), 'cuzn-duplex': () => set('CuZn', 42), 'cuzn-beta': () => set('CuZn', 48), 'cuzn-gamma': () => set('CuZn', 63),
    'cuag-alpha': () => set('CuAg', 4), 'cuag-hypo': () => set('CuAg', 40), 'cuag-eutectic': () => set('CuAg', 71.9), 'cuag-sterling': () => set('CuAg', 95),
    'mgpb-compound': () => set('MgPb', 19), 'mgpb-eutectic': () => set('MgPb', 33), 'mgpb-alpha': () => set('MgPb', 90),
    'liquid-quench': () => set('CuNi', 35, { T: 1400 }),
  };
  table[id]?.();
  return m;
}

export function showAlbum(have: string[]) {
  customModal<void>((done) => {
    const grid = h('div', { class: 'cards' });
    for (const e of ALBUM) {
      const got = have.includes(e.id);
      const card = h('div', { class: `card${got ? '' : ' locked'}` });
      if (got) {
        const c = renderMicrograph(sampleFor(e.id), { size: 220 });
        card.append(c, h('b', { text: t(`album.${e.id}.name`) }), h('span', { class: 'small muted', text: t(`album.${e.id}.note`) }));
        card.style.cursor = 'zoom-in';
        card.addEventListener('click', () => modal({ body: microscopeBody(sampleFor(e.id), t(`album.${e.id}.name`)), actions: [{ label: tl('ui.close'), primary: true }], wide: true }));
      } else card.append(h('div', { class: 'ph' }), h('b', { text: '？？？' }), h('span', { class: 'small muted', text: t('ui.notYet') }));
      grid.append(card);
    }
    return h('div', {}, h('h2', { html: `${tl('ui.album')} ${have.length} / ${ALBUM.length}` }), grid, h('div', { class: 'btns' }, btn(tl('ui.close'), () => done(), 'primary')));
  }, true);
}

export function showGallery() {
  customModal<void>((done) => {
    const grid = h('div', { class: 'cards' });
    for (const e of ENDINGS) {
      const got = app.meta.endings.includes(e.id);
      const thumb = got && e.available ? h('img', { class: 'end-thumb', attrs: { src: app.stage.imgPath('bg', `end_${e.id}`).replace(/\/(m|h)\//, '/s/'), alt: '', loading: 'lazy' } }) : null;
      const card = h('div', { class: `card${got ? '' : ' locked'}` },
        thumb,
        h('span', { class: 'tag', text: e.id }),
        h('b', { text: got || !e.available ? endingName(e.id) : '？？？' }),
        h('span', { class: 'small muted', text: got ? endingCareer(e.id) : `${t('ui.hint')}: ${endingHint(e.id)}` }),
      );
      if (thumb) {
        card.style.cursor = 'pointer';
        card.addEventListener('click', () => customModal<void>((close) => h('div', {},
          h('img', { attrs: { src: app.stage.imgPath('bg', `end_${e.id}`), alt: '' }, style: 'width:100%;border-radius:10px;border:3px solid var(--gold);display:block' }),
          h('div', { class: 'row', style: 'justify-content:space-between;align-items:center;margin-top:12px' },
            h('div', {}, h('b', { text: `${e.id}「${endingName(e.id)}」` }), h('div', { class: 'small', text: endingCareer(e.id) })),
            btn(tl('ui.close'), () => close(), 'primary')),
        ), true));
      }
      grid.append(card);
    }
    return h('div', {}, h('h2', { html: `${tl('ui.gallery')} ${app.meta.endings.length} / 50` }), grid, h('div', { class: 'btns' }, btn(tl('ui.close'), () => done(), 'primary')));
  }, true);
}

// ------------------------------------------------------------------ help and about

export function showHelp() {
  customModal<void>((done) => {
    const sections = ['goal', 'schedule', 'chart', 'rules', 'cooling', 'bond', 'events', 'endings', 'controls'];
    const body = h('div', { class: 'col' });
    for (const k of sections) body.append(h('div', { class: 'orn', style: 'padding:14px 22px' }, h('h3', { class: 'title-h', style: 'margin:0 0 6px;font-size:32px', text: t(`help.${k}.t`) }), h('div', { class: 'small', style: 'white-space:pre-line;line-height:1.6', text: t(`help.${k}.b`) })));
    return h('div', {},
      h('h2', { html: tl('ui.manual') }),
      body,
      h('div', { class: 'btns' },
        h('a', { attrs: { href: 'manual.html', target: '_blank', rel: 'noopener' }, style: 'color:var(--gold-2);font-size:26px;align-self:center', text: t('ui.onlineManual') }),
        btn(tl('ui.close'), () => done(), 'primary')),
    );
  }, true);
}

export function showAbout() {
  modal({ title: t('ui.about'), body: `${t('ui.aboutBody')}\n\n${document.getElementById('tp-credit')?.textContent ?? ''}\n${OWNER_FULL}\n${t('ui.license')}\n\n${t('ui.notice')}\n\nBuild ${BUILD_ID}`, wide: true });
}

