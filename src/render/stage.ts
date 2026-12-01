// The PixiJS stage: scene backgrounds with slow camera drift, the character sprite, element
// partners, particle effects and scene transitions. WebGPU (hardware) by default, WebGL or
// Canvas (software) on request or as a fallback.  AEML, NTUST
import { Application, Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';

export type RendererPref = 'webgpu' | 'webgl' | 'canvas';
export type Quality = 's' | 'm' | 'h';
export type Transition = 'fade' | 'iris' | 'flash' | 'cut';
export type Fx = 'none' | 'embers' | 'snow' | 'petals' | 'leaves' | 'steam' | 'sparkle' | 'bubbles';

const QUALITY_WIDTH: Record<Quality, number> = { s: 1280, m: 1920, h: 2560 };
const W = 1920;
const H = 1080;

interface Particle { g: Graphics; vx: number; vy: number; life: number; max: number; sway: boolean }

export class Stage {
  app: Application | null = null;
  renderer = 'none';
  private root = new Container();
  private bgLayer = new Container();
  private charLayer = new Container();
  private fxLayer = new Container();
  private veil = new Graphics();
  private bg: Sprite | null = null;
  private charSprite: Sprite | null = null;
  private partnerSprite: Sprite | null = null;
  private parts: Particle[] = [];
  private fx: Fx = 'none';
  private fxRate = 0;
  private t = 0;
  private drift = { x0: 0, y0: 0, x1: 0, y1: 0, s0: 1.04, s1: 1.1, dur: 1800, t: 0 };
  private host: HTMLElement | null = null;
  quality: Quality = 's';
  fxEnabled = true;
  paused = false;

  async init(host: HTMLElement, pref: RendererPref, quality: Quality): Promise<string> {
    this.host = host;
    this.quality = quality;
    const order: RendererPref[] = pref === 'webgpu' ? ['webgpu', 'webgl', 'canvas'] : pref === 'webgl' ? ['webgl', 'canvas'] : ['canvas'];
    for (const p of order) {
      try {
        const app = new Application();
        await app.init({ preference: p, background: '#0b0f1e', antialias: true, width: 16, height: 9, autoDensity: true });
        this.app = app;
        this.renderer = app.renderer.name;
        break;
      } catch {
        this.app = null;
      }
    }
    if (!this.app) return 'none';
    const app = this.app;
    host.appendChild(app.canvas);
    app.canvas.classList.add('stage-canvas');
    app.stage.addChild(this.root);
    this.root.addChild(this.bgLayer, this.charLayer, this.fxLayer, this.veil);
    app.ticker.add((tk) => this.tick(tk.deltaTime));
    const lost = (app.renderer as unknown as { gpu?: { device?: { lost?: Promise<unknown> } } }).gpu?.device?.lost;
    lost?.then(() => this.reinit('webgl'));
    this.resize();
    window.addEventListener('resize', () => this.resize());
    return this.renderer;
  }

  async reinit(pref: RendererPref) {
    const host = this.host!;
    const bgUrl = this.bgUrl;
    const charUrl = this.charUrl;
    try {
      this.app?.canvas.remove();
      this.app?.destroy();
    } catch {
      /* already gone */
    }
    this.app = null;
    this.root = new Container();
    this.bgLayer = new Container();
    this.charLayer = new Container();
    this.fxLayer = new Container();
    this.veil = new Graphics();
    this.bg = this.charSprite = this.partnerSprite = null;
    this.parts = [];
    await this.init(host, pref, this.quality);
    if (bgUrl) await this.setScene(bgUrl, 'cut');
    if (charUrl) await this.setCharacter(charUrl);
  }

  /** fit the canvas to the host; internal resolution capped by the quality setting */
  resize() {
    if (!this.app || !this.host) return;
    const cw = this.host.clientWidth || 1280;
    const ch = this.host.clientHeight || 720;
    const dpr = window.devicePixelRatio || 1;
    const res = Math.max(0.5, Math.min(dpr * 1.0, QUALITY_WIDTH[this.quality] / cw, this.quality === 'h' ? 3 : 2));
    this.app.renderer.resolution = res;
    this.app.renderer.resize(cw, ch);
    this.root.scale.set(cw / W, ch / H);
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.resize();
    const b = this.bgUrl;
    if (b) this.setScene(b, 'cut');
    const c = this.charUrl;
    if (c) this.setCharacter(c);
  }

  private bgUrl = '';
  private charUrl = '';

  imgPath(kind: 'bg' | 'char', name: string): string {
    if (kind === 'bg') return `assets/img/bg/${this.quality}/${name}.webp`;
    return `assets/img/char/${this.quality}/${name}.webp`;
  }

  private async tex(url: string): Promise<Texture | null> {
    try {
      return await Assets.load<Texture>(url);
    } catch {
      return null;
    }
  }

  async setScene(name: string, how: Transition = 'fade', fx: Fx = this.fx) {
    if (!this.app) return;
    const url = name.includes('/') ? name : this.imgPath('bg', name);
    this.bgUrl = url; // remembered first so a renderer re-init can restore it
    const app = this.app;
    const texP = this.tex(url);
    if (how !== 'cut') await this.cover(how, true);
    const tex = await texP;
    if (this.app !== app) return; // renderer was re-created; reinit restores the scene
    if (this.bgUrl !== url) { // a newer scene superseded this one
      if (how !== 'cut') await this.cover(how, false);
      return;
    }
    if (this.bg) {
      this.bgLayer.removeChild(this.bg);
      this.bg.destroy();
    }
    if (tex) {
      const s = new Sprite(tex);
      s.anchor.set(0.5);
      this.bg = s;
      this.bgLayer.addChild(s);
      const base = Math.max(W / tex.width, H / tex.height);
      const r = Math.random();
      this.drift = { x0: W / 2 + (r - 0.5) * 40, y0: H / 2, x1: W / 2 - (r - 0.5) * 40, y1: H / 2 - 10, s0: base * 1.03, s1: base * 1.09, dur: 2400, t: 0 };
      this.applyDrift();
    }
    this.setFx(fx);
    if (how !== 'cut') await this.cover(how, false);
  }

  async setCharacter(name: string | null, x = 0.36) {
    if (!this.app) return;
    if (this.charSprite) {
      this.charLayer.removeChild(this.charSprite);
      this.charSprite.destroy();
      this.charSprite = null;
    }
    if (!name) return;
    const url = name.includes('/') ? name : this.imgPath('char', name);
    this.charUrl = url;
    const tex = await this.tex(url);
    if (!tex) return;
    const s = new Sprite(tex);
    s.anchor.set(0.5, 1);
    const scale = (H * 0.96) / tex.height;
    s.scale.set(scale);
    s.x = W * x;
    s.y = H + 20;
    s.alpha = 0;
    (s as unknown as { baseScale: number }).baseScale = scale;
    this.charSprite = s;
    this.charLayer.addChild(s);
  }

  /** Swap the character's facial expression in place (same pose and framing); missing files are ignored. */
  async setExpression(name: string) {
    const cur = this.charSprite;
    if (!this.app || !cur) return;
    const url = this.imgPath('char', name);
    if (url === this.charUrl) return;
    const tex = await this.tex(url);
    if (!tex || this.charSprite !== cur) return;
    this.charUrl = url;
    cur.texture = tex;
  }

  async setPartner(name: string | null, x = 0.66) {
    if (!this.app) return;
    if (this.partnerSprite) {
      this.charLayer.removeChild(this.partnerSprite);
      this.partnerSprite.destroy();
      this.partnerSprite = null;
    }
    if (!name) return;
    const tex = await this.tex(this.imgPath('char', name));
    if (!tex) return;
    const s = new Sprite(tex);
    s.anchor.set(0.5, 1);
    const scale = (H * 0.92) / tex.height;
    s.scale.set(scale);
    s.x = W * x;
    s.y = H + 20;
    s.alpha = 0;
    (s as unknown as { baseScale: number }).baseScale = scale;
    this.partnerSprite = s;
    this.charLayer.addChild(s);
  }

  /** move the character horizontally (0–1 of the width) with easing */
  slideCharacter(x: number) {
    if (this.charSprite) (this.charSprite as unknown as { targetX: number }).targetX = W * x;
  }

  /** a heat glow tint on the character (black-body colour), null = none */
  glow(color: number | null) {
    if (this.charSprite) this.charSprite.tint = color ?? 0xffffff;
  }

  setFx(fx: Fx, intensity = 1) {
    this.fx = fx;
    this.fxRate = intensity;
  }

  burst(kind: 'steam' | 'sparks' | 'sparkle', n = 40) {
    if (!this.app || !this.fxEnabled) return;
    for (let i = 0; i < n; i++) this.spawn(kind === 'steam' ? 'steam' : kind === 'sparkle' ? 'sparkle' : 'embers', W * (0.25 + Math.random() * 0.5), H * (0.55 + Math.random() * 0.3));
  }

  /** veil in (cover=true) or out; resolves when done */
  private cover(how: Transition, on: boolean): Promise<void> {
    return new Promise((resolve) => {
      if (!this.app) return resolve();
      const dur = how === 'flash' ? 14 : 22;
      let f = 0;
      const v = this.veil;
      const step = () => {
        f++;
        const k = Math.min(1, f / dur);
        const a = on ? k : 1 - k;
        v.clear();
        if (how === 'iris') {
          const r = Math.hypot(W, H) * (1 - a) * 0.6;
          v.rect(0, 0, W, H).fill({ color: 0x05070f, alpha: 1 });
          v.circle(W * 0.36, H * 0.55, Math.max(0, r)).cut();
        } else {
          v.rect(0, 0, W, H).fill({ color: how === 'flash' ? 0xffffff : 0x05070f, alpha: a });
        }
        if (k >= 1) {
          this.app?.ticker.remove(step);
          if (!on) v.clear();
          resolve();
        }
      };
      this.app.ticker.add(step);
    });
  }

  private applyDrift() {
    if (!this.bg) return;
    const d = this.drift;
    const k = Math.min(1, d.t / d.dur);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    this.bg.x = d.x0 + (d.x1 - d.x0) * e;
    this.bg.y = d.y0 + (d.y1 - d.y0) * e;
    this.bg.scale.set(d.s0 + (d.s1 - d.s0) * e);
  }

  private spawn(mode: Fx, x?: number, y?: number) {
    const g = new Graphics();
    let vx = 0, vy = 0, max = 240, sway = false;
    switch (mode) {
      case 'embers':
        g.circle(0, 0, 2 + Math.random() * 3).fill({ color: Math.random() < 0.5 ? 0xffa040 : 0xffd080, alpha: 0.95 });
        x ??= Math.random() * W; y ??= H + 5;
        vx = (Math.random() - 0.5) * 1.2; vy = -1.2 - Math.random() * 2.4; max = 200;
        break;
      case 'snow':
        g.circle(0, 0, 2 + Math.random() * 4).fill({ color: 0xffffff, alpha: 0.85 });
        x ??= Math.random() * W; y ??= -5;
        vx = (Math.random() - 0.5) * 0.6; vy = 0.8 + Math.random() * 1.4; max = 900; sway = true;
        break;
      case 'petals':
        g.ellipse(0, 0, 7, 4).fill({ color: 0xffc0d0, alpha: 0.9 });
        x ??= Math.random() * W; y ??= -5;
        vx = 0.6 + Math.random() * 0.8; vy = 0.8 + Math.random() * 1; max = 900; sway = true;
        break;
      case 'leaves':
        g.ellipse(0, 0, 8, 4).fill({ color: Math.random() < 0.5 ? 0xd9822b : 0xc4512b, alpha: 0.9 });
        x ??= Math.random() * W; y ??= -5;
        vx = -0.3 + Math.random() * 1; vy = 1 + Math.random() * 1; max = 900; sway = true;
        break;
      case 'steam':
        g.circle(0, 0, 14 + Math.random() * 24).fill({ color: 0xffffff, alpha: 0.16 });
        x ??= Math.random() * W; y ??= H;
        vx = (Math.random() - 0.5) * 2; vy = -1.6 - Math.random() * 2; max = 140;
        break;
      case 'sparkle':
        g.star(0, 0, 4, 7, 2.5).fill({ color: Math.random() < 0.5 ? 0xfff2c0 : 0xbfe8ff, alpha: 0.95 });
        x ??= Math.random() * W; y ??= Math.random() * H;
        vx = (Math.random() - 0.5) * 0.4; vy = -0.3 - Math.random() * 0.4; max = 160;
        break;
      case 'bubbles':
        g.circle(0, 0, 4 + Math.random() * 8).stroke({ color: 0xbfefff, width: 2, alpha: 0.7 });
        x ??= Math.random() * W; y ??= H + 10;
        vx = (Math.random() - 0.5) * 0.4; vy = -0.8 - Math.random() * 1.2; max = 600; sway = true;
        break;
      default:
        return;
    }
    g.x = x;
    g.y = y;
    this.fxLayer.addChild(g);
    this.parts.push({ g, vx, vy, life: 0, max, sway });
  }

  private tick(dt: number) {
    if (this.paused) return;
    this.t += dt;
    if (this.bg) {
      this.drift.t += dt;
      this.applyDrift();
    }
    for (const s of [this.charSprite, this.partnerSprite]) {
      if (!s) continue;
      const any = s as unknown as { baseScale: number; targetX?: number };
      if (s.alpha < 1) s.alpha = Math.min(1, s.alpha + 0.05 * dt);
      const breathe = 1 + 0.006 * Math.sin(this.t / 40 + (s === this.partnerSprite ? 1.7 : 0));
      s.scale.set(any.baseScale, any.baseScale * breathe);
      if (any.targetX != null) s.x += (any.targetX - s.x) * 0.08 * dt;
    }
    if (!this.fxEnabled) {
      for (const p of this.parts) p.g.destroy();
      this.parts = [];
      return;
    }
    const rate = this.fx === 'embers' ? 0.7 * this.fxRate : this.fx === 'none' ? 0 : 0.25 * this.fxRate;
    if (Math.random() < rate * dt && this.parts.length < 220) this.spawn(this.fx);
    for (const p of this.parts) {
      p.life += dt;
      p.g.x += p.vx * dt + (p.sway ? Math.sin(p.life / 30) * 0.6 : 0);
      p.g.y += p.vy * dt;
      p.g.rotation += 0.01 * dt;
      p.g.alpha = Math.max(0, 1 - p.life / p.max);
    }
    const dead = this.parts.filter((p) => p.life >= p.max || p.g.y < -40 || p.g.y > H + 40);
    for (const p of dead) p.g.destroy();
    if (dead.length) this.parts = this.parts.filter((p) => !dead.includes(p));
  }

  pause(on: boolean) {
    this.paused = on;
  }

  snapshot(): string | null {
    try {
      return this.app ? (this.app.canvas as HTMLCanvasElement).toDataURL('image/jpeg', 0.6) : null;
    } catch {
      return null;
    }
  }
}

export const STAGE_W = W;
export const STAGE_H = H;
