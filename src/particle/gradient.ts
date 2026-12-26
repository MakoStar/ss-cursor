import type { GradientData, RGBA } from '@/types';
import { Gradient } from '@particle/curve';

/** 曲线数据 */
export class MinMaxGradient {
  private state: number;
  private min: RGBA;
  private max: RGBA;
  private gradient: Gradient;

  constructor(data?: GradientData) {
    this.state = data?.s ?? 0;
    this.min = data?.min ?? { r: 1, g: 1, b: 1, a: 1 };
    this.max = data?.max ?? { r: 1, g: 1, b: 1, a: 1 };
    this.gradient = new Gradient(data);
  }

  /** 按生命周期与种子采样颜色 */
  sample(t: number, rnd: number, out: RGBA): void {
    switch (this.state) {
      case 0:
        out.r = this.max.r;
        out.g = this.max.g;
        out.b = this.max.b;
        out.a = this.max.a;
        return;
      case 1:
      case 3:
        this.gradient.sample(t, out);
        return;
      case 2:
        out.r = this.min.r + (this.max.r - this.min.r) * rnd;
        out.g = this.min.g + (this.max.g - this.min.g) * rnd;
        out.b = this.min.b + (this.max.b - this.min.b) * rnd;
        out.a = this.min.a + (this.max.a - this.min.a) * rnd;
        return;
      case 4:
        out.r = this.min.r + (this.max.r - this.min.r) * rnd;
        out.g = this.min.g + (this.max.g - this.min.g) * rnd;
        out.b = this.min.b + (this.max.b - this.min.b) * rnd;
        out.a = this.min.a + (this.max.a - this.min.a) * rnd;
        return;
      default:
        this.gradient.sample(t, out);
    }
  }
}
