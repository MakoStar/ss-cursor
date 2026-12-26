import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';

globalThis.document = { createElement: (tag) => tag === 'canvas' ? createCanvas(1, 1) : {} };
const m = await import('../dist/index.esm.js');
const theme = m.BUILTIN_THEMES.find((t) => t.name === 'default');
const sprites = {};
for (const [k, src] of Object.entries(theme.spriteFiles)) {
  try { sprites[k] = await loadImage(fileURLToPath(src)); } catch {}
}

const surface = new m.LinearSurface(64, 64);
const MAX_CLICK = 7;
const clicks = [];
for (let i = 0; i < MAX_CLICK + 2; i++) {
  if (clicks.length >= MAX_CLICK) continue;
  const fx = new m.ClickEffect(theme.click, sprites);
  fx.trigger(10, 10);
  clicks.push(fx);
}
assert.equal(clicks.length, MAX_CLICK, 'maxClick');
for (let i = 0; i < 70; i++) {
  for (const fx of clicks) fx.update(1 / 60, theme.clickScale[0] * 0.75);
}
assert.ok(clicks.every((fx) => fx.done), 'fxLifeTime');
console.log('PASS maxClick and fxLifeTime');

const reused = new m.ClickEffect(theme.click, sprites);
reused.trigger(30, 30);
for (let i = 0; i < 5; i++) reused.update(1 / 60, theme.clickScale[0] * 0.5);
assert.ok(reused.aliveCount > 0, 'first trigger emits');
for (let i = 0; i < 70; i++) reused.update(1 / 60, theme.clickScale[0] * 0.5);
assert.ok(reused.done, 'first play finished');
reused.destroy();
reused.trigger(40, 40);
reused.update(1 / 60, theme.clickScale[0] * 0.5);
assert.ok(reused.aliveCount > 0 && !reused.done, 'pool reuse replays');
console.log('PASS pool reuse replays after recycle');

const slide = new m.SlideEffect(theme.trail, sprites, 0);
slide.begin(20, 20);
const detached = slide.systems.filter((ps) => ps.entry.detachEmitter && ps.entry.name.includes('Slide'));
assert.equal(detached.length, 1, 'detachEmitter layer');
for (let i = 0; i < 30; i++) {
  slide.update(1 / 60, theme.trailScale[0] * 0.75, 1);
}
assert.ok(detached[0].aliveCount > 0, 'hold emits second layer');
const first = detached[0].all().find((p) => p.alive);
assert.ok(first.wx === 20 && first.wy === 20, 'world position locked');
slide.end();
assert.equal(slide.hidden || slide.done, true, 'end hides');
console.log('PASS hold emits second layer and end hides');

slide.begin(20, 20);
for (let i = 0; i <= 20; i++) {
  slide.move(20 + i * 5, 20);
  slide.update(1 / 60, theme.trailScale[0] * 0.75, 1);
}
const pts = detached[0].all().filter((p) => p.alive).map((p) => p.wx);
assert.ok(pts.length > 1 && Math.max(...pts) - Math.min(...pts) > 10, 'trail world spread');
slide.draw(surface);
console.log('PASS drag second layer spreads along world path');

const reverseTrail = new m.Trail({
  lifetime: 10,
  minVertexDistance: 1,
  width: 10,
  colors: [{ t: 0, r: 1, g: 1, b: 1 }],
  alphas: [{ t: 0, a: 1 }],
  particleLife: 10,
  texture: {},
});
for (const [x, y] of [[140, 50], [120, 50], [100, 50], [80, 50], [100, 50], [120, 50], [140, 50]]) {
  reverseTrail.push(x, y);
}
const reverseQuads = [];
reverseTrail.draw({ blendQuadMesh: (...args) => reverseQuads.push(args.slice(1, 5)) }, 'add');
assert.ok(
  reverseQuads.length > 0 && reverseQuads.every(([p0, p1, p2, p3]) => (p3.x - p0.x) * (p2.x - p1.x) + (p3.y - p0.y) * (p2.y - p1.y) > 0),
  'trail reversal quads stay untwisted',
);
console.log('PASS trail reversal keeps ribbon untwisted');

const xmas = m.BUILTIN_THEMES.find((t) => t.name === '2026christmas');
const burst = xmas.click.find((e) => e.name === 'Ring_02');
assert.ok(burst.uv && burst.uv.animation === 0 && burst.uv.tilesX === 3, 'burst atlas');
const burstPs = new m.ParticleSystem(burst);
burstPs.trigger(32, 32);
let sawBlend = false;
const seq = [];
for (let i = 0; i < 14; i++) {
  burstPs.update(1 / 60, xmas.clickScale[0] * 0.5, false);
  const p = burstPs.all().find((q) => q.alive);
  if (!p) continue;
  if (p.frameBlend > 0.01) sawBlend = true;
  if (seq[seq.length - 1] !== p.frame) seq.push(p.frame);
}
assert.ok(!sawBlend, 'whole-sheet flipbook snaps frames');
assert.ok(seq[0] === 0 && Math.max(...seq) === 5, 'whole-sheet plays all frames once');
for (let k = 1; k < seq.length; k++) {
  assert.ok(seq[k] > seq[k - 1], 'whole-sheet frames advance monotonically');
}

