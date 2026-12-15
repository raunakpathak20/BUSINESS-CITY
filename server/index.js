// Business City: live server.
// Express REST API + WebSocket presence + Razorpay payments + DNS domain verification.
// Run: npm run build && npm start   (see docs/DEPLOY.md for production settings)
import express from 'express';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import crypto from 'node:crypto';
import { promises as dns } from 'node:dns';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import zlib from 'node:zlib';
import * as E from '../shared/engine.js';
import { SKUS, WORLD_HALF } from '../shared/config.js';
import { openStore } from './store.js';
import { mountSeo } from './seo.js';
import { legalInfo } from './legal.js';
import { createMedia } from './media.js';
import { importSite } from './importSite.js';
import { createPresence } from './presence.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const PORT = Number(env.PORT || 8080);
const PROD = env.NODE_ENV === 'production';
const COOKIE_SECURE = env.COOKIE_SECURE === '1' || PROD;
const RZP_ID = env.RAZORPAY_KEY_ID || '', RZP_SECRET = env.RAZORPAY_KEY_SECRET || '', RZP_WEBHOOK = env.RAZORPAY_WEBHOOK_SECRET || '';
const MOCK_PAY = !RZP_ID && (env.PAYMENTS_MODE === 'mock' || !PROD);
const ADMIN_TOKEN = env.ADMIN_TOKEN || '';

const DATA_DIR = env.DATA_DIR || join(ROOT, 'data');
const store = openStore(DATA_DIR, { seed: env.SEED_DEMO === '1' });
const db = store.db;
const now = () => Date.now();
const STARTED = now();
// The city owner's own companies (config RESIDENTS) stand ready on their plots. Set RESIDENTS=0 to leave them out.
if (env.RESIDENTS !== '0') { E.ensureResidents(db, now()); store.save(); }
// The account with this email owns the resident HQs (it can edit them like any founder).
const OWNER_EMAIL = (env.RESIDENT_OWNER_EMAIL || '').trim().toLowerCase();
const claimOwner = (uid, email) => { if (OWNER_EMAIL && email === OWNER_EMAIL && E.claimResidents(db, uid)) store.save(); };
// Uploaded images live as files under DATA_DIR/media, not inside db.json, so the city loads fast.
const media = createMedia(join(DATA_DIR, 'media'));
media.migrate(db); store.save();

// ---------- Auth ----------
const SESSION_DAYS = 30;
function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') };
}
function checkPassword(pw, rec) {
  const h = crypto.scryptSync(pw, rec.salt, 64);
  return crypto.timingSafeEqual(h, Buffer.from(rec.hash, 'hex'));
}
function parseCookies(h = '') {
  const out = {};
  for (const part of h.split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}
function sessionUser(req) {
  const t = parseCookies(req.headers.cookie).bc_s;
  if (!t) return null;
  const s = db.auth.sessions[t];
  if (!s || s.exp < now() || !db.users[s.uid]) return null;
  return s.uid;
}
function startSession(res, uid) {
  const token = crypto.randomBytes(32).toString('hex');
  db.auth.sessions[token] = { uid, exp: now() + SESSION_DAYS * 86400000 };
  res.setHeader('Set-Cookie', `bc_s=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${COOKIE_SECURE ? '; Secure' : ''}`);
}

// ---------- Rate limiting (in memory, per IP and bucket) ----------
const buckets = new Map();
function limit(name, max, perMs) {
  return (req, res, next) => {
    if (!PROD && /^(::1|127\.|::ffff:127\.)/.test(req.ip || '')) return next(); // local load tests (scripts/loadtest.mjs)
    const k = name + ':' + (req.ip || '');
    const t = now();
    let b = buckets.get(k);
    if (!b || t - b.start > perMs) { b = { start: t, n: 0 }; buckets.set(k, b); }
    if (++b.n > max) return res.status(429).json({ code: 'rate', message: 'Too many requests. Wait a minute and try again.' });
    next();
  };
}
setInterval(() => { const t = now(); for (const [k, b] of buckets) if (t - b.start > 3600000) buckets.delete(k); }, 600000).unref();
const arrivals = new Set();
setInterval(() => arrivals.clear(), 3600000).unref();

// ---------- App ----------
const app = express();
app.set('trust proxy', env.TRUST_PROXY === '0' ? false : 1);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self' https://checkout.razorpay.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' ws: wss: https://lumberjack.razorpay.com https://api.razorpay.com",
    "frame-src https://api.razorpay.com https://checkout.razorpay.com",
    "base-uri 'self'", "form-action 'self'",
  ].join('; '));
  if (COOKIE_SECURE) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  next();
});

