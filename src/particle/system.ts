import type { ParticleSystemEntry, RGBA } from '@/types';
import { MinMaxCurve } from '@particle/curve';
import { MinMaxGradient } from '@particle/gradient';
import type { LinearTexture } from '@render/color';
import { bakeMaterialTexture, srgbToLinear } from '@render/color';
import type { Surface } from '@render/surface';
import { GRAVITY, TAU, rand } from '@utils/math';

/** 运行中的粒子数据结构 */
export interface Particle {
  alive: boolean;
  age: number;
  life: number;
  /** 相对发射器的横向偏移 */
  ox: number;
  oy: number;
  /** 脱离发射器时的世界横坐标 */
  wx: number;
  wy: number;
  vx: number;
  vy: number;
  /** 粒子起始尺寸单位 */
  size: number;
  /** 当前绘制尺寸 */
  drawSize: number;
  rot: number;
  seed: number;
  /** 各模块独立随机种子 与 Unity 逐模块取随机一致 */
  sizeSeed: number;
  speedSeed: number;
  rotSeed: number;
  clampSeed: number;
  colorSeed: number;
  spinSeed: number;
  rowSeed: number;
  /** 序列帧独立随机种子 */
  uvSeed: number;
  r: number;
  g: number;
  b: number;
  a: number;
  /** 序列帧下标 */
  frame: number;
  /** 相邻帧混合权重 */
  frameBlend: number;
}

/** 粒子池单系统上限 */
const POOL_LIMIT = 128;

function createParticle(): Particle {
  return {
    alive: false,
    age: 0,
    life: 1,
    ox: 0,
    oy: 0,
    wx: 0,
    wy: 0,
    vx: 0,
    vy: 0,
    size: 1,
    drawSize: 1,
    rot: 0,
    seed: Math.random(),
    sizeSeed: Math.random(),
    speedSeed: Math.random(),
    rotSeed: Math.random(),
    clampSeed: Math.random(),
    colorSeed: Math.random(),
    spinSeed: Math.random(),
    rowSeed: Math.random(),
    uvSeed: Math.random(),
    r: 1,
    g: 1,
    b: 1,
    a: 1,
    frame: 0,
    frameBlend: 0,
  };
}

/** 曲线数据 */
export class ParticleSystem {
  readonly entry: ParticleSystemEntry;
  private _sprite: HTMLImageElement | null = null;
  private _texture: LinearTexture | null = null;

  /** 设置贴图并按材质烘焙线性数据 */
  get sprite(): HTMLImageElement | null {
    return this._sprite;
  }

  set sprite(value: HTMLImageElement | null) {
    this._sprite = value;
    this._texture = value ? bakeMaterialTexture(value, this.entry) : null;
  }

  get linearTexture(): LinearTexture | null {
    return this._texture;
  }

  private particles: Particle[] = [];
  private time = 0;
  private emitAccum = 0;
  private distAccum = 0;
  private burstIndex = 0;
  private active = 0;
  private started = false;

  private x = 0;
  private y = 0;
  private lastX = 0;
  private lastY = 0;

  private lifetime: MinMaxCurve;
  private speed: MinMaxCurve;
  private size: MinMaxCurve;
  private rotation: MinMaxCurve;
  private startColor: MinMaxGradient;
  private gravity: MinMaxCurve;
  private sizeOverLife: MinMaxCurve;
  private colorOverLife: MinMaxGradient;
  private rotationOverLife: MinMaxCurve;

  private rate: MinMaxCurve;
  private rateDistance: MinMaxCurve;
  private clampMagnitude: MinMaxCurve;
  private frameOverTime: MinMaxCurve;
  private startFrame: MinMaxCurve;

  private tmpColor: RGBA = { r: 1, g: 1, b: 1, a: 1 };
  private tmpStart: RGBA = { r: 1, g: 1, b: 1, a: 1 };

  constructor(entry: ParticleSystemEntry) {
    this.entry = entry;
    const init = entry.initial;
    this.lifetime = new MinMaxCurve(init.lifetime);
    this.speed = new MinMaxCurve(init.speed);
    this.size = new MinMaxCurve(init.size);
    this.rotation = new MinMaxCurve(init.rotation);
    this.startColor = new MinMaxGradient(init.color);
    this.gravity = new MinMaxCurve(init.gravity);

    this.sizeOverLife = entry.size ? new MinMaxCurve(entry.size) : new MinMaxCurve({ s: 0, v: 1 });
    this.colorOverLife = new MinMaxGradient(entry.color);
    this.rotationOverLife = new MinMaxCurve(entry.rotation);

    this.rate = new MinMaxCurve(entry.emission?.rate);
    this.rateDistance = new MinMaxCurve(entry.emission?.distance);
    this.clampMagnitude = new MinMaxCurve(entry.clampVelocity?.magnitude);
    this.frameOverTime = new MinMaxCurve(entry.uv?.frameOverTime);
    this.startFrame = new MinMaxCurve(entry.uv?.startFrame);

    const pool = Math.max(1, Math.min(init.maxParticles || 32, POOL_LIMIT));
    for (let i = 0; i < pool; i++) this.particles.push(createParticle());
  }

