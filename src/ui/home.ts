// Main game screen in the style of a classic raising sim: the dorm room with the character,
// the date plaque, the status panel and the SCHEDULE command; every action plays as a scene.
import { h, btn, modal, customModal, toast } from './dom';
import { app, persistMeta, setScreen } from './ctx';
import { onCmd } from './input';
import { playCooling } from './coolanim';
import { say, floaters, clearMsg, dateLabel, monthLabel, variant, sleep } from './widgets';
import { PhaseChart, renderTrail } from '../render/chart';
import { renderMicrograph } from '../render/micrograph';
import { playBgm, sfx, Sfx } from '../audio/audio';
import { SYSTEMS, sysTitle } from '../engine/systems';
import { eqOf, constituents, properties, Material } from '../engine/micro';
import { CoolMode, coolName, cool } from '../engine/process';
import {
  GameState, calendar, season, STAT_KEYS, statName, PARTNERS, partnerFor, partnerName, partnerPersona, BASE_INFO, baseName,
  furnaceName, FURNACE_COST, TOTAL_TURNS, CREDITS_TO_GRADUATE, ElemId, topStat, clubName,
} from '../game/state';
import {
  ActionId, ACTIONS, actionDesc, actionInfo, blocked, doAction, advance, resolveProphecy, finishExam, GameEvent,
  abilities, maxTemp, upgradeFurnace, fmtC, ADD_STEP, graduationProject, ActionResult, SceneId,
} from '../game/game';
import { Question, checkAnswer, checkLever, recordAnswer } from '../game/quiz';
import { decideEnding, materialCode, graduationSummary, Ending, endingName, endingCareer } from '../game/endings';
import { saveSlot } from '../game/save';
import { flush, track } from '../game/telemetry';
import { albumKey } from '../game/album';
import { t, tl } from '../i18n/i18n';
import { showSaveMenu, showLoadMenu, showOptions, showAlbum, showGallery, showHelp, microscopeBody, togglePause } from './menus';
import { showTitle, showCreate } from './title';
import { stamp } from '../integrity';
import { tampered } from './state-flags';
import type { Fx } from '../render/stage';

const S = () => app.s as GameState;
let busy = false;
let offCmd: (() => void) | null = null;

const SCENE_FX: Partial<Record<SceneId, Fx>> = {
  forge: 'embers', coldspring: 'steam', garden: 'petals', alchemy: 'sparkle', carburize: 'embers', foundry: 'embers',
  spring: 'sparkle', festival: 'sparkle', icefest: 'snow', terrace: 'petals', graduation: 'petals', title: 'petals',
  ev_tournament: 'embers', ev_icenight: 'snow', ev_intern: 'embers', ev_eve: 'sparkle',
};

function charSprite(s: GameState, expr: '' | 'happy' | 'surprised' = '') {
  const { year } = calendar(Math.min(s.turn, TOTAL_TURNS - 1));
  return `${s.charId}_y${year}${expr ? `_${expr}` : ''}`;
}
/** change the spirit's expression on stage (happy / surprised / neutral) */
export function express(expr: '' | 'happy' | 'surprised') {
  if (app.s) app.stage.setExpression(charSprite(app.s, expr));
}

/** black-body colour tint for the character at high temperature */
function heatTint(T: number): number | null {
  if (T < 500) return null;
  if (T < 700) return 0xffd6cc;
  if (T < 900) return 0xffc4a0;
  if (T < 1100) return 0xffd090;
  if (T < 1300) return 0xffe6a8;
  return 0xfff3d8;
}

function homeBgm(s: GameState) {
  const { month } = calendar(s.turn);
  return `home_${season(month)}`;
}

function homeFx(s: GameState): Fx {
  const se = season(calendar(s.turn).month);
  return se === 'winter' ? 'snow' : se === 'spring' ? 'petals' : se === 'autumn' ? 'leaves' : 'none';
}

export async function startPlay(fresh: boolean) {
  const s = S();
  if (s.turn >= TOTAL_TURNS) return graduate();
  await goHome(true);
  if (fresh) {
    await say([t('ui.welcome1', { n: s.name, b: baseName(s.base) }), t('ui.welcome2'), t('ui.welcome3')], t('npc.prof'));
  }
}

async function goHome(first = false) {
  const s = S();
  playBgm(homeBgm(s));
  await app.stage.setScene('room', first ? 'fade' : 'fade', homeFx(s));
  await app.stage.setCharacter(charSprite(s), 0.42);
  app.stage.setPartner(null);
  app.stage.glow(heatTint(s.mat.T));
  renderHud();
}

function bar(v: number, max: number, cls = '') {
  return h('div', { class: `bar ${cls}` }, h('i', { style: `width:${Math.min(100, (v / max) * 100)}%` }));
}

