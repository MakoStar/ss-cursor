/** 获取默认光标资源路径 */
export function defaultCursorAssets(): { cursorImage: string; cursorPointerImage: string } {
  const base = new URL('assets/images/', document.baseURI);
  return {
    cursorImage: new URL('cursor.webp', base).href,
    cursorPointerImage: new URL('pointer.webp', base).href,
  };
}
