import type { ParticleSystemEntry } from '@/types';
import type { TrailConfig } from '@render/trail';
import type { ParticleSystem } from '@particle/system';
import { ParticleSystem as Ps } from '@particle/system';
import { Trail, trailLifetime } from '@render/trail';
import { MinMaxCurve } from '@particle/curve';
import { bakeMaterialTexture } from '@render/color';
import type { Surface } from '@render/surface';

/** 主题贴图集合 */
export type SpriteMap = Record<string, HTMLImageElement>;

function buildSystems(
  entries: ParticleSystemEntry[],
  sprites: SpriteMap,
): ParticleSystem[] {
  const out: ParticleSystem[] = [];
  for (const entry of entries) {
    const ps = new Ps(entry);
    ps.sprite = sprites[entry.texture] ?? null;
    out.push(ps);
  }
  return out;
}

/** 一次点击产生的完整特效 */
export class ClickEffect {
  private systems: ParticleSystem[];

  constructor(entries: ParticleSystemEntry[], sprites: SpriteMap) {
    this.systems = buildSystems(entries, sprites);
  }

  /** 在指定位置触发 */
  trigger(x: number, y: number): void {
    for (const ps of this.systems) ps.trigger(x, y);
  }

  /** 推进一帧 */
  update(dt: number, scale: number): void {
    for (const ps of this.systems) ps.update(dt, scale, false);
  }

  /** 存活粒子总数 */
  get aliveCount(): number {
    let n = 0;
    for (const ps of this.systems) n += ps.aliveCount;
    return n;
  }

  /** 是否播放完毕 */
  get done(): boolean {
    for (const ps of this.systems) {
      if (!ps.done) return false;
    }
    return true;
  }

  /** 绘制叠加层放最后 */
  draw(surface: Surface): void {
    for (const ps of this.systems) {
      if (ps.entry.blend !== 'add') ps.draw(surface);
    }
    for (const ps of this.systems) {
      if (ps.entry.blend === 'add') ps.draw(surface);
    }
  }

  /** 回收入池 */
  destroy(): void {
    for (const ps of this.systems) ps.reset();
  }
}

/** 拖动拖尾场景含粒子与指针拖尾 */
export class SlideEffect {
  private systems: ParticleSystem[] = [];
  private trails: {
    trail: Trail;
    blend: 'add' | 'alpha';
    baseWidth: number;
  }[] = [];
  private active = false;
  /** 隐藏时暂停 */
  private hidden = true;
  private heldTime = 0;
  private emittersStarted = false;
  private lastX = 0;
  private lastY = 0;
  private movingTime = 0;

  constructor(
    entries: ParticleSystemEntry[],
    sprites: SpriteMap,
    private activationDelay: number,
    private followTrail = false,
    private holdEffect = true,
    private colorTrail = true,
    private scatterTrail = true,
  ) {
    for (const entry of entries) {
      const isEmitter = entry.renderMode !== 5;
      if (isEmitter && !this.scatterTrail && !this.holdEffect) continue;
      if (!isEmitter && !this.colorTrail) continue;
      const ps = new Ps(entry);
      ps.sprite = sprites[entry.texture] ?? null;
      this.systems.push(ps);

      const trail = entry.trail;
      if (trail && trail.mode === 1) {
        const widthCurve = new MinMaxCurve(entry.initial.size);
        let life = trailLifetime(trail);
        if (trail.dieWithParticles) {
          const particleLife = new MinMaxCurve(entry.initial.lifetime).sample(0, 0.5);
          if (particleLife > 0) life = Math.min(life, particleLife);
        }
        const particleLife = new MinMaxCurve(entry.initial.lifetime).sample(0, 0.5);
        const tm = entry.trailMaterial;
        const trailSprite = tm ? sprites[tm.texture] : sprites[entry.texture];
        const trailEntry = tm ? { ...entry, ...tm } : entry;
        const cfg: TrailConfig = {
          lifetime: life,
          minVertexDistance: Math.max(2, trail.minVertexDistance * 10),
          width: 0,
          colors: trail.colorOverTrail?.colors ?? [],
          alphas: trail.colorOverTrail?.alphas ?? [],
          lifeColors: trail.colorOverLifetime?.colors,
          lifeAlphas: trail.colorOverLifetime?.alphas,
          particleLife,
          texture: trailSprite ? bakeMaterialTexture(trailSprite, trailEntry) : null,
          widthOverTrail: trail.widthOverTrail
            ? (t: number) => Math.max(0, new MinMaxCurve(trail.widthOverTrail).sample(t, 0.5))
            : undefined,
        };
        this.trails.push({
          trail: new Trail(cfg),
          blend: tm?.blend ?? entry.blend,
          baseWidth: widthCurve.sample(0, 0.5) * (trail.widthOverTrail?.v ?? 1),
        });
      }
    }
  }

