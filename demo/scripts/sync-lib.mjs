import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEMO = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(DEMO, '..');
const SRC = join(ROOT, 'dist');
const DEST = join(DEMO, 'public');
const CUSTOMS_SRC = join(DEMO, 'assets', 'themes', 'customs');

/** 同步主库构建产物到演示公共目录 */
function syncLib() {
  const entry = join(SRC, 'index.esm.min.js');
  if (!existsSync(entry)) throw new Error('sync: missing root dist/index.esm.min.js run root build first');
  mkdirSync(DEST, { recursive: true });
  rmSync(join(DEST, 'index.esm.js'), { force: true });
  cpSync(entry, join(DEST, 'index.esm.min.js'), { force: true });
  const assetsDest = join(DEST, 'assets');
  rmSync(assetsDest, { recursive: true, force: true });
  cpSync(join(SRC, 'assets'), assetsDest, { recursive: true });
  if (existsSync(CUSTOMS_SRC)) {
    cpSync(CUSTOMS_SRC, join(assetsDest, 'themes', 'customs'), { recursive: true });
  }
  console.log('sync: copied library to demo/public');
}

syncLib();
