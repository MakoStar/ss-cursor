import { applyBackdrop, BACKDROPS } from '../lib/backdrops';
import { defaultCursorAssets } from '../lib/assets';
import {
  buildCustomTheme,
  CUSTOM_THEME_NAME,
  CUSTOM_THEME_PRESETS,
  type CustomThemeSpec,
} from '../lib/custom-theme';
import { byId } from '../lib/dom';
import { EffectSession } from '../lib/effect-session';
import { getLang, initI18n, localizeLabel, setLang, t, type Lang } from '../lib/i18n';
import { buildThemeCatalog, loadTouchModule, themeDisplayName } from '../lib/theme-catalog';
import type {
  CustomThemeParams,
  DemoThemeMeta,
  RuntimeState,
  ThemeDefinition,
} from '../lib/types';

const el = byId;

/** 将资源地址转换为内联数据 */
async function inlineAsset(value: string): Promise<string> {
  if (value.startsWith('data:')) return value;
  try {
    const res = await fetch(value, { cache: 'force-cache' });
    if (!res.ok) return value;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : value);
      reader.onerror = () => resolve(value);
      reader.readAsDataURL(blob);
    });
  } catch {
    return value;
  }
}

/** 初始化演示页 */
export async function initDemo(): Promise<void> {
  initI18n();
  const mod = await loadTouchModule();
  const catalog = buildThemeCatalog(mod);
  const years = Array.from(
    new Set(catalog.map((theme) => theme.year).filter((year): year is string => Boolean(year))),
  ).sort();

  let yearFilter = 'default';
  let current = 'default';
  let backdrop = BACKDROPS[0].name;
  let randomTest = false;
  let randomTimer: number | null = null;
  let rebuildTimer: number | null = null;

  const state: RuntimeState = {
    scale: 1,
    trailWidthScale: 1,
    holdDelay: 0,
    gameCursor: true,
    clickEffect: true,
    trailEffect: true,
    holdEffect: true,
    colorTrail: true,
    scatterTrail: true,
    followTrail: false,
    backend: 'auto',
  };
  const customSpecs = new Map<string, CustomThemeSpec>(
    CUSTOM_THEME_PRESETS.map((preset) => [preset.name, { ...preset, params: { ...preset.params } }]),
  );
  const customDefaults = new Map<string, CustomThemeParams>(
    CUSTOM_THEME_PRESETS.map((preset) => [preset.name, { ...preset.params }]),
  );
  let activeCustomName = CUSTOM_THEME_NAME;
  let custom: CustomThemeParams = customSpecs.get(CUSTOM_THEME_NAME)!.params;
  let customKey = '';
  let customTheme: ThemeDefinition | null = null;
  let cursorSource: 'theme' | 'game' = 'theme';
  const session = new EffectSession(mod);

  /** 获取当前自定义主题并缓存生成结果 */
  function currentCustomTheme(): ThemeDefinition {
    const spec = customSpecs.get(activeCustomName) ?? customSpecs.get(CUSTOM_THEME_NAME)!;
    const key = `${spec.name}|${JSON.stringify(spec.params)}`;
    if (key !== customKey || !customTheme) {
      customTheme = buildCustomTheme(spec);
      customKey = key;
    }
    if (cursorSource === 'game') return { ...customTheme, ...defaultCursorAssets() };
    return customTheme;
  }

  /** 停止随机轮播并复位开关 */
  function cancelRandomAuto(): void {
    if (randomTimer !== null) {
      window.clearInterval(randomTimer);
      randomTimer = null;
    }
    randomTest = false;
    const box = document.getElementById('randomAuto') as HTMLInputElement | null;
    if (box) box.checked = false;
  }

  /** 当前筛选后的主题列表 */
  function filteredThemes(): DemoThemeMeta[] {
    if (yearFilter === 'all') return catalog;
    if (yearFilter === 'custom') return catalog.filter((theme) => theme.custom);
    if (yearFilter === 'default') return catalog.filter((theme) => !theme.custom && !theme.year);
    return catalog.filter((theme) => theme.year === yearFilter);
  }

  /** 更新自定义编辑区标题 */
  function updateCustomTitle(): void {
    const spec = customSpecs.get(activeCustomName);
    el('customTitle').textContent = spec ? localizeLabel(spec.label) : t('filter.custom');
  }

  /** 更新面板头部当前主题与标记 */
  function updateHeader(): void {
    const info = catalog.find((theme) => theme.name === current);
    el('themeLabel').textContent = info ? themeDisplayName(info) : current;
    el('yearBadge').textContent = yearFilter === 'all'
      ? t('filter.all')
      : yearFilter === 'custom'
        ? t('filter.custom')
        : yearFilter === 'default'
          ? t('filter.default')
          : t('filter.year', { year: yearFilter });
    updateCustomTitle();
    el('customBadge').textContent = current === activeCustomName ? t('custom.current') : t('custom.editable');
    el('customSection').classList.toggle('active', current === activeCustomName);
  }

  /** 渲染分类筛选按钮 */
  function renderYears(): void {
    const box = el('years');
    box.innerHTML = '';
    const options = [
      { value: 'default', label: t('filter.default') },
      ...years.map((year) => ({ value: year, label: year })),
      { value: 'custom', label: t('filter.custom') },
    ];
    for (const option of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chip${option.value === yearFilter ? ' active' : ''}`;
      btn.textContent = option.label;
      btn.onclick = () => setYearFilter(option.value);
      box.appendChild(btn);
    }
  }

  /** 渲染当前分类下的主题按钮 */
  function renderThemes(): void {
    const box = el('themes');
    box.innerHTML = '';
    for (const theme of filteredThemes()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `theme-btn${theme.name === current ? ' active' : ''}`;
      btn.textContent = themeDisplayName(theme);
      btn.title = theme.name;
      btn.onclick = () => selectTheme(theme.name);
      box.appendChild(btn);
    }
  }

  /** 渲染背景主题按钮 */
  function renderBackdrops(): void {
    const box = el('bgs');
    box.innerHTML = '';
    for (const item of BACKDROPS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bg-btn${item.name === backdrop ? ' active' : ''}`;
      btn.innerHTML = `<i style="background:${item.swatch}"></i>${t(`backdrop.${item.name}`)}`;
      btn.onclick = () => {
        backdrop = item.name;
        applyBackdrop(item);
        renderBackdrops();
      };
      box.appendChild(btn);
    }
  }

  /** 切换当前主题并同步自定义编辑对象 */
  function focusTheme(name: string): void {
    if (customSpecs.has(name)) {
      activeCustomName = name;
      custom = customSpecs.get(name)!.params;
      syncCustomControls();
    }
    current = name;
  }

  /** 选中指定主题并重建 */
  function selectTheme(name: string): void {
    cancelRandomAuto();
    if (current === name) return;
    focusTheme(name);
    renderThemes();
    updateHeader();
    void rebuild();
  }

  /** 切换分类筛选并自动选中可用主题 */
  function setYearFilter(year: string): void {
    yearFilter = year;
    const pool = filteredThemes();
    if (pool.length > 0 && !pool.some((theme) => theme.name === current)) {
      focusTheme(pool[0].name);
      renderYears();
      renderThemes();
      updateHeader();
      void rebuild();
      return;
    }
    renderYears();
    renderThemes();
    updateHeader();
  }

  /** 切换到自定义主题并重建 */
  function activateCustom(): void {
    const changed = current !== activeCustomName || yearFilter !== 'custom';
    current = activeCustomName;
    yearFilter = 'custom';
    if (changed) {
      renderYears();
      renderThemes();
      updateHeader();
    }
    scheduleRebuild();
  }

  /** 取当前主题可复制的完整调用代码 */
  async function exportThemeConfig(): Promise<void> {
    let source: ThemeDefinition | undefined;
    if (customSpecs.has(current)) {
      source = currentCustomTheme();
    } else {
      const builtins = mod.BUILTIN_THEMES as unknown as ThemeDefinition[];
      source = builtins.find((theme) => theme.name === current) ?? builtins[0];
    }
    if (!source) return;
    const theme = { ...source };
    delete theme.matchDate;
    const spriteFiles: Record<string, string> = {};
    for (const [key, value] of Object.entries(theme.spriteFiles ?? {})) {
      spriteFiles[key] = typeof value === 'string'
        ? await inlineAsset(new URL(value, window.location.href).href)
        : value;
    }
    theme.spriteFiles = spriteFiles;
    if (typeof theme.cursorImage === 'string') {
      theme.cursorImage = await inlineAsset(new URL(theme.cursorImage, window.location.href).href);
    }
    if (typeof theme.cursorPointerImage === 'string') {
      theme.cursorPointerImage = await inlineAsset(
        new URL(theme.cursorPointerImage, window.location.href).href,
      );
    }
    const code = `const cursorFx = createTouchEffect(${JSON.stringify(
      { theme: theme.name, customThemes: [theme] },
      null,
      2,
    )});\ncursorFx.init();\n`;
    const area = el<HTMLTextAreaElement>('exportCode');
    area.value = code;
    el('btnExportCopy').textContent = t('modal.copyCode');
    const modal = el('exportModal');
    modal.hidden = false;
    area.focus({ preventScroll: true });
    area.setSelectionRange(0, 0);
    area.scrollTop = 0;
    area.scrollLeft = 0;
    el('status').textContent = t('status.exported', { theme: theme.name });
  }

  /** 复制导出的调用代码 */
  async function copyExportCode(): Promise<void> {
    const area = el<HTMLTextAreaElement>('exportCode');
    const button = el<HTMLButtonElement>('btnExportCopy');
    try {
      await navigator.clipboard.writeText(area.value);
    } catch {
      area.focus();
      area.select();
      document.execCommand('copy');
    }
    button.textContent = t('modal.copied');
  }

  /** 关闭导出配置窗口 */
  function closeExportModal(): void {
    el('exportModal').hidden = true;
  }

  /** 销毁并重建特效实例 */
  async function rebuild(): Promise<void> {
    const status = el('status');
    status.textContent = t('status.loading');
    try {
      const result = await session.mount({
        theme: current,
        customThemes: [currentCustomTheme()],
        ...state,
      });
      if (!result) return;
      const info = catalog.find((theme) => theme.name === current);
      const label = info ? themeDisplayName(info) : result.theme;
      const spec = customSpecs.get(current);
      const customLine = spec
        ? `<br>${t('status.custom')} ${localizeLabel(spec.label)} · ${t('status.texture')} ${custom.textureSize} · ${t('status.shape')} ${custom.imageShape}/${custom.shardShape}`
          + ` · ${t('status.shards')} ${custom.shardCount} · ${t('status.trail')} ${custom.trailColor}/${custom.trailWidth}/${custom.trailLife.toFixed(2)}s`
          + ` · ${t('status.hold')} ${custom.holdEnabled ? t('status.holdOn', { color: custom.emitColor, rate: custom.emitRate }) : t('status.off')}`
        : '';
      status.innerHTML = `${t('status.theme')} <b>${label}</b> (${result.theme}) · ${t('status.backend')} ${result.backend}<br>`
        + `scale ${state.scale.toFixed(2)} · ${t('status.trail')} ${state.trailWidthScale.toFixed(2)} · hold ${state.holdDelay}ms`
        + ` · ${t('status.holdEffect')} ${state.holdEffect ? t('status.on') : t('status.off')} · ${t('status.followTrail')} ${state.followTrail ? t('status.on') : t('status.off')}`
        + customLine
        + (randomTest ? `<br>${t('status.random')}` : '');
    } catch (err) {
      status.textContent = t('status.failed', { msg: err instanceof Error ? err.message : String(err) });
    }
  }

  /** 同步折叠按钮无障碍文本 */
  function updateCollapseLabel(): void {
    const collapsed = el('panel').classList.contains('collapsed');
    el('btnCollapse').setAttribute('aria-label', t(collapsed ? 'panel.expand' : 'panel.collapse'));
  }

  /** 切换页面语言并刷新动态文本 */
  function applyLanguage(lang: Lang): void {
    setLang(lang);
    updateHeader();
    renderYears();
    renderThemes();
    renderBackdrops();
    syncCustomControls();
    updateCollapseLabel();
    void rebuild();
  }

  /** 合并滑块连续输入的重建请求 */
  function scheduleRebuild(): void {
    if (rebuildTimer !== null) window.clearTimeout(rebuildTimer);
    rebuildTimer = window.setTimeout(() => {
      rebuildTimer = null;
      void rebuild();
    }, 80);
  }

  /** 从全部主题中抽取随机主题 */
  function pickRandomTheme(): DemoThemeMeta {
    const candidates = catalog.filter((theme) => theme.name !== current);
    const list = candidates.length > 0 ? candidates : catalog;
    return list[Math.floor(Math.random() * list.length)] ?? catalog[0];
  }

  /** 随机切换主题并触发一次中心特效 */
  function randomThemeTest(): void {
    const picked = pickRandomTheme();
    if (!picked) return;
    focusTheme(picked.name);
    yearFilter = picked.custom ? 'custom' : picked.year ?? 'default';
    renderYears();
    renderThemes();
    updateHeader();
    void rebuild().then(() => {
      session.trigger(window.innerWidth / 2, window.innerHeight / 2);
    });
  }

  /** 同步随机轮播定时器 */
  function syncRandomTimer(): void {
    if (randomTimer !== null) {
      window.clearInterval(randomTimer);
      randomTimer = null;
    }
    if (randomTest) randomTimer = window.setInterval(randomThemeTest, 2000);
  }

  /** 同步自定义主题控件显示值 */
  function syncCustomControls(): void {
    el<HTMLInputElement>('ctPrimary').value = custom.primary;
    el<HTMLInputElement>('ctSecondary').value = custom.secondary;
    el<HTMLInputElement>('ctAccent').value = custom.accent;
    el('ctPrimaryValue').textContent = custom.primary;
    el('ctSecondaryValue').textContent = custom.secondary;
    el('ctAccentValue').textContent = custom.accent;
    el<HTMLSelectElement>('ctShape').value = custom.imageShape;
    el<HTMLSelectElement>('ctShardShape').value = custom.shardShape;
    el<HTMLSelectElement>('ctTextureSize').value = String(custom.textureSize);
    el<HTMLInputElement>('ctRing').value = String(custom.ringThickness);
    el<HTMLInputElement>('ctGlow').value = String(custom.glow);
    el<HTMLInputElement>('ctShardCount').value = String(custom.shardCount);
    el<HTMLInputElement>('ctShardSpeed').value = String(custom.shardSpeed);
    el<HTMLInputElement>('ctTrailColor').value = custom.trailColor;
    el<HTMLInputElement>('ctTrailWidth').value = String(custom.trailWidth);
    el<HTMLInputElement>('ctTrailLife').value = String(custom.trailLife);
    el<HTMLInputElement>('ctTrailSoft').value = String(custom.trailSoftness);
    el<HTMLInputElement>('ctHoldEnabled').checked = custom.holdEnabled;
    el<HTMLInputElement>('ctEmitColor').value = custom.emitColor;
    el<HTMLInputElement>('ctEmitRate').value = String(custom.emitRate);
    el<HTMLInputElement>('ctEmitSpeed').value = String(custom.emitSpeed);
    el<HTMLInputElement>('ctEmitSize').value = String(custom.emitSize);
    el<HTMLInputElement>('ctEmitLife').value = String(custom.emitLife);
    el('ctRingValue').textContent = custom.ringThickness.toFixed(2);
    el('ctGlowValue').textContent = custom.glow.toFixed(2);
    el('ctShardCountValue').textContent = String(custom.shardCount);
    el('ctShardSpeedValue').textContent = String(custom.shardSpeed);
    el('ctTrailColorValue').textContent = custom.trailColor;
    el('ctTrailWidthValue').textContent = String(custom.trailWidth);
    el('ctTrailLifeValue').textContent = `${custom.trailLife.toFixed(2)}s`;
    el('ctTrailSoftValue').textContent = custom.trailSoftness.toFixed(2);
    el('ctEmitColorValue').textContent = custom.emitColor;
    el('ctEmitRateValue').textContent = String(custom.emitRate);
    el('ctEmitSpeedValue').textContent = String(custom.emitSpeed);
    el('ctEmitSizeValue').textContent = String(custom.emitSize);
    el('ctEmitLifeValue').textContent = `${custom.emitLife.toFixed(2)}s`;
  }

  /** 绑定自定义主题颜色输入 */
  function bindColor(key: 'primary' | 'secondary' | 'accent'): void {
    const input = el<HTMLInputElement>(`ct${key[0].toUpperCase()}${key.slice(1)}`);
    const value = el<HTMLElement>(`ct${key[0].toUpperCase()}${key.slice(1)}Value`);
    input.addEventListener('input', () => {
      custom[key] = input.value;
      value.textContent = input.value;
      activateCustom();
    });
  }

  /** 绑定自定义主题数值滑块 */
  function bindCustomRange(id: string): void {
    const input = el<HTMLInputElement>(id);
    input.addEventListener('input', () => {
      const value = Number(input.value);
      if (id === 'ctRing') {
        custom.ringThickness = value;
        el('ctRingValue').textContent = value.toFixed(2);
      } else if (id === 'ctGlow') {
        custom.glow = value;
        el('ctGlowValue').textContent = value.toFixed(2);
      } else if (id === 'ctShardCount') {
        custom.shardCount = value;
        el('ctShardCountValue').textContent = String(value);
      } else if (id === 'ctShardSpeed') {
        custom.shardSpeed = value;
        el('ctShardSpeedValue').textContent = String(value);
      } else if (id === 'ctTrailWidth') {
        custom.trailWidth = value;
        el('ctTrailWidthValue').textContent = String(value);
      } else if (id === 'ctTrailLife') {
        custom.trailLife = value;
        el('ctTrailLifeValue').textContent = `${value.toFixed(2)}s`;
      } else if (id === 'ctTrailSoft') {
        custom.trailSoftness = value;
        el('ctTrailSoftValue').textContent = value.toFixed(2);
      } else if (id === 'ctEmitRate') {
        custom.emitRate = value;
        el('ctEmitRateValue').textContent = String(value);
      } else if (id === 'ctEmitSpeed') {
        custom.emitSpeed = value;
        el('ctEmitSpeedValue').textContent = String(value);
      } else if (id === 'ctEmitSize') {
        custom.emitSize = value;
        el('ctEmitSizeValue').textContent = String(value);
      } else {
        custom.emitLife = value;
        el('ctEmitLifeValue').textContent = `${value.toFixed(2)}s`;
      }
      activateCustom();
    });
  }

  window.addEventListener('pointerdown', (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest('[data-random-auto]')) return;
    cancelRandomAuto();
  }, { capture: true });
  /** 阻止拖拽已选文字触发原生拖放打断拖尾 */
  window.addEventListener('dragstart', (event) => event.preventDefault());
  /** 阻止面板控件触发全局特效 */
  function stopPanelControl(event: Event): void {
    const target = event.target;
    if (target instanceof Element && target.closest('button, input, select, textarea, label, a')) {
      event.stopPropagation();
    }
  }
  el('panel').addEventListener('pointerdown', stopPanelControl);
  el('panel').addEventListener('touchstart', stopPanelControl, { passive: true });
  const exportModal = el('exportModal');
  exportModal.addEventListener('pointerdown', (event) => event.stopPropagation());
  exportModal.addEventListener('touchstart', (event) => event.stopPropagation(), { passive: true });
  exportModal.addEventListener('click', (event) => {
    if (event.target === exportModal) closeExportModal();
  });
  el('btnExportClose').addEventListener('click', closeExportModal);
  el('btnExportClose2').addEventListener('click', closeExportModal);
  el('btnExportCopy').addEventListener('click', () => void copyExportCode());
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !exportModal.hidden) closeExportModal();
  });

  el<HTMLInputElement>('scale').addEventListener('input', (event) => {
    const value = Number((event.target as HTMLInputElement).value);
    state.scale = value;
    el('scaleValue').textContent = value.toFixed(2);
    scheduleRebuild();
  });
  el<HTMLInputElement>('trail').addEventListener('input', (event) => {
    const value = Number((event.target as HTMLInputElement).value);
    state.trailWidthScale = value;
    el('trailValue').textContent = value.toFixed(2);
    scheduleRebuild();
  });
  el<HTMLInputElement>('hold').addEventListener('input', (event) => {
    const value = Number((event.target as HTMLInputElement).value);
    state.holdDelay = value;
    el('holdValue').textContent = `${value}ms`;
    scheduleRebuild();
  });
  el<HTMLSelectElement>('cursorSource').addEventListener('change', (event) => {
    cursorSource = (event.target as HTMLSelectElement).value === 'game' ? 'game' : 'theme';
    void rebuild();
  });
  el<HTMLSelectElement>('backend').addEventListener('change', (event) => {
    state.backend = (event.target as HTMLSelectElement).value;
    void rebuild();
  });
  el<HTMLInputElement>('gameCursor').addEventListener('change', (event) => {
    state.gameCursor = (event.target as HTMLInputElement).checked;
    void rebuild();
  });
  el<HTMLInputElement>('clickOn').addEventListener('change', (event) => {
    state.clickEffect = (event.target as HTMLInputElement).checked;
    void rebuild();
  });
  el<HTMLInputElement>('trailOn').addEventListener('change', (event) => {
    state.trailEffect = (event.target as HTMLInputElement).checked;
    void rebuild();
  });
  el<HTMLInputElement>('holdOn').addEventListener('change', (event) => {
    state.holdEffect = (event.target as HTMLInputElement).checked;
    void rebuild();
  });
  el<HTMLInputElement>('colorTrailOn').addEventListener('change', (event) => {
    state.colorTrail = (event.target as HTMLInputElement).checked;
    void rebuild();
  });
  el<HTMLInputElement>('scatterTrailOn').addEventListener('change', (event) => {
    state.scatterTrail = (event.target as HTMLInputElement).checked;
    void rebuild();
  });
  el<HTMLInputElement>('followTrailOn').addEventListener('change', (event) => {
    state.followTrail = (event.target as HTMLInputElement).checked;
    void rebuild();
  });
  el<HTMLInputElement>('randomAuto').addEventListener('change', (event) => {
    randomTest = (event.target as HTMLInputElement).checked;
    syncRandomTimer();
    void rebuild();
  });

  for (const key of ['primary', 'secondary', 'accent'] as const) bindColor(key);
  for (const id of [
    'ctRing', 'ctGlow', 'ctShardCount', 'ctShardSpeed',
    'ctTrailWidth', 'ctTrailLife', 'ctTrailSoft',
    'ctEmitRate', 'ctEmitSpeed', 'ctEmitSize', 'ctEmitLife',
  ]) {
    bindCustomRange(id);
  }
  el<HTMLInputElement>('ctHoldEnabled').addEventListener('change', (event) => {
    custom.holdEnabled = (event.target as HTMLInputElement).checked;
    activateCustom();
  });
  el<HTMLInputElement>('ctTrailColor').addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    custom.trailColor = input.value;
    el('ctTrailColorValue').textContent = input.value;
    activateCustom();
  });
  el<HTMLInputElement>('ctEmitColor').addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    custom.emitColor = input.value;
    el('ctEmitColorValue').textContent = input.value;
    activateCustom();
  });
  el<HTMLSelectElement>('ctShape').addEventListener('change', (event) => {
    custom.imageShape = (event.target as HTMLSelectElement).value as CustomThemeParams['imageShape'];
    activateCustom();
  });
  el<HTMLSelectElement>('ctShardShape').addEventListener('change', (event) => {
    custom.shardShape = (event.target as HTMLSelectElement).value as CustomThemeParams['shardShape'];
    activateCustom();
  });
  el<HTMLSelectElement>('ctTextureSize').addEventListener('change', (event) => {
    custom.textureSize = Number((event.target as HTMLSelectElement).value);
    activateCustom();
  });
  el('btnCustomReset').addEventListener('click', () => {
    const defaults = customDefaults.get(activeCustomName);
    if (defaults) Object.assign(custom, defaults);
    syncCustomControls();
    current = activeCustomName;
    yearFilter = 'custom';
    renderYears();
    renderThemes();
    updateHeader();
    void rebuild();
  });

  el('btnGlobalReset').addEventListener('click', () => {
    cancelRandomAuto();
    state.scale = 1;
    state.trailWidthScale = 1;
    state.holdDelay = 0;
    state.gameCursor = true;
    state.clickEffect = true;
    state.trailEffect = true;
    state.holdEffect = true;
    state.colorTrail = true;
    state.scatterTrail = true;
    state.followTrail = false;
    state.backend = 'auto';
    cursorSource = 'theme';
    backdrop = BACKDROPS[0].name;
    applyBackdrop(BACKDROPS[0]);
    renderBackdrops();
    el<HTMLInputElement>('scale').value = '1';
    el('scaleValue').textContent = '1.00';
    el<HTMLInputElement>('trail').value = '1';
    el('trailValue').textContent = '1.00';
    el<HTMLInputElement>('hold').value = '0';
    el('holdValue').textContent = '0ms';
    el<HTMLSelectElement>('backend').value = 'auto';
    el<HTMLSelectElement>('cursorSource').value = 'theme';
    el<HTMLInputElement>('gameCursor').checked = true;
    el<HTMLInputElement>('clickOn').checked = true;
    el<HTMLInputElement>('trailOn').checked = true;
    el<HTMLInputElement>('holdOn').checked = true;
    el<HTMLInputElement>('colorTrailOn').checked = true;
    el<HTMLInputElement>('scatterTrailOn').checked = true;
    el<HTMLInputElement>('followTrailOn').checked = false;
    el<HTMLInputElement>('randomAuto').checked = false;
    void rebuild();
  });

  el('btnTrigger').addEventListener('click', () => {
    cancelRandomAuto();
    session.trigger(window.innerWidth / 2, window.innerHeight / 2);
  });
  el('btnExport').addEventListener('click', () => void exportThemeConfig());
  el('btnInit').addEventListener('click', () => void rebuild());
  el('btnDestroy').addEventListener('click', () => {
    session.destroy();
    el('status').textContent = t('status.destroyed');
  });
  el('btnRandom').addEventListener('click', randomThemeTest);
  el('btnLang').addEventListener('click', () => {
    applyLanguage(getLang() === 'zh' ? 'en' : 'zh');
  });
  el('btnCollapse').addEventListener('click', () => {
    const panel = el('panel');
    const collapsed = panel.classList.toggle('collapsed');
    el('btnCollapse').textContent = collapsed ? '+' : '−';
    el('btnCollapse').setAttribute('aria-expanded', String(!collapsed));
    updateCollapseLabel();
  });

  cancelRandomAuto();
  el<HTMLSelectElement>('cursorSource').value = cursorSource;
  syncCustomControls();
  renderBackdrops();
  applyBackdrop(BACKDROPS.find((item) => item.name === backdrop) ?? BACKDROPS[0]);
  renderYears();
  renderThemes();
  updateHeader();
  updateCollapseLabel();
  await rebuild();
}
