// Business City: shared configuration.
// Used by the browser client, the local demo engine and the Node server, so
// pricing, layout and rules can never drift apart between front and back end.
// Every number here is a starting point you can tune. See docs/FEATURE_PLAYBOOK.md.

export const CITY = {
  N: 6,          // blocks per side
  BLOCK: 80,     // block size (world units)
  ROAD: 20,      // road width
  PITCH: 100,    // BLOCK + ROAD
  PLOT: 36,      // one "square space" (plot) edge
  FOOT: 28,      // building footprint on a plot
  FLOOR_H: 4.5, GROUND_H: 6,    // height of one floor
};

// Rows = z (north to south), columns = x (west to east). P = central plaza.
export const DISTRICT_MAP = [
  'AAFFSS',
  'AAFFSS',
  'DDPPGG',
  'DDPPGG',
  'CCVVXX',
  'CCVVXX',
];

export const DISTRICTS = {
  A: { id: 'A', name: 'AI Valley', color: '#7b61ff', blurb: 'AI, ML, data and deep-tech startups.' },
  F: { id: 'F', name: 'Fintech Avenue', color: '#00a37a', blurb: 'Payments, lending, wealth, insurance and crypto.' },
  S: { id: 'S', name: 'SaaS Street', color: '#2f6bff', blurb: 'B2B software, dev tools and productivity.' },
  D: { id: 'D', name: 'D2C Bazaar', color: '#ff6b3d', blurb: 'Consumer brands: fashion, food, beauty, home.' },
  G: { id: 'G', name: 'Gaming Arcade', color: '#e0399a', blurb: 'Games, esports, media and entertainment.' },
  C: { id: 'C', name: 'Creator Lane', color: '#f2b705', blurb: 'Creators, communities, education and newsletters.' },
  V: { id: 'V', name: 'Investor Row', color: '#1b1b1b', blurb: 'VCs, angels, accelerators and studios.' },
  X: { id: 'X', name: 'Services Street', color: '#8a6d4b', blurb: 'Agencies, legal, CA, hiring and consultants.' },
};

export function blockCenter(i, j) {
  return { x: (i - (CITY.N - 1) / 2) * CITY.PITCH, z: (j - (CITY.N - 1) / 2) * CITY.PITCH };
}

// A block next to the plaza is "prime": more footfall, so it costs more.
// That is how real estate works, and people already understand it.
function isPrimeBlock(i, j) {
  const di = Math.abs(i - 2.5), dj = Math.abs(j - 2.5);
  return Math.max(di, dj) === 1.5;
}

let _plots = null;
export function generatePlots() {
  if (_plots) return _plots;
  const out = [];
  const off = CITY.PLOT / 2 + 2;
  for (let j = 0; j < CITY.N; j++) {
    for (let i = 0; i < CITY.N; i++) {
      const d = DISTRICT_MAP[j][i];
      if (d === 'P') continue;
      const c = blockCenter(i, j);
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      corners.forEach(([sx, sz], k) => {
        out.push({
          id: `p${i}${j}${k}`,
          i, j, k,
          x: c.x + sx * off,
          z: c.z + sz * off,
          district: d,
          tier: isPrimeBlock(i, j) ? 'prime' : 'standard',
          facing: sz, // the building front faces the road on this z side
        });
      });
    }
  }
  _plots = out;
  return out;
}
export const plotById = (id) => generatePlots().find((p) => p.id === id);

// Plaza landmarks. The x and z values sit inside the 2x2 plaza blocks.
export const LANDMARKS = [
  { id: 'fountain', name: 'Founders Square', x: 0, z: 0, r: 14, panel: 'directory', blurb: 'The heart of the city. Search every startup.' },
  { id: 'stadium', name: 'Pitch Stadium', x: -52, z: -52, r: 26, panel: 'pitch', blurb: 'Weekly pitch battles. Visitors vote.' },
  { id: 'auction', name: 'Auction House', x: 52, z: -52, r: 22, panel: 'market', blurb: 'Startups for sale. Verified data rooms.' },
  { id: 'cityhall', name: 'City Hall', x: -52, z: 52, r: 22, panel: 'ledger', blurb: 'The City Ledger and the Skyline leaderboard.' },
  { id: 'metro', name: 'Metro Station', x: 52, z: 52, r: 20, panel: 'metro', blurb: 'Fast travel to any district.' },
];

export const BILLBOARD_SPOTS = [
  { id: 'bb1', x: -30, z: -88, rot: 0 },
  { id: 'bb2', x: 88, z: -30, rot: -Math.PI / 2 },
  { id: 'bb3', x: 30, z: 88, rot: Math.PI },
  { id: 'bb4', x: -88, z: 30, rot: Math.PI / 2 },
];

