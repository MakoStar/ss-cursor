/** 圆周率两倍 */
export const TAU = Math.PI * 2;
/** 重力常量以像素为基准 */
export const GRAVITY = 9.81;

/** 返回区间内的随机数 */
export const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** 线性插值 */
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 将数值限制在零到一之间 */
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** 染色贴图缓存表 */
const tintCache = new Map<string, HTMLCanvasElement | null>();

function sourceKey(sprite: HTMLImageElement | HTMLCanvasElement): string {
  return 'src' in sprite ? sprite.src : 'canvas';
}

/** 乘法染色保留贴图明暗 */
export function getTinted(
  sprite: HTMLImageElement | HTMLCanvasElement,
  r: number,
  g: number,
  b: number,
): HTMLCanvasElement | null {
  const key = `${sourceKey(sprite)}|tint|${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)}`;
  const hit = tintCache.get(key);
  if (hit !== undefined) return hit;
  const w = sprite.width;
  const h = sprite.height;
  if (!w || !h) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(sprite, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(sprite, 0, 0);
    tintCache.set(key, canvas);
    return canvas;
  } catch {
    tintCache.set(key, null);
    return null;
  }
}

/** 按精确公式烘焙基础颜色与透明度 */
export function getBloomMapped(
  sprite: HTMLImageElement,
  bloom: number,
  tint: { r: number; g: number; b: number; a: number },
): HTMLCanvasElement | null {
  const key = `${sourceKey(sprite)}|bloom|${bloom}|${tint.r},${tint.g},${tint.b},${tint.a}`;
  const hit = tintCache.get(key);
  if (hit !== undefined) return hit;
  const w = sprite.naturalWidth;
  const h = sprite.naturalHeight;
  if (!w || !h) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(sprite, 0, 0);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = clamp01(d[i] / 255 * bloom * tint.r) * 255;
      d[i + 1] = clamp01(d[i + 1] / 255 * bloom * tint.g) * 255;
      d[i + 2] = clamp01(d[i + 2] / 255 * bloom * tint.b) * 255;
      d[i + 3] = clamp01(d[i + 3] / 255 * tint.a) * 255;
    }
    ctx.putImageData(img, 0, 0);
    tintCache.set(key, canvas);
    return canvas;
  } catch {
    tintCache.set(key, null);
    return null;
  }
}

/** 按精确公式烘焙双色渐变因子 */
export function getTwoColorMapped(
  sprite: HTMLImageElement,
  black: { r: number; g: number; b: number },
  white: { r: number; g: number; b: number },
  blackBloom: number,
  whiteBloom: number,
  bloom: number,
  colorOffset: number,
  gradientSmooth: number,
  tint: { r: number; g: number; b: number; a: number },
): HTMLCanvasElement | null {
  const key = `${sourceKey(sprite)}|two|${black.r},${black.g},${black.b}|${white.r},${white.g},${white.b}|${blackBloom}|${whiteBloom}|${bloom}|${colorOffset}|${gradientSmooth}|${tint.r},${tint.g},${tint.b},${tint.a}`;
  const hit = tintCache.get(key);
  if (hit !== undefined) return hit;
  const w = sprite.naturalWidth;
  const h = sprite.naturalHeight;
  if (!w || !h) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(sprite, 0, 0);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const gs = gradientSmooth > 0 ? gradientSmooth : 1;
    const br = black.r * blackBloom * bloom * tint.r;
    const bg = black.g * blackBloom * bloom * tint.g;
    const bb = black.b * blackBloom * bloom * tint.b;
    const wr = white.r * whiteBloom * bloom * tint.r;
    const wg = white.g * whiteBloom * bloom * tint.g;
    const wb = white.b * whiteBloom * bloom * tint.b;
    for (let i = 0; i < d.length; i += 4) {
      const lum = Math.max(d[i], d[i + 1], d[i + 2]) / 255;
      let g = clamp01((lum + colorOffset - (0.5 - gs * 0.5)) / gs);
      g = g * g * (3 - 2 * g);
      d[i] = clamp01(br + (wr - br) * g) * 255;
      d[i + 1] = clamp01(bg + (wg - bg) * g) * 255;
      d[i + 2] = clamp01(bb + (wb - bb) * g) * 255;
      d[i + 3] = clamp01(d[i + 3] / 255 * tint.a) * 255;
    }
    ctx.putImageData(img, 0, 0);
    tintCache.set(key, canvas);
    return canvas;
  } catch {
    tintCache.set(key, null);
    return null;
  }
}
