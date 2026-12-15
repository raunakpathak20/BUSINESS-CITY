// Business City: the rules engine.
// Pure functions over one plain `db` object. The browser demo keeps that object
// in localStorage and the server persists it on disk, so both run exactly the same rules.

import {
  generatePlots, plotById, DISTRICTS, FREE_FLOORS, MAX_FLOORS, SKUS, TEMPLATES, ROOFS,
  STATUSES, QUESTS, STREAK_COINS, STREAK_FREEZES_PER_WEEK, FOUNDER_STEPS, LIMITS,
  REFERRALS_FOR_BONUS_FLOOR, INACTIVE_WARN_DAYS, INACTIVE_RELEASE_DAYS, GRAND_OPENING_HOURS,
  BILLBOARD_SPOTS, MARKETPLACE_FEE_PCT, FACADES, WINDOWS, GROUNDS, SCREENS, SIGNS, CATEGORIES,
  DISTRICT_CATEGORY, SCREEN_AD_SLOTS, templateById, DROPS, PASSPORT, CROWD, RACE, LANDMARKS,
  PHASES, WAITLIST, openPlots, RESIDENTS, buildTime, COSMETICS, cosmeticById, COURSES,
} from './config.js';
import { RESIDENT_LOGOS } from './residentLogos.js';

import { productIndex, dailyTrail } from './discovery.js';

export class AppError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}
const fail = (code, msg, status) => { throw new AppError(code, msg, status); };

const DAY = 86400000;
export const dayKey = (t) => new Date(t).toISOString().slice(0, 10); // UTC day; the same on server and client
export const weekKey = (t) => {
  const d = new Date(t); const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return dayKey(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
};

// Bring an older save up to the current shape. Safe to run on every load.
export function migrate(db) {
  if (!db || typeof db !== 'object') return emptyDB();
  db.screenAds ||= [];
  db.reports ||= [];
  db.dealClaims ||= {}; db.crowd ||= {}; db.crowdSettled ||= {}; db.races ||= {};
  db.phase ||= 1; db.phaseAt ||= 0; db.waitlist ||= []; db.courses ||= {};
  for (const b of Object.values(db.buildings || {})) {
    if (!('deal' in b)) b.deal = null;
    const cat = CATEGORIES.find((c) => c.id === (b.category || DISTRICT_CATEGORY[b.district])) || CATEGORIES[0];
    const t = templateById(b.template);
    b.category ||= cat.id;
    b.facade ||= t.facade; b.windows ||= t.windows;
    b.ground ||= cat.ground; b.screen ||= 'network'; b.sign ||= 'fascia';
    uniqueProductIds(db, b.products || []);
    b.trim ||= '#2b2b2b'; b.glow ||= '#ffd98a';
  }
  db.v = 2;
  return db;
}

export function emptyDB() {
  return {
    v: 2, seq: 1, screenAds: [],
    users: {}, plots: {}, buildings: {}, reviews: [], stats: {}, userDays: {}, userWeeks: {},
    listings: {}, inquiries: [], pitches: {}, votes: {}, feed: [], billboards: {}, purchases: [],
    redemptions: {}, reports: [], demo: false,
    dealClaims: {}, crowd: {}, crowdSettled: {}, races: {},
    phase: 1, phaseAt: 0, waitlist: [], courses: {},
  };
}

const newId = (db, p) => p + (db.seq++).toString(36) + Math.random().toString(36).slice(2, 7);

// Share links and device bookmarks need stable identifiers within each HQ.
// Keep existing keys, repairing ambiguous or malformed ones just once.
function uniqueProductIds(db, products) {
  const seen = new Set();
  for (const p of products) {
    if (typeof p.id !== 'string' || !/^[a-zA-Z0-9_-]{1,20}$/.test(p.id) || seen.has(p.id)) {
      do { p.id = newId(db, 'pr'); } while (seen.has(p.id));
    }
    seen.add(p.id);
  }
}

// Sanitisers. Every value that comes from a user passes through these.
const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const txt = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, max) : '');
const color = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
export function url(v) {
  const s = str(v, LIMITS.url);
  if (!s) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch { return ''; }
}
function image(v) {
  if (v === null || v === '') return null;
  if (typeof v !== 'string') return undefined;
  if (/^\/media\/[a-f0-9]{32}\.(png|jpg|webp)$/.test(v)) return v; // stored by the server (server/media.js)
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) fail('bad_image', 'Images must be PNG, JPEG or WebP.');
  if (v.length > LIMITS.image) fail('image_too_big', 'That image is too large. Use one under about 250 KB.');
  return v;
}
const money = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n < 1e12 ? n : 0; };

function user(db, uid) {
  const u = db.users[uid];
  if (!u) fail('auth', 'Please sign in first.', 401);
  return u;
}
function building(db, bid) {
  const b = db.buildings[bid];
  if (!b || b.archived) fail('not_found', 'That building does not exist.', 404);
  return b;
}
function owned(db, uid, bid) {
  const b = building(db, bid);
  if (b.ownerId !== uid) fail('forbidden', 'Only the owner can change this HQ.', 403);
  return b;
}
function pushFeed(db, type, text, bid, now) {
  db.feed.unshift({ id: newId(db, 'f'), type, text, bid: bid || null, at: now });
  if (db.feed.length > 300) db.feed.length = 300;
}

// ---------- Users ----------
export function createUser(db, { name, email = '', ref = '', via = '', now }) {
  const n = str(name, 32);
  if (n.length < 2) fail('bad_name', 'Pick a display name with at least 2 characters.');
  const id = newId(db, 'u');
  const code = (n.replace(/[^a-z0-9]/gi, '').slice(0, 6) || 'city').toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
  const referrer = ref ? Object.values(db.users).find((x) => x.refCode === ref) : null;
  db.users[id] = {
    id, name: n, email: str(email, 120).toLowerCase(), createdAt: now, lastActive: now,
    coins: 0, streak: { count: 0, last: '', freezes: STREAK_FREEZES_PER_WEEK, freezeWeek: weekKey(now) },
    plots: [], refCode: code, referredBy: referrer ? referrer.id : null, refQualified: 0, bonusFloors: 0,
    avatar: { body: '#2f6bff', head: '#f1c27d' }, shared: false,
    passport: { d: [], l: [], hq: [], rings: false, citizen: false }, via: null,
  };
  // Crowd Pullers: a newcomer who arrived through an HQ's link gets a welcome gift and the HQ gets credit.
  const vb = typeof via === 'string' && db.buildings[via] && !db.buildings[via].archived ? db.buildings[via] : null;
  if (vb) {
    db.users[id].via = vb.id;
    db.users[id].coins += CROWD.welcomeCoins;
    crowdEntry(db, vb.id, now).signups += 1;
  }
  return db.users[id];
}

export function publicUser(db, uid) {
  const u = db.users[uid];
  if (!u) return null;
  return {
    id: u.id, name: u.name, coins: u.coins, streak: u.streak, plots: u.plots.slice(), refCode: u.refCode,
    refQualified: u.refQualified, bonusFloors: u.bonusFloors, avatar: u.avatar, createdAt: u.createdAt,
    buildingIds: Object.values(db.buildings).filter((b) => b.ownerId === uid && !b.archived).map((b) => b.id),
    cosmetics: COSMETICS.filter((c) => c.cost === 0 || (u.cosmetics || []).includes(c.id)).map((c) => c.id),
    equip: { ...(u.equip || {}) },
    notes: (u.notes || []).slice(-5),
    waitlist: waitlistStatus(db, uid),
  };
}

export function setAvatar(db, uid, { body, head }) {
  const u = user(db, uid);
  u.avatar = { body: color(body, u.avatar.body), head: color(head, u.avatar.head) };
  return u.avatar;
}

