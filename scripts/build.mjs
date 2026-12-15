// Builds two outputs from the same client code:
//   public/     the live app served by server/index.js (BC_MODE = 'server')
//   dist/demo.html  a single self-contained file that runs the city in the browser (BC_MODE = 'local')
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const r = (p) => join(root, p);
mkdirSync(r('public'), { recursive: true });
mkdirSync(r('dist'), { recursive: true });

const common = { entryPoints: [r('client/src/start.js')], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none', logLevel: 'warning' };
// The offline demo is one file, so its images are inlined. The live app loads them as separate
// files with hashed names (cached for a year), which keeps the script small and quick to start.
const res = await build({ ...common, loader: { '.webp': 'dataurl' } });
const js = res.outputFiles[0].text;
mkdirSync(r('public/assets'), { recursive: true });
const live = await build({ ...common, loader: { '.webp': 'file' }, outdir: r('public'), assetNames: 'assets/[name]-[hash]', publicPath: '/', entryNames: 'live' });
let liveJs = '';
for (const f of live.outputFiles) {
  if (f.path.endsWith('live.js')) liveJs = f.text;
  else writeFileSync(f.path, f.contents);
}
// Include the same local font and asset credits in the live and offline builds.
const font = readFileSync(r('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).toString('base64');
const credits = ['client/assets/CREDITS.md', 'node_modules/@fontsource-variable/inter/LICENSE', 'node_modules/lucide/LICENSE', 'node_modules/three/LICENSE']
  .map((path) => readFileSync(r(path), 'utf8')).join('\n');
const css = `/* ${credits} */
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900;font-display:swap}
` + ['styles', 'hud', 'discover', 'photoTour', 'builder'].map(name => readFileSync(r('client/' + name + '.css'), 'utf8')).join('\n');
const html = readFileSync(r('client/index.html'), 'utf8');

// Live build: file names carry a content hash, so browsers and the CDN can keep them for a year,
// and every text file gets brotli and gzip copies that the server sends when the browser accepts them.
for (const f of readdirSync(r('public'))) if (/^(app|styles)\.[0-9a-f]{10}\.(js|css)(\.br|\.gz)?$/.test(f) || /\.(br|gz)$/.test(f)) unlinkSync(r('public/' + f));
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);
const pack = (name, body) => {
  writeFileSync(r('public/' + name), body);
  writeFileSync(r('public/' + name + '.br'), zlib.brotliCompressSync(Buffer.from(body), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length } }));
  writeFileSync(r('public/' + name + '.gz'), zlib.gzipSync(Buffer.from(body), { level: 9 }));
};
const appName = `app.${hash(liveJs)}.js`;
pack(appName, liveJs);
writeFileSync(r('public/app.js'), liveJs); // the old name keeps working for pages that are already open
pack('product.js', readFileSync(r('client/src/product.js'), 'utf8'));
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
if (existsSync(r('client/assets/share-card.jpg'))) writeFileSync(r('public/share-card.jpg'), readFileSync(r('client/assets/share-card.jpg')));
const liveCss = css.replace('ARRIVAL_IMAGE', '/arrival.webp');
const cssName = `styles.${hash(liveCss)}.css`;
pack(cssName, liveCss);
writeFileSync(r('public/styles.css'), liveCss);
// Link previews on X, WhatsApp, LinkedIn: PUBLIC_URL makes the image address absolute.
const site = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const social = [
  '<meta property="og:type" content="website"><meta property="og:site_name" content="Business City">',
  '<meta property="og:title" content="Business City · Explore startups in 3D">',
  '<meta property="og:description" content="Claim a free plot, build your startup\'s HQ and show your products in an open-world 3D city. Walk, drive or fly in.">',
  `<meta property="og:image" content="${site}/share-card.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`,
  '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="Business City · Explore startups in 3D">',
  '<meta name="twitter:description" content="Claim a free plot, build your HQ and show your products in an open-world 3D city.">',
  `<meta name="twitter:image" content="${site}/share-card.jpg">`,
  site ? `<link rel="canonical" href="${site}/">` : '',
].join('\n');
pack('index.html', html
  .replace('<html lang="en">', '<html lang="en" data-mode="server">')
  .replace('<!--SOCIAL-->', social)
  .replace('<!--STYLES-->', `<link rel="stylesheet" href="/${cssName}">`)
  .replace('<!--DIRECTORY-->', '<nav aria-label="Browse without 3D"><a href="/city">Businesses</a><a href="/products">Products</a><a href="/deals">Deals</a><a href="/jobs">Jobs</a></nav>')
  .replace('<!--MODE-->', '')
  .replace('<!--SCRIPT-->', `<script src="/${appName}" defer></script>`));

const safe = js.replace(/<\/script/gi, '<\\/script');
writeFileSync(r('dist/demo.html'), html
  .replace('<!--SOCIAL-->', '')
  .replace('<!--STYLES-->', () => `<style>${css.replace('ARRIVAL_IMAGE', 'data:image/webp;base64,' + poster.toString('base64'))}</style>`)
  .replace('<!--DIRECTORY-->', '')
  .replace('<!--MODE-->', () => `<script>window.BC_MODE="local";window.BC_PHOTOS=${JSON.stringify(photos)}</script>`)
  .replace('<!--SCRIPT-->', () => `<script>${safe}</script>`));

const br = readFileSync(r('public/' + appName + '.br')).length;
console.log(`Built public/ (${(liveJs.length / 1024).toFixed(0)} KB js, ${(br / 1024).toFixed(0)} KB over the wire with brotli) and dist/demo.html (${(js.length / 1024).toFixed(0)} KB js)`);
