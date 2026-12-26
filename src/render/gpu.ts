import type { LinearTexture } from '@render/color';
import type { RGBA, V2, Surface } from '@render/surface';

/** 顶点数据布局 */
const STRIDE = 8;

/** 粒子着色器 */
const QUAD_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec4 aColor;
uniform vec2 uViewport;
out vec2 vUv;
out vec4 vColor;
void main() {
  vec2 p = aPos / uViewport * 2.0 - 1.0;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  vUv = aUv;
  vColor = aColor;
}`;

const QUAD_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColor;
uniform sampler2D uTex;
uniform int uTwo;
uniform vec3 uBlack;
uniform vec3 uWhite;
uniform vec3 uTint;
uniform float uVctrSingle;
uniform float uVctrBOrW;
out vec4 oColor;
void main() {
  vec4 tex = texture(uTex, vUv);
  vec3 rgb = tex.rgb * vColor.rgb;
  if (uTwo == 1) {
    float g = tex.r;
    vec3 vc = vColor.rgb;
    float flag = uVctrSingle > 0.5 ? 1.0 : 0.0;
    vec3 ma = flag > 0.5 ? vc : vec3(1.0);
    vec3 mb = flag > 0.5 ? vec3(1.0) : vc;
    vec3 grad = mix(uBlack, uWhite, g);
    vec3 outM = (1.0 - g) * mb * uBlack + g * ma * uWhite;
    rgb = (grad * vc + uVctrBOrW * (outM - g * grad * vc)) * uTint;
  }
  float a = tex.a * vColor.a;
  oColor = vec4(rgb * a, a);
}`;

/** 提交着色器 */
const PRESENT_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const PRESENT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uAlpha;
uniform sampler2D uAdd;
out vec4 oColor;
vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  vec3 lo = c * 12.92;
  vec3 hi = pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}