// Daily check-in: streak and coins. One free freeze per week protects a streak from a
// single missed day. Loss aversion motivates the user without punishing them harshly.
export function touch(db, uid, now) {
  const u = user(db, uid);
  u.lastActive = now;
  for (const b of Object.values(db.buildings)) if (b.ownerId === uid) { b.lastActive = now; if (b.status === 'dormant') b.status = 'open'; }
  const today = dayKey(now);
  const wk = weekKey(now);
  if (u.streak.freezeWeek !== wk) { u.streak.freezes = STREAK_FREEZES_PER_WEEK; u.streak.freezeWeek = wk; }
  if (u.streak.last === today) return { reward: 0, streak: u.streak.count };
  const yesterday = dayKey(now - DAY), twoAgo = dayKey(now - 2 * DAY);
  let usedFreeze = false;
  if (u.streak.last === yesterday) u.streak.count += 1;
  else if (u.streak.last === twoAgo && u.streak.freezes > 0) { u.streak.freezes -= 1; u.streak.count += 1; usedFreeze = true; }
  else u.streak.count = 1;
  u.streak.last = today;
  const reward = STREAK_COINS(u.streak.count);
  u.coins += reward;
  return { reward, streak: u.streak.count, usedFreeze };
}

// ---------- Plots and buildings ----------
function defaultBuilding(db, uid, plot, now) {
  // A fresh plot starts with the look that fits its district, so the street reads well before anyone edits it.
  const cat = CATEGORIES.find((c) => c.id === DISTRICT_CATEGORY[plot.district]) || CATEGORIES[0];
  const t = templateById(cat.style);
  const id = newId(db, 'b');
  return {
    id, plotId: plot.id, ownerId: uid, district: plot.district,
    name: '', tagline: '', template: t.id, primary: cat.primary, accent: cat.accent, floors: 1, roof: cat.roof,
    category: cat.id, facade: t.facade, windows: t.windows, ground: cat.ground, screen: 'network', sign: 'fascia',
    trim: '#2b2b2b', glow: '#ffd98a',
    status: 'open', website: '', logo: null, story: '',
    board: { headline: 'Welcome to our HQ', announcement: '', metrics: [] },
    products: [], team: [], jobs: [], perk: null, deal: null,
    ent: { floors: [], pro: 0, featured: 0, drop: 0 }, verified: false, verifyToken: Math.random().toString(36).slice(2, 12),
    createdAt: now, updatedAt: now, openedAt: 0, lastActive: now, archived: false, demo: false, shareCount: 0,
  };
}

export function claimPlot(db, uid, plotId, now) {
  const u = user(db, uid);
  const plot = plotById(plotId);
  if (!plot) fail('not_found', 'That plot does not exist.', 404);
  if (db.plots[plotId]) fail('taken', 'Someone already owns this plot. Pick another one.', 409);
  checkPhase(db, uid, plot, now);
  const hasFree = Object.values(db.plots).some((p) => p.ownerId === uid && p.kind === 'free');
  if (hasFree) fail('one_free', 'Each founder gets one free plot. Extra plots are paid.', 402);
  return assignPlot(db, u, plot, 'free', 0, now);
}

// Plots of a phase that is not open yet cannot be claimed; for the first hours after a phase
// opens, people who joined the waitlist before it opened go first.
function checkPhase(db, uid, plot, now) {
  const open = db.phase || 1;
  if (plot.phase > open) fail('locked', `This plot opens with ${PHASES[plot.phase - 1].name}. Join the waitlist and you will get first pick.`, 409);
  if (plot.phase > 1 && plot.phase === open && now < (db.phaseAt || 0) + WAITLIST.priorityHours * 3600000) {
    const w = (db.waitlist || []).find((x) => x.uid === uid);
    if (!w || w.at > db.phaseAt) fail('priority', `${PHASES[plot.phase - 1].name} opened to the waitlist first. It opens to everyone ${WAITLIST.priorityHours} hours after launch.`, 409);
  }
}

function assignPlot(db, u, plot, kind, paidUntil, now) {
  const b = defaultBuilding(db, u.id, plot, now);
  b.build = { at: now, ms: buildTime(1) };
  db.waitlist = (db.waitlist || []).filter((w) => w.uid !== u.id || w.at > now);
  db.buildings[b.id] = b;
  db.plots[plot.id] = { ownerId: u.id, buildingId: b.id, kind, paidUntil, at: now };
  u.plots.push(plot.id);
  // Referral: the referrer gets credit once the invited founder claims a plot.
  if (kind === 'free' && u.referredBy && db.users[u.referredBy]) {
    const r = db.users[u.referredBy];
    r.refQualified += 1;
    if (r.refQualified % REFERRALS_FOR_BONUS_FLOOR === 0) r.bonusFloors += 1;
  }
  return b;
}

export function allowedFloors(db, b, now) {
  const paid = (b.ent.floors || []).filter((f) => f.until > now).reduce((s, f) => s + f.n, 0);
  const bonus = db.users[b.ownerId] ? db.users[b.ownerId].bonusFloors : 0;
  return Math.min(MAX_FLOORS, FREE_FLOORS + paid + bonus);
}

const BUILDING_FIELDS = ['name', 'tagline', 'template', 'primary', 'accent', 'floors', 'roof', 'status', 'website', 'logo', 'story', 'board', 'products', 'team', 'jobs', 'perk', 'deal',
  'category', 'facade', 'windows', 'ground', 'screen', 'sign', 'trim', 'glow', 'screenMsg', 'roofSign'];
// The owner's own message on their HQ screen, and the NYC-style billboard on their roof.
export function cleanScreenMsg(v) {
  const o = v && typeof v === 'object' ? v : {};
  return { title: str(o.title, LIMITS.screenTitle), text: str(o.text, LIMITS.screenText), bg: color(o.bg, '#111111'), fg: color(o.fg, '#ffffff') };
}
export function cleanRoofSign(v) {
  const o = v && typeof v === 'object' ? v : {};
  return { on: o.on === true, text: str(o.text, LIMITS.roofText), sub: str(o.sub, LIMITS.roofSub), bg: color(o.bg, '#111111'), fg: color(o.fg, '#ffffff'), logo: o.logo !== false };
}
const inList = (list, v) => list.some((x) => x.id === v);

