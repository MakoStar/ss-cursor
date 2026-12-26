import type { ThemeDefinition, LoadedTheme } from '@/types';
import { logWarn } from '@utils/log';

/** 归一化主题名 */
function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** 按名字自动匹配主题 */
function matchTheme(themes: ThemeDefinition[], name: string): ThemeDefinition | undefined {
  const key = normalizeName(name);
  const exact = themes.find((t) => normalizeName(t.name) === key);
  if (exact) return exact;
  const year = key.match(/\d{4}/)?.[0];
  const label = key.replace(/\d{4}/, '');
  const matches = themes.filter((t) => {
    const themeLabel = normalizeName(t.label ?? t.name.replace(/^\d{4}/, ''));
    if (year) return themeLabel === label && t.year === year;
    return themeLabel === label;
  });
  if (!year) matches.sort((a, b) => (b.year ?? '').localeCompare(a.year ?? ''));
  return matches[0];
}

/** 加载单张图片失败返回空值 */
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    // 仅跨域资源启用 CORS，避免同域下服务端未配 CORS 时 canvas 被污染
    try {
      const url = new URL(src, location.href);
      if (url.origin !== location.origin) img.crossOrigin = 'anonymous';
    } catch {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => {
      logWarn(`failed to load sprite: ${src}`);
      resolve(null);
    };
    img.src = src;
  });
}

/** 加载主题的全部贴图 */
export async function loadTheme(
  theme: ThemeDefinition,
): Promise<LoadedTheme> {
  const entries = Object.entries(theme.spriteFiles);
  const images = await Promise.all(entries.map(([, src]) => loadImage(src)));
  const sprites: Record<string, HTMLImageElement> = {};
  entries.forEach(([key], i) => {
    const img = images[i];
    if (img) sprites[key] = img;
  });
  if (entries.length > 0 && Object.keys(sprites).length === 0) {
    logWarn(`theme "${theme.name}" loaded 0 sprites, check spriteFiles`);
  }
  return { ...theme, sprites };
}

/** 按名字解析主题并加载贴图 */
export async function resolveTheme(
  name: string | undefined,
  customThemes: ThemeDefinition[],
  builtin: ThemeDefinition[],
): Promise<LoadedTheme> {
  const all = [...customThemes, ...builtin];
  const key = (name ?? 'auto').trim().toLowerCase();
  const fallback = builtin[0] ?? all[0];

  let picked: ThemeDefinition | undefined;
  if (key === 'auto') {
    picked = all.find(t => t.matchDate?.()) ?? fallback;
  } else if (key === 'random') {
    picked = all[Math.floor(Math.random() * all.length)] ?? fallback;
  } else {
    picked = matchTheme(all, key);
    if (!picked) {
      logWarn(`unknown theme "${key}", fallback to ${fallback?.name}`);
      picked = fallback;
    }
  }
  if (!picked) throw new Error('ss-cursor: no theme available');
  return loadTheme(picked);
}
