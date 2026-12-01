// 相圖命盤: the phase diagram with the character's point, thermal-history trail, tie line and lever.
import { SYSTEMS, SystemId, SystemDef } from '../engine/systems';
import { PathPoint } from '../game/state';

export interface ChartView {
  sys: SystemId;
  C: number;
  T: number;
  path?: PathPoint[];
  tie?: boolean;
  lever?: boolean;
  /** hide answers (prophecy / exam preview) */
  quiz?: boolean;
  preview?: number | null; // target temperature preview (dashed)
  dim?: boolean; // pure metal: diagram of the future partner, dimmed
  /** the student's own tie line in the interactive lever-rule question */
  user?: { c1?: number; c2?: number; W?: number };
  /** zoom window (composition and temperature ranges); defaults to the whole diagram */
  win?: Win;
}
export interface Win { c0: number; c1: number; t0: number; t1: number }
const fullWin = (sys: SystemDef): Win => ({ c0: 0, c1: sys.cMax, t0: sys.tMin, t1: sys.tMax });

const FIELD_COLORS: Record<string, string> = {
  L: '#3a5a8c',
  'L + α': '#5a6f8f',
  'L + β': '#5a6f8f',
  'L + γ': '#5a6f8f',
  'L + Fe₃C': '#6b6585',
  α: '#3f7a6a',
  β: '#7a6a3f',
  γ: '#7a4f3f',
  'α + β': '#4f5f55',
  'α + γ': '#5b6b4f',
  'γ + Fe₃C': '#6b4a4a',
  'α + Fe₃C': '#4a4a5a',
  'L + Mg₂Pb': '#6b6585',
  'γ + Mg₂Pb': '#5a5060',
  'Mg₂Pb + α': '#4f5f55',
  'Mg₂Pb': '#8a6a8a',
  'β + γ': '#6b5a45',
  'γ + ε': '#6b4a4a',
};

const MODE_COLORS: Record<string, string> = {
  heat: '#ff8a4c',
  furnace: '#7bd389',
  air: '#7ec8ff',
  water: '#b48cff',
  add: '#ffd166',
};

export class PhaseChart {
  private ctx: CanvasRenderingContext2D;
  private fieldCache = new Map<string, HTMLCanvasElement>();
  private t0 = performance.now();
  private view: ChartView | null = null;
  private raf = 0;
  private pad = { l: 46, r: 14, t: 14, b: 34 };

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    const loop = () => {
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }

  set(view: ChartView) {
    this.view = view;
  }

  /** composition and temperature under a pointer event (works inside the scaled #vp) */
  pick(e: { clientX: number; clientY: number }): { C: number; T: number } | null {
    const v = this.view;
    if (!v) return null;
    const sys = SYSTEMS[v.sys];
    const rect = this.canvas.getBoundingClientRect();
    const k = rect.width / (this.canvas.clientWidth || rect.width);
    const x = (e.clientX - rect.left) / k;
    const y = (e.clientY - rect.top) / k;
    const { l, r, t, b } = this.pad;
    const pw = this.canvas.clientWidth - l - r;
    const ph = this.canvas.clientHeight - t - b;
    const wv = v.win ?? fullWin(sys);
    const C = Math.max(wv.c0, Math.min(wv.c1, wv.c0 + ((x - l) / pw) * (wv.c1 - wv.c0)));
    const T = wv.t1 - ((y - t) / ph) * (wv.t1 - wv.t0);
    return { C, T };
  }

