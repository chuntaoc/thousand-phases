// Turn loop: schedule actions, fixed calendar events, random events, contests.
// All text is looked up by key (src/i18n/dict.ts); quiz-like text uses encoded "q." keys.
import { SYSTEMS, FEC, PBSN, sysTitle } from '../engine/systems';
import { cAt } from '../engine/curve';
import { eqOf, properties, Material, constituents } from '../engine/micro';
import { cool, heat, hold, newMaterial, CoolMode, coolName } from '../engine/process';
import {
  GameState, calendar, addStat, statName, StatKey, CLUBS, ClubId, PARTNERS, partnerFor, partnerName, ElemId,
  FURNACE_MAX, FURNACE_COST, furnaceName, TOTAL_TURNS, rng, clubName, clubPerk,
} from './state';
import { Question, phaseQuestion, leverQuestion, examQuestions, adaptiveLevel, adaptiveConcept } from './quiz';
import { albumKey, ALBUM } from './album';
import { track } from './telemetry';
import { t, tz } from '../i18n/i18n';

export type ActionId =
  | 'heat' | 'cool' | 'meditate' | 'add' | 'carburize' | 'sample'
  | 'class' | 'library' | 'cafe' | 'foundry' | 'tutor' | 'club' | 'bond' | 'prophecy' | 'rest';

export type SfxId = 'heat' | 'quench' | 'chime' | 'coin' | 'shutter' | 'soft' | 'levelup' | 'wrong';
export type SceneId =
  | 'room' | 'forge' | 'coldspring' | 'garden' | 'alchemy' | 'carburize' | 'metallab' | 'classroom' | 'library'
  | 'cafe' | 'foundry' | 'tutor' | 'clubhall' | 'terrace' | 'spring' | 'festival' | 'icefest' | 'exam' | 'graduation' | 'title'
  | 'ev_tournament' | 'ev_icenight' | 'ev_intern' | 'ev_eve';

export interface ActionResult {
  lines: string[];
  sfx?: SfxId;
  quiz?: Question;
  album?: string;
  /** stat / resource changes for the floating numbers */
  deltas: { label: string; v: number }[];
  /** variant for the story scene: 'ok' | 'great' | 'tired' | 'fail' */
  mood: 'ok' | 'great' | 'tired' | 'fail';
}

export interface Choice {
  label: string;
  input?: string;
  run: (s: GameState, input?: string) => string[];
}

export interface GameEvent {
  id: string;
  title: string;
  speaker?: string;
  text: string;
  choices?: Choice[];
  exam?: Question[];
  sfx?: SfxId;
  scene: SceneId;
  bgm?: string;
  /** element partner to show on stage */
  partner?: ElemId;
}

export const ACTIONS: { id: ActionId; group: 'thermal' | 'life'; scene: SceneId; bgm: string }[] = [
  { id: 'heat', group: 'thermal', scene: 'forge', bgm: 'forge' },
  { id: 'cool', group: 'thermal', scene: 'coldspring', bgm: 'quench' },
  { id: 'meditate', group: 'thermal', scene: 'garden', bgm: 'garden' },
  { id: 'add', group: 'thermal', scene: 'alchemy', bgm: 'alchemy' },
  { id: 'carburize', group: 'thermal', scene: 'carburize', bgm: 'forge' },
  { id: 'sample', group: 'thermal', scene: 'metallab', bgm: 'library' },
  { id: 'class', group: 'life', scene: 'classroom', bgm: 'class' },
  { id: 'library', group: 'life', scene: 'library', bgm: 'library' },
  { id: 'cafe', group: 'life', scene: 'cafe', bgm: 'cafe' },
  { id: 'foundry', group: 'life', scene: 'foundry', bgm: 'foundry' },
  { id: 'tutor', group: 'life', scene: 'tutor', bgm: 'library' },
  { id: 'club', group: 'life', scene: 'clubhall', bgm: 'festival' },
  { id: 'bond', group: 'life', scene: 'terrace', bgm: 'bond' },
  { id: 'prophecy', group: 'life', scene: 'spring', bgm: 'spring' },
  { id: 'rest', group: 'life', scene: 'room', bgm: 'home' },
];
export const actionName = (a: ActionId) => t(`act.${a}.name`);
export const actionDesc = (a: ActionId) => t(`act.${a}.desc`);
export const actionInfo = (a: ActionId) => ACTIONS.find((x) => x.id === a)!;

