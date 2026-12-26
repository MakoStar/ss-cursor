import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ASSET_PREFIX = '@assets/';
const IMAGE_RE = /\.(png|jpe?g|webp|gif|svg)$/i;

/** 处理 new URL 静态资源并输出到 dist */
export default function importMetaAssets() {
  const pending = new Map();
  const pattern = /new\s+URL\s*\(\s*(['"])([^'"]+)\1\s*,\s*import\.meta\.url\s*\)(?:\.href)?/g;

  /** 递归收集资源目录 */
  function collect(dir, root, out, prefix) {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) collect(full, root, out, prefix);
      else if (ent.isFile() && IMAGE_RE.test(ent.name)) out.set(prefix + relative(root, full).replace(/\\/g, '/'), readFileSync(full));
    }
  }

  return {
    name: 'import-meta-assets',

    transform(code, id) {
      if (!/\.[cm]?[jt]sx?$/.test(id)) return null;
      const matches = [...code.matchAll(pattern)];
      if (matches.length === 0) return null;

      let out = code;
      for (const m of matches) {
        const raw = m[0];
        const relPath = m[2];
        if (/^(https?:|data:|file:|\/\/)/.test(relPath)) continue;
        const aliased = relPath.startsWith(ASSET_PREFIX);
        const absPath = aliased
          ? resolve(ROOT, 'assets', relPath.slice(ASSET_PREFIX.length))
          : resolve(dirname(id), relPath);
        if (!existsSync(absPath)) {
          this.warn(`[import-meta-assets] source not found: ${absPath}`);
          continue;
        }
        if (relPath.endsWith('/')) {
          collect(absPath, absPath, pending, 'assets/');
          out = out.replace(raw, `new URL('./assets/', import.meta.url).href`);
          continue;
        }
        const buf = readFileSync(absPath);
        const hash = createHash('sha256').update(buf).digest('base64url').slice(0, 8);
        const idx = relPath.lastIndexOf('assets/');
        const name = idx >= 0
          ? relPath.slice(idx + 'assets/'.length)
          : relPath.split('/').pop();
        const fileName = `assets/${name.replace(/\.([^.]+)$/, `-${hash}.$1`)}`;
        pending.set(fileName, buf);
        out = out.replace(raw, `new URL('${fileName}', import.meta.url).href`);
      }
      return { code: out, map: null };
    },

    generateBundle() {
      for (const [fileName, source] of pending) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}