export const FREE_FLOORS = 2;
export const MAX_FLOORS = 14;

// Prices in INR (paise in `amount` for the payment gateway).
// The +1 / +3 / +6 floor ladder is a deliberate decoy set (Huber, Payne and Puto 1982):
// +3 is the best value per floor and is marked "Most popular" only if it really is.
export const SKUS = {
  floors1: { id: 'floors1', kind: 'floors', n: 1, days: 30, price: 499, label: '+1 floor', note: '30 days' },
  floors3: { id: 'floors3', kind: 'floors', n: 3, days: 30, price: 999, label: '+3 floors', note: '30 days · best value', badge: 'Best value' },
  floors6: { id: 'floors6', kind: 'floors', n: 6, days: 30, price: 1799, label: '+6 floors (Skyline)', note: '30 days' },
  plotStd: { id: 'plotStd', kind: 'plot', tier: 'standard', days: 30, price: 1999, label: 'Extra plot', note: 'standard · 30 days' },
  plotPrime: { id: 'plotPrime', kind: 'plot', tier: 'prime', days: 30, price: 4999, label: 'Prime plot', note: 'next to the plaza · 30 days' },
  billboard: { id: 'billboard', kind: 'billboard', days: 7, price: 2999, label: 'Plaza billboard', note: '7 days' },
  featured: { id: 'featured', kind: 'featured', days: 7, price: 1499, label: 'Featured on Founders Square', note: '7 days' },
  pro: { id: 'pro', kind: 'pro', days: 30, price: 299, label: 'Analytics Pro', note: '30 days' },
  screenAd: { id: 'screenAd', kind: 'screen', days: 7, price: 1999, label: 'City screen ad', note: '7 days on every LED screen in the city' },
  // Sponsored location, after Pokémon GO's cost-per-visit model: a coin crate appears at your door every day.
  drop: { id: 'drop', kind: 'drop', days: 7, price: 999, label: 'Daily coin drop at your door', note: '7 days · visitors walk to your HQ to collect it' },
};
export const SCREEN_AD_SLOTS = 10;
export const MARKETPLACE_FEE_PCT = 3;

// Architectural styles. Each one has its own massing in client/src/world/buildings.js,
// so two HQs on the same street never look like copies.
export const TEMPLATES = [
  { id: 'glass', name: 'Glass Tower', primary: '#7fa7c9', accent: '#1f3b57', facade: 'glass', windows: 'curtain', blurb: 'Corporate curtain-wall tower' },
  { id: 'spire', name: 'AI Spire', primary: '#9ec5e8', accent: '#7b61ff', facade: 'glass', windows: 'ribbon', blurb: 'Octagonal tower with LED rings' },
  { id: 'bank', name: 'Finance House', primary: '#e8e2d6', accent: '#c9a227', facade: 'stone', windows: 'grid', blurb: 'Stone podium with columns and a glass tower' },
  { id: 'neo', name: 'Tech Campus', primary: '#e9edf2', accent: '#2f6bff', facade: 'metal', windows: 'ribbon', blurb: 'Stacked, offset volumes with terraces' },
  { id: 'cube', name: 'Minimal Cube', primary: '#f2f1ec', accent: '#111111', facade: 'concrete', windows: 'ribbon', blurb: 'Clean white block, one bold stripe' },
  { id: 'brick', name: 'Brick Loft', primary: '#a84b35', accent: '#f1e3c8', facade: 'brick', windows: 'grid', blurb: 'Warehouse loft with cornices' },
  { id: 'stone', name: 'Heritage Stone', primary: '#d9ccb4', accent: '#6b4f2a', facade: 'stone', windows: 'arched', blurb: 'Classic arches and pilasters' },
  { id: 'retro', name: 'Retail Flagship', primary: '#f4efe6', accent: '#ee6c3b', facade: 'concrete', windows: 'grid', blurb: 'Big shop windows and an awning' },
  { id: 'arcade', name: 'Neon Arcade', primary: '#22222b', accent: '#e0399a', facade: 'metal', windows: 'ribbon', blurb: 'Dark facade, neon edges, giant screen' },
  { id: 'studio', name: 'Creator Studio', primary: '#c26a4a', accent: '#f2b705', facade: 'brick', windows: 'grid', blurb: 'Saw-tooth roof studio with a mural wall' },
  { id: 'eco', name: 'Eco Terrace', primary: '#d8c3a5', accent: '#3a7d44', facade: 'wood', windows: 'grid', blurb: 'Timber and green terraces on every floor' },
];
export const templateById = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