export const ADD_STEP: Record<string, number> = { CuNi: 5, PbSn: 5, FeC: 0.2, CuZn: 5, CuAg: 5, MgPb: 3.8 };

export function abilities(s: GameState) {
  const { year } = calendar(s.turn);
  return { tie: s.classes >= 2, lever: s.classes >= 5, micro: s.classes >= 10 && year >= 2 };
}

export function maxTemp(s: GameState): number {
  return FURNACE_MAX[s.furnace];
}

/** why an action cannot be chosen now ('' = available) */
export function blocked(s: GameState, a: ActionId): string {
  const { year, monthIndex } = calendar(s.turn);
  const eq = eqOf(s.mat);
  if (s.fatigue >= 80 && a !== 'rest') return t('blk.tired');
  switch (a) {
    case 'add':
      if (!s.destined) return t('blk.noPartner');
      if (monthIndex > 42) return t('blk.deadline');
      if (eq.field !== 'L') return t('blk.notLiquid');
      if (s.crystals <= 0) return t('blk.noCrystal');
      return '';
    case 'carburize':
      if (s.base !== 'Fe' || s.destined !== 'C') return t('blk.carbOnly');
      if (year < 2) return t('blk.year2');
      if (!eq.phases.some((p) => p.name === 'γ')) return t('blk.needGamma');
      return '';
    case 'club':
      return s.club ? '' : t('blk.noClub');
    case 'bond':
      return year < 2 && monthIndex < 6 ? t('blk.bondLater') : '';
    case 'sample':
      return s.gold < (s.club === 'photo' ? 30 : 60) ? t('blk.gold') : '';
    default:
      return '';
  }
}

export function fmtC(m: Material): string {
  if (!m.sys) return '0';
  return m.sys === 'FeC' ? `${m.C.toFixed(2)} wt% C` : `${m.C.toFixed(1)} wt% ${SYSTEMS[m.sys].B}`;
}