  private fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth || 400;
    const h = this.canvas.clientHeight || 280;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  private fields(sys: SystemDef, pw: number, ph: number, wv: Win): HTMLCanvasElement {
    const key = `${sys.id}:${pw}x${ph}:${wv.c0},${wv.c1},${wv.t0},${wv.t1}`;
    const hit = this.fieldCache.get(key);
    if (hit) return hit;
    const cw = Math.max(40, Math.round(pw / 3));
    const chh = Math.max(30, Math.round(ph / 3));
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = chh;
    const g = c.getContext('2d')!;
    const img = g.createImageData(cw, chh);
    for (let y = 0; y < chh; y++) {
      const T = wv.t1 - ((y + 0.5) / chh) * (wv.t1 - wv.t0);
      for (let x = 0; x < cw; x++) {
        const C = wv.c0 + ((x + 0.5) / cw) * (wv.c1 - wv.c0);
        const f = sys.classify(C, T).field;
        const hex = FIELD_COLORS[f] ?? '#555';
        const i = (y * cw + x) * 4;
        img.data[i] = parseInt(hex.slice(1, 3), 16);
        img.data[i + 1] = parseInt(hex.slice(3, 5), 16);
        img.data[i + 2] = parseInt(hex.slice(5, 7), 16);
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    this.fieldCache.set(key, c);
    return c;
  }

  private draw() {
    const v = this.view;
    if (!v) return;
    const { w, h } = this.fit();
    const g = this.ctx;
    const sys = SYSTEMS[v.sys];
    const { l, r, t, b } = this.pad;
    const pw = w - l - r;
    const ph = h - t - b;
    const wv = v.win ?? fullWin(sys);
    const X = (C: number) => l + ((C - wv.c0) / (wv.c1 - wv.c0)) * pw;
    const Y = (T: number) => t + (1 - (T - wv.t0) / (wv.t1 - wv.t0)) * ph;
    g.save();
    g.clearRect(0, 0, w, h);

    // phase fields
    g.globalAlpha = v.dim ? 0.45 : 0.9;
    g.imageSmoothingEnabled = true;
    g.drawImage(this.fields(sys, Math.round(pw), Math.round(ph), wv), l, t, pw, ph);
    g.globalAlpha = 1;

    // everything inside the plot is clipped to the zoom window
    g.beginPath();
    g.rect(l, t, pw, ph);
    g.clip();
    // boundary lines
    g.lineWidth = 1.6;
    g.strokeStyle = 'rgba(240,235,220,0.85)';
    for (const line of sys.lines) {
      g.beginPath();
      line.pts.forEach(([C, T], i) => (i ? g.lineTo(X(C), Y(T)) : g.moveTo(X(C), Y(T))));
      g.stroke();
    }

    // labels
    g.fillStyle = 'rgba(255,255,255,0.88)';
    g.font = '600 13px "Noto Sans TC", system-ui, sans-serif';
    g.textAlign = 'center';
    for (const lab of sys.labels) g.fillText(lab.text, X(lab.C), Y(lab.T));

    g.restore();
    // axes
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 1;
    g.strokeRect(l, t, pw, ph);
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.font = '11px system-ui, sans-serif';
    const span = wv.t1 - wv.t0;
    const tStep = span > 800 ? 200 : span > 300 ? 50 : span > 120 ? 20 : 10;
    g.textAlign = 'right';
    for (let T = Math.ceil(wv.t0 / tStep) * tStep; T <= wv.t1; T += tStep) {
      g.fillText(String(T), l - 5, Y(T) + 4);
      g.fillRect(l - 3, Y(T), 3, 1);
    }
    g.textAlign = 'center';
    const cspan = wv.c1 - wv.c0;
    const cStep = cspan > 50 ? 20 : cspan > 20 ? 5 : cspan > 6 ? 2 : cspan > 2 ? 0.5 : 0.1;
    for (let C = Math.ceil(wv.c0 / cStep - 1e-9) * cStep; C <= wv.c1 + 1e-9; C += cStep) {
      g.fillText(String(Math.round(C * 100) / 100), X(C), t + ph + 14);
    }
    g.fillText(`wt% ${sys.B}   （${sys.A} → ${sys.B}）`, l + pw / 2, h - 4);
    g.save();
    g.translate(11, t + ph / 2);
    g.rotate(-Math.PI / 2);
    g.fillText('溫度 °C', 0, 0);
    g.restore();

    // thermal-history trail
    if (v.path && v.path.length > 1) {
      for (let i = 1; i < v.path.length; i++) {
        const a = v.path[i - 1];
        const p = v.path[i];
        g.strokeStyle = MODE_COLORS[p.mode ?? 'heat'] ?? '#fff';
        g.globalAlpha = 0.35 + 0.65 * (i / v.path.length);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(X(a.C), Y(clampT(sys, a.T)));
        g.lineTo(X(p.C), Y(clampT(sys, p.T)));
        g.stroke();
      }
      g.globalAlpha = 1;
    }

    const C = v.C;
    const T = clampT(sys, v.T);
    const st = sys.classify(C, T);

    // target preview
    if (v.preview != null) {
      g.setLineDash([5, 4]);
      g.strokeStyle = 'rgba(255,220,150,0.9)';
      g.beginPath();
      g.moveTo(X(C), Y(T));
      g.lineTo(X(C), Y(clampT(sys, v.preview)));
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = 'rgba(255,220,150,0.9)';
      g.beginPath();
      g.arc(X(C), Y(clampT(sys, v.preview)), 4, 0, Math.PI * 2);
      g.fill();
    }

    // tie line and lever
    if (!v.quiz && v.tie && st.tie) {
      const [c1, c2] = st.tie;
      g.strokeStyle = '#ffe08a';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(X(c1), Y(T));
      g.lineTo(X(c2), Y(T));
      g.stroke();
      g.fillStyle = '#ffe08a';
      g.font = '600 11px system-ui, sans-serif';
      g.textAlign = 'center';
      const f = (x: number) => (sys.id === 'FeC' ? x.toFixed(2) : x.toFixed(1));
      g.fillText(f(c1), X(c1), Y(T) - 7);
      g.fillText(f(c2), X(c2), Y(T) - 7);
      if (v.lever) {
        // lever arms under the tie line: the arm opposite a phase sets its fraction
        g.fillStyle = 'rgba(255,224,138,0.35)';
        g.fillRect(X(c1), Y(T) + 4, X(C) - X(c1), 5);
        g.fillStyle = 'rgba(126,200,255,0.45)';
        g.fillRect(X(C), Y(T) + 4, X(c2) - X(C), 5);
      }
    }

    // the student's tie line (interactive lever rule)
    if (v.user) {
      const u = v.user;
      g.strokeStyle = '#6ff0ff';
      g.fillStyle = '#6ff0ff';
      g.lineWidth = 2.5;
      if (u.c1 != null && u.c2 != null) {
        g.beginPath();
        g.moveTo(X(u.c1), Y(T));
        g.lineTo(X(u.c2), Y(T));
        g.stroke();
        if (u.W != null) {
          // fulcrum at C0: the arm on the far side belongs to each phase
          g.fillStyle = 'rgba(111,240,255,0.35)';
          g.fillRect(X(Math.min(u.c1, u.c2)), Y(T) + 6, X(Math.max(u.c1, u.c2)) - X(Math.min(u.c1, u.c2)), 4);
          g.fillStyle = '#6ff0ff';
        }
      }
      for (const c of [u.c1, u.c2]) {
        if (c == null) continue;
        g.beginPath();
        g.moveTo(X(c), Y(T) - 9);
        g.lineTo(X(c) - 6, Y(T) - 18);
        g.lineTo(X(c) + 6, Y(T) - 18);
        g.closePath();
        g.fill();
        g.font = '600 11px system-ui, sans-serif';
        g.textAlign = 'center';
        g.fillText(sys.id === 'FeC' ? c.toFixed(2) : c.toFixed(1), X(c), Y(T) - 22);
      }
      // dashed guide at the question temperature
      g.setLineDash([3, 5]);
      g.strokeStyle = 'rgba(111,240,255,0.45)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(l, Y(T));
      g.lineTo(l + pw, Y(T));
      g.stroke();
      g.setLineDash([]);
    }

    // the character
    const pulse = 0.5 + 0.5 * Math.sin((performance.now() - this.t0) / 380);
    const glow = g.createRadialGradient(X(C), Y(T), 0, X(C), Y(T), 18 + 6 * pulse);
    glow.addColorStop(0, 'rgba(255,240,200,0.95)');
    glow.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(X(C), Y(T), 24, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(X(C), Y(T), 4.5, 0, Math.PI * 2);
    g.fill();
  }
}

function clampT(sys: SystemDef, T: number) {
  return Math.max(sys.tMin, Math.min(sys.tMax, T));
}

/** Static render for the diploma: whole trail on the diagram. */
export function renderTrail(sys: SystemId, path: PathPoint[], w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  document.body.appendChild(c);
  const chart = new PhaseChart(c);
  const last = path[path.length - 1];
  chart.set({ sys, C: last.C, T: last.T, path });
  // draw once synchronously
  (chart as unknown as { draw: () => void }).draw();
  chart.destroy();
  c.remove();
  return c;
}
