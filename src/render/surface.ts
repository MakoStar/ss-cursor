import type { LinearTexture } from '@render/color';
import { linearToSrgb } from '@render/color';

export interface V2 {
  x: number;
  y: number;
}

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** 软件与图形后端共用的表面接口 */
export interface Surface {
  w: number;
  h: number;
  drawCalls: number;
  resize(w: number, h: number): void;
  clear(r?: number, g?: number, b?: number, a?: number): void;
  blendQuad(
    tex: LinearTexture,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    cx: number,
    cy: number,
    size: number,
    rot: number,
    color: RGBA,
    blend: 'add' | 'alpha',
    alphaScale?: number,
  ): void;
  blendQuadMesh(
    tex: LinearTexture,
    p0: V2,
    p1: V2,
    p2: V2,
    p3: V2,
    uv0: V2,
    uv1: V2,
    uv2: V2,
    uv3: V2,
    c0: RGBA,
    c1: RGBA,
    c2: RGBA,
    c3: RGBA,
    blend: 'add' | 'alpha',
    aa?: boolean,
  ): void;
  present(ctx: CanvasRenderingContext2D): void;
}

/** 线性转查表加速像素转换 */
const SRGB_LUT = new Uint8Array(4097);
for (let i = 0; i <= 4096; i++) {
  SRGB_LUT[i] = Math.round(linearToSrgb(i / 4096) * 255);
}