export function doAction(s: GameState, a: ActionId, p: { T?: number; mode?: CoolMode; portions?: number; elem?: ElemId } = {}): ActionResult {
  const lines: string[] = [];
  const deltas: { label: string; v: number }[] = [];
  const m = s.mat;
  let sfx: SfxId | undefined;
  let quiz: Question | undefined;
  let album: string | undefined;
  let mood: ActionResult['mood'] = s.fatigue >= 60 ? 'tired' : 'ok';
  const fatigue = (d: number) => {
    s.fatigue = Math.max(0, Math.min(100, s.fatigue + d));
    if (d) deltas.push({ label: t('ui.fatigue'), v: d });
  };
  const stress = (d: number) => {
    s.stress = Math.max(0, Math.min(100, s.stress + d));
    if (d) deltas.push({ label: t('ui.stress'), v: d });
  };
  const gain = (k: StatKey, v: number) => {
    addStat(s, k, v);
    deltas.push({ label: statName(k), v });
  };
  const gold = (v: number) => {
    s.gold += v;
    deltas.push({ label: 'G', v });
  };
  const afterHold = (units: number) => {
    lines.push(...hold(m, units));
    if (s.flags.greyKeep && m.sys === 'FeC' && m.C > FEC.CGMAX && m.T >= 650 && m.T <= 1100 && !m.graphite) {
      s.flags.greyHold = ((s.flags.greyHold as number) || 0) + units;
      if ((s.flags.greyHold as number) >= 3) {
        m.graphite = true;
        lines.push(t('ln.graphite'));
      }
    }
  };

  switch (a) {
    case 'heat': {
      const target = Math.min(p.T ?? m.T, maxTemp(s));
      const dT = Math.max(0, target - m.T);
      const fuel = Math.round(dT * 0.12);
      if (fuel > s.gold) return { lines: [t('ln.noFuel', { g: fuel })], deltas, mood: 'fail' };
      gold(-fuel);
      lines.push(t('ln.heat', { T: target }));
      lines.push(...heat(m, target));
      gain('vit', 2);
      fatigue(target > 1000 ? 16 : 12);
      s.path.push({ C: m.C, T: m.T, mode: 'heat' });
      sfx = 'heat';
      if (target >= 1000) mood = 'great';
      break;
    }
    case 'cool': {
      let mode = p.mode ?? 'furnace';
      if (s.flags.forceAir && mode === 'furnace') {
        mode = 'air';
        s.flags.forceAir = false;
        lines.push(t('ln.forcedAir'));
      }
      const target = Math.max(25, Math.min(p.T ?? 25, m.T));
      lines.push(t('ln.cool', { mode: coolName(mode), T: target }));
      const notes = cool(m, target, mode);
      lines.push(...notes);
      if (mode === 'furnace') {
        gain('wil', 3);
        stress(-2);
      }
      if (mode === 'water') {
        stress(8);
        mood = 'great';
      }
      if (notes.length && mode !== 'furnace') mood = 'fail';
      fatigue(4);
      s.path.push({ C: m.C, T: m.T, mode });
      sfx = mode === 'water' ? 'quench' : 'soft';
      break;
    }
    case 'meditate':
      lines.push(t('ln.meditate', { T: Math.round(m.T) }));
      afterHold(3);
      gain('wil', 3);
      stress(-8);
      fatigue(-5);
      sfx = 'soft';
      break;
    case 'add': {
      const sys = SYSTEMS[m.sys!];
      const n = Math.max(-3, Math.min(3, p.portions ?? 1));
      if (n > 0) {
        const use = Math.min(n, s.crystals);
        s.crystals -= use;
        m.C = Math.min(sys.cMax, m.C + use * ADD_STEP[sys.id]);
        lines.push(t('ln.add', { n: use, c: fmtC(m) }));
        mood = 'great';
      } else if (n < 0) {
        const cost = -n * 60;
        if (cost > s.gold) return { lines: [t('ln.noDilute')], deltas, mood: 'fail' };
        gold(-cost);
        m.C = Math.max(0, m.C + n * ADD_STEP[sys.id]);
        lines.push(t('ln.dilute', { c: fmtC(m) }));
      }
      m.C = Math.round(m.C * 1000) / 1000;
      s.path.push({ C: m.C, T: m.T, mode: 'add' });
      stress(-4);
      sfx = 'chime';
      break;
    }
    case 'carburize': {
      const limit = Math.min(FEC.CGMAX, m.T >= FEC.TED ? cAtAcm(m.T) : FEC.CED);
      const before = m.C;
      m.C = Math.round(Math.min(limit, m.C + 0.2) * 1000) / 1000;
      gold(-40);
      if (m.C > before) lines.push(t('ln.carb', { a: before.toFixed(2), b: m.C.toFixed(2) }));
      else {
        lines.push(t('ln.carbFull'));
        mood = 'fail';
      }
      afterHold(1);
      s.path.push({ C: m.C, T: m.T, mode: 'add' });
      fatigue(8);
      sfx = 'heat';
      break;
    }
    case 'sample': {
      const cost = s.club === 'photo' ? 30 : 60;
      gold(-cost);
      album = albumKey(m) ?? undefined;
      if (album && !s.album.includes(album)) {
        s.album.push(album);
        lines.push(t('ln.albumNew', { name: t(`album.${album}.name`) }));
        sfx = 'levelup';
        mood = 'great';
      } else {
        lines.push(t('ln.albumOld'));
        sfx = 'shutter';
      }
      break;
    }
    case 'class': {
      const ab0 = abilities(s);
      s.classes++;
      s.credits += 3;
      deltas.push({ label: t('ui.credits'), v: 3 });
      gain('int', 4);
      stress(6);
      fatigue(6);
      const ab1 = abilities(s);
      lines.push(t('ln.class'));
      if (!ab0.tie && ab1.tie) { lines.push(t('ln.unlockTie')); mood = 'great'; }
      if (!ab0.lever && ab1.lever) { lines.push(t('ln.unlockLever')); mood = 'great'; }
      if (!ab0.micro && ab1.micro) { lines.push(t('ln.unlockMicro')); mood = 'great'; }
      afterHold(1);
      sfx = 'chime';
      break;
    }
    case 'library':
      lines.push(t('ln.library'));
      gain('int', 3);
      gain('vit', -1);
      fatigue(3);
      afterHold(1);
      break;
    case 'cafe':
      lines.push(t('ln.cafe'));
      gain('cha', 3);
      gold(70);
      fatigue(10);
      s.flags.cafe = true;
      afterHold(1);
      sfx = 'coin';
      break;
    case 'foundry':
      lines.push(t('ln.foundry'));
      gain('vit', 3);
      gold(110);
      fatigue(18);
      afterHold(1);
      sfx = 'coin';
      break;
    case 'tutor':
      lines.push(t('ln.tutor'));
      gain('int', 2);
      gain('soc', 2);
      gold(90);
      stress(6);
      fatigue(8);
      afterHold(1);
      sfx = 'coin';
      break;
    case 'club': {
      lines.push(t(`ln.club.${s.club}`));
      const c = CLUBS[s.club!];
      for (const [k, v] of Object.entries(c.gain)) gain(k as StatKey, v!);
      stress(-5);
      fatigue(6);
      afterHold(1);
      break;
    }
    case 'bond': {
      const partner = PARTNERS.find((x) => x.id === p.elem) ?? partnerFor(s.base);
      const before = s.bonds[partner.id] ?? 0;
      const add = 12 + Math.floor(s.stats.cha / 20);
      const after = Math.min(100, before + add);
      s.bonds[partner.id] = after;
      gold(-40);
      stress(-6);
      deltas.push({ label: partnerName(partner.id), v: after - before });
      lines.push(t('ln.bond', { p: partnerName(partner.id) }));
      if (partner.base === s.base) {
        if (after >= 40) {
          s.crystals++;
          lines.push(t('ln.crystal', { p: partnerName(partner.id), n: s.crystals }));
        }
        const { year } = calendar(s.turn);
        if (!s.destined && after >= 80 && year >= 2) {
          s.destined = partner.id;
          m.sys = partner.sys;
          lines.push(t('ln.destined', { p: partnerName(partner.id), sys: sysTitle(partner.sys) }));
          sfx = 'levelup';
          mood = 'great';
        } else if (!s.destined && after >= 80) {
          lines.push(t('ln.destinedLater'));
        }
      } else {
        lines.push(t('ln.bondMismatch', { p: partnerName(partner.id) }));
      }
      afterHold(1);
      sfx = sfx ?? 'chime';
      break;
    }
    case 'prophecy': {
      const r = rng(s, 7);
      const ab = abilities(s);
      const maxLevel = (ab.micro ? 4 : ab.lever ? 3 : ab.tie ? 2 : 1) as 1 | 2 | 3 | 4;
      const level = adaptiveLevel(s, maxLevel, r);
      const sys = m.sys ?? partnerFor(s.base).sys;
      const myC = m.sys && level < 4 ? m.C : undefined;
      // one prophecy in four is a concept question chosen for the learner's level
      quiz = r() < 0.25 ? adaptiveConcept(s, r) : level === 3 && r() < 0.6 ? leverQuestion(sys, r, myC) : phaseQuestion(sys, level, r, myC);
      lines.push(t('ln.prophecy'));
      afterHold(1);
      break;
    }
    case 'rest':
      lines.push(t('ln.rest'));
      fatigue(-30);
      stress(-10);
      afterHold(1);
      sfx = 'soft';
      break;
  }
  track('action', { a, T: Math.round(m.T), C: m.C, mode: p.mode, turn: s.turn });
  return { lines, sfx, quiz, album, deltas, mood };
}