function renderHud() {
  const s = S();
  const cal = calendar(s.turn);
  const datePlaque = h('div', { class: 'hud-date orn' },
    h('div', { class: 'y', text: dateLabel(s.turn) }),
    h('div', { class: 'm', html: `${monthLabel(cal.month)}<br><span class="small">${t(`slot.${cal.slot}`)}</span>` }),
    h('div', { class: 'big', text: String(s.turn + 1) }),
  );
  const mini = h('div', { class: 'hud-bars orn' },
    h('div', { class: 'stat' }, h('span', { text: t('ui.fatigue') }), bar(s.fatigue, 100), h('span', { text: String(s.fatigue) })),
    h('div', { class: 'stat' }, h('span', { text: t('ui.stress') }), bar(s.stress, 100), h('span', { text: String(s.stress) })),
    h('div', { class: 'stat' }, h('span', { text: t('ui.credits') }), bar(s.credits, CREDITS_TO_GRADUATE, 'good'), h('span', { text: String(s.credits) })),
    h('div', { class: 'stat' }, h('span', { text: 'T' }), bar(s.mat.T, 1700, 'blue'), h('span', { text: `${Math.round(s.mat.T)}°` })),
  );
  const info = h('div', { class: 'hud-info orn' },
    h('div', { class: 'nm', text: s.nick ? `${s.name}（${s.nick}）` : s.name }),
    h('div', { class: 'grid2' },
      h('div', { class: 'cell', html: `${t('ui.base')} <b>${baseName(s.base)}</b>` }),
      h('div', { class: 'cell', html: `<b>${s.gold}</b> G` }),
      h('div', { class: 'cell', html: `C₀ <b>${s.mat.sys ? fmtC(s.mat) : t('ui.pureCode', { b: s.base })}</b>` }),
      h('div', { class: 'cell', html: `${t('ui.crystals')} <b>${s.crystals}</b>` }),
      h('div', { class: 'cell', html: `${t('ui.field')} <b>${eqOf(s.mat).field}</b>` }),
      h('div', { class: 'cell', html: `${furnaceName(s.furnace)}` }),
    ),
    h('div', { class: 'hud-btns' },
      btn(tl('ui.status'), () => showStatus()),
      btn(tl('ui.chart'), () => showChart()),
      btn(tl('ui.album'), () => showAlbum(s.album)),
      btn(tl('ui.gallery'), () => showGallery()),
      btn(tl('ui.save'), () => showSaveMenu()),
      btn(tl('ui.load'), () => showLoadMenu()),
      btn(tl('ui.options'), () => showOptions(true)),
      btn(tl('ui.manualShort'), () => showHelp()),
    ),
    btn('SCHEDULE', () => openSchedule(), 'hud-sched'),
    h('div', { class: 'small muted', style: 'text-align:center;margin-top:6px', text: t('ui.scheduleHint') }),
  );
  setScreen(h('div', {}, datePlaque, mini, info));
  offCmd?.();
  offCmd = onCmd((c) => {
    if (document.querySelector('.overlay') || busy) return false;
    if (c === 'schedule') { openSchedule(); return true; }
    if (c === 'status') { showStatus(); return true; }
    if (c === 'chart') { showChart(); return true; }
    if (c === 'save') { showSaveMenu(); return true; }
    if (c === 'load') { showLoadMenu(); return true; }
    if (c === 'options' || c === 'back') { showOptions(true); return true; }
    if (c === 'help') { showHelp(); return true; }
    if (c === 'pause') { togglePause(); return true; }
    return false;
  });
}

// ------------------------------------------------------------------ status and chart panels

function showStatus() {
  const s = S();
  customModal<void>((done) => {
    const stats = h('div', { class: 'orn', style: 'flex:1' }, h('h2', { html: tl('ui.personality') }));
    for (const k of STAT_KEYS) stats.append(h('div', { class: 'stat' }, h('span', { text: statName(k) }), bar(s.stats[k], 200), h('span', { text: String(s.stats[k]) })));
    const props = properties(s.mat);
    const matp = h('div', { class: 'orn blue', style: 'flex:1' }, h('h2', { html: tl('ui.material') }),
      ...([['ui.strength', props.strength], ['ui.hardness', props.hardness], ['ui.ductility', props.ductility], ['ui.toughness', props.toughness], ['ui.homog', Math.round(s.mat.H * 100)]] as [string, number][])
        .map(([k, v]) => h('div', { class: 'stat' }, h('span', { text: t(k) }), bar(v, 100, 'blue'), h('span', { text: String(v) }))),
      h('div', { class: 'small', text: t('ui.meltStart', { T: props.meltStart }) }),
    );
    const bonds = h('div', { class: 'orn', style: 'flex:1' }, h('h2', { html: tl('ui.bonds') }));
    for (const p of PARTNERS.filter((x) => x.available)) {
      const v = s.bonds[p.id] ?? 0;
      bonds.append(h('div', { class: 'stat' }, h('span', { text: partnerName(p.id) }), bar(v, 100, 'good'), h('span', { text: String(v) })));
    }
    bonds.append(h('div', { class: 'small', text: [s.destined ? t('ui.destinedWith', { p: partnerName(s.destined) }) : t('ui.noDestined'), s.club ? clubName(s.club) : ''].filter(Boolean).join('・') }));
    const res = h('div', { class: 'orn', style: 'flex:1' }, h('h2', { html: tl('ui.resources') }),
      h('div', { class: 'stat' }, h('span', { text: t('ui.fatigue') }), bar(s.fatigue, 100), h('span', { text: String(s.fatigue) })),
      h('div', { class: 'stat' }, h('span', { text: t('ui.stress') }), bar(s.stress, 100), h('span', { text: String(s.stress) })),
      h('div', { class: 'stat' }, h('span', { text: t('ui.credits') }), bar(s.credits, CREDITS_TO_GRADUATE, 'good'), h('span', { text: `${s.credits}` })),
      h('div', { class: 'small', text: t('ui.prophecyRecord', { r: s.prophecy.right, n: s.prophecy.total }) }),
      h('div', { class: 'small', text: t('ui.albumCount', { n: s.album.length }) }),
    );
    return h('div', {},
      h('div', { class: 'row', style: 'align-items:stretch' }, stats, matp),
      h('div', { class: 'row', style: 'align-items:stretch;margin-top:14px' }, res, bonds),
      h('div', { class: 'btns' }, btn(tl('ui.close'), () => done(), 'primary')),
    );
  }, true);
}

