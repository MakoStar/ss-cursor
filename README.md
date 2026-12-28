# @makostar/ss-cursor

[![npm version](https://img.shields.io/npm/v/@makostar/ss-cursor)](https://www.npmjs.com/package/@makostar/ss-cursor)
[![Tests](https://github.com/MakoStar/ss-cursor/actions/workflows/test.yml/badge.svg)](https://github.com/MakoStar/ss-cursor/actions/workflows/test.yml)
[![Deploy Demo Pages](https://github.com/MakoStar/ss-cursor/actions/workflows/deploy-demo.yml/badge.svg)](https://github.com/MakoStar/ss-cursor/actions/workflows/deploy-demo.yml)
[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://makostar.github.io/ss-cursor/)
[![License](https://img.shields.io/badge/license-CC%20BY--NC%204.0%20custom-blue)](https://github.com/MakoStar/ss-cursor/blob/main/LICENSE)

[简体中文](https://github.com/MakoStar/ss-cursor/blob/main/README.zh-CN.md)

Stella Sora cursor, touch click effects, and drag trail engine with WebGL2 and Canvas backends, built-in seasonal themes, and custom theme support.

## Installation

```bash
npm install @makostar/ss-cursor
```

## Usage

```ts
// Awaits theme texture loading and returns a ready handle; the renderer is created after images load
import { mountStellaTouchFx } from '@makostar/ss-cursor';

const fx = await mountStellaTouchFx({ theme: '2026christmas' });
fx.trigger(400, 300);
fx.beginDrag(200, 200);
fx.moveDrag(300, 240);
fx.endDrag();
fx.destroy();

// Returns a handle synchronously and loads theme textures in the background; useful when you cannot await a Promise
// Calls made before loading completes are safely ignored and take effect once loading finishes
import { createStellaTouchFx } from '@makostar/ss-cursor';

const fx = createStellaTouchFx({ theme: 'auto' });
fx.trigger(400, 300);
fx.destroy();

// Returns an instance with init() for explicit initialization control
// init() returns a Promise because theme textures load asynchronously; the resolved value is the current instance handle
// After destroy(), init() can be called again to recreate the instance
import { createTouchEffect } from '@makostar/ss-cursor';

const fx = createTouchEffect({ theme: '2025christmas' });
await fx.init();
fx.trigger(400, 300);
fx.destroy();
```

All three entry points are also exposed on the global `StellaSoraCursor` variable when using the UMD build directly in a browser:

```js
const fx = StellaSoraCursor.createTouchEffect({ theme: 'auto' });
await fx.init();
fx.destroy();
```

### Configuration

| Option | Type | Description |
| --- | --- | --- |
| `theme` | `string` | Theme name: `default`, `2025christmas`, `2026christmas`, `2026newyear`, `2026summer`, `auto` (matched by date), or `random` (randomly picked from all available themes, including `customThemes`) |
| `backend` | `'auto' \| 'webgl2' \| 'canvas'` | Rendering backend: `auto` (default), `webgl2`, or `canvas` |
| `customThemes` | `ThemeDefinition[]` | Pass custom theme definitions to load custom themes |
| `scale` | `number` | Global scale multiplier, default `1` |
| `trailWidthScale` | `number` | Trail width multiplier, default `1` |
| `holdDelay` | `number` | Trail activation delay in milliseconds, default `0` |
| `zIndex` | `number` | Effect canvas z-index |
| `gameCursor` | `boolean` | Enable the game cursor, default `true` |
| `clickEffect` | `boolean` | Enable click effects, default `true` |
| `trailEffect` | `boolean` | Enable trail effects, default `true` |
| `holdEffect` | `boolean` | Enable hold effects, default `true` |
| `colorTrail` | `boolean` | Enable the color trail layer, default `true` |
| `scatterTrail` | `boolean` | Enable the scatter trail layer, default `true` |
| `followTrail` | `boolean` | Enable follow trail: follows the pointer without holding and includes both the trail ribbon and moving particle layers; does not continuously emit the hold effect while stationary, default `false`; inactive when `trailEffect` is `false`; use `colorTrail` and `scatterTrail` to control each layer independently |
| `silent` | `boolean` | Disable console logs, default `false` |

## Themes

Query themes by year with `getThemesByYear('2026')`. Theme names support aliases such as `christmas` and `2026-christmas`. `theme: 'auto'` selects the current seasonal theme by date, while `theme: 'random'` picks a random theme from built-in themes and `customThemes` during initialization.

## Local Development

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

## Asset Extraction

Requires Python with `UnityPy` and `pillow` installed:

```bash
npm run import
```

## Credits

[ba-click-fx](https://github.com/CialloKing/ba-click-fx) - Reference for multi-backend rendering architecture and Unity project parameter analysis.

## License

This project uses a custom license based on CC BY-NC 4.0. See [LICENSE](https://github.com/MakoStar/ss-cursor/blob/main/LICENSE) for details.

The original project code is covered by this license for non-commercial use only and requires attribution (makostar / @makostar/ss-cursor).

Game assets and image resources generated from game data, including `src/themes/`, are copyrighted by the original game developer, publisher, and related rights holders. They are not covered by this project's license and are provided for non-commercial study and research only; commercial use is prohibited.