void main() {
  vec4 a = texture(uAlpha, vUv);
  vec3 g = texture(uAdd, vUv).rgb;
  float glow = max(g.r, max(g.g, g.b));
  float cover = min(1.0, a.a + glow);
  vec3 ps = toSrgb(a.rgb + g);
  float pm = max(ps.r, max(ps.g, ps.b));
  float alpha = max(cover, pm);
  if (pm > 0.004) {
    float pn = min(ps.r, min(ps.g, ps.b));
    float sat = (pm - pn) / pm;
    float boost = smoothstep(0.03, 0.30, sat) * smoothstep(0.40, 0.85, pm);
    alpha += (1.0 - alpha) * boost;
  }
  if (alpha <= 0.0005) {
    oColor = vec4(0.0);
    return;
  }
  oColor = vec4(ps, alpha);
}`;

interface Batch {
  tex: LinearTexture;
  glTex: WebGLTexture;
  alpha: Float32Array[];
  add: Float32Array[];
  buffer: Float32Array;
}

/** 编译着色器程序 */
function program(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const v = gl.createShader(gl.VERTEX_SHADER)!;
  const f = gl.createShader(gl.FRAGMENT_SHADER)!;
  gl.shaderSource(v, vs);
  gl.shaderSource(f, fs);
  gl.compileShader(v);
  gl.compileShader(f);
  if (!gl.getShaderParameter(v, gl.COMPILE_STATUS) || !gl.getShaderParameter(f, gl.COMPILE_STATUS)) {
    throw new Error(`${gl.getShaderInfoLog(v)} ${gl.getShaderInfoLog(f)}`);
  }
  const p = gl.createProgram()!;
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link failed');
  return p;
}

/** 创建离屏颜色附件 */
function target(gl: WebGL2RenderingContext, w: number, h: number, fmt: number, type: number): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

/** 后端实现 */
export class GpuSurface implements Surface {
  w: number;
  h: number;
  drawCalls = 0;
  private gl: WebGL2RenderingContext;
  private quadProg: WebGLProgram;
  private presentProg: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;
  private emptyVao: WebGLVertexArrayObject;
  private alphaFbo!: WebGLFramebuffer;
  private addFbo!: WebGLFramebuffer;
  private alphaTex!: WebGLTexture;
  private addTex!: WebGLTexture;
  private texCache = new WeakMap<LinearTexture, WebGLTexture>();
  private batches: Batch[] = [];
  private floatTarget: boolean;
  private quadLoc: Record<string, WebGLUniformLocation | null> = {};
  private presentLoc: Record<string, WebGLUniformLocation | null> = {};

  constructor(w: number, h: number, gl: WebGL2RenderingContext) {
    this.w = w;
    this.h = h;
    this.gl = gl;
    this.floatTarget = !!gl.getExtension('EXT_color_buffer_float');
    this.quadProg = program(gl, QUAD_VS, QUAD_FS);
    this.presentProg = program(gl, PRESENT_VS, PRESENT_FS);
    for (const k of ['uViewport', 'uTex', 'uTwo', 'uBlack', 'uWhite', 'uTint', 'uVctrSingle', 'uVctrBOrW']) {
      this.quadLoc[k] = gl.getUniformLocation(this.quadProg, k);
    }
    for (const k of ['uAlpha', 'uAdd']) {
      this.presentLoc[k] = gl.getUniformLocation(this.presentProg, k);
    }
    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;
    this.emptyVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, STRIDE * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, STRIDE * 4, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, STRIDE * 4, 16);
    gl.bindVertexArray(null);
    this.setupTargets(w, h);
  }

  /** 创建离屏缓冲并在不支持时降级为八位格式 */
  private setupTargets(w: number, h: number): void {
    const gl = this.gl;
    const fmt = this.floatTarget ? gl.RGBA16F : gl.RGBA8;
    const type = this.floatTarget ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    this.alphaTex = target(gl, w, h, fmt, type);
    this.addTex = target(gl, w, h, fmt, type);
    this.alphaFbo = gl.createFramebuffer()!;
    this.addFbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.alphaFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.alphaTex, 0);
    const okAlpha = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.addFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.addTex, 0);
    const okAdd = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (this.floatTarget && (!okAlpha || !okAdd)) {
      gl.deleteFramebuffer(this.alphaFbo);
      gl.deleteFramebuffer(this.addFbo);
      gl.deleteTexture(this.alphaTex);
      gl.deleteTexture(this.addTex);
      this.floatTarget = false;
      this.setupTargets(w, h);
    }
  }

  /** 后端是否具备浮点渲染能力 */
  get supported(): boolean {
    return this.floatTarget;
  }

  /** 调整画布尺寸 */
  resize(w: number, h: number): void {
    if (this.w === w && this.h === h) return;
    this.w = w;
    this.h = h;
    const gl = this.gl;
    gl.deleteFramebuffer(this.alphaFbo);
    gl.deleteFramebuffer(this.addFbo);
    gl.deleteTexture(this.alphaTex);
    gl.deleteTexture(this.addTex);
    this.setupTargets(w, h);
  }

  /** 清空两个线性累积缓冲 */
  clear(_r = 0, _g = 0, _b = 0, a = 0): void {
    this.batches.length = 0;
    this.drawCalls = 0;
    const gl = this.gl;
    const v = a >= 1 ? _r * a : 0;
    const g = a >= 1 ? _g * a : 0;
    const b = a >= 1 ? _b * a : 0;
    for (const fbo of [this.alphaFbo, this.addFbo]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, this.w, this.h);
      gl.clearColor(v, g, b, a);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** 上传线性贴图并缓存 */
  private upload(tex: LinearTexture): WebGLTexture {
    const hit = this.texCache.get(tex);
    if (hit) return hit;
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    const bytes = new Uint8Array(tex.data.length);
    for (let i = 0; i < tex.data.length; i++) {
      bytes[i] = Math.round(Math.max(0, Math.min(1, tex.data[i])) * 255);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tex.w, tex.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.texCache.set(tex, t);
    return t;
  }

  /** 取或新建同贴图的批次 */
  private batch(tex: LinearTexture): Batch {
    for (const b of this.batches) if (b.tex === tex) return b;
    const b: Batch = { tex, glTex: this.upload(tex), alpha: [], add: [], buffer: new Float32Array(0) };
    this.batches.push(b);
    return b;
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
    const pt = (x: number, y: number): V2 => ({
      x: cx + x * cos - y * sin,
      y: cy + x * sin + y * cos,
    });
    const p0 = pt(-halfW, -halfH);
    const p1 = pt(halfW, -halfH);
    const p2 = pt(halfW, halfH);
    const p3 = pt(-halfW, halfH);
    const u0 = sx / tex.w;
    const v0 = sy / tex.h;
    const u1 = (sx + sw) / tex.w;
    const v1 = (sy + sh) / tex.h;
    const col = alphaScale === 1 ? color : { ...color, a: color.a * alphaScale };
    this.blendQuadMesh(
      tex, p0, p1, p2, p3,
      { x: u0, y: v0 }, { x: u1, y: v0 }, { x: u1, y: v1 }, { x: u0, y: v1 },
      col, col, col, col, blend,
    );
  }

  /** 记录一个四边形的两个三角形 */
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
    _aa?: boolean,
  ): void {
    const verts = new Float32Array(6 * STRIDE);
    const pts = [p0, p1, p2, p0, p2, p3];
    const uvs = [uv0, uv1, uv2, uv0, uv2, uv3];
    const cols = [c0, c1, c2, c0, c2, c3];
    for (let i = 0; i < 6; i++) {
      const o = i * STRIDE;
      verts[o] = pts[i].x;
      verts[o + 1] = pts[i].y;
      verts[o + 2] = uvs[i].x;
      verts[o + 3] = uvs[i].y;
      verts[o + 4] = cols[i].r;
      verts[o + 5] = cols[i].g;
      verts[o + 6] = cols[i].b;
      verts[o + 7] = cols[i].a;
    }
    const b = this.batch(tex);
    (blend === 'add' ? b.add : b.alpha).push(verts);
    this.drawCalls++;
  }

  /** 提交批次并转换到屏幕 */
  present(_ctx?: CanvasRenderingContext2D): void {
    const gl = this.gl;
    gl.useProgram(this.quadProg);
    gl.uniform2f(this.quadLoc['uViewport'], this.w, this.h);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enable(gl.BLEND);
    for (const fbo of [this.alphaFbo, this.addFbo]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, this.w, this.h);
      if (fbo === this.alphaFbo) {
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      } else {
        gl.blendFunc(gl.ONE, gl.ONE);
      }
      for (const b of this.batches) {
        const list = fbo === this.alphaFbo ? b.alpha : b.add;
        if (list.length === 0) continue;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, b.glTex);
        gl.uniform1i(this.quadLoc['uTex'], 0);
        const two = b.tex.two;
        gl.uniform1i(this.quadLoc['uTwo'], two ? 1 : 0);
        if (two) {
          gl.uniform3fv(this.quadLoc['uBlack'], two.black);
          gl.uniform3fv(this.quadLoc['uWhite'], two.white);
          gl.uniform3fv(this.quadLoc['uTint'], two.tint);
          gl.uniform1f(this.quadLoc['uVctrSingle'], two.vctrSingle);
          gl.uniform1f(this.quadLoc['uVctrBOrW'], two.vctrBOrW);
        }
        let count = 0;
        for (const v of list) count += v.length;
        if (b.buffer.length < count) b.buffer = new Float32Array(count);
        let offset = 0;
        for (const v of list) {
          b.buffer.set(v, offset);
          offset += v.length;
        }
        gl.bufferData(gl.ARRAY_BUFFER, b.buffer.subarray(0, count), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, count / STRIDE);
      }
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.presentProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.alphaTex);
    gl.uniform1i(this.presentLoc['uAlpha'], 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.addTex);
    gl.uniform1i(this.presentLoc['uAdd'], 1);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  /** 释放资源 */
  destroy(): void {
    const gl = this.gl;
    gl.deleteProgram(this.quadProg);
    gl.deleteProgram(this.presentProg);
    gl.deleteVertexArray(this.vao);
    gl.deleteVertexArray(this.emptyVao);
    gl.deleteBuffer(this.vbo);
    gl.deleteTexture(this.alphaTex);
    gl.deleteTexture(this.addTex);
    gl.deleteFramebuffer(this.alphaFbo);
    gl.deleteFramebuffer(this.addFbo);
    for (const b of this.batches) gl.deleteTexture(b.glTex);
    this.batches.length = 0;
  }
}