function readout(s: GameState): HTMLElement {
  const m = s.mat;
  const ab = abilities(s);
  const eq = eqOf(m);
  const box = h('div', { class: 'col small' }, h('div', { html: `${t('ui.rule1')}: <b>${eq.field}</b>` }));
  if (ab.tie || ab.lever) {
    for (const p of eq.phases) {
      const parts = [p.name];
      if (ab.tie) parts.push(`${t('ui.comp')} ${m.sys === 'FeC' ? p.C.toFixed(2) : p.C.toFixed(1)}`);
      if (ab.lever) parts.push(`W = ${p.W.toFixed(2)}`);
      box.append(h('div', { text: parts.join(' ・ ') }));
    }
  } else box.append(h('div', { class: 'muted', text: t('ui.learnMore') }));
  if (ab.micro) for (const c of constituents(m)) box.append(h('div', { text: `${t(c.name)} ${(c.f * 100).toFixed(0)}%` }));
  return box;
}

function showChart() {
  const s = S();
  const sysId = s.mat.sys ?? partnerFor(s.base).sys;
  customModal<void>((done) => {
    const cv = h('canvas');
    const pc = new PhaseChart(cv);
    const ab = abilities(s);
    pc.set({ sys: sysId, C: s.mat.C, T: s.mat.T, path: s.mat.sys ? s.path : undefined, tie: ab.tie, lever: ab.lever, dim: !s.mat.sys });
    return h('div', {},
      h('h2', { html: `${tl('ui.chart')}・${sysTitle(sysId)}` }),
      !s.mat.sys ? h('div', { class: 'tag', text: t('ui.pureEnd') }) : null,
      h('div', { class: 'chart-box', style: 'height:680px;margin-top:10px' }, cv),
      h('div', { class: 'row', style: 'justify-content:space-between;margin-top:12px;align-items:flex-start' }, readout(s), h('div', { class: 'small', html: t('ui.legend') })),
      h('div', { class: 'btns' }, btn(tl('ui.close'), () => { pc.destroy(); done(); }, 'primary')),
    );
  }, true);
}

// ------------------------------------------------------------------ schedule

function openSchedule() {
  if (busy) return;
  const s = S();
  customModal<ActionId | null>((done) => {
    const col = (group: 'thermal' | 'life', key: string) => {
      const grid = h('div', { class: 'acts' });
      for (const a of ACTIONS.filter((x) => x.group === group)) {
        const why = blocked(s, a.id);
        grid.append(btn(`${tl(`act.${a.id}.name`)}<small>${why || actionDesc(a.id)}</small>`, () => done(a.id), '', !!why));
      }
      return h('div', { class: 'orn' + (group === 'thermal' ? '' : ' blue') }, h('h3', { html: tl(key) }), grid);
    };
    const up = s.furnace < 3 ? btn(`${t('ui.upgrade')} → ${furnaceName((s.furnace + 1) as 2 | 3)}（${FURNACE_COST[(s.furnace + 1) as 2 | 3]} G）`, () => {
      toast(upgradeFurnace(s));
      done(null);
      renderHud();
    }) : null;
    return h('div', {},
      h('h2', { html: `SCHEDULE ・ ${tl('ui.schedule')}` }),
      h('div', { class: 'small muted', text: t('ui.scheduleSub', { d: dateLabel(s.turn), m: monthLabel(calendar(s.turn).month), s: t(`slot.${calendar(s.turn).slot}`) }) }),
      h('div', { class: 'sched', style: 'margin-top:14px' }, col('thermal', 'ui.groupThermal'), col('life', 'ui.groupLife')),
      h('div', { class: 'btns' }, up, btn(tl('ui.cancel'), () => done(null))),
    );
  }, true).then((a) => { if (a) onAction(a); });
}

