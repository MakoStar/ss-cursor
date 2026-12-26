/** 按编号获取页面元素 */
export function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}
