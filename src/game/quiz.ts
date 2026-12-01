// Prophecy-spring and exam questions, generated from the phase-diagram engine.
// Question text lives in the page as encoded "q." keys, never as readable HTML or JS.
import { SYSTEMS, SystemId, sysTitle } from '../engine/systems';
import { constituents, Material } from '../engine/micro';
import { newMaterial } from '../engine/process';
import { t } from '../i18n/i18n';

export interface Question {
  level: 1 | 2 | 3 | 4 | 0; // 0 = concept question
  prompt: string;
  kind: 'mcq' | 'num' | 'lever';
  options?: string[];
  answer: string | number;
  tol?: number;
  unit?: string;
  explain: string;
  /** lever questions: tie-line ends and the phase whose fraction is asked */
  lever?: { c1: number; c2: number; p1: string; p2: string; target: 0 | 1; W: number; tolC: number };
  /** lecture reference shown with the explanation */
  ref?: string;
  /** concept index, for adaptive selection */
  id?: number;
  /** state shown on the chart while answering */
  at?: { sys: SystemId; C: number; T: number };
}

const fmt = (x: number, sys: SystemId) => (sys === 'FeC' ? x.toFixed(2) : x.toFixed(1));

function pick<T>(arr: T[], r: () => number): T {
  return arr[Math.floor(r() * arr.length) % arr.length];
}