// Razorpay webhook needs the raw body to check its signature, so it is registered before express.json().
app.post('/api/webhooks/razorpay', express.raw({ type: 'application/json', limit: '1mb' }), (req, res) => {
  if (!RZP_WEBHOOK) return res.status(404).end();
  const sig = req.headers['x-razorpay-signature'] || '';
  const exp = crypto.createHmac('sha256', RZP_WEBHOOK).update(req.body).digest('hex');
  if (sig.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return res.status(400).end();
  let evt; try { evt = JSON.parse(req.body.toString('utf8')); } catch { return res.status(400).end(); }
  const pay = evt?.payload?.payment?.entity;
  if (['payment.captured', 'order.paid'].includes(evt.event) && pay?.order_id) fulfil(pay.order_id, pay.id, 'webhook');
  res.json({ ok: true });
});

app.use('/api', express.json({ limit: '6mb' }));
// CSRF guard: state-changing calls must be JSON (a cross-site form cannot send that without CORS).
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({ code: 'json', message: 'Send JSON.' });
  next();
});
app.use('/api', limit('api', 600, 60000)); // generous: many people can share one IP (campus or office wifi)

// Wrap engine calls: auth, error mapping and saving.
const h = (fn, { auth = false, write = true } = {}) => async (req, res) => {
  try {
    const uid = sessionUser(req);
    if (auth && !uid) return res.status(401).json({ code: 'auth', message: 'Please sign in first.' });
    const out = await fn(req, uid, res);
    if (write) store.save();
    res.json(out === undefined ? { ok: true } : out);
  } catch (e) {
    if (e instanceof E.AppError) return res.status(e.status || 400).json({ code: e.code, message: e.message });
    console.error(e);
    res.status(500).json({ code: 'server', message: 'Something went wrong on our side.' });
  }
};

app.get('/api/health', (req, res) => res.json({
  ok: true, users: Object.keys(db.users).length, online: presence.count(), uptime: Math.round((now() - STARTED) / 1000),
  memoryMb: Math.round(process.memoryUsage().rss / 1048576), payments: RZP_ID ? 'razorpay' : MOCK_PAY ? 'mock' : 'off',
}));
app.get('/healthz', (req, res) => res.type('text').send('ok')); // for the host's health check

