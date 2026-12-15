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
  RING: 2,       // rings of built-up "Manhattan" blocks around the startup district (scenery, not plots)
  // Placeholder building shells on some open plots. Off, so every open plot reads as AVAILABLE.
  VACANT_SHELLS: false,
};
// Half the width of the whole built city (startup district + the Manhattan ring), in metres.
export const WORLD_HALF = (CITY.N / 2 + CITY.RING) * CITY.PITCH; // 500

// Founders Park: a Central-Park-style green in the ring, north of the startup district (block indices).
export const PARK = { i0: 1, i1: 4, j0: -2, j1: -1, name: 'Founders Park' };
export const inPark = (i, j) => i >= PARK.i0 && i <= PARK.i1 && j >= PARK.j0 && j <= PARK.j1;

// Garden squares: four public gardens, one in each quarter of the startup district. They are
// open space, not company towers, so the city has no brand in it that has not signed up.
// Plots that face a garden square across the street are premium, like plots facing Founders Square.
export const SQUARES = [
  { id: 'banyan', name: 'Banyan Square', block: [1, 1], district: 'A', tree: '#3f7a3a' },
  { id: 'neem', name: 'Neem Square', block: [4, 1], district: 'S', tree: '#4d8a3e' },
  { id: 'gulmohar', name: 'Gulmohar Square', block: [1, 4], district: 'C', tree: '#c8462f' },
  { id: 'amaltas', name: 'Amaltas Square', block: [4, 4], district: 'X', tree: '#e8b923' },
];
export const squareAt = (i, j) => SQUARES.find((q) => q.block[0] === i && q.block[1] === j) || null;

// Business City HQ: the city's own building, in the middle of Founders Square. It is the
// biggest building in the startup district and holds the city's services, floor by floor.
// `panel` names the panel each service opens (see `openService` in client/src/main.js).
export const CITY_HQ = {
  id: 'city-hq', name: 'Business City HQ', tagline: 'The home of every startup in the city',
  x: 0, z: 0, half: 22, height: 50, accent: '#61efc2', ink: '#102330',
  floors: [
    { n: 1, name: 'Welcome Hall', blurb: 'Welcome Center, the startup directory and a model of the whole city.', services: [
      { id: 'build', name: 'Welcome Center', desc: 'Claim your free plot and get help setting up your HQ.', panel: 'build' },
      { id: 'directory', name: 'Startup Directory', desc: 'Search every HQ, product and price in the city.', panel: 'directory' },
      { id: 'map', name: 'City Model', desc: 'A scale model of the city. Open the live map and go anywhere.', panel: 'map' },
    ] },
    { n: 2, name: 'Deals & Jobs Exchange', blurb: 'Every City Deal and every open role, in one hall.', services: [
      { id: 'deals', name: 'City Deals', desc: 'Every deal and perk running in the city right now.', panel: 'deals' },
      { id: 'jobs', name: 'Jobs Board', desc: 'Open roles at startups across all eight districts.', panel: 'jobs' },
    ] },
    { n: 3, name: 'Pitch Hall & Auction Room', blurb: 'Weekly pitch battles on stage, and startups for sale next door.', services: [
      { id: 'pitch', name: 'Pitch Hall', desc: 'Weekly pitch battles. One vote per person; the winner goes in the City Ledger.', panel: 'pitch' },
      { id: 'market', name: 'Auction Room', desc: 'Startups for sale, each with a data room.', panel: 'market' },
    ] },
    { n: 4, name: 'Founders Lounge', blurb: 'Passport desk, quest board, the City Ledger and a quiet place to work.', services: [
      { id: 'passport', name: 'Passport Desk', desc: 'Your City Passport: stamps for every district and landmark.', panel: 'passport' },
      { id: 'quests', name: 'Quest Board', desc: "Today's quests and your coins.", panel: 'quests' },
      { id: 'ledger', name: 'City Ledger', desc: 'What happened in the city this week.', panel: 'ledger' },
    ] },
    { n: 5, name: 'Sky Deck', blurb: 'The Skyline ranking and a view over the whole city.', services: [
      { id: 'skyline', name: 'The Skyline', desc: 'Startups ranked by real engagement over the last 7 days.', panel: 'skyline' },
      { id: 'metro', name: 'City Lookout', desc: 'Telescopes over every district. Pick one and go there.', panel: 'metro' },
    ] },
  ],
};
export const hqService = (id) => CITY_HQ.floors.flatMap((f) => f.services.map((s) => ({ ...s, floor: f.n }))).find((s) => s.id === id) || null;

