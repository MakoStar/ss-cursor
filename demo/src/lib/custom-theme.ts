import { hexToUnit, mixHex } from './color';
import { buildCustomSprites } from './custom-sprites';
import type { CustomThemeParams, ParticleSystemEntry, ThemeDefinition } from './types';

export type CustomThemeVariant = 'aurora';

export interface CustomThemeSpec {
  name: string;
  label: string;
  variant: CustomThemeVariant;
  params: CustomThemeParams;
}

export const CUSTOM_THEME_NAME = 'aurora-prism';

/** 自定义主题预设列表 */
export const CUSTOM_THEME_PRESETS: CustomThemeSpec[] = [
  {
    name: CUSTOM_THEME_NAME,
    label: '测试',
    variant: 'aurora',
    params: {
      primary: '#5eead4',
      secondary: '#818cf8',
      accent: '#f0abfc',
      imageShape: 'star',
      shardShape: 'shard',
      textureSize: 256,
      ringThickness: 0.14,
      glow: 0.9,
      shardCount: 12,
      shardSpeed: 140,
      trailColor: '#5eead4',
      trailWidth: 11,
      trailLife: 0.3,
      trailSoftness: 0.32,
      holdEnabled: true,
      emitColor: '#f0abfc',
      emitRate: 11,
      emitSpeed: 15,
      emitSize: 10,
      emitLife: 0.8,
    },
  },
];

/** 自定义主题默认参数 */
export const DEFAULT_CUSTOM_PARAMS: CustomThemeParams = CUSTOM_THEME_PRESETS[0].params;

const CUSTOM_ASSET_FILES: Record<string, string> = {
  ring: 'fx_aurora_ring.png',
  core: 'fx_aurora_core.png',
  shard: 'fx_aurora_shard.png',
  trail: 'fx_aurora_trail.png',
  cursor: 'fx_aurora_cursor.png',
  pointer: 'fx_aurora_pointer.png',
};

/** 取自定义主题静态主图或动态生成 */
function resolveCustomSprites(params: CustomThemeParams): Record<string, string> {
  const isDefault = JSON.stringify(params) === JSON.stringify(DEFAULT_CUSTOM_PARAMS);
  if (isDefault && typeof document !== 'undefined') {
    const base = new URL(`assets/themes/customs/${CUSTOM_THEME_NAME}/`, document.baseURI);
    const out: Record<string, string> = {};
    for (const [key, file] of Object.entries(CUSTOM_ASSET_FILES)) {
      out[key] = new URL(file, base).href;
    }
    return out;
  }
  return buildCustomSprites(params);
}

const TAU = Math.PI * 2;

/** 白色常量起点 */
const WHITE = {
  s: 0,
  min: { r: 1, g: 1, b: 1, a: 1 },
  max: { r: 1, g: 1, b: 1, a: 1 },
  colors: [
    { t: 0, r: 1, g: 1, b: 1 },
    { t: 1, r: 1, g: 1, b: 1 },
  ],
  alphas: [
    { t: 0, a: 1 },
    { t: 1, a: 1 },
  ],
};

