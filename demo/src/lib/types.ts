export interface DemoThemeMeta {
  name: string;
  label: string;
  year?: string;
  custom?: boolean;
  preset?: 'custom' | 'ba';
}

export interface TouchHandle {
  destroy(): void;
  trigger(x: number, y: number): void;
  readonly theme: string;
  readonly backend: string;
}

export interface TouchEffectInstance extends TouchHandle {
  init(): Promise<TouchHandle>;
}

export interface TouchModule {
  createTouchEffect(options: Record<string, unknown>): TouchEffectInstance;
  BUILTIN_THEMES: { name: string; label?: string; year?: string }[];
}

export interface Backdrop {
  name: string;
  label: string;
  swatch: string;
  background: string;
  light?: boolean;
}

export interface RuntimeState {
  scale: number;
  trailWidthScale: number;
  holdDelay: number;
  gameCursor: boolean;
  clickEffect: boolean;
  trailEffect: boolean;
  holdEffect: boolean;
  colorTrail: boolean;
  scatterTrail: boolean;
  followTrail: boolean;
  backend: string;
}

export interface CustomThemeParams {
  primary: string;
  secondary: string;
  accent: string;
  imageShape: 'star' | 'prism' | 'flower';
  shardShape: 'shard' | 'petal' | 'diamond';
  textureSize: number;
  ringThickness: number;
  glow: number;
  shardCount: number;
  shardSpeed: number;
  trailColor: string;
  trailWidth: number;
  trailLife: number;
  trailSoftness: number;
  holdEnabled: boolean;
  emitColor: string;
  emitRate: number;
  emitSpeed: number;
  emitSize: number;
  emitLife: number;
}

export interface ParticleSystemEntry {
  name: string;
  texture: string;
  blend: 'add' | 'alpha';
  renderMode?: number;
  [key: string]: unknown;
}

export interface ThemeDefinition {
  name: string;
  label?: string;
  year?: string;
  spriteFiles: Record<string, string>;
  click: ParticleSystemEntry[];
  trail: ParticleSystemEntry[];
  clickScale?: [number, number, number];
  trailScale?: [number, number, number];
  cursorImage?: string;
  cursorPointerImage?: string;
  matchDate?: () => boolean;
  [key: string]: unknown;
}
