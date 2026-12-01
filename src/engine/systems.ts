// Binary phase-diagram data and Rule 1–3 classification.
// Boundaries are piecewise-linear digitisations calibrated to the Ch.09 lecture examples
// (Callister-style diagrams). Units: composition in wt% of the second component, T in °C, P = 1 atm.
import { Curve, cAt, tAt } from './curve';
import { t } from '../i18n/i18n';

export type SystemId = 'CuNi' | 'PbSn' | 'FeC' | 'CuZn' | 'CuAg' | 'MgPb';

export interface PhaseAmt {
  /** phase symbol, e.g. 'L', 'α', 'β', 'γ', 'Fe₃C' */
  name: string;
  /** composition of this phase, wt% of the second component (Rule 2) */
  C: number;
  /** mass fraction of this phase (Rule 3, lever rule) */
  W: number;
}

export interface EqState {
  /** phase-field label, e.g. 'L + α' */
  field: string;
  phases: PhaseAmt[];
  /** tie-line ends when two phases coexist */
  tie?: [number, number];
}

export interface DrawLine {
  name: string;
  pts: Curve;
}

export interface SystemDef {
  id: SystemId;
  /** dictionary key of the title */
  title: string;
  /** solvent (left) and solute (right) symbols */
  A: string;
  B: string;
  cMax: number;
  tMin: number;
  tMax: number;
  lines: DrawLine[];
  labels: { text: string; C: number; T: number }[];
  classify(C: number, T: number): EqState;
  /** liquidus and solidus temperature at composition C (for freezing range, melting start) */
  liquidusT(C: number): number;
  solidusT(C: number): number;
}

function two(field: string, n1: string, c1: number, n2: string, c2: number, C0: number): EqState {
  // lever rule: W1 = (c2 - C0)/(c2 - c1)
  const span = c2 - c1;
  const w1 = span === 0 ? 0.5 : Math.min(1, Math.max(0, (c2 - C0) / span));
  return {
    field,
    phases: [
      { name: n1, C: c1, W: w1 },
      { name: n2, C: c2, W: 1 - w1 },
    ],
    tie: [c1, c2],
  };
}

function one(field: string, name: string, C0: number): EqState {
  return { field, phases: [{ name, C: C0, W: 1 }] };
}

// ---------------------------------------------------------------- Cu–Ni (isomorphous)
// Checks: 35 wt% Ni at 1250 °C → C_L = 32, C_α = 43, W_L = 0.73 (lecture Case 02 Clue 5–6).
// 70 wt% Ni: first liquid ≈ 1345 °C (C_L ≈ 59), fully liquid ≈ 1380 °C (last solid ≈ 79).
const cuniLiq: Curve = [
  [0, 1085], [10, 1145], [20, 1200], [24, 1220], [32, 1250], [35, 1260], [45, 1295],
  [55, 1330], [59, 1345], [65, 1362], [70, 1380], [80, 1415], [90, 1440], [100, 1455],
];
const cuniSol: Curve = [
  [0, 1085], [10, 1120], [20, 1165], [30, 1200], [36, 1220], [43, 1250], [46, 1260],
  [55, 1290], [65, 1328], [70, 1345], [79, 1380], [85, 1400], [100, 1455],
];

const CuNi: SystemDef = {
  id: 'CuNi',
  title: 'sys.CuNi',
  A: 'Cu',
  B: 'Ni',
  cMax: 100,
  tMin: 900,
  tMax: 1600,
  lines: [
    { name: 'line.liquidus', pts: cuniLiq },
    { name: 'line.solidus', pts: cuniSol },
  ],
  labels: [
    { text: 'L', C: 30, T: 1450 },
    { text: 'α', C: 60, T: 1050 },
    { text: 'L + α', C: 52, T: 1312 },
  ],
  liquidusT: (C) => tAt(cuniLiq, C),
  solidusT: (C) => tAt(cuniSol, C),
  classify(C, T) {
    const tl = tAt(cuniLiq, C);
    const ts = tAt(cuniSol, C);
    if (T >= tl) return one('L', 'L', C);
    if (T <= ts) return one('α', 'α', C);
    return two('L + α', 'L', cAt(cuniLiq, T), 'α', cAt(cuniSol, T), C);
  },
};