// Auth
app.post('/api/auth/signup', limit('auth', 30, 60000), h((req, _u, res) => {
  const { name, email, password, ref, via } = req.body || {};
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) || em.length > 120) throw new E.AppError('email', 'Enter a valid email address.');
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw new E.AppError('password', 'Use a password of at least 8 characters.');
  if (db.auth.emails[em]) throw new E.AppError('exists', 'That email already has an account. Sign in instead.', 409);
  const u = E.createUser(db, { name, email: em, ref, via: typeof via === 'string' ? via.slice(0, 40) : '', now: now() });
  db.auth.emails[em] = { uid: u.id, ...hashPassword(password) };
  startSession(res, u.id);
  claimOwner(u.id, em);
  E.touch(db, u.id, now());
  return { user: E.publicUser(db, u.id), journey: E.founderJourney(db, u.id) };
}));
app.post('/api/auth/login', limit('auth', 30, 60000), h((req, _u, res) => {
  const em = String(req.body?.email || '').trim().toLowerCase();
  const rec = db.auth.emails[em];
  if (!rec || typeof req.body?.password !== 'string' || !checkPassword(req.body.password, rec)) throw new E.AppError('login', 'Email or password is wrong.', 401);
  startSession(res, rec.uid);
  claimOwner(rec.uid, em);
  const checkin = E.touch(db, rec.uid, now());
  return { user: E.publicUser(db, rec.uid), journey: E.founderJourney(db, rec.uid), checkin };
}));
app.post('/api/auth/logout', h((req, _u, res) => {
  const t = parseCookies(req.headers.cookie).bc_s;
  if (t) delete db.auth.sessions[t];
  res.setHeader('Set-Cookie', 'bc_s=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}));
app.get('/api/me', h((req, uid) => {
  if (!uid) return { user: null };
  const checkin = E.touch(db, uid, now());
  return { user: E.publicUser(db, uid), journey: E.founderJourney(db, uid), checkin };
}));
app.post('/api/me/avatar', h((req, uid) => E.setAvatar(db, uid, req.body), { auth: true }));

// City. Everyone asks for this on load, so it is built at most once every 2 seconds (or after a
// change) and sent compressed: 100 people arriving at once cost one build, not 100.
let cityCache = { at: 0, v: -1, json: null, br: null, gz: null };
app.get('/api/city', (req, res) => {
  try {
    if (!cityCache.json || cityCache.v !== store.version() || now() - cityCache.at > 2000) {
      const json = Buffer.from(JSON.stringify(E.publicCity(db, now())));
      cityCache = { at: now(), v: store.version(), json, br: null, gz: null };
    }
    const ae = String(req.headers['accept-encoding'] || '');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Vary', 'Accept-Encoding');
    if (/\bbr\b/.test(ae)) { cityCache.br ||= zlib.brotliCompressSync(cityCache.json, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }); res.setHeader('Content-Encoding', 'br'); return res.end(cityCache.br); }
    if (/\bgzip\b/.test(ae)) { cityCache.gz ||= zlib.gzipSync(cityCache.json, { level: 6 }); res.setHeader('Content-Encoding', 'gzip'); return res.end(cityCache.gz); }
    res.end(cityCache.json);
  } catch (e) { console.error(e); res.status(500).json({ code: 'server', message: 'Something went wrong on our side.' }); }
});
app.get('/api/buildings/:id', h((req, uid) => E.publicBuilding(db, req.params.id, uid, now()), { write: false }));
app.post('/api/plots/:id/claim', limit('claim', 10, 60000), h((req, uid) => ({ buildingId: E.claimPlot(db, uid, req.params.id, now()).id }), { auth: true }));
app.patch('/api/buildings/:id', h((req, uid) => {
  const b = db.buildings[req.params.id];
  if (!b || b.ownerId !== uid) throw new E.AppError('forbidden', 'Only the owner can change this HQ.', 403);
  return E.publicBuilding(db, E.updateBuilding(db, uid, req.params.id, media.externalize(req.body), now()).id, uid, now());
}, { auth: true }));
// Waitlist for the next plot phase, vehicle looks and notes
app.post('/api/waitlist', limit('waitlist', 20, 3600000), h((req, uid) => E.joinWaitlist(db, uid, req.body || {}, now()), { auth: true }));
app.delete('/api/waitlist', h((req, uid) => E.leaveWaitlist(db, uid), { auth: true }));
app.post('/api/cosmetics/:id/unlock', h((req, uid) => E.unlockCosmetic(db, uid, req.params.id), { auth: true }));
app.post('/api/cosmetics/:id/equip', h((req, uid) => E.equipCosmetic(db, uid, req.params.id), { auth: true }));
app.post('/api/notes/:id/read', h((req, uid) => E.readNote(db, uid, req.params.id), { auth: true }));
// "Fill from my website": reads the public page's title, description, icon and theme colour.
app.post('/api/import-site', limit('import', 12, 600000), h((req) => importSite(String(req.body?.url || '')), { auth: true, write: false }));
app.post('/api/buildings/:id/visit', h((req, uid) => E.recordVisit(db, uid, req.params.id, now())));
app.post('/api/district', h((req, uid) => E.recordDistrict(db, uid, String(req.body?.district || ''), now())));
app.post('/api/buildings/:id/click', h((req, uid) => E.recordClick(db, uid, req.params.id, req.body?.productId, now())));
app.post('/api/buildings/:id/reviews', limit('review', 10, 3600000), h((req, uid) => E.addReview(db, uid, req.params.id, req.body || {}, now()), { auth: true }));
app.post('/api/buildings/:id/redeem', h((req, uid) => E.redeemPerk(db, uid, req.params.id, now()), { auth: true }));
app.post('/api/buildings/:id/shared', h((req, uid) => ({ count: E.markShared(db, uid, req.params.id) }), { auth: true }));
app.post('/api/buildings/:id/report', limit('report', 5, 3600000), h((req, uid) => E.addReport(db, uid, req.params.id, req.body?.reason, now())));
app.get('/api/buildings/:id/analytics', h((req, uid) => E.analytics(db, uid, req.params.id, now()), { auth: true, write: false }));
app.get('/api/quests', h((req, uid) => (uid ? E.questStatus(db, uid, now()) : []), { write: false }));
app.get('/api/leaderboard', h(() => E.leaderboard(db, now()), { write: false }));
app.get('/api/feed', h(() => E.feed(db, 30), { write: false }));

// Visitor traffic engine: deals, coin drops, passport, crowd pullers, jobs, Sky Rings
app.get('/api/deals', h((req, uid) => E.deals(db, uid, now()), { write: false }));
app.post('/api/buildings/:id/deal', limit('deal', 60, 3600000), h((req, uid) => E.claimDeal(db, uid, req.params.id, now()), { auth: true }));
app.post('/api/buildings/:id/drop', limit('drop', 30, 3600000), h((req, uid) => E.collectDrop(db, uid, req.params.id, now()), { auth: true }));
app.get('/api/passport', h((req, uid) => ({ passport: uid ? E.passport(db, uid) : null }), { write: false }));
app.post('/api/landmark', limit('landmark', 30, 3600000), h((req, uid) => E.stampLandmark(db, uid, String(req.body?.id || ''), now())));
// Arrivals via an HQ's own link. One per IP per HQ per hour keeps the Crowd Pullers board honest.
app.post('/api/buildings/:id/arrival', limit('arrival', 20, 3600000), h((req, uid) => {
  const k = `${req.ip}:${req.params.id}`;
  if (arrivals.has(k)) return { counted: false };
  arrivals.add(k);
  return E.recordArrival(db, uid, req.params.id, now());
}));
app.get('/api/crowd', h(() => E.crowdBoard(db, now()), { write: false }));
app.get('/api/jobs', h(() => E.jobsBoard(db, now()), { write: false }));
app.post('/api/race', limit('race', 40, 3600000), h((req, uid) => E.recordRace(db, uid, req.body?.ms, now(), String(req.body?.course || 'rings')), { auth: true }));
app.get('/api/race', h((req) => E.raceBoard(db, now(), String(req.query.course || 'rings')), { write: false }));

// Marketplace and pitch
app.get('/api/listings', h(() => E.listings(db), { write: false }));
app.post('/api/buildings/:id/listing', h((req, uid) => E.createListing(db, uid, req.params.id, req.body || {}, now()), { auth: true }));
app.delete('/api/buildings/:id/listing', h((req, uid) => E.closeListing(db, uid, req.params.id), { auth: true }));
app.post('/api/listings/:id/inquire', limit('inq', 10, 3600000), h((req, uid) => E.inquire(db, uid, req.params.id, req.body?.message, now()), { auth: true }));
app.get('/api/pitches', h((req, uid) => E.pitches(db, uid, now()), { write: false }));
app.post('/api/buildings/:id/pitch', h((req, uid) => E.applyPitch(db, uid, req.params.id, req.body || {}, now()), { auth: true }));
app.post('/api/pitches/:id/vote', h((req, uid) => E.votePitch(db, uid, req.params.id, now()), { auth: true }));

// Domain verification: the founder adds a DNS TXT record "business-city-verify=<token>".
app.post('/api/buildings/:id/verify', limit('verify', 6, 600000), h(async (req, uid) => {
  const b = db.buildings[req.params.id];
  if (!b || b.ownerId !== uid) throw new E.AppError('forbidden', 'Only the owner can verify this HQ.', 403);
  if (!b.website) throw new E.AppError('no_site', 'Add your website on the Look tab first.');
  const host = new URL(b.website).hostname.replace(/^www\./, '');
  let records = [];
  try { records = (await dns.resolveTxt(host)).map((r) => r.join('')); } catch { /* no records */ }
  if (!records.includes(`business-city-verify=${b.verifyToken}`)) throw new E.AppError('not_found', `We could not find the TXT record on ${host} yet. DNS changes can take up to an hour.`);
  E.markVerified(db, b.id);
  return { verified: true };
}, { auth: true }));

// ---------- Payments ----------
async function razorpayOrder(amountPaise, receipt) {
  const r = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(`${RZP_ID}:${RZP_SECRET}`).toString('base64') },
    body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt }),
  });
  if (!r.ok) throw new E.AppError('pay', 'The payment gateway is not responding. Try again in a minute.', 502);
  return r.json();
}
function fulfil(orderId, paymentId, via) {
  const o = db.orders[orderId];
  if (!o || o.status === 'paid') return o ? o.result : null;
  o.result = E.applyPurchase(db, o.uid, o.sku, o.target, now(), { provider: via, paymentId, text: o.text });
  o.status = 'paid'; o.paymentId = paymentId; o.paidAt = now();
  store.save();
  return o.result;
}
app.post('/api/checkout', limit('pay', 20, 600000), h(async (req, uid) => {
  const { sku, target, text } = req.body || {};
  const s = E.canPurchase(db, uid, sku, target, now());
  if (!RZP_ID && !MOCK_PAY) throw new E.AppError('pay_off', 'Payments are not switched on yet.', 503);
  const receipt = 'bc_' + crypto.randomBytes(6).toString('hex');
  const orderId = RZP_ID ? (await razorpayOrder(s.price * 100, receipt)).id : 'mock_' + receipt;
  db.orders[orderId] = { uid, sku, target, text: typeof text === 'string' ? text.slice(0, 70) : '', amount: s.price, status: 'created', at: now() };
  return { orderId, amount: s.price * 100, keyId: RZP_ID || null, mock: !RZP_ID, product: SKUS[sku] };
}, { auth: true }));
app.post('/api/checkout/verify', h((req, uid) => {
  const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = req.body || {};
  const o = db.orders[oid];
  if (!o || o.uid !== uid) throw new E.AppError('not_found', 'Unknown order.', 404);
  const exp = crypto.createHmac('sha256', RZP_SECRET).update(`${oid}|${pid}`).digest('hex');
  if (typeof sig !== 'string' || sig.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) throw new E.AppError('sig', 'Payment could not be verified. If money was taken, it will be refunded automatically.', 400);
  return fulfil(oid, pid, 'razorpay');
}, { auth: true }));
app.post('/api/checkout/mock-confirm', h((req, uid) => {
  if (!MOCK_PAY) throw new E.AppError('off', 'Not available.', 404);
  const o = db.orders[req.body?.orderId];
  if (!o || o.uid !== uid) throw new E.AppError('not_found', 'Unknown order.', 404);
  return fulfil(req.body.orderId, 'mock', 'mock');
}, { auth: true }));