  /** 仅绘制拖尾时不画粒子本体 */
  get drawsParticles(): boolean {
    return this.entry.renderMode !== 5;
  }

  get aliveCount(): number {
    return this.active;
  }

  /** 是否播放完毕 */
  get done(): boolean {
    if (!this.started) return false;
    return this.active === 0 && this.burstIndex >= (this.entry.emission?.bursts?.length ?? 0);
  }

  /** 触发一次特效会把已有粒子清空 */
  trigger(x: number, y: number): void {
    this.reset();
    this.started = true;
    this.setPosition(x, y);
    this.lastX = x;
    this.lastY = y;
  }

  /** 重置到未播放状态 */
  reset(): void {
    for (const p of this.particles) p.alive = false;
    this.time = 0;
    this.emitAccum = 0;
    this.distAccum = 0;
    this.burstIndex = 0;
    this.active = 0;
    this.started = false;
  }

  /** 更新发射器位置 */
  setPosition(x: number, y: number): void {
    this.lastX = this.x;
    this.lastY = this.y;
    this.x = x;
    this.y = y;
  }

  /** 停止发射已有粒子继续播完 */
  stop(): void {
    this.started = true;
  }

  /** 曲线数据 */
  update(dt: number, scale: number, emitting: boolean): void {
    const entry = this.entry;
    const delay = entry.delay ?? 0;
    const speed = entry.simulationSpeed ?? 1;
    const step = dt * speed;
    this.time += step;

    if (this.time < delay) {
      this.updateAlive(step, scale);
      return;
    }
    if (!this.started) this.started = true;

    const local = this.time - delay;

    const bursts = entry.emission?.bursts;
    if (bursts && bursts.length > 0) {
      while (
        this.burstIndex < bursts.length
        && local >= bursts[this.burstIndex].time
      ) {
        const birthAge = local - bursts[this.burstIndex].time - step;
        for (let i = 0; i < bursts[this.burstIndex].count; i++) {
          this.emit(scale, birthAge);
        }
        this.burstIndex++;
      }
    }

    if (emitting && entry.emission) {
      const rate = this.rate.sample(0, Math.random());
      if (rate > 0) {
        this.emitAccum += rate * step;
        while (this.emitAccum >= 1) {
          this.emitAccum -= 1;
          this.emit(scale);
        }
      }

      const perUnit = this.rateDistance.sample(0, Math.random());
      if (perUnit > 0) {
        const dx = this.x - this.lastX;
        const dy = this.y - this.lastY;
        this.distAccum += Math.hypot(dx, dy) * perUnit;
        while (this.distAccum >= 1) {
          this.distAccum -= 1;
          this.emit(scale);
        }
      }
    } else {
      this.emitAccum = 0;
      this.distAccum = 0;
    }

    this.lastX = this.x;
    this.lastY = this.y;
    this.updateAlive(step, scale);
  }

  /** 推进存活粒子并刷新可视化属性 */
  private updateAlive(dt: number, scale: number): void {
    const clamp = this.entry.clampVelocity;
    const drag = clamp?.drag ?? 0;
    const gravity = this.gravity.sample(0, 0.5) * GRAVITY * scale;

    let alive = 0;
    for (const p of this.particles) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.alive = false;
        continue;
      }
      alive++;

      p.vy += gravity * dt;
      if (drag > 0) {
        let k = drag;
        if (clamp?.dragBySize) k *= p.size || 1;
        if (clamp?.dragByVelocity) k *= Math.hypot(p.vx, p.vy) / Math.max(0.001, scale);
        const factor = Math.max(0, 1 - k * dt);
        p.vx *= factor;
        p.vy *= factor;
      }
      const t = p.age / p.life;
      if (clamp) {
        const limit = this.clampMagnitude.sample(t, p.clampSeed) * scale;
        if (limit > 0) {
          const v = Math.hypot(p.vx, p.vy);
          if (v > limit) {
            const d = clamp.dampen;
            const nv = d > 0 ? limit + (v - limit) * Math.pow(1 - Math.min(1, d), dt * 20) : limit;
            const k = nv / v;
            p.vx *= k;
            p.vy *= k;
          }
        }
      }
      if (this.entry.detachEmitter) {
        p.wx += p.vx * dt;
        p.wy += p.vy * dt;
      } else {
        p.ox += p.vx * dt;
        p.oy += p.vy * dt;
      }
      const sizeMul = this.sizeOverLife.sample(t, p.sizeSeed);
      p.drawSize = p.size * scale * sizeMul;

      this.startColor.sample(0, p.colorSeed, this.tmpStart);
      this.colorOverLife.sample(t, p.colorSeed, this.tmpColor);
      p.r = this.tmpStart.r * this.tmpColor.r;
      p.g = this.tmpStart.g * this.tmpColor.g;
      p.b = this.tmpStart.b * this.tmpColor.b;
      p.a = this.tmpStart.a * this.tmpColor.a;

      p.rot += this.rotationOverLife.sample(t, p.spinSeed) * dt;