// ---------------------------------------------------------------- Pb–Sn (eutectic)
// Checks: eutectic 183 °C, 61.9 wt% Sn; α max 18.3, β min 97.8.
// 40Sn at 150 °C → C_α = 11, C_β = 99; at 220 °C → C_α = 17, C_L = 46 (lecture EX 11.2).
export const PBSN = { TE: 183, CE: 61.9, CA: 18.3, CB: 97.8 };
const psLiqL: Curve = [[0, 327], [20, 280], [35, 245], [46, 220], [61.9, 183]];
const psLiqR: Curve = [[61.9, 183], [80, 203], [100, 232]];
const psSolL: Curve = [[0, 327], [10, 280], [17, 220], [18.3, 183]];
const psSolR: Curve = [[97.8, 183], [100, 232]];
const psSolvL: Curve = [[2, 20], [5, 75], [11, 150], [18.3, 183]];
const psSolvR: Curve = [[99.5, 20], [99, 150], [97.8, 183]];

const PbSn: SystemDef = {
  id: 'PbSn',
  title: 'sys.PbSn',
  A: 'Pb',
  B: 'Sn',
  cMax: 100,
  tMin: 20,
  tMax: 350,
  lines: [
    { name: 'line.liquidus', pts: psLiqL },
    { name: 'line.liquidus', pts: psLiqR },
    { name: 'line.solidus', pts: psSolL },
    { name: 'line.solidus', pts: psSolR },
    { name: 'line.solvus', pts: psSolvL },
    { name: 'line.solvus', pts: psSolvR },
    { name: 'line.eutectic', pts: [[18.3, 183], [97.8, 183]] },
  ],
  labels: [
    { text: 'L', C: 50, T: 290 },
    { text: 'α', C: 6, T: 200 },
    { text: 'β', C: 99, T: 200 },
    { text: 'L + α', C: 30, T: 215 },
    { text: 'L + β', C: 80, T: 192 },
    { text: 'α + β', C: 55, T: 100 },
  ],
  liquidusT: (C) => (C <= PBSN.CE ? tAt(psLiqL, C) : tAt(psLiqR, C)),
  solidusT: (C) => {
    if (C <= PBSN.CA) return tAt(psSolL, C);
    if (C >= PBSN.CB) return tAt(psSolR, C);
    return PBSN.TE;
  },
  classify(C, T) {
    const { TE, CE, CA, CB } = PBSN;
    if (C <= CE) {
      if (T >= tAt(psLiqL, C)) return one('L', 'L', C);
    } else if (T >= tAt(psLiqR, C)) return one('L', 'L', C);

    if (T > TE) {
      if (C <= CA) {
        if (T >= tAt(psSolL, C)) return two('L + α', 'α', cAt(psSolL, T), 'L', cAt(psLiqL, T), C);
        return one('α', 'α', C);
      }
      if (C >= CB) {
        if (T >= tAt(psSolR, C)) return two('L + β', 'L', cAt(psLiqR, T), 'β', cAt(psSolR, T), C);
        return one('β', 'β', C);
      }
      if (C <= CE) return two('L + α', 'α', cAt(psSolL, T), 'L', cAt(psLiqL, T), C);
      return two('L + β', 'L', cAt(psLiqR, T), 'β', cAt(psSolR, T), C);
    }
    // at or below the eutectic isotherm
    const ca = cAt(psSolvL, T);
    const cb = cAt(psSolvR, T);
    if (C <= ca) return one('α', 'α', C);
    if (C >= cb) return one('β', 'β', C);
    return two('α + β', 'α', ca, 'β', cb, C);
  },
};

// ---------------------------------------------------------------- Fe–Fe₃C (metastable)
// Checks: eutectoid 727 °C, 0.76 wt% C; eutectic 1147 °C, 4.30 wt% C;
// max C in γ 2.14, in α 0.022; Fe₃C 6.70. The δ-iron corner is simplified away.
export const FEC = { TEUT: 1147, CEUT: 4.3, TED: 727, CED: 0.76, CGMAX: 2.14, CAMAX: 0.022, CFE3C: 6.7 };
const feA3: Curve = [[0, 912], [0.2, 860], [0.4, 810], [0.6, 760], [0.76, 727]];
const feAlphaSolv: Curve = [[0, 912], [0.022, 727]];
const feAlphaLow: Curve = [[0.005, 20], [0.022, 727]];
const feAcm: Curve = [[0.76, 727], [1.0, 800], [1.5, 950], [2.14, 1147]];
const feLiqL: Curve = [[0, 1538], [1, 1460], [2, 1385], [3, 1300], [4.3, 1147]];
const feSolG: Curve = [[0, 1538], [0.5, 1470], [1, 1410], [1.5, 1320], [2.14, 1147]];
const feLiqR: Curve = [[4.3, 1147], [6.7, 1252]];

