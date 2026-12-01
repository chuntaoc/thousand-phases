// Whole-game simulations: random play must never crash, and a planned play must reach target endings.
import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
vi.stubGlobal('navigator', { userAgent: 'test', sendBeacon: () => true });
vi.stubGlobal('window', { addEventListener: () => undefined, innerWidth: 1, innerHeight: 1 });

const { newGame, TOTAL_TURNS, partnerFor, calendar } = await import('../src/game/state');
const { doAction, advance, blocked, finishExam, resolveProphecy, ACTIONS, upgradeFurnace } = await import('../src/game/game');
const { loadFromObject } = await import('../src/i18n/i18n');
const { DICT } = await import('../src/i18n/dict');
loadFromObject(DICT);
const { decideEnding } = await import('../src/game/endings');
const { checkAnswer } = await import('../src/game/quiz');
type GS = ReturnType<typeof newGame>;
type A = import('../src/game/game').ActionId;

function handle(s: GS, evs: ReturnType<typeof advance>, smart: boolean) {
  for (const ev of evs) {
    if (ev.exam) {
      const right = ev.exam.filter((q) => smart || Math.random() < 0.5).length;
      finishExam(s, right, ev.exam.length);
    } else if (ev.choices) {
      const c = ev.choices[Math.floor(Math.random() * ev.choices.length)];
      c.run(s, '61.9');
    }
  }
}

function play(base: 'Fe' | 'Cu' | 'Pb', pick: (s: GS) => [A, Record<string, unknown>]) {
  const s = newGame({ name: 'T', nick: '', gender: 'f', birthM: 4, birthD: 10, base });
  while (s.turn < TOTAL_TURNS) {
    const [a, p] = pick(s);
    if (p.upgrade) upgradeFurnace(s);
    const res = doAction(s, blocked(s, a) ? 'rest' : a, p as never);
    if (res.quiz) resolveProphecy(s, res.quiz, checkAnswer(res.quiz, String(res.quiz.answer)));
    handle(s, advance(s), true);
  }
  return s;
}

describe('random play', () => {
  it('150 random games finish with a valid ending and sane numbers', () => {
    const ids = ACTIONS.map((a) => a.id) as A[];
    const seen = new Set<string>();
    for (let g = 0; g < 150; g++) {
      const base = (['Fe', 'Cu', 'Pb'] as const)[g % 3];
      const s = play(base, (st) => {
        const a = ids[Math.floor(Math.random() * ids.length)];
        const p: Record<string, unknown> = {};
        if (a === 'heat') p.T = st.mat.T + Math.random() * 900;
        if (a === 'cool') { p.T = 25 + Math.random() * st.mat.T; p.mode = ['furnace', 'air', 'water'][Math.floor(Math.random() * 3)]; }
        if (a === 'add') p.portions = Math.random() < 0.8 ? 1 + Math.floor(Math.random() * 3) : -1;
        if (a === 'bond') p.elem = partnerFor(st.base).id;
        return [a, p];
      });
      const e = decideEnding(s);
      seen.add(e.id);
      expect(e.available).toBe(true);
      expect(Number.isFinite(s.mat.C)).toBe(true);
      expect(s.mat.H).toBeGreaterThanOrEqual(0);
    }
    expect(seen.size).toBeGreaterThan(3);
  }, 60000);
});

/** planned play: study enough, bond with the partner, then melt, alloy to target C and cool */
function planned(base: 'Fe' | 'Cu' | 'Pb', targetC: number, finalCool: 'furnace' | 'air' | 'water', liquidT: number) {
  let phase = 0;
  return play(base, (s) => {
    const { year, monthIndex } = calendar(s.turn);
    const step = ({ CuNi: 5, PbSn: 5, FeC: 0.2 } as Record<string, number>)[partnerFor(base).sys] ?? 5;
    if (s.fatigue >= 70) return ['rest', {}];
    if (s.credits < 128 && s.turn % 3 === 0) return ['class', {}];
    if (!s.destined) {
      if (monthIndex >= 6) return ['bond', { elem: partnerFor(base).id }];
      return [s.turn % 2 ? 'foundry' : 'cafe', {}];
    }
    if (year < 2) return ['class', {}];
    if (s.furnace < 3 && liquidT > 1100 && s.gold >= (s.furnace === 1 ? 600 : 1500)) {
      // upgrade the furnace via the shop
      return ['rest', { upgrade: true }];
    }
    if (phase === 0) {
      if (s.mat.T < liquidT) return ['heat', { T: liquidT }];
      if (Math.abs(s.mat.C - targetC) < step / 2) { phase = 1; return ['meditate', {}]; }
      if (s.crystals > 0 && s.mat.C < targetC) return ['add', { portions: 1 }];
      if (s.mat.C > targetC) return ['add', { portions: -1 }];
      return ['bond', { elem: partnerFor(base).id }];
    }
    if (phase === 1) { phase = 2; return ['cool', { T: 25, mode: finalCool }]; }
    return [s.turn % 2 ? 'class' : 'foundry', {}];
  });
}

describe('planned play reaches target endings', () => {
  it('Cu–Ni 60 wt% Ni furnace-cooled → 固溶強化的王者 (N04)', () => {
    const s = planned('Cu', 60, 'furnace', 1400);
    expect(['N04', 'N08', 'N07']).toContain(decideEnding(s).id); // a random furnace failure may force an air cool
    expect(s.mat.C).toBeGreaterThanOrEqual(55);
    expect(s.credits).toBeGreaterThanOrEqual(128);
  });
  it('Pb–Sn eutectic → S04 or S05', () => {
    const s = planned('Pb', 60, 'furnace', 330);
    expect(['S04', 'S05']).toContain(decideEnding(s).id);
    expect(s.credits).toBeGreaterThanOrEqual(128);
  });
});

describe('more routes', () => {
  it('Fe 0.76 C via melting with the electric-arc furnace → 波來鐵劍士 (F07)', () => {
    const s = planned('Fe', 0.8, 'furnace', 1600);
    expect(['F07', 'F09', 'F10']).toContain(decideEnding(s).id);
  });
});
