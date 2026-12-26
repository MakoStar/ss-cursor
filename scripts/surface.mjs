import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';

globalThis.document = { createElement: () => createCanvas(1, 1) };
const { LinearSurface } = await import('../dist/index.esm.js');
const W = 128;
const H = 128;
const cv = createCanvas(W, H);
const ctx = cv.getContext('2d');
const sf = new LinearSurface(W, H);
const tex = {
  w: 4,
  h: 4,
  data: new Float32Array(4 * 4 * 4).fill(1),
};
const white = { r: 1, g: 1, b: 1, a: 1 };
const ink = (x, y, r) => {
  const d = ctx.getImageData(x, y, r, r).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
  return n;
};

sf.clear();
sf.blendQuad(tex, 0, 0, 4, 4, 40, 40, 60, 0, white, 'alpha');
sf.present(ctx);
assert.ok(ink(10, 10, 60) > 1000, 'big quad painted');

sf.clear();
sf.blendQuad(tex, 0, 0, 4, 4, 100, 100, 8, 0, white, 'alpha');
sf.present(ctx);
assert.equal(ink(10, 10, 60), 0, 'no residual after smaller frame');
assert.ok(ink(96, 96, 8) > 20, 'small quad painted');

sf.clear();
sf.present(ctx);
assert.equal(ink(0, 0, W), 0, 'canvas fully cleared on idle frame');
console.log('PASS surface clears stale pixels with no residual');