      const uv = this.entry.uv;
      if (uv) {
        const singleRow = uv.animation === 1;
        const total = singleRow ? uv.tilesX : uv.tilesX * uv.tilesY;
        const base = Math.round(this.startFrame.sample(0, p.seed));
        const f = this.frameOverTime.sample(t, p.uvSeed);
        const pos = base + f * total;
        const index = Math.floor(pos);
        const local = ((index % total) + total) % total;
        if (singleRow) {
          const row = uv.rowMode === 1
            ? Math.floor(p.rowSeed * uv.tilesY)
            : (uv.rowIndex ?? 0);
          p.frame = local + row * uv.tilesX;
          p.frameBlend = 0;
        } else {
          p.frame = local;
          p.frameBlend = 0;
        }
      } else {
        p.frame = 0;
        p.frameBlend = 0;
      }
    }
    this.active = alive;
  }

  /** 发射一个粒子 可指定当前帧内的初始年龄 */
  private emit(scale: number, ageOffset = 0): void {
    let slot: Particle | null = null;
    for (const p of this.particles) {
      if (!p.alive) {
        slot = p;
        break;
      }
    }
    if (!slot) return;

    slot.alive = true;
    slot.age = ageOffset;
    slot.seed = Math.random();
    slot.sizeSeed = Math.random();
    slot.speedSeed = Math.random();
    slot.rotSeed = Math.random();
    slot.clampSeed = Math.random();
    slot.colorSeed = Math.random();
    slot.spinSeed = Math.random();
    slot.rowSeed = Math.random();
    slot.uvSeed = Math.random();
    slot.life = Math.max(0.01, this.lifetime.sample(0, slot.seed));
    slot.size = this.size.sample(0, slot.sizeSeed);
    slot.frame = 0;
    slot.frameBlend = 0;
    slot.rot = this.rotation.sample(0, slot.rotSeed);

    const shape = this.entry.shape;
    let ox = 0;
    let oy = 0;
    let angle = 0;
    if (shape) {
      const thickness = shape.radiusThickness ?? 1;
      const radius = shape.radius * scale * (1 - thickness + thickness * Math.sqrt(Math.random()));
      angle = Math.random() * TAU;
      ox = Math.cos(angle) * radius;
      oy = Math.sin(angle) * radius;
    }
    slot.ox = ox;
    slot.oy = oy;
    slot.wx = this.x + ox;
    slot.wy = this.y + oy;

    const move = this.speed.sample(0, slot.speedSeed) * scale;
    const dir = this.shapeVelocity(move, angle);
    slot.vx = dir.vx;
    slot.vy = dir.vy;

    slot.drawSize = slot.size * scale;
    slot.r = 1;
    slot.g = 1;
    slot.b = 1;
    slot.a = 1;
  }

  /** 按形状类型计算初速度方向 */
  private shapeVelocity(speed: number, angle: number): { vx: number; vy: number } {
    const shape = this.entry.shape;
    if (!shape) return { vx: 0, vy: 0 };

    if (shape.type === 4) {
      const maxAngle = Math.min(180, shape.angle ?? 0) * (Math.PI / 180);
      const cosMax = Math.cos(maxAngle);
      const theta = Math.acos(1 - Math.random() * (1 - cosMax));
      const phi = Math.random() * TAU;
      const planar = speed * Math.sin(theta);
      return { vx: Math.cos(phi) * planar, vy: Math.sin(phi) * planar };
    }
    if (shape.type === 10) {
      return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
    }
    return { vx: 0, vy: 0 };
  }

  /** 遍历存活粒子 */
  forEachAlive(fn: (p: Particle) => void): void {
    for (const p of this.particles) {
      if (p.alive) fn(p);
    }
  }

  /** 取全部粒子供拖尾追踪使用 */
  all(): Particle[] {
    return this.particles;
  }

  /** 在线性空间绘制全部存活粒子 */
  draw(surface: Surface): void {
    const tex = this._texture;
    if (!tex) return;
    const uv = this.entry.uv;
    const tilesX = uv?.tilesX ?? 1;
    const tilesY = uv?.tilesY ?? 1;
    const fw = tex.w / tilesX;
    const fh = tex.h / tilesY;
    const blend = this.entry.blend;
    const color: RGBA = { r: 1, g: 1, b: 1, a: 1 };
    const flipRows = this.entry.flipRows === true && tilesY > 1;

    for (const p of this.particles) {
      if (!p.alive) continue;
      const size = p.drawSize;
      if (size < 0.5 || p.a <= 0.004) continue;
      color.r = srgbToLinear(p.r);
      color.g = srgbToLinear(p.g);
      color.b = srgbToLinear(p.b);
      color.a = p.a;
      const col = p.frame % tilesX;
      const row = Math.floor(p.frame / tilesX) % tilesY;
      const pngRow = flipRows ? tilesY - 1 - row : row;
      const px = this.entry.detachEmitter ? p.wx : this.x + p.ox;
      const py = this.entry.detachEmitter ? p.wy : this.y + p.oy;
      surface.blendQuad(tex, col * fw, pngRow * fh, fw, fh, px, py, size, p.rot, color, blend);
    }
  }
}

/** 供调试与自定义主题使用 */
export { rand, TAU };
