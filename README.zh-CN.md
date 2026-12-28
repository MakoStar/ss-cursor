# @makostar/ss-cursor
[![npm version](https://img.shields.io/npm/v/@makostar/ss-cursor)](https://www.npmjs.com/package/@makostar/ss-cursor)
[![Tests](https://github.com/MakoStar/ss-cursor/actions/workflows/test.yml/badge.svg)](https://github.com/MakoStar/ss-cursor/actions/workflows/test.yml)
[![Deploy Demo Pages](https://github.com/MakoStar/ss-cursor/actions/workflows/deploy-demo.yml/badge.svg)](https://github.com/MakoStar/ss-cursor/actions/workflows/deploy-demo.yml)
[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://makostar.github.io/ss-cursor/)
[![License](https://img.shields.io/badge/license-CC%20BY--NC%204.0%20custom-blue)](LICENSE)

[English](https://github.com/MakoStar/ss-cursor/blob/main/README.md)

星塔光标、触摸点击特效与拖动拖尾引擎，支持 WebGL2 与 Canvas 后端，内置多套节日主题与自定义主题。

## 安装方法

```bash
npm install @makostar/ss-cursor
```

## 使用方法
```ts
// 等待主题贴图加载完成后返回可用句柄，内部会 await 加载图片资源后再创建渲染器
import { mountStellaTouchFx } from '@makostar/ss-cursor';

const fx = await mountStellaTouchFx({ theme: '2026christmas' });
fx.trigger(400, 300);
fx.beginDrag(200, 200);
fx.moveDrag(300, 240);
fx.endDrag();
fx.destroy();

// 同步返回句柄并在后台加载主题贴图，适合不能等待 Promise 的场景
// 加载完成前调用方法会被安全忽略，加载完成后自动生效
import { createStellaTouchFx } from '@makostar/ss-cursor';

const fx = createStellaTouchFx({ theme: 'auto' });
fx.trigger(400, 300);
fx.destroy();

// 返回带 init() 的实例，可显式控制初始化流程
// init() 返回 Promise 是因为需要异步加载主题贴图，解析结果就是当前实例的句柄
// destroy() 后可以再次调用 init() 重新创建
import { createTouchEffect } from '@makostar/ss-cursor';

const fx = createTouchEffect({ theme: '2025christmas' });
await fx.init();
fx.trigger(400, 300);
fx.destroy();
```

以上三个入口在浏览器直接引入 UMD 时同样挂载在全局变量 `StellaSoraCursor` 上：

```js
const fx = StellaSoraCursor.createTouchEffect({ theme: 'auto' });
await fx.init();
fx.destroy();
```

### 配置参数

| 配置 | 类型 | 说明 |
| --- | --- | --- |
| `theme` | `string` | 主题名，可选 `default`、`2025christmas`、`2026christmas`、`2026newyear`、`2026summer`、`auto`（按日期自动匹配）、`random`（从全部可用主题随机选择，包含 `customThemes`） |
| `backend` | `'auto' \| 'webgl2' \| 'canvas'` | 渲染后端，`auto`（默认）、`webgl2`、`canvas` |
| `customThemes` | `ThemeDefinition[]` | 传入自定义主题定义即可加载自定义主题 |
| `scale` | `number` | 整体缩放倍率，默认 `1` |
| `trailWidthScale` | `number` | 拖尾宽度倍率，默认 `1` |
| `holdDelay` | `number` | 拖尾激活延迟毫秒数，默认 `0` |
| `zIndex` | `number` | 特效画布层级 |
| `gameCursor` | `boolean` | 是否启用游戏光标，默认 `true` |
| `clickEffect` | `boolean` | 是否启用点击特效，默认 `true` |
| `trailEffect` | `boolean` | 是否启用拖尾特效，默认 `true` |
| `holdEffect` | `boolean` | 是否启用按住特效，默认 `true` |
| `colorTrail` | `boolean` | 是否启用颜色拖尾，默认 `true` |
| `scatterTrail` | `boolean` | 是否启用散射拖尾，默认 `true` |
| `followTrail` | `boolean` | 是否启用跟随拖尾，无需按住即可跟随指针并包含拖尾轨迹与移动粒子层，静止时不持续发射按住特效，默认 `false`；`trailEffect` 为 `false` 时不生效，可用 `colorTrail`、`scatterTrail` 单独控制对应层 |
| `silent` | `boolean` | 关闭控制台日志，默认 `false` |

## 主题说明

支持按年份获取主题：`getThemesByYear('2026')`，主题名兼容 `christmas`、`2026-christmas` 等别名，`theme: 'auto'` 会按日期自动匹配节点主题，`theme: 'random'` 会在初始化时从内置主题与 `customThemes` 中随机选择一个主题。

## 本地开发

```bash
npm install
npm run typecheck
npm test

npm run build
npm --dir demo install
npm --dir demo run dev

npm --dir demo run build
npm --dir demo run preview
```

## 资源提取

需 Python 环境并安装 `UnityPy` 与 `pillow`：

```bash
npm run import
```

## 特别致谢

[ba-click-fx](https://github.com/CialloKing/ba-click-fx) - 多后端渲染架构思路及 unity 工程参数逻辑分析参考。

## License

本项目采用基于 CC BY-NC 4.0 的自定义协议，详见 [LICENSE](https://github.com/MakoStar/ss-cursor/blob/main/LICENSE)。

项目原创代码适用该协议，仅限非商业使用并需保留署名（makostar / @makostar/ss-cursor）；

由游戏数据生成的 `src/themes/` 等游戏素材与图片资源版权归原游戏开发商、发行商及相关权利人所有，不属于本项目授权范围，仅供非商业学习与研究，不得商用。
