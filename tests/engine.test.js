// Rules-engine tests: run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../shared/engine.js';
import { generatePlots, openPlots, FREE_FLOORS, SQUARES, CITY_HQ, LANDMARKS, PASSPORT, hqService, PARK, WORLD_HALF, CITY, blockCenter, blockKind, areaAt, RESIDENTS, STARTERS, TEMPLATES, CONSTRUCTION, COSMETICS, WAITLIST, plotById } from '../shared/config.js';
import { seedDemo } from '../shared/seed.js';

const T0 = Date.UTC(2026, 11, 14, 10);
const DAY = 86400000;
const fresh = () => { const db = E.emptyDB(); const a = E.createUser(db, { name: 'Asha', now: T0 }); const v = E.createUser(db, { name: 'Vik', now: T0 }); return { db, a, v }; };
const std = () => openPlots(1).filter((p) => p.tier === 'standard');

test('144 plots: 104 standard and 40 premium, none on a garden square', () => {
  const ps = openPlots(1);
  assert.equal(ps.length, 144);
  assert.deepEqual(generatePlots().slice(0, 144), ps, 'the founding plots come first');
  assert.equal(ps.filter((p) => p.tier === 'standard').length, 104);
  assert.equal(ps.filter((p) => p.tier === 'prime').length, 40);
  assert.equal(new Set(ps.map((p) => p.id)).size, 144);
  // Harbour Row: the first ring row south of the district is plots too
  assert.equal(ps.filter((p) => p.j === CITY.N).length, 32);
  // premium = faces Founders Square or a garden square across the street
  for (const p of ps.filter((x) => x.tier === 'prime')) {
    const plaza = blockKind(p.i + Math.sign(p.x - blockCenter(p.i, p.j).x), p.j) === 'plaza' || blockKind(p.i, p.j + Math.sign(p.z - blockCenter(p.i, p.j).z)) === 'plaza';
    assert.ok(plaza || p.near, `${p.id} is premium for a reason`);
  }
  // no plot sits on a garden square
  for (const q of SQUARES) {
    assert.equal(blockKind(q.block[0], q.block[1]), 'square');
    const c = blockCenter(q.block[0], q.block[1]); assert.ok(!ps.some((p) => Math.abs(p.x - c.x) < 40 && Math.abs(p.z - c.z) < 40));
  }
});

test('plots facing a garden square are flagged, premium, and close to it', () => {
  const ps = openPlots(1);
  const near = ps.filter((p) => p.near);
  assert.equal(near.length, 32);
  for (const p of near) {
    const q = SQUARES.find((x) => x.id === p.near); const c = blockCenter(q.block[0], q.block[1]);
    assert.equal(p.tier, 'prime');
    assert.ok(Math.hypot(p.x - c.x, p.z - c.z) < 120, `${p.id} is close to ${q.name}`);
  }
  for (const q of SQUARES) assert.equal(near.filter((p) => p.near === q.id).length, 8, `${q.name} has 8 plots facing it`);
});