// ---------- Admin (moderation). Send header: Authorization: Bearer <ADMIN_TOKEN> ----------
const admin = (req, res, next) => {
  const t = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!ADMIN_TOKEN || t.length !== ADMIN_TOKEN.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(ADMIN_TOKEN))) return res.status(404).end();
  next();
};
app.get('/api/admin/overview', admin, h(() => ({
  users: Object.keys(db.users).length, buildings: Object.values(db.buildings).filter((b) => !b.archived).length,
  revenue: db.purchases.filter((p) => p.provider !== 'mock' && p.provider !== 'demo').reduce((s, p) => s + p.amount, 0),
  reports: db.reports.filter((r) => r.status === 'open').map((r) => ({ ...r, name: db.buildings[r.bid]?.name })),
  purchases: db.purchases.slice(-50).reverse(),
  screenAds: E.activeScreenAds(db, now()),
}), { write: false }));
app.post('/api/admin/screen-ads/:bid/remove', admin, h((req) => { db.screenAds = (db.screenAds || []).filter((a) => a.bid !== req.params.bid); }));
app.post('/api/admin/buildings/:id/archive', admin, h((req) => E.archiveBuilding(db, req.params.id, req.body?.reason, now())));
app.post('/api/admin/reports/:id/close', admin, h((req) => { const r = db.reports.find((x) => x.id === req.params.id); if (r) r.status = 'closed'; }));
app.post('/api/admin/buildings/:id/verify', admin, h((req) => E.markVerified(db, req.params.id)));
// Plot phases: see who is waiting, then open the next phase (everyone on the list gets a note).
app.get('/api/admin/waitlist', admin, h(() => ({ phase: db.phase || 1, list: E.waitlistExport(db) }), { write: false }));
app.post('/api/admin/phase', admin, h((req) => E.openPhase(db, req.body?.phase, now())));
// Hand the resident HQs to an account by email (the same thing RESIDENT_OWNER_EMAIL does on sign-in).
app.post('/api/admin/residents/claim', admin, h((req) => {
  const rec = db.auth.emails[String(req.body?.email || '').trim().toLowerCase()];
  if (!rec) throw new E.AppError('not_found', 'No account with that email. Sign up first.', 404);
  return { moved: E.claimResidents(db, rec.uid) };
}));

