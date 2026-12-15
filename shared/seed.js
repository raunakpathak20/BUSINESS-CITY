// Demo content: fictional startups, clearly flagged `demo: true` and labelled "Sample" in the UI.
// Used by the in-browser demo, and by the server only when SEED_DEMO=1.
// Never show sample numbers as real ones in production (see docs/RESEARCH.md: no fake social proof).

import { emptyDB, migrate, createUser, updateBuilding, addReview, createListing, applyPitch, votePitch, recordVisit, recordClick, recordArrival, dayKey, weekKey } from './engine.js';
import { generatePlots } from './config.js';

const P = (name, desc, price, badge, floor = 2) => ({ name, desc, price, url: `https://example.com/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, badge, floor });

// Each sample HQ gets a look that fits its business, so every street shows a different style.
const LOOKS = {
'Lumen AI': {
'template': 'spire',
'category': 'ai',
'roof': 'antenna',
'sign': 'crown',
'ground': 'lobby'
},
'Visionary Labs': {
'template': 'neo',
'category': 'ai',
'ground': 'showroom',
'sign': 'blade',
'roof': 'solar'
},
'Tokenwise': {
'template': 'cube',
'category': 'ai',
'roof': 'logo',
'screen': 'own'
},
'PaisaPilot': {
'template': 'glass',
'category': 'finance',
'roof': 'garden',
'sign': 'crown'
},
'LedgerLoop': {
'template': 'brick',
'category': 'finance',
'roof': 'watertower'
},
'ShipFast': {
'template': 'neo',
'category': 'tech',
'roof': 'helipad',
'sign': 'crown'
},
'Formly': {
'template': 'cube',
'category': 'tech',
'roof': 'solar',
'ground': 'showroom',
'screen': 'own'
},
'Deskbird HQ': {
'template': 'glass',
'category': 'tech',
'roof': 'none'
},
'Chai Republic': {
'template': 'retro',
'category': 'food',
'ground': 'cafe',
'roof': 'garden',
'sign': 'blade'
},
'Threadline': {
'template': 'brick',
'category': 'fashion',
'ground': 'shop',
'sign': 'blade',
'roof': 'watertower'
},
'Glow Theory': {
'template': 'eco',
'category': 'beauty',
'ground': 'shop',
'roof': 'garden'
},
'Pixel Dhaba': {
'template': 'arcade',
'category': 'gaming',
'ground': 'showroom',
'sign': 'blade',
'roof': 'antenna',
'primary': '#26232e',
'accent': '#ffd166'
},
'ArenaOne': {
'template': 'arcade',
'category': 'gaming',
'roof': 'antenna',
'sign': 'crown',
'screen': 'own'
},
'The Founder Files': {
'template': 'studio',
'category': 'creator',
'ground': 'studio',
'primary': '#c9704f',
'accent': '#f2b705'
},
'SkillSprint': {
'template': 'stone',
'category': 'education',
'roof': 'watertower',
'primary': '#e3d6bd'
},
'Northstar Ventures': {
'template': 'bank',
'category': 'investor',
'roof': 'spire',
'sign': 'crown'
},
'Garage Angels': {
'template': 'brick',
'category': 'investor',
'ground': 'lobby',
'roof': 'none'
},
'LawLite': {
'template': 'stone',
'category': 'agency',
'roof': 'none',
'primary': '#e6dcc8',
'accent': '#6b4f2a'
},
'HireHive': {
'template': 'neo',
'category': 'agency',
'roof': 'solar',
'ground': 'lobby'
},
'Brandsmith': {
'template': 'studio',
'category': 'agency',
'ground': 'studio',
'sign': 'blade'
}
};

const STARTUPS = [
  { d: 'A', name: 'Lumen AI', tagline: 'Meeting notes that write your follow-ups', template: 'glass', floors: 6, roof: 'helipad', status: 'raising', primary: '#9ec5e8', accent: '#20344d',
    products: [P('Lumen Notes', 'Live transcription and action items for every call.', '₹799/mo', 'Bestseller'), P('Lumen API', 'Speech-to-insight API for developers.', 'Usage based', 'New'), P('Lumen for Sales', 'CRM-ready call summaries.', '₹1,499/mo', '')],
    metrics: [{ label: 'Teams', value: '1,200+' }, { label: 'Hours saved/wk', value: '9' }], jobs: [{ title: 'ML Engineer', type: 'Full-time' }] },
  { d: 'A', name: 'Visionary Labs', tagline: 'Computer vision for factory floors', template: 'neo', floors: 4, roof: 'antenna', status: 'hiring', primary: '#eef1f5', accent: '#7b61ff',
    products: [P('DefectEye', 'Spots manufacturing defects in real time.', 'Contact sales', ''), P('SafeZone', 'PPE compliance alerts from CCTV.', '₹4,999/mo', '')],
    metrics: [{ label: 'Factories', value: '38' }], jobs: [{ title: 'Edge AI Engineer', type: 'Full-time' }, { title: 'Sales Lead', type: 'Full-time' }] },
  { d: 'A', name: 'Tokenwise', tagline: 'Cut your LLM bill in half', template: 'cube', floors: 2, roof: 'logo', status: 'open', primary: '#f7f7f2', accent: '#111111',
    products: [P('Tokenwise Router', 'Routes prompts to the cheapest model that passes your evals.', 'Free tier', 'Free')] },
  { d: 'F', name: 'PaisaPilot', tagline: 'Autopilot savings for first-jobbers', template: 'glass', floors: 5, roof: 'garden', status: 'open', primary: '#a8dcc8', accent: '#0b5d45',
    products: [P('Round-up Saver', 'Saves spare change from every UPI payment.', 'Free', 'Free'), P('Goal Jars', 'Named goals with auto-transfers.', 'Free', ''), P('PaisaPilot Plus', 'Tax-saving autopilot.', '₹99/mo', 'Popular')],
    metrics: [{ label: 'Savers', value: '84k' }, { label: 'Saved', value: '₹21 Cr' }] },
  { d: 'F', name: 'LedgerLoop', tagline: 'GST-ready invoicing for freelancers', template: 'brick', floors: 2, roof: 'none', status: 'forsale', primary: '#9c4a36', accent: '#f1e3c8',
    products: [P('LedgerLoop Invoices', 'Invoices, reminders and GST reports.', '₹299/mo', '')],
    listing: { asking: 4500000, mrr: 180000, ageMonths: 30, reason: 'The founders are joining a larger fintech.', includes: 'Code, domain, 2,100 users, brand assets' } },
  { d: 'S', name: 'ShipFast', tagline: 'Deploy previews for every pull request', template: 'neo', floors: 7, roof: 'helipad', status: 'hiring', primary: '#e9edf2', accent: '#2f6bff',
    products: [P('ShipFast Cloud', 'Preview environments in 40 seconds.', '$29/mo', 'Bestseller'), P('ShipFast CLI', 'Open-source deploy CLI.', 'Free', 'Open source')],
    metrics: [{ label: 'Deploys/day', value: '52k' }], jobs: [{ title: 'Platform Engineer', type: 'Remote' }] },
  { d: 'S', name: 'Formly', tagline: 'Forms your customers actually finish', template: 'cube', floors: 3, roof: 'logo', status: 'open', primary: '#fff7e8', accent: '#ff6b3d',
    products: [P('Formly Builder', 'Conversational forms with logic.', 'Free to start', 'Free'), P('Formly Pay', 'Collect UPI and card payments in forms.', '2% / txn', '')] },
  { d: 'S', name: 'Deskbird HQ', tagline: 'Hybrid office seat booking', template: 'glass', floors: 2, roof: 'none', status: 'acquiring', primary: '#b9cce0', accent: '#203040',
    products: [P('Seat Booker', 'Book desks and rooms from Slack.', '₹149/seat', '')] },
  { d: 'D', name: 'Chai Republic', tagline: 'Single-estate chai, delivered fresh', template: 'retro', floors: 3, roof: 'garden', status: 'open', primary: '#f4d35e', accent: '#b5523b',
    products: [P('Masala Chai Kit', 'Hand-pounded spices, Assam CTC.', '₹449', 'Bestseller'), P('Kulhad Set', 'Six clay cups, fired in Khurja.', '₹599', ''), P('Chai Subscription', 'Fresh blend every month.', '₹399/mo', 'Save 20%')],
    metrics: [{ label: 'Cups brewed', value: '2.4M' }], perk: { text: '15% off your first order', code: 'CITYCHAI15', cost: 40 } },
  { d: 'D', name: 'Threadline', tagline: 'Everyday cotton, honestly priced', template: 'brick', floors: 4, roof: 'logo', status: 'open', primary: '#c06c52', accent: '#2b2b2b',
    products: [P('Oxford Shirt', '100% cotton, 4 colours.', '₹1,299', ''), P('Linen Kurta', 'Breathable summer linen.', '₹1,599', 'New')],
    perk: { text: 'Free shipping code', code: 'THREADCITY', cost: 30 } },
  { d: 'D', name: 'Glow Theory', tagline: 'Skincare for Indian summers', template: 'eco', floors: 2, roof: 'garden', status: 'raising', primary: '#e8d5c4', accent: '#3a7d44',
    products: [P('Sunscreen Gel SPF 50', 'No white cast, no grease.', '₹549', 'Bestseller'), P('Niacinamide Serum', '10% niacinamide + zinc.', '₹699', '')] },
  { d: 'G', name: 'Pixel Dhaba', tagline: 'Cosy cooking games from Pune', template: 'retro', floors: 3, roof: 'antenna', status: 'hiring', primary: '#ffd166', accent: '#e0399a',
    products: [P('Midnight Maggi', 'A cosy cooking sim. Steam wishlist open.', '₹299', 'Wishlist')], jobs: [{ title: '2D Artist', type: 'Contract' }] },
  { d: 'G', name: 'ArenaOne', tagline: 'Esports tournaments for college teams', template: 'neo', floors: 5, roof: 'helipad', status: 'open', primary: '#20202a', accent: '#e0399a',
    products: [P('Campus Cup', 'Inter-college tournaments every month.', 'Free entry', 'Free'), P('ArenaOne Pro', 'Team analytics and scrims.', '₹199/mo', '')] },
  { d: 'C', name: 'The Founder Files', tagline: 'A weekly newsletter of real startup numbers', template: 'cube', floors: 2, roof: 'none', status: 'open', primary: '#fdfdfb', accent: '#f2b705',
    products: [P('Newsletter', 'Every Sunday. 41k readers.', 'Free', 'Free'), P('Deep Dives', 'Paid teardown reports.', '₹2,499/yr', '')], perk: { text: '1 month of Deep Dives free', code: 'FILES30', cost: 60 } },
  { d: 'C', name: 'SkillSprint', tagline: 'Six-week cohorts that end in a job', template: 'eco', floors: 4, roof: 'garden', status: 'open', primary: '#d8c3a5', accent: '#2f6bff',
    products: [P('Product Design Cohort', 'Six weeks, real briefs, a portfolio.', '₹24,999', 'Next: Jan'), P('Data Analyst Cohort', 'SQL, Python, dashboards.', '₹19,999', '')] },
  { d: 'V', name: 'Northstar Ventures', tagline: 'Pre-seed cheques for Indian B2B', template: 'glass', floors: 8, roof: 'helipad', status: 'open', primary: '#2a2a2a', accent: '#c9a227',
    products: [P('Office Hours', 'Book 20 minutes with a partner.', 'Free', 'Open')], metrics: [{ label: 'Cheque size', value: '₹50L–2Cr' }] },
  { d: 'V', name: 'Garage Angels', tagline: 'A syndicate of 300 operator angels', template: 'brick', floors: 3, roof: 'none', status: 'open', primary: '#5b3a29', accent: '#f1e3c8',
    products: [P('Apply to pitch', 'Monthly demo day.', 'Free', '')] },
  { d: 'X', name: 'LawLite', tagline: 'Startup legal, fixed fees', template: 'cube', floors: 2, roof: 'logo', status: 'open', primary: '#f2efe9', accent: '#8a6d4b',
    products: [P('Incorporation', 'Pvt Ltd in 10 days.', '₹14,999', ''), P('ESOP Policy', 'Board-ready ESOP docs.', '₹24,999', '')], perk: { text: 'Free 30-min consult', code: 'LAWCITY', cost: 50 } },
  { d: 'X', name: 'HireHive', tagline: 'Pre-vetted engineers in 7 days', template: 'neo', floors: 3, roof: 'antenna', status: 'open', primary: '#eef1f5', accent: '#8a6d4b',
    products: [P('Hire a Dev', 'Shortlist in 72 hours.', '8.33% of CTC', '')] },
  { d: 'X', name: 'Brandsmith', tagline: 'Brand identity sprints for seed-stage teams', template: 'retro', floors: 2, roof: 'none', status: 'forsale', primary: '#ee964b', accent: '#1b1b1b',
    products: [P('Identity Sprint', 'Logo, type, colours in 10 days.', '₹1.5L', '')],
    listing: { asking: 1200000, mrr: 60000, ageMonths: 48, reason: 'The founder is moving abroad.', includes: 'Client list, portfolio, domain, templates' } },
];

const REVIEWERS = ['Aarav', 'Diya', 'Kabir', 'Meera', 'Rohan', 'Sara', 'Vikram', 'Ananya', 'Ishaan', 'Zoya'];
const REVIEW_TEXT = [
  'Clear product, and the founder replied within an hour.',
  'Used it for a month. It does what it says on the tin.',
  'Great value for an early team like ours.',
  'Onboarding could be smoother, but support is excellent.',
  'Exactly what I was looking for. Bookmarked.',
];

// A few samples show off the rooftop billboard and the owner's own screen message.
const SIGNS_DEMO = {
  'PaisaPilot': { roofSign: { on: true, text: 'PaisaPilot', sub: 'Your money, on autopilot', bg: '#0b3d2e', fg: '#ffffff', logo: true } },
  'Chai Republic': { roofSign: { on: true, text: 'Chai Republic', sub: 'Fresh chai, every street', bg: '#9c4a1a', fg: '#fff4e0', logo: true } },
  'ShipFast': { roofSign: { on: true, text: 'Ship faster', sub: 'Preview every PR in 40 seconds', bg: '#111111', fg: '#b8f5d0', logo: true },
    screen: 'custom', screenMsg: { title: 'Deploy previews in 40 s', text: 'Every pull request gets its own live link. Free for open source.', bg: '#111111', fg: '#b8f5d0' } },
  'Glow Theory': { roofSign: { on: true, text: 'Glow Theory', sub: 'SPF 50, no white cast', bg: '#f6d6e0', fg: '#5a1f33', logo: true } },
  'ArenaOne': { roofSign: { on: true, text: 'ArenaOne', sub: 'Esports nights · Fridays', bg: '#1a1033', fg: '#ffffff', logo: true } },
  'Formly': { screen: 'custom', screenMsg: { title: 'Forms people finish', text: 'Templates that convert, made in minutes.', bg: '#2f6bff', fg: '#ffffff' } },
};

export function seedDemo(now = Date.now()) {
  const db = emptyDB();
  db.demo = true;
  const plots = generatePlots();
  const used = new Set();
  const reviewers = REVIEWERS.map((n) => createUser(db, { name: n, now }));
  let rnd = 7; const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);

  // Stable addresses across JS engines so a shared demo link always leads
  // to the same showroom. A randomized sort comparator broke those links.
  const addresses = ['003', '100', '102', '213', '312', '402', '513', '510',
    '123', '130', '133', '422', '432', '053', '041', '240', '341', '452', '542', '450'];
  for (const [index, s] of STARTUPS.entries()) {
    const owner = createUser(db, { name: s.name.split(' ')[0] + ' Team', now });
    const plot = plots.find(p => p.id === 'p' + addresses[index] && p.district === s.d);
    if (!plot || used.has(plot.id)) throw new Error('Invalid sample address for ' + s.name);
    used.add(plot.id);
    const bid = 'demo' + plot.id;
    db.buildings[bid] = {
      id: bid, plotId: plot.id, ownerId: owner.id, district: s.d, name: '', tagline: '', template: s.template, primary: s.primary, accent: s.accent,
      floors: 1, roof: 'none', status: 'open', website: '', logo: null, story: '', board: { headline: 'Welcome', announcement: '', metrics: [] },
      products: [], team: [], jobs: [], perk: null, ent: { floors: [{ n: 12, until: now + 3650 * 86400000 }], pro: now + 3650 * 86400000, featured: 0 },
      verified: rand() > 0.4, verifyToken: 'demo', createdAt: now - 20 * 86400000, updatedAt: now, openedAt: 0, lastActive: now, archived: false, demo: true, shareCount: 1,
    };
    db.plots[plot.id] = { ownerId: owner.id, buildingId: bid, kind: 'free', paidUntil: 0, at: now };
    owner.plots.push(plot.id);
    updateBuilding(db, owner.id, bid, {
      name: s.name, tagline: s.tagline, floors: s.floors, roof: s.roof, website: `https://example.com/${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      story: `${s.name} started with a simple question: why is this still so hard? Today we build for people who want it done right, and we show our work in public. Walk around, try our products, and tell us what you think.`,
      board: { headline: s.tagline, announcement: s.status === 'hiring' ? 'We are hiring. See the jobs board on floor 1.' : 'New this month: check floor 2.', metrics: s.metrics || [] },
      products: s.products.map((p, i) => ({ ...p, id: 'item' + (i + 1) })), team: [{ name: 'Founder', role: 'CEO' }, { name: 'Co-founder', role: 'CTO' }], jobs: s.jobs || [], perk: s.perk || null,
      screen: 'network', sign: 'fascia', ...(LOOKS[s.name] || {}), ...(SIGNS_DEMO[s.name] || {}),
    }, now - 30 * 86400000);
    db.buildings[bid].openedAt = now - Math.floor(rand() * 10 + 3) * 86400000;
    if (s.status !== 'forsale') db.buildings[bid].status = s.status;
    if (s.listing) createListing(db, owner.id, bid, s.listing, now - 5 * 86400000);

    // Sample engagement so the Skyline and analytics have something to show.
    const pop = Math.floor(rand() * 9) + 2;
    for (let day = 0; day < 7; day++) {
      const t = now - day * 86400000;
      for (let v = 0; v < pop; v++) {
        const r = reviewers[(v + day) % reviewers.length];
        recordVisit(db, r.id, bid, t);
        if (rand() > 0.55 && db.buildings[bid].products[0]) recordClick(db, r.id, bid, db.buildings[bid].products[Math.floor(rand() * db.buildings[bid].products.length)].id, t);
      }
    }
    const nrev = Math.floor(rand() * 4);
    for (let k = 0; k < nrev; k++) {
      try { addReview(db, reviewers[(k * 3 + pop) % reviewers.length].id, bid, { rating: 4 + (rand() > 0.6 ? 1 : 0), text: REVIEW_TEXT[(k + pop) % REVIEW_TEXT.length] }, now - k * 86400000); } catch {}
    }
  }
  // Pitch battle with a few entries and votes.
  const named = Object.values(db.buildings).filter((b) => ['raising', 'hiring'].includes(b.status)).slice(0, 4);
  const pts = named.map((b) => applyPitch(db, b.ownerId, b.id, { title: b.tagline }, now));
  pts.forEach((p, i) => { for (let v = 0; v < 6 - i * 1; v++) { try { votePitch(db, reviewers[(v + i * 2) % reviewers.length].id, p.id, now); } catch {} } });
  // Sample screen ads (flagged demo like everything else here). Real ads come only from paid bookings.
  const byName = (n) => Object.values(db.buildings).find((b) => b.name === n);
  [['Chai Republic', 'Fresh chai kits · 15% off with CITYCHAI15'], ['ShipFast', 'Preview every PR in 40 seconds'], ['Glow Theory', 'SPF 50 with no white cast']].forEach(([n, text], i) => {
    const b = byName(n); if (b) db.screenAds.push({ bid: b.id, text, until: now + (5 - i) * 86400000, at: now, demo: true });
  });
  // Sample City Deals: they unlock when a visitor walks in. Free ones sort first.
  [['Chai Republic', 'Chai sampler on the house with your first order', 'CHAICITY', false], ['Formly', 'Free Pro plan for 3 months', 'FORMLYCITY', true],
    ['Threadline', 'Flat 20% off your first shirt', 'THREAD20', false], ['ArenaOne', 'Free team slot in Campus Cup', 'ARENAFREE', true],
    ['SkillSprint', '₹3,000 off the next cohort', 'SPRINT3K', false], ['Glow Theory', 'Buy 1 get 1 on sunscreen', 'GLOWB1G1', false],
    ['LawLite', 'Free trademark search', 'LAWTM', true], ['ShipFast', '2 months of ShipFast Cloud free', 'SHIP2', true]].forEach(([n, title, code, free]) => {
    const b = byName(n); if (b) updateBuilding(db, b.ownerId, b.id, { deal: { title, code, free, days: 30 } }, now);
  });
  // Sample Crowd Puller credit so the board is not empty on day one (demo only).
  [['Chai Republic', 34, 3], ['The Founder Files', 51, 6], ['ShipFast', 22, 2], ['Pixel Dhaba', 18, 1]].forEach(([n, a, sg]) => {
    const b = byName(n); if (b) { recordArrival(db, null, b.id, now); const e = db.crowd[weekKey(now)][b.id]; e.arrivals = a; e.signups = sg; }
  });
  // Reset sample reviewers' coins/quests so they do not leak into anything visible.
  for (const r of reviewers) { r.coins = 0; r.passport = { d: [], l: [], hq: [], rings: false, citizen: false }; }
  db.userDays = {}; db.userWeeks = {};
  db.feed.forEach((f, i) => { f.at = now - i * 3600000; });
  db.seededAt = dayKey(now);
  migrate(db);
  return db;
}
