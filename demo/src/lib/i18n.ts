export type Lang = 'zh' | 'en';

type Vars = Record<string, string | number>;

const STORAGE_KEY = 'ss-cursor-demo-lang';

const dict: Record<Lang, Record<string, string>> = {
  zh: {
    'page.title': '星塔旅人点击特效演示',
    'sample.text': '按住拖动可以选中并复制这段文字，同时拖尾特效仍然生效。',
    'modal.exportTitle': '导出配置',
    'modal.close': '关闭',
    'modal.hint': '复制下面代码，粘贴到 createTouchEffect 调用处即可生效',
    'modal.copyCode': '复制代码',
    'modal.copied': '已复制',
    'panel.title': '控制面板',
    'panel.loading': '加载中...',
    'panel.collapse': '收起面板',
    'panel.expand': '展开面板',
    'panel.trigger': '中心触发',
    'panel.export': '导出配置',
    'panel.init': '初始化',
    'panel.destroy': '销毁',
    'panel.initializing': '初始化中...',
    'lang.switch': '切换语言',
    'section.themes': '主题',
    'theme.all': '全部主题',
    'theme.randomTest': '随机主题测试',
    'theme.custom': '自定义 · {label}',
    'custom.heading': '自定义主题 ·',
    'custom.test': '测试',
    'custom.editable': '可调',
    'custom.current': '当前',
    'custom.hint': '仅对自定义主题生效，调整后会自动切换到测试',
    'custom.primary': '主色',
    'custom.secondary': '辅色',
    'custom.accent': '点缀色',
    'custom.centerShape': '中心图形',
    'custom.shape.star': '星芒',
    'custom.shape.prism': '棱镜',
    'custom.shape.flower': '花灵',
    'custom.shardShape': '碎片图形',
    'custom.shard.shard': '晶屑',
    'custom.shard.petal': '花瓣',
    'custom.shard.diamond': '菱晶',
    'custom.textureSize': '贴图尺寸',
    'custom.ring': '环形粗细',
    'custom.glow': '光晕强度',
    'custom.shardCount': '碎片数量',
    'custom.shardSpeed': '碎片速度',
    'custom.trailEffect': '拖尾效果',
    'custom.trailColor': '拖尾颜色',
    'custom.trailWidth': '拖尾宽度',
    'custom.trailLife': '拖尾留存',
    'custom.trailSoft': '拖尾柔边',
    'custom.holdEmitter': '按住发射器',
    'custom.enabled': '启用',
    'custom.emitColor': '发射颜色',
    'custom.emitRate': '发射速率',
    'custom.emitSpeed': '发射速度',
    'custom.emitSize': '粒子大小',
    'custom.emitLife': '粒子寿命',
    'custom.reset': '重置自定义参数',
    'section.backdrop': '背景',
    'backdrop.space': '深空',
    'backdrop.white': '纯白',
    'backdrop.gray': '浅灰',
    'backdrop.pink': '樱粉',
    'backdrop.mint': '薄荷',
    'section.params': '参数',
    'param.scale': '缩放倍率',
    'param.trailWidth': '拖尾宽度',
    'param.holdDelay': '拖尾延迟',
    'param.reset': '重置参数',
    'section.runtime': '渲染与交互',
    'runtime.backend': '渲染后端',
    'runtime.cursorSource': '自定义光标',
    'runtime.cursor.theme': '主题自定义',
    'runtime.cursor.game': '游戏内光标',
    'runtime.gameCursor': '启用游戏光标',
    'runtime.clickEffect': '启用点击特效',
    'runtime.trailEffect': '启用拖尾特效',
    'runtime.holdEffect': '启用按住特效',
    'runtime.colorTrail': '启用颜色拖尾',
    'runtime.scatterTrail': '启用散射拖尾',
    'runtime.followTrail': '启用跟随拖尾',
    'runtime.randomAuto': '随机轮播测试 每 2 秒',
    'filter.all': '全部主题',
    'filter.custom': '自定义',
    'filter.default': '默认主题',
    'filter.year': '{year} 年',
    'status.loading': '加载中...',
    'status.failed': '初始化失败：{msg}',
    'status.destroyed': '已销毁',
    'status.exported': '已生成配置代码 {theme}',
    'status.theme': '主题',
    'status.backend': '后端',
    'status.trail': '拖尾',
    'status.holdEffect': '按住特效',
    'status.followTrail': '跟随拖尾',
    'status.custom': '自定义',
    'status.texture': '贴图',
    'status.shape': '图',
    'status.shards': '碎片',
    'status.hold': '按住',
    'status.on': '开',
    'status.off': '关',
    'status.holdOn': '开 {color} 速率 {rate}',
    'status.random': '随机轮播测试中',
  },
  en: {
    'page.title': 'Stella Sora Touch Effects Demo',
    'sample.text': 'Hold and drag to select and copy this text while the trail effect stays active.',
    'modal.exportTitle': 'Export Config',
    'modal.close': 'Close',
    'modal.hint': 'Copy the code below and paste it into your createTouchEffect call.',
    'modal.copyCode': 'Copy Code',
    'modal.copied': 'Copied',
    'panel.title': 'Control Panel',
    'panel.loading': 'Loading...',
    'panel.collapse': 'Collapse panel',
    'panel.expand': 'Expand panel',
    'panel.trigger': 'Trigger Center',
    'panel.export': 'Export Config',
    'panel.init': 'Initialize',
    'panel.destroy': 'Destroy',
    'panel.initializing': 'Initializing...',
    'lang.switch': 'Switch language',
    'section.themes': 'Themes',
    'theme.all': 'All Themes',
    'theme.randomTest': 'Random Theme Test',
    'theme.custom': 'Custom · {label}',
    'custom.heading': 'Custom Theme ·',
    'custom.test': 'Test',
    'custom.editable': 'Editable',
    'custom.current': 'Current',
    'custom.hint': 'Only applies to custom themes; changes switch to the test theme automatically',
    'custom.primary': 'Primary',
    'custom.secondary': 'Secondary',
    'custom.accent': 'Accent',
    'custom.centerShape': 'Center Shape',
    'custom.shape.star': 'Star',
    'custom.shape.prism': 'Prism',
    'custom.shape.flower': 'Flower',
    'custom.shardShape': 'Shard Shape',
    'custom.shard.shard': 'Shard',
    'custom.shard.petal': 'Petal',
    'custom.shard.diamond': 'Diamond',
    'custom.textureSize': 'Texture Size',
    'custom.ring': 'Ring Thickness',
    'custom.glow': 'Glow',
    'custom.shardCount': 'Shard Count',
    'custom.shardSpeed': 'Shard Speed',
    'custom.trailEffect': 'Trail Effect',
    'custom.trailColor': 'Trail Color',
    'custom.trailWidth': 'Trail Width',
    'custom.trailLife': 'Trail Lifetime',
    'custom.trailSoft': 'Trail Softness',
    'custom.holdEmitter': 'Hold Emitter',
    'custom.enabled': 'Enabled',
    'custom.emitColor': 'Emit Color',
    'custom.emitRate': 'Emit Rate',
    'custom.emitSpeed': 'Emit Speed',
    'custom.emitSize': 'Particle Size',
    'custom.emitLife': 'Particle Lifetime',
    'custom.reset': 'Reset Custom Parameters',
    'section.backdrop': 'Backdrop',
    'backdrop.space': 'Deep Space',
    'backdrop.white': 'Pure White',
    'backdrop.gray': 'Light Gray',
    'backdrop.pink': 'Sakura Pink',
    'backdrop.mint': 'Mint',
    'section.params': 'Parameters',
    'param.scale': 'Scale',
    'param.trailWidth': 'Trail Width',
    'param.holdDelay': 'Trail Delay',
    'param.reset': 'Reset Parameters',
    'section.runtime': 'Rendering & Interaction',
    'runtime.backend': 'Render Backend',
    'runtime.cursorSource': 'Custom Cursor',
    'runtime.cursor.theme': 'Theme Custom',
    'runtime.cursor.game': 'In-Game Cursor',
    'runtime.gameCursor': 'Enable Game Cursor',
    'runtime.clickEffect': 'Enable Click Effect',
    'runtime.trailEffect': 'Enable Trail Effect',
    'runtime.holdEffect': 'Enable Hold Effect',
    'runtime.colorTrail': 'Enable Color Trail',
    'runtime.scatterTrail': 'Enable Scatter Trail',
    'runtime.followTrail': 'Enable Follow Trail',
    'runtime.randomAuto': 'Random Cycle Test every 2s',
    'filter.all': 'All Themes',
    'filter.custom': 'Custom',
    'filter.default': 'Default',
    'filter.year': '{year} Themes',
    'status.loading': 'Loading...',
    'status.failed': 'Initialization failed: {msg}',
    'status.destroyed': 'Destroyed',
    'status.exported': 'Config code generated for {theme}',
    'status.theme': 'Theme',
    'status.backend': 'Backend',
    'status.trail': 'Trail',
    'status.holdEffect': 'Hold Effect',
    'status.followTrail': 'Follow Trail',
    'status.custom': 'Custom',
    'status.texture': 'Texture',
    'status.shape': 'Shape',
    'status.shards': 'Shards',
    'status.hold': 'Hold',
    'status.on': 'On',
    'status.off': 'Off',
    'status.holdOn': 'On {color} rate {rate}',
    'status.random': 'Random cycle test running',
  },
};

