/** 十六进制颜色转 rgb 分量 */
export function hexToRgb(hex: string): [number, number, number] {
  const raw = hex.replace('#', '');
  const full = raw.length === 3
    ? raw.split('').map((item) => item + item).join('')
    : raw;
  const value = Number.parseInt(full, 16);
  if (Number.isNaN(value)) return [255, 255, 255];
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** 生成带透明度的颜色字符串 */
export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** 十六进制颜色转归一化分量 */
export function hexToUnit(hex: string): { r: number; g: number; b: number } {
  const [r, g, b] = hexToRgb(hex);
  return { r: r / 255, g: g / 255, b: b / 255 };
}

/** 混合两个十六进制颜色 */
export function mixHex(first: string, second: string, weight: number): string {
  const a = hexToRgb(first);
  const b = hexToRgb(second);
  const t = Math.max(0, Math.min(1, weight));
  const channels = a.map((value, index) => Math.round(value + (b[index] - value) * t));
  return `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}
