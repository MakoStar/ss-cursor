import { defineConfig } from 'astro/config';

const rawBase = process.env.BASE_PATH || '/';
const base = rawBase === '/' ? '/' : rawBase.replace(/\/+$/, '');
const site = process.env.SITE || undefined;

export default defineConfig({
  site,
  base,
  outDir: './dist',
  server: { host: true },
});
