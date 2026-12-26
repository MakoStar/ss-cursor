import type { TrailData } from '@/types';
import { Gradient } from '@particle/curve';
import type { LinearTexture } from '@render/color';
import { srgbToLinear } from '@render/color';
import type { Surface, RGBA, V2 } from '@render/surface';
import { clamp01 } from '@utils/math';

/** 拖尾顶点数据 */
interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

export interface TrailConfig {
  lifetime: number;
  minVertexDistance: number;
  width: number;
  colors: { t: number; r: number; g: number; b: number }[];
  alphas: { t: number; a: number }[];
  lifeColors?: { t: number; r: number; g: number; b: number }[];
  lifeAlphas?: { t: number; a: number }[];
  particleLife: number;
  texture: LinearTexture | null;
  widthOverTrail?: (t: number) => number;
}

/** 指针拖尾沿轨迹整条拉伸贴图 */
export class Trail {
  private points: TrailPoint[] = [];
  private cfg: TrailConfig;
  private gradient: Gradient;
  private lifeGradient: Gradient | null = null;

  constructor(cfg: TrailConfig) {
    this.cfg = cfg;
    this.gradient = new Gradient({ colors: cfg.colors, alphas: cfg.alphas });
    if (cfg.lifeColors?.length || cfg.lifeAlphas?.length) {
      this.lifeGradient = new Gradient({
        colors: cfg.lifeColors ?? [],
        alphas: cfg.lifeAlphas ?? [],
      });
    }
  }

  /** 运行时调整宽度 */
  setWidth(width: number): void {
    this.cfg.width = width;
  }

  /** 清空拖尾 */
  reset(): void {
    this.points.length = 0;
  }

  /** 追加指针位置 */
  push(x: number, y: number): void {
    const last = this.points[this.points.length - 1];
    if (last) {
      const dx = x - last.x;
      const dy = y - last.y;
      if (dx * dx + dy * dy < this.cfg.minVertexDistance * this.cfg.minVertexDistance) return;
    }
    this.points.push({ x, y, age: 0 });
    if (this.points.length > 256) this.points.shift();
  }

  /** 推进拖尾顶点存活时间 */
  update(dt: number): void {
    for (const p of this.points) p.age += dt;
    while (this.points.length > 0 && this.points[0].age > this.cfg.lifetime) {
      this.points.shift();
    }
  }

  /** 是否还有可见拖尾顶点 */
  get empty(): boolean {
    return this.points.length < 2;
  }

  private sampleColor(i: number, out: RGBA): void {
    const pts = this.points;
    const t = pts.length > 1 ? i / (pts.length - 1) : 0;
    const p = pts[i];
    this.gradient.sample(t, out);
    let r = out.r;
    let g = out.g;
    let b = out.b;
    let a = out.a;
    if (this.lifeGradient) {
      const life = this.cfg.particleLife > 0 ? clamp01(p.age / this.cfg.particleLife) : 0;
      const tmp = { r: 1, g: 1, b: 1, a: 1 };
      this.lifeGradient.sample(life, tmp);
      r *= tmp.r;
      g *= tmp.g;
      b *= tmp.b;
      a *= tmp.a;
    }
    out.r = srgbToLinear(r);
    out.g = srgbToLinear(g);
    out.b = srgbToLinear(b);
    out.a = a;
  }

  /** 绘制拖尾 相邻段共享顶点并做角平分线斜接 */
  draw(surface: Surface, blend: 'add' | 'alpha'): void {
    const pts = this.points;
    const tex = this.cfg.texture;
    const count = pts.length;
    if (count < 2 || !tex) return;
    const n = count - 1;
    const baseWidth = this.cfg.width;
    const wmul = this.cfg.widthOverTrail;

    const segX = new Float32Array(n);
    const segY = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.001) continue;
      segX[i] = -dy / len;
      segY[i] = dx / len;
    }
    for (let i = 0; i < n; i++) {
      if (segX[i] === 0 && segY[i] === 0) {
        const src = i > 0 ? i - 1 : Math.min(i + 1, n - 1);
        segX[i] = segX[src];
        segY[i] = segY[src];
      }
    }

    const cols: RGBA[] = new Array(count);
    const us = new Float32Array(count);
    const half = new Float32Array(count);
    const vnx = new Float32Array(count);
    const vny = new Float32Array(count);
    const joinOk = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const t = i / n;
      us[i] = t;
      half[i] = baseWidth * (wmul ? wmul(t) : 1) * 0.5;
      const col: RGBA = { r: 1, g: 1, b: 1, a: 1 };
      this.sampleColor(i, col);
      cols[i] = col;

      const ax = i === 0 ? segX[0] : segX[i - 1];
      const ay = i === 0 ? segY[0] : segY[i - 1];
      const bx = i === n ? segX[n - 1] : segX[i];
      const by = i === n ? segY[n - 1] : segY[i];
      let mx = ax + bx;
      let my = ay + by;
      const ml = Math.hypot(mx, my);
      if (ml < 1e-4) {
        vnx[i] = ax;
        vny[i] = ay;
        continue;
      }
      mx /= ml;
      my /= ml;
      const cosHalf = mx * ax + my * ay;
      if (cosHalf < 0.5) {
        vnx[i] = ax;
        vny[i] = ay;
        continue;
      }
      const scale = 1 / cosHalf;
      vnx[i] = mx * scale;
      vny[i] = my * scale;
      joinOk[i] = 1;
    }

    for (let i = 1; i < count; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 0.1) continue;
      const w0 = half[i - 1];
      const w1 = half[i];
      if (w0 < 0.2 && w1 < 0.2) continue;
      const c0 = cols[i - 1];
      const c1 = cols[i];
      if (c0.a <= 0.004 && c1.a <= 0.004) continue;

      let nx0 = joinOk[i - 1] ? vnx[i - 1] : segX[i - 1];
      let ny0 = joinOk[i - 1] ? vny[i - 1] : segY[i - 1];
      let nx1 = joinOk[i] ? vnx[i] : segX[i - 1];
      let ny1 = joinOk[i] ? vny[i] : segY[i - 1];
      if (nx0 * nx1 + ny0 * ny1 < 0) {
        nx0 = segX[i - 1];
        ny0 = segY[i - 1];
        nx1 = nx0;
        ny1 = ny0;
      }
      const p0: V2 = { x: a.x + nx0 * w0, y: a.y + ny0 * w0 };
      const p1: V2 = { x: a.x - nx0 * w0, y: a.y - ny0 * w0 };
      const p2: V2 = { x: b.x - nx1 * w1, y: b.y - ny1 * w1 };
      const p3: V2 = { x: b.x + nx1 * w1, y: b.y + ny1 * w1 };
      surface.blendQuadMesh(
        tex,
        p0, p1, p2, p3,
        { x: us[i - 1], y: 0 }, { x: us[i - 1], y: 1 }, { x: us[i], y: 1 }, { x: us[i], y: 0 },
        c0, c0, c1, c1,
        blend,
        true,
      );
    }
  }
}

/** 从拖尾模块取默认存活时间 */
export function trailLifetime(trail: TrailData): number {
  const raw = trail.lifetime;
  if (!raw) return 1;
  return raw.v ?? raw.max ?? raw.min ?? 1;
}