export function updateBuilding(db, uid, bid, patch, now) {
  const b = owned(db, uid, bid);
  if (!patch || typeof patch !== 'object') fail('bad_input', 'Nothing to save.');
  for (const k of Object.keys(patch)) if (!BUILDING_FIELDS.includes(k)) fail('bad_field', `Unknown field: ${k}`);
  if ('name' in patch) b.name = str(patch.name, LIMITS.name);
  if ('tagline' in patch) b.tagline = str(patch.tagline, LIMITS.tagline);
  const before = { template: b.template, floors: b.floors };
  if ('template' in patch && TEMPLATES.some((t) => t.id === patch.template)) b.template = patch.template;
  if ('primary' in patch) b.primary = color(patch.primary, b.primary);
  if ('accent' in patch) b.accent = color(patch.accent, b.accent);
  if ('roof' in patch && ROOFS.some((r) => r.id === patch.roof)) b.roof = patch.roof;
  if ('category' in patch && inList(CATEGORIES, patch.category)) b.category = patch.category;
  if ('facade' in patch && inList(FACADES, patch.facade)) b.facade = patch.facade;
  if ('windows' in patch && inList(WINDOWS, patch.windows)) b.windows = patch.windows;
  if ('ground' in patch && inList(GROUNDS, patch.ground)) b.ground = patch.ground;
  if ('screen' in patch && inList(SCREENS, patch.screen)) b.screen = patch.screen;
  if ('sign' in patch && inList(SIGNS, patch.sign)) b.sign = patch.sign;
  if ('trim' in patch) b.trim = color(patch.trim, b.trim || '#2b2b2b');
  if ('glow' in patch) b.glow = color(patch.glow, b.glow || '#ffd98a');
  if ('screenMsg' in patch) b.screenMsg = cleanScreenMsg(patch.screenMsg);
  if ('roofSign' in patch) b.roofSign = cleanRoofSign(patch.roofSign);
  if ('status' in patch) {
    if (!STATUSES[patch.status] || patch.status === 'dormant') fail('bad_status', 'Unknown status.');
    if (patch.status === 'forsale' && !Object.values(db.listings).some((l) => l.bid === bid && l.active)) fail('need_listing', 'Create a sale listing at the Auction House first.');
    b.status = patch.status;
  }
  if ('floors' in patch) {
    const n = Math.round(Number(patch.floors));
    if (!(n >= 1)) fail('bad_floors', 'Floors must be 1 or more.');
    const max = allowedFloors(db, b, now);
    if (n > max) fail('need_floors', `Your plan allows ${max} floors. Unlock more floors to go higher.`, 402);
    b.floors = n;
  }
  // A new style or new floors go up as a construction site for 15 to 30 seconds.
  if (b.template !== before.template || b.floors > before.floors) {
    const left = b.build ? b.build.at + b.build.ms - now : 0;
    b.build = { at: now, ms: Math.max(left, buildTime(b.template !== before.template ? b.floors - 1 : b.floors - before.floors)) };
  }
  if ('website' in patch) b.website = url(patch.website);
  if ('logo' in patch) { const img = image(patch.logo); if (img !== undefined) b.logo = img; }
  if ('story' in patch) b.story = txt(patch.story, LIMITS.story);
  if ('board' in patch && patch.board) {
    const bd = patch.board;
    b.board = {
      headline: str(bd.headline, 60) || 'Welcome to our HQ',
      announcement: str(bd.announcement, 140),
      metrics: Array.isArray(bd.metrics) ? bd.metrics.slice(0, LIMITS.metrics).map((m) => ({ label: str(m.label, 24), value: str(m.value, 16) })).filter((m) => m.label && m.value) : b.board.metrics,
    };
  }
  if ('products' in patch && Array.isArray(patch.products)) {
    if (patch.products.length > LIMITS.products) fail('too_many', `Up to ${LIMITS.products} products.`);
    b.products = patch.products.map((p) => ({
      id: str(p.id, 20) || newId(db, 'pr'), name: str(p.name, 50), desc: txt(p.desc, 240), price: str(p.price, 20),
      url: url(p.url), image: image(p.image) ?? null, badge: str(p.badge, 18), floor: Math.max(1, Math.min(MAX_FLOORS, Math.round(Number(p.floor) || 2))),
    })).filter((p) => p.name);
    uniqueProductIds(db, b.products);
  }
  if ('team' in patch && Array.isArray(patch.team)) b.team = patch.team.slice(0, LIMITS.team).map((t) => ({ name: str(t.name, 40), role: str(t.role, 40), url: url(t.url) })).filter((t) => t.name);
  if ('jobs' in patch && Array.isArray(patch.jobs)) b.jobs = patch.jobs.slice(0, LIMITS.jobs).map((j) => ({ title: str(j.title, 60), url: url(j.url), type: str(j.type, 20) })).filter((j) => j.title);
  if ('perk' in patch) {
    const p = patch.perk;
    b.perk = p && str(p.text, 80) ? { text: str(p.text, 80), code: str(p.code, 30), cost: Math.max(10, Math.min(500, Math.round(Number(p.cost) || 50))) } : null;
  }
  if ('deal' in patch) {
    // City Deals: an offer that unlocks only when a visitor walks into the HQ. Free offers are flagged,
    // because a zero price draws far more people than a small one (Shampanier, Mazar and Ariely 2007).
    const d = patch.deal;
    const days = Math.max(1, Math.min(90, Math.round(Number(d && d.days) || 14)));
    b.deal = d && str(d.title, 60) ? { title: str(d.title, 60), code: str(d.code, 30), free: !!d.free, until: now + days * DAY, days } : null;
  }
  b.updatedAt = now; b.lastActive = now;
  if (!b.openedAt && b.name) {
    b.openedAt = now;
    pushFeed(db, 'opening', `${b.name} opened its HQ in ${DISTRICTS[b.district].name}`, b.id, now);
  }
  return b;
}

export function markShared(db, uid, bid) {
  const b = owned(db, uid, bid);
  b.shareCount += 1;
  return b.shareCount;
}

// ---------- Public views ----------
function summary(db, b, now) {
  const s = scoreOf(db, b, now);
  return {
    id: b.id, plotId: b.plotId, district: b.district, name: b.name || 'Coming soon', tagline: b.tagline,
    template: b.template, primary: b.primary, accent: b.accent, floors: b.floors, roof: b.roof, status: b.status,
    category: b.category, facade: b.facade, windows: b.windows, ground: b.ground, screen: b.screen, sign: b.sign,
    trim: b.trim, glow: b.glow, screenMsg: b.screenMsg || null, roofSign: b.roofSign && b.roofSign.on ? b.roofSign : null,
    logo: b.logo, verified: b.verified, demo: b.demo, ownerId: b.ownerId,
    opening: b.openedAt && now - b.openedAt < GRAND_OPENING_HOURS * 3600000,
    featured: b.ent.featured > now, score: s.score, products: b.products.length, hiring: b.jobs.length > 0,
    rating: s.rating, reviews: s.reviews,
    deal: dealOn(b, now) ? { title: b.deal.title, free: b.deal.free } : null,
    build: buildLeft(b, now), resident: b.resident || null,
  };
}
// Construction still to go, as { left, ms } in milliseconds, or null once the HQ stands.
export function buildLeft(b, now) {
  if (!b.build) return null;
  const left = b.build.at + b.build.ms - now;
  return left > 0 ? { left, ms: b.build.ms } : null;
}
const dealOn = (b, now) => !!(b.deal && b.deal.until > now && b.name && !b.archived);

export function publicCity(db, now) {
  const plots = generatePlots();
  const buildings = Object.values(db.buildings).filter((b) => !b.archived).map((b) => summary(db, b, now));
  const ranked = buildings.filter((b) => b.name !== 'Coming soon').sort((a, b) => b.score - a.score);
  const crowns = {}; ranked.slice(0, 3).forEach((b, i) => { crowns[b.id] = i + 1; });
  buildings.forEach((b) => { b.crown = crowns[b.id] || 0; });
  const billboards = {};
  for (const s of BILLBOARD_SPOTS) {
    const bb = db.billboards[s.id];
    billboards[s.id] = bb && bb.until > now && db.buildings[bb.bid] ? { bid: bb.bid, text: bb.text, name: db.buildings[bb.bid].name } : null;
  }
  const screenAds = activeScreenAds(db, now);
  const drops = dailyDrops(db, now);
  const open = openPlots(db.phase || 1), openIds = new Set(open.map((p) => p.id));
  const taken = Object.keys(db.plots).filter((id) => openIds.has(id)).length;
  const next = PHASES[db.phase || 1] || null;
  return {
    plots: Object.fromEntries(Object.entries(db.plots).map(([k, v]) => [k, { buildingId: v.buildingId, kind: v.kind }])),
    buildings, billboards, screenAds, drops,
    catalog: productIndex(Object.values(db.buildings)),
    trail: { day: dayKey(now), stops: dailyTrail(buildings, now).map(b => b.id) },
    counts: { total: open.length, taken, available: open.length - taken, founders: Object.values(db.users).filter((u) => u.plots.length && !u.system).length, upcoming: plots.length - open.length },
    phase: {
      open: db.phase || 1, at: db.phaseAt || 0, priorityUntil: (db.phase || 1) > 1 ? (db.phaseAt || 0) + WAITLIST.priorityHours * 3600000 : 0,
      next: next ? { n: next.n, name: next.name, blurb: next.blurb } : null, waitlist: (db.waitlist || []).length,
    },
    demo: db.demo,
  };
}

// Paid ads on the city's LED screens. Every ad is labelled "Ad" on screen.
export function activeScreenAds(db, now) {
  return (db.screenAds || []).filter((a) => a.until > now && db.buildings[a.bid] && !db.buildings[a.bid].archived)
    .map((a) => { const b = db.buildings[a.bid]; return { bid: a.bid, name: b.name, text: a.text, primary: b.primary, accent: b.accent, logo: b.logo, until: a.until }; });
}