async function onAction(id: ActionId) {
  if (busy) return;
  const s = S();
  if (s.turn >= TOTAL_TURNS) return;
  let params: Parameters<typeof doAction>[2] = {};
  if (id === 'heat') {
    const v = await tempPicker(t('ui.heatQ'), Math.round(s.mat.T), maxTemp(s), Math.min(maxTemp(s), Math.round(s.mat.T + 200)), true);
    if (v == null) return;
    params = { T: v.T };
  } else if (id === 'cool') {
    const v = await tempPicker(t('ui.coolQ'), 25, Math.round(s.mat.T), 25, false);
    if (v == null) return;
    params = { T: v.T, mode: v.mode };
  } else if (id === 'add') {
    const v = await addPicker();
    if (v == null) return;
    params = { portions: v };
  } else if (id === 'bond') {
    const v = await bondPicker();
    if (v == null) return;
    params = { elem: v };
  }
  busy = true;
  const before = { ...s.mat };
  const res = doAction(s, id, params);
  await playActionScene(id, res, params.elem ?? null, id === 'cool' ? { before, mode: (params.mode ?? 'furnace') as CoolMode } : undefined);
  await nextTurn();
  busy = false;
}

/** the story scene for an action: transition, narration, effects, results */
async function playActionScene(id: ActionId, res: ActionResult, elem: ElemId | null, cooling?: { before: Material; mode: CoolMode }) {
  const s = S();
  const info = actionInfo(id);
  playBgm(info.bgm);
  const thermal = info.group === 'thermal';
  await app.stage.setScene(info.scene, thermal ? 'iris' : 'fade', SCENE_FX[info.scene] ?? 'none');
  await app.stage.setCharacter(charSprite(s), 0.3);
  const partnerId = id === 'bond' ? (elem ?? partnerFor(s.base).id) : id === 'carburize' ? 'C' : null;
  await app.stage.setPartner(partnerId ? `p_${partnerId}` : null, 0.7);
  app.stage.glow(heatTint(s.mat.T));
  setScreen(h('div', {}, h('div', { class: 'scene-title orn', html: tl(`act.${id}.name`) })));
  if (res.sfx) sfx(res.sfx as Sfx);
  if (res.sfx === 'quench') app.stage.burst('steam', 60);
  if (res.sfx === 'heat') app.stage.burst('sparks', 50);
  if (res.mood === 'great') { app.stage.burst('sparkle', 30); express('happy'); }
  if (res.mood === 'fail') express('surprised');
  const pages = [variant(`st.${id}`, 3, { n: s.name })];
  const moodLine = res.mood !== 'ok' ? t(`st.${id}.${res.mood}`, { n: s.name }) : '';
  if (moodLine) pages.push(moodLine);
  const results = res.lines.filter(Boolean);
  if (results.length) pages.push(results.join('\n'));
  const hint = app.meta.settings.hints ? t(`hint.${id}`) : undefined;
  if (cooling) {
    await say(pages.slice(0, 1), s.name);
    await playCooling(cooling.before, { ...s.mat }, cooling.mode);
    pages.shift();
  }
  setTimeout(() => floaters(res.deltas), 400);
  if (pages.length) await say(pages, id === 'bond' && partnerId ? partnerName(partnerId) : s.name, hint);
  if (res.quiz) {
    const ok = await runQuiz(res.quiz, tl('act.prophecy.name'), t('npc.oracle'));
    const lines = resolveProphecy(s, res.quiz, ok);
    await say(lines, t('npc.oracle'));
  }
  if (res.album) {
    await modal({ body: microscopeBody({ ...s.mat }, t(`album.${res.album}.name`)), actions: [{ label: tl('ui.close'), primary: true }], wide: false });
  }
  s.log.push(...results);
  if (s.log.length > 80) s.log = s.log.slice(-80);
}

async function nextTurn() {
  const s = S();
  const evs = advance(s);
  if (s.turn >= TOTAL_TURNS) return graduate();
  await goHome();
  for (const ev of evs) await runEvent(ev);
  if (evs.length) await goHome();
  const cal = calendar(s.turn);
  if (cal.slot === 0) flush();
  saveSlot(0, s, app.stage.snapshot() ?? undefined);
}

