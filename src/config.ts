import type { ResolvedConfig, TouchEffectOptions } from '@/types';

/** 资源根目录 */
export const assetRoot = new URL('@assets/', import.meta.url).href;

/** 判断今天是否落在日期区间内 */
export function inDateRange(from: [number, number], to: [number, number]): boolean {
  const now = new Date();
  const cur = (now.getMonth() + 1) * 100 + now.getDate();
  return cur >= from[0] * 100 + from[1] && cur <= to[0] * 100 + to[1];
}

/** 默认配置 */
const DEFAULTS: ResolvedConfig = {
  themeName: 'auto',
  customThemes: [],
  scale: 1,
  trailWidthScale: 1,
  holdDelay: 0,
  zIndex: 2147483647,
  replaceCursor: true,
  disableClick: false,
  disableTrail: false,
  alwaysTrail: false,
  silent: false,
  backend: 'auto',
};

/** 合并用户配置与默认配置 */
export function resolveConfig(options?: TouchEffectOptions): ResolvedConfig {
  if (!options) return { ...DEFAULTS };
  return {
    themeName: options.theme ?? DEFAULTS.themeName,
    customThemes: options.customThemes ?? DEFAULTS.customThemes,
    scale: options.scale ?? DEFAULTS.scale,
    trailWidthScale: options.trailWidthScale ?? DEFAULTS.trailWidthScale,
    holdDelay: options.holdDelay ?? DEFAULTS.holdDelay,
    zIndex: options.zIndex ?? DEFAULTS.zIndex,
    replaceCursor: options.replaceCursor ?? DEFAULTS.replaceCursor,
    disableClick: options.disableClick ?? DEFAULTS.disableClick,
    disableTrail: options.disableTrail ?? DEFAULTS.disableTrail,
    alwaysTrail: options.alwaysTrail ?? DEFAULTS.alwaysTrail,
    silent: options.silent ?? DEFAULTS.silent,
    backend: options.backend ?? DEFAULTS.backend,
  };
}