const FeC: SystemDef = {
  id: 'FeC',
  title: 'sys.FeC',
  A: 'Fe',
  B: 'C',
  cMax: 6.7,
  tMin: 400,
  tMax: 1600,
  lines: [
    { name: 'line.liquidus', pts: feLiqL },
    { name: 'line.liquidus', pts: feLiqR },
    { name: 'line.solidus', pts: feSolG },
    { name: 'line.A3', pts: feA3 },
    { name: 'line.Acm', pts: feAcm },
    { name: 'line.solvus', pts: feAlphaSolv },
    { name: 'line.solvus', pts: feAlphaLow },
    { name: 'line.eutectic', pts: [[2.14, 1147], [6.7, 1147]] },
    { name: 'line.eutectoid', pts: [[0.022, 727], [6.7, 727]] },
  ],
  labels: [
    { text: 'L', C: 3.6, T: 1450 },
    { text: 'γ', C: 0.9, T: 1050 },
    { text: 'L + γ', C: 2.6, T: 1260 },
    { text: 'L + Fe₃C', C: 5.4, T: 1175 },
    { text: 'γ + Fe₃C', C: 3.8, T: 950 },
    { text: 'α + Fe₃C', C: 3.5, T: 550 },
    { text: 'α+γ', C: 0.28, T: 760 },
  ],
  liquidusT: (C) => (C <= FEC.CEUT ? tAt(feLiqL, C) : tAt(feLiqR, C)),
  solidusT: (C) => (C <= FEC.CGMAX ? tAt(feSolG, C) : FEC.TEUT),
  classify(C, T) {
    const f = FEC;
    if (C <= f.CEUT ? T >= tAt(feLiqL, C) : T >= tAt(feLiqR, C)) return one('L', 'L', C);
    if (T > f.TEUT) {
      if (C <= f.CGMAX && T <= tAt(feSolG, C)) {
        // solid γ, fall through to the solid-state rules below
      } else if (C <= f.CEUT) {
        return two('L + γ', 'γ', cAt(feSolG, T), 'L', cAt(feLiqL, T), C);
      } else {
        return two('L + Fe₃C', 'L', cAt(feLiqR, T), 'Fe₃C', f.CFE3C, C);
      }
    }
    if (T > f.TED) {
      if (C <= f.CED) {
        if (T >= tAt(feA3, C)) return one('γ', 'γ', C);
        if (C <= f.CAMAX && T <= tAt(feAlphaSolv, C)) return one('α', 'α', C);
        return two('α + γ', 'α', cAt(feAlphaSolv, T), 'γ', cAt(feA3, T), C);
      }
      if (C <= f.CGMAX && T >= tAt(feAcm, C)) return one('γ', 'γ', C);
      return two('γ + Fe₃C', 'γ', cAt(feAcm, T), 'Fe₃C', f.CFE3C, C);
    }
    const ca = cAt(feAlphaLow, T);
    if (C <= ca) return one('α', 'α', C);
    return two('α + Fe₃C', 'α', ca, 'Fe₃C', f.CFE3C, C);
  },
};

// ---------------------------------------------------------------- Cu–Ag (eutectic, like Pb–Sn)
// Checks: eutectic 779 °C at 71.9 wt% Ag; α max 8.0, β min 91.2 wt% Ag.
export const CUAG = { TE: 779, CE: 71.9, CA: 8.0, CB: 91.2 };
const caLiqL: Curve = [[0, 1085], [20, 1010], [40, 935], [60, 850], [71.9, 779]];
const caLiqR: Curve = [[71.9, 779], [85, 880], [100, 962]];
const caSolL: Curve = [[0, 1085], [4, 1000], [8, 779]];
const caSolR: Curve = [[91.2, 779], [100, 962]];
const caSolvL: Curve = [[0.5, 300], [4, 600], [8, 779]];
const caSolvR: Curve = [[99, 300], [95, 600], [91.2, 779]];

