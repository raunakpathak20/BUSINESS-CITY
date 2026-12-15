// Server-rendered pages for search engines, link previews and people without WebGL.
// Every HQ gets a real, crawlable page (/b/:id) with OpenGraph tags and schema.org data, so a founder's
// own link previews well on WhatsApp, LinkedIn and X, and the city can be found from search.
// Hub pages (/city, /deals, /jobs) link to every HQ so crawlers can reach them (programmatic SEO:
// one useful page per entity, as Tripadvisor and Zillow do). Sample (demo) HQs are marked noindex and
// left out of the sitemap, because they are fictional.
import { DISTRICTS } from '../shared/config.js';
import { legalPages } from './legal.js';
import { searchCity } from '../shared/discovery.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const jsonLd = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|linkedinbot|embedly|preview|curl|wget/i;
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

const productPath = (b,p) => `/product/${encodeURIComponent(b.id)}/${encodeURIComponent(p.id)}`;
const productCard = (b,p) => `<a class="card" href="${esc(productPath(b,p))}">
  ${p.image || p.hasImage ? `<img class="thumb" src="${esc(productPath(b,p))}/photo" alt="" loading="lazy">` : ''}
  <span class="muted">${esc(b.name)}${b.demo ? ' · Sample' : ''}</span>
  <b>${esc(p.name)}</b><p>${esc(p.desc)}</p>
  <strong>${esc(p.price || 'Ask seller')} →</strong></a>`;

const CSS = `
*{box-sizing:border-box}body{margin:0;font:16px/1.55 Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:#151515;background:#f6f4ef}
a{color:inherit}header{display:flex;gap:14px;align-items:center;padding:14px 22px;background:#fff;border-bottom:1px solid #e6e2d9;position:sticky;top:0}
header .brand{font:700 18px "Space Grotesk",Inter,sans-serif;background:#111;color:#b8f5d0;padding:6px 12px;border-radius:10px;text-decoration:none}
header nav{display:flex;gap:4px;flex-wrap:wrap}header nav a{text-decoration:none;padding:6px 10px;border-radius:8px;font-weight:600}header nav a:hover{background:#f1efe9}
main{max-width:960px;margin:0 auto;padding:28px 20px 60px}
.hero{display:flex;gap:20px;align-items:center;background:#fff;border:1px solid #e6e2d9;border-radius:18px;padding:22px}
.hero img{width:84px;height:84px;border-radius:16px;object-fit:cover;background:#eee}
h1{font:700 34px/1.15 "Space Grotesk",Inter,sans-serif;margin:0 0 6px}h2{font:700 22px "Space Grotesk",Inter,sans-serif;margin:34px 0 12px}
.muted{color:#5f5f5f}.chip{display:inline-block;border-radius:999px;padding:2px 10px;font-size:13px;font-weight:700;background:#eee;margin-right:6px}
.cta{display:inline-block;background:#111;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px;margin:14px 8px 0 0}
.cta.alt{background:#fff;color:#111;border:1px solid #d9d4c8}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.card{background:#fff;border:1px solid #e6e2d9;border-radius:14px;padding:16px}.card b{display:block;font-size:17px}
.deal{background:#0f1a14;color:#eafff3;border-radius:16px;padding:18px 20px;margin-top:20px}.deal b{font-size:20px}.deal .tag{color:#2fd38a;font-weight:800;letter-spacing:.06em}
.row{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid #e6e2d9}
.row:last-child{border:0}.note{font-size:13px;color:#777;margin-top:30px}
footer{text-align:center;color:#61727b;font-size:13px;padding:30px}
body{background:#f0f5f5;color:#112331;overflow-wrap:anywhere}header{flex-wrap:wrap;background:#0e2130;color:#fff;padding:12px max(18px,calc((100vw - 920px)/2))}
header .brand{background:transparent;color:#68efc8;padding-left:0}header nav a:hover{background:#254151}
.hero,.card,.search{border-color:#d1e1e5;box-shadow:0 5px 14px #17364808}a.card{text-decoration:none;display:flex;flex-direction:column}
a.card img.thumb{width:100%;height:156px;object-fit:contain;background:#f3f7f8;border-radius:10px;margin-bottom:12px}a.card:hover{border-color:#148e7e}a.card strong{margin-top:auto;color:#096653}.hero img.product{width:34%;height:auto;max-height:410px;object-fit:contain}
.cta,.search button{background:#67eac2;color:#072c29}.price{font-size:22px;margin-right:10px}
.muted{color:#536773}.search{display:flex;gap:10px;margin:24px 0}.search input,.search select,.search button{padding:13px;border:1px solid #a5b8bd;border-radius:12px;font:inherit;min-width:0}
.search input{flex:1}.search button{font-weight:700;cursor:pointer}.search button:hover,.cta:hover{background:#9bf2da}
@media(max-width:680px){header{position:static;gap:4px}header nav a{font-size:14px;padding:6px 8px}.hero,.search{flex-direction:column;align-items:stretch}.hero img.product{width:100%}h1{font-size:28px}.grid{grid-template-columns:1fr}.row{flex-wrap:wrap}}`;