let current: Lang = 'zh';

/** 获取当前语言 */
export function getLang(): Lang {
  return current;
}

/** 获取翻译文本 */
export function t(key: string, vars?: Vars): string {
  let text = dict[current][key] ?? dict.zh[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

/** 本地化主题标签 */
export function localizeLabel(label: string): string {
  return label === '测试' ? t('custom.test') : label;
}

/** 应用页面静态文案 */
export function applyI18n(): void {
  document.documentElement.lang = current === 'zh' ? 'zh-CN' : 'en';
  document.title = t('page.title');
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n ?? '');
  });
  document.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((node) => {
    node.setAttribute('aria-label', t(node.dataset.i18nAria ?? ''));
  });
  const langBtn = document.getElementById('btnLang');
  if (langBtn) {
    langBtn.textContent = current === 'zh' ? 'EN' : '中文';
    langBtn.setAttribute('aria-label', t('lang.switch'));
    langBtn.title = t('lang.switch');
  }
}

/** 初始化语言并应用静态文案 */
export function initI18n(): Lang {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    stored = null;
  }
  if (stored === 'zh' || stored === 'en') {
    current = stored;
  } else {
    const language = (navigator.language || 'zh').toLowerCase();
    current = language.startsWith('zh') ? 'zh' : 'en';
  }
  applyI18n();
  return current;
}

/** 切换语言并持久化 */
export function setLang(lang: Lang): void {
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
  }
  applyI18n();
}
