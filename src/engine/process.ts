// Heat treatment on a Material: heating, cooling (furnace / air / water), holding (diffusion).
import { FEC, SYSTEMS, maxFreezingRange } from './systems';
import { Material, eqOf } from './micro';
import { t } from '../i18n/i18n';

export type CoolMode = 'furnace' | 'air' | 'water';
export const COOL_RATE: Record<CoolMode, number> = { furnace: 0, air: 0.5, water: 1 };
export const coolName = (m: CoolMode) => t(`cool.${m}`);

export function newMaterial(base: Material['base']): Material {
  return {
    sys: null, base, C: 0, T: 25, H: 1, minH: 1,
    martensite: false, bainitePending: false, bainite: false, graphite: false, finePearlite: false, coarseGrain: 0,
  };
}

function hasGamma(m: Material): boolean {
  return eqOf(m).phases.some((p) => p.name === 'γ');
}

export function heat(m: Material, target: number): string[] {
  const notes: string[] = [];
  m.T = Math.max(m.T, target);
  const eq = eqOf(m);
  if (eq.field === 'L') {
    if (m.H < 1) notes.push(t('note.melt'));
    m.H = 1;
    m.martensite = m.bainite = m.bainitePending = false;
  }
  if (m.sys === 'FeC' && hasGamma(m) && (m.martensite || m.bainite)) {
    m.martensite = m.bainite = m.bainitePending = false;
    notes.push(t('note.reaus'));
  }
  return notes;
}

export function cool(m: Material, target: number, mode: CoolMode): string[] {
  const notes: string[] = [];
  const t0 = m.T;
  const t1 = Math.min(m.T, target);
  const r = COOL_RATE[mode];
  if (m.sys && r > 0) {
    const sys = SYSTEMS[m.sys];
    const tl = sys.liquidusT(m.C);
    const ts = sys.solidusT(m.C);
    const range = tl - ts;
    if (range > 1) {
      const hi = Math.min(t0, tl);
      const lo = Math.max(t1, ts);
      if (hi > lo) {
        const frac = (hi - lo) / range;
        const dS = r * frac * (range / maxFreezingRange(sys));
        m.H = Math.max(0, m.H - dS);
        m.minH = Math.min(m.minH, m.H);
        if (dS > 0.05) notes.push(t('note.coring'));
      }
    }
  }
  if (m.sys === 'FeC') {
    const wasGamma = hasGamma(m);
    if (wasGamma && t0 > FEC.TED && t1 < FEC.TED) {
      if (mode === 'water' && m.C >= 0.1 && m.C <= FEC.CGMAX) {
        if (t1 >= 250 && t1 <= 550) {
          m.bainitePending = true;
          notes.push(t('note.bainitePending'));
        } else {
          m.martensite = true;
          notes.push(t('note.martensite'));
        }
      } else {
        m.finePearlite = mode === 'air';
      }
    }
    if (m.bainitePending && t1 < 250) {
      m.bainitePending = false;
      m.martensite = true;
    }
  }
  m.T = t1;
  return notes;
}

/** Holding at the current temperature for `units` (1 = one 旬 of ordinary activity, 3 = meditation). */
export function hold(m: Material, units: number): string[] {
  const notes: string[] = [];
  if (m.bainitePending && m.T >= 250 && m.T <= 550) {
    m.bainitePending = false;
    m.bainite = true;
    notes.push(t('note.bainite'));
  }
  if (m.sys && m.H < 1) {
    const ts = SYSTEMS[m.sys].solidusT(m.C);
    if (m.T < ts) {
      const homologous = (m.T + 273) / (ts + 273);
      if (homologous > 0.6) {
        const tau = 4 * Math.exp(6 * (1 - homologous));
        const before = m.H;
        const S = (1 - m.H) * Math.exp(-units / tau);
        m.H = 1 - S;
        if (m.H - before > 0.04) notes.push(t('note.homog'));
      }
    }
  }
  if (m.T > 600) m.coarseGrain = Math.min(1, m.coarseGrain + 0.02 * units);
  return notes;
}
