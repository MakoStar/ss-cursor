import { CUSTOM_THEME_PRESETS } from './custom-theme';
import { localizeLabel, t } from './i18n';
import type { DemoThemeMeta, TouchModule } from './types';

/** 加载演示使用的特效库 */
export async function loadTouchModule(): Promise<TouchModule> {
  const base = document.body.dataset.base || '/';
  const baseUrl = base.endsWith('/') ? base : `${base}/`;
  return (await import(/* @vite-ignore */ `${baseUrl}index.esm.min.js`)) as TouchModule;
}

/** 构建包含自定义主题的目录 */
export function buildThemeCatalog(mod: TouchModule): DemoThemeMeta[] {
  const custom: DemoThemeMeta[] = [
    ...CUSTOM_THEME_PRESETS.map((preset) => ({
      name: preset.name,
      label: preset.label,
      custom: true,
      preset: 'custom' as const,
    })),
  ];
  const builtins = mod.BUILTIN_THEMES.map((theme) => ({
    name: theme.name,
    label: theme.label || theme.name,
    year: theme.year,
  }));
  return [...custom, ...builtins];
}

/** 主题展示文本 */
export function themeDisplayName(theme: DemoThemeMeta): string {
  if (theme.custom) return t('theme.custom', { label: localizeLabel(theme.label) });
  return theme.year ? `${theme.year} ${theme.label}` : theme.label;
}