export function publicBuilding(db, bid, uid, now) {
  const b = building(db, bid);
  const s = scoreOf(db, b, now);
  const reviews = db.reviews.filter((r) => r.bid === bid).slice(-30).reverse();
  const listing = Object.values(db.listings).find((l) => l.bid === bid && l.active) || null;
  const isOwner = uid && b.ownerId === uid;
  const redeemed = uid ? db.redemptions[`${uid}:${bid}`] : null;
  return {
    ...summary(db, b, now),
    ...(isOwner ? { roofSign: b.roofSign || null } : {}), // the owner also sees a saved sign that is switched off
    tagline: b.tagline, website: b.website, story: b.story, board: b.board, products: b.products, team: b.team, jobs: b.jobs,
    perk: b.perk ? { text: b.perk.text, cost: b.perk.cost, code: isOwner || redeemed ? b.perk.code : null } : null,
    deal: dealOn(b, now) || (isOwner && b.deal) ? { title: b.deal.title, free: b.deal.free, until: b.deal.until, days: b.deal.days,
      code: isOwner || (uid && db.dealClaims[`${uid}:${bid}`]) ? b.deal.code : null } : null,
    reviews, rating: s.rating, reviewCount: s.reviews, listing: listing && publicListing(db, listing),
    ownerName: db.users[b.ownerId]?.name || 'Founder', isOwner: !!isOwner,
    allowedFloors: allowedFloors(db, b, now),
    ent: isOwner ? b.ent : undefined, verifyToken: isOwner ? b.verifyToken : undefined,
    openedAt: b.openedAt, updatedAt: b.updatedAt,
  };
}

// ---------- Visits, clicks, reviews (engagement) ----------
function dayBucket(db, bid, now) {
  const d = dayKey(now);
  db.stats[bid] ||= {};
  return (db.stats[bid][d] ||= { visits: 0, uniques: 0, clicks: 0, products: {} });
}
function uDay(db, uid, now) {
  const d = dayKey(now);
  db.userDays[uid] ||= {};
  const days = db.userDays[uid];
  for (const k of Object.keys(days)) if (k < dayKey(now - 7 * DAY)) delete days[k]; // keep a week of history
  return (days[d] ||= { visited: [], districts: [], clicks: 0, reviews: 0, done: [] });
}
function uWeek(db, uid, now) {
  const w = weekKey(now);
  db.userWeeks[uid] ||= {};
  return (db.userWeeks[uid][w] ||= { votes: 0, done: [] });
}

function settleQuests(db, uid, now) {
  const u = db.users[uid];
  const d = uDay(db, uid, now), w = uWeek(db, uid, now);
  const completed = [];
  for (const q of QUESTS) {
    const bag = q.period === 'day' ? d : w;
    const val = Array.isArray(bag[q.metric]) ? bag[q.metric].length : bag[q.metric] || 0;
    if (val >= q.target && !bag.done.includes(q.id)) { bag.done.push(q.id); u.coins += q.coins; completed.push({ id: q.id, label: q.label, coins: q.coins }); }
  }
  return completed;
}

export function questStatus(db, uid, now) {
  const d = uDay(db, uid, now), w = uWeek(db, uid, now);
  return QUESTS.map((q) => {
    const bag = q.period === 'day' ? d : w;
    const val = Array.isArray(bag[q.metric]) ? bag[q.metric].length : bag[q.metric] || 0;
    return { ...q, progress: Math.min(val, q.target), done: bag.done.includes(q.id) };
  });
}

export function recordVisit(db, uid, bid, now) {
  const b = building(db, bid);
  const st = dayBucket(db, bid, now);
  st.visits += 1;
  if (!uid) return { completed: [] };
  const d = uDay(db, uid, now);
  if (b.ownerId !== uid && !d.visited.includes(bid)) { d.visited.push(bid); st.uniques += 1; }
  const stamps = b.ownerId !== uid ? stamp(db, uid, 'hq', bid, now) : [];
  return { completed: settleQuests(db, uid, now), stamps };
}

export function recordDistrict(db, uid, district, now) {
  if (!uid || !DISTRICTS[district]) return { completed: [] };
  const d = uDay(db, uid, now);
  if (!d.districts.includes(district)) d.districts.push(district);
  return { completed: settleQuests(db, uid, now), stamps: stamp(db, uid, 'd', district, now) };
}

export function recordClick(db, uid, bid, productId, now) {
  const b = building(db, bid);
  const st = dayBucket(db, bid, now);
  st.clicks += 1;
  const key = str(productId, 20) || 'website';
  st.products[key] = (st.products[key] || 0) + 1;
  if (!uid || b.ownerId === uid) return { completed: [] };
  const d = uDay(db, uid, now);
  d.clicks += 1;
  return { completed: settleQuests(db, uid, now) };
}

export function addReview(db, uid, bid, { rating, text }, now) {
  const u = user(db, uid);
  const b = building(db, bid);
  if (b.ownerId === uid) fail('own', 'You cannot review your own HQ.');
  if (db.reviews.some((r) => r.bid === bid && r.uid === uid)) fail('dupe', 'You already reviewed this HQ.');
  const r = Math.round(Number(rating));
  if (!(r >= 1 && r <= 5)) fail('bad_rating', 'Rating must be 1 to 5 stars.');
  const t = txt(text, LIMITS.review);
  if (t.length < 10) fail('short', 'Write at least 10 characters so the review is useful.');
  const rev = { id: newId(db, 'r'), bid, uid, name: u.name, rating: r, text: t, at: now };
  db.reviews.push(rev);
  uDay(db, uid, now).reviews += 1;
  return { review: rev, completed: settleQuests(db, uid, now) };
}

export function redeemPerk(db, uid, bid, now) {
  const u = user(db, uid);
  const b = building(db, bid);
  if (!b.perk) fail('no_perk', 'This HQ has no perk right now.');
  const key = `${uid}:${bid}`;
  if (db.redemptions[key]) return { code: b.perk.code, coins: u.coins, already: true };
  if (b.ownerId === uid) fail('own', 'This is your own perk.');
  if (u.coins < b.perk.cost) fail('coins', `You need ${b.perk.cost - u.coins} more coins. Finish today's quests to earn them.`);
  u.coins -= b.perk.cost;
  db.redemptions[key] = now;
  return { code: b.perk.code, coins: u.coins };
}

// ---------- Leaderboard: the Skyline ----------
export function scoreOf(db, b, now) {
  let uniques = 0, clicks = 0;
  const st = db.stats[b.id] || {};
  for (let i = 0; i < 7; i++) { const s = st[dayKey(now - i * DAY)]; if (s) { uniques += s.uniques; clicks += s.clicks; } }
  const revs = db.reviews.filter((r) => r.bid === b.id);
  const rating = revs.length ? revs.reduce((s, r) => s + r.rating, 0) / revs.length : 0;
  // Weighted toward real engagement. Ratings count only with enough reviews, which damps manipulation.
  const score = Math.round(uniques * 3 + clicks * 2 + revs.length * 4 + (revs.length >= 3 ? rating * 8 : 0) + (b.verified ? 15 : 0));
  return { score, uniques, clicks, rating: Math.round(rating * 10) / 10, reviews: revs.length };
}

export function leaderboard(db, now) {
  return Object.values(db.buildings).filter((b) => !b.archived && b.name)
    .map((b) => ({ id: b.id, name: b.name, district: b.district, verified: b.verified, demo: b.demo, ...scoreOf(db, b, now) }))
    .sort((a, b) => b.score - a.score).slice(0, 25);
}