// What stands on block (i, j). Core blocks are 0..N-1; the Manhattan ring runs from -RING to N+RING-1.
// Harbour Row: the first ring row on the south side (opposite Founders Park) is plots too, not towers.
// 8 blocks × 4 = 32 more plots, so the city has 104 standard and 40 premium plots (144).
export const isHarbourRow = (i, j) => j === CITY.N && i >= -1 && i <= CITY.N;
// The district a plot block belongs to. Harbour Row extends the districts just north of it.
export function districtAt(i, j) {
  if (i >= 0 && j >= 0 && i < CITY.N && j < CITY.N) return DISTRICT_MAP[j][i];
  if (isHarbourRow(i, j)) return DISTRICT_MAP[CITY.N - 1][Math.max(0, Math.min(CITY.N - 1, i))];
  return null;
}
export function blockKind(i, j) {
  const core = i >= 0 && j >= 0 && i < CITY.N && j < CITY.N;
  if (core) return DISTRICT_MAP[j][i] === 'P' ? 'plaza' : squareAt(i, j) ? 'square' : 'plots';
  if (isHarbourRow(i, j)) return 'plots';
  if (i < -CITY.RING || j < -CITY.RING || i >= CITY.N + CITY.RING || j >= CITY.N + CITY.RING) return 'outside';
  return inPark(i, j) ? 'park' : 'fabric';
}
// Where a point is, in words: the district, Business City HQ, a garden square, the park, a ring
// neighbourhood or the river.
export const RING_AREAS = { n: 'Uptown', s: 'Harbour Side', w: 'West Side', e: 'East Side' };
export function areaAt(x, z) {
  const H = WORLD_HALF, ax = Math.abs(x), az = Math.abs(z);
  if (ax > H + 170 || az > H + 170) return { id: 'far', name: 'Across the river' };
  if (ax > H + 50 || az > H + 50) return { id: 'river', name: 'The river' };
  if (ax > H || az > H) return { id: 'front', name: 'Waterfront' };
  const i = Math.floor((x + (CITY.N / 2) * CITY.PITCH) / CITY.PITCH), j = Math.floor((z + (CITY.N / 2) * CITY.PITCH) / CITY.PITCH);
  const k = blockKind(i, j);
  if (k === 'park') return { id: 'park', name: PARK.name, color: '#3f8f3a' };
  if (k === 'square') { const q = squareAt(i, j); return { id: 'q:' + q.id, name: q.name, color: '#3f8f3a', district: DISTRICT_MAP[j][i] }; }
  if (k === 'plaza') {
    if (Math.abs(x - CITY_HQ.x) < CITY_HQ.half + 8 && Math.abs(z - CITY_HQ.z) < CITY_HQ.half + 8) return { id: 'hq', name: CITY_HQ.name, color: '#0f8f6e' };
    return { id: 'P', name: 'Founders Square', color: '#111111' };
  }
  if (k === 'plots') { const d = districtAt(i, j); return { id: d, name: DISTRICTS[d].name, color: DISTRICTS[d].color, district: d }; }
  const side = j < 0 ? 'n' : j >= CITY.N ? 's' : i < 0 ? 'w' : 'e';
  return { id: 'ring-' + side, name: RING_AREAS[side], color: '#5b6470' };
}
// The garden square a plot looks onto across the street: blocks sharing a road with the square's
// block, and only the two plots on the side that faces it (sx, sz = the plot's corner in its block).
export function squareNear(i, j, sx, sz) {
  for (const q of SQUARES) {
    const di = q.block[0] - i, dj = q.block[1] - j;
    if (Math.abs(di) + Math.abs(dj) !== 1) continue;
    if ((di && sx === Math.sign(di)) || (dj && sz === Math.sign(dj))) return q;
  }
  return null;
}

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

// A plot is premium ("prime" in the code) when it looks straight onto Founders Square (and Business
// City HQ) or a garden square across the street: the best views and the most people walking past, so
// it costs more. That is how real estate works, and people already understand it. With this layout it
// gives exactly 40 premium plots.
function facesPlaza(i, j, sx, sz) {
  return blockKind(i + sx, j) === 'plaza' || blockKind(i, j + sz) === 'plaza';
}

let _plots = null;
export function generatePlots() {
  if (_plots) return _plots;
  const out = [];
  const off = CITY.PLOT / 2 + 2;
  for (let j = 0; j <= CITY.N; j++) {
    for (let i = -1; i <= CITY.N; i++) {
      if (blockKind(i, j) !== 'plots') continue;
      const d = districtAt(i, j);
      const c = blockCenter(i, j);
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      corners.forEach(([sx, sz], k) => {
        const near = squareNear(i, j, sx, sz);
        out.push({
          id: `p${i < 0 ? 'w' : i}${j}${k}`,
          i, j, k,
          x: c.x + sx * off,
          z: c.z + sz * off,
          district: d,
          tier: near || facesPlaza(i, j, sx, sz) ? 'prime' : 'standard',
          facing: sz, // the building front faces the road on this z side
          near: near ? near.id : null, // faces a garden square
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
  { id: 'hq', name: 'Business City HQ', x: 0, z: 0, r: 24, panel: 'hq', blurb: "The city's own HQ: Welcome Center, directory, deals, jobs, Pitch Hall and the Sky Deck." },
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
  plotPrime: { id: 'plotPrime', kind: 'plot', tier: 'prime', days: 30, price: 4999, label: 'Premium plot', note: 'faces Founders Square or a garden square · 30 days' },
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
  { id: 'network', name: 'City ad network (city promos when no ad)' }, { id: 'own', name: 'My brand + city ads' },
  { id: 'custom', name: 'My own message (always on)' }, { id: 'off', name: 'No screen' },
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
export const PASSPORT = { hqMilestones: [10, 25, 50], citizenCoins: 200, landmarks: ['hq', 'stadium', 'auction', 'cityhall', 'metro'] };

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
  screenTitle: 40, screenText: 90, roofText: 24, roofSub: 40,
};