function cAtAcm(T: number): number {
  // γ solubility limit at T along the Acm line (0.76 at 727 °C -> 2.14 at 1147 °C)
  return cAt([[0.76, 727], [1.0, 800], [1.5, 950], [2.14, 1147]], T);
}

export function resolveProphecy(s: GameState, q: Question, correct: boolean): string[] {
  s.prophecy.total++;
  const lv = Math.max(1, q.level);
  let out: string[];
  if (correct) {
    s.prophecy.right++;
    s.prophecy.streak++;
    addStat(s, 'int', 3 * lv);
    s.gold += 20 * lv;
    out = [t('ln.prophecyOk', { i: 3 * lv, g: 20 * lv, n: s.prophecy.streak })];
  } else {
    s.prophecy.streak = 0;
    out = [t('ln.prophecyNo')];
  }
  track('prophecy', { level: q.level, kind: q.kind, id: q.id, correct, sys: q.at?.sys, C: q.at?.C, T: q.at?.T });
  return out;
}

/** Called after an action: advances time and returns the events to show before the next action. */
export function advance(s: GameState): GameEvent[] {
  s.turn++;
  if (s.turn >= TOTAL_TURNS) return [];
  const evs: GameEvent[] = [];
  const cal = calendar(s.turn);
  if (cal.slot === 0) {
    const sch = s.examScores.length && s.examScores[s.examScores.length - 1] >= 2 ? 80 : 0;
    s.gold += 120 + sch;
    if (s.stress >= 80) addStat(s, 'wil', -2);
  }
  evs.push(...fixedEvents(s));
  if (cal.slot === 0 && !evs.length) {
    const ev = randomEvent(s);
    if (ev) evs.push(ev);
  }
  return evs;
}

