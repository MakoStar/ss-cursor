import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const errors = [];

function check(label, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
  if (!ok) errors.push(label);
}

check(`package name ${pkg.name}`, pkg.name === '@makostar/ss-cursor');
check('package version', /^\d+\.\d+\.\d+$/.test(pkg.version));
check('package license', pkg.license === 'SEE LICENSE IN LICENSE');
check('sideEffects false', pkg.sideEffects === false);

for (const file of ['dist/index.esm.js', 'dist/index.cjs.js', 'dist/index.umd.js', 'dist/index.d.ts', 'README.md', 'LICENSE']) {
  check(`exists ${file}`, existsSync(join(root, file)));
}

for (const [key, value] of Object.entries(pkg.exports)) {
  if (typeof value === 'string') {
    check(`export ${key}`, existsSync(join(root, value)));
  } else {
    for (const target of Object.values(value)) {
      check(`export ${key} ${target}`, existsSync(join(root, target)));
    }
  }
}

import { pathToFileURL } from 'node:url';
const mod = await import(pathToFileURL(join(root, 'dist/index.esm.js')).href);
const themes = mod.BUILTIN_THEMES;
check('builtin themes count', themes.length === 5);
check('theme year metadata', themes.filter((t) => t.year === '2026').length === 3 && themes.filter((t) => t.year === '2025').length === 1);
check('default theme first', themes[0].name === 'default');
check('getThemesByYear', mod.getThemesByYear('2026').length === 3);
check('createTouchEffect api', typeof mod.createTouchEffect === 'function');
check('umd global', readFileSync(join(root, 'dist/index.umd.js'), 'utf8').includes('StellaSoraCursor'));
check('createStellaTouchFx api', typeof mod.createStellaTouchFx === 'function');
check('mountStellaTouchFx api', typeof mod.mountStellaTouchFx === 'function');
check('legacy initTouchEffect api', typeof mod.initTouchEffect === 'function');
check('gpu surface api', typeof mod.GpuSurface === 'function');
check('theme labels', themes.some((t) => t.name === '2026christmas' && t.label === 'christmas' && t.year === '2026'));

for (const theme of themes) {
  const urls = Object.values(theme.spriteFiles);
  check(`theme ${theme.name} sprites`, urls.length > 0);
}

console.log(errors.length === 0 ? 'package verify ok' : `package verify failed ${errors.length}`);
process.exit(errors.length === 0 ? 0 : 1);
