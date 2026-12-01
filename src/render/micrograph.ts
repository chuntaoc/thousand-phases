// Procedural metallography. Every image is generated from the engine's microconstituents:
// the area of each constituent equals its volume fraction (mass fraction converted with densities).
import { Constituent, Material, constituents } from '../engine/micro';

// approximate densities (g/cm³) used for the mass → volume conversion (lecture Case 03 Clue 7)
const RHO: Partial<Record<Constituent['kind'], number>> = {
  primaryAlpha: 11.2, alpha: 8.9, beta: 7.3, primaryBeta: 7.3, eutectic: 8.67,
  ferrite: 7.87, proFerrite: 7.87, pearlite: 7.84, cementite: 7.7, proCementite: 7.7, liquid: 8,
};

function hash(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

interface Cell { d1: number; d2: number; id: number; sx: number; sy: number }

function voronoi(x: number, y: number, cell: number, seed: number, out: Cell) {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  let d1 = 1e9, d2 = 1e9, id = 0, sx = 0, sy = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = gx + i, cy = gy + j;
      const px = (cx + 0.1 + 0.8 * hash(cx, cy, seed)) * cell;
      const py = (cy + 0.1 + 0.8 * hash(cy, cx, seed + 1)) * cell;
      const d = Math.hypot(x - px, y - py);
      if (d < d1) { d2 = d1; d1 = d; id = cx * 7919 + cy; sx = px; sy = py; } else if (d < d2) d2 = d;
    }
  }
  out.d1 = d1; out.d2 = d2; out.id = id; out.sx = sx; out.sy = sy;
}

/** threshold t such that a fraction f of samples has value < t */
function quantile(values: Float32Array, f: number): number {
  const s = Array.from(values).sort((a, b) => a - b);
  return s[Math.max(0, Math.min(s.length - 1, Math.floor(f * s.length)))];
}

export interface MicroOptions {
  size?: number;
  etched?: boolean;
  seed?: number;
}

export function volumeFractions(parts: Constituent[]): number[] {
  const v = parts.map((p) => p.f / (RHO[p.kind] ?? 8));
  const sum = v.reduce((a, b) => a + b, 0) || 1;
  return v.map((x) => x / sum);
}