export function upgradeFurnace(s: GameState): string {
  if (s.furnace === 3) return t('ln.furnaceMax');
  const next = (s.furnace + 1) as 2 | 3;
  const cost = FURNACE_COST[next];
  if (s.gold < cost) return t('ln.furnaceCost', { f: furnaceName(next), g: cost });
  s.gold -= cost;
  s.furnace = next;
  return t('ln.furnaceUp', { f: furnaceName(next), T: FURNACE_MAX[next] });
}

// ------------------------------------------------------------------ fixed events

function fixedEvents(s: GameState): GameEvent[] {
  const { monthIndex, month, year, slot } = calendar(s.turn);
  const out: GameEvent[] = [];
  const once = (id: string) => {
    if (s.eventsSeen.includes(id)) return false;
    s.eventsSeen.push(id);
    return true;
  };
  if (monthIndex === 1 && slot === 0 && once('clubfair')) {
    out.push({
      id: 'clubfair', title: t('ev.clubfair.title'), speaker: t('npc.senpai'), text: t('ev.clubfair.text'), scene: 'clubhall', bgm: 'festival',
      choices: (Object.keys(CLUBS) as ClubId[]).map((k) => ({
        label: `${clubName(k)} (${clubPerk(k)})`,
        run: (st) => {
          st.club = k;
          return [t('ev.clubfair.joined', { c: clubName(k) })];
        },
      })),
    });
  }
  if (monthIndex === 12 && slot === 0 && once('y2')) {
    out.push({ id: 'y2', title: t('ev.y2.title'), speaker: t('npc.prof'), text: t('ev.y2.text'), scene: 'classroom', bgm: 'class' });
  }
  if (monthIndex === 24 && slot === 0 && once('y3')) {
    out.push({ id: 'y3', title: t('ev.y3.title'), speaker: t('npc.prof'), text: t('ev.y3.text'), scene: 'classroom', bgm: 'class' });
  }
  if (monthIndex === 36 && slot === 0 && once('y4')) {
    out.push({ id: 'y4', title: t('ev.y4.title'), speaker: t('npc.prof'), text: t('ev.y4.text'), scene: 'classroom', bgm: 'class' });
  }
  if (monthIndex === 42 && slot === 0 && once('deadline')) {
    out.push({ id: 'deadline', title: t('ev.deadline.title'), speaker: t('npc.prof'), text: t('ev.deadline.text'), scene: 'classroom', bgm: 'class' });
  }
  if ((month === 11 || month === 4) && slot === 1) {
    out.push({ id: `mid-${monthIndex}`, title: t('ev.mid.title', { y: year }), text: t('ev.mid.text'), exam: examQuestions(year, rng(s, 11), s), scene: 'exam', bgm: 'exam' });
  }
  if ((month === 1 || month === 6) && slot === 1) {
    out.push({ id: `fin-${monthIndex}`, title: t('ev.fin.title', { y: year }), text: t('ev.fin.text'), exam: examQuestions(year, rng(s, 13), s), scene: 'exam', bgm: 'exam' });
  }
  if (month === 11 && slot === 2) out.push(festival(s));
  if (month === 1 && slot === 2) out.push(iceFestival(s));
  if (month === 4 && slot === 2) out.push(springShow(s));
  if (month === 7 && slot === 0) out.push(internship(s));
  if (month === s.birthM && slot === 0 && once(`bday-${year}`)) out.push(birthday(s));
  return out;
}

export function finishExam(s: GameState, correct: number, total: number): string[] {
  s.examScores.push(correct);
  s.credits += 4 * correct;
  addStat(s, 'int', 2 * correct);
  s.stress = Math.min(100, s.stress + 6);
  track('exam', { correct, total, turn: s.turn });
  return [t('ln.examDone', { r: correct, n: total, c: 4 * correct, i: 2 * correct }), correct >= 2 ? t('ln.scholarship') : ''];
}

function npc(base: Material['base'], sys: Material['sys'], C: number, T = 25, extra: Partial<Material> = {}): Material {
  const m = newMaterial(base);
  m.sys = sys;
  m.C = C;
  m.T = T;
  Object.assign(m, extra);
  return m;
}