// ---------- Owner analytics ----------
export function analytics(db, uid, bid, now) {
  const b = owned(db, uid, bid);
  const pro = b.ent.pro > now;
  const days = pro ? 30 : 7;
  const st = db.stats[bid] || {};
  const series = [];
  const products = {};
  for (let i = days - 1; i >= 0; i--) {
    const k = dayKey(now - i * DAY); const s = st[k] || { visits: 0, uniques: 0, clicks: 0, products: {} };
    series.push({ day: k, visits: s.visits, uniques: s.uniques, clicks: s.clicks });
    for (const [p, n] of Object.entries(s.products || {})) products[p] = (products[p] || 0) + n;
  }
  const tot = series.reduce((a, s) => ({ visits: a.visits + s.visits, uniques: a.uniques + s.uniques, clicks: a.clicks + s.clicks }), { visits: 0, uniques: 0, clicks: 0 });
  const sc = scoreOf(db, b, now);
  const rank = leaderboard(db, now).findIndex((x) => x.id === bid) + 1;
  const redeemed = Object.keys(db.redemptions).filter((k) => k.endsWith(':' + bid)).length;
  const dealsClaimed = Object.keys(db.dealClaims || {}).filter((k) => k.endsWith(':' + bid)).length;
  let drops = 0;
  for (let i = 0; i < days; i++) drops += (st[dayKey(now - i * DAY)] || {}).drops || 0;
  const crowd = (db.crowd || {})[weekKey(now)]?.[bid] || { arrivals: 0, signups: 0 };
  return {
    pro, days, series, totals: tot, ctr: tot.uniques ? Math.round((tot.clicks / tot.uniques) * 100) : 0,
    rating: sc.rating, reviews: sc.reviews, rank: rank || null, perksRedeemed: redeemed, dealsClaimed, drops, crowd,
    products: pro ? b.products.map((p) => ({ name: p.name, clicks: products[p.id] || 0 })).concat([{ name: 'Website', clicks: products.website || 0 }]) : null,
    inquiries: db.inquiries.filter((q) => db.listings[q.listingId]?.bid === bid).map((q) => ({ name: db.users[q.uid]?.name || 'Buyer', message: q.message, at: q.at })),
  };
}

// ---------- Marketplace (Auction House) ----------
function publicListing(db, l) {
  const b = db.buildings[l.bid];
  return {
    id: l.id, bid: l.bid, name: b?.name || '', district: b?.district, asking: l.asking, mrr: l.mrr, ageMonths: l.ageMonths,
    reason: l.reason, includes: l.includes, createdAt: l.createdAt, verified: !!b?.verified, inquiries: db.inquiries.filter((q) => q.listingId === l.id).length,
    feePct: MARKETPLACE_FEE_PCT, demo: !!b?.demo,
  };
}
export function createListing(db, uid, bid, d, now) {
  const b = owned(db, uid, bid);
  if (!b.name) fail('unnamed', 'Name your HQ before listing it.');
  for (const l of Object.values(db.listings)) if (l.bid === bid && l.active) l.active = false;
  const l = {
    id: newId(db, 'l'), bid, asking: money(d.asking), mrr: money(d.mrr), ageMonths: Math.min(600, money(d.ageMonths)),
    reason: txt(d.reason, 300), includes: txt(d.includes, 300), createdAt: now, active: true,
  };
  if (!l.asking) fail('bad_price', 'Enter an asking price.');
  db.listings[l.id] = l;
  b.status = 'forsale';
  pushFeed(db, 'listing', `${b.name} is now for sale at the Auction House`, bid, now);
  return publicListing(db, l);
}
export function closeListing(db, uid, bid) {
  const b = owned(db, uid, bid);
  for (const l of Object.values(db.listings)) if (l.bid === bid) l.active = false;
  if (b.status === 'forsale') b.status = 'open';
  return true;
}
export function listings(db) {
  return Object.values(db.listings).filter((l) => l.active && db.buildings[l.bid] && !db.buildings[l.bid].archived).map((l) => publicListing(db, l));
}
export function inquire(db, uid, listingId, message, now) {
  user(db, uid);
  const l = db.listings[listingId];
  if (!l || !l.active) fail('not_found', 'This listing is closed.', 404);
  if (db.buildings[l.bid].ownerId === uid) fail('own', 'This is your own listing.');
  if (db.inquiries.some((q) => q.listingId === listingId && q.uid === uid)) fail('dupe', 'You already asked for access. The founder will reply.');
  const m = txt(message, LIMITS.text);
  if (m.length < 20) fail('short', 'Tell the founder who you are and why you are interested (20+ characters).');
  db.inquiries.push({ id: newId(db, 'q'), listingId, uid, message: m, at: now });
  return true;
}

// ---------- Pitch Stadium ----------
export function applyPitch(db, uid, bid, { title }, now) {
  const b = owned(db, uid, bid);
  if (!b.name) fail('unnamed', 'Name your HQ before pitching.');
  const wk = weekKey(now);
  if (Object.values(db.pitches).some((p) => p.bid === bid && p.week === wk)) fail('dupe', 'You are already in this week\'s battle.');
  const p = { id: newId(db, 'pt'), bid, week: wk, title: str(title, 90) || b.tagline || b.name, votes: 0, at: now };
  db.pitches[p.id] = p;
  pushFeed(db, 'pitch', `${b.name} entered this week's Pitch Battle`, bid, now);
  return p;
}
export function pitches(db, uid, now) {
  const wk = weekKey(now);
  const mine = uid ? db.votes[`${wk}:${uid}`] : null;
  const list = Object.values(db.pitches).filter((p) => p.week === wk && db.buildings[p.bid] && !db.buildings[p.bid].archived)
    .map((p) => ({ id: p.id, bid: p.bid, title: p.title, votes: p.votes, name: db.buildings[p.bid].name, district: db.buildings[p.bid].district, demo: db.buildings[p.bid].demo }))
    .sort((a, b) => b.votes - a.votes);
  const prevWk = weekKey(now - 7 * DAY);
  const last = Object.values(db.pitches).filter((p) => p.week === prevWk).sort((a, b) => b.votes - a.votes)[0];
  return { week: wk, myVote: mine || null, list, lastWinner: last && db.buildings[last.bid] ? { name: db.buildings[last.bid].name, votes: last.votes } : null, endsAt: Date.parse(wk) + 7 * DAY };
}
export function votePitch(db, uid, pitchId, now) {
  user(db, uid);
  const p = db.pitches[pitchId];
  const wk = weekKey(now);
  if (!p || p.week !== wk) fail('not_found', 'That pitch is not in this week\'s battle.', 404);
  if (db.buildings[p.bid].ownerId === uid) fail('own', 'You cannot vote for yourself.');
  const k = `${wk}:${uid}`;
  if (db.votes[k]) fail('dupe', 'You already voted this week. Come back Monday.');
  db.votes[k] = pitchId; p.votes += 1;
  uWeek(db, uid, now).votes += 1;
  return { completed: settleQuests(db, uid, now) };
}

// ---------- Purchases (entitlements) ----------
export function priceOf(sku) { const s = SKUS[sku]; if (!s) fail('bad_sku', 'Unknown product.'); return s; }

export function canPurchase(db, uid, sku, target, now) {
  const s = priceOf(sku);
  user(db, uid);
  if (s.kind === 'plot') {
    const plot = plotById(target);
    if (!plot) fail('not_found', 'That plot does not exist.', 404);
    if (db.plots[target]) fail('taken', 'Someone already owns this plot.', 409);
    if (plot.tier !== s.tier) fail('tier', 'Wrong plot tier for this product.');
    checkPhase(db, uid, plot, now);
  } else if (s.kind === 'cosmetic') {
    const c = cosmeticById(target);
    if (!c || c.sku !== sku) fail('not_found', 'That look is not for sale.', 404);
    if ((db.users[uid].cosmetics || []).includes(c.id)) fail('owned', 'You already own this look.', 409);
  } else {
    owned(db, uid, target);
    if (s.kind === 'billboard' && !BILLBOARD_SPOTS.some((x) => !db.billboards[x.id] || db.billboards[x.id].until < now)) fail('sold_out', 'All plaza billboards are booked this week.', 409);
    if (s.kind === 'screen' && !(db.screenAds || []).some((a) => a.bid === target && a.until > now) && activeScreenAds(db, now).length >= SCREEN_AD_SLOTS) fail('sold_out', 'All screen ad slots are booked right now.', 409);
  }
  return s;
}