export function renderMicrograph(m: Material, opt: MicroOptions = {}): HTMLCanvasElement {
  const N = opt.size ?? 360;
  const etched = opt.etched ?? true;
  const seed = opt.seed ?? 7;
  const parts = constituents(m);
  const vf = volumeFractions(parts);
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  const cellSize = N / (6 + 4 * (1 - m.coarseGrain));
  const cell: Cell = { d1: 0, d2: 0, id: 0, sx: 0, sy: 0 };
  const fine: Cell = { d1: 0, d2: 0, id: 0, sx: 0, sy: 0 };
  const kinds = parts.map((p) => p.kind);
  const has = (k: Constituent['kind']) => kinds.indexOf(k);

  // pre-sample the boundary-distance field for quantile thresholds
  const S = 4096;
  const gb = new Float32Array(S);
  const cd = new Float32Array(S);
  for (let i = 0; i < S; i++) {
    const x = hash(i, 1, seed) * N, y = hash(i, 2, seed) * N;
    voronoi(x, y, cellSize, seed, cell);
    gb[i] = cell.d2 - cell.d1;
    cd[i] = cell.d1 / cellSize;
  }
  const iPro = Math.max(has('proFerrite'), has('proCementite'));
  const proThresh = iPro >= 0 ? quantile(gb, vf[iPro]) : -1;
  const iPrim = Math.max(has('primaryAlpha'), has('primaryBeta'));
  const primThresh = iPrim >= 0 ? quantile(cd, vf[iPrim]) : -1;
  const twoPhase = parts.length === 2 && iPro < 0 && iPrim < 0;
  const secondThresh = twoPhase ? quantile(gb, vf[1]) : -1;
  // solid + liquid: rounded, slightly dendritic solid cores growing from each nucleus
  const li = twoPhase ? kinds.indexOf('liquid') : -1;
  const coreThresh = li >= 0 ? quantile(cd, 1 - vf[li]) : -1;
  const lamellaFreq = m.finePearlite ? 1.1 : 0.7;

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      voronoi(x, y, cellSize, seed, cell);
      const edge = cell.d2 - cell.d1;
      const grainTone = 0.9 + 0.1 * hash(cell.id, 3, seed);
      const theta = hash(cell.id, 5, seed) * Math.PI;
      const sw = Math.sin((x * Math.cos(theta) + y * Math.sin(theta)) * lamellaFreq);
      const lam = Math.min(1, Math.max(0, (sw + 0.35) / 0.7)); // soft-edged lamellae, no aliasing
      let v = 0.85 * grainTone; // brightness
      let tint = [1, 1, 1];
      const k0 = kinds[0];

      const lamellar = (dark: number, light: number) => dark + (light - dark) * lam;
      let inPro = false;
      if (k0 === 'martensite' || k0 === 'bainite' || k0 === 'whiteIron' || k0 === 'greyIron') {
        if (k0 === 'whiteIron') {
          // ledeburite: round pearlite islands in a bright Fe₃C matrix
          voronoi(x + 1000, y + 1000, cellSize / 3.2, seed + 17, fine);
          v = fine.d1 < cellSize / 3.2 * 0.32 ? lamellar(0.3, 0.6) : 0.95;
        } else v = k0 === 'greyIron' ? lamellar(0.4, 0.7) : 0.62 * grainTone;
      } else if (iPro >= 0 && kinds[iPro] === 'proFerrite') {
        inPro = edge < proThresh;
        v = inPro ? 0.93 : lamellar(0.25, 0.75);
      } else if (iPro >= 0 && kinds[iPro] === 'proCementite') {
        inPro = edge < proThresh;
        v = inPro ? 1.05 : lamellar(0.25, 0.75);
      } else if (k0 === 'pearlite') {
        v = lamellar(0.25, 0.75);
      } else if (iPrim >= 0) {
        const prim = cell.d1 / cellSize < primThresh;
        const primaryDark = kinds[iPrim] === 'primaryAlpha';
        v = prim ? (primaryDark ? 0.32 : 0.9) : lamellar(0.35, 0.85);
      } else if (k0 === 'eutectic') {
        v = lamellar(0.35, 0.85);
      } else if (li >= 0) {
        const ang = Math.atan2(y - cell.sy, x - cell.sx) + hash(cell.id, 7, seed) * 6.283;
        const arm = 1 + 0.28 * Math.cos(4 * ang) * Math.min(1, coreThresh * 2.2);
        const solid = cell.d1 / cellSize < coreThresh * arm;
        if (solid) v = 0.82 * grainTone;
        else {
          const den = Math.abs(Math.sin(x * 0.35) * Math.sin(y * 0.35 + x * 0.1));
          v = 0.22 + 0.12 * (den > 0.7 ? 1 : 0);
        }
      } else if (twoPhase) {
        const second = kinds[1];
        const isSecond = second === 'liquid' ? cell.d1 / cellSize > 1 - vf[1] : edge < secondThresh;
        if (second === 'beta' && kinds[0] === 'alpha') {
          // precipitates: dots inside α plus β along boundaries
          const dot = hash(Math.floor(x / 4), Math.floor(y / 4), seed + 9) < vf[1] * 0.9;
          v = dot || isSecond ? 0.9 : 0.5 * grainTone;
        } else if (second === 'liquid') {
          v = isSecond ? 0.2 : 0.8 * grainTone;
        } else {
          v = isSecond ? 0.95 : 0.6 * grainTone;
        }
      } else if (k0 === 'liquid') {
        const den = Math.abs(Math.sin(x * 0.35) * Math.sin(y * 0.35 + x * 0.1));
        v = 0.3 + 0.4 * (den > 0.7 ? 1 : 0);
      }

      // coring: concentric rings inside each grain, contrast = 1 − H
      if (m.H < 0.99 && (k0 === 'alpha' || twoPhase) && li < 0) {
        const ring = 0.5 + 0.5 * Math.cos((cell.d1 / cellSize) * 18);
        v *= 1 - 0.45 * (1 - m.H) * ring;
        tint = [1, 0.96 - 0.1 * (1 - m.H) * ring, 0.9 - 0.2 * (1 - m.H) * ring];
      }
      // grain boundaries show only after etching
      if (etched && edge < 1.4 && k0 !== 'liquid' && li < 0 && !(inPro && kinds[iPro] === 'proCementite')) v *= 0.35;
      if (!etched) v = 0.75 + (v - 0.75) * 0.25;

      const i = (y * N + x) * 4;
      const base = m.base === 'Cu' ? [222, 170, 120] : m.base === 'Pb' ? [190, 192, 200] : [205, 205, 200];
      img.data[i] = Math.min(255, base[0] * v * tint[0] + 20);
      img.data[i + 1] = Math.min(255, base[1] * v * tint[1] + 20);
      img.data[i + 2] = Math.min(255, base[2] * v * tint[2] + 20);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // needle and flake overlays
  const k0 = kinds[0];
  if (etched && (k0 === 'martensite' || k0 === 'bainite' || k0 === 'greyIron')) {
    const n = k0 === 'greyIron' ? 60 : k0 === 'bainite' ? 500 : 260;
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = hash(i, 11, seed) * N, y = hash(i, 12, seed) * N;
      const a = hash(i, 13, seed) * Math.PI;
      const len = k0 === 'greyIron' ? 20 + 30 * hash(i, 14, seed) : k0 === 'bainite' ? 6 + 6 * hash(i, 14, seed) : 10 + 18 * hash(i, 14, seed);
      g.strokeStyle = k0 === 'greyIron' ? 'rgba(20,20,20,0.9)' : 'rgba(40,40,45,0.7)';
      g.lineWidth = k0 === 'greyIron' ? 2.5 : 1.2;
      g.beginPath();
      if (k0 === 'greyIron') {
        g.moveTo(x, y);
        g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + 6, y + Math.sin(a) * len * 0.5 - 6, x + Math.cos(a) * len, y + Math.sin(a) * len);
      } else {
        g.moveTo(x - Math.cos(a) * len / 2, y - Math.sin(a) * len / 2);
        g.lineTo(x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2);
      }
      g.stroke();
    }
  }
  return c;
}

export function constituentLegend(m: Material): { name: string; mass: number; vol: number }[] {
  const parts = constituents(m);
  const vf = volumeFractions(parts);
  return parts.map((p, i) => ({ name: p.name, mass: p.f, vol: vf[i] }));
}
