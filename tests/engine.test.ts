import { describe, expect, it } from 'vitest';
import { loadFromObject } from '../src/i18n/i18n';
import { DICT } from '../src/i18n/dict';
loadFromObject(DICT);
import { SYSTEMS } from '../src/engine/systems';
import { constituents, properties } from '../src/engine/micro';
import { newMaterial, cool, heat, hold } from '../src/engine/process';

const near = (a: number, b: number, tol = 1) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);

describe('Cu–Ni (lecture Case 02)', () => {
  it('35 wt% Ni at 1250 °C: C_L = 32, C_α = 43, W_L = 0.73', () => {
    const s = SYSTEMS.CuNi.classify(35, 1250);
    expect(s.field).toBe('L + α');
    const L = s.phases.find((p) => p.name === 'L')!;
    const a = s.phases.find((p) => p.name === 'α')!;
    near(L.C, 32);
    near(a.C, 43);
    near(L.W, 0.73, 0.01);
  });
  it('Rule 1: A (1100 °C, 60 wt% Ni) is α; B (1250 °C, 35 wt% Ni) is L + α', () => {
    expect(SYSTEMS.CuNi.classify(60, 1100).field).toBe('α');
    expect(SYSTEMS.CuNi.classify(35, 1250).field).toBe('L + α');
  });
  it('70 wt% Ni: melting starts near 1345 °C and ends near 1380 °C', () => {
    near(SYSTEMS.CuNi.solidusT(70), 1345, 5);
    near(SYSTEMS.CuNi.liquidusT(70), 1380, 5);
  });
  it('Q3: α 37 wt% Ni and L 20 wt% Ni cannot be in equilibrium (not on one tie line)', () => {
    const s = SYSTEMS.CuNi.classify(30, 1200);
    if (s.tie) expect(Math.abs(s.tie[0] - 20) < 1 && Math.abs(s.tie[1] - 37) < 1).toBe(false);
  });
});

describe('Pb–Sn (lecture Case 03, EX 11.2)', () => {
  it('40Sn-60Pb at 150 °C: α 11, β 99 wt% Sn; W_α ≈ 0.67', () => {
    const s = SYSTEMS.PbSn.classify(40, 150);
    expect(s.field).toBe('α + β');
    near(s.phases[0].C, 11);
    near(s.phases[1].C, 99);
    near(s.phases[0].W, 0.67, 0.01);
  });
  it('40Sn-60Pb at 220 °C: α 17, L 46 wt% Sn; W_α ≈ 0.21', () => {
    const s = SYSTEMS.PbSn.classify(40, 220);
    expect(s.field).toBe('L + α');
    const a = s.phases.find((p) => p.name === 'α')!;
    const L = s.phases.find((p) => p.name === 'L')!;
    near(a.C, 17);
    near(L.C, 46);
    near(a.W, 0.21, 0.01);
  });
  it('eutectic composition melts at 183 °C', () => {
    expect(SYSTEMS.PbSn.solidusT(61.9)).toBe(183);
    near(SYSTEMS.PbSn.liquidusT(61.9), 183, 0.5);
  });
  it('40 wt% Sn below T_E: primary α ≈ 0.50, eutectic ≈ 0.50', () => {
    const m = newMaterial('Pb');
    m.sys = 'PbSn';
    m.C = 40;
    m.T = 25;
    const c = constituents(m);
    near(c[0].f, (61.9 - 40) / (61.9 - 18.3), 0.001);
  });
});

describe('Fe–Fe₃C (lecture Case 05–06)', () => {
  it('invariant points', () => {
    expect(SYSTEMS.FeC.classify(0.76, 740).field).toBe('γ');
    expect(SYSTEMS.FeC.classify(0.76, 700).field).toBe('α + Fe₃C');
    expect(SYSTEMS.FeC.classify(0.4, 760).field).toBe('α + γ');
    expect(SYSTEMS.FeC.classify(1.2, 800).field).toBe('γ + Fe₃C');
    expect(SYSTEMS.FeC.classify(3, 1250).field).toBe('L + γ');
  });
  it('hypoeutectoid 0.40 C: proeutectoid α = (0.76−0.40)/(0.76−0.022)', () => {
    const m = newMaterial('Fe');
    m.sys = 'FeC';
    m.C = 0.4;
    m.T = 25;
    const c = constituents(m);
    near(c[0].f, 0.36 / 0.738, 0.001);
    expect(c[1].name).toBe('mc.pearlite');
  });
  it('water quench from γ gives martensite; re-austenitising clears it', () => {
    const m = newMaterial('Fe');
    m.sys = 'FeC';
    m.C = 0.6;
    heat(m, 900);
    cool(m, 25, 'water');
    expect(m.martensite).toBe(true);
    heat(m, 900);
    expect(m.martensite).toBe(false);
  });
});

describe('coring and homogenising', () => {
  it('fast cooling through L+α lowers H; holding near the solidus restores it', () => {
    const m = newMaterial('Cu');
    m.sys = 'CuNi';
    m.C = 35;
    heat(m, 1400);
    cool(m, 1100, 'water');
    expect(m.H).toBeLessThan(0.9);
    const h0 = m.H;
    hold(m, 3);
    expect(m.H).toBeGreaterThan(h0);
    expect(properties(m).ductility).toBeGreaterThan(0);
  });
  it('furnace cooling keeps H = 1', () => {
    const m = newMaterial('Cu');
    m.sys = 'CuNi';
    m.C = 35;
    heat(m, 1400);
    cool(m, 25, 'furnace');
    expect(m.H).toBe(1);
  });
  it('Cu–Ni strength peaks near 60 wt% Ni', () => {
    const at = (c: number) => {
      const m = newMaterial('Cu');
      m.sys = 'CuNi';
      m.C = c;
      return properties(m).strength;
    };
    expect(at(60)).toBeGreaterThan(at(30));
    expect(at(60)).toBeGreaterThan(at(90));
  });
});