async function runEvent(ev: GameEvent) {
  const s = S();
  playBgm(ev.bgm ?? homeBgm(s));
  await app.stage.setScene(ev.scene, 'fade', SCENE_FX[ev.scene] ?? 'none');
  await app.stage.setCharacter(charSprite(s), ev.partner ? 0.3 : 0.36);
  await app.stage.setPartner(ev.partner ? `p_${ev.partner}` : null, 0.7);
  if (ev.choices) express('surprised');
  setScreen(h('div', {}, h('div', { class: 'scene-title orn', text: ev.title })));
  if (ev.sfx) sfx(ev.sfx as Sfx);
  if (ev.exam) {
    await say([ev.text], ev.speaker ?? t('npc.oracle'));
    let right = 0;
    for (let i = 0; i < ev.exam.length; i++) if (await runQuiz(ev.exam[i], `${ev.title}（${i + 1}/${ev.exam.length}）`)) right++;
    await say(finishExam(s, right, ev.exam.length).filter(Boolean));
    return;
  }
  if (!ev.choices) {
    await say(ev.text.split('\n'), ev.speaker);
    return;
  }
  await say([ev.text], ev.speaker);
  const result = await customModal<string[]>((done) => {
    const box = h('div', {}, ev.speaker ? h('div', { class: 'speaker', text: ev.speaker }) : null, h('h2', { text: ev.title }), h('div', { class: 'body', text: ev.text }));
    const ch = h('div', { class: 'choices' });
    for (const c of ev.choices!) {
      if (c.input) {
        const inp = h('input', { attrs: { placeholder: c.input, inputmode: 'decimal' } });
        ch.append(h('div', { class: 'row' }, inp, btn(c.label, () => done(c.run(s, inp.value)), 'primary')));
      } else ch.append(btn(c.label, () => done(c.run(s))));
    }
    box.append(ch);
    return box;
  });
  await say(result.filter(Boolean), ev.speaker);
}

/** a question with the chart; resolves to correctness after feedback */
function runQuiz(q: Question, title: string, speaker?: string): Promise<boolean> {
  return customModal<boolean>((done0) => {
    const done = (ok: boolean) => { recordAnswer(S(), q, ok); express(ok ? 'happy' : 'surprised'); done0(ok); };
    const box = h('div', {});
    if (speaker) box.append(h('div', { class: 'speaker', text: speaker }));
    box.append(h('h2', { html: title }), h('div', { class: 'body', text: q.prompt }));
    let qc: PhaseChart | null = null;
    if (q.at) {
      const cv = h('canvas');
      box.append(h('div', { class: 'chart-box', style: 'height:430px;margin-top:10px' }, cv));
      qc = new PhaseChart(cv);
      qc.set({ sys: q.at.sys, C: q.at.C, T: q.at.T, quiz: true });
    }
    const fb = h('div');
    const controls = h('div', { class: 'choices' });
    const answer = (given: string) => {
      const ok = checkAnswer(q, given);
      sfx(ok ? 'correct' : 'wrong');
      fb.className = `feedback ${ok ? 'ok' : 'no'}`;
      const ans = q.kind === 'num' ? `${t('ui.answer')}: ${q.answer}${q.unit ? ` ${q.unit}` : ''} (±${q.tol})` : `${t('ui.answer')}: ${q.answer}`;
      fb.textContent = `${ok ? t('ui.correct') : t('ui.wrong')} ${ans}\n${q.explain}${q.ref ? `\n📖 ${q.ref}` : ''}`;
      if (q.at && qc) qc.set({ sys: q.at.sys, C: q.at.C, T: q.at.T, tie: true, lever: true });
      controls.innerHTML = '';
      const next = btn(tl('ui.continue'), () => { qc?.destroy(); done(ok); }, 'primary');
      controls.append(next);
      setTimeout(() => next.focus(), 30);
    };
    if (q.kind === 'lever' && q.lever && qc) {
      // interactive tie line: click both ends on the chart, then set the fraction on the lever
      const L = q.lever;
      const u: { c1?: number; c2?: number; W?: number } = {};
      // zoom onto the tie line so both ends can be placed precisely
      const d = SYSTEMS[q.at!.sys];
      const width = Math.max((L.c2 - L.c1) * 2.4, d.cMax * 0.18);
      const wc0 = Math.max(0, Math.min(d.cMax - width, (L.c1 + L.c2) / 2 - width / 2));
      const tspan = (d.tMax - d.tMin) * 0.45;
      const wt0 = Math.max(d.tMin, Math.min(d.tMax - tspan, q.at!.T - tspan / 2));
      const win = { c0: wc0, c1: Math.min(d.cMax, wc0 + width), t0: wt0, t1: wt0 + tspan };
      const tp = L.target === 0 ? L.p1 : L.p2;
      const step = h('div', { class: 'small lever-step', text: t('ui.leverStep1') });
      const wOut = h('b', { text: '—' });
      const slider = h('input', { attrs: { type: 'range', min: 0, max: 1, step: 0.01, value: 0.5, disabled: '' } }) as HTMLInputElement;
      const submit = btn(tl('ui.submit'), () => {
        const g = checkLever(q, u.c1!, u.c2!, u.W!);
        const ok = g.ends && g.frac;
        sfx(ok ? 'correct' : 'wrong');
        fb.className = `feedback ${ok ? 'ok' : 'no'}`;
        const parts = [ok ? t('ui.correct') : t('ui.wrong'), g.ends ? t('ui.leverEndsOk') : t('ui.leverEndsNo'), g.frac ? t('ui.leverFracOk') : t('ui.leverFracNo')];
        fb.textContent = `${parts.join(' ')}\n${q.explain}${q.ref ? `\n📖 ${q.ref}` : ''}`;
        qc!.set({ sys: q.at!.sys, C: q.at!.C, T: q.at!.T, tie: true, lever: true, user: u, win });
        controls.innerHTML = '';
        const next = btn(tl('ui.continue'), () => { qc?.destroy(); done(ok); }, 'primary');
        controls.append(next);
        setTimeout(() => next.focus(), 30);
      }, 'primary');
      submit.disabled = true;
      const refresh = () => {
        qc!.set({ sys: q.at!.sys, C: q.at!.C, T: q.at!.T, quiz: true, user: { ...u }, win });
        if (u.c1 != null && u.c2 != null) {
          slider.disabled = false;
          step.textContent = t('ui.leverStep3', { p: tp });
        } else step.textContent = u.c1 == null ? t('ui.leverStep1') : t('ui.leverStep2');
        submit.disabled = u.c1 == null || u.c2 == null || u.W == null;
      };
      const cv = box.querySelector('canvas')!;
      cv.style.cursor = 'crosshair';
      cv.addEventListener('pointerdown', (e) => {
        if (controls.contains(submit) === false) return;
        const p = qc!.pick(e);
        if (!p) return;
        if (u.c1 == null) u.c1 = p.C;
        else if (u.c2 == null) u.c2 = p.C;
        else if (Math.abs(p.C - u.c1) < Math.abs(p.C - u.c2)) u.c1 = p.C;
        else u.c2 = p.C;
        sfx('click');
        refresh();
      });
      slider.addEventListener('input', () => { u.W = parseFloat(slider.value); wOut.textContent = u.W.toFixed(2); refresh(); });
      controls.append(step, h('div', { class: 'row lever-row' }, h('span', { text: `W(${tp}) =` }), slider, wOut, submit));
      refresh();
    } else if (q.kind === 'mcq') for (const o of q.options!) controls.append(btn(o, () => answer(o)));
    else {
      const inp = h('input', { attrs: { placeholder: q.unit ? `${t('ui.enterNumber')} (${q.unit})` : t('ui.enterNumber'), inputmode: 'decimal' } });
      inp.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') answer(inp.value); });
      controls.append(h('div', { class: 'row' }, inp, btn(tl('ui.submit'), () => answer(inp.value), 'primary')));
      setTimeout(() => inp.focus(), 60);
    }
    box.append(fb, controls);
    return box;
  }, true);
}