app.use('/api', (req, res) => res.status(404).json({ code: 'not_found', message: 'No such endpoint.' }));

// ---------- Static app ----------
// Crawlable pages: /b/:id, /city, /deals, /jobs, sitemap.xml, robots.txt and the website badge.
const legal = legalInfo(env);
if (PROD && legal.missing.length) console.warn(`Legal pages: set ${legal.missing.join(', ')} in .env before taking live payments (see /terms, /refunds, /contact).`);
mountSeo(app, {
  db, E, now, legal, publicUrl: (env.PUBLIC_URL || '').replace(/\/$/, ''),
  onArrival: (req, bid) => { const k = `${req.ip}:${bid}`; if (arrivals.has(k)) return; arrivals.add(k); try { E.recordArrival(db, null, bid, now()); store.save(); } catch {} },
});
app.use('/media', express.static(media.dir, { maxAge: '365d', immutable: true, fallthrough: false }));
// Built files carry a content hash in their name, so they can be cached for a year; brotli or
// gzip copies made at build time are sent when the browser accepts them.
const PUB = join(ROOT, 'public');
const hashed = (p) => /\.[0-9a-f]{10}\.(js|css)$/.test(p);
function sendBuilt(req, res, rel) {
  const ae = String(req.headers['accept-encoding'] || '');
  const enc = /\bbr\b/.test(ae) && existsSync(join(PUB, rel + '.br')) ? 'br' : /\bgzip\b/.test(ae) && existsSync(join(PUB, rel + '.gz')) ? 'gz' : '';
  res.setHeader('Vary', 'Accept-Encoding');
  res.setHeader('Cache-Control', hashed(rel) ? 'public, max-age=31536000, immutable' : 'no-cache');
  res.type(rel.split('.').pop());
  if (enc) res.setHeader('Content-Encoding', enc === 'br' ? 'br' : 'gzip');
  res.sendFile(join(PUB, rel + (enc ? '.' + enc : '')));
}
app.get(/^\/[\w.-]+\.(js|css|html)$/, (req, res, next) => {
  const rel = req.path.slice(1);
  if (!existsSync(join(PUB, rel))) return next();
  sendBuilt(req, res, rel);
});
app.use('/assets', express.static(join(PUB, 'assets'), { maxAge: '365d', immutable: true }));
app.use(express.static(PUB, { maxAge: PROD ? '7d' : 0, index: false }));
// With PUBLIC_URL set, link previews (X, WhatsApp, LinkedIn) get an absolute image address.
const SITE = (env.PUBLIC_URL || '').replace(/\/$/, '');
let indexPage = null;
function servedIndex() {
  if (indexPage) return indexPage;
  const file = join(PUB, 'index.html');
  if (!existsSync(file)) return null;
  const html = Buffer.from(readFileSync(file, 'utf8').replaceAll('content="/share-card.jpg"', `content="${SITE}/share-card.jpg"`));
  indexPage = { html, br: zlib.brotliCompressSync(html), gz: zlib.gzipSync(html) };
  return indexPage;
}
app.get('*', (req, res) => {
  const p = SITE && servedIndex();
  if (!p) return sendBuilt(req, res, 'index.html');
  const ae = String(req.headers['accept-encoding'] || '');
  res.setHeader('Vary', 'Accept-Encoding'); res.setHeader('Cache-Control', 'no-cache'); res.type('html');
  if (/\bbr\b/.test(ae)) { res.setHeader('Content-Encoding', 'br'); return res.end(p.br); }
  if (/\bgzip\b/.test(ae)) { res.setHeader('Content-Encoding', 'gzip'); return res.end(p.gz); }
  res.end(p.html);
});

