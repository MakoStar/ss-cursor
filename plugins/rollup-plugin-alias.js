import { existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ALIASES = {
  '@/': 'src',
  '@assets/': 'assets',
  '@particle/': 'src/particle',
  '@render/': 'src/render',
  '@themes/': 'src/themes',
  '@utils/': 'src/utils',
};

/** 解析文件或目录入口 */
function resolveEntry(base) {
  if (existsSync(base) && statSync(base).isFile()) return base;
  if (existsSync(`${base}.ts`) && statSync(`${base}.ts`).isFile()) return `${base}.ts`;
  const index = join(base, 'index.ts');
  return existsSync(index) && statSync(index).isFile() ? index : base;
}

/** 将别名解析到源码与资源目录 */
export default function alias() {
  return {
    name: 'src-alias',
    resolveId(id) {
      for (const [prefix, dir] of Object.entries(ALIASES)) {
        if (!id.startsWith(prefix)) continue;
        return resolveEntry(resolve(dir, id.slice(prefix.length)));
      }
      return null;
    },
  };
}
