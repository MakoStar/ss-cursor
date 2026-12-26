import type { Backdrop } from './types';

/** 背景颜色主题列表 */
export const BACKDROPS: Backdrop[] = [
  {
    name: 'space',
    label: '深空',
    swatch: '#121a30',
    background: 'radial-gradient(circle at 30% 20%, #1c2542 0%, #121a30 45%, #080c18 100%)',
  },
  {
    name: 'white',
    label: '纯白',
    swatch: '#ffffff',
    background: '#ffffff',
    light: true,
  },
  {
    name: 'gray',
    label: '浅灰',
    swatch: '#eceff4',
    background: '#eceff4',
    light: true,
  },
  {
    name: 'pink',
    label: '樱粉',
    swatch: '#ffd6e6',
    background: 'linear-gradient(135deg, #ffe4ef 0%, #fff5f8 100%)',
    light: true,
  },
  {
    name: 'mint',
    label: '薄荷',
    swatch: '#c8f0e0',
    background: 'linear-gradient(135deg, #d8f5ea 0%, #f2fbf7 100%)',
    light: true,
  },
];

/** 应用背景主题 */
export function applyBackdrop(item: Backdrop): void {
  const stage = document.getElementById('stage');
  if (stage) stage.style.background = item.background;
  document.body.dataset.backdrop = item.light ? 'light' : 'dark';
}
