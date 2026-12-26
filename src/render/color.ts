import type { ParticleSystemEntry } from '@/types';

/** 颜色由色值转为线性空间 */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** 线性颜色转为色值 */
export function linearToSrgb(c: number): number {
  if (c <= 0) return 0;
  return c <= 0.0031308 ? c * 12.92 : Math.pow(c, 1 / 2.4) * 1.055 - 0.055;
}

/** 双色模式材质参数 */
export interface TwoColorParams {
  black: [number, number, number];
  white: [number, number, number];
  tint: [number, number, number];
  vctrSingle: number;
  vctrBOrW: number;
}

/** 烘焙后的线性贴图 */
export interface LinearTexture {
  w: number;
  h: number;
  data: Float32Array;
  /** 双色模式时保存渐变因子 */
  two?: TwoColorParams;
}

/** 按反汇编公式烘焙线性贴图 */
export function bakeMaterialTexture(
  sprite: HTMLImageElement,
  entry: ParticleSystemEntry,
): LinearTexture {
  const w = sprite.naturalWidth;
  const h = sprite.naturalHeight;
  const out = new Float32Array(w * h * 4);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx || !w || !h) return { w, h, data: out };
  ctx.drawImage(sprite, 0, 0);
  const src = ctx.getImageData(0, 0, w, h).data;
  const bloom = entry.bloom ?? 1;
  const tint = entry.tintColor ?? { r: 1, g: 1, b: 1, a: 1 };

  if (entry.twoColor) {
    const black = entry.blackColor ?? { r: 0, g: 0, b: 0 };
    const white = entry.whiteColor ?? { r: 1, g: 1, b: 1 };
    const bb = entry.blackColorBloom ?? 1;
    const wb = entry.whiteColorBloom ?? 1;
    const co = entry.colorOffset ?? 0;
    const gs = entry.gradientSmooth ?? 1;
    const gs2 = gs > 0 ? gs : 1;
    const lr = srgbToLinear(black.r);
    const lg = srgbToLinear(black.g);
    const lb = srgbToLinear(black.b);
    const wr = srgbToLinear(white.r);
    const wg = srgbToLinear(white.g);
    const wb2 = srgbToLinear(white.b);
    const tr = srgbToLinear(tint.r);
    const tg = srgbToLinear(tint.g);
    const tb = srgbToLinear(tint.b);
    for (let i = 0; i < src.length; i += 4) {
      const r = srgbToLinear(src[i] / 255);
      const g = srgbToLinear(src[i + 1] / 255);
      const b = srgbToLinear(src[i + 2] / 255);
      const lum = Math.max(r, g, b);
      let t = (lum + co - (0.5 - gs2 * 0.5)) / gs2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      t = t * t * (3 - 2 * t);
      out[i] = t;
      out[i + 3] = (src[i + 3] / 255) * tint.a;
    }
    return {
      w,
      h,
      data: out,
      two: {
        black: [lr * bb * bloom, lg * bb * bloom, lb * bb * bloom],
        white: [wr * wb * bloom, wg * wb * bloom, wb2 * wb * bloom],
        tint: [tr, tg, tb],
        vctrSingle: entry.vctrSingle ?? 0,
        vctrBOrW: entry.vctrBOrW ?? 0,
      },
    };
  }

  for (let i = 0; i < src.length; i += 4) {
    const r = srgbToLinear(src[i] / 255);
    const g = srgbToLinear(src[i + 1] / 255);
    const b = srgbToLinear(src[i + 2] / 255);
    out[i] = r * bloom * tint.r;
    out[i + 1] = g * bloom * tint.g;
    out[i + 2] = b * bloom * tint.b;
    out[i + 3] = (src[i + 3] / 255) * tint.a;
  }
  return { w, h, data: out };
}
