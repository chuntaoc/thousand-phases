// Game state, calendar, character creation tables.
import { Material } from '../engine/micro';
import { newMaterial } from '../engine/process';
import { SystemId } from '../engine/systems';
import { t } from '../i18n/i18n';

export type StatKey = 'int' | 'vit' | 'cha' | 'wil' | 'soc' | 'cre';
export const statName = (k: StatKey) => t(`stat.${k}`);
export const STAT_KEYS: StatKey[] = ['int', 'vit', 'cha', 'wil', 'soc', 'cre'];

export type ElemId = 'C' | 'Ni' | 'Sn' | 'Zn' | 'Ag' | 'Mg';
export type Base = Material['base'];

export interface Partner {
  id: ElemId;
  base: Base;
  sys: SystemId;
  structure: string;
  radius: number;
  en: number;
  /** colour used for the placeholder portrait */
  hue: number;
  available: boolean;
}

// radii (nm) and electronegativities as in the lecture / textbook tables (GDD §8.2)
export const BASE_INFO: Record<Base, { structure: string; radius: number; en: number; tm: number }> = {
  Fe: { structure: 'BCC', radius: 0.1241, en: 1.8, tm: 1538 },
  Cu: { structure: 'FCC', radius: 0.1278, en: 1.8, tm: 1085 },
  Pb: { structure: 'FCC', radius: 0.175, en: 1.8, tm: 327 },
};
export const baseName = (b: Base) => t(`base.${b}`);

/** selectable characters (art: public/assets/img/char/<id>_y<year>.webp) */
export type CharId = 'f1' | 'f2' | 'm1' | 'm2';
export const CHARACTERS: { id: CharId; gender: 'f' | 'm'; hue: number }[] = [
  { id: 'f1', gender: 'f', hue: 210 },
  { id: 'f2', gender: 'f', hue: 350 },
  { id: 'm1', gender: 'm', hue: 5 },
  { id: 'm2', gender: 'm', hue: 45 },
];

export const PARTNERS: Partner[] = [
  { id: 'C', base: 'Fe', sys: 'FeC', structure: 'interstitial', radius: 0.071, en: 2.5, hue: 230, available: true },
  { id: 'Ni', base: 'Cu', sys: 'CuNi', structure: 'FCC', radius: 0.1246, en: 1.9, hue: 160, available: true },
  { id: 'Sn', base: 'Pb', sys: 'PbSn', structure: 'tetragonal', radius: 0.151, en: 1.8, hue: 45, available: true },
  { id: 'Zn', base: 'Cu', sys: 'CuZn', structure: 'HCP', radius: 0.1332, en: 1.6, hue: 200, available: true },
  { id: 'Ag', base: 'Cu', sys: 'CuAg', structure: 'FCC', radius: 0.1445, en: 1.9, hue: 0, available: true },
  { id: 'Mg', base: 'Pb', sys: 'MgPb', structure: 'HCP', radius: 0.16, en: 1.2, hue: 300, available: true },
];

export const partnerName = (id: ElemId) => t(`partner.${id}.name`);
export const partnerPersona = (id: ElemId) => t(`partner.${id}.persona`);

export function partnerFor(base: Base): Partner {
  return PARTNERS.find((p) => p.base === base && p.available)!;
}

/** Hume-Rothery hearts: radius < 15 %, same structure, similar EN, (valence not modelled) */
export function hrHearts(base: Base, p: Partner): { radius: boolean; structure: boolean; en: boolean } {
  const b = BASE_INFO[base];
  return {
    radius: Math.abs(p.radius - b.radius) / b.radius < 0.15,
    structure: p.structure === b.structure,
    en: Math.abs(p.en - b.en) <= 0.1,
  };
}

