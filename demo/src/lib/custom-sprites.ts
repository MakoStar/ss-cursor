import { rgba } from './color';
import type { CustomThemeParams } from './types';

const TAU = Math.PI * 2;

/** 生成自定义主题的全部贴图 */
export function buildCustomSprites(params: CustomThemeParams): Record<string, string> {
  const ring = drawRingSprite(params);
  const core = drawCoreSprite(params);
  const shard = drawShardSprite(params);
  const trail = drawTrailSprite(params);
  return {
    ring,
    core,
    shard,
    trail,
    cursor: drawCursorSprite(params, false),
    pointer: drawCursorSprite(params, true),
  };
}

/** 创建透明离屏画布 */
function createCanvas(width: number, height = width): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('custom theme canvas unavailable');
  return { canvas, ctx };
}

/** 绘制星形路径 */
function starPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
  inner: number,
  points = 4,
  rotation = 0,
): void {
  const step = Math.PI / points;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = -Math.PI / 2 + rotation + i * step;
    const radius = i % 2 === 0 ? outer : inner;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** 绘制极光环形贴图 */
function drawRingSprite(params: CustomThemeParams): string {
  const size = params.textureSize;
  const { canvas, ctx } = createCanvas(size);
  const c = size / 2;
  const radius = size * 0.35;
  const thickness = size * (0.025 + params.ringThickness * 0.16);
  const glow = params.glow;

  ctx.globalCompositeOperation = 'lighter';
  const aura = ctx.createRadialGradient(c, c, radius * 0.25, c, c, size * 0.5);
  aura.addColorStop(0, rgba(params.primary, 0));
  aura.addColorStop(0.42, rgba(params.primary, 0.16 * glow));
  aura.addColorStop(0.64, rgba(params.primary, 0.5 * glow));
  aura.addColorStop(0.78, rgba(params.accent, 0.4 * glow));
  aura.addColorStop(0.9, rgba(params.secondary, 0.16 * glow));
  aura.addColorStop(1, rgba(params.secondary, 0));
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, size, size);

  let ringPaint: string | CanvasGradient = params.primary;
  if (typeof ctx.createConicGradient === 'function') {
    const conic = ctx.createConicGradient(-Math.PI / 2, c, c);
    conic.addColorStop(0, params.primary);
    conic.addColorStop(0.3, params.accent);
    conic.addColorStop(0.55, params.secondary);
    conic.addColorStop(0.8, params.primary);
    conic.addColorStop(1, params.primary);
    ringPaint = conic;
  }

  ctx.save();
  ctx.shadowColor = rgba(params.primary, glow);
  ctx.shadowBlur = size * 0.13 * glow;
  ctx.strokeStyle = ringPaint;
  ctx.lineWidth = thickness * 2.3;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(c, c, radius, 0, TAU);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = rgba(params.accent, glow);
  ctx.shadowBlur = size * 0.055 * glow;
  ctx.strokeStyle = ringPaint;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.arc(c, c, radius, 0, TAU);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = rgba('#ffffff', 0.75);
  ctx.lineWidth = Math.max(1, thickness * 0.28);
  ctx.setLineDash([radius * 0.32, radius * 0.52]);
  ctx.beginPath();
  ctx.arc(c, c, radius, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * TAU + Math.PI / 4;
    const nx = c + Math.cos(angle) * radius;
    const ny = c + Math.sin(angle) * radius;
    ctx.save();
    ctx.shadowColor = rgba(params.accent, glow);
    ctx.shadowBlur = size * 0.04 * glow;
    starPath(ctx, nx, ny, size * 0.045, size * 0.01);
    ctx.fillStyle = rgba('#ffffff', 0.95);
    ctx.fill();
    ctx.restore();
  }
  return canvas.toDataURL('image/png');
}