function festival(s: GameState): GameEvent {
  const lines: string[] = [];
  const me = properties({ ...s.mat, T: 25 });
  const foes = [
    { name: t('fest.foe1'), m: npc('Fe', 'FeC', 0.4) },
    { name: t('fest.foe2'), m: npc('Fe', 'FeC', 0.76) },
    { name: t('fest.foe3'), m: npc('Fe', 'FeC', 1.2) },
  ];
  const myScore = me.strength * 0.6 + me.toughness * 0.6 + (s.club === 'kendo' ? 10 : 0) + s.stats.vit / 10;
  let wins = 0;
  for (const f of foes) {
    const fp = properties(f.m);
    const fs = fp.strength * 0.6 + fp.toughness * 0.6;
    if (myScore > fs) {
      wins++;
      lines.push(t('fest.win', { f: f.name }) + (fp.toughness < 30 ? t('fest.brittle') : ''));
    } else lines.push(t('fest.lose', { f: f.name, s: fp.strength, k: fp.toughness }));
  }
  const sys = s.mat.sys ? SYSTEMS[s.mat.sys] : null;
  const range = sys ? sys.liquidusT(s.mat.C) - sys.solidusT(s.mat.C) : 0;
  const song = 400 - me.meltStart - range + (s.club === 'band' ? 20 : 0) + s.stats.cha / 10;
  const songFoe = 400 - PBSN.TE - (SYSTEMS.PbSn.liquidusT(40) - PBSN.TE);
  const songWin = song > songFoe;
  lines.push(songWin ? t('fest.songWin', { T: me.meltStart, r: Math.round(range) }) : t('fest.songLose', { T: me.meltStart }));
  const beauty = s.mat.H * 100 + s.stats.soc / 10;
  const beautyWin = beauty >= 97;
  lines.push(beautyWin ? t('fest.beautyWin', { h: (s.mat.H * 100).toFixed(0) }) : t('fest.beautyLose', { h: (s.mat.H * 100).toFixed(0) }));
  const g = wins * 100 + (songWin ? 150 : 0) + (beautyWin ? 150 : 0);
  s.gold += g;
  addStat(s, 'vit', wins * 2);
  if (songWin) addStat(s, 'cha', 6);
  if (beautyWin) addStat(s, 'soc', 6);
  lines.push(t('fest.prize', { g }));
  track('festival', { wins, songWin, beautyWin });
  return { id: `fest-${s.turn}`, title: t('fest.title'), text: lines.join('\n'), sfx: 'levelup', scene: 'ev_tournament', bgm: 'tournament' };
}

function iceFestival(s: GameState): GameEvent {
  const r = rng(s, 21);
  const qi = Math.floor(r() * 4);
  const opts = [0, 1, 2, 3].sort(() => r() - 0.5);
  return {
    id: `ice-${s.turn}`, title: t('ice.title'), speaker: t('npc.sculptor'), scene: 'ev_icenight', bgm: 'icefest',
    text: t(`q.ice${qi}.q`),
    choices: opts.map((o) => ({
      label: t(`q.ice${qi}.o${o}`),
      run: (st) => {
        if (o === 0) {
          st.iceWins++;
          addStat(st, 'cre', 5);
          return [t('ice.ok'), t('ice.count', { n: st.iceWins })];
        }
        return [t('ice.no', { a: t(`q.ice${qi}.o0`) }), t('ice.lesson')];
      },
    })),
  };
}

function springShow(s: GameState): GameEvent {
  const { year } = calendar(s.turn);
  const n = s.album.length;
  const win = n >= year * 3;
  if (win) {
    s.gold += 200;
    addStat(s, 'cre', 4);
    addStat(s, 'int', 4);
  }
  return {
    id: `show-${s.turn}`, title: t('show.title'), speaker: t('npc.senpai'), scene: 'metallab', bgm: 'library',
    text: win ? t('show.win', { n }) : t('show.lose', { n, need: year * 3 }),
  };
}

function internship(s: GameState): GameEvent {
  const sites: { key: string; gain: Partial<Record<StatKey, number>>; base: Material['base'] }[] = [
    { key: 'mill', gain: { vit: 6, wil: 3 }, base: 'Fe' },
    { key: 'solder', gain: { cre: 4, cha: 4 }, base: 'Pb' },
    { key: 'copper', gain: { int: 4, wil: 4 }, base: 'Cu' },
  ];
  return {
    id: `intern-${s.turn}`, title: t('intern.title'), text: t('intern.text'), scene: 'ev_intern', bgm: 'foundry',
    choices: sites.map((x) => ({
      label: t(`intern.${x.key}`),
      run: (st) => {
        const out: string[] = [];
        for (const [k, v] of Object.entries(x.gain)) {
          addStat(st, k as StatKey, v!);
          out.push(`${statName(k as StatKey)} +${v}`);
        }
        st.gold += 300;
        out.push(t('intern.pay'), t(`intern.${x.key}.lesson`));
        if (x.base === st.base) {
          st.crystals++;
          out.push(t('intern.crystal'));
        }
        return out;
      },
    })),
  };
}

