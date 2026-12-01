import { describe, expect, it, vi } from 'vitest';
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
vi.stubGlobal('navigator', { userAgent: 'test', sendBeacon: () => true });
vi.stubGlobal('window', { addEventListener: () => undefined, innerWidth: 1, innerHeight: 1 });
const { newGame, CREDITS_TO_GRADUATE } = await import('../src/game/state');
const { decideEnding, ENDINGS } = await import('../src/game/endings');
const { ADD_STEP } = await import('../src/game/game');

function grad(base: 'Cu' | 'Pb', sys: 'CuZn' | 'CuAg' | 'MgPb', crystals: number, meltedTo = 0) {
  const s = newGame({ name: 'x', nick: '', gender: 'f', charId: 'f1', birthM: 1, birthD: 1, base });
  s.credits = CREDITS_TO_GRADUATE + 10;
  s.mat.sys = sys;
  s.mat.C = crystals * ADD_STEP[sys];
  s.path = [{ C: s.mat.C, T: meltedTo || 25, mode: 'furnace' }];
  return decideEnding(s).id;
}

describe('new-system endings are reachable with whole crystals', () => {
  it('Cu–Zn', () => {
    expect(grad('Cu', 'CuZn', 2)).toBe('Z01');
    expect(grad('Cu', 'CuZn', 6)).toBe('Z02');
    expect(grad('Cu', 'CuZn', 7)).toBe('Z03');
    expect(grad('Cu', 'CuZn', 7, 1000)).toBe('Z07');
    expect(grad('Cu', 'CuZn', 8)).toBe('Z03');
    expect(grad('Cu', 'CuZn', 10)).toBe('Z04');
    expect(grad('Cu', 'CuZn', 11)).toBe('Z06');
    expect(grad('Cu', 'CuZn', 12)).toBe('Z05');
    expect(grad('Cu', 'CuZn', 14)).toBe('Z08');
  });
  it('Cu–Ag', () => {
    expect(grad('Cu', 'CuAg', 1)).toBe('A01');
    expect(grad('Cu', 'CuAg', 8)).toBe('A02');
    expect(grad('Cu', 'CuAg', 14)).toBe('A03');
    expect(grad('Cu', 'CuAg', 19)).toBe('A04');
  });
  it('Pb–Mg', () => {
    expect(grad('Pb', 'MgPb', 5)).toBe('M02');
    expect(grad('Pb', 'MgPb', 5, 600)).toBe('M04');
    expect(grad('Pb', 'MgPb', 3)).toBe('M03');
    expect(grad('Pb', 'MgPb', 16)).toBe('M01');
  });
  it('all 50 endings are available', () => {
    expect(ENDINGS.length).toBe(50);
    expect(ENDINGS.every((e) => e.available)).toBe(true);
  });
});
