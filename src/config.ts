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
  gameCursor: true,
  clickEffect: true,
  trailEffect: true,
  holdEffect: true,
  colorTrail: true,
  scatterTrail: true,
  followTrail: false,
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
    gameCursor: options.gameCursor ?? DEFAULTS.gameCursor,
    clickEffect: options.clickEffect ?? DEFAULTS.clickEffect,
    trailEffect: options.trailEffect ?? DEFAULTS.trailEffect,
    holdEffect: options.holdEffect ?? DEFAULTS.holdEffect,
    colorTrail: options.colorTrail ?? DEFAULTS.colorTrail,
    scatterTrail: options.scatterTrail ?? DEFAULTS.scatterTrail,
    followTrail: options.followTrail ?? DEFAULTS.followTrail,
    silent: options.silent ?? DEFAULTS.silent,
    backend: options.backend ?? DEFAULTS.backend,
  };
}
