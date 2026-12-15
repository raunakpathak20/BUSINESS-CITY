// Demo backend: the real rules engine running in the browser, saved to localStorage.
// It lets anyone try the city with no server. Data stays in this browser only.
import * as E from '../../../shared/engine.js';

const KEY = 'bc.db.v5', UKEY = 'bc.uid.v5'; // v5: no sample startups, 144 open plots (104 standard, 40 premium)

// The demo city starts empty: every plot is open and no sample startups are added. `demo` stays on,
// because no money moves in the browser demo and the UI says so.
function freshCity() { const db = E.emptyDB(); db.demo = true; return E.ensureResidents(db, Date.now()); }

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const db = JSON.parse(raw); if (db && db.v === 2) return E.ensureResidents(E.migrate(db), Date.now()); }
  } catch {}
  return freshCity();
}

export function createLocalApi() {
  let db = load();
  let uid = null;
  try { uid = localStorage.getItem(UKEY); } catch {}
  if (uid && !db.users[uid]) uid = null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
  const now = () => Date.now();
  const run = (fn) => { const r = fn(); save(); return Promise.resolve(r); };
  const need = () => { if (!uid) throw new E.AppError('auth', 'Please sign in first.', 401); return uid; };
  E.sweepInactive(db, now()); save();

  return {
    mode: 'local',
    async me() {
      if (!uid) return null;
      const t = E.touch(db, uid, now()); save();
      return { user: E.publicUser(db, uid), journey: E.founderJourney(db, uid), checkin: t };
    },
    async signUp({ name, ref, via }) { const u = E.createUser(db, { name, ref, via, now: now() }); uid = u.id; try { localStorage.setItem(UKEY, uid); } catch {} save(); return this.me(); },
    async signIn(d) { return this.signUp(d); },
    async signOut() { uid = null; try { localStorage.removeItem(UKEY); } catch {} },
    async resetDemo() { db = freshCity(); uid = null; try { localStorage.removeItem(UKEY); } catch {} save(); },
    city: () => Promise.resolve(E.publicCity(db, now())),
    building: (id) => Promise.resolve(E.publicBuilding(db, id, uid, now())),
    claim: (plotId) => run(() => E.claimPlot(db, need(), plotId, now()).id),
    save: (bid, patch) => run(() => E.publicBuilding(db, E.updateBuilding(db, need(), bid, patch, now()).id, uid, now())),
    visit: (bid) => run(() => E.recordVisit(db, uid, bid, now())),
    district: (d) => run(() => E.recordDistrict(db, uid, d, now())),
    click: (bid, pid) => run(() => E.recordClick(db, uid, bid, pid, now())),
    review: (bid, r) => run(() => E.addReview(db, need(), bid, r, now())),
    redeem: (bid) => run(() => E.redeemPerk(db, need(), bid, now())),
    quests: () => Promise.resolve(uid ? E.questStatus(db, uid, now()) : []),
    leaderboard: () => Promise.resolve(E.leaderboard(db, now())),
    analytics: (bid) => run(() => E.analytics(db, need(), bid, now())),
    listings: () => Promise.resolve(E.listings(db)),
    createListing: (bid, d) => run(() => E.createListing(db, need(), bid, d, now())),
    closeListing: (bid) => run(() => E.closeListing(db, need(), bid)),
    inquire: (lid, msg) => run(() => E.inquire(db, need(), lid, msg, now())),
    pitches: () => Promise.resolve(E.pitches(db, uid, now())),
    applyPitch: (bid, d) => run(() => E.applyPitch(db, need(), bid, d, now())),
    vote: (pid) => run(() => E.votePitch(db, need(), pid, now())),
    feed: () => Promise.resolve(E.feed(db, 30)),
    shared: (bid) => run(() => E.markShared(db, need(), bid)),
    avatar: (c) => run(() => E.setAvatar(db, need(), c)),
    report: (bid, reason) => run(() => E.addReport(db, uid, bid, reason, now())),
    // Visitor traffic engine
    deals: () => Promise.resolve(E.deals(db, uid, now())),
    claimDeal: (bid) => run(() => E.claimDeal(db, need(), bid, now())),
    collectDrop: (bid) => run(() => E.collectDrop(db, need(), bid, now())),
    passport: () => Promise.resolve(uid ? E.passport(db, uid) : null),
    landmark: (id) => run(() => E.stampLandmark(db, uid, id, now())),
    arrival: (bid) => run(() => E.recordArrival(db, uid, bid, now())),
    crowd: () => Promise.resolve(E.crowdBoard(db, now())),
    jobs: () => Promise.resolve(E.jobsBoard(db, now())),
    race: (ms, course) => run(() => E.recordRace(db, need(), ms, now(), course)),
    raceBoard: (course) => Promise.resolve(E.raceBoard(db, now(), course)),
    // Waitlist, plot phases, vehicle looks and notes
    joinWaitlist: (d) => run(() => E.joinWaitlist(db, need(), d, now())),
    leaveWaitlist: () => run(() => E.leaveWaitlist(db, need())),
    unlockCosmetic: (id) => run(() => E.unlockCosmetic(db, need(), id)),
    equipCosmetic: (id) => run(() => E.equipCosmetic(db, need(), id)),
    readNote: (id) => run(() => E.readNote(db, need(), id)),
    // Demo only: in the live city the owner opens a phase with POST /api/admin/phase.
    demoOpenPhase: () => run(() => E.openPhase(db, (db.phase || 1) + 1, now())),
    // Website import needs the server (it fetches the page); the demo has none.
    async importSite() { throw new E.AppError('server', 'Importing from a website needs the live server. Fill in the details by hand for now.'); },
    // Demo checkout: validates the purchase with the real rules, then asks the UI to confirm.
    // No money moves in demo mode, and the UI says so plainly.
    async checkout(sku, target, extra = {}) {
      E.canPurchase(db, need(), sku, target, now());
      return { demo: true, sku: E.priceOf(sku), confirm: () => run(() => E.applyPurchase(db, uid, sku, target, now(), { provider: 'demo', ...extra })) };
    },
    async verify() { throw new E.AppError('server', 'Domain verification needs the live server (it checks your DNS). It works once deployed.'); },
  };
}