function tempPicker(title: string, min: number, max: number, start: number, isHeat: boolean): Promise<{ T: number; mode: CoolMode } | null> {
  const s = S();
  return customModal((done) => {
    let mode: CoolMode = 'furnace';
    const out = h('div', { class: 'title-h', style: 'font-size:56px' });
    const cost = h('div', { class: 'small' });
    const range = h('input', { attrs: { type: 'range', min, max: Math.max(min, max), step: 5, value: start } });
    const sysId = s.mat.sys ?? partnerFor(s.base).sys;
    const cv = h('canvas');
    const pc = new PhaseChart(cv);
    const upd = () => {
      const T = +range.value;
      out.textContent = `${T} °C`;
      cost.textContent = isHeat ? t('ui.fuel', { g: Math.round(Math.max(0, T - s.mat.T) * 0.12), have: s.gold, max: maxTemp(s) }) : t('ui.now', { T: Math.round(s.mat.T) });
      pc.set({ sys: sysId, C: s.mat.C, T: s.mat.T, preview: T, dim: !s.mat.sys });
    };
    range.addEventListener('input', upd);
    upd();
    const modes = h('div', { class: 'seg' });
    const drawModes = () => {
      modes.innerHTML = '';
      (['furnace', 'air', 'water'] as CoolMode[]).forEach((k) => modes.append(btn(coolName(k), () => { mode = k; drawModes(); }, mode === k ? 'on' : '')));
    };
    drawModes();
    const nudge = (d: number) => { range.value = String(Math.max(+range.min, Math.min(+range.max, +range.value + d))); upd(); };
    return h('div', { class: 'col' },
      h('h2', { text: title }),
      h('div', { class: 'chart-box', style: 'height:430px' }, cv),
      h('div', { class: 'row' }, out, btn('−50', () => nudge(-50)), btn('−5', () => nudge(-5)), btn('+5', () => nudge(5)), btn('+50', () => nudge(50))),
      range, cost,
      isHeat ? null : h('div', { class: 'col' }, h('span', { class: 'small', text: t('ui.coolModes') }), modes),
      h('div', { class: 'btns' },
        btn(tl('ui.cancel'), () => { pc.destroy(); done(null); }),
        btn(tl('ui.confirm'), () => { pc.destroy(); done({ T: +range.value, mode }); }, 'primary')),
    );
  }, true);
}