const CuAg: SystemDef = {
  id: 'CuAg',
  title: 'sys.CuAg',
  A: 'Cu',
  B: 'Ag',
  cMax: 100,
  tMin: 300,
  tMax: 1200,
  lines: [
    { name: 'line.liquidus', pts: caLiqL },
    { name: 'line.liquidus', pts: caLiqR },
    { name: 'line.solidus', pts: caSolL },
    { name: 'line.solidus', pts: caSolR },
    { name: 'line.solvus', pts: caSolvL },
    { name: 'line.solvus', pts: caSolvR },
    { name: 'line.eutectic', pts: [[8, 779], [91.2, 779]] },
  ],
  labels: [
    { text: 'L', C: 40, T: 1100 },
    { text: 'α', C: 2.5, T: 650 },
    { text: 'β', C: 97, T: 650 },
    { text: 'L + α', C: 30, T: 860 },
    { text: 'L + β', C: 85, T: 810 },
    { text: 'α + β', C: 50, T: 500 },
  ],
  liquidusT: (C) => (C <= CUAG.CE ? tAt(caLiqL, C) : tAt(caLiqR, C)),
  solidusT: (C) => (C <= CUAG.CA ? tAt(caSolL, C) : C >= CUAG.CB ? tAt(caSolR, C) : CUAG.TE),
  classify(C, T) {
    const { TE, CE, CA, CB } = CUAG;
    if (C <= CE ? T >= tAt(caLiqL, C) : T >= tAt(caLiqR, C)) return one('L', 'L', C);
    if (T > TE) {
      if (C <= CA) return T >= tAt(caSolL, C) ? two('L + α', 'α', cAt(caSolL, T), 'L', cAt(caLiqL, T), C) : one('α', 'α', C);
      if (C >= CB) return T >= tAt(caSolR, C) ? two('L + β', 'L', cAt(caLiqR, T), 'β', cAt(caSolR, T), C) : one('β', 'β', C);
      return C <= CE ? two('L + α', 'α', cAt(caSolL, T), 'L', cAt(caLiqL, T), C) : two('L + β', 'L', cAt(caLiqR, T), 'β', cAt(caSolR, T), C);
    }
    const ca = cAt(caSolvL, Math.max(300, T));
    const cb = cAt(caSolvR, Math.max(300, T));
    if (C <= ca) return one('α', 'α', C);
    if (C >= cb) return one('β', 'β', C);
    return two('α + β', 'α', ca, 'β', cb, C);
  },
};

// ---------------------------------------------------------------- Cu–Zn (brass, simplified to 0–80 wt% Zn)
// Checks: peritectic α + L → β at 903 °C (α 32.5, β 36.8, L 37.5); β + L → γ at 835 °C (β 56.5, γ 59.1, L 59.8);
// α holds up to ~39 wt% Zn near 454 °C. The β → β′ ordering and δ / ε peritectics above 70 wt% are simplified.
export const CUZN = { TP1: 903, CA1: 32.5, CB1: 36.8, CL1: 37.5, TP2: 835, CB2: 56.5, CG2: 59.1, CL2: 59.8, CG3: 67, CE3: 78, TS3: 700 };
const czLiq: Curve = [[0, 1085], [10, 1045], [20, 1000], [30, 940], [37.5, 903], [45, 880], [52, 858], [59.8, 835], [67, 800], [80, 700]];
const czSolA: Curve = [[0, 1085], [10, 1040], [20, 990], [32.5, 903]];
const czSolvA: Curve = [[32.5, 903], [36, 800], [38.5, 600], [39, 454], [36, 250], [35, 100]];
const czBetaL: Curve = [[36.8, 903], [39.5, 800], [44, 600], [46, 454], [47, 250], [47.5, 100]];
const czBetaR: Curve = [[56.5, 835], [55, 750], [51.5, 600], [50.5, 454], [50, 100]];
const czSolB: Curve = [[36.8, 903], [56.5, 835]];
const czGamL: Curve = [[59.1, 835], [59.5, 700], [60, 454], [60.5, 100]];