/** 绘制极光核心贴图 */
function drawCoreSprite(params: CustomThemeParams): string {
  const size = params.textureSize;
  const { canvas, ctx } = createCanvas(size);
  const c = size / 2;
  const r = size * 0.34;
  const glow = params.glow;

  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(c, c, 0, c, c, size * 0.5);
  halo.addColorStop(0, rgba(params.accent, 0.58 + 0.32 * glow));
  halo.addColorStop(0.3, rgba(params.primary, 0.48 * glow));
  halo.addColorStop(0.62, rgba(params.secondary, 0.28 * glow));
  halo.addColorStop(0.84, rgba(params.accent, 0.12 * glow));
  halo.addColorStop(1, rgba(params.secondary, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  ctx.shadowColor = rgba(params.primary, glow);
  ctx.shadowBlur = size * 0.14 * glow;

  if (params.imageShape === 'star') {
    const paint = ctx.createRadialGradient(c, c, 0, c, c, r * 1.2);
    paint.addColorStop(0, 'rgba(255,255,255,1)');
    paint.addColorStop(0.3, rgba(params.primary, 0.95));
    paint.addColorStop(0.72, rgba(params.secondary, 0.8));
    paint.addColorStop(1, rgba(params.accent, 0));
    ctx.fillStyle = paint;
    starPath(ctx, c, c, r * 1.25, r * 0.18, 4, 0);
    ctx.fill();
    ctx.fillStyle = rgba(params.accent, 0.8);
    starPath(ctx, c, c, r * 0.7, r * 0.1, 4, Math.PI / 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.beginPath();
    ctx.arc(c, c, r * 0.12, 0, TAU);
    ctx.fill();
  } else if (params.imageShape === 'prism') {
    const paint = ctx.createLinearGradient(c - r, c - r, c + r, c + r);
    paint.addColorStop(0, '#ffffff');
    paint.addColorStop(0.25, params.primary);
    paint.addColorStop(0.65, params.secondary);
    paint.addColorStop(1, params.accent);
    ctx.fillStyle = paint;
    ctx.beginPath();
    ctx.moveTo(c, c - r * 1.18);
    ctx.lineTo(c + r * 0.78, c);
    ctx.lineTo(c, c + r * 1.18);
    ctx.lineTo(c - r * 0.78, c);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(c, c - r * 1.18);
    ctx.lineTo(c - r * 0.78, c);
    ctx.lineTo(c, c);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(params.accent, 0.35);
    ctx.beginPath();
    ctx.moveTo(c, c + r * 1.18);
    ctx.lineTo(c + r * 0.78, c);
    ctx.lineTo(c, c);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = Math.max(1, size * 0.012);
    ctx.beginPath();
    ctx.moveTo(c - r * 0.78, c);
    ctx.lineTo(c + r * 0.78, c);
    ctx.moveTo(c, c - r * 1.18);
    ctx.lineTo(c, c + r * 1.18);
    ctx.stroke();
  } else {
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((i * Math.PI) / 3);
      const petal = ctx.createLinearGradient(0, -r * 1.15, 0, r * 0.25);
      petal.addColorStop(0, rgba(params.accent, 0.95));
      petal.addColorStop(0.55, rgba(params.primary, 0.9));
      petal.addColorStop(1, rgba(params.secondary, 0.15));
      ctx.fillStyle = petal;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.58, r * 0.26, r * 0.62, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    const center = ctx.createRadialGradient(c, c, 0, c, c, r * 0.36);
    center.addColorStop(0, '#ffffff');
    center.addColorStop(0.55, rgba(params.accent, 0.95));
    center.addColorStop(1, rgba(params.secondary, 0));
    ctx.fillStyle = center;
    ctx.beginPath();
    ctx.arc(c, c, r * 0.36, 0, TAU);
    ctx.fill();
    starPath(ctx, c, c, r * 0.3, r * 0.08);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
  }
  return canvas.toDataURL('image/png');
}

/** 绘制极光碎片贴图 */
function drawShardSprite(params: CustomThemeParams): string {
  const size = Math.max(64, Math.round(params.textureSize * 0.5));
  const { canvas, ctx } = createCanvas(size);
  const c = size / 2;
  const r = size * 0.36;

  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(c, c, 0, c, c, size * 0.5);
  halo.addColorStop(0, rgba(params.accent, 0.45 + 0.3 * params.glow));
  halo.addColorStop(0.55, rgba(params.primary, 0.22 * params.glow));
  halo.addColorStop(1, rgba(params.accent, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  ctx.shadowColor = rgba(params.primary, params.glow);
  ctx.shadowBlur = size * 0.12 * params.glow;
  const paint = ctx.createLinearGradient(c - r, c - r, c + r, c + r);
  paint.addColorStop(0, 'rgba(255,255,255,0.95)');
  paint.addColorStop(0.35, params.primary);
  paint.addColorStop(0.75, params.secondary);
  paint.addColorStop(1, params.accent);
  ctx.fillStyle = paint;

  if (params.shardShape === 'petal') {
    ctx.beginPath();
    ctx.moveTo(c, c - r * 1.1);
    ctx.bezierCurveTo(c + r * 0.75, c - r * 0.45, c + r * 0.75, c + r * 0.55, c, c + r * 1.05);
    ctx.bezierCurveTo(c - r * 0.75, c + r * 0.55, c - r * 0.75, c - r * 0.45, c, c - r * 1.1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = Math.max(1, size * 0.015);
    ctx.beginPath();
    ctx.moveTo(c, c - r * 0.9);
    ctx.lineTo(c, c + r * 0.9);
    ctx.stroke();
  } else if (params.shardShape === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(c, c - r * 1.05);
    ctx.lineTo(c + r * 0.62, c - r * 0.15);
    ctx.lineTo(c + r * 0.42, c + r * 0.95);
    ctx.lineTo(c - r * 0.42, c + r * 0.95);
    ctx.lineTo(c - r * 0.62, c - r * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, size * 0.015);
    ctx.beginPath();
    ctx.moveTo(c - r * 0.62, c - r * 0.15);
    ctx.lineTo(c + r * 0.62, c - r * 0.15);
    ctx.moveTo(c, c - r * 1.05);
    ctx.lineTo(c, c + r * 0.95);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(c, c - r * 1.15);
    ctx.lineTo(c + r * 0.42, c - r * 0.05);
    ctx.lineTo(c + r * 0.18, c + r * 0.85);
    ctx.lineTo(c - r * 0.18, c + r * 0.85);
    ctx.lineTo(c - r * 0.42, c - r * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, size * 0.015);
    ctx.beginPath();
    ctx.moveTo(c, c - r * 1.15);
    ctx.lineTo(c, c + r * 0.85);
    ctx.stroke();
  }
  return canvas.toDataURL('image/png');
}

/** 绘制自定义主题简洁拖尾贴图 */
function drawTrailSprite(params: CustomThemeParams): string {
  const width = Math.max(128, params.textureSize);
  const height = Math.max(32, Math.round(width / 6));
  const { canvas, ctx } = createCanvas(width, height);
  const feather = 0.06 + params.trailSoftness * 0.26;
  const side = 0.42 + 0.28 * params.glow;

  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, rgba(params.trailColor, 0));
  grad.addColorStop(feather, rgba(params.trailColor, side));
  grad.addColorStop(0.32, rgba(params.accent, 0.62));
  grad.addColorStop(0.41, rgba(params.trailColor, 0.96));
  grad.addColorStop(0.5, 'rgba(255,255,255,1)');
  grad.addColorStop(0.59, rgba(params.trailColor, 0.96));
  grad.addColorStop(0.68, rgba(params.accent, 0.62));
  grad.addColorStop(1 - feather, rgba(params.trailColor, side));
  grad.addColorStop(1, rgba(params.trailColor, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'source-over';
  return canvas.toDataURL('image/png');
}

/** 绘制自定义主题光标贴图 */
function drawCursorSprite(params: CustomThemeParams, pointer: boolean): string {
  const size = 32;
  const { canvas, ctx } = createCanvas(size);
  ctx.shadowColor = rgba(params.primary, 0.8);
  ctx.shadowBlur = 5;
  if (pointer) {
    ctx.fillStyle = params.accent;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(6, 3);
    ctx.lineTo(6, 24);
    ctx.lineTo(11, 19);
    ctx.lineTo(15, 27);
    ctx.lineTo(18, 25);
    ctx.lineTo(14, 17);
    ctx.lineTo(21, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (params.imageShape === 'prism') {
    const paint = ctx.createLinearGradient(2, 2, 13, 13);
    paint.addColorStop(0, '#ffffff');
    paint.addColorStop(0.4, params.primary);
    paint.addColorStop(1, params.secondary);
    ctx.fillStyle = paint;
    ctx.beginPath();
    ctx.moveTo(7, 1);
    ctx.lineTo(14, 7);
    ctx.lineTo(7, 14);
    ctx.lineTo(1, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (params.imageShape === 'flower') {
    ctx.fillStyle = params.primary;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(7, 7);
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.ellipse(0, -3.6, 2.6, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = params.accent;
    ctx.beginPath();
    ctx.arc(7, 7, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const paint = ctx.createRadialGradient(7, 7, 0, 7, 7, 8);
    paint.addColorStop(0, '#ffffff');
    paint.addColorStop(0.45, params.primary);
    paint.addColorStop(1, params.secondary);
    ctx.fillStyle = paint;
    starPath(ctx, 7, 7, 7.2, 1.8);
    ctx.fill();
  }
  return canvas.toDataURL('image/png');
}