function addPicker(): Promise<number | null> {
  const s = S();
  const sys = SYSTEMS[s.mat.sys!];
  const step = ADD_STEP[sys.id];
  return customModal((done) => {
    const row = h('div', { class: 'row' });
    for (const n of [1, 2, 3]) row.append(btn(t('ui.addN', { n }), () => done(n), '', s.crystals < n));
    row.append(btn(t('ui.dilute'), () => done(-1), '', s.gold < 60 || s.mat.C <= 0));
    return h('div', { class: 'col' },
      h('h2', { html: tl('act.add.name') }),
      h('div', { class: 'body', text: t('ui.addInfo', { c: fmtC(s.mat), step, b: sys.B, n: s.crystals }) }),
      row,
      h('div', { class: 'btns' }, btn(tl('ui.cancel'), () => done(null))),
    );
  });
}

function bondPicker(): Promise<ElemId | null> {
  const s = S();
  return customModal((done) => {
    const grid = h('div', { class: 'cards', style: 'grid-template-columns:repeat(3,1fr)' });
    for (const p of PARTNERS.filter((x) => x.available)) {
      const b = BASE_INFO[s.base];
      const dr = Math.abs(p.radius - b.radius) / b.radius;
      const hearts = [dr < 0.15, p.structure === b.structure, Math.abs(p.en - b.en) <= 0.1];
      const card = h('div', { class: 'card', attrs: { tabindex: 0 } },
        h('img', { attrs: { src: app.stage.imgPath('char', `p_${p.id}`), alt: partnerName(p.id) }, style: 'aspect-ratio:2/3;object-fit:contain' }),
        h('b', { text: `${partnerName(p.id)}（${p.id}）${p.base === s.base ? ' ★' : ''}` }),
        h('div', { class: 'small', text: partnerPersona(p.id) }),
        h('div', { class: 'small', html: `${t('ui.hrStructure')} ${t(`ui.struct.${p.structure}`)} ${hearts[1] ? '❤' : '♡'}<br>${t('ui.hrRadius')} ${(dr * 100).toFixed(0)}% ${hearts[0] ? '❤' : '♡'}<br>${t('ui.hrEn')} ${p.en} ${hearts[2] ? '❤' : '♡'}<br>${t('ui.bond')} ${s.bonds[p.id] ?? 0}` }),
      );
      card.style.cursor = 'pointer';
      card.addEventListener('click', () => done(p.id));
      grid.append(card);
    }
    return h('div', {}, h('h2', { html: tl('act.bond.name') }), h('div', { class: 'small', text: t('ui.bondHelp') }), grid, h('div', { class: 'btns' }, btn(tl('ui.cancel'), () => done(null))));
  }, true);
}

// ------------------------------------------------------------------ graduation

async function graduate() {
  const s = S();
  busy = true;
  // graduation eve: one last night on the terrace with the partner
  playBgm('bond');
  await app.stage.setScene('ev_eve', 'fade', 'sparkle');
  await app.stage.setCharacter(`${s.charId}_y4`, s.destined ? 0.3 : 0.36);
  await app.stage.setPartner(s.destined ? `p_${s.destined}` : null, 0.72);
  setScreen(h('div', {}, h('div', { class: 'scene-title orn', html: tl('ui.gradEve') })));
  await say([t('ui.gradEve1', { n: s.name }), s.destined ? t('ui.gradEve2', { p: partnerName(s.destined) }) : t('ui.gradEve3')], s.name);
  playBgm('graduation');
  await app.stage.setScene('graduation', 'fade', 'petals');
  await app.stage.setCharacter(`${s.charId}_y4`, 0.36);
  app.stage.setPartner(null);
  setScreen(h('div', {}, h('div', { class: 'scene-title orn', html: tl('ui.graduation') })));
  if (s.mat.T > 25) {
    await say([t('ui.gradCool', { T: Math.round(s.mat.T) })], t('npc.prof'));
    cool(s.mat, 25, 'furnace');
    s.path.push({ C: s.mat.C, T: 25, mode: 'furnace' });
  }
  const ok = await runQuiz(graduationProject(s), tl('ui.gradProject'));
  s.flags.projectGrade = ok ? (s.stats.int >= 100 ? 'gold' : 'silver') : 'bronze';
  const k = albumKey(s.mat);
  if (k && !s.album.includes(k)) s.album.push(k);
  s.flags.metaEndings = app.meta.endings.length;
  s.flags.metaAlbum = new Set([...app.meta.album, ...s.album]).size;
  const end = decideEnding(s);
  s.ending = end.id;
  if (!app.meta.endings.includes(end.id)) app.meta.endings.push(end.id);
  app.meta.album = [...new Set([...app.meta.album, ...s.album])];
  app.meta.runs++;
  const best = topStat(s);
  app.meta.inherit = { stat: best, value: Math.round(s.stats[best] * 0.1) };
  persistMeta();
  track('ending', { id: end.id, C: s.mat.C, sys: s.mat.sys, H: s.mat.H, credits: s.credits, album: s.album.length, prophecy: s.prophecy });
  flush();
  saveSlot(0, s);
  await say([t('ui.gradSpeech', { n: s.name })], t('npc.prof'));
  playBgm('ending');
  await playEndingCg(end);
  busy = false;
  showEnding(end);
}

