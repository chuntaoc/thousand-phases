// Microconstituents (primary phase, eutectic, pearlite…) and game-unit material properties.
import { FEC, PBSN, CUAG, MGPB, SYSTEMS, SystemId, EqState } from './systems';

export interface Material {
  sys: SystemId | null; // null = pure base metal, no destined partner yet
  base: 'Fe' | 'Cu' | 'Pb';
  C: number; // overall composition C0, wt% of the partner element
  T: number; // current temperature, °C
  H: number; // homogeneity 0–1 (1 − segregation index)
  minH: number; // lowest homogeneity ever reached
  martensite: boolean; // quenched from γ (non-equilibrium, Ch.10 teaser)
  bainitePending: boolean;
  bainite: boolean;
  graphite: boolean; // grey cast iron (Fe₃C decomposed)
  finePearlite: boolean; // last pass through 727 °C was air-cooled
  coarseGrain: number; // grows with long holds at high T (0–1)
}

export interface Constituent {
  /** dictionary key of the constituent name (display with t()) */
  name: string;
  /** mass fraction */
  f: number;
  /** key into the micrograph renderer */
  kind:
    | 'liquid' | 'alpha' | 'beta' | 'gamma' | 'ferrite' | 'pearlite' | 'cementite'
    | 'eutectic' | 'primaryAlpha' | 'primaryBeta' | 'proFerrite' | 'proCementite'
    | 'martensite' | 'bainite' | 'whiteIron' | 'greyIron' | 'precipitate';
}

/** Equilibrium state of a material at its current T (pure metals report one phase). */
export function eqOf(m: Material): EqState {
  if (!m.sys) {
    const tm = { Fe: 1538, Cu: 1085, Pb: 327 }[m.base];
    const solid = m.base === 'Fe' ? (m.T >= 912 ? 'γ' : 'α') : 'α';
    return m.T >= tm ? { field: 'L', phases: [{ name: 'L', C: 0, W: 1 }] } : { field: solid, phases: [{ name: solid, C: 0, W: 1 }] };
  }
  return SYSTEMS[m.sys].classify(m.C, m.T);
}

/** Microconstituents at the current state, using the lecture's lever-rule formulas. */
export function constituents(m: Material): Constituent[] {
  const eq = eqOf(m);
  if (!m.sys) {
    const p = eq.phases[0];
    return [{ name: p.name === 'L' ? 'mc.liquid' : 'mc.pure', f: 1, kind: p.name === 'L' ? 'liquid' : 'alpha' }];
  }
  const C = m.C;
  const eut = m.sys === 'PbSn' ? PBSN : m.sys === 'CuAg' ? CUAG : null;
  if (eut && m.T < eut.TE && C > eut.CA && C < eut.CB) {
    const { CE, CA, CB } = eut;
    if (Math.abs(C - CE) < 0.6) return [{ name: 'mc.eutecticFull', f: 1, kind: 'eutectic' }];
    if (C < CE) {
      const fp = (CE - C) / (CE - CA);
      return [
        { name: 'mc.primaryAlpha', f: fp, kind: 'primaryAlpha' },
        { name: 'mc.eutectic', f: 1 - fp, kind: 'eutectic' },
      ];
    }
    const fp = (C - CE) / (CB - CE);
    return [
      { name: 'mc.primaryBeta', f: fp, kind: 'primaryBeta' },
      { name: 'mc.eutectic', f: 1 - fp, kind: 'eutectic' },
    ];
  }
  if (m.sys === 'MgPb') {
    const g = MGPB;
    // two eutectics on either side of the congruent compound Mg₂Pb
    if (m.T < g.TE1 && C > g.CG && C < g.CC - 0.3) {
      if (Math.abs(C - g.CE1) < 0.3) return [{ name: 'mc.eutecticFull', f: 1, kind: 'eutectic' }];
      if (C < g.CE1) {
        const fp = (g.CE1 - C) / (g.CE1 - g.CG);
        return [{ name: 'mc.primaryGamma', f: fp, kind: 'primaryAlpha' }, { name: 'mc.eutectic', f: 1 - fp, kind: 'eutectic' }];
      }
      const fp = (C - g.CE1) / (g.CC - g.CE1);
      return [{ name: 'mc.primaryMg2Pb', f: fp, kind: 'primaryBeta' }, { name: 'mc.eutectic', f: 1 - fp, kind: 'eutectic' }];
    }
    if (m.T < g.TE2 && C > g.CC + 0.3 && C < g.CA) {
      if (Math.abs(C - g.CE2) < 0.6) return [{ name: 'mc.eutecticFull', f: 1, kind: 'eutectic' }];
      if (C < g.CE2) {
        const fp = (g.CE2 - C) / (g.CE2 - g.CC);
        return [{ name: 'mc.primaryMg2Pb', f: fp, kind: 'primaryBeta' }, { name: 'mc.eutectic', f: 1 - fp, kind: 'eutectic' }];
      }
      const fp = (C - g.CE2) / (g.CA - g.CE2);
      return [{ name: 'mc.primaryAlphaMg', f: fp, kind: 'primaryAlpha' }, { name: 'mc.eutectic', f: 1 - fp, kind: 'eutectic' }];
    }
  }
  if (m.sys === 'FeC' && m.T < FEC.TED) {
    if (m.martensite) return [{ name: 'mc.martensite', f: 1, kind: 'martensite' }];
    if (m.bainite) return [{ name: 'mc.bainite', f: 1, kind: 'bainite' }];
    const { CED, CAMAX, CFE3C, CGMAX } = FEC;
    if (C > CGMAX) {
      return m.graphite
        ? [{ name: 'mc.greyIron', f: 1, kind: 'greyIron' }]
        : [{ name: 'mc.whiteIron', f: 1, kind: 'whiteIron' }];
    }
    if (C <= CAMAX) return [{ name: 'mc.ferrite', f: 1, kind: 'ferrite' }];
    if (Math.abs(C - CED) < 0.015) return [{ name: 'mc.pearlite', f: 1, kind: 'pearlite' }];
    if (C < CED) {
      const fa = (CED - C) / (CED - CAMAX);
      return [
        { name: 'mc.proFerrite', f: fa, kind: 'proFerrite' },
        { name: 'mc.pearlite', f: 1 - fa, kind: 'pearlite' },
      ];
    }
    const fc = (C - CED) / (CFE3C - CED);
    return [
      { name: 'mc.proCementite', f: fc, kind: 'proCementite' },
      { name: 'mc.pearlite', f: 1 - fc, kind: 'pearlite' },
    ];
  }
  // otherwise the constituents are just the equilibrium phases
  return eq.phases.map((p) => ({ name: phaseName(m.sys!, p.name), f: p.W, kind: phaseKind(m.sys!, p.name) }));
}

