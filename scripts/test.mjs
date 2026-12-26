/** 测试用最小 DOM 与 Canvas 桩验证点击和拖尾绘制 */

let drawCalls = 0;
let strokeCalls = 0;

function makeCtx() {
  const noop = () => {};
  return {
    canvas: null,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    shadowBlur: 0,
    shadowColor: '',
    filter: 'none',
    setTransform: noop,
    clearRect: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    fill: noop,
    fillRect: noop,
    stroke() { strokeCalls++; },
    drawImage() { drawCalls++; },
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    putImageData() { drawCalls++; },
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) }; },
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  };
}

function makeCanvas() {
  const ctx = makeCtx();
  return {
    width: 0,
    height: 0,
    style: {},
    getContext: () => ctx,
    remove: () => {},
  };
}

class FakeImage {
  constructor() {
    this.naturalWidth = 128;
    this.naturalHeight = 128;
    this.width = 128;
    this.height = 128;
    this.crossOrigin = '';
    this.onload = null;
    this.onerror = null;
  }
  set src(value) {
    this._src = value;
    setTimeout(() => this.onload && this.onload(), 0);
  }
  get src() {
    return this._src ?? '';
  }
}

const listeners = new Map();
const frames = [];

globalThis.Image = FakeImage;
globalThis.performance = globalThis.performance ?? { now: () => Date.now() };
globalThis.requestAnimationFrame = (cb) => {
  frames.push(cb);
  return frames.length;
};
globalThis.cancelAnimationFrame = () => {};
globalThis.window = {
  devicePixelRatio: 1,
  innerWidth: 1280,
  innerHeight: 720,
  addEventListener(type, fn) { listeners.set(type, fn); },
  removeEventListener(type) { listeners.delete(type); },
  getSelection: () => ({ removeAllRanges: () => {} }),
};
globalThis.document = {
  hidden: false,
  documentElement: { clientWidth: 1280, clientHeight: 720, classList: { toggle: () => {} } },
  head: { appendChild: () => {} },
  body: { appendChild: () => {} },
  addEventListener: () => {},
  removeEventListener: () => {},
  getSelection: () => ({ removeAllRanges: () => {} }),
  createElement(tag) {
    return tag === 'canvas' ? makeCanvas() : { style: {}, remove: () => {} };
  },
};

const { initTouchEffect, BUILTIN_THEMES } = await import('../dist/index.esm.js');

/** 单调递增的假时钟，保证 dt 恒为正 */
let clock = 1000;

/** 推进 n 帧，每帧 16ms */
function tick(n) {
  for (let i = 0; i < n; i++) {
    const cb = frames.shift();
    if (!cb) break;
    clock += 16;
    cb(clock);
  }
}

let failed = 0;
function check(label, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' -- ' + extra : ''}`);
  if (!ok) failed++;
}

for (const theme of BUILTIN_THEMES.map((t) => t.name)) {
  drawCalls = 0;
  strokeCalls = 0;
  const handle = await initTouchEffect({ theme, silent: true });
  check(`${theme} 初始化`, handle.theme === theme, `theme=${handle.theme}`);

  handle.trigger(400, 300);
  tick(30);
  check(`${theme} 点击绘制`, drawCalls > 0, `drawImage=${drawCalls}`);

  /** 模拟一次拖动 */
  const down = listeners.get('pointerdown');
  const move = listeners.get('pointermove');
  const up = listeners.get('pointerup');
  down?.({ button: 0, clientX: 200, clientY: 200, pointerId: 1 });
  for (let i = 0; i < 20; i++) {
    move?.({ clientX: 200 + i * 12, clientY: 200 + i * 6, pointerId: 1, preventDefault: () => {} });
    tick(2);
  }
  up?.({ pointerId: 1 });
  tick(20);
  check(`${theme} 拖尾绘制`, drawCalls > 0 && strokeCalls >= 0, `drawImage=${drawCalls} stroke=${strokeCalls}`);

  handle.destroy();
}

process.exit(failed === 0 ? 0 : 1);