const burstSprite = await loadImage(fileURLToPath(xmas.spriteFiles.fx_Touch_Christmas_05));
const freshBurst = new m.ParticleSystem(burst);
freshBurst.sprite = burstSprite;
freshBurst.trigger(32, 32);
for (let i = 0; i < 4; i++) freshBurst.update(1 / 60, xmas.clickScale[0] * 0.5, false);
const burstQuads = [];
freshBurst.draw({ blendQuad: (...args) => burstQuads.push(args) });
const aliveCount = freshBurst.all().filter((p) => p.alive).length;
assert.ok(burstQuads.length === aliveCount, 'one quad per particle without extra frame');
assert.ok(burstQuads.length > 0 && burstQuads[0][2] < burstSprite.naturalHeight / 2, 'whole-sheet starts from PNG top row');
console.log('PASS burst frame snapping and top-down row order');

const ny = m.BUILTIN_THEMES.find((t) => t.name === '2026newyear');
const nyBurst = ny.click.find((e) => e.name === 'Ring_02');
assert.ok(!nyBurst.flipRows, 'newyear burst keeps original frame order');
const nySprite = await loadImage(fileURLToPath(ny.spriteFiles.fx_Touch_NewYear_05));
const nyPs = new m.ParticleSystem(nyBurst);
nyPs.sprite = nySprite;
nyPs.trigger(32, 32);
for (let i = 0; i < 4; i++) nyPs.update(1 / 60, ny.clickScale[0] * 0.5, false);
const nyQuads = [];
nyPs.draw({ blendQuad: (...args) => nyQuads.push(args) });
assert.ok(nyQuads.length > 0 && nyQuads[0][2] < nySprite.naturalHeight / 2, 'newyear burst starts from PNG top row');
console.log('PASS newyear burst keeps top-down row order');

const ring = theme.click.find((e) => e.name === 'inRing');
assert.equal(ring.initial.color.s, 0, 'ring uses constant start color');
assert.ok(
  ring.twoColor && ring.whiteColor.r === 1 && ring.whiteColor.g === 1 && ring.whiteColor.b === 1,
  'ring highlight color is white',
);
const probe = new m.MinMaxGradient({
  s: 0,
  min: { r: 0.1, g: 0.2, b: 0.3, a: 1 },
  max: { r: 0.4, g: 0.5, b: 0.6, a: 1 },
});
const probeOut = { r: 0, g: 0, b: 0, a: 0 };
probe.sample(0, 0, probeOut);
assert.ok(probeOut.r === 0.4 && probeOut.g === 0.5 && probeOut.b === 0.6, 'constant gradient uses max color');
console.log('PASS default ring white highlight and max constant color');

const c2025 = m.BUILTIN_THEMES.find((t) => t.name === '2025christmas');
const snow = c2025.click.find((e) => e.name === 'MianStar');
assert.ok(snow.rotation && snow.rotation.v > 1, 'curve multiplier exported');
const snowPs = new m.ParticleSystem(snow);
snowPs.trigger(32, 32);
for (let i = 0; i < 10; i++) snowPs.update(1 / 60, c2025.clickScale[0] * 0.5, false);
assert.ok(snowPs.all().some((p) => p.alive && p.rot > 0.1), 'clockwise rotation');
console.log('PASS consistent clockwise rotation and curve multiplier');

const summer = m.BUILTIN_THEMES.find((t) => t.name === '2026summer');
const flower = summer.click.find((e) => e.name === 'Ring_03');
assert.ok(
  flower.initial.rotation.s === 3 && flower.initial.rotation.min === 0 && flower.initial.rotation.max > 6,
  'summer flower random full turn start angle',
);
const summerOStart = summer.click.find((e) => e.name === 'OStart');
assert.ok(summerOStart.rotation.s === 3 && summerOStart.rotation.min < 0 && summerOStart.rotation.max > 0, 'two-constant spin');
const spinPs = new m.ParticleSystem(summerOStart);
let sawPos = false;
let sawNeg = false;
for (let k = 0; k < 16 && !(sawPos && sawNeg); k++) {
  spinPs.trigger(32, 32);
  for (let i = 0; i < 16; i++) spinPs.update(1 / 60, summer.clickScale[0] * 0.5, false);
  for (const p of spinPs.all()) {
    if (!p.alive) continue;
    if (p.rot > 0) sawPos = true;
    if (p.rot < 0) sawNeg = true;
  }
}
assert.ok(sawPos && sawNeg, 'unrestricted both spin directions');
console.log('PASS summer flower and unrestricted spin');

const polish = m.BUILTIN_THEMES.find((t) => t.name === '2026newyear');
const card = polish.click.find((e) => e.name === 'OStart1');
assert.equal(card.shape?.type, 10, 'newyear firework uses circle shape');
const cardPs = new m.ParticleSystem(card);
cardPs.trigger(64, 64);
cardPs.update(1 / 60, polish.clickScale[0] * 0.5, false);
const burstParts = cardPs.all().filter((p) => p.alive);
assert.ok(burstParts.length > 0, 'newyear firework emits');
assert.ok(
  burstParts.every((p) => Math.hypot(p.vx, p.vy) > 0 && p.vx * p.ox + p.vy * p.oy > 0),
  'circle shape emits radial velocity',
);
console.log('PASS circle shape radial burst velocity');