export function applyPurchase(db, uid, sku, target, now, ref = {}) {
  const s = canPurchase(db, uid, sku, target, now);
  const u = db.users[uid];
  const until = now + s.days * DAY;
  let result = {};
  if (s.kind === 'plot') {
    const b = assignPlot(db, u, plotById(target), 'paid', until, now);
    result = { buildingId: b.id };
  } else if (s.kind === 'cosmetic') {
    (u.cosmetics ||= []).push(target);
    (u.equip ||= {})[cosmeticById(target).kind] = target;
    result = { cosmetic: target };
  } else {
    const b = db.buildings[target];
    if (s.kind === 'floors') b.ent.floors.push({ n: s.n, until });
    if (s.kind === 'pro') b.ent.pro = Math.max(b.ent.pro, now) + s.days * DAY;
    if (s.kind === 'featured') b.ent.featured = Math.max(b.ent.featured, now) + s.days * DAY;
    if (s.kind === 'drop') b.ent.drop = Math.max(b.ent.drop || 0, now) + s.days * DAY;
    if (s.kind === 'billboard') {
      const free = BILLBOARD_SPOTS.find((x) => !db.billboards[x.id] || db.billboards[x.id].until < now);
      if (!free) fail('sold_out', 'All plaza billboards are booked this week.', 409);
      db.billboards[free.id] = { bid: target, text: str(ref.text, 60) || b.tagline || b.name, until };
    }
    if (s.kind === 'screen') {
      db.screenAds ||= [];
      const mine = db.screenAds.find((a) => a.bid === target && a.until > now);
      if (mine) { mine.until += s.days * DAY; if (ref.text) mine.text = str(ref.text, 70); }
      else {
        if (activeScreenAds(db, now).length >= SCREEN_AD_SLOTS) fail('sold_out', 'All screen ad slots are booked right now. Try again in a few days.', 409);
        db.screenAds = db.screenAds.filter((a) => a.until > now);
        db.screenAds.push({ bid: target, text: str(ref.text, 70) || b.tagline || b.name, until, at: now });
      }
    }
    result = { buildingId: target, allowedFloors: allowedFloors(db, b, now) };
  }
  db.purchases.push({ id: newId(db, 'pay'), uid, sku, target, amount: s.price, at: now, provider: ref.provider || 'demo', ref: ref.paymentId || '' });
  return result;
}

// ---------- Reports (trust and safety) ----------
export function addReport(db, uid, bid, reason, now) {
  building(db, bid);
  const r = txt(reason, 500);
  if (r.length < 10) fail('short', 'Tell us what is wrong (10+ characters).');
  db.reports ||= [];
  if (db.reports.some((x) => x.bid === bid && x.uid === uid && now - x.at < DAY)) fail('dupe', 'You already reported this HQ today. Our team will review it.');
  db.reports.push({ id: newId(db, 'rp'), bid, uid: uid || null, reason: r, at: now, status: 'open' });
  return true;
}
export function archiveBuilding(db, bid, reason, now) {
  const b = building(db, bid);
  const pid = b.plotId, p = db.plots[pid];
  if (p) release(db, pid, p, b); else b.archived = true;
  b.archivedReason = str(reason, 200); b.archivedAt = now;
  return true;
}

// ---------- Verification and housekeeping ----------
export function markVerified(db, bid) { const b = building(db, bid); b.verified = true; return true; }

// Use-it-or-lose-it: free plots must stay alive, or the city fills with ghost towers.
export function sweepInactive(db, now) {
  settleWeek(db, now);
  const released = [];
  for (const [pid, p] of Object.entries(db.plots)) {
    const b = db.buildings[p.buildingId];
    if (!b) { delete db.plots[pid]; continue; }
    if (p.kind === 'paid') {
      if (p.paidUntil < now - 7 * DAY) { release(db, pid, p, b); released.push(pid); } // 7-day grace
      continue;
    }
    if (b.demo || b.resident) continue;
    const idle = (now - b.lastActive) / DAY;
    if (idle > INACTIVE_RELEASE_DAYS) { release(db, pid, p, b); released.push(pid); }
    else if (idle > INACTIVE_WARN_DAYS && b.status !== 'dormant') b.status = 'dormant';
  }
  return released;
}
function release(db, pid, p, b) {
  b.archived = true;
  delete db.plots[pid];
  const u = db.users[p.ownerId];
  if (u) u.plots = u.plots.filter((x) => x !== pid);
}

export function feed(db, limit = 30) {
  return db.feed.slice(0, limit).filter((f) => !f.bid || (db.buildings[f.bid] && !db.buildings[f.bid].archived));
}

export function founderJourney(db, uid) {
  const u = db.users[uid];
  if (!u) return null;
  const b = Object.values(db.buildings).find((x) => x.ownerId === uid && !x.archived);
  const done = {
    account: true, plot: !!b, name: !!(b && b.name && b.tagline), look: !!(b && b.updatedAt > b.createdAt),
    logo: !!(b && b.logo), products: !!(b && b.products.length >= 3), story: !!(b && b.story.length >= 60),
    perk: !!(b && b.perk), share: !!(b && b.shareCount > 0),
  };
  const steps = FOUNDER_STEPS.map((s) => ({ ...s, done: done[s.id] }));
  return { steps, done: steps.filter((s) => s.done).length, total: steps.length, buildingId: b ? b.id : null };
}

// ============ Visitor traffic engine ============
// Founders are the easy side of this market; visitors are the hard side (Chen, The Cold Start Problem, 2021).
// Each mechanic below gives a visitor a concrete reason to come in, walk somewhere new, and come back.

// ---------- City Deals ----------
export function deals(db, uid, now) {
  return Object.values(db.buildings).filter((b) => dealOn(b, now))
    .map((b) => ({ bid: b.id, name: b.name, district: b.district, title: b.deal.title, free: b.deal.free, until: b.deal.until,
      verified: b.verified, claimed: !!(uid && db.dealClaims[`${uid}:${b.id}`]), score: scoreOf(db, b, now).score }))
    .sort((a, b) => (b.free - a.free) || (b.score - a.score)).slice(0, 60);
}

export function claimDeal(db, uid, bid, now) {
  user(db, uid);
  const b = building(db, bid);
  if (!dealOn(b, now)) fail('no_deal', 'This HQ has no live deal right now.');
  if (b.ownerId === uid) return { code: b.deal.code, own: true, completed: [] };
  const key = `${uid}:${bid}`;
  if (db.dealClaims[key]) return { code: b.deal.code, already: true, completed: [] };
  const d = uDay(db, uid, now);
  // The code unlocks inside the HQ: the visit is the price. That is what sends people walking to the door.
  if (!d.visited.includes(bid)) fail('visit_first', `Walk into ${b.name} to unlock this deal.`);
  db.dealClaims[key] = now;
  (d.deals ||= []).push(bid);
  dayBucket(db, bid, now).deals = (dayBucket(db, bid, now).deals || 0) + 1;
  return { code: b.deal.code, completed: settleQuests(db, uid, now) };
}

// ---------- Coin drops ----------
// A few HQs get a crate at their door each day (seeded by the date, so every player sees the same ones),
// plus any HQ that bought the "drop" spot. Sponsored locations drove footfall in Pokémon GO;
// the crate is a small, honest reward for a real walk, with a daily cap.
const hash = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
export function dailyDrops(db, now) {
  const day = dayKey(now);
  const live = Object.values(db.buildings).filter((b) => !b.archived && b.name);
  const sponsored = live.filter((b) => (b.ent.drop || 0) > now).map((b) => ({ bid: b.id, sponsored: true }));
  const taken = new Set(sponsored.map((x) => x.bid));
  const free = live.filter((b) => !taken.has(b.id)).sort((a, b) => hash(day + a.id) - hash(day + b.id))
    .slice(0, DROPS.perDay).map((b) => ({ bid: b.id, sponsored: false }));
  return sponsored.concat(free);
}