export const ZODIAC: { from: [number, number]; plus15: StatKey; plus8: StatKey }[] = [
  { from: [12, 22], plus15: 'int', plus8: 'vit' },
  { from: [1, 20], plus15: 'cre', plus8: 'int' },
  { from: [2, 19], plus15: 'cre', plus8: 'cha' },
  { from: [3, 21], plus15: 'vit', plus8: 'wil' },
  { from: [4, 20], plus15: 'wil', plus8: 'cha' },
  { from: [5, 21], plus15: 'soc', plus8: 'int' },
  { from: [6, 21], plus15: 'soc', plus8: 'wil' },
  { from: [7, 23], plus15: 'cha', plus8: 'vit' },
  { from: [8, 23], plus15: 'int', plus8: 'wil' },
  { from: [9, 23], plus15: 'cha', plus8: 'soc' },
  { from: [10, 23], plus15: 'wil', plus8: 'cre' },
  { from: [11, 22], plus15: 'vit', plus8: 'cre' },
];

export const zodiacName = (z: (typeof ZODIAC)[number]) => t(`zodiac.${ZODIAC.indexOf(z)}`);

export function zodiacOf(m: number, d: number) {
  // find the last sign whose start is on or before (m, d), wrapping at year end
  const key = m * 100 + d;
  let best = ZODIAC[0];
  let bestKey = -1;
  for (const z of ZODIAC) {
    const k = z.from[0] * 100 + z.from[1];
    if (k <= key && k > bestKey) {
      best = z;
      bestKey = k;
    }
  }
  if (bestKey === -1) best = ZODIAC[0]; // Jan 1-19 -> Capricorn
  if (m === 12 && d >= 22) best = ZODIAC[0];
  return best;
}

export type Guardian = ElemId | Base;
// GDD §3.2: guardian elements; `real` marks a genuine chemical link to the mineral
export const BIRTHSTONE: { elem: Guardian; real: boolean }[] = [
  { elem: 'Fe', real: true },
  { elem: 'Sn', real: false },
  { elem: 'Ni', real: false },
  { elem: 'C', real: true },
  { elem: 'Zn', real: false },
  { elem: 'Ag', real: false },
  { elem: 'Cu', real: false },
  { elem: 'Mg', real: true },
  { elem: 'Ni', real: false },
  { elem: 'Pb', real: false },
  { elem: 'Sn', real: false },
  { elem: 'Cu', real: true },
];

export const stoneName = (month: number) => t(`stone.${month}`);

/** fate draw: the guardian base metal has a 50 % chance, the others share the rest */
export function fateBase(guardian: Guardian, r: number): Base {
  const bases: Base[] = ['Fe', 'Cu', 'Pb'];
  if (bases.includes(guardian as Base)) {
    if (r < 0.5) return guardian as Base;
    const rest = bases.filter((b) => b !== guardian);
    return rest[r < 0.75 ? 0 : 1];
  }
  return bases[Math.min(2, Math.floor(r * 3))];
}

export type ClubId = 'kendo' | 'band' | 'photo' | 'volunteer';
export const CLUBS: Record<ClubId, { gain: Partial<Record<StatKey, number>> }> = {
  kendo: { gain: { vit: 3, wil: 2 } },
  band: { gain: { cha: 3, cre: 2 } },
  photo: { gain: { cre: 2, int: 2 } },
  volunteer: { gain: { soc: 3, wil: 2 } },
};
export const clubName = (c: ClubId) => t(`club.${c}.name`);
export const clubPerk = (c: ClubId) => t(`club.${c}.perk`);

export interface PathPoint {
  C: number;
  T: number;
  mode?: 'heat' | 'furnace' | 'air' | 'water' | 'add';
}

