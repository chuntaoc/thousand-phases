// The 50 endings (GDD §14). Systems not yet in this build are listed but locked.
import { FEC, PBSN, CUAG, MGPB, CUZN } from '../engine/systems';
import { constituents } from '../engine/micro';
import { GameState, CREDITS_TO_GRADUATE, StatKey, topStat } from './state';
import { t } from '../i18n/i18n';

export interface Ending {
  id: string;
  available: boolean;
  test?: (s: GameState) => boolean;
}

const top = (s: GameState, ...ks: StatKey[]) => ks.includes(topStat(s));
const fe = (s: GameState) => s.mat.sys === 'FeC';
const cu = (s: GameState) => s.mat.sys === 'CuNi';
const pb = (s: GameState) => s.mat.sys === 'PbSn';
const cz = (s: GameState) => s.mat.sys === 'CuZn';
const ag = (s: GameState) => s.mat.sys === 'CuAg';
const mp = (s: GameState) => s.mat.sys === 'MgPb';
const maxT = (s: GameState) => Math.max(s.mat.T, ...s.path.map((p) => p.T));
const C = (s: GameState) => s.mat.C;
const H = (s: GameState) => s.mat.H;
const nonEq = (s: GameState) => s.mat.martensite || s.mat.bainite;


export const endingName = (id: string) => t(`end.${id}.name`);
export const endingCareer = (id: string) => t(`end.${id}.career`);
export const endingHint = (id: string) => t(`end.${id}.hint`);