const CuZn: SystemDef = {
  id: 'CuZn',
  title: 'sys.CuZn',
  A: 'Cu',
  B: 'Zn',
  cMax: 80,
  tMin: 100,
  tMax: 1150,
  lines: [
    { name: 'line.liquidus', pts: czLiq },
    { name: 'line.solidus', pts: czSolA },
    { name: 'line.solidus', pts: czSolB },
    { name: 'line.solidus', pts: [[59.1, 835], [CUZN.CG3, 780], [80, 700]] },
    { name: 'line.solvus', pts: czSolvA },
    { name: 'line.solvus', pts: czBetaL },
    { name: 'line.solvus', pts: czBetaR },
    { name: 'line.solvus', pts: czGamL },
    { name: 'line.solvus', pts: [[CUZN.CG3, 780], [CUZN.CG3, 100]] },
    { name: 'line.peritectic', pts: [[32.5, 903], [37.5, 903]] },
    { name: 'line.peritectic', pts: [[56.5, 835], [59.8, 835]] },
  ],
  labels: [
    { text: 'L', C: 50, T: 1050 },
    { text: 'α', C: 15, T: 600 },
    { text: 'α+β', C: 41.5, T: 420 },
    { text: 'β', C: 48.5, T: 650 },
    { text: 'β+γ', C: 55.3, T: 380 },
    { text: 'γ', C: 63.5, T: 550 },
    { text: 'γ+ε', C: 74, T: 450 },
  ],
  liquidusT: (C) => tAt(czLiq, C),
  solidusT: (C) => {
    if (C <= CUZN.CA1) return tAt(czSolA, C);
    if (C <= CUZN.CL1) return CUZN.TP1;
    if (C <= CUZN.CB2) return tAt(czSolB, C);
    if (C <= CUZN.CL2) return CUZN.TP2;
    return C <= CUZN.CG3 ? 835 - (C - 59.8) * 7.6 : 780 - (C - 67) * 6.2;
  },
  classify(C, T) {
    const z = CUZN;
    const liq = tAt(czLiq, C);
    if (T >= liq) return one('L', 'L', C);
    const sol = this.solidusT(C);
    if (T > sol) {
      // two-phase L + solid: pick the solid that freezes from this liquid
      if (T >= z.TP1 && C <= z.CL1) return two('L + α', 'α', cAt(czSolA, T), 'L', cAt(czLiq, T), C);
      if (T >= z.TP2 && C <= z.CL2) return two('L + β', 'β', cAt(czSolB, T), 'L', cAt(czLiq, T), C);
      return two('L + γ', 'γ', C <= z.CG3 ? 59.1 + (835 - T) / 7.6 : z.CG3, 'L', cAt(czLiq, T), C);
    }
    const aMax = cAt(czSolvA, Math.max(100, T));
    if (C <= aMax) return one('α', 'α', C);
    const bL = cAt(czBetaL, Math.max(100, T));
    if (C < bL) return two('α + β', 'α', aMax, 'β', bL, C);
    const bR = cAt(czBetaR, Math.max(100, Math.min(835, T)));
    if (C <= bR) return one('β', 'β', C);
    const gL = cAt(czGamL, Math.max(100, Math.min(835, T)));
    if (C < gL) return two('β + γ', 'β', bR, 'γ', gL, C);
    if (C <= z.CG3) return one('γ', 'γ', C);
    return two('γ + ε', 'γ', z.CG3, 'ε', z.CE3, C);
  },
};

// ---------------------------------------------------------------- Pb–Mg (axis: wt% Mg; intermetallic Mg₂Pb)
// Checks: Mg₂Pb at 19.0 wt% Mg melts congruently at 550 °C; eutectics at 250 °C (≈3 wt% Mg, Pb side)
// and 466 °C (≈33 wt% Mg, Mg side); α (Mg) holds up to ≈59 wt% Mg at 466 °C (Callister's 41 wt% Pb).
export const MGPB = { CC: 19, TC: 550, TE1: 250, CE1: 3, CG: 0.5, TE2: 466, CE2: 33, CA: 59 };
const mpLiq1: Curve = [[0, 327], [3, 250]];
const mpLiq2: Curve = [[3, 250], [8, 360], [12, 450], [16, 520], [19, 550]];
const mpLiq3: Curve = [[19, 550], [25, 525], [33, 466]];
const mpLiq4: Curve = [[33, 466], [45, 525], [60, 575], [80, 620], [100, 650]];
const mpSolA: Curve = [[59, 466], [80, 590], [100, 650]];
const mpSolvA: Curve = [[59, 466], [70, 360], [85, 200], [90, 100]];

