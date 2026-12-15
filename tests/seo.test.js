import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import * as E from '../shared/engine.js';
import { seedDemo } from '../shared/seed.js';
import { mountSeo } from '../server/seo.js';

const NOW = Date.UTC(2026,11,14);
async function site(t, db, onArrival = () => {}) {
  const app = express();
  mountSeo(app, { db, E, now:()=>NOW, publicUrl:'https://city.example', onArrival });
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  return async (path, expectedStatus=200, headers={}) => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + path, { headers });
    assert.equal(res.status,expectedStatus,path);
    return res.text();
  };
}

test('sample products are labelled, findable and omitted from the sitemap', async t => {
  const db = seedDemo(NOW), get = await site(t,db);
  db.buildings.demop123.products[0].url = 'https://example.org/placeholder';
  const url = '/product/demop123/item1';
  const html = await get('/products?q=chai&d=D');
  assert.ok(html.includes('href="' + url + '"'));
  assert.ok(!html.includes('Lumen Notes'));
  assert.ok((await get('/b/demop123')).includes('href="' + url + '"'));
  const detail = await get(url);
  assert.match(detail,/noindex/);
  assert.match(detail,/Sample product/);
  assert.match(detail,/href="\/#product-demop123\/item1"/);
  assert.doesNotMatch(detail,/example\.org|Continue to|data-seller|product\.js/);
  const xml = await get('/sitemap.xml');
  assert.match(xml,/https:\/\/city\.example\/products</);
  assert.doesNotMatch(xml,/demop/);
  await get('/product/demop123/unknown',404);
  await get('/product/missing/item1',404);
});

test('live products expose the actual seller, valid metadata and canonical links until archived', async t => {
  const db = seedDemo(NOW), b = db.buildings.demop003;
  b.demo = false;
  b.products = [{ id:'p-7', name:'R&D <studio>', price:'₹99', floor:20, desc:'Tea & coffee',
    url:'https://shop.example/order?item=7&source=hq', badge:'New', image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' }];
  const get = await site(t,db), url = '/product/demop003/p-7';
  const detail = await get(url);
  assert.match(detail,/Continue to shop.example/);
  assert.match(detail,/data-seller="demop003" data-product="p-7"/);
  assert.match(detail,/href="https:\/\/shop.example\/order\?item=7&amp;source=hq"/);
  assert.match(detail,/R&amp;D &lt;studio&gt;/);
  assert.match(detail,/rel="noopener noreferrer nofollow"/);
  assert.doesNotMatch(detail,/noindex|Sample product/);
  assert.match(detail,new RegExp('Floor '+b.floors));
  const ld = JSON.parse(detail.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
  assert.equal(ld.name,b.products[0].name);
  assert.equal(ld.image,'https://city.example'+url+'/photo');
  assert.match(detail,/og:image/);
  assert.doesNotMatch(detail,/;base64,/);
  assert.ok((await get(url+'/photo')).includes('PNG'));
  assert.equal(ld.url,'https://city.example'+url);
  assert.ok((await get('/sitemap.xml')).includes('https://city.example'+url));
  b.archived = true;
  await get(url+'/photo',404);
  await get(url,404);
  assert.ok(!(await get('/sitemap.xml')).includes(url));
  assert.ok(!(await get('/products')).includes(url));
});

test('empty cities and unmatched text show a usable catalogue without WebGL',async t => {
  const get = await site(t,E.emptyDB());
  assert.match(await get('/products'),/Explore the directory/);
  const html = await get('/products?q=%22%3Cem%3Etea');
  assert.match(html,/Clear search/);
  assert.match(html,/&quot;&lt;em&gt;tea/);
});


test('external product arrivals exclude link previews, samples and internal visits', async t => {
  const db = seedDemo(NOW), b = db.buildings.demop123, arrivals = [];
  const get = await site(t, db, (_req, bid) => arrivals.push(bid));
  const path = '/product/demop123/item1';
  await get(path);
  b.demo = false;
  await get(path, 200, { 'user-agent':'LinkPreviewBot' });
  await get(path, 200, { referer:'https://city.example/products?q=chai' });
  assert.deepEqual(arrivals, []);
  await get(path, 200, { referer:'https://social.example/feed' });
  assert.deepEqual(arrivals, [b.id]);
});

test('legal pages show the business details from the environment and flag missing ones', async t => {
  const { legalInfo } = await import('../server/legal.js');
  const app = express();
  const legal = legalInfo({ LEGAL_NAME: 'Example Ventures Pvt Ltd', SUPPORT_EMAIL: 'help@city.example' });
  assert.deepEqual(legal.missing, ['BUSINESS_ADDRESS']);
  mountSeo(app, { db: E.emptyDB(), E, now:()=>NOW, publicUrl:'https://city.example', onArrival(){}, legal });
  const server = app.listen(0,'127.0.0.1'); await once(server,'listening'); t.after(()=>server.close());
  const get = async (p) => { const r = await fetch('http://127.0.0.1:' + server.address().port + p); assert.equal(r.status, 200, p); return r.text(); };
  for (const p of ['/terms', '/privacy', '/refunds', '/contact', '/guidelines']) {
    const html = await get(p);
    assert.match(html, /Example Ventures Pvt Ltd|help@city\.example/, p);
    assert.match(html, /href="\/refunds"/, p + ' footer links');
  }
  assert.match(await get('/contact'), /\[registered address\]/);
  assert.match(await get('/refunds'), /₹499 for 30 days/);
  assert.match(await get('/sitemap.xml'), /city\.example\/privacy/);
});