function page({ title, desc, path, base, body, noindex, og = {}, ld }) {
  const url = base + path;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(url)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="${esc(og.type || 'website')}"><meta property="og:site_name" content="Business City">
<meta property="og:title" content="${esc(og.title || title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(og.image ? new URL(og.image, base).href : base + '/share-card.jpg')}">
<meta name="twitter:card" content="${og.image ? 'summary' : 'summary_large_image'}"><meta name="twitter:title" content="${esc(og.title || title)}"><meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(og.image ? new URL(og.image, base).href : base + '/share-card.jpg')}">
${ld ? `<script type="application/ld+json">${jsonLd(ld)}</script>` : ''}
<style>${CSS}</style></head><body>
<header><a class="brand" href="/">Business City</a><nav><a href="/city">All HQs</a><a href="/products">Products</a><a href="/deals">Deals</a><a href="/jobs">Jobs</a><a href="/">Enter the 3D city</a></nav></header>
<main>${body}</main><footer>Business City · an open-world city of startups and brands · <a href="/">Walk in</a><br><a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/refunds">Refunds</a> · <a href="/guidelines">Guidelines</a> · <a href="/contact">Contact</a></footer></body></html>`;
}

const notFound = (res, base) => res.status(404).type('html').send(page({ title: 'HQ not found · Business City', desc: 'This HQ is not in the city.', path: '/', base, noindex: true,
  body: '<h1>This HQ is not in the city any more</h1><p class="muted">It may have moved or closed.</p><a class="cta" href="/city">See every HQ</a>' }));