export const FACADES = [
  { id: 'glass', name: 'Reflective glass' }, { id: 'concrete', name: 'Fair-faced concrete' }, { id: 'brick', name: 'Red brick' },
  { id: 'stone', name: 'Sandstone' }, { id: 'metal', name: 'Metal panels' }, { id: 'wood', name: 'Timber' },
];
export const WINDOWS = [
  { id: 'curtain', name: 'Full glass curtain wall' }, { id: 'grid', name: 'Punched windows' },
  { id: 'ribbon', name: 'Ribbon windows' }, { id: 'arched', name: 'Arched windows' },
];
export const GROUNDS = [
  { id: 'lobby', name: 'Glass lobby' }, { id: 'shop', name: 'Shop windows + awning' }, { id: 'cafe', name: 'Café with outdoor seating' },
  { id: 'showroom', name: 'Double-height showroom' }, { id: 'studio', name: 'Studio with roller door' },
];
export const SCREENS = [
  { id: 'network', name: 'City ad network (city promos when no ad)' }, { id: 'own', name: 'My brand + city ads' }, { id: 'off', name: 'No screen' },
];
export const SIGNS = [
  { id: 'crown', name: 'Rooftop letters' }, { id: 'blade', name: 'Vertical blade sign' }, { id: 'fascia', name: 'Above the entrance' },
];
export const ROOFS = [
  { id: 'none', name: 'Flat with plant room' },
  { id: 'garden', name: 'Roof garden' },
  { id: 'helipad', name: 'Helipad' },
  { id: 'antenna', name: 'Antenna mast' },
  { id: 'solar', name: 'Solar panels' },
  { id: 'watertower', name: 'Water tower' },
  { id: 'spire', name: 'Spire' },
  { id: 'logo', name: 'Giant logo cube' },
];

// Business types: one click gives a building that fits the business, which the founder can then tweak.
export const CATEGORIES = [
  { id: 'tech', name: 'Software / SaaS', style: 'neo', primary: '#e9edf2', accent: '#2f6bff', ground: 'lobby', roof: 'solar' },
  { id: 'ai', name: 'AI / Deep tech', style: 'spire', primary: '#9ec5e8', accent: '#7b61ff', ground: 'lobby', roof: 'antenna' },
  { id: 'finance', name: 'Finance / Fintech', style: 'bank', primary: '#e8e2d6', accent: '#c9a227', ground: 'lobby', roof: 'helipad' },
  { id: 'food', name: 'Food & café', style: 'retro', primary: '#f4efe6', accent: '#b5523b', ground: 'cafe', roof: 'garden' },
  { id: 'fashion', name: 'Fashion & retail', style: 'retro', primary: '#f7f7f2', accent: '#111111', ground: 'shop', roof: 'none' },
  { id: 'beauty', name: 'Beauty & wellness', style: 'eco', primary: '#f3e4dc', accent: '#c06c52', ground: 'shop', roof: 'garden' },
  { id: 'gaming', name: 'Gaming & media', style: 'arcade', primary: '#22222b', accent: '#e0399a', ground: 'showroom', roof: 'antenna' },
  { id: 'creator', name: 'Creator & studio', style: 'studio', primary: '#c26a4a', accent: '#f2b705', ground: 'studio', roof: 'none' },
  { id: 'education', name: 'Education', style: 'stone', primary: '#e3d6bd', accent: '#2f6bff', ground: 'lobby', roof: 'watertower' },
  { id: 'health', name: 'Health', style: 'cube', primary: '#f2f7f5', accent: '#00a37a', ground: 'lobby', roof: 'solar' },
  { id: 'mobility', name: 'EV & mobility', style: 'neo', primary: '#dfe5ea', accent: '#00a37a', ground: 'showroom', roof: 'solar' },
  { id: 'realestate', name: 'Real estate & infra', style: 'glass', primary: '#7fa7c9', accent: '#1f3b57', ground: 'lobby', roof: 'helipad' },
  { id: 'agency', name: 'Agency & services', style: 'brick', primary: '#a84b35', accent: '#f1e3c8', ground: 'lobby', roof: 'watertower' },
  { id: 'investor', name: 'Investor / VC', style: 'bank', primary: '#2d2d30', accent: '#c9a227', ground: 'lobby', roof: 'spire' },
  { id: 'climate', name: 'Climate & agri', style: 'eco', primary: '#d8c3a5', accent: '#3a7d44', ground: 'lobby', roof: 'solar' },
];
export const DISTRICT_CATEGORY = { A: 'ai', F: 'finance', S: 'tech', D: 'fashion', G: 'gaming', C: 'creator', V: 'investor', X: 'agency' };