/** 构建测试自定义主题 */
export function buildCustomTheme(spec: CustomThemeSpec): ThemeDefinition {
  const params = spec.params;
  const sprites = resolveCustomSprites(params);
  const primary = hexToUnit(params.primary);
  const secondary = hexToUnit(params.secondary);
  const accent = hexToUnit(params.accent);
  const trailDeep = hexToUnit(mixHex(params.trailColor, '#041b2e', 0.45));
  const trailMain = hexToUnit(params.trailColor);
  const trailLight = hexToUnit(mixHex(params.trailColor, '#ffffff', 0.55));
  const emitColor = hexToUnit(params.emitColor);
  const emitDeep = hexToUnit(mixHex(params.emitColor, params.primary, 0.45));
  const ribbonColors = [
    { t: 0, ...trailDeep },
    { t: 0.55, ...trailMain },
    { t: 0.85, ...trailLight },
    { t: 1, ...trailLight },
  ];

  const click: ParticleSystemEntry[] = [
    {
      name: 'Theme Halo',
      texture: 'fx_aurora_ring',
      blend: 'alpha',
      renderMode: 0,
      bloom: 1.85,
      delay: 0,
      duration: 1,
      initial: {
        lifetime: { s: 0, v: 0.62 },
        speed: { s: 0, v: 0 },
        size: { s: 0, v: 92 },
        rotation: { s: 3, min: 0, max: TAU },
        color: WHITE,
        gravity: { s: 0, v: 0 },
        maxParticles: 8,
      },
      emission: { bursts: [{ time: 0, count: 1 }] },
      size: {
        s: 1,
        v: 1,
        min: 1,
        keys: [
          [0, 0.35, 2.4, 2.4],
          [0.22, 0.92, 0.8, 0.8],
          [1, 1.8, 0.6, 0.6],
        ],
      },
      color: {
        s: 1,
        colors: [
          { t: 0, r: 1, g: 1, b: 1 },
          { t: 0.45, ...accent },
          { t: 1, ...secondary },
        ],
        alphas: [
          { t: 0, a: 0 },
          { t: 0.1, a: 1 },
          { t: 0.55, a: 0.9 },
          { t: 1, a: 0 },
        ],
      },
    },
    {
      name: 'Theme Core',
      texture: 'fx_aurora_core',
      blend: 'add',
      renderMode: 0,
      bloom: 2.4,
      delay: 0,
      duration: 1,
      initial: {
        lifetime: { s: 0, v: 0.38 },
        speed: { s: 0, v: 0 },
        size: { s: 0, v: 112 },
        rotation: { s: 3, min: 0, max: TAU },
        color: WHITE,
        gravity: { s: 0, v: 0 },
        maxParticles: 8,
      },
      emission: { bursts: [{ time: 0, count: 1 }] },
      size: {
        s: 1,
        v: 1,
        min: 1,
        keys: [
          [0, 0.5, 1.5, 1.5],
          [0.25, 1.08, 0, 0],
          [1, 0.2, 0, 0],
        ],
      },
      rotation: { s: 3, min: -2.2, max: 2.2 },
      color: {
        s: 1,
        colors: [
          { t: 0, ...accent },
          { t: 0.5, ...primary },
          { t: 1, ...secondary },
        ],
        alphas: [
          { t: 0, a: 0 },
          { t: 0.12, a: 1 },
          { t: 0.5, a: 0.9 },
          { t: 1, a: 0 },
        ],
      },
    },
    {
      name: 'Theme Shards',
      texture: 'fx_aurora_shard',
      blend: 'alpha',
      renderMode: 0,
      bloom: 1.95,
      delay: 0.02,
      duration: 1,
      initial: {
        lifetime: { s: 3, min: 0.55, max: 0.95 },
        speed: { s: 3, min: params.shardSpeed * 0.45, max: params.shardSpeed },
        size: { s: 3, min: 18, max: 32 },
        rotation: { s: 3, min: 0, max: TAU },
        color: WHITE,
        gravity: { s: 0, v: 0.35 },
        maxParticles: 128,
      },
      emission: { bursts: [{ time: 0, count: params.shardCount }] },
      shape: { type: 10, radius: 10, radiusThickness: 0.4, arc: 360, angle: 0, length: 0 },
      clampVelocity: {
        dampen: 0,
        magnitude: { s: 0, v: 0 },
        drag: 1.7,
        dragBySize: false,
        dragByVelocity: false,
      },
      size: {
        s: 1,
        v: 1,
        min: 1,
        keys: [
          [0, 1.05, 0.5, 0.5],
          [0.65, 0.75, 0, 0],
          [1, 0.1, 0, 0],
        ],
      },
      rotation: { s: 3, min: -4.5, max: 4.5 },
      color: {
        s: 1,
        colors: [
          { t: 0, r: 1, g: 1, b: 1 },
          { t: 0.35, ...primary },
          { t: 0.7, ...secondary },
          { t: 1, ...accent },
        ],
        alphas: [
          { t: 0, a: 0 },
          { t: 0.08, a: 1 },
          { t: 0.65, a: 0.9 },
          { t: 1, a: 0 },
        ],
      },
    },
  ];

  const trail: ParticleSystemEntry[] = [
    {
      name: 'Theme Ribbon',
      texture: 'fx_aurora_trail',
      blend: 'alpha',
      renderMode: 5,
      bloom: 1.9,
      delay: 0,
      duration: 5,
      initial: {
        lifetime: { s: 0, v: params.trailLife },
        speed: { s: 0, v: 0 },
        size: { s: 0, v: params.trailWidth },
        rotation: { s: 0, v: 0 },
        color: WHITE,
        gravity: { s: 0, v: 0 },
        maxParticles: 64,
      },
      emission: { distance: { s: 0, v: 1 } },
      trail: {
        mode: 1,
        lifetime: { s: 0, v: params.trailLife },
        minVertexDistance: 0.001,
        ribbonCount: 1,
        dieWithParticles: false,
        sizeAffectsWidth: true,
        widthOverTrail: {
          s: 1,
          v: 1,
          min: 1,
          keys: [
            [0, 0.22, 1.6, 1.2],
            [0.32, 0.68, 0.5, 0.5],
            [1, 1, 0, 0],
          ],
        },
        colorOverTrail: {
          s: 1,
          colors: ribbonColors.map((color) => ({ t: color.t, r: color.r, g: color.g, b: color.b })),
          alphas: [
            { t: 0, a: 0 },
            { t: 0.28, a: 0.22 },
            { t: 0.55, a: 0.75 },
            { t: 0.85, a: 1 },
            { t: 1, a: 1 },
          ],
        },
        colorOverLifetime: {
          s: 1,
          colors: [
            { t: 0, r: 1, g: 1, b: 1 },
            { t: 1, r: 1, g: 1, b: 1 },
          ],
          alphas: [
            { t: 0, a: 1 },
            { t: 0.35, a: 1 },
            { t: 0.78, a: 0.5 },
            { t: 1, a: 0 },
          ],
        },
        inheritParticleColor: true,
        ratio: 1,
        textureMode: 0,
        worldSpace: true,
      },
      trailMaterial: {
        texture: 'fx_aurora_trail',
        blend: 'alpha',
        bloom: 1.9,
      },
    },
    ...(params.holdEnabled ? ([{
      name: 'Theme Motes',
      texture: 'fx_aurora_core',
      blend: 'alpha',
      renderMode: 0,
      bloom: 1.8,
      detachEmitter: true,
      delay: 0,
      duration: 5,
      initial: {
        lifetime: { s: 3, min: params.emitLife * 0.5, max: params.emitLife },
        speed: { s: 3, min: params.emitSpeed * 0.3, max: params.emitSpeed },
        size: { s: 3, min: params.emitSize * 0.5, max: params.emitSize },
        rotation: { s: 3, min: 0, max: TAU },
        color: WHITE,
        gravity: { s: 0, v: 0.12 },
        maxParticles: 96,
      },
      emission: {
        distance: { s: 0, v: 0.012 * (params.emitRate / 11) },
        rate: { s: 0, v: params.emitRate },
      },
      shape: { type: 10, radius: 5, radiusThickness: 1, arc: 360, angle: 0, length: 0 },
      size: {
        s: 1,
        v: 1,
        min: 1,
        keys: [
          [0, 0.8, 0.4, 0.4],
          [0.3, 1, 0, 0],
          [1, 0.05, 0, 0],
        ],
      },
      rotation: { s: 3, min: -1.6, max: 1.6 },
      color: {
        s: 1,
        colors: [
          { t: 0, r: 1, g: 1, b: 1 },
          { t: 0.4, ...emitColor },
          { t: 1, ...emitDeep },
        ],
        alphas: [
          { t: 0, a: 0 },
          { t: 0.15, a: 0.85 },
          { t: 0.6, a: 0.6 },
          { t: 1, a: 0 },
        ],
      },
    }] as ParticleSystemEntry[]) : []),
  ];

  return {
    name: spec.name,
    label: spec.label,
    clickScale: [1, 1, 1],
    trailScale: [1, 1, 1],
    spriteFiles: {
      fx_aurora_ring: sprites.ring,
      fx_aurora_core: sprites.core,
      fx_aurora_shard: sprites.shard,
      fx_aurora_trail: sprites.trail,
    },
    cursorImage: sprites.cursor,
    cursorPointerImage: sprites.pointer,
    click,
    trail,
  };
}