function birthday(s: GameState): GameEvent {
  const p = partnerFor(s.base);
  return {
    id: `bday-${s.turn}`, title: t('bday.title'), text: t('bday.text', { n: s.name }), scene: 'room', bgm: 'bond', partner: p.id,
    choices: [
      { label: t('bday.invite', { p: partnerName(p.id) }), run: (st) => { st.bonds[p.id] = Math.min(100, (st.bonds[p.id] ?? 0) + 15); st.crystals++; return [t('bday.inviteR', { p: partnerName(p.id) })]; } },
      { label: t('bday.club'), run: (st) => { addStat(st, 'soc', 6); return [t('bday.clubR')]; } },
    ],
  };
}

// ------------------------------------------------------------------ random events

function randomEvent(s: GameState): GameEvent | null {
  const r = rng(s, 3);
  if (r() > 0.45) return null;
  const m = s.mat;
  const { month } = calendar(s.turn);
  const pool: GameEvent[] = [];
  const seen = (id: string) => s.eventsSeen.includes(id);
  const mk = (e: GameEvent) => { if (!seen(e.id)) pool.push(e); };

  if (m.T > 300 && m.sys) mk({
    id: 'furnace-broken', title: t('ev.broken.title'), speaker: t('npc.guard'), scene: 'forge', bgm: 'mystery',
    text: t('ev.broken.text', { T: Math.round(m.T) }),
    choices: [
      { label: t('ev.broken.c0'), run: (st) => { const n = cool(st.mat, 25, 'air'); st.path.push({ C: st.mat.C, T: 25, mode: 'air' }); return [t('ev.broken.r0'), ...n]; } },
      { label: t('ev.broken.c1'), run: (st) => { st.gold -= 80; const n = cool(st.mat, 25, 'furnace'); st.path.push({ C: st.mat.C, T: 25, mode: 'furnace' }); return [t('ev.broken.r1'), ...n]; } },
    ],
  });
  if (s.club === 'volunteer' || s.stats.soc >= 60) mk({
    id: 'night-key', title: t('ev.key.title'), speaker: t('npc.stranger'), scene: 'room', bgm: 'mystery',
    text: t('q.key.q'),
    choices: [{ label: t('ev.answer'), input: 'wt% Sn', run: (st, x) => {
      const v = parseFloat(x ?? '');
      if (Math.abs(v - PBSN.CE) <= 2) { st.gold += 300; addStat(st, 'cre', 5); return [t('q.key.ok')]; }
      return [t('q.key.no')];
    } }],
  });
  if (s.stats.soc >= 50) mk({
    id: 'coin', title: t('ev.coin.title'), speaker: t('npc.stranger'), scene: 'metallab', bgm: 'mystery',
    text: t('q.coin.q'),
    choices: [
      { label: t('q.coin.o0'), run: (st) => { st.gold += 150; addStat(st, 'int', 3); return [t('q.coin.r0')]; } },
      { label: t('q.coin.o1'), run: () => [t('q.coin.r1')] },
      { label: t('q.coin.o2'), run: () => [t('q.coin.r2')] },
    ],
  });
  if (month === 1 || month === 2) mk({
    id: 'cold-wave', title: t('ev.cold.title'), text: t('ev.cold.text'), scene: 'icefest', bgm: 'home',
    choices: [
      { label: t('ev.cold.c0'), run: (st) => { addStat(st, 'wil', 3); return [t('ev.cold.r0')]; } },
      { label: t('ev.cold.c1'), run: (st) => { addStat(st, 'vit', -3); return [t('ev.cold.r1')]; } },
    ],
  });
  if ((s.bonds.Sn ?? 0) >= 40 && (month === 12 || month === 1 || month === 2)) pool.push({
    id: `tin-cold-${s.turn}`, title: t('ev.tin.title'), speaker: partnerName('Sn'), text: t('ev.tin.text'), scene: 'icefest', bgm: 'bond', partner: 'Sn',
    choices: [
      { label: t('ev.tin.c0'), run: (st) => { st.gold -= 50; st.bonds.Sn = Math.min(100, (st.bonds.Sn ?? 0) + 10); return [t('ev.tin.r0')]; } },
      { label: t('ev.tin.c1'), run: (st) => { st.flags.tinCold = ((st.flags.tinCold as number) || 0) + 1; return [t('ev.tin.r1')]; } },
    ],
  });
  mk({
    id: 'diamond', title: t('ev.diamond.title'), speaker: t('npc.senior'), scene: 'cafe', bgm: 'cafe',
    text: t('q.diamond.q'),
    choices: [
      { label: t('q.diamond.o0'), run: () => [t('q.diamond.r0')] },
      { label: t('q.diamond.o1'), run: (st) => { addStat(st, 'int', 5); return [t('q.diamond.r1')]; } },
    ],
  });
  if (s.flags.cafe) mk({
    id: 'syrup', title: t('ev.syrup.title'), speaker: t('npc.manager'), scene: 'cafe', bgm: 'cafe',
    text: t('q.syrup.q'),
    choices: [
      { label: t('q.syrup.o0'), run: (st) => { addStat(st, 'cha', 3); st.gold += 50; return [t('q.syrup.r0')]; } },
      { label: t('q.syrup.o1'), run: () => [t('q.syrup.r1')] },
    ],
  });
  mk({
    id: 'ice-water', title: t('ev.icewater.title'), speaker: t('npc.classmate'), scene: 'cafe', bgm: 'cafe',
    text: t('q.icewater.q'),
    choices: [
      { label: t('q.icewater.o0'), run: () => [t('q.icewater.r0')] },
      { label: t('q.icewater.o1'), run: (st) => { addStat(st, 'int', 3); return [t('q.icewater.r1')]; } },
    ],
  });
  if (m.sys === 'FeC') mk({
    id: 'smith', title: t('ev.smith.title'), speaker: t('npc.smith'), text: t('ev.smith.text'), scene: 'forge', bgm: 'forge',
    choices: [
      { label: t('ev.smith.c0'), run: (st) => { addStat(st, 'int', 2); return [t('ev.smith.r0')]; } },
      { label: t('ev.smith.c1'), run: (st) => { addStat(st, 'int', 2); return [t('ev.smith.r1')]; } },
    ],
  });
  if (s.stress >= 70) mk({
    id: 'rush', title: t('ev.rush.title'), text: t('ev.rush.text'), scene: 'tutor', bgm: 'exam',
    choices: [
      { label: t('ev.rush.c0'), run: (st) => { st.flags.forceAir = true; st.credits += 2; return [t('ev.rush.r0')]; } },
      { label: t('ev.rush.c1'), run: (st) => { st.credits = Math.max(0, st.credits - 1); st.stress = Math.max(0, st.stress - 10); return [t('ev.rush.r1')]; } },
    ],
  });
  if (m.sys === 'FeC' && m.C > FEC.CGMAX && m.T >= 650 && m.T <= 1100) mk({
    id: 'grey-powder', title: t('ev.grey.title'), text: t('ev.grey.text'), scene: 'carburize', bgm: 'mystery',
    choices: [
      { label: t('ev.grey.c0'), run: (st) => { st.flags.greyKeep = true; return [t('ev.grey.r0')]; } },
      { label: t('ev.grey.c1'), run: () => [t('ev.grey.r1')] },
    ],
  });
  if (!pool.length) return null;
  const ev = pool[Math.floor(r() * pool.length)];
  if (!ev.id.startsWith('tin-cold')) s.eventsSeen.push(ev.id);
  return ev;
}

export function graduationProject(s: GameState): Question {
  const r = rng(s, 99);
  const room = { ...s.mat, T: 25 };
  const parts = constituents(room).map((c) => c.name);
  const label = (fn: (k: string) => string) => parts.map((k) => fn(k)).join(' + ');
  const truth = label(t);
  const truthZh = label((k) => tz(k));
  const decoys = ['q.grad.d0', 'q.grad.d1', 'q.grad.d2', 'q.grad.d3', 'q.grad.d4', 'q.grad.d5'].filter((k) => tz(k) !== truthZh).map((k) => t(k));
  const opts = [truth, ...decoys.sort(() => r() - 0.5).slice(0, 3)].sort(() => r() - 0.5);
  return {
    level: 0, kind: 'mcq', options: opts, answer: truth,
    prompt: t('q.grad.q', { c: fmtC(s.mat) }),
    explain: t('q.grad.x', { a: truth }),
  };
}

export const ALBUM_IDS = ALBUM.map((a) => a.id);
export { statName };
