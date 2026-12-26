import type { CurveData, CurveKey } from '@/types';
import { clamp01 } from '@utils/math';

/** 三次插值还原曲线切线 */
export function cubicHermite(
  p0: number,
  p1: number,
  m0: number,
  m1: number,
  t: number,
): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p0
    + (t3 - 2 * t2 + t) * m0
    + (-2 * t3 + 3 * t2) * p1
    + (t3 - t2) * m1;
}

/** 曲线数据 */
export class AnimationCurve {
  private keys: CurveKey[];

  constructor(keys: CurveKey[] = []) {
    this.keys = keys.slice().sort((a, b) => a[0] - b[0]);
  }

  /** 采样曲线归一化时间 */
  sample(t: number): number {
    const k = this.keys;
    if (k.length === 0) return 1;
    if (k.length === 1) return k[0][1];
    if (t <= k[0][0]) return k[0][1];
    const last = k[k.length - 1];
    if (t >= last[0]) return last[1];

    for (let i = 0; i < k.length - 1; i++) {
      const a = k[i];
      const b = k[i + 1];
      if (t >= a[0] && t <= b[0]) {
        const span = b[0] - a[0] || 1;
        const u = (t - a[0]) / span;
        return cubicHermite(a[1], b[1], a[3] * span, b[2] * span, u);
      }
    }
    return last[1];
  }
}

/** 按粒子随机种子采样曲线 */
export class MinMaxCurve {
  private state: number;
  private value = 0;
  private min = 0;
  private max = 0;
  private curve: AnimationCurve;
  private curveMin: AnimationCurve;

  constructor(data?: CurveData) {
    this.state = data?.s ?? 0;
    this.value = data?.v ?? (data?.s === 1 ? 1 : 0);
    this.min = data?.min ?? 0;
    this.max = data?.max ?? 0;
    this.curve = new AnimationCurve(data?.keys);
    this.curveMin = new AnimationCurve(data?.keysMin ?? data?.keys);
  }

  /** 按生命周期与种子采样 */
  sample(t: number, rnd: number): number {
    switch (this.state) {
      case 0:
        return this.value;
      case 1:
        return this.curve.sample(t) * this.value;
      case 2: {
        const a = this.curveMin.sample(t);
        const b = this.curve.sample(t);
        return a + (b - a) * rnd;
      }
      case 3:
        return this.min + (this.max - this.min) * rnd;
      default:
        return this.value;
    }
  }

  /** 连续曲线支持相邻帧混合 */
  get continuous(): boolean {
    return this.state === 1 || this.state === 2;
  }

  /** 只按随机值采样与时间无关 */
  sampleRandom(rnd: number): number {
    return this.sample(0, rnd);
  }
}

/** 颜色与透明度分开插值 */
export class Gradient {
  private colors: { t: number; r: number; g: number; b: number; a?: number }[];
  private alphas: { t: number; a: number }[];

  constructor(data?: { colors?: { t: number; r: number; g: number; b: number; a?: number }[]; alphas?: { t: number; a: number }[] }) {
    this.colors = (data?.colors ?? []).slice().sort((a, b) => a.t - b.t);
    this.alphas = (data?.alphas ?? []).slice().sort((a, b) => a.t - b.t);
  }

  /** 采样颜色写入输出 */
  sample(t: number, out: { r: number; g: number; b: number; a: number }): void {
    const p = clamp01(t);
    out.r = this.sampleChannel(this.colors, p, 'r');
    out.g = this.sampleChannel(this.colors, p, 'g');
    out.b = this.sampleChannel(this.colors, p, 'b');
    out.a = this.sampleChannel(this.alphas, p, 'a');
  }

  /** 只采样透明度通道 */
  alphaAt(t: number): number {
    const ak = this.alphas;
    if (ak.length === 0) return 1;
    if (ak.length === 1 || t <= ak[0].t) return ak[0].a;
    const last = ak[ak.length - 1];
    if (t >= last.t) return last.a;
    for (let i = 0; i < ak.length - 1; i++) {
      const a = ak[i];
      const b = ak[i + 1];
      if (t >= a.t && t <= b.t) {
        return a.a + (b.a - a.a) * ((t - a.t) / (b.t - a.t || 1));
      }
    }
    return last.a;
  }

  /** 随机采样渐变一点颜色与透明度 */
  pick(rnd: number, out: { r: number; g: number; b: number; a: number }): boolean {
    if (this.colors.length === 0) return false;
    const t = clamp01(rnd);
    out.r = this.sampleChannel(this.colors, t, 'r');
    out.g = this.sampleChannel(this.colors, t, 'g');
    out.b = this.sampleChannel(this.colors, t, 'b');
    out.a = this.alphaAt(t);
    return true;
  }

  private sampleChannel(
    keys: Record<string, number>[],
    t: number,
    key: string,
  ): number {
    if (keys.length === 0) return 1;
    if (keys.length === 1 || t <= keys[0].t) return keys[0][key];
    const last = keys[keys.length - 1];
    if (t >= last.t) return last[key];
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i];
      const b = keys[i + 1];
      if (t >= a.t && t <= b.t) {
        const span = b.t - a.t || 1;
        const u = (t - a.t) / span;
        return a[key] + (b[key] - a[key]) * u;
      }
    }
    return last[key];
  }
}