// Fill in any look fields a building does not have yet (older saves), from its style.
export function withLook(b) {
  const t = templateById(b.template);
  return {
    category: b.category || DISTRICT_CATEGORY[b.district] || 'tech',
    facade: b.facade || t.facade, windows: b.windows || t.windows,
    ground: b.ground || 'lobby', screen: b.screen || 'network', sign: b.sign || 'fascia',
    trim: b.trim || '#2b2b2b', glow: b.glow || '#ffd98a',
    ...Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined && v !== null && v !== '')),
    logo: b.logo || null,
  };
}

export const STATUSES = {
  open: { label: 'Open', color: '#00a37a' },
  hiring: { label: 'Hiring', color: '#2f6bff' },
  raising: { label: 'Raising', color: '#7b61ff' },
  forsale: { label: 'For sale', color: '#e5484d' },
  acquiring: { label: 'Acquiring', color: '#f2b705' },
  dormant: { label: 'Inactive', color: '#888888' },
};

// Quests for visitors. They give the demand side a reason to explore.
// Targets are small so the goal gradient kicks in fast (Kivetz, Urminsky and Zheng 2006).
export const QUESTS = [
  { id: 'explore5', period: 'day', label: 'Visit 5 different HQs', metric: 'visited', target: 5, coins: 50 },
  { id: 'districts3', period: 'day', label: 'Walk through 3 districts', metric: 'districts', target: 3, coins: 30 },
  { id: 'click3', period: 'day', label: 'Check out 3 products', metric: 'clicks', target: 3, coins: 30 },
  { id: 'review1', period: 'day', label: 'Leave 1 honest review', metric: 'reviews', target: 1, coins: 20 },
  { id: 'deals2', period: 'day', label: 'Unlock 2 City Deals', metric: 'deals', target: 2, coins: 30 },
  { id: 'drops3', period: 'day', label: 'Collect 3 coin drops', metric: 'drops', target: 3, coins: 30 },
  { id: 'vote1', period: 'week', label: 'Vote in this week\'s Pitch Battle', metric: 'votes', target: 1, coins: 40 },
  { id: 'rings1', period: 'week', label: 'Fly the Sky Rings course', metric: 'race', target: 1, coins: 40 },
];

// Coin drops: crates at a few HQ doors each day, so visitors have a reason to walk to new places.
export const DROPS = { perDay: 6, coins: 15, dailyCap: 10 };

// The City Passport: permanent stamps. Completion is a status goal, not a timer, so nobody loses anything.
export const PASSPORT = { hqMilestones: [10, 25, 50], citizenCoins: 200, landmarks: ['fountain', 'stadium', 'auction', 'cityhall', 'metro'] };

// Crowd Pullers: HQs that bring new people into the city through their own links.
export const CROWD = { welcomeCoins: 25, signupWeight: 5, featuredTop: 3, featuredDays: 7 };

// Sky Rings: times under this are not humanly possible on the course, so they are rejected.
export const RACE = { minMs: 15000, maxMs: 30 * 60000 };
export const STREAK_COINS = (n) => 10 * Math.min(n, 7);
export const STREAK_FREEZES_PER_WEEK = 1;

// The founder journey checklist. Step 1 is real progress the user has already made,
// which applies the endowed-progress effect (Nunes and Drèze 2006) without inventing anything.
export const FOUNDER_STEPS = [
  { id: 'account', label: 'Create your account' },
  { id: 'plot', label: 'Claim your free plot' },
  { id: 'name', label: 'Name your HQ and add a tagline' },
  { id: 'look', label: 'Pick a style and colours' },
  { id: 'logo', label: 'Upload your logo' },
  { id: 'products', label: 'Showcase 3 products with links' },
  { id: 'story', label: 'Write your founder story' },
  { id: 'perk', label: 'Offer a visitor perk' },
  { id: 'share', label: 'Share your HQ link' },
];

export const REFERRALS_FOR_BONUS_FLOOR = 3;
export const INACTIVE_WARN_DAYS = 60;
export const INACTIVE_RELEASE_DAYS = 90;
export const GRAND_OPENING_HOURS = 48;

export const LIMITS = {
  name: 40, tagline: 90, story: 1200, text: 500, url: 300, products: 12, team: 12, jobs: 8,
  image: 360000, // max length of a data-URL image (~260 KB)
  review: 400, metrics: 4,
};