/** Princess-Maker style ending illustration: the career scene, the spirit in her final outfit, the title plate. */
async function playEndingCg(end: Ending) {
  const s = S();
  clearMsg();
  setScreen(h('div', {}));
  await app.stage.setScene(`end_${end.id}`, 'iris', 'sparkle');
  await app.stage.setCharacter(`${s.charId}_y4`, 0.25);
  app.stage.setExpression(`${s.charId}_y4_happy`);
  if (s.destined) app.stage.setPartner(`p_${s.destined}`, 0.84);
  else app.stage.setPartner(null);
  app.stage.burst('sparkle');
  sfx('levelup');
  const plate = h('div', { class: 'end-plate orn' },
    h('div', { class: 'small', text: `ENDING ${end.id}` }),
    h('div', { class: 'big', text: `「${endingName(end.id)}」` }),
  );
  setScreen(h('div', {}, plate));
  await sleep(900);
  await say([`${s.name}……\n${endingCareer(end.id)}`], endingName(end.id));
  app.stage.setPartner(null);
}

function showEnding(end: Ending) {
  const s = S();
  sfx('levelup');
  clearMsg();
  const props = properties(s.mat);
  const micro = renderMicrograph(s.mat, { size: 300 });
  stamp(micro, tampered());
  micro.style.cssText = 'width:240px;height:240px;border-radius:10px;border:3px solid #b08a3e';
  const sysId = s.mat.sys ?? partnerFor(s.base).sys;
  const trail = renderTrail(sysId, s.path.length > 1 ? s.path : [{ C: 0, T: 25 }, { C: 0, T: 25 }], 560, 320);
  trail.style.cssText = 'width:560px;height:320px;border-radius:10px;background:#1a2140';
  const grade = t(`ui.grade.${s.flags.projectGrade ?? 'bronze'}`);
  const dip = h('div', { class: 'diploma' },
    h('h2', { text: t('ui.diploma') }),
    h('div', { text: t('ui.academy') }),
    h('div', { class: 'big', text: s.name }),
    h('div', { text: `${t('ui.materialCode')} ${materialCode(s)}` }),
    h('div', { class: 'big', text: `「${endingName(end.id)}」` }),
    h('div', { text: endingCareer(end.id) }),
    h('div', { class: 'row', style: 'justify-content:center;margin-top:12px;gap:24px;align-items:center' },
      micro,
      h('div', { class: 'col small', style: 'text-align:left;max-width:520px' },
        h('div', { text: `${t('ui.roomMicro')}: ${graduationSummary(s)}` }),
        h('div', { text: `${t('ui.strength')} ${props.strength} ・ ${t('ui.hardness')} ${props.hardness} ・ ${t('ui.ductility')} ${props.ductility} ・ ${t('ui.toughness')} ${props.toughness}` }),
        h('div', { text: `${t('ui.homog')} ${(s.mat.H * 100).toFixed(0)}% ・ ${t('ui.gradProjectShort')} ${grade}` }),
        h('div', { text: t('ui.prophecyRecord', { r: s.prophecy.right, n: s.prophecy.total }) }),
      ),
      trail,
    ),
    h('div', { class: 'small', style: 'margin-top:10px', text: `${end.id} ・ ${t('ui.galleryCount', { n: app.meta.endings.length })} ・ AEML, NTUST` }),
  );
  const page = h('div', { style: 'position:absolute;inset:40px 100px;display:flex;flex-direction:column;gap:16px' },
    dip,
    h('div', { class: 'row', style: 'justify-content:center' },
      btn(tl('ui.gallery'), () => showGallery()),
      btn(tl('ui.album'), () => showAlbum(app.meta.album)),
      btn(tl('ui.ngp', { s: statName(app.meta.inherit!.stat as never), v: app.meta.inherit!.value }), () => showCreate(true), 'primary'),
      btn(tl('ui.toTitle'), () => showTitle()),
    ),
  );
  setScreen(page);
}

export async function restartGame() {
  const r = await modal({ title: t('ui.restart'), body: t('ui.restartQ'), actions: [{ label: tl('ui.cancel') }, { label: tl('ui.confirm'), primary: true }] });
  if (r === 1) {
    busy = false;
    clearMsg();
    showCreate(false);
  }
}

export function refreshHome() {
  if (app.s && !busy && document.querySelector('.hud-date')) renderHud();
}

export { sleep };
