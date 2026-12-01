// Title screen, opening animation and character registration.
import { h, btn, toast, customModal } from './dom';
import { app, persistMeta, setScreen } from './ctx';
import { playBgm, unlockAudio } from '../audio/audio';
import { t, tl, te, tz, getLang } from '../i18n/i18n';
import { onCmd } from './input';
import { sleep } from './widgets';
import {
  BIRTHSTONE, Base, CHARACTERS, CharId, StatKey, newGame, zodiacOf, zodiacName, statName, stoneName, fateBase, baseName,
} from '../game/state';
import { ALBUM } from '../game/album';
import { context } from '../game/telemetry';
import { showLoadMenu, showOptions, showGallery, showAlbum, toggleFullscreen, showHelp, showAbout } from './menus';
import { startPlay } from './home';

/** logo lines show one language; the English title line is always under it */
const one = (k: string) => (getLang() === 'en' ? te(k) : tz(k));

export function showTitle() {
  playBgm('title');
  app.stage.setScene('title', 'fade', 'petals');
  app.stage.setCharacter(null);
  app.stage.setPartner(null);
  const scr = h('div', { class: 'title-screen' },
    h('div', {},
      h('h1', { class: 'logo', text: one('ui.logo') }),
      h('div', { class: 'sub', text: one('ui.subtitle') }),
      getLang() === 'en' ? null : h('div', { class: 'sub-en', text: 'THOUSAND PHASES : SPIRIT FORGE ACADEMY' }),
    ),
    h('div', { class: 'orn menu' },
      btn(tl('ui.newGame'), () => { unlockAudio(); startNew(); }, 'primary'),
      btn(tl('ui.load'), () => { unlockAudio(); showLoadMenu(); }),
      btn(`${tl('ui.gallery')} ${app.meta.endings.length}/50`, () => showGallery()),
      btn(`${tl('ui.album')} ${app.meta.album.length}/${ALBUM.length}`, () => showAlbum(app.meta.album)),
      btn(tl('ui.options'), () => showOptions(false)),
      btn(tl('ui.manual'), () => showHelp()),
      btn(tl('ui.about'), () => showAbout()),
    ),
  );
  const tools = h('div', { class: 'corner-tools' },
    btn(`⛶ ${tl('ui.fullscreen')}`, () => toggleFullscreen(), 'blue'),
    btn(t('ui.langShort'), () => cycleLang(), 'blue'),
  );
  const credit = h('div', { class: 'credit-line', html: `${t('ui.courseLine')}<br>${document.getElementById('tp-credit')?.textContent ?? ''}<br><span class="small">${t('ui.notice')}</span>` });
  scr.append(tools, credit);
  setScreen(scr);
}

function cycleLang() {
  const order = ['zh', 'both', 'en'] as const;
  const s = app.meta.settings;
  s.lang = order[(order.indexOf(s.lang) + 1) % 3];
  persistMeta();
  import('./menus').then((m) => m.applySettings());
  showTitle();
}

async function startNew() {
  await playIntro();
  showCreate(false);
}

// ------------------------------------------------------------------ opening animation (about 45 s)

const INTRO: { bg: string; fx: 'petals' | 'embers' | 'steam' | 'sparkle' | 'snow' | 'none' }[] = [
  { bg: 'title', fx: 'petals' },
  { bg: 'classroom', fx: 'sparkle' },
  { bg: 'forge', fx: 'embers' },
  { bg: 'coldspring', fx: 'steam' },
  { bg: 'alchemy', fx: 'sparkle' },
  { bg: 'metallab', fx: 'none' },
  { bg: 'spring', fx: 'sparkle' },
  { bg: 'graduation', fx: 'petals' },
];

export function playIntro(): Promise<void> {
  return new Promise(async (resolve) => {
    playBgm('intro');
    let skipped = false;
    const scr = h('div', {});
    const skip = btn(tl('ui.skip'), () => (skipped = true), 'ghost intro-skip');
    scr.append(skip);
    setScreen(scr);
    const off = onCmd((c) => {
      if (c === 'ok' || c === 'back') {
        skipped = true;
        return true;
      }
      return false;
    });
    for (let i = 0; i < INTRO.length && !skipped; i++) {
      await app.stage.setScene(INTRO[i].bg, i === 0 ? 'fade' : 'fade', INTRO[i].fx);
      scr.querySelector('.intro-cap')?.remove();
      scr.append(h('div', { class: 'intro-cap', text: t(`intro.${i}`) }));
      for (let k = 0; k < 50 && !skipped; k++) await waitTick(110);
    }
    if (!skipped) {
      scr.querySelector('.intro-cap')?.remove();
      scr.append(h('div', { class: 'intro-logo' }, h('div', { style: 'text-align:center' }, h('h1', { class: 'logo', text: one('ui.logo') }), h('div', { class: 'sub', text: one('ui.subtitle') }))));
      for (let k = 0; k < 40 && !skipped; k++) await waitTick(110);
    }
    off();
    app.meta.introSeen = true;
    persistMeta();
    resolve();
  });
}

async function waitTick(ms: number) {
  await sleep(ms);
  while (app.paused) await sleep(100);
}

// ------------------------------------------------------------------ registration with character select