export function collectDrop(db, uid, bid, now) {
  const u = user(db, uid);
  const b = building(db, bid);
  if (!dailyDrops(db, now).some((x) => x.bid === bid)) fail('no_drop', 'There is no crate at this HQ today.');
  if (b.ownerId === uid) fail('own', 'This crate is for your visitors.');
  const d = uDay(db, uid, now);
  d.drops ||= [];
  if (d.drops.includes(bid)) return { already: true, coins: u.coins, completed: [] };
  if (d.drops.length >= DROPS.dailyCap) fail('cap', `You collected ${DROPS.dailyCap} crates today. New ones land tomorrow.`);
  d.drops.push(bid);
  u.coins += DROPS.coins;
  const st = dayBucket(db, bid, now); st.drops = (st.drops || 0) + 1;
  return { reward: DROPS.coins, coins: u.coins, completed: settleQuests(db, uid, now) };
}

// ---------- City Passport ----------
const STAMP_LABEL = (kind, id) => kind === 'd' ? `${DISTRICTS[id]?.name} stamp` : kind === 'l' ? `${LANDMARKS.find((x) => x.id === id)?.name} stamp`
  : kind === 'rings' ? 'Sky Rings stamp' : `${id} HQs visited`;
function pass(u) { return (u.passport ||= { d: [], l: [], hq: [], rings: false, citizen: false }); }
function stamp(db, uid, kind, id, now) {
  const u = db.users[uid]; if (!u) return [];
  const p = pass(u); const out = [];
  if (kind === 'd' && DISTRICTS[id] && !p.d.includes(id)) { p.d.push(id); out.push(STAMP_LABEL('d', id)); }
  if (kind === 'l' && PASSPORT.landmarks.includes(id) && !p.l.includes(id)) { p.l.push(id); out.push(STAMP_LABEL('l', id)); }
  if (kind === 'rings' && !p.rings) { p.rings = true; out.push(STAMP_LABEL('rings')); }
  if (kind === 'hq' && !p.hq.includes(id) && p.hq.length < 500) {
    p.hq.push(id);
    if (PASSPORT.hqMilestones.includes(p.hq.length)) out.push(STAMP_LABEL('hq', p.hq.length));
  }
  if (!p.citizen && passportCore(p)) {
    p.citizen = true; u.coins += PASSPORT.citizenCoins;
    out.push(`Citizen of Business City (+${PASSPORT.citizenCoins} coins)`);
    pushFeed(db, 'citizen', `${u.name} completed the City Passport`, null, now);
  }
  return out;
}
const passportCore = (p) => Object.keys(DISTRICTS).every((d) => p.d.includes(d)) && PASSPORT.landmarks.every((l) => p.l.includes(l))
  && p.rings && p.hq.length >= PASSPORT.hqMilestones[0];

export function stampLandmark(db, uid, id, now) {
  if (!uid || !db.users[uid]) return { stamps: [] };
  return { stamps: stamp(db, uid, 'l', String(id), now) };
}

export function passport(db, uid) {
  const u = user(db, uid); const p = pass(u);
  const stamps = [
    ...Object.values(DISTRICTS).map((d) => ({ id: 'd:' + d.id, group: 'Districts', label: d.name, color: d.color, done: p.d.includes(d.id) })),
    ...PASSPORT.landmarks.map((l) => ({ id: 'l:' + l, group: 'Landmarks', label: LANDMARKS.find((x) => x.id === l)?.name || l, done: p.l.includes(l) })),
    { id: 'rings', group: 'Sky', label: 'Fly the Sky Rings', done: p.rings },
    ...PASSPORT.hqMilestones.map((n, i) => ({ id: 'hq' + n, group: 'HQs', label: `Visit ${n} HQs`, done: p.hq.length >= n, core: i === 0 })),
  ];
  return { stamps, hqs: p.hq.length, citizen: p.citizen, done: stamps.filter((s) => s.done).length, total: stamps.length, reward: PASSPORT.citizenCoins };
}

// ---------- Crowd Pullers ----------
function crowdEntry(db, bid, now) {
  const wk = weekKey(now);
  db.crowd ||= {};
  return ((db.crowd[wk] ||= {})[bid] ||= { arrivals: 0, signups: 0 });
}
export function recordArrival(db, uid, bid, now) {
  const b = building(db, bid);
  if (b.archived || (uid && b.ownerId === uid)) return { counted: false };
  crowdEntry(db, bid, now).arrivals += 1;
  return { counted: true };
}
const crowdScore = (e) => e.arrivals + e.signups * CROWD.signupWeight;
function crowdRank(db, wk) {
  return Object.entries((db.crowd || {})[wk] || {}).filter(([bid]) => db.buildings[bid] && !db.buildings[bid].archived)
    .map(([bid, e]) => ({ bid, name: db.buildings[bid].name || 'HQ', district: db.buildings[bid].district, arrivals: e.arrivals, signups: e.signups, score: crowdScore(e) }))
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
}
export function crowdBoard(db, now) {
  const prev = weekKey(now - 7 * DAY);
  return { week: weekKey(now), top: crowdRank(db, weekKey(now)).slice(0, 10), lastWinners: (db.crowdSettled || {})[prev] || [],
    prize: `Top ${CROWD.featuredTop} get ${CROWD.featuredDays} days featured on Founders Square`, resetsAt: Date.parse(weekKey(now)) + 7 * DAY };
}
// Once a week: the top crowd pullers of last week are featured for free. Safe to call often; it runs once per week.
export function settleWeek(db, now) {
  const prev = weekKey(now - 7 * DAY);
  db.crowdSettled ||= {};
  if (db.crowdSettled[prev]) return null;
  const winners = crowdRank(db, prev).slice(0, CROWD.featuredTop);
  for (const w of winners) {
    const b = db.buildings[w.bid];
    b.ent.featured = Math.max(b.ent.featured || 0, now) + CROWD.featuredDays * DAY;
    pushFeed(db, 'crowd', `${b.name} was a top Crowd Puller last week and is featured on Founders Square`, b.id, now);
  }
  db.crowdSettled[prev] = winners.map((w) => ({ bid: w.bid, name: w.name, score: w.score }));
  // Keep five weeks of history.
  const cut = weekKey(now - 35 * DAY);
  for (const k of Object.keys(db.crowd || {})) if (k < cut) delete db.crowd[k];
  for (const k of Object.keys(db.races || {})) if (k < cut) delete db.races[k];
  for (const k of Object.keys(db.crowdSettled)) if (k < cut) delete db.crowdSettled[k];
  return winners;
}

// ---------- City Jobs ----------
export function jobsBoard(db, now) {
  const out = [];
  for (const b of Object.values(db.buildings)) {
    if (b.archived || !b.name || !b.jobs.length) continue;
    const sc = scoreOf(db, b, now).score;
    for (const j of b.jobs) out.push({ bid: b.id, name: b.name, district: b.district, verified: b.verified, title: j.title, type: j.type, url: j.url, score: sc });
  }
  return out.sort((a, b) => (b.verified - a.verified) || (b.score - a.score)).slice(0, 200);
}