// ---------- Live presence over WebSocket ----------
const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
const presence = createPresence({ limit: WORLD_HALF + 50, max: Number(env.MAX_PLAYERS || 2000) });
wss.on('connection', (ws, req) => {
  const uid = sessionUser(req);
  const u = uid ? db.users[uid] : null;
  if (!presence.join(ws, { name: u ? u.name : 'Guest', avatar: u ? u.avatar : null, equip: u ? u.equip : null })) return ws.close(1013, 'busy');
  ws.on('message', (m) => presence.message(ws, m));
  ws.on('close', () => presence.leave(ws));
});
setInterval(() => presence.tick(), 200).unref();

// ---------- Housekeeping ----------
setInterval(() => {
  const released = E.sweepInactive(db, now());
  for (const [t, s] of Object.entries(db.auth.sessions)) if (s.exp < now()) delete db.auth.sessions[t];
  for (const [id, o] of Object.entries(db.orders)) if (o.status === 'created' && now() - o.at > 86400000) delete db.orders[id];
  if (released.length) console.log(`Released ${released.length} inactive plots`);
  store.save();
}, 3600000).unref();

const shutdown = () => { store.flush(); process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);

server.listen(PORT, () => console.log(`Business City on http://localhost:${PORT}  (payments: ${RZP_ID ? 'Razorpay' : MOCK_PAY ? 'mock' : 'off'})`));
export { app, server };