export function showCreate(ngp = false) {
  let charId: CharId = 'f1';
  let base: Base | 'fate' = 'Cu';
  playBgm('home_spring');
  app.stage.setScene('room', 'fade', 'none');
  app.stage.setCharacter(null);
  const name = h('input', { attrs: { maxlength: 8, placeholder: t('ui.namePh') } });
  const nick = h('input', { attrs: { maxlength: 8, placeholder: t('ui.nickPh') } });
  const month = h('select');
  const day = h('select');
  for (let m = 1; m <= 12; m++) month.append(h('option', { text: String(m), attrs: { value: m } }));
  const fillDays = () => {
    const keep = day.value || '1';
    day.innerHTML = '';
    const n = new Date(2025, +month.value, 0).getDate();
    for (let d = 1; d <= n; d++) day.append(h('option', { text: String(d), attrs: { value: d } }));
    day.value = String(Math.min(+keep, n));
  };
  month.value = '9';
  fillDays();
  const info = h('div', { class: 'small' });
  const updateInfo = () => {
    const z = zodiacOf(+month.value, +day.value);
    const b = BIRTHSTONE[+month.value - 1];
    info.textContent = t('ui.birthInfo', { z: zodiacName(z), a: statName(z.plus15), b: statName(z.plus8), s: stoneName(+month.value), e: b.elem, r: t(b.real ? 'ui.real' : 'ui.gameSetting') });
  };
  month.addEventListener('change', () => { fillDays(); updateInfo(); });
  day.addEventListener('change', updateInfo);
  updateInfo();

  const chars = h('div', { class: 'charsel' });
  const drawChars = () => {
    chars.innerHTML = '';
    for (const c of CHARACTERS) {
      const card = h('div', { class: `ch orn${c.id === charId ? ' on' : ''}`, attrs: { tabindex: 0, role: 'button' } },
        h('img', { attrs: { src: app.stage.imgPath('char', `${c.id}_y1`), alt: t(`char.${c.id}.name`) } }),
        h('b', { html: tl(`char.${c.id}.name`) }),
        h('div', { class: 'small muted', text: t(`char.${c.id}.desc`) }),
      );
      card.addEventListener('click', () => { charId = c.id; drawChars(); });
      chars.append(card);
    }
  };
  drawChars();

  const baseSeg = h('div', { class: 'seg' });
  const drawBase = () => {
    baseSeg.innerHTML = '';
    for (const b of ['Fe', 'Cu', 'Pb'] as Base[]) {
      baseSeg.append(btn(`${baseName(b)}`, () => { base = b; drawBase(); }, base === b ? 'on' : '', false, t(`base.${b}.note`)));
    }
    baseSeg.append(btn(t('ui.fate'), () => { base = 'fate'; drawBase(); }, base === 'fate' ? 'on' : ''));
    baseSeg.append(h('div', { class: 'small muted', style: 'width:100%', text: base === 'fate' ? t('ui.fateNote') : t(`base.${base}.note`) }));
  };
  drawBase();

  const go = () => {
    const nm = name.value.trim() || t(`char.${charId}.name`);
    const ch = CHARACTERS.find((c) => c.id === charId)!;
    const b = base === 'fate' ? fateBase(BIRTHSTONE[+month.value - 1].elem, Math.random()) : base;
    const inh: Partial<Record<StatKey, number>> = {};
    if (ngp && app.meta.inherit) inh[app.meta.inherit.stat as StatKey] = app.meta.inherit.value;
    app.s = newGame({ name: nm, nick: nick.value.trim(), gender: ch.gender, charId, birthM: +month.value, birthD: +day.value, base: b, inherit: inh, ngp: ngp || app.meta.runs > 0 });
    context({ zodiac: zodiacOf(+month.value, +day.value).from.join('-'), birthM: +month.value, gender: ch.gender, base: b });
    startPlay(true);
  };

  const page = h('div', { style: 'position:absolute;inset:40px 60px;display:grid;grid-template-rows:auto 1fr auto;gap:18px' },
    h('div', { class: 'orn', style: 'padding:14px 26px' },
      h('div', { class: 'speaker', text: t('npc.prof') }),
      h('div', { class: 'title-h', style: 'font-size:46px', html: tl('ui.regTitle') }),
      h('div', { class: 'small', text: t('ui.regText') }),
    ),
    chars,
    h('div', { class: 'orn' },
      h('div', { class: 'form' },
        h('label', { text: t('ui.name') }), h('div', { class: 'row' }, name, h('label', { text: t('ui.nick') }), nick),
        h('label', { text: t('ui.birthday') }), h('div', { class: 'row' }, month, h('span', { text: t('ui.monthUnit') }), day, h('span', { text: t('ui.dayUnit') }), info),
        h('label', { text: t('ui.origin') }), baseSeg,
      ),
      ngp && app.meta.inherit ? h('div', { class: 'small', text: t('ui.inherit', { s: statName(app.meta.inherit.stat as StatKey), v: app.meta.inherit.value }) }) : null,
      h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:12px' },
        btn(tl('ui.back'), () => showTitle(), 'ghost'),
        btn(tl('ui.register'), go, 'primary'),
      ),
    ),
  );
  setScreen(page);
}

export { customModal, toast };