  /** 初始化始终开启的拖尾 */
  startAlways(x: number, y: number): void {
    this.active = false;
    this.hidden = false;
    this.heldTime = 0;
    this.movingTime = 0;
    this.lastX = x;
    this.lastY = y;
    this.emittersStarted = false;
    for (const ps of this.systems) {
      if (ps.drawsParticles) {
        ps.trigger(x, y);
        this.emittersStarted = true;
      } else {
        ps.setPosition(x, y);
      }
    }
    for (const r of this.trails) {
      r.trail.reset();
      r.trail.push(x, y);
    }
  }

  /** 按下开始 */
  begin(x: number, y: number): void {
    this.active = true;
    this.hidden = false;
    this.heldTime = 0;
    this.movingTime = 0;
    this.lastX = x;
    this.lastY = y;
    if (this.followTrail) {
      for (const ps of this.systems) {
        if (ps.drawsParticles) {
          ps.trigger(x, y);
          this.emittersStarted = true;
        } else {
          ps.setPosition(x, y);
        }
      }
      for (const r of this.trails) r.trail.push(x, y);
      return;
    }
    for (const ps of this.systems) {
      ps.trigger(x, y);
    }
    this.emittersStarted = true;
    for (const r of this.trails) {
      r.trail.reset();
      r.trail.push(x, y);
    }
  }

  move(x: number, y: number): void {
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    if (dx * dx + dy * dy > 0.01) this.movingTime = 0.08;
    this.lastX = x;
    this.lastY = y;
    for (const ps of this.systems) ps.setPosition(x, y);
    if (this.followTrail || this.heldTime >= this.activationDelay) {
      for (const r of this.trails) r.trail.push(x, y);
    }
  }

  /** 是否正在显示 */
  get isVisible(): boolean {
    return !this.hidden;
  }

  /** 抬起结束 */
  end(): void {
    this.active = false;
    for (const ps of this.systems) ps.stop();
    if (!this.followTrail) this.hidden = true;
  }

  /** 强制隐藏 */
  hide(): void {
    this.active = false;
    this.hidden = true;
    for (const ps of this.systems) ps.stop();
  }

  /** 推进一帧隐藏时整体跳过 */
  update(dt: number, scale: number, trailWidthScale: number): void {
    if (this.hidden) return;
    if (this.active) this.heldTime += dt;
    if (this.movingTime > 0) this.movingTime = Math.max(0, this.movingTime - dt);
    const ready = this.active && this.heldTime >= this.activationDelay;
    const trailEmit = this.scatterTrail && this.movingTime > 0;
    const holdEmit = ready && this.holdEffect;
    const emitting = this.followTrail
      ? trailEmit || holdEmit
      : ready && (holdEmit || trailEmit);
    for (const ps of this.systems) {
      if (!ps.drawsParticles || this.emittersStarted) ps.update(dt, scale, emitting);
    }
    for (const r of this.trails) {
      r.trail.setWidth(r.baseWidth * scale * trailWidthScale);
      r.trail.update(dt);
    }
  }

  /** 是否空闲且可复用 */
  get done(): boolean {
    if (this.active) return false;
    if (this.hidden) return true;
    for (const ps of this.systems) {
      if (!ps.done) return false;
    }
    for (const r of this.trails) {
      if (!r.trail.empty) return false;
    }
    return true;
  }

  /** 绘制拖尾与粒子隐藏时跳过 */
  draw(surface: Surface): void {
    if (this.hidden) return;
    for (const r of this.trails) r.trail.draw(surface, r.blend);
    for (const ps of this.systems) {
      if (ps.drawsParticles) ps.draw(surface);
    }
  }

  /** 释放资源 */
  destroy(): void {
    for (const ps of this.systems) ps.reset();
    this.systems = [];
    this.trails = [];
    this.emittersStarted = false;
  }
}
