/** 曲线关键帧 */
export type CurveKey = [number, number, number, number];

/** 颜色各通道分量 */
export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** 颜色关键帧列表 */
export interface ColorKey {
  t: number;
  r: number;
  g: number;
  b: number;
  /** 色键自带透明度供取色使用 */
  a?: number;
}

/** 透明度关键帧列表 */
export interface AlphaKey {
  t: number;
  a: number;
}

/** 精简后的导入数据 */
export interface CurveData {
  /** 曲线采样模式 */
  s: number;
  /** 常量值 */
  v?: number;
  /** 最小常量 */
  min?: number;
  /** 最大常量 */
  max?: number;
  /** 主曲线关键帧 */
  keys?: CurveKey[];
  /** 副曲线关键帧用于双曲线插值 */
  keysMin?: CurveKey[];
}

/** 精简后的导入数据 */
export interface GradientData {
  /** 渐变采样模式 */
  s: number;
  /** 渐变起始色 */
  min?: RGBA;
  /** 渐变结束色 */
  max?: RGBA;
  /** 颜色关键帧列表 */
  colors?: ColorKey[];
  /** 透明度关键帧列表 */
  alphas?: AlphaKey[];
}

/** 粒子初始模块 */
export interface InitialData {
  lifetime: CurveData;
  speed: CurveData;
  size: CurveData;
  rotation: CurveData;
  color?: GradientData;
  gravity: CurveData;
  maxParticles: number;
}

/** 粒子发射模块 */
export interface EmissionData {
  /** 每秒发射粒子数 */
  rate?: CurveData;
  /** 每单位距离发射粒子数 */
  distance?: CurveData;
  /** 定时爆发发射列表 */
  bursts?: { time: number; count: number }[];
}

/** 粒子限速模块 */
export interface ClampVelocityData {
  /** 超出限速部分的逐帧拉回比例 */
  dampen: number;
  /** 速度上限曲线 */
  magnitude: CurveData;
  /** 线性阻力系数 */
  drag?: number;
  /** 阻尼是否按粒子缩放 */
  dragBySize?: boolean;
  /** 阻力是否按速度放大 */
  dragByVelocity?: boolean;
}

/** 粒子形状模块 */
export interface ShapeData {
  /** 形状类型锥形按圆周采样 */
  type: number;
  /** 发射体半径 */
  radius: number;
  /** 发射厚度取边缘或整个体积 */
  radiusThickness?: number;
  /** 发射弧角度 */
  arc: number;
  /** 锥形张角 */
  angle: number;
  /** 发射体长度 */
  length: number;
  /** 随机方向比例 */
  randomDirection?: number;
  /** 球面方向比例 */
  sphericalDirection?: number;
}

/** 序列帧模块 */
export interface UvData {
  /** 图集横向帧数 */
  tilesX: number;
  /** 图集纵向帧数 */
  tilesY: number;
  /** 动画模式为单行按帧率播放 */
  animation: number;
  /** 每秒播放帧数 */
  fps: number;
  /** 帧随时间变化曲线 */
  frameOverTime?: CurveData;
  /** 起始帧序号 */
  startFrame?: CurveData;
  /** 曲线数据 */
  rowMode?: number;
  /** 指定行号 */
  rowIndex?: number;
  /** 兼容旧导入的字段 */
  randomRow?: boolean;
  /** 序列帧播放次数 */
  cycles?: number;
}

/** 拖尾模块数据 */
export interface TrailData {
  /** 普通拖尾模式 */
  mode: number;
  /** 拖尾顶点存活时间 */
  lifetime?: CurveData;
  /** 拖尾最小顶点间距 */
  minVertexDistance: number;
  /** 拖尾条数 */
  ribbonCount: number;
  /** 拖尾是否随粒子消亡 */
  dieWithParticles: boolean;
  /** 宽度受粒子尺寸影响 */
  sizeAffectsWidth: boolean;
  /** 宽度曲线 */
  widthOverTrail?: CurveData;
  /** 沿拖尾的颜色渐变 */
  colorOverTrail?: GradientData;
  /** 粒子生命周期上的颜色渐变与相 */
  colorOverLifetime?: GradientData;
  /** 拖尾是否继承粒子颜色 */
  inheritParticleColor?: boolean;
  /** 参与拖尾的粒子比例 */
  ratio?: number;
  /** 贴图拉伸模式 */
  textureMode?: number;
  /** 拖尾顶点是否留在世界空间 */
  worldSpace?: boolean;
}