const MgPb: SystemDef = {
  id: 'MgPb',
  title: 'sys.MgPb',
  A: 'Pb',
  B: 'Mg',
  cMax: 100,
  tMin: 100,
  tMax: 700,
  lines: [
    { name: 'line.liquidus', pts: mpLiq1 },
    { name: 'line.liquidus', pts: mpLiq2 },
    { name: 'line.liquidus', pts: mpLiq3 },
    { name: 'line.liquidus', pts: mpLiq4 },
    { name: 'line.solidus', pts: mpSolA },
    { name: 'line.solvus', pts: mpSolvA },
    { name: 'line.compound', pts: [[19, 100], [19, 550]] },
    { name: 'line.eutectic', pts: [[0.5, 250], [19, 250]] },
    { name: 'line.eutectic', pts: [[19, 466], [59, 466]] },
  ],
  labels: [
    { text: 'L', C: 50, T: 640 },
    { text: 'Mg₂Pb', C: 19, T: 590 },
    { text: 'γ+Mg₂Pb', C: 10, T: 180 },
    { text: 'L+Mg₂Pb', C: 25, T: 490 },
    { text: 'Mg₂Pb+α', C: 40, T: 300 },
    { text: 'L+α', C: 55, T: 520 },
    { text: 'α', C: 92, T: 400 },
  ],
  liquidusT: (C) => (C <= 3 ? tAt(mpLiq1, C) : C <= 19 ? tAt(mpLiq2, C) : C <= 33 ? tAt(mpLiq3, C) : tAt(mpLiq4, C)),
  solidusT: (C) => {
    if (C <= MGPB.CG) return 327 - C * 150;
    if (C < MGPB.CC - 0.3) return MGPB.TE1;
    if (C <= MGPB.CC + 0.3) return MGPB.TC;
    if (C < MGPB.CA) return MGPB.TE2;
    return tAt(mpSolA, C);
  },
  classify(C, T) {
    const g = MGPB;
    if (T >= this.liquidusT(C)) return one('L', 'L', C);
    if (Math.abs(C - g.CC) <= 0.3) return one('Mg₂Pb', 'Mg₂Pb', C);
    if (C < g.CC) {
      if (T > g.TE1) {
        if (C <= g.CE1) return C <= g.CG && T < 327 - C * 150 ? one('γ', 'γ', C) : two('L + γ', 'γ', g.CG, 'L', cAt(mpLiq1, T), C);
        return two('L + Mg₂Pb', 'L', cAt(mpLiq2, T), 'Mg₂Pb', g.CC, C);
      }
      if (C <= g.CG) return one('γ', 'γ', C);
      return two('γ + Mg₂Pb', 'γ', g.CG, 'Mg₂Pb', g.CC, C);
    }
    if (T > g.TE2) {
      if (C <= g.CE2) return two('L + Mg₂Pb', 'Mg₂Pb', g.CC, 'L', cAt(mpLiq3, T), C);
      if (C >= g.CA && T <= tAt(mpSolA, C)) return one('α', 'α', C);
      return two('L + α', 'L', cAt(mpLiq4, T), 'α', cAt(mpSolA, T), C);
    }
    const ca = cAt(mpSolvA, Math.max(100, T));
    if (C >= ca) return one('α', 'α', C);
    return two('Mg₂Pb + α', 'Mg₂Pb', g.CC, 'α', ca, C);
  },
};

export const SYSTEMS: Record<SystemId, SystemDef> = { CuNi, PbSn, FeC, CuZn, CuAg, MgPb };
export const sysTitle = (id: SystemId) => t(SYSTEMS[id].title);

/** Largest freezing range of a system, used to normalise segregation (coring). */
export function maxFreezingRange(sys: SystemDef): number {
  let m = 1;
  for (let i = 0; i <= 200; i++) {
    const C = (sys.cMax * i) / 200;
    m = Math.max(m, sys.liquidusT(C) - sys.solidusT(C));
  }
  return m;
}
