// Piecewise-linear boundary curves, stored as [C, T] points (C in wt%, T in °C).
export type Pt = readonly [number, number];
export type Curve = readonly Pt[];

/** T on the curve at composition C (curve must be monotonic in C). Clamps at the ends. */
export function tAt(curve: Curve, c: number): number {
  return interp(curve, c, 0, 1);
}

/** C on the curve at temperature T (curve must be monotonic in T). Clamps at the ends. */
export function cAt(curve: Curve, t: number): number {
  return interp(curve, t, 1, 0);
}

function interp(curve: Curve, x: number, xi: 0 | 1, yi: 0 | 1): number {
  const n = curve.length;
  const first = curve[0];
  const last = curve[n - 1];
  const asc = last[xi] >= first[xi];
  const lo = asc ? first : last;
  const hi = asc ? last : first;
  if (x <= lo[xi]) return lo[yi];
  if (x >= hi[xi]) return hi[yi];
  for (let i = 0; i < n - 1; i++) {
    const a = curve[i];
    const b = curve[i + 1];
    const x0 = Math.min(a[xi], b[xi]);
    const x1 = Math.max(a[xi], b[xi]);
    if (x >= x0 && x <= x1) {
      if (x1 === x0) return a[yi];
      const f = (x - a[xi]) / (b[xi] - a[xi]);
      return a[yi] + f * (b[yi] - a[yi]);
    }
  }
  return last[yi];
}
