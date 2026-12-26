import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = 'v0.4.4-alpha.3';
const IS_WIN = process.platform === 'win32';
const TARGET = IS_WIN ? 'win-x64' : 'linux-x64';
const CACHE_REL = 'ResourceTool';
const APP_REL = `${CACHE_REL}/app`;
const BIN_NAME = IS_WIN ? 'ResourceFetcher.exe' : 'ResourceFetcher';
const BIN_REL = `${APP_REL}/${BIN_NAME}`;
const ARCHIVE_NAME = `ResourceFetcher-${VERSION}-${TARGET}.${IS_WIN ? 'zip' : 'tar.gz'}`;
const ARCHIVE_REL = `${CACHE_REL}/${ARCHIVE_NAME}`;
const ARCHIVE_URL = `https://github.com/MakoStar/ss-resource-fetcher/releases/download/${VERSION}/${ARCHIVE_NAME}`;
const CONFIG_REL = `${APP_REL}/ss-resource-fetcher.toml`;
const OUT_REL = 'output/bundles';
const UNPACK_REL = `${OUT_REL}/Unpack/CN/win`;
const LAUNCHER_REL = `${OUT_REL}/Launcher/CN/data.unity3d`;
const ARC_NAME = 'data.arcx';
const BUNDLE_NAMES = ['ui_commonex.unity3d', 'data.unity3d', ARC_NAME];
const ARCX_ONLY = process.argv.includes('--arcx');

/** 下载并解压资源获取器 */
async function ensureApp() {
  if (existsSync(join(ROOT, BIN_REL))) {
    console.log('fetch: app found', BIN_REL);
    return;
  }
  mkdirSync(join(ROOT, APP_REL), { recursive: true });
  console.log('fetch: downloading', ARCHIVE_URL);
  const res = await fetch(ARCHIVE_URL);
  if (!res.ok) throw new Error(`fetch: download failed ${res.status}`);
  writeFileSync(join(ROOT, ARCHIVE_REL), Buffer.from(await res.arrayBuffer()));
  if (IS_WIN) {
    execFileSync('powershell', [
      '-NoProfile',
      '-Command',
      `Expand-Archive -LiteralPath '${ARCHIVE_REL}' -DestinationPath '${APP_REL}' -Force`,
    ], { cwd: ROOT, stdio: 'inherit' });
  } else {
    execFileSync('tar', ['-xzf', ARCHIVE_REL, '-C', APP_REL], { cwd: ROOT, stdio: 'inherit' });
    chmodSync(join(ROOT, BIN_REL), 0o755);
  }
  if (!existsSync(join(ROOT, BIN_REL))) throw new Error(`fetch: binary missing ${BIN_REL}`);
  console.log('fetch: extracted', BIN_REL);
}

/** 通过命令行参数调用拉取 输出到 output/bundles 目录 */
function runFetch() {
  if (existsSync(join(ROOT, CONFIG_REL))) rmSync(join(ROOT, CONFIG_REL), { force: true });
  mkdirSync(join(ROOT, OUT_REL), { recursive: true });
  for (const dir of ['Unpack', 'Manifest', 'Metadata', 'Launcher']) {
    rmSync(join(ROOT, OUT_REL, dir), { recursive: true, force: true });
  }
  const manifest = `${OUT_REL}/Manifest`;
  const metadata = `${OUT_REL}/Metadata`;
  const unpack = `${OUT_REL}/Unpack`;
  const patterns = ARCX_ONLY
    ? ['^data\\.arcx$', '^ss_win\\.mani$']
    : ['^ui_commonex\\.unity3d$', '^data\\.arcx$', '^ss_win\\.mani$'];
  const clientArgs = [
    'client',
    '-s', `TASK.CLIENT.FILEPATH.ROOT_OUTPUT=${OUT_REL}/`,
    '-s', `TASK.CLIENT.FILEPATH.MANIFEST=${manifest}`,
    '-s', `TASK.CLIENT.FILEPATH.VERSIONS=${manifest}`,
    '-s', `TASK.CLIENT.FILEPATH.PATCH=${metadata}`,
    '-s', `TASK.CLIENT.FILEPATH.UNPACK=${unpack}`,
    '-s', 'TASK.CLIENT.REGISTRY.FETCH_FILES=[ss_win.mani]',
    '-s', 'TASK.CLIENT.REGISTRY.UNPACK_FILES=[]',
    '-s', `TASK.CLIENT.REGISTRY.RES_PATTERNS=[${patterns.join(',')}]`,
    '-s', 'TASK.CLIENT.FLAGS.OP.USE_RESOURCE_REGEX=true',
  ];
  console.log('fetch: run', BIN_REL, clientArgs.join(' '));
  execFileSync(BIN_REL, clientArgs, { cwd: ROOT, stdio: 'inherit' });
  const unpackedArc = join(ROOT, UNPACK_REL, ARC_NAME);
  if (!existsSync(unpackedArc)) throw new Error(`fetch: unpacked missing ${UNPACK_REL}/${ARC_NAME}`);
  renameSync(unpackedArc, join(ROOT, OUT_REL, ARC_NAME));
  if (!ARCX_ONLY) {
    const unpacked = join(ROOT, UNPACK_REL, 'ui_commonex.unity3d');
    if (!existsSync(unpacked)) throw new Error(`fetch: unpacked missing ${UNPACK_REL}/ui_commonex.unity3d`);
    renameSync(unpacked, join(ROOT, OUT_REL, 'ui_commonex.unity3d'));
    const launcherArgs = [
      'launcher',
      '-s', `TASK.LAUNCHER.FILEPATH.OUTPUT=${OUT_REL}/Launcher`,
      '-p', '^data\\.unity3d$',
    ];
    console.log('fetch: run', BIN_REL, launcherArgs.join(' '));
    execFileSync(BIN_REL, launcherArgs, { cwd: ROOT, stdio: 'inherit' });
    const launcherFile = join(ROOT, LAUNCHER_REL);
    if (!existsSync(launcherFile)) throw new Error(`fetch: launcher missing ${LAUNCHER_REL}`);
    renameSync(launcherFile, join(ROOT, OUT_REL, 'data.unity3d'));
  }
  for (const dir of ['Unpack', 'Manifest', 'Metadata', 'Launcher']) {
    rmSync(join(ROOT, OUT_REL, dir), { recursive: true, force: true });
  }
  console.log('fetch: moved', (ARCX_ONLY ? [ARC_NAME] : BUNDLE_NAMES).join(' '));
}

/** 校验输出文件哈希 */
function verify() {
  const names = ARCX_ONLY ? [ARC_NAME] : BUNDLE_NAMES;
  for (const name of names) {
    const file = join(ROOT, OUT_REL, name);
    if (!existsSync(file)) throw new Error(`fetch: bundle missing ${OUT_REL}/${name}`);
    const data = readFileSync(file);
    const md5 = createHash('md5').update(data).digest('hex').toUpperCase();
    console.log('fetch: bundle', name, data.length, 'bytes md5', md5);
  }
}

await ensureApp();
runFetch();
verify();