export function mountSeo(app, { db, E, now, publicUrl, onArrival, legal }) {
  const baseOf = (req) => publicUrl || `${req.protocol}://${req.get('host')}`;

  // Terms, privacy, refunds, contact, guidelines (server/legal.js)
  if (legal) for (const [path, L] of Object.entries(legalPages(legal, esc))) {
    app.get(path, (req, res) => res.set('Cache-Control', 'public, max-age=600').type('html')
      .send(page({ title: `${L.title} · Business City`, desc: L.desc, path, base: baseOf(req), body: L.body })));
  }
  const live = () => Object.values(db.buildings).filter((b) => !b.archived && b.name);

  // Credit external shares of either an HQ or an individual product.
  // The server deduplicates arrivals across both routes.
  function externalArrival(req, base, bid) {
    const ref = req.get('referer') || '';
    if (!BOT.test(req.get('user-agent') || '') && !ref.startsWith(base + '/')) onArrival(req, bid);
  }

  app.get('/b/:id', (req, res) => {
    const base = baseOf(req);
    const b = db.buildings[req.params.id];
    if (!b || b.archived || !b.name) return notFound(res, base);
    const pb = E.publicBuilding(db, b.id, null, now());
    const d = DISTRICTS[b.district];
    externalArrival(req, base, b.id);
    const desc = (b.tagline || '') + (b.story ? ' · ' + b.story.slice(0, 120) : '') || `${b.name} has an HQ in Business City.`;
    const neighbours = live().filter((x) => x.district === b.district && x.id !== b.id).slice(0, 8);
    const ld = {
      '@context': 'https://schema.org', '@type': 'Organization', name: b.name, description: b.tagline || undefined,
      url: b.website || `${base}/b/${b.id}`, ...(b.website ? { sameAs: [`${base}/b/${b.id}`] } : {}),
      ...(pb.reviewCount >= 3 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: pb.rating, reviewCount: pb.reviewCount, bestRating: 5, worstRating: 1 } } : {}),
      makesOffer: b.products.filter((p) => p.name).slice(0, 12).map((p) => ({ '@type': 'Offer', itemOffered: { '@type': 'Product', name: p.name, description: p.desc || undefined, url: base + productPath(b,p) } })),
    };
    const body = `
      <section class="hero">
        ${b.logo ? `<img src="${esc(b.logo)}" alt="${esc(b.name)} logo">` : ''}
        <div><h1>${esc(b.name)}${b.verified ? ' <span title="Domain verified">✓</span>' : ''}</h1>
          <p class="muted">${esc(b.tagline)}</p>
          <span class="chip" style="background:${esc(d?.color || '#eee')}22">${esc(d?.name || '')}</span>${pb.reviewCount ? `<span class="chip">★ ${pb.rating} · ${pb.reviewCount} reviews</span>` : ''}${b.demo ? '<span class="chip">Sample startup</span>' : ''}
          <div><a class="cta" href="/#b-${esc(b.id)}">Walk into the 3D HQ →</a>${b.website ? `<a class="cta alt" href="${esc(b.website)}" rel="noopener nofollow" target="_blank">${esc(host(b.website))} ↗</a>` : ''}</div>
        </div>
      </section>
      ${pb.deal ? `<div class="deal"><span class="tag">${pb.deal.free ? 'FREE DEAL' : 'CITY DEAL'}</span><br><b>${esc(pb.deal.title)}</b><p>The code unlocks when you walk into this HQ in the 3D city.</p><a class="cta alt" href="/#b-${esc(b.id)}">Unlock it inside →</a></div>` : ''}
      ${b.products.length ? `<h2>Products</h2><div class="grid">${b.products.map(p => productCard(b,p)).join('')}</div>` : ''}
      ${b.story ? `<h2>Our story</h2><p>${esc(b.story)}</p>` : ''}
      ${b.jobs.length ? `<h2>Open roles</h2>${b.jobs.map((j) => `<div class="row"><span><b>${esc(j.title)}</b> <span class="muted">${esc(j.type)}</span></span>${j.url ? `<a href="${esc(j.url)}" rel="noopener nofollow" target="_blank">Apply ↗</a>` : ''}</div>`).join('')}` : ''}
      ${b.team.length ? `<h2>Team</h2><p>${b.team.map((t) => `${esc(t.name)} <span class="muted">(${esc(t.role)})</span>`).join(' · ')}</p>` : ''}
      ${pb.reviews.length ? `<h2>Visitor reviews</h2>${pb.reviews.slice(0, 5).map((r) => `<div class="row"><span><b>${esc(r.name)}</b> ${'★'.repeat(r.rating)}<br><span class="muted">${esc(r.text)}</span></span></div>`).join('')}` : ''}
      ${neighbours.length ? `<h2>More in ${esc(d?.name || 'this district')}</h2><div class="grid">${neighbours.map((n) => `<a class="card" href="/b/${esc(n.id)}"><b>${esc(n.name)}</b><span class="muted">${esc(n.tagline)}</span></a>`).join('')}</div>` : ''}
      ${b.demo ? '<p class="note">This is a fictional sample startup used to show how Business City works.</p>' : ''}`;
    res.set('Cache-Control', 'public, max-age=300').type('html').send(page({
      title: `${b.name}${b.tagline ? ' · ' + b.tagline : ''} | Business City`, desc, path: `/b/${b.id}`, base, body, noindex: b.demo, og: { type: 'profile', title: `${b.name} · HQ in Business City` }, ld,
    }));
  });

  // The same search and floor rules serve both the 3D directory and this
  // small HTML catalogue. The browser fetches photos on demand.
  app.get('/products', (req, res) => {
    const base = baseOf(req);
    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 90) : '';
    const district = typeof req.query.d === 'string' && Object.hasOwn(DISTRICTS, req.query.d) ? req.query.d : '';
    const { products } = searchCity(E.publicCity(db, now()), { query, district });
    const allDemo = products.length > 0 && products.every(p => db.buildings[p.bid].demo);
    const body = `<h1>Explore products</h1>
      <p class="muted">Compare what businesses offer and visit their showrooms.</p>
      <form class="search" action="/products" method="get">
        <input name="q" type="search" aria-label="Search products" placeholder="Product, startup or price" maxlength="90" value="${esc(query)}">
        <select name="d" aria-label="District"><option value="">All districts</option>
        ${Object.values(DISTRICTS).map(d => `<option value="${esc(d.id)}"${d.id === district ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
        <button>Search</button></form>
      ${products.length ? `<div class="grid">${products.map(p => productCard(db.buildings[p.bid], p)).join('')}</div>`
        : query || district ? '<p>No matching products. <a href="/products">Clear search</a></p>'
        : '<p>Businesses have not listed any products yet. <a href="/city">Explore the directory</a></p>'}`;
    res.set('Cache-Control', 'public, max-age=120').type('html').send(page({
      title: 'Explore products · Business City', desc: 'Find products and services by business, price and district. Visit the showroom or go to the seller’s website.',
      path: '/products', base, body, noindex: !!(query || district || allDemo),
    }));
  });

  const item = (params) => {
    const b = Object.hasOwn(db.buildings, params.bid) && db.buildings[params.bid];
    const p = b && !b.archived && b.name && b.products.find(x => x.id === params.pid && x.name);
    return { b, p };
  };
  // Share cards and catalogue rows request uploaded images independently.
  // No third-party downloads or raw media in the public city index.
  app.get('/product/:bid/:pid/photo', (req, res) => {
    const { p } = item(req.params);
    const photo = p && p.image && /^data:(image\/(?:png|jpeg|webp));base64,([a-zA-Z0-9+/=]+)$/.exec(p.image);
    if (!photo) return res.sendStatus(404);
    res.set('Cache-Control','public, max-age=120').type(photo[1]).send(Buffer.from(photo[2],'base64'));
  });

  app.get('/product/:bid/:pid', (req, res) => {
    const base = baseOf(req);
    const { b, p } = item(req.params);
    if (!p) return res.status(404).type('html').send(page({
      title: 'Product unavailable · Business City', desc: 'This product is no longer listed.', path: '/products', base, noindex: true,
      body: '<h1>This product is no longer listed</h1><a class="cta" href="/products">Browse products</a>',
    }));
    if (!b.demo) externalArrival(req, base, b.id);
    const path = productPath(b,p);
    const floor = Math.max(1, Math.min(p.floor || 1, b.floors));
    const title = `${p.name} by ${b.name} · Business City`;
    const desc = [p.price, p.desc, b.name].filter(Boolean).join(' · ');
    const url = !b.demo && p.url && host(p.url) ? p.url : '';
    const photo = p.image ? base + path + '/photo' : undefined;
    const ld = { '@context':'https://schema.org', '@type':'Product', image:photo, name:p.name, description:p.desc || undefined,
      url:base+path, brand:{ '@type':'Brand', name:b.name } };
    const body = `<p><a href="/products">All products</a> / <a href="/b/${esc(b.id)}">${esc(b.name)}</a></p>
      <section class="hero">
        ${p.image ? `<img class="product" src="${esc(path)}/photo" alt="${esc(p.name)}">` : ''}
        <div><h1>${esc(p.name)}</h1><p class="muted">${esc(b.name)} · ${esc(DISTRICTS[b.district]?.name)} · Floor ${floor}</p>
          <strong class="price">${esc(p.price || 'Ask seller')}</strong>
          ${p.badge ? `<span class="chip">${esc(p.badge)}</span>` : ''}
          ${b.demo ? '<span class="chip">Sample product</span>' : ''}
          <p>${esc(p.desc)}</p>
          ${url ? `<a class="cta" data-seller="${esc(b.id)}" data-product="${esc(p.id)}" href="${esc(url)}" rel="noopener noreferrer nofollow" target="_blank">Continue to ${esc(host(url))} ↗</a>
            <script defer src="/product.js"></script>` : ''}
          <a class="cta${url ? ' alt' : ''}" href="/#product-${esc(encodeURIComponent(b.id))}/${esc(encodeURIComponent(p.id))}">See in 3D →</a>
          <p class="muted">${b.demo ? 'Fictional sample. Try the demo checkout in 3D. No payment is taken.'
            : url ? 'Check the final price and delivery terms on the seller’s website.' : 'This seller has not added a purchase link.'}</p>
        </div>
      </section>
      ${b.products.length > 1 ? `<h2>More from ${esc(b.name)}</h2><div class="grid">${b.products.filter(x => x.id !== p.id).map(x => productCard(b,x)).join('')}</div>` : ''}`;
    res.set('Cache-Control','public, max-age=120').type('html').send(page({
      title, desc, path, base, body, noindex:b.demo, og:{ image:photo }, ld:b.demo ? undefined : ld,
    }));
  });


  app.get('/city', (req, res) => {
    const base = baseOf(req);
    const all = live();
    const body = `<h1>Every HQ in Business City</h1><p class="muted">${all.length} startups and brands, by district. Each one has a walkable 3D HQ with products, a team and a guestbook.</p>
      ${Object.values(DISTRICTS).map((d) => { const xs = all.filter((b) => b.district === d.id); return xs.length ? `<h2>${esc(d.name)}</h2><p class="muted">${esc(d.blurb)}</p><div class="grid">${xs.map((b) => `<a class="card" href="/b/${esc(b.id)}"><b>${esc(b.name)}</b><span class="muted">${esc(b.tagline)}</span></a>`).join('')}</div>` : ''; }).join('')}`;
    res.set('Cache-Control', 'public, max-age=300').type('html').send(page({ title: 'All startups and brands · Business City', desc: 'Browse every startup and brand HQ in Business City by district: AI, fintech, SaaS, D2C, gaming, creators, investors and services.', path: '/city', base, body }));
  });

  app.get('/deals', (req, res) => {
    const base = baseOf(req);
    const ds = E.deals(db, null, now());
    const body = `<h1>City Deals</h1><p class="muted">Offers from startups in Business City. Each code unlocks when you walk into the HQ in the 3D city. Free deals first.</p>
      ${ds.length ? ds.map((x) => `<div class="row"><span><span class="chip">${x.free ? 'FREE' : 'DEAL'}</span><b>${esc(x.title)}</b><br><span class="muted">${esc(x.name)} · ${esc(DISTRICTS[x.district]?.name || '')}</span></span><a class="cta" href="/#b-${esc(x.bid)}">Go there →</a></div>`).join('') : '<p>No deals are running right now.</p>'}
      <p class="note">Deals are set by each startup. Check the terms on the founder's own site.</p>`;
    res.set('Cache-Control', 'public, max-age=300').type('html').send(page({ title: 'Startup deals and free offers · Business City', desc: 'Free trials, discounts and offers from Indian startups and D2C brands. Walk into each HQ in Business City to unlock the code.', path: '/deals', base, body }));
  });

  app.get('/jobs', (req, res) => {
    const base = baseOf(req);
    const js = E.jobsBoard(db, now());
    const body = `<h1>Startup jobs in Business City</h1><p class="muted">${js.length} open roles. Visit the team's HQ before you apply: see what they build and who works there.</p>
      ${js.map((j) => `<div class="row"><span><b>${esc(j.title)}</b> <span class="muted">${esc(j.type)}</span><br><a href="/b/${esc(j.bid)}">${esc(j.name)}</a> <span class="muted">· ${esc(DISTRICTS[j.district]?.name || '')}</span></span>${j.url ? `<a class="cta alt" href="${esc(j.url)}" rel="noopener nofollow" target="_blank">Apply ↗</a>` : `<a class="cta alt" href="/b/${esc(j.bid)}">See HQ</a>`}</div>`).join('') || '<p>No open roles right now.</p>'}`;
    res.set('Cache-Control', 'public, max-age=300').type('html').send(page({ title: 'Startup jobs · Business City', desc: 'Open roles at startups in Business City: engineering, design, sales and more. Visit each team’s 3D HQ before you apply.', path: '/jobs', base, body }));
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = baseOf(req);
    const urls = ['/', '/city', '/products', '/deals', '/jobs', '/terms', '/privacy', '/refunds', '/contact', '/guidelines',
      ...live().filter(b => !b.demo).flatMap(b => [`/b/${b.id}`, ...b.products.map(p => productPath(b,p))])];
    const lastmod = (p) => { const b = p.startsWith('/b/') && db.buildings[p.slice(3)]; return b ? `<lastmod>${new Date(b.updatedAt).toISOString().slice(0, 10)}</lastmod>` : ''; };
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(base + u)}</loc>${lastmod(u)}</url>`).join('')}</urlset>`);
  });

  app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseOf(req)}/sitemap.xml\n`));

  // Website badge: founders put this on their own site, and each click brings a visitor to their HQ.
  app.get('/badge/:id.svg', (req, res) => {
    const b = db.buildings[req.params.id];
    const name = b && !b.archived && b.name ? b.name : 'Business City';
    const s = b ? E.scoreOf(db, b, now()) : { reviews: 0 };
    const sub = s.reviews >= 3 ? `★ ${s.rating} · ${s.reviews} visitor reviews` : 'Walk into our 3D HQ';
    const title = `${name.slice(0, 40)} · Business City`;
    const w = Math.max(230, 50 + 22 + Math.max(title.length * 8.3, (sub.length + 2) * 6.7));
    res.set('Cache-Control', 'public, max-age=3600').type('image/svg+xml').send(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w)}" height="48" viewBox="0 0 ${Math.round(w)} 48" role="img" aria-label="Visit ${esc(name)} in Business City">
<rect width="100%" height="48" rx="24" fill="#111"/><g fill="#2fd38a"><rect x="16" y="20" width="6" height="16"/><rect x="24" y="12" width="7" height="24"/><rect x="33" y="17" width="6" height="19"/></g>
<text x="50" y="21" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="14" font-weight="700" fill="#fff">${esc(title)}</text>
<text x="50" y="37" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11.5" fill="#b8f5d0">${esc(sub)} →</text></svg>`);
  });
}