export interface GameState {
  v: 1;
  seed: number;
  name: string;
  nick: string;
  gender: 'f' | 'm';
  charId: CharId;
  birthM: number;
  birthD: number;
  base: Base;
  mat: Material;
  stats: Record<StatKey, number>;
  gold: number;
  fatigue: number;
  stress: number;
  credits: number;
  turn: number; // 0 … 137
  furnace: 1 | 2 | 3;
  bonds: Partial<Record<ElemId, number>>;
  destined: ElemId | null;
  crystals: number;
  club: ClubId | null;
  classes: number;
  prophecy: { right: number; total: number; streak: number };
  examScores: number[];
  eventsSeen: string[];
  flags: Record<string, number | boolean | string>;
  album: string[];
  path: PathPoint[];
  log: string[];
  iceWins: number;
  newGamePlus: boolean;
  ending?: string;
}

export const TOTAL_TURNS = 138; // Sep of year 1 -> Jun of year 4, three ten-day periods a month
export const CREDITS_TO_GRADUATE = 128;
export const FURNACE_MAX: Record<1 | 2 | 3, number> = { 1: 1100, 2: 1400, 3: 1700 };
export const furnaceName = (f: 1 | 2 | 3) => t(`furnace.${f}`);
export const FURNACE_COST: Record<2 | 3, number> = { 2: 600, 3: 1500 };

export function calendar(turn: number) {
  const monthIndex = Math.floor(turn / 3);
  const slot = turn % 3;
  const month = ((8 + monthIndex) % 12) + 1; // 9,10,11,12,1,…
  const year = Math.floor(monthIndex / 12) + 1;
  const termKey = month >= 9 || month <= 1 ? 'fall' : month === 2 ? 'winterbreak' : month <= 6 ? 'spring' : 'summerbreak';
  return { monthIndex, slot, month, year, termKey };
}

export function season(month: number): 'spring' | 'summer' | 'autumn' | 'winter' {
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

export function newGame(opts: {
  name: string; nick: string; gender: 'f' | 'm'; charId?: CharId; birthM: number; birthD: number; base: Base; inherit?: Partial<Record<StatKey, number>>; ngp?: boolean;
}): GameState {
  const z = zodiacOf(opts.birthM, opts.birthD);
  const stats = { int: 20, vit: 20, cha: 20, wil: 20, soc: 20, cre: 20 } as Record<StatKey, number>;
  stats[z.plus15] += 15;
  stats[z.plus8] += 8;
  if (opts.inherit) for (const k of STAT_KEYS) stats[k] += opts.inherit[k] ?? 0;
  const guardian = BIRTHSTONE[opts.birthM - 1].elem;
  const bonds: Partial<Record<ElemId, number>> = {};
  if (PARTNERS.some((p) => p.id === guardian)) bonds[guardian as ElemId] = 10;
  const mat = newMaterial(opts.base);
  return {
    v: 1,
    seed: Math.floor(Math.random() * 2 ** 31),
    name: opts.name,
    nick: opts.nick,
    gender: opts.gender,
    charId: opts.charId ?? (opts.gender === 'f' ? 'f1' : 'm1'),
    birthM: opts.birthM,
    birthD: opts.birthD,
    base: opts.base,
    mat,
    stats,
    gold: 500,
    fatigue: 0,
    stress: 10,
    credits: 0,
    turn: 0,
    furnace: 1,
    bonds,
    destined: null,
    crystals: 0,
    club: null,
    classes: 0,
    prophecy: { right: 0, total: 0, streak: 0 },
    examScores: [],
    eventsSeen: [],
    flags: {},
    album: [],
    path: [{ C: 0, T: 25 }],
    log: [],
    iceWins: 0,
    newGamePlus: !!opts.ngp,
  };
}

/** deterministic per-turn RNG so a reload does not reroll events */
export function rng(s: GameState, salt = 0): () => number {
  let x = (s.seed ^ (s.turn * 2654435761) ^ (salt * 40503)) >>> 0;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}

export function addStat(s: GameState, k: StatKey, v: number) {
  s.stats[k] = Math.max(0, Math.min(200, s.stats[k] + v));
}

export function topStat(s: GameState): StatKey {
  return STAT_KEYS.reduce((a, b) => (s.stats[b] > s.stats[a] ? b : a));
}
