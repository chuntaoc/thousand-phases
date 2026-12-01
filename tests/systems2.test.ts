import { describe, it, expect } from 'vitest';
import { SYSTEMS } from '../src/engine/systems';
import { constituents, Material } from '../src/engine/micro';
import { newMaterial } from '../src/engine/process';

const f = (id: keyof typeof SYSTEMS, C: number, T: number) => SYSTEMS[id].classify(C, T).field;
const mat = (sys: Material['sys'], base: Material['base'], C: number, T = 25): Material => ({ ...newMaterial(base), sys, C, T });

describe('Cu–Ag', () => {
  it('fields', () => {
    expect(f('CuAg', 40, 1100)).toBe('L');
    expect(f('CuAg', 30, 900)).toBe('L + α');
    expect(f('CuAg', 85, 820)).toBe('L + β');
    expect(f('CuAg', 50, 600)).toBe('α + β');
    expect(f('CuAg', 3, 700)).toBe('α');
    expect(f('CuAg', 96, 700)).toBe('β');
  });
  it('eutectic microconstituents', () => {
    const c = constituents(mat('CuAg', 'Cu', 40, 600));
    expect(c[0].name).toBe('mc.primaryAlpha');
    expect(c[0].f).toBeCloseTo((71.9 - 40) / (71.9 - 8), 2);
  });
});

describe('Cu–Zn', () => {
  it('fields', () => {
    expect(f('CuZn', 30, 1050)).toBe('L');
    expect(f('CuZn', 20, 990 + 5)).toBe('L + α');
    expect(f('CuZn', 30, 600)).toBe('α');
    expect(f('CuZn', 42, 400)).toBe('α + β');
    expect(f('CuZn', 48, 600)).toBe('β');
    expect(f('CuZn', 55, 400)).toBe('β + γ');
    expect(f('CuZn', 63, 500)).toBe('γ');
    expect(f('CuZn', 75, 400)).toBe('γ + ε');
  });
  it('lever rule stays within bounds everywhere', () => {
    for (let C = 0; C <= 80; C += 2.5) for (let T = 100; T <= 1150; T += 25) {
      for (const p of SYSTEMS.CuZn.classify(C, T).phases) { expect(p.W).toBeGreaterThanOrEqual(0); expect(p.W).toBeLessThanOrEqual(1); }
    }
  });
});

describe('Pb–Mg', () => {
  it('fields', () => {
    expect(f('MgPb', 19, 300)).toBe('Mg₂Pb');
    expect(f('MgPb', 19, 560)).toBe('L');
    expect(f('MgPb', 10, 200)).toBe('γ + Mg₂Pb');
    expect(f('MgPb', 10, 400)).toBe('L + Mg₂Pb');
    expect(f('MgPb', 40, 300)).toBe('Mg₂Pb + α');
    expect(f('MgPb', 50, 480)).toBe('L + α');
    expect(f('MgPb', 95, 300)).toBe('α');
  });
  it('microconstituents beside the compound', () => {
    const c = constituents(mat('MgPb', 'Pb', 26, 300));
    expect(c.map((x) => x.name)).toEqual(['mc.primaryMg2Pb', 'mc.eutectic']);
    expect(c[0].f).toBeCloseTo((33 - 26) / (33 - 19), 2);
  });
  it('all systems: phase fractions sum to 1', () => {
    for (const id of Object.keys(SYSTEMS) as (keyof typeof SYSTEMS)[]) {
      const d = SYSTEMS[id];
      for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
        const s = d.classify((d.cMax * i) / 40, d.tMin + ((d.tMax - d.tMin) * j) / 40);
        expect(s.phases.reduce((a, p) => a + p.W, 0)).toBeCloseTo(1, 6);
      }
    }
  });
});