function shuffle<T>(arr: T[], r: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const FIELDS: Record<SystemId, string[]> = {
  CuNi: ['L', 'L + α', 'α'],
  PbSn: ['L', 'L + α', 'L + β', 'α', 'β', 'α + β'],
  FeC: ['L', 'L + γ', 'L + Fe₃C', 'γ', 'α + γ', 'γ + Fe₃C', 'α', 'α + Fe₃C'],
  CuAg: ['L', 'L + α', 'L + β', 'α', 'β', 'α + β'],
  CuZn: ['L', 'L + α', 'L + β', 'α', 'α + β', 'β', 'β + γ', 'γ', 'γ + ε'],
  MgPb: ['L', 'L + γ', 'L + Mg₂Pb', 'γ + Mg₂Pb', 'Mg₂Pb', 'L + α', 'Mg₂Pb + α', 'α'],
};

export function samplePoint(sys: SystemId, r: () => number, twoPhase: boolean, C?: number): { C: number; T: number } {
  const d = SYSTEMS[sys];
  for (let k = 0; k < 60; k++) {
    const c = C ?? (sys === 'FeC' ? 0.1 + r() * 2.2 : 2 + r() * (d.cMax - 4));
    const tt = d.tMin + r() * (d.tMax - d.tMin);
    const s = d.classify(c, tt);
    if (!twoPhase || s.phases.length === 2) return { C: Math.round(c * (sys === 'FeC' ? 100 : 1)) / (sys === 'FeC' ? 100 : 1), T: Math.round(tt / 5) * 5 };
  }
  return { C: C ?? d.cMax / 3, T: (d.tMin + d.tMax) / 2 };
}

/** Interactive Rule 2 + Rule 3: the student marks both tie-line ends on the chart, then sets W. */
export function leverQuestion(sys: SystemId, r: () => number, C?: number): Question {
  const d = SYSTEMS[sys];
  const pt = samplePoint(sys, r, true, C);
  const s = d.classify(pt.C, pt.T);
  if (s.phases.length < 2) return phaseQuestion(sys, 1, r, C);
  const [a, b] = s.phases;
  const lo = a.C <= b.C ? a : b;
  const hi = lo === a ? b : a;
  const target = (r() < 0.5 ? 0 : 1) as 0 | 1;
  const tp = target === 0 ? lo : hi;
  const where = { sys: sysTitle(sys), c: fmt(pt.C, sys), b: d.B, T: pt.T };
  return {
    level: 3,
    kind: 'lever',
    prompt: t('q.tpl.lever', { ...where, f: s.field, p: tp.name }),
    answer: Math.round(tp.W * 1000) / 1000,
    tol: 0.05,
    lever: { c1: lo.C, c2: hi.C, p1: lo.name, p2: hi.name, target, W: tp.W, tolC: sys === 'FeC' ? 0.06 : 1.5 },
    explain: t('q.x.lever', { T: pt.T, p1: lo.name, c1: fmt(lo.C, sys), p2: hi.name, c2: fmt(hi.C, sys), b: d.B, p: tp.name, c0: fmt(pt.C, sys), w: tp.W.toFixed(2) }),
    ref: t('ref.lever'),
    at: { sys, C: pt.C, T: pt.T },
  };
}

/** grade a lever answer: both ends near the true tie line and W within tolerance */
export function checkLever(q: Question, c1: number, c2: number, W: number): { ends: boolean; frac: boolean } {
  const L = q.lever!;
  const [a, b] = c1 <= c2 ? [c1, c2] : [c2, c1];
  const ends = Math.abs(a - L.c1) <= L.tolC && Math.abs(b - L.c2) <= L.tolC;
  return { ends, frac: Math.abs(W - L.W) <= (q.tol ?? 0.05) };
}

export function phaseQuestion(sys: SystemId, level: 1 | 2 | 3 | 4, r: () => number, C?: number): Question {
  const d = SYSTEMS[sys];
  if (level === 4) {
    const s2: SystemId = sys === 'CuNi' ? 'PbSn' : sys;
    const m: Material = newMaterial(s2 === 'FeC' ? 'Fe' : 'Pb');
    m.sys = s2;
    m.C = s2 === 'FeC' ? pick([0.2, 0.3, 0.4, 0.5, 0.6, 1.0, 1.2, 1.4], r) : pick([25, 30, 40, 50, 70, 80], r);
    m.T = s2 === 'FeC' ? 600 : 100;
    const p = constituents(m)[0];
    return {
      level,
      kind: 'num',
      prompt: t('q.tpl.micro', { sys: sysTitle(s2), c: fmt(m.C, s2), b: SYSTEMS[s2].B, T: m.T, mc: t(p.name) }),
      answer: Math.round(p.f * 1000) / 1000,
      tol: 0.03,
      explain: microExplain(s2, m.C, p.f),
      ref: t(s2 === 'FeC' ? 'ref.steel' : 'ref.eutectic'),
      at: { sys: s2, C: m.C, T: m.T },
    };
  }
  const pt = samplePoint(sys, r, level >= 2, C);
  const s = d.classify(pt.C, pt.T);
  const at = { sys, C: pt.C, T: pt.T };
  const where = { sys: sysTitle(sys), c: fmt(pt.C, sys), b: d.B, T: pt.T };
  if (level === 1 || s.phases.length < 2) {
    const opts = shuffle([s.field, ...shuffle(FIELDS[sys].filter((f) => f !== s.field), r).slice(0, 3)], r);
    return { level: 1, kind: 'mcq', prompt: t('q.tpl.field', where), options: opts, answer: s.field, explain: t('q.x.field', { f: s.field }), ref: t('ref.rule1'), at };
  }
  const [p1, p2] = s.phases;
  if (level === 2) {
    const target = r() < 0.5 ? p1 : p2;
    return {
      level, kind: 'num',
      prompt: t('q.tpl.comp', { ...where, f: s.field, p: target.name }),
      answer: Math.round(target.C * 100) / 100,
      tol: sys === 'FeC' ? 0.06 : 2,
      unit: `wt% ${d.B}`,
      explain: t('q.x.comp', { T: pt.T, p1: p1.name, c1: fmt(p1.C, sys), p2: p2.name, c2: fmt(p2.C, sys), b: d.B }),
      ref: t('ref.rule2'),
      at,
    };
  }
  const target = r() < 0.5 ? p1 : p2;
  const other = target === p1 ? p2 : p1;
  return {
    level: 3, kind: 'num',
    prompt: t('q.tpl.frac', { ...where, f: s.field, p: target.name }),
    answer: Math.round(target.W * 1000) / 1000,
    tol: 0.03,
    explain: t('q.x.frac', { p: target.name, o: other.name, c0: fmt(pt.C, sys), co: fmt(other.C, sys), ct: fmt(target.C, sys), w: target.W.toFixed(2) }),
    ref: t('ref.lever'),
    at,
  };
}

function microExplain(sys: SystemId, C: number, f: number): string {
  const v = { c: C, f: f.toFixed(2) };
  if (sys === 'FeC') return C < 0.76 ? t('q.x.hypoeutectoid', v) : t('q.x.hypereutectoid', v);
  return C < 61.9 ? t('q.x.hypoeutectic', v) : t('q.x.hypereutectic', v);
}

/** difficulty tier (1 definitions, 2 reading diagrams and reactions, 3 calculation and reasoning) of each concept question */
export const CONCEPT_TIER = [1,2,1,2,2,2,2,1,1,1,2,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,3,3,3,3,3,3,3,3,3,3,3];
export const CONCEPT_COUNT = CONCEPT_TIER.length;

/** concept question i; option o0 in the dictionary is always the correct one */
export function concept(i: number, r: () => number): Question {
  const opts = [0, 1, 2, 3].map((o) => t(`q.c${i}.o${o}`));
  return { level: 0, kind: 'mcq', prompt: t(`q.c${i}.q`), options: shuffle(opts, r), answer: opts[0], explain: t(`q.c${i}.x`), ref: t(`q.c${i}.ref`), id: i };
}

// ---------------------------------------------------------------- adaptive difficulty
// A running skill estimate (1–3) per player: right answers push it up, wrong ones down more strongly,
// so a struggling student gets easier questions quickly. Recently asked concepts are avoided.
export interface Learner { flags: Record<string, unknown> }
export function skill(s: Learner): number {
  return (s.flags.qSkill as number) ?? 1.5;
}
export function recordAnswer(s: Learner, q: Question, ok: boolean) {
  const k = skill(s);
  const w = q.level === 0 ? CONCEPT_TIER[q.id ?? 0] : q.level >= 3 ? 3 : q.level;
  // harder questions move the estimate more when answered right, easier ones more when missed
  const next = ok ? k + 0.12 * w : k - 0.4 / w;
  s.flags.qSkill = Math.max(1, Math.min(3, next));
  const st = (s.flags.qStats as Record<string, [number, number]>) ?? {};
  const key = q.level === 0 ? `c${q.id}` : `L${q.level}`;
  const [a, n] = st[key] ?? [0, 0];
  st[key] = [a + (ok ? 1 : 0), n + 1];
  s.flags.qStats = st;
}
export function adaptiveConcept(s: Learner, r: () => number): Question {
  const k = skill(s);
  const tier = Math.max(1, Math.min(3, Math.round(k + (r() - 0.5) * 0.8)));
  const seen = ((s.flags.qSeen as number[]) ?? []).slice(-20);
  let pool = CONCEPT_TIER.map((x, i) => [x, i]).filter(([x, i]) => x === tier && !seen.includes(i)).map(([, i]) => i);
  if (!pool.length) pool = CONCEPT_TIER.map((_, i) => i).filter((i) => !seen.includes(i));
  if (!pool.length) pool = CONCEPT_TIER.map((_, i) => i);
  const i = pool[Math.floor(r() * pool.length) % pool.length];
  s.flags.qSeen = [...seen, i];
  return concept(i, r);
}
/** a phase-diagram question whose level follows the learner's skill, capped by unlocked abilities */
export function adaptiveLevel(s: Learner, maxLevel: 1 | 2 | 3 | 4, r: () => number): 1 | 2 | 3 | 4 {
  const k = skill(s);
  const want = Math.round(k + 0.5 + (r() - 0.5));
  return Math.max(1, Math.min(maxLevel, want)) as 1 | 2 | 3 | 4;
}

export function examQuestions(year: number, r: () => number, s?: Learner): Question[] {
  const syss: SystemId[] = year >= 3 ? ['CuNi', 'PbSn', 'FeC', 'CuAg', 'CuZn', 'MgPb'] : ['CuNi', 'PbSn', 'FeC'];
  const levels: (1 | 2 | 3 | 4)[] = year === 1 ? [1, 2] : year === 2 ? [2, 3] : [3, 4];
  const q = (lv: 1 | 2 | 3 | 4) => (lv === 3 && r() < 0.6 ? leverQuestion(pick(syss, r), r) : phaseQuestion(pick(syss, r), lv, r));
  return [q(levels[0]), q(levels[1]), s ? adaptiveConcept(s, r) : concept(Math.floor(r() * CONCEPT_COUNT), r)];
}

export function checkAnswer(q: Question, given: string): boolean {
  if (q.kind === 'mcq') return given === q.answer;
  const x = parseFloat(given);
  if (Number.isNaN(x)) return false;
  return Math.abs(x - (q.answer as number)) <= (q.tol ?? 0);
}
