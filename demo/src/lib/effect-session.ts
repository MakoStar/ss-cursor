import type { TouchEffectInstance, TouchModule } from './types';

/** 特效实例会话管理 */
export class EffectSession {
  private controller: TouchEffectInstance | null = null;
  private buildId = 0;

  constructor(private readonly mod: TouchModule) {}

  /** 按选项重建实例并丢弃过期初始化 */
  async mount(options: Record<string, unknown>): Promise<{ theme: string; backend: string } | null> {
    const id = ++this.buildId;
    this.destroyCurrent();
    const controller = this.mod.createTouchEffect(options);
    this.controller = controller;
    try {
      await controller.init();
    } catch (err) {
      controller.destroy();
      if (this.controller === controller) this.controller = null;
      throw err;
    }
    if (id !== this.buildId) {
      controller.destroy();
      if (this.controller === controller) this.controller = null;
      return null;
    }
    return { theme: controller.theme, backend: controller.backend };
  }

  /** 在指定位置放一次点击特效 */
  trigger(x: number, y: number): void {
    this.controller?.trigger(x, y);
  }

  /** 销毁并递增构建号 */
  destroy(): void {
    this.buildId++;
    this.destroyCurrent();
  }

  /** 销毁当前实例 */
  private destroyCurrent(): void {
    if (!this.controller) return;
    this.controller.destroy();
    this.controller = null;
  }
}