export const ENDINGS: Ending[] = [
  // special endings, checked first
  { id: 'X03', available: true, test: (s) => s.credits < CREDITS_TO_GRADUATE },
  { id: 'X04', available: true, test: (s) => s.newGamePlus && (s.flags.metaEndings as number) >= 30 && (s.flags.metaAlbum as number) >= 20 },
  { id: 'X02', available: true, test: (s) => s.iceWins >= 4 && s.stats.cre >= 150 },
  { id: 'X01', available: true, test: (s) => s.mat.sys === null },
  // hidden non-equilibrium endings (Ch.10 teasers)
  { id: 'F13', available: true, test: (s) => fe(s) && s.mat.martensite && C(s) >= 0.3 && C(s) <= 1.0 },
  { id: 'F14', available: true, test: (s) => fe(s) && s.mat.bainite },
  // Fe–Fe₃C
  { id: 'F01', available: true, test: (s) => fe(s) && !nonEq(s) && C(s) < 0.008 },
  { id: 'F02', available: true, test: (s) => fe(s) && !nonEq(s) && C(s) >= 0.008 && C(s) < 0.25 && top(s, 'vit') },
  { id: 'F03', available: true, test: (s) => fe(s) && !nonEq(s) && C(s) >= 0.008 && C(s) < 0.25 && top(s, 'int') },
  { id: 'F04', available: true, test: (s) => fe(s) && !nonEq(s) && C(s) >= 0.25 && C(s) < 0.6 && top(s, 'vit', 'wil') },
  { id: 'F05', available: true, test: (s) => fe(s) && !nonEq(s) && C(s) >= 0.25 && C(s) < 0.6 && top(s, 'cre', 'int') },
  { id: 'F06', available: true, test: (s) => fe(s) && !nonEq(s) && C(s) >= 0.6 && C(s) < 0.73 },
  { id: 'F08', available: true, test: (s) => fe(s) && !nonEq(s) && C(s) >= 0.73 && C(s) <= 0.79 && s.mat.finePearlite && s.stats.cha >= 120 },
  { id: 'F07', available: true, test: (s) => fe(s) && !nonEq(s) && C(s) >= 0.73 && C(s) <= 0.79 },
  { id: 'F09', available: true, test: (s) => fe(s) && !nonEq(s) && C(s) > 0.79 && C(s) <= FEC.CGMAX && top(s, 'vit') },
  { id: 'F10', available: true, test: (s) => fe(s) && !nonEq(s) && C(s) > 0.79 && C(s) <= FEC.CGMAX },
  { id: 'F12', available: true, test: (s) => fe(s) && C(s) > FEC.CGMAX && s.mat.graphite },
  { id: 'F11', available: true, test: (s) => fe(s) && C(s) > FEC.CGMAX },
  // Cu–Ni
  { id: 'N07', available: true, test: (s) => cu(s) && H(s) < 0.6 },
  { id: 'N08', available: true, test: (s) => cu(s) && s.mat.minH < 0.6 && H(s) >= 0.95 },
  { id: 'N01', available: true, test: (s) => cu(s) && C(s) >= 5 && C(s) < 18 && H(s) >= 0.9 },
  { id: 'N02', available: true, test: (s) => cu(s) && C(s) >= 18 && C(s) < 27 && H(s) >= 0.9 },
  { id: 'N03', available: true, test: (s) => cu(s) && C(s) >= 27 && C(s) < 40 && H(s) >= 0.9 },
  { id: 'N04', available: true, test: (s) => cu(s) && C(s) >= 50 && C(s) < 65 && H(s) >= 0.9 },
  { id: 'N05', available: true, test: (s) => cu(s) && C(s) >= 65 && C(s) < 85 && H(s) >= 0.9 },
  { id: 'N06', available: true, test: (s) => cu(s) && C(s) >= 85 && H(s) >= 0.9 },
  // Pb–Sn
  { id: 'S08', available: true, test: (s) => pb(s) && C(s) > PBSN.CB && (s.flags.tinCold as number) >= 2 },
  { id: 'S01', available: true, test: (s) => pb(s) && C(s) < 2 },
  { id: 'S02', available: true, test: (s) => pb(s) && C(s) >= 2 && C(s) <= PBSN.CA },
  { id: 'S03', available: true, test: (s) => pb(s) && C(s) > PBSN.CA && C(s) < 58 },
  { id: 'S04', available: true, test: (s) => pb(s) && C(s) >= 58 && C(s) <= 66 && top(s, 'cha') },
  { id: 'S05', available: true, test: (s) => pb(s) && C(s) >= 58 && C(s) <= 66 },
  { id: 'S06', available: true, test: (s) => pb(s) && C(s) > 66 && C(s) <= PBSN.CB },
  { id: 'S07', available: true, test: (s) => pb(s) && C(s) > PBSN.CB },
  // Cu–Zn
  { id: 'Z07', available: true, test: (s) => cz(s) && C(s) >= CUZN.CA1 && C(s) <= CUZN.CL1 && maxT(s) >= CUZN.TP1 },
  { id: 'Z01', available: true, test: (s) => cz(s) && C(s) < 20 },
  { id: 'Z02', available: true, test: (s) => cz(s) && C(s) < CUZN.CA1 },
  { id: 'Z03', available: true, test: (s) => cz(s) && C(s) < 46 },
  { id: 'Z04', available: true, test: (s) => cz(s) && C(s) <= 50.5 },
  { id: 'Z06', available: true, test: (s) => cz(s) && C(s) < 59 },
  { id: 'Z05', available: true, test: (s) => cz(s) && C(s) <= CUZN.CG3 },
  { id: 'Z08', available: true, test: (s) => cz(s) },
  // Cu–Ag
  { id: 'A01', available: true, test: (s) => ag(s) && C(s) <= CUAG.CA },
  { id: 'A03', available: true, test: (s) => ag(s) && C(s) >= 70 && C(s) <= 74 },
  { id: 'A04', available: true, test: (s) => ag(s) && C(s) >= CUAG.CB },
  { id: 'A02', available: true, test: (s) => ag(s) },
  // Pb–Mg
  { id: 'M04', available: true, test: (s) => mp(s) && Math.abs(C(s) - MGPB.CC) <= 0.6 && maxT(s) >= MGPB.TC },
  { id: 'M02', available: true, test: (s) => mp(s) && Math.abs(C(s) - MGPB.CC) <= 0.6 },
  { id: 'M01', available: true, test: (s) => mp(s) && C(s) >= MGPB.CA },
  { id: 'M03', available: true, test: (s) => mp(s) },
];

export function decideEnding(s: GameState): Ending {
  for (const e of ENDINGS) if (e.available && e.test && e.test(s)) return e;
  return ENDINGS.find((e) => e.id === 'X01')!;
}

export function graduationSummary(s: GameState): string {
  const parts = constituents(s.mat).map((c) => `${t(c.name)} ${(c.f * 100).toFixed(0)}%`);
  return parts.join(', ');
}

export function materialCode(s: GameState): string {
  if (!s.mat.sys) return t('ui.pureCode', { b: s.base });
  const c = s.mat.C;
  if (s.mat.sys === 'FeC') return `Fe-${c.toFixed(2)}C`;
  if (s.mat.sys === 'CuNi') return `Cu-${c.toFixed(0)}Ni`;
  if (s.mat.sys === 'CuZn') return `Cu-${c.toFixed(0)}Zn`;
  if (s.mat.sys === 'CuAg') return `Cu-${c.toFixed(0)}Ag`;
  if (s.mat.sys === 'MgPb') return `Pb-${c.toFixed(1)}Mg`;
  return `Pb-${c.toFixed(0)}Sn`;
}
