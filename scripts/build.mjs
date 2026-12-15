// Builds two outputs from the same client code:
//   public/     the live app served by server/index.js (BC_MODE = 'server')
//   dist/demo.html  a single self-contained file that runs the city in the browser (BC_MODE = 'local')
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const r = (p) => join(root, p);
mkdirSync(r('public'), { recursive: true });
mkdirSync(r('dist'), { recursive: true });

const res = await build({
  entryPoints: [r('client/src/main.js')], bundle: true, minify: true, format: 'iife', target: 'es2020',
  write: false, legalComments: 'none', logLevel: 'warning',
});
const js = res.outputFiles[0].text;
const css = readFileSync(r('client/styles.css'), 'utf8');
const html = readFileSync(r('client/index.html'), 'utf8');

writeFileSync(r('public/app.js'), js);
copyFileSync(r('client/styles.css'), r('public/styles.css'));
writeFileSync(r('public/index.html'), html
  .replace('<html lang="en">', '<html lang="en" data-mode="server">')
  .replace('<!--STYLES-->', '<link rel="stylesheet" href="/styles.css">')
  .replace('<!--MODE-->', '')
  .replace('<!--SCRIPT-->', '<script src="/app.js" defer></script>'));

const safe = js.replace(/<\/script/gi, '<\\/script');
writeFileSync(r('dist/demo.html'), html
  .replace('<!--STYLES-->', `<style>${css}</style>`)
  .replace('<!--MODE-->', '<script>window.BC_MODE="local"</script>')
  .replace('<!--SCRIPT-->', () => `<script>${safe}</script>`));

console.log(`Built public/ (${(js.length / 1024).toFixed(0)} KB js) and dist/demo.html`);
