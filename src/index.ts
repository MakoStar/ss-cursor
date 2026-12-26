import type {
  LoadedTheme,
  ParticleSystemEntry,
  ThemeDefinition,
  TouchEffectOptions,
} from '@/types';
import { resolveConfig } from '@/config';
import { resolveTheme } from '@utils/loader';
import { Renderer } from '@render/renderer';
import { BUILTIN_THEMES } from '@themes/index';
import { setSilent, logDestroy, logError } from '@utils/log';

export type {
  ThemeDefinition,
  LoadedTheme,
  TouchEffectOptions,
  ParticleSystemEntry,
} from '@/types';

/** 当前活动实例的计数 */
let activeCount = 0;

/** 实例句柄 */
export interface TouchEffectHandle {
  /** 销毁实例 */
  destroy(): void;
  /** 在指定坐标放一次点击特效 */
  trigger(x: number, y: number): void;
  /** 程序化开始拖动 */
  beginDrag(x: number, y: number): void;
  /** 程序化更新拖动位置 */
  moveDrag(x: number, y: number): void;
  /** 程序化结束拖动 */
  endDrag(): void;
  /** 屏蔽特效 */
  block(enabled: boolean): void;
  /** 清除实例 */
  forceClear(): void;
  /** 当前主题名 */
  readonly theme: string;
  /** 当前渲染后端 */
  readonly backend: string;
}

/** 异步初始化触摸特效 */
export async function initTouchEffect(
  options?: TouchEffectOptions,
): Promise<TouchEffectHandle> {
  const config = resolveConfig(options);
  setSilent(config.silent);

  if (activeCount > 0) {
    logError(`already ${activeCount} active instance(s) on this page`);
  }

  let theme: LoadedTheme;
  try {
    theme = await resolveTheme(config.themeName, config.customThemes, BUILTIN_THEMES);
  } catch (err) {
    logError('theme load failed', err);
    throw err;
  }

  const renderer = new Renderer(config, theme);
  activeCount++;

  return {
    theme: theme.name,
    get backend() {
      return renderer.backend;
    },
    trigger: (x, y) => renderer.trigger(x, y),
    beginDrag: (x, y) => renderer.beginDrag(x, y),
    moveDrag: (x, y) => renderer.moveDrag(x, y),
    endDrag: () => renderer.endDrag(),
    block: (enabled) => renderer.block(enabled),
    forceClear: () => renderer.forceClear(),
    destroy: () => {
      renderer.destroy();
      activeCount = Math.max(0, activeCount - 1);
      logDestroy();
    },
  };
}

/** 同步返回句柄并异步启动 */
export function initTouchEffectSync(
  options?: TouchEffectOptions,
): TouchEffectHandle {
  const config = resolveConfig(options);
  setSilent(config.silent);

  let renderer: Renderer | null = null;
  let destroyed = false;
  let name = config.themeName;
  let backend = 'canvas';

  resolveTheme(config.themeName, config.customThemes, BUILTIN_THEMES)
    .then((theme) => {
      name = theme.name;
      if (destroyed) return;
      renderer = new Renderer(config, theme);
      backend = renderer.backend;
    })
    .catch((err) => logError('theme load failed', err));

  return {
    get theme() {
      return name;
    },
    get backend() {
      return backend;
    },
    trigger: (x, y) => renderer?.trigger(x, y),
    beginDrag: (x, y) => renderer?.beginDrag(x, y),
    moveDrag: (x, y) => renderer?.moveDrag(x, y),
    endDrag: () => renderer?.endDrag(),
    block: (enabled) => renderer?.block(enabled),
    forceClear: () => renderer?.forceClear(),
    destroy: () => {
      destroyed = true;
      if (renderer) {
        renderer.destroy();
        logDestroy();
      }
    },
  };
}

/** 触摸特效实例 */
export interface TouchEffectInstance extends TouchEffectHandle {
  /** 初始化并加载主题 */
  init(): Promise<TouchEffectHandle>;
}

/** 创建触摸特效实例 */
export function createTouchEffect(options?: TouchEffectOptions): TouchEffectInstance {
  let handle: TouchEffectHandle | null = null;
  let pending: Promise<TouchEffectHandle> | null = null;
  let destroyed = false;

  const init = (): Promise<TouchEffectHandle> => {
    if (pending) return pending;
    destroyed = false;
    pending = initTouchEffect(options)
      .then((next) => {
        if (destroyed) {
          next.destroy();
          return next;
        }
        handle = next;
        return next;
      })
      .catch((err) => {
        pending = null;
        throw err;
      });
    return pending;
  };

  return {
    init,
    get theme() {
      return handle?.theme ?? options?.theme ?? 'auto';
    },
    get backend() {
      return handle?.backend ?? 'canvas';
    },
    trigger: (x, y) => handle?.trigger(x, y),
    beginDrag: (x, y) => handle?.beginDrag(x, y),
    moveDrag: (x, y) => handle?.moveDrag(x, y),
    endDrag: () => handle?.endDrag(),
    block: (enabled) => handle?.block(enabled),
    forceClear: () => handle?.forceClear(),
    destroy: () => {
      destroyed = true;
      handle?.destroy();
      handle = null;
      pending = null;
    },
  };
}

/** 内置主题按年份分组 */
export const THEME_YEARS = ['2025', '2026'] as const;

/** 按年份取主题省略年份返回全部主题 */
export function getThemesByYear(year?: string): ThemeDefinition[] {
  if (!year) return BUILTIN_THEMES.slice();
  return BUILTIN_THEMES.filter((t) => t.year === year);
}

/** 包主入口别名同步返回句柄 */
export const createStellaTouchFx = initTouchEffectSync;
/** 包主入口别名等待贴图加载完成 */
export const mountStellaTouchFx = initTouchEffect;

export { BUILTIN_THEMES } from '@themes/index';
export {
  defaultTheme,
  christmas2025,
  christmas2026,
  newyear2026,
  summer2026,
} from '@themes/index';
export { ParticleSystem } from '@particle/system';
export { Trail } from '@render/trail';
export { ClickEffect, SlideEffect } from '@render/scene';
export { MinMaxCurve, AnimationCurve } from '@particle/curve';
export { MinMaxGradient } from '@particle/gradient';
export { getTinted, TAU, rand } from '@utils/math';
export { LinearSurface } from '@render/surface';
export { GpuSurface } from '@render/gpu';