test('Business City HQ: in the middle of Founders Square, five floors, every service opens a panel', () => {
  assert.equal(CITY_HQ.x, 0); assert.equal(CITY_HQ.z, 0);
  assert.equal(blockKind(2, 2), 'plaza');
  assert.equal(CITY_HQ.floors.length, 5);
  CITY_HQ.floors.forEach((f, i) => { assert.equal(f.n, i + 1); assert.ok(f.services.length >= 2, `floor ${f.n} has services`); });
  const ids = CITY_HQ.floors.flatMap((f) => f.services.map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.ok(hqService(id).panel, `${id} opens a panel`);
  assert.equal(hqService('skyline').floor, 5);
  assert.equal(hqService('nope'), null);
  // no plot is inside the HQ or its forecourt
  assert.ok(!generatePlots().some((p) => Math.abs(p.x) < 60 && Math.abs(p.z) < 60));
  // it is a landmark for the passport
  assert.ok(LANDMARKS.some((l) => l.id === 'hq'));
  assert.ok(PASSPORT.landmarks.includes('hq'));
});

test('areaAt names districts, Business City HQ, the squares, the park, the ring and the river', () => {
  assert.equal(areaAt(0, 0).name, 'Business City HQ');
  assert.equal(areaAt(0, 70).name, 'Founders Square');
  const q = SQUARES[0], c = blockCenter(q.block[0], q.block[1]);
  assert.equal(areaAt(c.x, c.z).name, q.name);
  const pc = blockCenter(PARK.i0, PARK.j0);
  assert.equal(areaAt(pc.x, pc.z).name, PARK.name);
  assert.equal(areaAt(-450, 0).name, 'West Side');
  assert.equal(areaAt(0, WORLD_HALF + 100).name, 'The river');
});

test('screen message and rooftop billboard are cleaned and saved', () => {
  const { db, a: u } = fresh();
  const a = u.id;
  const bid = E.claimPlot(db, a, std()[0].id, T0).id;
  E.updateBuilding(db, a, bid, { screen: 'custom', screenMsg: { title: 'x'.repeat(99), text: 'Hello', bg: 'red', fg: '#ABCDEF' },
    roofSign: { on: true, text: 'Big sign', sub: 'line', bg: '#000000', fg: 'nope', logo: false, extra: 1 } }, Date.now());
  const b = db.buildings[bid];
  assert.equal(b.screen, 'custom');
  assert.equal(b.screenMsg.title.length, 40);
  assert.equal(b.screenMsg.bg, '#111111');
  assert.equal(b.screenMsg.fg, '#abcdef');
  assert.deepEqual(b.roofSign, { on: true, text: 'Big sign', sub: 'line', bg: '#000000', fg: '#ffffff', logo: false });
  const pub = E.publicBuilding(db, bid, null, Date.now());
  assert.equal(pub.roofSign.text, 'Big sign');
  E.updateBuilding(db, a, bid, { roofSign: { on: false, text: 'kept' } }, Date.now());
  assert.equal(E.publicBuilding(db, bid, null, Date.now()).roofSign, null);
  assert.equal(E.publicBuilding(db, bid, a, Date.now()).roofSign.text, 'kept'); // the owner still sees the draft
});

test('walking into Business City HQ stamps the passport once', () => {
  const { db, a: u } = fresh();
  const a = u.id;
  const r1 = E.stampLandmark(db, a, 'hq', Date.now());
  assert.equal(r1.stamps.length, 1);
  assert.equal(E.stampLandmark(db, a, 'hq', Date.now()).stamps.length, 0);
  assert.equal(E.stampLandmark(db, a, 'not-real', Date.now()).stamps.length, 0);
  const pp = E.passport(db, a);
  assert.ok(pp.stamps.some((s) => s.id === 'l:hq' && s.done && s.label === 'Business City HQ'));
  assert.ok(!pp.stamps.some((s) => s.id.startsWith('a:')), 'no anchor stamps any more');
});

test('one free plot per founder; second needs payment', () => {
  const { db, a } = fresh();
  const [p1, p2] = std();
  E.claimPlot(db, a.id, p1.id, T0);
  assert.throws(() => E.claimPlot(db, a.id, p2.id, T0), /one free plot/);
  assert.throws(() => E.claimPlot(db, a.id, p1.id, T0), /already owns/);
});

test('floors: 2 free, more only after purchase, purchases expire', () => {
  const { db, a } = fresh();
  const b = E.claimPlot(db, a.id, std()[0].id, T0);
  E.updateBuilding(db, a.id, b.id, { floors: FREE_FLOORS }, T0);
  assert.throws(() => E.updateBuilding(db, a.id, b.id, { floors: 3 }, T0), /allows 2 floors/);
  E.applyPurchase(db, a.id, 'floors3', b.id, T0);
  E.updateBuilding(db, a.id, b.id, { floors: 5 }, T0);
  assert.equal(E.allowedFloors(db, b, T0 + 31 * DAY), 2);
});

test('only the owner can edit; input is sanitised', () => {
  const { db, a, v } = fresh();
  const b = E.claimPlot(db, a.id, std()[0].id, T0);
  assert.throws(() => E.updateBuilding(db, v.id, b.id, { name: 'x' }, T0), /Only the owner/);
  E.updateBuilding(db, a.id, b.id, { name: '  <b>Hi</b>\u0000 ', website: 'javascript:alert(1)', primary: 'red' }, T0);
  assert.equal(b.name, '<b>Hi</b>'); // stored as text; the UI escapes it
  assert.equal(b.website, '');
  assert.match(b.primary, /^#[0-9a-f]{6}$/);
  assert.throws(() => E.updateBuilding(db, a.id, b.id, { logo: 'data:image/svg+xml;base64,AAA' }, T0), /PNG, JPEG or WebP/);
  assert.throws(() => E.updateBuilding(db, a.id, b.id, { ownerId: v.id }, T0), /Unknown field/);
});

test('quests: visiting 5 HQs pays once; own HQ does not count', () => {
  const db = seedDemo(T0);
  const u = E.createUser(db, { name: 'Visitor', now: T0 });
  const bids = Object.keys(db.buildings).slice(0, 6);
  let paid = 0;
  for (const bid of bids) for (const q of E.recordVisit(db, u.id, bid, T0).completed) paid += q.coins;
  assert.equal(paid, 50);
  assert.equal(E.questStatus(db, u.id, T0).find((q) => q.id === 'explore5').done, true);
});

test('streak grows daily, a freeze covers one missed day, then resets', () => {
  const { db, a } = fresh();
  E.touch(db, a.id, T0); E.touch(db, a.id, T0 + DAY);
  assert.equal(db.users[a.id].streak.count, 2);
  const r = E.touch(db, a.id, T0 + 3 * DAY); // missed one day
  assert.equal(r.usedFreeze, true); assert.equal(db.users[a.id].streak.count, 3);
  E.touch(db, a.id, T0 + 6 * DAY);
  assert.equal(db.users[a.id].streak.count, 1);
});

test('reviews: one per person, not on own HQ, need real text', () => {
  const { db, a, v } = fresh();
  const b = E.claimPlot(db, a.id, std()[0].id, T0);
  assert.throws(() => E.addReview(db, a.id, b.id, { rating: 5, text: 'my own place is great' }, T0), /own/);
  assert.throws(() => E.addReview(db, v.id, b.id, { rating: 5, text: 'ok' }, T0), /10 characters/);
  E.addReview(db, v.id, b.id, { rating: 4, text: 'Solid product, fast support.' }, T0);
  assert.throws(() => E.addReview(db, v.id, b.id, { rating: 5, text: 'Second review attempt here' }, T0), /already/);
});

test('perk redemption costs coins once and reveals the code', () => {
  const { db, a, v } = fresh();
  const b = E.claimPlot(db, a.id, std()[0].id, T0);
  E.updateBuilding(db, a.id, b.id, { name: 'Shop', perk: { text: '10% off', code: 'CITY10', cost: 20 } }, T0);
  assert.equal(E.publicBuilding(db, b.id, v.id, T0).perk.code, null);
  assert.throws(() => E.redeemPerk(db, v.id, b.id, T0), /more coins/);
  db.users[v.id].coins = 30;
  assert.equal(E.redeemPerk(db, v.id, b.id, T0).code, 'CITY10');
  assert.equal(db.users[v.id].coins, 10);
  E.redeemPerk(db, v.id, b.id, T0);
  assert.equal(db.users[v.id].coins, 10);
});

test('marketplace: listing sets For Sale, inquiries are gated', () => {
  const { db, a, v } = fresh();
  const b = E.claimPlot(db, a.id, std()[0].id, T0);
  assert.throws(() => E.updateBuilding(db, a.id, b.id, { status: 'forsale' }, T0), /Auction House/);
  E.updateBuilding(db, a.id, b.id, { name: 'SellCo' }, T0);
  const l = E.createListing(db, a.id, b.id, { asking: 500000, mrr: 20000 }, T0);
  assert.equal(b.status, 'forsale');
  assert.throws(() => E.inquire(db, v.id, l.id, 'hi', T0), /20\+/);
  E.inquire(db, v.id, l.id, 'I run a small fund and would like to see churn data.', T0);
  assert.equal(E.analytics(db, a.id, b.id, T0).inquiries.length, 1);
});

test('pitch: one vote per person per week, not for yourself', () => {
  const { db, a, v } = fresh();
  const b = E.claimPlot(db, a.id, std()[0].id, T0);
  E.updateBuilding(db, a.id, b.id, { name: 'PitchCo' }, T0);
  const p = E.applyPitch(db, a.id, b.id, { title: 'We fix X' }, T0);
  assert.throws(() => E.votePitch(db, a.id, p.id, T0), /yourself/);
  E.votePitch(db, v.id, p.id, T0);
  assert.throws(() => E.votePitch(db, v.id, p.id, T0), /already voted/);
});

test('inactive free plots warn at 60 days and are released at 90', () => {
  const { db, a } = fresh();
  const b = E.claimPlot(db, a.id, std()[0].id, T0);
  E.sweepInactive(db, T0 + 61 * DAY); assert.equal(b.status, 'dormant');
  E.sweepInactive(db, T0 + 91 * DAY); assert.equal(b.archived, true);
  assert.equal(Object.keys(db.plots).length, 0);
});

test('referrals: 3 founders who claim a plot unlock a bonus floor', () => {
  const { db, a } = fresh();
  const ps = std();
  for (let i = 0; i < 3; i++) { const f = E.createUser(db, { name: 'F' + i, ref: db.users[a.id].refCode, now: T0 }); E.claimPlot(db, f.id, ps[i + 1].id, T0); }
  assert.equal(db.users[a.id].bonusFloors, 1);
});

test('billboards sell out honestly at 4', () => {
  const db = seedDemo(T0);
  const owned = Object.values(db.buildings).slice(0, 5);
  for (let i = 0; i < 4; i++) E.applyPurchase(db, owned[i].ownerId, 'billboard', owned[i].id, T0);
  assert.throws(() => E.applyPurchase(db, owned[4].ownerId, 'billboard', owned[4].id, T0), /booked/);
});

test('building look: district preset on claim, validated custom fields', () => {
  const { db, a } = fresh();
  const plot = generatePlots().find((p) => p.district === 'F');
  const b = E.claimPlot(db, a.id, plot.id, T0);
  assert.equal(b.category, 'finance'); assert.equal(b.template, 'bank');
  E.updateBuilding(db, a.id, b.id, { facade: 'brick', windows: 'arched', ground: 'cafe', sign: 'blade', screen: 'own', trim: '#112233', glow: 'nope', roof: 'solar' }, T0);
  assert.deepEqual([b.facade, b.windows, b.ground, b.sign, b.screen, b.trim, b.glow, b.roof], ['brick', 'arched', 'cafe', 'blade', 'own', '#112233', '#ffd98a', 'solar']);
  E.updateBuilding(db, a.id, b.id, { facade: 'lava', ground: 'casino' }, T0);
  assert.equal(b.facade, 'brick'); assert.equal(b.ground, 'cafe');
  const s = E.publicCity(db, T0).buildings.find((x) => x.id === b.id);
  assert.equal(s.sign, 'blade');
});

test('screen ads: listed while active, extend instead of doubling, sell out at the slot limit', () => {
  const db = seedDemo(T0);
  const before = E.publicCity(db, T0).screenAds.length;
  const bs = Object.values(db.buildings).filter((b) => !db.screenAds.some((a) => a.bid === b.id));
  E.applyPurchase(db, bs[5].ownerId, 'screenAd', bs[5].id, T0, { text: 'Hello city' });
  const ads = E.publicCity(db, T0).screenAds;
  assert.equal(ads.length, before + 1);
  assert.ok(ads.some((x) => x.text === 'Hello city'));
  E.applyPurchase(db, bs[5].ownerId, 'screenAd', bs[5].id, T0);
  assert.equal(E.publicCity(db, T0).screenAds.length, before + 1);
  let i = 6; while (E.publicCity(db, T0).screenAds.length < 10) { E.applyPurchase(db, bs[i].ownerId, 'screenAd', bs[i].id, T0); i++; }
  assert.throws(() => E.canPurchase(db, bs[i].ownerId, 'screenAd', bs[i].id, T0), /booked/);
  assert.equal(E.publicCity(db, T0 + 30 * DAY).screenAds.length, 0);
});

test('migrate fills look fields on old saves', () => {
  const db = E.emptyDB(); db.v = 1; delete db.screenAds;
  db.buildings.x = { id: 'x', district: 'G', template: 'retro' };
  E.migrate(db);
  assert.equal(db.v, 2); assert.deepEqual(db.screenAds, []);
  assert.equal(db.buildings.x.category, 'gaming'); assert.equal(db.buildings.x.facade, 'concrete'); assert.equal(db.buildings.x.screen, 'network');
});

// ---------- Visitor traffic engine ----------
const openHQ = (db, uid, district = 'D') => {
  const b = E.claimPlot(db, uid, generatePlots().find((p) => p.district === district && !db.plots[p.id]).id, T0);
  E.updateBuilding(db, uid, b.id, { name: 'Test HQ', tagline: 'x' }, T0);
  return b;
};

test('city deals unlock only after walking in; free deals sort first', () => {
  const { db, a, v } = fresh();
  const b = openHQ(db, a.id);
  E.updateBuilding(db, a.id, b.id, { deal: { title: '20% off', code: 'CITY20', free: false, days: 7 } }, T0);
  assert.equal(E.publicBuilding(db, b.id, v.id, T0).deal.code, null);
  assert.throws(() => E.claimDeal(db, v.id, b.id, T0), /Walk into/);
  E.recordVisit(db, v.id, b.id, T0);
  assert.equal(E.claimDeal(db, v.id, b.id, T0).code, 'CITY20');
  assert.equal(E.publicBuilding(db, b.id, v.id, T0).deal.code, 'CITY20');
  assert.equal(E.claimDeal(db, v.id, b.id, T0).already, true);
  const c = E.createUser(db, { name: 'Cara', now: T0 });
  const b2 = openHQ(db, c.id, 'S');
  E.updateBuilding(db, c.id, b2.id, { deal: { title: 'Free month', code: 'FREE', free: true } }, T0);
  assert.equal(E.deals(db, v.id, T0)[0].bid, b2.id);
  assert.equal(E.deals(db, v.id, T0 + 30 * DAY).length, 0, 'deals expire');
  assert.equal(E.analytics(db, a.id, b.id, T0).dealsClaimed, 1);
});

test('coin drops: same crates for everyone each day, once per HQ, sponsored drop SKU', () => {
  const db = seedDemo(T0);
  const v = E.createUser(db, { name: 'Vik', now: T0 });
  const drops = E.dailyDrops(db, T0);
  assert.equal(drops.length, 6);
  assert.deepEqual(E.dailyDrops(db, T0 + 1000).map((x) => x.bid), drops.map((x) => x.bid));
  const r = E.collectDrop(db, v.id, drops[0].bid, T0);
  assert.equal(r.reward, 15); assert.equal(v.coins, 15);
  assert.equal(E.collectDrop(db, v.id, drops[0].bid, T0).already, true);
  assert.equal(v.coins, 15);
  const notDrop = Object.values(db.buildings).find((b) => !drops.some((d) => d.bid === b.id));
  assert.throws(() => E.collectDrop(db, v.id, notDrop.id, T0), /no crate/);
  E.applyPurchase(db, notDrop.ownerId, 'drop', notDrop.id, T0);
  assert.ok(E.dailyDrops(db, T0 + DAY).some((d) => d.bid === notDrop.id && d.sponsored));
  E.collectDrop(db, v.id, drops[1].bid, T0); E.collectDrop(db, v.id, drops[2].bid, T0);
  assert.ok(E.questStatus(db, v.id, T0).find((q) => q.id === 'drops3').done);
});

test('passport: stamps across districts, landmarks, rings and HQs make a Citizen once', () => {
  const db = seedDemo(T0);
  const v = E.createUser(db, { name: 'Vik', now: T0 });
  for (const d of ['A', 'F', 'S', 'D', 'G', 'C', 'V', 'X']) E.recordDistrict(db, v.id, d, T0);
  for (const l of ['hq', 'stadium', 'auction', 'cityhall', 'metro']) E.stampLandmark(db, v.id, l, T0);
  const bs = Object.values(db.buildings).slice(0, 10);
  bs.forEach((b) => E.recordVisit(db, v.id, b.id, T0));
  assert.equal(E.passport(db, v.id).citizen, false);
  const coins = v.coins;
  const r = E.recordRace(db, v.id, 61000, T0);
  assert.ok(r.stamps.some((s) => /Citizen/.test(s)));
  assert.equal(v.coins, coins + 200 + 40);
  assert.equal(E.passport(db, v.id).citizen, true);
  E.recordRace(db, v.id, 59000, T0);
  assert.equal(v.coins, coins + 240, 'citizen bonus and weekly quest are paid once');
});

test('sky rings: impossible times rejected, weekly best and rank', () => {
  const { db, a, v } = fresh();
  assert.throws(() => E.recordRace(db, a.id, 3000, T0), /not possible/);
  E.recordRace(db, a.id, 70000, T0);
  const r = E.recordRace(db, v.id, 65000, T0);
  assert.equal(r.rank, 1);
  assert.equal(E.recordRace(db, a.id, 80000, T0).best, 70000, 'slower lap does not replace the best');
  assert.deepEqual(E.raceBoard(db, T0).map((x) => x.name), ['Vik', 'Asha']);
  assert.equal(E.raceBoard(db, T0 + 8 * DAY).length, 0, 'board resets weekly');
});

test('crowd pullers: link newcomers get a welcome gift, top 3 get featured once a week', () => {
  const { db, a } = fresh();
  const b = openHQ(db, a.id);
  const n = E.createUser(db, { name: 'Newbie', via: b.id, now: T0 });
  assert.equal(n.coins, 25);
  E.recordArrival(db, null, b.id, T0);
  E.recordArrival(db, a.id, b.id, T0); // the owner does not count
  assert.deepEqual(E.crowdBoard(db, T0).top[0], { bid: b.id, name: 'Test HQ', district: 'D', arrivals: 1, signups: 1, score: 6 });
  const later = T0 + 7 * DAY;
  const w = E.settleWeek(db, later);
  assert.equal(w[0].bid, b.id);
  assert.ok(E.publicCity(db, later).buildings.find((x) => x.id === b.id).featured);
  assert.equal(E.settleWeek(db, later), null, 'settles once');
  assert.equal(E.createUser(db, { name: 'Odd', via: 'nope', now: T0 }).coins, 0);
});

test('jobs board lists open roles across the city', () => {
  const db = seedDemo(T0);
  const jobs = E.jobsBoard(db, T0);
  assert.ok(jobs.length >= 2);
  assert.ok(jobs.some((j) => j.title === 'Platform Engineer' && j.name === 'ShipFast'));
});

// ---------- Plot phases and the waitlist ----------
test('later phases: 48 more plots on the ring columns, locked until the owner opens them', () => {
  const all = generatePlots();
  assert.equal(all.length, 192);
  const p2 = all.filter((p) => p.phase === 2), p3 = all.filter((p) => p.phase === 3);
  assert.equal(p2.length, 24); assert.equal(p3.length, 24);
  assert.ok(p2.every((p) => p.i === -1 && p.j >= 0 && p.j < CITY.N && p.tier === 'standard' && p.district));
  assert.ok(p3.every((p) => p.i === CITY.N && p.j >= 0 && p.j < CITY.N));
  assert.equal(new Set(all.map((p) => p.id)).size, 192);
  const { db, a } = fresh();
  assert.throws(() => E.claimPlot(db, a.id, p2[0].id, T0), (e) => e.code === 'locked');
  const c = E.publicCity(db, T0);
  assert.equal(c.counts.total, 144); assert.equal(c.counts.available, 144); assert.equal(c.counts.upcoming, 48);
  assert.equal(c.phase.open, 1); assert.equal(c.phase.next.name, 'West Side Row');
});

test('waitlist: join once, priority for the first hours after a phase opens, then everyone', () => {
  const { db, a, v } = fresh();
  const w = E.createUser(db, { name: 'Wren', now: T0 });
  const r1 = E.joinWaitlist(db, a.id, { district: 'A', note: 'AI tools' }, T0);
  assert.equal(r1.position, 1); assert.equal(r1.phase, 2);
  E.joinWaitlist(db, a.id, {}, T0 + 1); // joining again keeps the place
  assert.equal(E.joinWaitlist(db, w.id, {}, T0 + 2).position, 2);
  assert.equal(E.publicUser(db, a.id).waitlist.position, 1);
  assert.throws(() => E.openPhase(db, 3, T0), (e) => e.code === 'bad_phase');
  const o = E.openPhase(db, 2, T0 + DAY);
  assert.equal(o.plots, 24); assert.equal(o.notified, 2);
  assert.match(db.users[a.id].notes[0].text, /West Side Row is open/);
  const west = generatePlots().filter((p) => p.phase === 2);
  // v is not on the list: wait for the priority window
  assert.throws(() => E.claimPlot(db, v.id, west[0].id, T0 + DAY + 1000), (e) => e.code === 'priority');
  const b = E.claimPlot(db, a.id, west[0].id, T0 + DAY + 1000);
  assert.ok(b.id);
  assert.equal(E.publicUser(db, a.id).waitlist, null, 'a claimed plot takes you off the list');
  E.claimPlot(db, v.id, west[1].id, T0 + DAY + WAITLIST.priorityHours * 3600000 + 1);
  assert.equal(E.publicCity(db, T0 + 2 * DAY).counts.total, 168);
  // someone who joins after the phase opened gets no priority for it
  E.leaveWaitlist(db, w.id);
  assert.equal(E.publicUser(db, w.id).waitlist, null);
});

// ---------- Construction ----------
test('a new HQ, a new style or new floors build for 15 to 30 seconds', () => {
  const { db, a } = fresh();
  const b = E.claimPlot(db, a.id, std()[0].id, T0);
  let s = E.publicCity(db, T0 + 1000).buildings[0];
  assert.ok(s.build && s.build.left > 0 && s.build.ms >= CONSTRUCTION.base && s.build.ms <= CONSTRUCTION.max);
  assert.equal(E.publicCity(db, T0 + CONSTRUCTION.max + 1).buildings[0].build, null, 'done after the build time');
  const t1 = T0 + 60000;
  E.updateBuilding(db, a.id, b.id, { name: 'Asha Labs', primary: '#123456' }, t1);
  assert.equal(E.publicCity(db, t1 + 10).buildings[0].build, null, 'colours and names do not rebuild');
  E.updateBuilding(db, a.id, b.id, { floors: 2 }, t1);
  s = E.publicCity(db, t1 + 10).buildings[0];
  assert.ok(s.build && s.build.ms === CONSTRUCTION.base + CONSTRUCTION.perFloor);
  const other = TEMPLATES.find((t) => t.id !== b.template);
  E.updateBuilding(db, a.id, b.id, { template: other.id }, t1 + 60000);
  assert.ok(E.publicCity(db, t1 + 60010).buildings[0].build.ms <= CONSTRUCTION.max);
});

test('starter templates use only real styles and options', () => {
  const { db, a } = fresh();
  const b = E.claimPlot(db, a.id, std()[0].id, T0);
  for (const st of STARTERS) {
    const out = E.updateBuilding(db, a.id, b.id, { ...st.look }, T0 + 1);
    for (const [k, v] of Object.entries(st.look)) assert.equal(out[k], v, `${st.id}.${k}`);
  }
});

// ---------- Resident HQs ----------
test('resident HQs: built ready on their plots, kept out of the founder count, claimable by the owner', () => {
  const db = E.ensureResidents(E.emptyDB(), T0);
  E.ensureResidents(db, T0 + 1); // idempotent
  const res = Object.values(db.buildings).filter((b) => b.resident);
  assert.equal(res.length, RESIDENTS.length);
  for (const r of RESIDENTS) {
    const b = res.find((x) => x.resident === r.key);
    assert.equal(b.plotId, r.plot); assert.equal(b.name, r.name); assert.equal(b.floors, r.floors);
    assert.ok(plotById(r.plot).tier === 'prime' && plotById(r.plot).facing === -1, 'faces Business City HQ');
    assert.ok(E.allowedFloors(db, b, T0) >= r.floors);
  }
  const c = E.publicCity(db, T0);
  assert.equal(c.counts.founders, 0); assert.equal(c.counts.taken, RESIDENTS.length);
  assert.equal(c.buildings.find((b) => b.resident === 'listiq').build, null, 'no construction for residents');
  assert.ok(res.find((b) => b.resident === 'listiq').logo.startsWith('data:image/webp'));
  assert.equal(E.sweepInactive(db, T0 + 400 * DAY).length, 0, 'never released for inactivity');
  const owner = E.createUser(db, { name: 'Owner', email: 'owner@example.com', now: T0 });
  assert.equal(E.claimResidents(db, owner.id), RESIDENTS.length);
  assert.equal(E.claimResidents(db, owner.id), 0);
  const lq = res.find((b) => b.resident === 'listiq');
  assert.equal(lq.ownerId, owner.id);
  E.updateBuilding(db, owner.id, lq.id, { tagline: 'New line' }, T0 + 2);
  assert.ok(E.publicUser(db, owner.id).buildingIds.includes(lq.id));
  // the owner can still claim a free plot of their own
  assert.ok(E.claimPlot(db, owner.id, std()[5].id, T0 + 3));
});

// ---------- Vehicle looks ----------
test('vehicle looks: free ones equip, earned ones cost coins, paid ones need a purchase', () => {
  const { db, a } = fresh();
  const free = COSMETICS.find((c) => c.cost === 0 && c.kind === 'car');
  assert.equal(E.equipCosmetic(db, a.id, free.id).equip.car, free.id);
  const earned = COSMETICS.find((c) => c.coins);
  assert.throws(() => E.unlockCosmetic(db, a.id, earned.id), (e) => e.code === 'coins');
  db.users[a.id].coins = earned.coins + 5;
  const r = E.unlockCosmetic(db, a.id, earned.id);
  assert.equal(r.coins, 5); assert.equal(r.equip[earned.kind], earned.id);
  const paid = COSMETICS.find((c) => c.sku);
  assert.throws(() => E.unlockCosmetic(db, a.id, paid.id), (e) => e.code === 'paid');
  assert.throws(() => E.equipCosmetic(db, a.id, paid.id), (e) => e.code === 'locked');
  assert.throws(() => E.canPurchase(db, a.id, 'skinJet', paid.kind === 'jet' ? 'car-red' : paid.id, T0), (e) => e.code === 'not_found');
  E.applyPurchase(db, a.id, paid.sku, paid.id, T0, { provider: 'demo' });
  assert.ok(E.publicUser(db, a.id).cosmetics.includes(paid.id));
  assert.throws(() => E.canPurchase(db, a.id, paid.sku, paid.id, T0), (e) => e.code === 'owned');
});

test('street and courier courses: weekly boards, courier coins capped per day', () => {
  const { db, a, v } = fresh();
  assert.throws(() => E.recordRace(db, a.id, 1000, T0, 'street'), (e) => e.code === 'bad_time');
  assert.throws(() => E.recordRace(db, a.id, 40000, T0, 'nope'), (e) => e.code === 'bad_course');
  E.recordRace(db, a.id, 60000, T0, 'street');
  E.recordRace(db, v.id, 50000, T0, 'street');
  assert.deepEqual(E.raceBoard(db, T0, 'street').map((r) => r.name), ['Vik', 'Asha']);
  let coins = 0;
  for (let k = 0; k < 7; k++) coins += E.recordRace(db, a.id, 30000 + k, T0, 'courier').coins;
  assert.equal(coins, 5 * 20);
  assert.equal(E.raceBoard(db, T0).length, 0, 'the Sky Rings board is separate');
});
