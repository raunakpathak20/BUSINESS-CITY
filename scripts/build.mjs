// Builds two outputs from the same client code:
//   public/     the live app served by server/index.js (BC_MODE = 'server')
//   dist/demo.html  a single self-contained file that runs the city in the browser (BC_MODE = 'local')
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const r = (p) => join(root, p);
mkdirSync(r('public'), { recursive: true });
mkdirSync(r('dist'), { recursive: true });

const res = await build({
  entryPoints: [r('client/src/start.js')], bundle: true, minify: true, format: 'iife', target: 'es2020',
  loader: { '.webp': 'dataurl' }, write: false, legalComments: 'none', logLevel: 'warning',
});
const js = res.outputFiles[0].text;
// Include the same local font and asset credits in the live and offline builds.
const font = readFileSync(r('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).toString('base64');
const credits = ['client/assets/CREDITS.md', 'node_modules/@fontsource-variable/inter/LICENSE', 'node_modules/lucide/LICENSE', 'node_modules/three/LICENSE']
  .map((path) => readFileSync(r(path), 'utf8')).join('\n');
const css = `/* ${credits} */
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900;font-display:swap}
` + ['styles', 'hud', 'discover', 'photoTour'].map(name => readFileSync(r('client/' + name + '.css'), 'utf8')).join('\n');
const html = readFileSync(r('client/index.html'), 'utf8');

writeFileSync(r('public/app.js'), js);
writeFileSync(r('public/product.js'), readFileSync(r('client/src/product.js')));
// Live visitors download tour photos only if they open the photo tour.
const photos = {};
mkdirSync(r('public/tour'), { recursive:true });
for (const name of readdirSync(r('client/assets/tour')).filter(name => name.endsWith('.webp'))) {
  const bytes = readFileSync(r('client/assets/tour/' + name));
  writeFileSync(r('public/tour/' + name), bytes);
  photos[name.slice(0,-5)] = 'data:image/webp;base64,' + bytes.toString('base64');
}
const poster = readFileSync(r('client/assets/arrival.webp'));
writeFileSync(r('public/arrival.webp'), poster);
writeFileSync(r('public/styles.css'), css.replace('ARRIVAL_IMAGE', '/arrival.webp'));
writeFileSync(r('public/index.html'), html
  .replace('<html lang="en">', '<html lang="en" data-mode="server">')
  .replace('<!--STYLES-->', '<link rel="stylesheet" href="/styles.css">')
  .replace('<!--DIRECTORY-->', '<nav aria-label="Browse without 3D"><a href="/city">Businesses</a><a href="/products">Products</a><a href="/deals">Deals</a><a href="/jobs">Jobs</a></nav>')
  .replace('<!--MODE-->', '')
  .replace('<!--SCRIPT-->', '<script src="/app.js" defer></script>'));

const safe = js.replace(/<\/script/gi, '<\\/script');
writeFileSync(r('dist/demo.html'), html
  .replace('<!--STYLES-->', () => `<style>${css.replace('ARRIVAL_IMAGE', 'data:image/webp;base64,' + poster.toString('base64'))}</style>`)
  .replace('<!--DIRECTORY-->', '')
  .replace('<!--MODE-->', () => `<script>window.BC_MODE="local";window.BC_PHOTOS=${JSON.stringify(photos)}</script>`)
  .replace('<!--SCRIPT-->', () => `<script>${safe}</script>`));

console.log(`Built public/ (${(js.length / 1024).toFixed(0)} KB js) and dist/demo.html`);