/** 粒子系统条目由导入生成 */
export interface ParticleSystemEntry {
  /** 粒子系统名称 */
  name: string;
  /** 贴图键对应主题资源表 */
  texture: string;
  /** 混合模式为叠加或透明 */
  blend: 'add' | 'alpha';
  /** 渲染模式为只画拖尾不画粒子 */
  renderMode: number;
  /** 粒子发射后脱离发射器留在世界 */
  detachEmitter?: boolean;
  /** 整图序列帧按 PNG 底行起播 */
  flipRows?: boolean;
  /** 材质提亮系数 */
  bloom?: number;
  /** 材质双色开关 */
  twoColor?: boolean;
  /** 材质参数 */
  tintColor?: RGBA;
  /** 材质参数 */
  blackColor?: RGBA;
  /** 材质参数 */
  whiteColor?: RGBA;
  /** 材质参数 */
  blackColorBloom?: number;
  /** 材质参数 */
  whiteColorBloom?: number;
  /** 材质参数 */
  colorOffset?: number;
  /** 材质参数 */
  gradientSmooth?: number;
  /** 材质顶点色混合系数 */
  vctrSingle?: number;
  /** 材质顶点色作用分支 */
  vctrBOrW?: number;
  /** 拖尾专用材质来自渲染器第二槽 */
  trailMaterial?: {
    texture: string;
    blend: 'add' | 'alpha';
    bloom?: number;
    twoColor?: boolean;
    tintColor?: RGBA;
    blackColor?: RGBA;
    whiteColor?: RGBA;
    blackColorBloom?: number;
    whiteColorBloom?: number;
    colorOffset?: number;
    gradientSmooth?: number;
    vctrSingle?: number;
    vctrBOrW?: number;
  };
  /** 启动延迟秒数 */
  delay?: number;
  /** 粒子系统时长秒数 */
  duration?: number;
  /** 模拟速度 */
  simulationSpeed?: number;
  /** 粒子初始模块 */
  initial: InitialData;
  /** 粒子发射模块 */
  emission?: EmissionData;
  /** 尺寸随生命周期变化 */
  size?: CurveData;
  /** 颜色随生命周期变化 */
  color?: GradientData;
  /** 旋转随生命周期变化角速度为弧度 */
  rotation?: CurveData;
  /** 粒子限速模块 */
  clampVelocity?: ClampVelocityData;
  /** 粒子形状模块 */
  shape?: ShapeData;
  /** 序列帧模块 */
  uv?: UvData;
  /** 拖尾模块数据 */
  trail?: TrailData;
}

/** 单位到像素的缩放倍率 */
export type Scale3 = [number, number, number];

/** 主题定义 */
export interface ThemeDefinition {
  /** 主题名用于选项查找 */
  name: string;
  /** 显示名缺省使用主题名 */
  label?: string;
  /** 年份默认主题无年份 */
  year?: string;
  /** 贴图键 */
  spriteFiles: Record<string, string>;
  /** 点击特效的粒子系统 */
  click: ParticleSystemEntry[];
  /** 点击特效的粒子系统 */
  trail: ParticleSystemEntry[];
  /** 点击特效的缩放倍率 */
  clickScale?: Scale3;
  /** 拖尾特效的缩放倍率 */
  trailScale?: Scale3;
  /** 普通区域光标 */
  cursorImage?: string;
  /** 可交互元素光标 */
  cursorPointerImage?: string;
  /** 日期匹配函数供自动选择使用 */
  matchDate?: () => boolean;
}

/** 贴图已加载的主题对象 */
export interface LoadedTheme extends ThemeDefinition {
  sprites: Record<string, HTMLImageElement>;
}

/** 初始化选项 */
export interface TouchEffectOptions {
  /** 主题名或 auto 按日期自动匹配或 random 随机选择 */
  theme?: string;
  /** 运行时注册的自定义主题列表 */
  customThemes?: ThemeDefinition[];
  /** 缩放倍率乘在主题缩放上 */
  scale?: number;
  /** 拖尾宽度相对粒子尺寸的额外比 */
  trailWidthScale?: number;
  /** 拖尾激活延迟毫秒数 */
  holdDelay?: number;
  /** 画布层级 */
  zIndex?: number;
  /** 是否启用游戏光标 */
  gameCursor?: boolean;
  /** 是否启用点击特效 */
  clickEffect?: boolean;
  /** 是否启用拖尾特效 */
  trailEffect?: boolean;
  /** 是否启用按住特效 */
  holdEffect?: boolean;
  /** 是否启用颜色拖尾 */
  colorTrail?: boolean;
  /** 是否启用散射拖尾 */
  scatterTrail?: boolean;
  /** 是否启用跟随拖尾 */
  followTrail?: boolean;
  /** 是否静默控制台日志 */
  silent?: boolean;
  /** 渲染后端选择 */
  backend?: 'auto' | 'webgl2' | 'canvas';
}

/** 内部解析后的配置 */
export interface ResolvedConfig {
  themeName: string;
  customThemes: ThemeDefinition[];
  scale: number;
  trailWidthScale: number;
  holdDelay: number;
  zIndex: number;
  gameCursor: boolean;
  clickEffect: boolean;
  trailEffect: boolean;
  holdEffect: boolean;
  colorTrail: boolean;
  scatterTrail: boolean;
  followTrail: boolean;
  silent: boolean;
  backend: 'auto' | 'webgl2' | 'canvas';
}
