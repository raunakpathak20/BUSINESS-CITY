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
import * as E from '../shared/engine.js';
import { SKUS, WORLD_HALF } from '../shared/config.js';
import { openStore } from './store.js';
import { mountSeo } from './seo.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const PORT = Number(env.PORT || 8080);
const PROD = env.NODE_ENV === 'production';
const COOKIE_SECURE = env.COOKIE_SECURE === '1' || PROD;
const RZP_ID = env.RAZORPAY_KEY_ID || '', RZP_SECRET = env.RAZORPAY_KEY_SECRET || '', RZP_WEBHOOK = env.RAZORPAY_WEBHOOK_SECRET || '';
const MOCK_PAY = !RZP_ID && (env.PAYMENTS_MODE === 'mock' || !PROD);
const ADMIN_TOKEN = env.ADMIN_TOKEN || '';

const store = openStore(env.DATA_DIR || join(ROOT, 'data'), { seed: env.SEED_DEMO === '1' });
const db = store.db;
const now = () => Date.now();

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
app.use('/api', limit('api', 240, 60000));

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

app.get('/api/health', (req, res) => res.json({ ok: true, users: Object.keys(db.users).length, payments: RZP_ID ? 'razorpay' : MOCK_PAY ? 'mock' : 'off' }));

// Auth
app.post('/api/auth/signup', limit('auth', 10, 60000), h((req, _u, res) => {
  const { name, email, password, ref, via } = req.body || {};
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) || em.length > 120) throw new E.AppError('email', 'Enter a valid email address.');
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw new E.AppError('password', 'Use a password of at least 8 characters.');
  if (db.auth.emails[em]) throw new E.AppError('exists', 'That email already has an account. Sign in instead.', 409);
  const u = E.createUser(db, { name, email: em, ref, via: typeof via === 'string' ? via.slice(0, 40) : '', now: now() });
  db.auth.emails[em] = { uid: u.id, ...hashPassword(password) };
  startSession(res, u.id);
  E.touch(db, u.id, now());
  return { user: E.publicUser(db, u.id), journey: E.founderJourney(db, u.id) };
}));
app.post('/api/auth/login', limit('auth', 10, 60000), h((req, _u, res) => {
  const em = String(req.body?.email || '').trim().toLowerCase();
  const rec = db.auth.emails[em];
  if (!rec || typeof req.body?.password !== 'string' || !checkPassword(req.body.password, rec)) throw new E.AppError('login', 'Email or password is wrong.', 401);
  startSession(res, rec.uid);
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

// City
app.get('/api/city', h(() => E.publicCity(db, now()), { write: false }));
app.get('/api/buildings/:id', h((req, uid) => E.publicBuilding(db, req.params.id, uid, now()), { write: false }));
app.post('/api/plots/:id/claim', limit('claim', 10, 60000), h((req, uid) => ({ buildingId: E.claimPlot(db, uid, req.params.id, now()).id }), { auth: true }));
app.patch('/api/buildings/:id', h((req, uid) => E.publicBuilding(db, E.updateBuilding(db, uid, req.params.id, req.body, now()).id, uid, now()), { auth: true }));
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
app.post('/api/race', limit('race', 20, 3600000), h((req, uid) => E.recordRace(db, uid, req.body?.ms, now()), { auth: true }));
app.get('/api/race', h(() => E.raceBoard(db, now()), { write: false }));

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

app.use('/api', (req, res) => res.status(404).json({ code: 'not_found', message: 'No such endpoint.' }));

// ---------- Static app ----------
// Crawlable pages: /b/:id, /city, /deals, /jobs, sitemap.xml, robots.txt and the website badge.
mountSeo(app, {
  db, E, now, publicUrl: (env.PUBLIC_URL || '').replace(/\/$/, ''),
  onArrival: (req, bid) => { const k = `${req.ip}:${bid}`; if (arrivals.has(k)) return; arrivals.add(k); try { E.recordArrival(db, null, bid, now()); store.save(); } catch {} },
});
app.use(express.static(join(ROOT, 'public'), { maxAge: PROD ? '1h' : 0, index: 'index.html' }));
app.get('*', (req, res) => res.sendFile(join(ROOT, 'public', 'index.html')));

// ---------- Live presence over WebSocket ----------
const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
const PRESENCE_LIMIT = WORLD_HALF + 50;
const players = new Map(); // ws -> state
wss.on('connection', (ws, req) => {
  if (players.size > 2000) return ws.close(1013, 'busy');
  const uid = sessionUser(req);
  const u = uid ? db.users[uid] : null;
  const st = { id: crypto.randomBytes(4).toString('hex'), name: u ? u.name : 'Guest', avatar: u ? u.avatar : { body: '#888888', head: '#f1c27d' }, x: 0, z: 40, r: 0, inside: true, last: now() };
  players.set(ws, st);
  ws.on('message', (m) => {
    let d; try { d = JSON.parse(m); } catch { return; }
    if (d.t === 'pos' && Number.isFinite(d.x) && Number.isFinite(d.z)) {
      st.x = Math.max(-PRESENCE_LIMIT, Math.min(PRESENCE_LIMIT, d.x));
      st.z = Math.max(-PRESENCE_LIMIT, Math.min(PRESENCE_LIMIT, d.z));
      st.r = Number.isFinite(d.r) ? d.r : 0;
      st.inside = !!d.inside;
      st.m = ['walk', 'bike', 'car', 'jet'].includes(d.m) ? d.m : 'walk';
      st.y = Math.max(0, Math.min(450, Number(d.y) || 0));
      st.last = now();
    }
  });
  ws.on('close', () => players.delete(ws));
});
setInterval(() => {
  const all = [...players.entries()];
  for (const [ws, me] of all) {
    if (ws.readyState !== 1) continue;
    // Send the 60 nearest people, not everyone: it keeps bandwidth flat as the city grows.
    const near = all.filter(([w]) => w !== ws).map(([, p]) => p)
      .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)).slice(0, 60)
      .map(({ id, name, avatar, x, z, y, r, inside, m }) => ({ id, name, avatar, x, z, y, r, inside, m }));
    ws.send(JSON.stringify({ t: 'state', count: players.size, players: near }));
  }
}, 200).unref();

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
