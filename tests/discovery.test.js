import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedDemo } from '../shared/seed.js';
import { emptyDB, migrate, publicCity, updateBuilding } from '../shared/engine.js';
import { searchCity, dailyTrail } from '../shared/discovery.js';

const NOW = Date.UTC(2026, 11, 14, 10);
const DAY = 86400000;

test('search index contains useful text, no seller URL, image or codes, and no closed HQ', () => {
  const db = seedDemo(NOW);
  const b = db.buildings.demop123;
  Object.assign(b.products[0], { image: 'private-photo', url: 'https://checkout.example/sale', floor: 12 });
  b.floors = 1;
  const city = publicCity(db, NOW);
  const chai = city.catalog.find(p => p.bid === b.id && p.id === b.products[0].id);
  assert.equal(chai.floor, 1);
  assert.equal(chai.hasImage,true);
  assert.deepEqual(Object.keys(chai).sort(), ['badge','bid','desc','floor','hasImage','id','name','price']);
  assert.doesNotMatch(JSON.stringify(city.catalog), /private-photo|checkout\.example/);
  assert.ok(city.buildings.every(item => !item.deal?.code));
  b.archived = true;
  const next = publicCity(db, NOW);
  assert.ok(!next.catalog.some(p => p.bid === b.id));
  assert.ok(!next.trail.stops.includes(b.id));
});

test('guests can find a product by name, description, business, district, price and active filters', () => {
  const city = publicCity(seedDemo(NOW), NOW);
  const hits = (query, extra = {}) => searchCity(city, { query, ...extra });
  assert.equal(hits(' MASALA   Chai  ₹449 ').products[0].name, 'Masala Chai Kit');
  assert.equal(hits('lumen 1499').products[0].name, 'Lumen for Sales');
  assert.equal(hits('chai republic kulhad').businesses[0].id, 'demop123');
  assert.equal(hits('lumen transcription', { district:'A' }).products[0].name, 'Lumen Notes');
  assert.equal(hits('chai', { district:'A' }).products.length, 0);
  assert.ok(hits('', { filter:'deals' }).businesses.length > 0);
  assert.ok(hits('', { filter:'deals' }).businesses.every(b => b.deal));
  assert.ok(hits('', { filter:'hiring' }).businesses.every(b => b.hiring || b.status === 'hiring'));
  assert.deepEqual(hits('unlisted-product-zzz'), { products:[], businesses:[] });
});

test('trail is reproducible across visitors, rotates daily and works for small cities', () => {
  const city = publicCity(seedDemo(NOW), NOW);
  const ids = list => list.map(b => b.id);
  const stops = dailyTrail(city.buildings, NOW);
  assert.equal(stops.length, 3);
  assert.equal(new Set(stops.map(b => b.district)).size, 3);
  assert.deepEqual(ids(stops), city.trail.stops);
  assert.deepEqual(ids(dailyTrail([...city.buildings].reverse(), NOW + 100)), city.trail.stops);
  assert.notEqual(dailyTrail(city.buildings, NOW + DAY)[0].id, stops[0].id);
  assert.deepEqual(publicCity(emptyDB(), NOW).trail.stops, []);
  assert.deepEqual(ids(dailyTrail([stops[0], { ...stops[1], status:'dormant' }], NOW)), [stops[0].id]);
  assert.equal(dailyTrail(stops.map(b => ({ ...b, district:'A' })), NOW).length, 3);
});

test('share and bookmark keys survive edits and repair ambiguous legacy IDs once', () => {
  const db = seedDemo(NOW), b = db.buildings.demop003;
  const products = ['item1', 'item1', 'a/b', '..', ''].map((id,i) => ({ id, name:'Test ' + i }));
  updateBuilding(db, b.ownerId, b.id, { products }, NOW);
  const keys = b.products.map(p => p.id);
  assert.equal(new Set(keys).size, 5);
  assert.equal(keys[0], 'item1');
  keys.forEach(k => assert.match(k, /^[a-zA-Z0-9_-]+$/));
  b.products[3].id = 'bad key';
  migrate(db);
  const migrated = b.products.map(p => p.id);
  assert.notEqual(migrated[3], 'bad key');
  migrate(db);
  updateBuilding(db, b.ownerId, b.id, { products:b.products }, NOW);
  assert.deepEqual(b.products.map(p => p.id), migrated);
});