// ---------- Sky Rings leaderboard ----------
export function recordRace(db, uid, ms, now, course = 'rings') {
  const u = user(db, uid);
  const t = Math.round(Number(ms));
  const C = COURSES[course];
  if (!C) fail('bad_course', 'Unknown course.');
  if (!(t >= C.minMs && t <= C.maxMs)) fail('bad_time', 'That lap time is not possible on this course.');
  if (course !== 'rings') return recordCourse(db, u, C, t, now);
  const wk = weekKey(now);
  const board = ((db.races ||= {})[wk] ||= {});
  const prev = board[uid];
  const improved = !prev || t < prev;
  if (improved) board[uid] = t;
  uWeek(db, uid, now).race = 1;
  const stamps = stamp(db, uid, 'rings', 'rings', now);
  const rank = Object.values(board).filter((x) => x < board[uid]).length + 1;
  if (improved && rank === 1 && Object.keys(board).length > 1) pushFeed(db, 'race', `${u.name} set the fastest Sky Rings lap this week`, null, now);
  return { best: board[uid], improved, rank, completed: settleQuests(db, uid, now), stamps };
}
// Street time trials and courier runs: a weekly board per course. A courier run also pays a
// few coins, at most a few times a day, so it is worth doing but cannot be farmed.
function recordCourse(db, u, C, t, now) {
  const wk = weekKey(now);
  const board = (((db.courses ||= {})[C.id] ||= {})[wk] ||= {});
  const prev = board[u.id], improved = !prev || t < prev;
  if (improved) board[u.id] = t;
  let coins = 0;
  if (C.coins) {
    const d = uDay(db, u.id, now);
    d.runs = (d.runs || 0) + 1;
    if (d.runs <= 5) { coins = C.coins; u.coins += coins; }
  }
  const rank = Object.values(board).filter((x) => x < board[u.id]).length + 1;
  if (improved && rank === 1 && Object.keys(board).length > 1) pushFeed(db, 'race', `${u.name} set the fastest ${C.name} this week`, null, now);
  return { best: board[u.id], improved, rank, coins, course: C.id };
}
export function raceBoard(db, now, course = 'rings') {
  if (course !== 'rings') {
    const b = ((db.courses || {})[course] || {})[weekKey(now)] || {};
    return Object.entries(b).filter(([uid]) => db.users[uid]).sort((a, c) => a[1] - c[1]).slice(0, 10).map(([uid, ms], i) => ({ rank: i + 1, name: db.users[uid].name, ms }));
  }
  const board = (db.races || {})[weekKey(now)] || {};
  return Object.entries(board).filter(([uid]) => db.users[uid]).sort((a, b) => a[1] - b[1]).slice(0, 10)
    .map(([uid, ms], i) => ({ rank: i + 1, name: db.users[uid].name, ms }));
}

// ---------- Waitlist and plot phases ----------
// When the open plots run out, founders join the waitlist for the next phase. When the city
// owner opens that phase, everyone on the list gets a note and first pick for a while.
export function waitlistStatus(db, uid) {
  const list = db.waitlist || [];
  const i = list.findIndex((w) => w.uid === uid);
  if (i < 0) return null;
  return { position: i + 1, total: list.length, at: list[i].at, district: list[i].district || '', phase: (db.phase || 1) + 1 };
}
export function joinWaitlist(db, uid, d = {}, now) {
  const u = user(db, uid);
  if (!PHASES[db.phase || 1]) fail('no_phase', 'Every plot phase is already open. Pick any open plot.');
  db.waitlist ||= [];
  let w = db.waitlist.find((x) => x.uid === uid);
  if (!w) { w = { uid, at: now }; db.waitlist.push(w); pushFeed(db, 'waitlist', `${u.name} joined the waitlist for ${PHASES[db.phase || 1].name}`, null, now); }
  w.district = DISTRICTS[d.district] ? d.district : '';
  w.note = str(d.note, 140);
  return waitlistStatus(db, uid);
}
export function leaveWaitlist(db, uid) {
  db.waitlist = (db.waitlist || []).filter((w) => w.uid !== uid);
  return true;
}
export function openPhase(db, n, now) {
  const p = PHASES[Math.round(Number(n)) - 1];
  if (!p || p.n <= (db.phase || 1)) fail('bad_phase', 'That phase is already open or does not exist.');
  if (p.n !== (db.phase || 1) + 1) fail('bad_phase', 'Open the phases in order.');
  db.phase = p.n; db.phaseAt = now;
  const fresh = openPlots(p.n).filter((x) => x.phase === p.n).length;
  for (const w of db.waitlist || []) {
    const u = db.users[w.uid]; if (!u) continue;
    (u.notes ||= []).push({ id: newId(db, 'n'), kind: 'phase', at: now, text: `${p.name} is open: ${fresh} new plots. You are on the waitlist, so you can claim one before everyone else for the next ${WAITLIST.priorityHours} hours.` });
    if (u.notes.length > 20) u.notes.splice(0, u.notes.length - 20);
  }
  pushFeed(db, 'phase', `${p.name} opened: ${fresh} new plots`, null, now);
  return { phase: p.n, plots: fresh, notified: (db.waitlist || []).length };
}
export function waitlistExport(db) {
  return (db.waitlist || []).map((w, i) => ({ position: i + 1, name: db.users[w.uid]?.name || '', email: db.users[w.uid]?.email || '', district: w.district || '', note: w.note || '', at: w.at }));
}

// ---------- Resident HQs ----------
// The city owner's own companies (config RESIDENTS), built ready on their plots and owned by a
// system account until the owner claims them (claimResidents, on the server by email).
export function ensureResidents(db, now) {
  let sys = Object.values(db.users).find((u) => u.system);
  for (const r of RESIDENTS) {
    if (Object.values(db.buildings).some((b) => b.resident === r.key && !b.archived)) continue;
    if (db.plots[r.plot]) continue; // someone already built there
    if (!sys) { sys = createUser(db, { name: 'Business City', now }); sys.system = true; }
    const plot = plotById(r.plot);
    const b = defaultBuilding(db, sys.id, plot, now);
    db.buildings[b.id] = b;
    db.plots[plot.id] = { ownerId: sys.id, buildingId: b.id, kind: 'resident', paidUntil: 0, at: now };
    sys.plots.push(plot.id);
    const { key, plot: _p, products, ...look } = r;
    Object.assign(b, look, { resident: key, logo: RESIDENT_LOGOS[key] || null, openedAt: now, lastActive: now });
    b.screenMsg = cleanScreenMsg(r.screenMsg); b.roofSign = cleanRoofSign(r.roofSign);
    b.products = products.map((x, i) => ({ id: `${key}${i + 1}`, url: r.website, image: null, badge: '', ...x }));
    b.ent.floors.push({ n: Math.max(0, r.floors - FREE_FLOORS), until: Date.UTC(2100, 0, 1) });
  }
  return db;
}
// Give the resident HQs to the city owner's account (on the server: the account whose email is
// RESIDENT_OWNER_EMAIL). Safe to call on every sign-in.
export function claimResidents(db, uid) {
  const u = user(db, uid);
  let n = 0;
  for (const b of Object.values(db.buildings)) {
    if (!b.resident || b.archived || b.ownerId === uid || !db.users[b.ownerId]?.system) continue;
    const old = db.users[b.ownerId];
    old.plots = old.plots.filter((x) => x !== b.plotId);
    b.ownerId = uid; u.plots.push(b.plotId);
    if (db.plots[b.plotId]) db.plots[b.plotId].ownerId = uid;
    n++;
  }
  return n;
}

// ---------- Vehicle looks ----------
export function unlockCosmetic(db, uid, id) {
  const u = user(db, uid);
  const c = cosmeticById(id);
  if (!c) fail('not_found', 'Unknown look.', 404);
  u.cosmetics ||= [];
  if (c.cost === 0 || u.cosmetics.includes(id)) return equipCosmetic(db, uid, id);
  if (!c.coins) fail('paid', 'This look is bought, not earned.', 402);
  if (u.coins < c.coins) fail('coins', `You need ${c.coins} coins. Earn coins from daily visits, crates, quests and courier runs.`, 402);
  u.coins -= c.coins;
  u.cosmetics.push(id);
  return equipCosmetic(db, uid, id);
}
export function equipCosmetic(db, uid, id) {
  const u = user(db, uid);
  const c = cosmeticById(id);
  if (!c) fail('not_found', 'Unknown look.', 404);
  if (c.cost !== 0 && !(u.cosmetics || []).includes(id)) fail('locked', 'Unlock this look first.', 402);
  (u.equip ||= {})[c.kind] = id;
  return { equip: { ...u.equip }, coins: u.coins, cosmetics: publicUser(db, uid).cosmetics };
}
export function readNote(db, uid, id) {
  const u = user(db, uid);
  u.notes = (u.notes || []).filter((x) => x.id !== id);
  return true;
}
