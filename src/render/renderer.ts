import type { LoadedTheme, ResolvedConfig } from '@/types';
import { ClickEffect, SlideEffect } from '@render/scene';
import { setSilent, logError, logInit } from '@utils/log';
import { LinearSurface } from '@render/surface';
import type { Surface } from '@render/surface';
import { GpuSurface } from '@render/gpu';

/** 光标样式标签编号 */
const CURSOR_STYLE_ID = 'ss-cursor-style';
/** 点击特效最大并发数量 */
const MAX_CLICK_EFFECTS = 7;
/** 点击特效回收进池的秒数 */
const FX_LIFE_TIME = 1.0;
/** 池中实例销毁的秒数 */
const FX_DESTROY_TIME = 10.0;
/** 点击特效默认缩放系数 */
const CLICK_SCALE = 0.75;

/** 特效渲染器 */
export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;
  private surface!: Surface;
  private gpu: GpuSurface | null = null;
  backend = 'canvas';
  private config: ResolvedConfig;
  private theme: LoadedTheme;

  private clicks: { fx: ClickEffect; downTime: number }[] = [];
  private clickPool: { fx: ClickEffect; downTime: number }[] = [];
  private slide: SlideEffect | null = null;

  private raf = 0;
  private lastT = 0;
  private destroyed = false;
  private W = 0;
  private H = 0;
  private DPR = 1;
  private cursorStyle: HTMLStyleElement | null = null;
  /** 由事件设置的屏蔽标志 */
  private blocked = false;

  /** 点击特效的像素缩放倍率 */
  private clickScale: number;
  /** 拖尾特效的像素缩放倍率 */
  private trailScale: number;

  /** 手动触发入口 */
  constructor(config: ResolvedConfig, theme: LoadedTheme) {
    this.config = config;
    this.theme = theme;
    setSilent(config.silent);
    this.clickScale = (theme.clickScale?.[0] ?? 1) * config.scale * CLICK_SCALE;
    this.trailScale = (theme.trailScale?.[0] ?? 1) * config.scale;

    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, {
      position: 'fixed',
      top: '0',
      left: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: String(config.zIndex),
    });
    document.body.appendChild(this.canvas);

    let backend = 'canvas';
    if (config.backend !== 'canvas') {
      const gl = this.canvas.getContext('webgl2', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
      });
      if (gl) {
        try {
          const gpu = new GpuSurface(1, 1, gl);
          if (gpu.supported) {
            this.gpu = gpu;
            this.surface = gpu;
            backend = 'webgl2';
          } else {
            gpu.destroy();
            logError('webgl2 float buffer unavailable');
          }
        } catch (err) {
          logError('webgl2 init failed', err);
        }
        if (!this.gpu) {
          this.canvas.remove();
          this.canvas = document.createElement('canvas');
          Object.assign(this.canvas.style, {
            position: 'fixed',
            top: '0',
            left: '0',
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: String(config.zIndex),
          });
          document.body.appendChild(this.canvas);
        }
      }
    }
    if (!this.gpu) {
      const ctx = this.canvas.getContext('2d');
      if (!ctx) throw new Error('ss-cursor: canvas 2d unavailable');
      this.ctx = ctx;
      this.surface = new LinearSurface(1, 1);
    }
    this.backend = backend;

    if (config.replaceCursor) this.applyCursor();

    this.resize();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    window.addEventListener('beforeunload', this.handleBeforeUnload);

    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    logInit(`${theme.name} ${this.backend}`);
  }

  /** 屏蔽特效 */
  block(enabled: boolean): void {
    this.blocked = enabled;
    if (enabled) this.slide?.end();
  }

  /** 清空活动与池化实例 */
  forceClear(): void {
    for (const item of this.clicks) item.fx.destroy();
    this.clicks = [];
    for (const item of this.clickPool) item.fx.destroy();
    this.clickPool = [];
    this.slide?.destroy();
    this.slide = null;
  }

  /** 在指定坐标触发一次点击特效 */
  trigger(x: number, y: number): void {
    if (this.destroyed || this.blocked || this.config.disableClick || this.clicks.length >= MAX_CLICK_EFFECTS) return;
    try {
      const now = performance.now() / 1000;
      let fx: ClickEffect | null = null;
      while (this.clickPool.length > 0) {
        const item = this.clickPool.shift()!;
        if (now - item.downTime <= FX_DESTROY_TIME) {
          fx = item.fx;
          break;
        }
        item.fx.destroy();
      }
      if (!fx) fx = new ClickEffect(this.theme.click, this.theme.sprites);
      fx.trigger(x, y);
      this.clicks.push({ fx, downTime: now });
    } catch (err) {
      logError('trigger failed', err);
    }
  }

  /** 程序化开始拖动 */
  beginDrag(x: number, y: number): void {
    if (this.destroyed || this.blocked || this.config.disableTrail) return;
    if (!this.slide) {
      this.slide = new SlideEffect(
        this.theme.trail,
        this.theme.sprites,
        this.config.holdDelay / 1000,
      );
    }
    this.slide.begin(x, y);
  }

  /** 程序化更新拖动位置 */
  moveDrag(x: number, y: number): void {
    if (this.destroyed || this.config.disableTrail) return;
    if (!this.slide) return;
    this.slide.move(x, y);
  }

  /** 程序化结束拖动 */
  endDrag(): void {
    if (this.destroyed) return;
    this.slide?.end();
  }

  private resize(): void {
    this.DPR = Math.min(window.devicePixelRatio || 1, 2);
    this.W = document.documentElement.clientWidth;
    this.H = document.documentElement.clientHeight;
    this.canvas.width = Math.round(this.W * this.DPR);
    this.canvas.height = Math.round(this.H * this.DPR);
    this.surface.resize(this.canvas.width, this.canvas.height);
  }

  private handleResize = (): void => this.resize();

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || this.blocked) return;
    this.trigger(e.clientX, e.clientY);
    if (this.config.disableTrail) return;

    if (!this.slide) {
      this.slide = new SlideEffect(
        this.theme.trail,
        this.theme.sprites,
        this.config.holdDelay / 1000,
      );
    }
    this.slide.begin(e.clientX, e.clientY);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.slide) return;
    this.slide.move(e.clientX, e.clientY);
  };

  private handlePointerUp = (): void => {
    this.slide?.end();
  };

  private handleBlur = (): void => {
    this.slide?.end();
  };

  private handleVisibility = (): void => {
    if (document.hidden) this.handleBlur();
  };

  private handleBeforeUnload = (): void => {
    this.destroy();
  };

  private loop = (now: number): void => {
    if (this.destroyed) return;
    const dt = Math.max(0, Math.min((now - this.lastT) / 1000, 0.05));
    this.lastT = now;

    if (document.pointerLockElement) this.endDrag();
    const surface = this.surface;
    surface.clear();
    const { trailWidthScale } = this.config;

    const nowSec = now / 1000;
    for (let i = this.clicks.length - 1; i >= 0; i--) {
      const item = this.clicks[i];
      item.fx.update(dt, this.clickScale * this.DPR);
      item.fx.draw(surface);
      if (nowSec - item.downTime > FX_LIFE_TIME || item.fx.done) {
        item.fx.destroy();
        this.clicks.splice(i, 1);
        this.clickPool.push({ fx: item.fx, downTime: nowSec });
      }
    }
    while (this.clickPool.length > 0 && nowSec - this.clickPool[0].downTime > FX_DESTROY_TIME) {
      this.clickPool.shift()?.fx.destroy();
    }

    if (this.slide) {
      this.slide.update(dt, this.trailScale * this.DPR, trailWidthScale);
      this.slide.draw(surface);
    }
    if (this.gpu) this.gpu.present();
    else if (this.ctx) surface.present(this.ctx);

    this.raf = requestAnimationFrame(this.loop);
  };

  /** 注入自定义光标样式 */
  private applyCursor(): void {
    const cursorUrl = this.theme.cursorImage
      ?.replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"') ?? '';
    const pointerUrl = this.theme.cursorPointerImage
      ?.replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"') ?? '';

    const cursorRule = cursorUrl
      ? `html, html * { cursor: url("${cursorUrl}") 3 1, auto !important; }`
      : '';
    const pointerRule = pointerUrl
      ? `html a, html button, html [role="button"], html input[type="button"],`
        + ` html input[type="submit"], html select, html label`
        + ` { cursor: url("${pointerUrl}") 5 0, pointer !important; }`
      : '';
    this.cursorStyle = document.createElement('style');
    this.cursorStyle.id = CURSOR_STYLE_ID;
    this.cursorStyle.textContent = `${cursorRule}\n${pointerRule}`;
    document.head.appendChild(this.cursorStyle);
  }

  /** 销毁实例并移除全部监听 */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);

    this.cursorStyle?.remove();
    this.cursorStyle = null;
    this.gpu?.destroy();
    this.gpu = null;
    this.canvas.remove();

    for (const item of this.clicks) item.fx.destroy();
    this.clicks = [];
    for (const item of this.clickPool) item.fx.destroy();
    this.clickPool = [];
    this.slide?.destroy();
    this.slide = null;
  }
}