export function phaseName(sys: SystemId, n: string): string {
  if (n === 'γ') return sys === 'FeC' ? 'ph.gamma' : sys === 'MgPb' ? 'ph.gammaPb' : 'ph.gammaCuZn';
  return { L: 'ph.L', 'α': 'ph.alpha', 'β': 'ph.beta', 'Fe₃C': 'ph.fe3c', 'ε': 'ph.eps', 'Mg₂Pb': 'ph.mg2pb' }[n] ?? n;
}

function phaseKind(sys: SystemId, n: string): Constituent['kind'] {
  if (n === 'L') return 'liquid';
  if (n === 'γ') return sys === 'MgPb' ? 'alpha' : 'gamma';
  if (n === 'Fe₃C' || n === 'Mg₂Pb') return 'cementite';
  if (n === 'ε') return 'precipitate';
  if (n === 'β') return 'beta';
  return sys === 'FeC' ? 'ferrite' : 'alpha';
}

export interface Props {
  strength: number;
  hardness: number;
  ductility: number;
  toughness: number;
  /** temperature at which melting starts (solidus), °C */
  meltStart: number;
}

type P4 = [number, number, number, number];
const BASE: Partial<Record<Constituent['kind'], P4>> = {
  ferrite: [25, 15, 90, 85],
  proFerrite: [25, 15, 90, 85],
  pearlite: [65, 55, 35, 45],
  cementite: [40, 100, 0, 5],
  proCementite: [40, 100, 0, 5],
  martensite: [95, 95, 5, 10],
  bainite: [75, 65, 30, 50],
  whiteIron: [35, 85, 2, 8],
  greyIron: [30, 30, 5, 20],
  eutectic: [30, 25, 45, 40],
  primaryAlpha: [15, 10, 80, 60],
  primaryBeta: [18, 12, 70, 55],
  beta: [18, 12, 70, 55],
  gamma: [30, 20, 85, 80],
  liquid: [0, 0, 0, 0],
};

const clamp = (x: number) => Math.max(0, Math.min(100, Math.round(x)));

export function properties(m: Material): Props {
  const meltStart = m.sys ? Math.round(SYSTEMS[m.sys].solidusT(m.C)) : { Fe: 1538, Cu: 1085, Pb: 327 }[m.base];
  const parts = constituents(m);
  let s = 0, h = 0, d = 0, t = 0;
  for (const c of parts) {
    let v: P4;
    if (c.kind === 'alpha' && (m.sys === 'CuNi' || !m.sys)) {
      // Cu–Ni solid solution: linear mix + solid-solution strengthening x(1−x),
      // calibrated so strength peaks near 60 wt% Ni and ductility is lowest mid-range.
      const x = m.sys === 'CuNi' ? m.C / 100 : 0;
      const base0 = m.base === 'Pb' ? [12, 8, 85, 60] : m.base === 'Fe' ? [25, 15, 90, 85] : [20, 15, 90, 80];
      v = [
        base0[0] + 15 * x + 75 * x * (1 - x),
        base0[1] + 10 * x + 60 * x * (1 - x),
        base0[2] - 10 * x - 60 * x * (1 - x),
        base0[3] - 10 * x * (1 - x),
      ];
    } else if (c.kind === 'alpha') {
      v = [15, 10, 80, 60];
    } else {
      v = BASE[c.kind] ?? [20, 15, 60, 50];
    }
    if (c.kind === 'pearlite' && m.finePearlite) v = [v[0] + 8, v[1] + 8, v[2] - 5, v[3]];
    s += c.f * v[0];
    h += c.f * v[1];
    d += c.f * v[2];
    t += c.f * v[3];
  }
  // coring: segregation costs ductility and toughness
  d -= 40 * (1 - m.H);
  t -= 30 * (1 - m.H);
  // network cementite in hypereutectoid steel: hard but brittle
  const net = parts.find((c) => c.kind === 'proCementite');
  if (net) t -= 250 * net.f;
  return { strength: clamp(s), hardness: clamp(h), ductility: clamp(d), toughness: clamp(t), meltStart };
}