/** 线性空间软件光栅化画布 */
export class LinearSurface implements Surface {
  w: number;
  h: number;
  buf: Float32Array;
  addBuf: Float32Array;
  drawCalls = 0;
  /** 本帧每行的脏区水平范围 */
  private rowMin: Int32Array;
  private rowMax: Int32Array;
  /** 画布上当前残留的每行水平范围 */
  private prevMin: Int32Array;
  private prevMax: Int32Array;
  private hasPrev = false;
  /** 复用的单行图像缓冲 */
  private rowImg: ImageData | null = null;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.buf = new Float32Array(w * h * 4);
    this.addBuf = new Float32Array(w * h * 3);
    this.rowMin = new Int32Array(h);
    this.rowMax = new Int32Array(h);
    this.prevMin = new Int32Array(h);
    this.prevMax = new Int32Array(h);
    this.resetRows(this.rowMin, this.rowMax);
    this.resetRows(this.prevMin, this.prevMax);
  }

  /** 重置整张画布的行脏区 */
  private resetRows(mins: Int32Array, maxs: Int32Array): void {
    mins.fill(0x7fffffff);
    maxs.fill(-1);
  }

  /** 调整画布尺寸 */
  resize(w: number, h: number): void {
    if (this.w === w && this.h === h) return;
    this.w = w;
    this.h = h;
    this.buf = new Float32Array(w * h * 4);
    this.addBuf = new Float32Array(w * h * 3);
    this.rowMin = new Int32Array(h);
    this.rowMax = new Int32Array(h);
    this.prevMin = new Int32Array(h);
    this.prevMax = new Int32Array(h);
    this.resetRows(this.rowMin, this.rowMax);
    this.resetRows(this.prevMin, this.prevMax);
    this.hasPrev = false;
    this.rowImg = null;
  }

  /** 清空为透明或不透明底色 */
  clear(r = 0, g = 0, b = 0, a = 0): void {
    const buf = this.buf;
    const addBuf = this.addBuf;
    const W = this.w;
    this.drawCalls = 0;
    this.resetRows(this.rowMin, this.rowMax);
    if (a >= 1) {
      const rr = r * a;
      const gg = g * a;
      const bb = b * a;
      for (let i = 0; i < buf.length; i += 4) {
        buf[i] = rr;
        buf[i + 1] = gg;
        buf[i + 2] = bb;
        buf[i + 3] = a;
      }
      addBuf.fill(0);
      for (let y = 0; y < this.h; y++) {
        this.rowMin[y] = 0;
        this.rowMax[y] = W - 1;
      }
      return;
    }
    if (this.hasPrev) {
      for (let y = 0; y < this.h; y++) {
        const x0 = this.prevMin[y];
        const x1 = this.prevMax[y];
        if (x1 < x0) continue;
        let i = (y * W + x0) * 4;
        let k = (y * W + x0) * 3;
        for (let x = x0; x <= x1; x++, i += 4, k += 3) {
          buf[i] = 0;
          buf[i + 1] = 0;
          buf[i + 2] = 0;
          buf[i + 3] = 0;
          addBuf[k] = 0;
          addBuf[k + 1] = 0;
          addBuf[k + 2] = 0;
        }
      }
    }
  }

  /** 绘制旋转粒子四边形 */
  blendQuad(
    tex: LinearTexture,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    cx: number,
    cy: number,
    size: number,
    rot: number,
    color: RGBA,
    blend: 'add' | 'alpha',
    alphaScale = 1,
  ): void {
    if (size < 0.5 || color.a * alphaScale <= 0.004) return;
    const halfW = (size / 2) * (sw / sh);
    const halfH = size / 2;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const rotPt = (x: number, y: number): V2 => ({
      x: cx + x * cos - y * sin,
      y: cy + x * sin + y * cos,
    });
    const p0 = rotPt(-halfW, -halfH);
    const p1 = rotPt(halfW, -halfH);
    const p2 = rotPt(halfW, halfH);
    const p3 = rotPt(-halfW, halfH);
    const u0 = sx / tex.w;
    const v0 = sy / tex.h;
    const u1 = (sx + sw) / tex.w;
    const v1 = (sy + sh) / tex.h;
    const col: RGBA = alphaScale === 1
      ? color
      : { r: color.r, g: color.g, b: color.b, a: color.a * alphaScale };
    this.blendQuadMesh(
      tex,
      p0, p1, p2, p3,
      { x: u0, y: v0 }, { x: u1, y: v0 }, { x: u1, y: v1 }, { x: u0, y: v1 },
      col, col, col, col,
      blend,
    );
  }

  /** 单次遍历四边形避免对角线重影 */
  blendQuadMesh(
    tex: LinearTexture,
    p0: V2,
    p1: V2,
    p2: V2,
    p3: V2,
    uv0: V2,
    uv1: V2,
    uv2: V2,
    uv3: V2,
    c0: RGBA,
    c1: RGBA,
    c2: RGBA,
    c3: RGBA,
    blend: 'add' | 'alpha',
    aa = false,
  ): void {
    const cross = (ax: number, ay: number, bx: number, by: number): number => ax * by - ay * bx;
    const areaA = cross(p1.x - p0.x, p1.y - p0.y, p2.x - p0.x, p2.y - p0.y);
    const areaB = cross(p2.x - p0.x, p2.y - p0.y, p3.x - p0.x, p3.y - p0.y);
    if (Math.abs(areaA) < 1e-5 || Math.abs(areaB) < 1e-5) return;
    const invA = 1 / areaA;
    const invB = 1 / areaB;
    const absA = Math.abs(areaA);
    const absB = Math.abs(areaB);
    const hA0 = absA / (Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1);
    const hA2 = absA / (Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1);
    const hB0 = absB / (Math.hypot(p3.x - p2.x, p3.y - p2.y) || 1);
    const hB2 = absB / (Math.hypot(p3.x - p0.x, p3.y - p0.y) || 1);
    const minX = Math.max(0, Math.floor(Math.min(p0.x, p1.x, p2.x, p3.x)));
    const maxX = Math.min(this.w - 1, Math.ceil(Math.max(p0.x, p1.x, p2.x, p3.x)));
    const minY = Math.max(0, Math.floor(Math.min(p0.y, p1.y, p2.y, p3.y)));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(p0.y, p1.y, p2.y, p3.y)));
    if (minX > maxX || minY > maxY) return;

    const tw = tex.w;
    const th = tex.h;
    const td = tex.data;
    const buf = this.buf;
    const addBuf = this.addBuf;
    const W = this.w;
    const add = blend === 'add';
    const two = tex.two;
    const rowMin = this.rowMin;
    const rowMax = this.rowMax;
    let drew = false;

    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const dDiag = cross(p2.x - p0.x, p2.y - p0.y, px - p0.x, py - p0.y);
        let w0: number;
        let wU: number;
        let wV: number;
        let w3: number;
        let u: number;
        let v: number;
        let cr: number;
        let cg: number;
        let cb: number;
        let ca: number;
        let cov = 1;
        if (dDiag * areaA <= 0) {
          w0 = cross(p1.x - px, p1.y - py, p2.x - px, p2.y - py) * invA;
          wU = cross(p2.x - px, p2.y - py, p0.x - px, p0.y - py) * invA;
          wV = cross(p0.x - px, p0.y - py, p1.x - px, p1.y - py) * invA;
          w3 = 0;
          if (aa) {
            const e0 = w0 * hA0 + 0.5;
            const e2 = wV * hA2 + 0.5;
            if (e0 <= 0 || e2 <= 0) continue;
            cov = (e0 < 1 ? e0 : 1) * (e2 < 1 ? e2 : 1);
          } else if (w0 < -1e-4 || wU < -1e-4 || wV < -1e-4) continue;
          u = w0 * uv0.x + wU * uv1.x + wV * uv2.x;
          v = w0 * uv0.y + wU * uv1.y + wV * uv2.y;
          cr = w0 * c0.r + wU * c1.r + wV * c2.r;
          cg = w0 * c0.g + wU * c1.g + wV * c2.g;
          cb = w0 * c0.b + wU * c1.b + wV * c2.b;
          ca = w0 * c0.a + wU * c1.a + wV * c2.a;
        } else {
          w0 = cross(p2.x - px, p2.y - py, p3.x - px, p3.y - py) * invB;
          w3 = cross(p0.x - px, p0.y - py, p2.x - px, p2.y - py) * invB;
          wV = cross(p3.x - px, p3.y - py, p0.x - px, p0.y - py) * invB;
          wU = 0;
          if (aa) {
            const e0 = w0 * hB0 + 0.5;
            const e2 = wV * hB2 + 0.5;
            if (e0 <= 0 || e2 <= 0) continue;
            cov = (e0 < 1 ? e0 : 1) * (e2 < 1 ? e2 : 1);
          } else if (w0 < -1e-4 || wV < -1e-4 || w3 < -1e-4) continue;
          u = w0 * uv0.x + wV * uv2.x + w3 * uv3.x;
          v = w0 * uv0.y + wV * uv2.y + w3 * uv3.y;
          cr = w0 * c0.r + wV * c2.r + w3 * c3.r;
          cg = w0 * c0.g + wV * c2.g + w3 * c3.g;
          cb = w0 * c0.b + wV * c2.b + w3 * c3.b;
          ca = w0 * c0.a + wV * c2.a + w3 * c3.a;
        }
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const fx = u * tw - 0.5;
        const fy = v * th - 0.5;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        const tx = fx - ix;
        const ty = fy - iy;
        const x0 = Math.max(0, Math.min(tw - 1, ix));
        const x1 = Math.max(0, Math.min(tw - 1, ix + 1));
        const y0 = Math.max(0, Math.min(th - 1, iy));
        const y1 = Math.max(0, Math.min(th - 1, iy + 1));
        const i00 = (y0 * tw + x0) * 4;
        const i10 = (y0 * tw + x1) * 4;
        const i01 = (y1 * tw + x0) * 4;
        const i11 = (y1 * tw + x1) * 4;
        const a00 = (1 - tx) * (1 - ty);
        const a10 = tx * (1 - ty);
        const a01 = (1 - tx) * ty;
        const a11 = tx * ty;
        const sr = td[i00] * a00 + td[i10] * a10 + td[i01] * a01 + td[i11] * a11;
        const sg = td[i00 + 1] * a00 + td[i10 + 1] * a10 + td[i01 + 1] * a01 + td[i11 + 1] * a11;
        const sb = td[i00 + 2] * a00 + td[i10 + 2] * a10 + td[i01 + 2] * a01 + td[i11 + 2] * a11;
        const sa = td[i00 + 3] * a00 + td[i10 + 3] * a10 + td[i01 + 3] * a01 + td[i11 + 3] * a11;
        const a = sa * ca * cov;
        if (a <= 0.0005) continue;

        let fr = sr * cr;
        let fg = sg * cg;
        let fb = sb * cb;
        if (two) {
          const t = two;
          const g = sr;
          const flag = t.vctrSingle > 0.5;
          const mix = t.vctrBOrW < 0 ? 0 : t.vctrBOrW > 1 ? 1 : t.vctrBOrW;
          const vc = [cr, cg, cb];
          const out = [0, 0, 0];
          for (let j = 0; j < 3; j++) {
            const ma = flag ? vc[j] : 1;
            const mb = flag ? 1 : vc[j];
            const grad = t.black[j] + (t.white[j] - t.black[j]) * g;
            const outM = (1 - g) * mb * t.black[j] + g * ma * t.white[j];
            out[j] = (grad * vc[j] + mix * (outM - g * grad * vc[j])) * t.tint[j];
          }
          fr = out[0];
          fg = out[1];
          fb = out[2];
        }

        if (add) {
          const idxA = (y * W + x) * 3;
          addBuf[idxA] += fr * a;
          addBuf[idxA + 1] += fg * a;
          addBuf[idxA + 2] += fb * a;
        } else {
          const idx = (y * W + x) * 4;
          const k = 1 - a;
          buf[idx] = fr * a + buf[idx] * k;
          buf[idx + 1] = fg * a + buf[idx + 1] * k;
          buf[idx + 2] = fb * a + buf[idx + 2] * k;
          buf[idx + 3] = a + buf[idx + 3] * k;
        }
        if (x < rowMin[y]) rowMin[y] = x;
        if (x > rowMax[y]) rowMax[y] = x;
        drew = true;
      }
    }
    if (drew) this.drawCalls++;
  }

  /** 擦除旧行段后只提交脏行 */
  present(ctx: CanvasRenderingContext2D): void {
    if (this.hasPrev) {
      for (let y = 0; y < this.h; y++) {
        const x0 = this.prevMin[y];
        const x1 = this.prevMax[y];
        if (x1 >= x0) ctx.clearRect(x0, y, x1 - x0 + 1, 1);
      }
      this.hasPrev = false;
    }
    if (!this.rowImg) this.rowImg = ctx.createImageData(this.w, 1);
    const out = this.rowImg.data;
    const buf = this.buf;
    const addBuf = this.addBuf;
    const W = this.w;
    let any = false;
    for (let y = 0; y < this.h; y++) {
      const x0 = this.rowMin[y];
      const x1 = this.rowMax[y];
      if (x1 < x0) continue;
      any = true;
      for (let x = x0; x <= x1; x++) {
        const i = (y * W + x) * 4;
        const k = (y * W + x) * 3;
        const j = x * 4;
        const a = buf[i + 3];
        const gx = addBuf[k];
        const gy = addBuf[k + 1];
        const gz = addBuf[k + 2];
        const glow = Math.max(gx, gy, gz);
        const cover = Math.min(1, a + glow);
        const pr = buf[i] + gx;
        const pg = buf[i + 1] + gy;
        const pb = buf[i + 2] + gz;
        if (cover <= 0.0005 && pr <= 0.0005 && pg <= 0.0005 && pb <= 0.0005) {
          out[j] = 0;
          out[j + 1] = 0;
          out[j + 2] = 0;
          out[j + 3] = 0;
          continue;
        }
        const sr = SRGB_LUT[Math.min(4096, Math.max(0, Math.round(pr * 4096)))] / 255;
        const sg = SRGB_LUT[Math.min(4096, Math.max(0, Math.round(pg * 4096)))] / 255;
        const sb = SRGB_LUT[Math.min(4096, Math.max(0, Math.round(pb * 4096)))] / 255;
        const pm = Math.max(sr, sg, sb);
        let outA = Math.max(cover, pm);
        // 彩色亮部提升不透明度 中性光在亮底上自然淡出
        if (pm > 0.004) {
          const pn = Math.min(sr, sg, sb);
          const sat = (pm - pn) / pm;
          let us = (sat - 0.03) / 0.27;
          us = us < 0 ? 0 : us > 1 ? 1 : us;
          const tSat = us * us * (3 - 2 * us);
          let ug = (pm - 0.4) / 0.45;
          ug = ug < 0 ? 0 : ug > 1 ? 1 : ug;
          const boost = tSat * ug * ug * (3 - 2 * ug);
          if (boost > 0) outA += (1 - outA) * boost;
        }
        if (outA <= 0.0005) {
          out[j] = 0;
          out[j + 1] = 0;
          out[j + 2] = 0;
          out[j + 3] = 0;
          continue;
        }
        const inv = 1 / outA;
        out[j] = Math.round(Math.min(1, sr * inv) * 255);
        out[j + 1] = Math.round(Math.min(1, sg * inv) * 255);
        out[j + 2] = Math.round(Math.min(1, sb * inv) * 255);
        out[j + 3] = Math.round(outA * 255);
      }
      ctx.putImageData(this.rowImg, 0, y, x0, 0, x1 - x0 + 1, 1);
    }
    if (any) {
      this.prevMin.set(this.rowMin);
      this.prevMax.set(this.rowMax);
      this.hasPrev = true;
    }
    this.resetRows(this.rowMin, this.rowMax);
  }
}
