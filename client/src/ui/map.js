// The city map: a full-screen map (M key, or click the minimap) and the minimap itself, drawn
// from the same layers. It answers "where am I, how big is this city, and where can I go?":
// a you-are-here arrow with your heading, districts and street names, every HQ, the open plots,
// Business City HQ, the garden squares, the park and the river, a scale bar and a north arrow. Click anything to see
// what it is and travel there.
import { CITY, CITY_HQ, WORLD_HALF, PARK, SQUARES, DISTRICTS, DISTRICT_MAP, LANDMARKS, blockKind, blockCenter, areaAt, districtAt, PHASES } from '../../../shared/config.js';
import { roads, colliders, EW, NS } from '../world/city.js';
import { $, $$, h } from './dom.js';

const RIN = WORLD_HALF + 50, ROUT = WORLD_HALF + 170;
const EXTENT = 820;      // metres from the centre that the base layer covers
const BASE = 2400;       // base layer size in pixels
const K = BASE / (2 * EXTENT);
const B = CITY.BLOCK, HALF = (CITY.N / 2) * CITY.PITCH;
const COL = {
  land: '#e6e3da', city: '#ffffff', block: '#ebe8e1', bld: '#d7d1c6', bldTall: '#cbc4b8', park: '#c3e2ab', water: '#a7d2e4',
  plaza: '#f3eee2', promenade: '#d3e7c2', bridge: '#9aa0a6', metro: '#8a7f73',
};

function canvas(w, h2) { const c = document.createElement('canvas'); c.width = w; c.height = h2; return c; }

let base = null;
function baseLayer(world) {
  if (base) return base;
  base = canvas(BASE, BASE);
  const g = base.getContext('2d');
  const X = (v) => (v + EXTENT) * K, L = (v) => v * K;
  const rect = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect(X(x0), X(z0), L(x1 - x0), L(z1 - z0)); };
  rect(-EXTENT, -EXTENT, EXTENT, EXTENT, COL.land);
  // the far bank has a street grid too
  g.strokeStyle = '#f4f2ec'; g.lineWidth = L(8);
  for (let v = -EXTENT; v <= EXTENT; v += 95) { g.beginPath(); g.moveTo(X(v), 0); g.lineTo(X(v), BASE); g.stroke(); g.beginPath(); g.moveTo(0, X(v)); g.lineTo(BASE, X(v)); g.stroke(); }
  rect(-ROUT, -ROUT, ROUT, ROUT, COL.water);
  rect(-RIN, -RIN, RIN, RIN, COL.promenade);
  const o = WORLD_HALF + CITY.ROAD / 2 + 6;
  rect(-o, -o, o, o, '#e4e0d8');
  rect(-WORLD_HALF - CITY.ROAD / 2, -WORLD_HALF - CITY.ROAD / 2, WORLD_HALF + CITY.ROAD / 2, WORLD_HALF + CITY.ROAD / 2, COL.city);
  // blocks
  for (let j = -CITY.RING; j < CITY.N + CITY.RING; j++) for (let i = -CITY.RING; i < CITY.N + CITY.RING; i++) {
    const k = blockKind(i, j), c = blockCenter(i, j);
    if (k === 'park' || k === 'plaza' || k === 'outside') continue;
    if (k === 'square') { // a garden square: lawn, paths and a round fountain plaza
      rect(c.x - B / 2, c.z - B / 2, c.x + B / 2, c.z + B / 2, COL.block);
      rect(c.x - 34, c.z - 34, c.x + 34, c.z + 34, COL.park);
      g.strokeStyle = '#e9e2cf'; g.lineWidth = L(3);
      g.beginPath(); g.moveTo(X(c.x - 32), X(c.z - 32)); g.lineTo(X(c.x + 32), X(c.z + 32)); g.moveTo(X(c.x + 32), X(c.z - 32)); g.lineTo(X(c.x - 32), X(c.z + 32));
      g.moveTo(X(c.x), X(c.z - 34)); g.lineTo(X(c.x), X(c.z + 34)); g.moveTo(X(c.x - 34), X(c.z)); g.lineTo(X(c.x + 34), X(c.z)); g.stroke();
      g.fillStyle = '#e9e2cf'; g.beginPath(); g.arc(X(c.x), X(c.z), L(10), 0, 7); g.fill();
      g.fillStyle = COL.water; g.beginPath(); g.arc(X(c.x), X(c.z), L(4), 0, 7); g.fill();
      continue;
    }
    rect(c.x - B / 2, c.z - B / 2, c.x + B / 2, c.z + B / 2, COL.block);
    if (k === 'plots') { g.globalAlpha = 0.16; rect(c.x - B / 2, c.z - B / 2, c.x + B / 2, c.z + B / 2, DISTRICTS[districtAt(i, j)].color); g.globalAlpha = 1; }
  }
  // Founders Square
  const p0 = blockCenter(2, 2), p1 = blockCenter(3, 3);
  rect(p0.x - B / 2, p0.z - B / 2, p1.x + B / 2, p1.z + B / 2, COL.plaza);
  // Founders Park with its lake and paths
  const pk = world.park;
  if (pk) {
    rect(pk.x0, pk.z0, pk.x1, pk.z1, COL.park);
    g.strokeStyle = '#e9e2cf'; g.lineWidth = L(4);
    const cx = (pk.x0 + pk.x1) / 2, cz = (pk.z0 + pk.z1) / 2, pw = pk.x1 - pk.x0, pd = pk.z1 - pk.z0;
    g.strokeRect(X(pk.x0 + 5), X(pk.z0 + 5), L(pw - 10), L(pd - 10));
    g.beginPath(); g.moveTo(X(pk.x0 + 5), X(cz)); g.lineTo(X(pk.x1 - 5), X(cz)); g.stroke();
    for (const f of [-0.25, 0.25]) { g.beginPath(); g.moveTo(X(cx + f * pw), X(pk.z0 + 5)); g.lineTo(X(cx + f * pw), X(pk.z1 - 5)); g.stroke(); }
    if (pk.lake) { g.fillStyle = COL.water; g.beginPath(); g.ellipse(X(pk.lake.x), X(pk.lake.z), L(pk.lake.rx), L(pk.lake.rz), 0, 0, Math.PI * 2); g.fill(); }
  }
  // building footprints (the Manhattan ring; Business City HQ is drawn on top, below)
  for (const c of colliders) {
    if (!c.h || c.hw < 4) continue;
    g.fillStyle = c.h > 120 ? COL.bldTall : COL.bld;
    g.fillRect(X(c.x - c.hw), X(c.z - c.hd), L(c.hw * 2), L(c.hd * 2));
  }
  // bridges
  for (const br of world.bridges || []) {
    g.fillStyle = COL.bridge;
    if (br.axis === 'x') g.fillRect(X(br.from), X(br.at - 11), L(br.to - br.from), L(22));
    else g.fillRect(X(br.at - 11), X(br.from), L(22), L(br.to - br.from));
  }
  // the elevated metro around the startup district
  g.strokeStyle = COL.metro; g.lineWidth = L(3); g.setLineDash([L(10), L(6)]);
  g.strokeRect(X(-HALF), X(-HALF), L(2 * HALF), L(2 * HALF)); g.setLineDash([]);
  return base;
}

export function createCityMap({ app, world, plots, getPlayer, travel, goPlot, showPlot, showHq, showHQ, drops }) {
  const layers = { plots: true, names: true, crates: true, streets: true };
  const byId = new Map(plots.map((p) => [p.id, p]));
  const hqAt = () => app.city.buildings.map((b) => ({ b, p: byId.get(b.plotId) })).filter((x) => x.p);

  // ---------- Drawing ----------
  function draw(g, W, H, view, full) {
    const s = view.s;
    const X = (x) => W / 2 + (x - view.cx) * s, Y = (z) => H / 2 + (z - view.cz) * s;
    g.fillStyle = COL.land; g.fillRect(0, 0, W, H);
    const bl = baseLayer(world);
    g.imageSmoothingEnabled = true;
    g.drawImage(bl, (view.cx - W / 2 / s + EXTENT) * K, (view.cz - H / 2 / s + EXTENT) * K, (W / s) * K, (H / s) * K, 0, 0, W, H);
    const me = app.me?.user.id;
    const half = CITY.PLOT / 2 - 1;
    // plots: open ones in green (premium in gold), taken ones in the HQ's colour
    const openPhase = app.city.phase?.open || 1;
    if (layers.plots) for (const p of plots) {
      if (app.city.plots[p.id]) continue;
      const x = X(p.x - half), y = Y(p.z - half), w = 2 * half * s;
      if (p.phase > openPhase) { // behind the hoarding until its phase opens
        g.fillStyle = 'rgba(148,163,184,0.22)'; g.strokeStyle = '#8a97a6'; g.lineWidth = Math.max(1, s * 0.6);
        g.setLineDash([3, 3]); g.fillRect(x, y, w, w); g.strokeRect(x + 0.5, y + 0.5, w - 1, w - 1); g.setLineDash([]);
        if (full && s > 1.6) { g.fillStyle = '#5b6878'; g.font = `700 ${Math.min(13, 4.4 * s)}px Inter, sans-serif`; g.textAlign = 'center'; g.fillText('SOON', X(p.x), Y(p.z) + 4); }
        continue;
      }
      g.fillStyle = p.tier === 'prime' ? 'rgba(242,183,5,0.38)' : 'rgba(34,197,94,0.30)';
      g.strokeStyle = p.tier === 'prime' ? '#c99a1e' : '#16a34a'; g.lineWidth = Math.max(1, s * 0.8);
      g.fillRect(x, y, w, w); g.strokeRect(x + 0.5, y + 0.5, w - 1, w - 1);
      if (full && s > 1.6) { g.fillStyle = p.tier === 'prime' ? '#8a6a12' : '#0e6b3f'; g.font = `700 ${Math.min(14, 5 * s)}px Inter, sans-serif`; g.textAlign = 'center'; g.fillText('OPEN', X(p.x), Y(p.z) + 4); }
    }
    for (const { b, p } of hqAt()) {
      const w = Math.max(5, (CITY.FOOT || 22) * s), x = X(p.x) - w / 2, y = Y(p.z) - w / 2;
      g.fillStyle = b.ownerId === me ? '#e5484d' : b.accent || '#333'; g.fillRect(x, y, w, w);
      g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.strokeRect(x, y, w, w);
      if (b.deal && layers.crates && full) { g.fillStyle = '#00a37a'; g.beginPath(); g.arc(x + w, y, Math.max(3, s * 2.4), 0, 7); g.fill(); }
    }
    // Business City HQ: the forecourt, then the building in the city's colours
    const hq = world.hq;
    if (hq) {
      const f = 31 * 2 * s, w = hq.half * 2 * s;
      g.fillStyle = '#e4ddd0'; g.fillRect(X(hq.x) - f / 2, Y(hq.z) - f / 2, f, f);
      g.fillStyle = CITY_HQ.ink; g.fillRect(X(hq.x) - w / 2, Y(hq.z) - w / 2, w, w);
      g.strokeStyle = CITY_HQ.accent; g.lineWidth = Math.max(1.5, s * 1.2); g.strokeRect(X(hq.x) - w / 2, Y(hq.z) - w / 2, w, w);
      g.fillStyle = CITY_HQ.accent; g.font = `800 ${Math.max(9, Math.min(22, 9 * s))}px Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('HQ', X(hq.x), Y(hq.z) + 1);
    }
    // crates
    if (layers.crates && drops) for (const d of drops.positions()) { g.fillStyle = '#ffb800'; g.strokeStyle = '#7a4b00'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(d.x), Y(d.z), d.sponsored ? 5 : 4, 0, Math.PI * 2); g.fill(); g.stroke(); }
    g.textBaseline = 'alphabetic';
    // labels
    if (full) {
      g.textAlign = 'center';
      // street names along the road lines
      if (layers.streets && s > 0.55) {
        g.font = `600 ${Math.min(13, 4 + s * 3)}px Inter, sans-serif`;
        for (let k = -CITY.RING; k <= CITY.N + CITY.RING; k++) {
          const v = (k - CITY.N / 2) * CITY.PITCH;
          for (const t of [-250, 150]) {
            label(g, EW[k + CITY.RING], X(t), Y(v) + 4, '#6b7280', 0);
            g.save(); g.translate(X(v) + 4, Y(t + 50)); g.rotate(-Math.PI / 2); label(g, NS[k + CITY.RING], 0, 0, '#6b7280', 0); g.restore();
          }
        }
      }
      // districts and areas (large, at low zoom)
      if (s < 2.2) {
        const seen = new Set();
        for (let j = 0; j < CITY.N; j++) for (let i = 0; i < CITY.N; i++) {
          const d = DISTRICT_MAP[j][i]; if (d === 'P' || seen.has(d)) continue; seen.add(d);
          const c = blockCenter(i + 0.5, j + 0.5);
          g.font = `800 ${Math.max(11, Math.min(20, 9 * s))}px "Space Grotesk", Inter, sans-serif`;
          label(g, DISTRICTS[d].name.toUpperCase(), X(c.x), Y(c.z) + 6, DISTRICTS[d].color, 3);
        }
        g.font = `700 ${Math.max(10, Math.min(16, 7 * s))}px Inter, sans-serif`;
        const pk = world.park; if (pk) label(g, PARK.name, X((pk.x0 + pk.x1) / 2), Y((pk.z0 + pk.z1) / 2) + 26 * Math.min(1, s), '#2f6b2a', 3);
        label(g, 'Founders Square', X(0), Y(70), '#111111', 3);
        for (const [n, x, z] of [['Uptown', 0, -WORLD_HALF + 30], ['Harbour Side', 0, WORLD_HALF - 50], ['West Side', -WORLD_HALF + 50, 0], ['East Side', WORLD_HALF - 50, 0]]) label(g, n, X(x), Y(z), '#5b6470', 3);
        g.font = `600 ${Math.max(10, Math.min(14, 6 * s))}px Inter, sans-serif`;
        label(g, 'River', X(WORLD_HALF + 110), Y(-320), '#2c6a86', 2);
      }
      // Business City HQ and the garden squares
      g.font = `800 ${Math.max(11, Math.min(18, 7 * s))}px Inter, sans-serif`;
      if (world.hq) label(g, CITY_HQ.name, X(world.hq.x), Y(world.hq.z) - world.hq.half * s - 8, '#0b5f49', 3);
      g.font = `700 ${Math.max(10, Math.min(15, 6 * s))}px Inter, sans-serif`;
      for (const q of SQUARES) { const c = blockCenter(q.block[0], q.block[1]); label(g, q.name, X(c.x), Y(c.z + 22) + 4, '#2f6b2a', 3); }
      // HQ names when zoomed in
      if (layers.names && s > 1.3) {
        g.font = `600 ${Math.min(13, 3 + s * 3)}px Inter, sans-serif`;
        for (const { b, p } of hqAt()) label(g, b.name, X(p.x), Y(p.z) + (CITY.FOOT || 22) * s * 0.5 + 13, '#111111', 3);
      }
      // landmarks
      if (s > 1.1) {
        g.font = `600 ${Math.min(12, 3 + s * 2.5)}px Inter, sans-serif`;
        for (const L of LANDMARKS) if (L.id !== 'hq') label(g, L.name, X(L.x), Y(L.z) - 6, '#7a4b00', 3);
      }
    }
    // you are here: the arrow points where you face
    const pl = getPlayer();
    const px = X(pl.x), pz = Y(pl.z);
    g.save(); g.translate(px, pz);
    g.fillStyle = 'rgba(47,107,255,0.18)'; g.beginPath(); g.arc(0, 0, full ? 22 : 14, 0, 7); g.fill();
    g.rotate(-pl.yaw + Math.PI);
    g.fillStyle = '#2f6bff'; g.strokeStyle = '#fff'; g.lineWidth = 2.5;
    const a = full ? 11 : 8;
    g.beginPath(); g.moveTo(0, -a); g.lineTo(a * 0.75, a * 0.75); g.lineTo(0, a * 0.35); g.lineTo(-a * 0.75, a * 0.75); g.closePath(); g.fill(); g.stroke();
    g.restore();
    if (full) { g.font = '800 12px Inter, sans-serif'; label(g, 'YOU', px, pz + 30, '#2f6bff', 3); }
    // scale bar and north arrow
    scaleBar(g, W, H, s, full);
    north(g, full ? 34 : 18, full ? 34 : 18, full ? 15 : 9);
  }
  function label(g, text, x, y, color, halo) {
    if (halo) { g.lineWidth = halo; g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineJoin = 'round'; g.strokeText(text, x, y); }
    g.fillStyle = color; g.fillText(text, x, y);
  }
  function scaleBar(g, W, H, s, full) {
    const target = full ? 120 : 60;
    const nice = [10, 20, 50, 100, 200, 250, 500, 1000];
    const m = nice.find((n) => n * s >= target * 0.6) || 1000;
    const w = m * s, x = full ? 20 : 8, y = H - (full ? 22 : 10);
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(x - 4, y - (full ? 18 : 13), w + 8, full ? 26 : 18);
    g.fillStyle = '#111'; g.fillRect(x, y, w, 3); g.fillRect(x, y - 5, 2, 8); g.fillRect(x + w - 2, y - 5, 2, 8);
    g.font = `700 ${full ? 12 : 9}px Inter, sans-serif`; g.textAlign = 'left'; g.fillText(m >= 1000 ? `${m / 1000} km` : `${m} m`, x + 4, y - (full ? 5 : 3));
  }
  function north(g, x, y, r) { // a compass needle with N above it
    g.save(); g.translate(x, y + r * 0.35);
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(0, -r * 0.35, r + 7, 0, 7); g.fill();
    g.fillStyle = '#e5484d'; g.beginPath(); g.moveTo(0, -r * 0.9); g.lineTo(r * 0.4, 0); g.lineTo(-r * 0.4, 0); g.closePath(); g.fill();
    g.fillStyle = '#9aa0a6'; g.beginPath(); g.moveTo(0, r * 0.6); g.lineTo(r * 0.4, 0); g.lineTo(-r * 0.4, 0); g.closePath(); g.fill();
    g.fillStyle = '#111'; g.font = `800 ${Math.round(r * 0.8)}px Inter, sans-serif`; g.textAlign = 'center'; g.fillText('N', 0, -r - 1);
    g.restore();
  }

  // ---------- Minimap ----------
  function drawMini(cv) {
    const g = cv.getContext('2d'), { x, z, yaw } = getPlayer();
    const w = cv.width, h = cv.height, s = .88;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#184369'; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2); g.scale(s, s); g.translate(-x, -z);
    const rect = (cx, cz, width, depth, color) => {
      g.fillStyle = color; g.fillRect(cx - width / 2, cz - depth / 2, width, depth);
    };
    const dot = (cx, cz, r, color) => {
      g.beginPath(); g.arc(cx, cz, r, 0, 2 * Math.PI); g.fillStyle = color; g.fill();
    };
    rect(0, 0, RIN * 2, RIN * 2, '#2c514c');
    rect(0, 0, 1020, 1020, '#566675');
    rect(WORLD_HALF + 110, -200, 210, 19, '#708293');
    rect(200, WORLD_HALF + 110, 19, 210, '#708293');
    for (let j = -CITY.RING; j < CITY.N + CITY.RING; j++) for (let i = -CITY.RING; i < CITY.N + CITY.RING; i++) {
      const p = blockCenter(i, j);
      if (Math.abs(p.x - x) > 300 || Math.abs(p.z - z) > 205) continue;
      const kind = blockKind(i, j);
      rect(p.x, p.z, 86, 86, kind === 'park' || kind === 'square' ? '#245748' : '#192c3b');
    }
    if (world.park) {
      const a = world.park;
      rect((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2, a.x1 - a.x0, a.z1 - a.z0, '#245748');
      if (a.lake) dot(a.lake.x, a.lake.z, a.lake.rz, '#235d81');
    }
    rect(0, 0, 182, 182, '#213e43');
    rect(0, 0, 62, 62, '#477078'); rect(0, 0, 46, 46, '#1f6b5b');
    for (const c of colliders) if (c.hw > 4) rect(c.x, c.z, c.hw * 2, c.hd * 2, '#314557');
    for (const p of plots) rect(p.x, p.z, 34, 34, '#2c4153');
    const marker = (p, color, size = 6) => {
      dot(p.x, p.z, size + 2.8, '#102131'); dot(p.x, p.z, size, color);
    };
    for (const p of plots) if (app.city.plots[p.id]) marker(p, DISTRICTS[p.district]?.color || '#7fcaff');
    if (world.hq) marker(world.hq, CITY_HQ.accent, 9);
    for (const p of LANDMARKS) if (p.id !== 'hq') marker(p, '#85e3ff', 6);
    g.setTransform(1, 0, 0, 1, 0, 0);
    dot(w - 29, 29, 19, '#0a1625dd');
    g.font = '700 20px Inter, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('N', w - 29, 36);
    g.translate(w / 2, h / 2); g.rotate(Math.PI - yaw);
    dot(0, 0, 33, '#5affdc35');
    const beam = g.createLinearGradient(0, -95, 0, 0);
    beam.addColorStop(0, '#65f7c600'); beam.addColorStop(1, '#65f7c66b');
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 98, -2.12, -1.02); g.closePath(); g.fillStyle = beam; g.fill();
    g.beginPath(); g.moveTo(0, -20); g.lineTo(15, 15); g.lineTo(0, 9); g.lineTo(-15, 15); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = '#0e2534'; g.stroke();
    g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#52ffbf'; g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0);
  }


  // ---------- Full map ----------
  let open = false, view = { cx: 0, cz: 0, s: 0.6 }, raf = 0;
  const el = $('#cityMap'), cv = $('#mapCanvas'), pop = $('#mapPop');
  const fit = () => { const r = cv.getBoundingClientRect(); const d = devicePixelRatio > 1 ? 2 : 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); cv.dataset.dpr = d; };
  const clampView = () => { view.s = Math.max(0.25, Math.min(6, view.s)); const lim = EXTENT - 60; view.cx = Math.max(-lim, Math.min(lim, view.cx)); view.cz = Math.max(-lim, Math.min(lim, view.cz)); };
  const render = () => {
    raf = 0; if (!open) return;
    const d = +cv.dataset.dpr || 1, g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.save(); g.scale(d, d); draw(g, cv.width / d, cv.height / d, view, true); g.restore();
  };
  const redraw = () => { if (!raf) raf = requestAnimationFrame(render); };
  const toWorld = (cx, cy) => { const r = cv.getBoundingClientRect(); return { x: view.cx + (cx - r.left - r.width / 2) / view.s, z: view.cz + (cy - r.top - r.height / 2) / view.s }; };

  function info() {
    const pl = getPlayer(), here = areaAt(pl.x, pl.z);
    const open = app.city.counts?.available ?? 0, total = app.city.counts?.total ?? plots.length;
    $('#mapInfo').innerHTML = `<span>You are in <b style="color:${h(here.color || '#111')}">${h(here.name)}</b></span>
      <span>City 1.0 km × 1.0 km, plus the river</span><span>Startup district 600 m × 600 m</span>
      <span><b>${open}</b> of ${total} plots open</span><span>${app.city.buildings.length} startup HQ${app.city.buildings.length === 1 ? '' : 's'} · Business City HQ in the centre</span>`;
  }
  function show(focus) {
    open = true; el.hidden = false; pop.hidden = true; fit();
    const pl = getPlayer();
    view = focus || { cx: pl.x * 0.5, cz: pl.z * 0.5, s: Math.min(cv.clientWidth, cv.clientHeight) / 1250 };
    clampView(); info(); redraw();
    $('#mapSearch').value = '';
    setTimeout(() => $('#mapClose').focus(), 0);
  }
  function hide() { open = false; el.hidden = true; pop.hidden = true; }

  // pan, zoom, pinch, click
  const ptrs = new Map(); let drag = null, pinch = null;
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, cx: view.cx, cz: view.cz, moved: 0 };
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: view.s }; drag = null; }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; view.s = pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d; clampView(); redraw(); return; }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
    view.cx = drag.cx - dx / view.s; view.cz = drag.cz - dy / view.s; clampView(); redraw();
  });
  const up = (e) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (drag && e.type === 'pointerup' && drag.moved < 6) pick(e.clientX, e.clientY);
    if (!ptrs.size) drag = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const before = toWorld(e.clientX, e.clientY);
    view.s *= Math.exp(-e.deltaY * 0.0015); clampView();
    const after = toWorld(e.clientX, e.clientY);
    view.cx += before.x - after.x; view.cz += before.z - after.z; clampView(); redraw();
  }, { passive: false });
  const zoom = (f) => { view.s *= f; clampView(); redraw(); };
  $('#mapIn').onclick = () => zoom(1.4); $('#mapOut').onclick = () => zoom(1 / 1.4);
  $('#mapMe').onclick = () => { const pl = getPlayer(); view.cx = pl.x; view.cz = pl.z; view.s = Math.max(view.s, 1.4); clampView(); redraw(); };
  $('#mapAll').onclick = () => { view = { cx: 0, cz: 0, s: Math.min(cv.clientWidth, cv.clientHeight) / 1250 }; clampView(); redraw(); };
  $('#mapClose').onclick = hide;
  $$('[data-layer]', el).forEach((c) => c.addEventListener('change', () => { layers[c.dataset.layer] = c.checked; redraw(); }));
  $$('[data-go]', el).forEach((b) => b.addEventListener('click', () => { const [x, z] = b.dataset.go.split(',').map(Number); hide(); travel(x, z); }));
  addEventListener('resize', () => { if (open) { fit(); redraw(); } });

  // What is at a point on the map?
  function hit(x, z) {
    const c = world.hq; if (c && Math.abs(x - c.x) < c.half + 6 && Math.abs(z - c.z) < c.half + 6) return { kind: 'cityhq' };
    for (const q of SQUARES) { const bc = blockCenter(q.block[0], q.block[1]); if (Math.abs(x - bc.x) < 36 && Math.abs(z - bc.z) < 36) return { kind: 'square', q, c: bc }; }
    for (const { b, p } of hqAt()) if (Math.abs(x - p.x) < CITY.PLOT / 2 && Math.abs(z - p.z) < CITY.PLOT / 2) return { kind: 'hq', b, p };
    for (const p of plots) if (!app.city.plots[p.id] && Math.abs(x - p.x) < CITY.PLOT / 2 && Math.abs(z - p.z) < CITY.PLOT / 2) return { kind: 'plot', p };
    for (const L of LANDMARKS) if (Math.hypot(x - L.x, z - L.z) < L.r + 8) return { kind: 'landmark', L };
    return { kind: 'place', x, z };
  }
  function pick(cx, cy) {
    const w = toWorld(cx, cy), t = hit(w.x, w.z), r = cv.getBoundingClientRect();
    let html = '', actions = [];
    if (t.kind === 'cityhq') {
      const d = world.hq.door;
      html = `<b>${h(CITY_HQ.name)}</b><span>${h(CITY_HQ.tagline)}</span><span>${CITY_HQ.floors.length} floors: Welcome Center, deals, jobs, Pitch Hall, Sky Deck</span>`;
      actions = [['About', () => { hide(); showHQ(); }], ['Go to the door', () => { hide(); travel(d.x, d.z, d.yaw); }]];
    } else if (t.kind === 'square') {
      html = `<b>${h(t.q.name)}</b><span>A garden square. The plots facing it are premium.</span>`;
      actions = [['Go there', () => { hide(); travel(t.c.x, t.c.z + 30, 0); }]];
    } else if (t.kind === 'hq') {
      html = `<b>${h(t.b.name)}</b><span>${h(t.b.tagline || '')}</span><span>${h(areaAt(t.p.x, t.p.z).name)} · plot ${h(t.p.id.toUpperCase())}</span>`;
      actions = [['Open', () => { hide(); showHq(t.b.id); }], ['Go there', () => { hide(); app.goTo(t.b.id); }]];
    } else if (t.kind === 'plot' && t.p.phase > (app.city.phase?.open || 1)) {
      html = `<b>Plot ${h(t.p.id.toUpperCase())} · opens soon</b><span>Part of ${h(PHASES[t.p.phase - 1].name)}. The waitlist gets first pick.</span>`;
      actions = [['Join the waitlist', () => { hide(); showPlot(t.p.id); }]];
    } else if (t.kind === 'plot') {
      const sq = t.p.near && SQUARES.find((a) => a.id === t.p.near);
      html = `<b>Plot ${h(t.p.id.toUpperCase())} · open</b><span>${t.p.tier === 'prime' ? 'Premium plot' : 'Free plot'} · 36 × 36 m · ${h(areaAt(t.p.x, t.p.z).name)}</span>${sq ? `<span>Faces ${h(sq.name)}</span>` : ''}`;
      actions = [['View plot', () => { hide(); showPlot(t.p.id); }], ['Go there', () => { hide(); goPlot(t.p.id); }]];
    } else if (t.kind === 'landmark') {
      html = `<b>${h(t.L.name)}</b><span>Landmark in Founders Square</span>`;
      actions = [['Go there', () => { hide(); travel(t.L.x, t.L.z + t.L.r + 4); }]];
    } else {
      const a = areaAt(t.x, t.z);
      if (a.id === 'far' || a.id === 'river') { html = `<b>${h(a.name)}</b><span>Outside the city limits.</span>`; actions = []; }
      else {
        const ew = Math.round(t.x), ns = Math.round(-t.z);
        const where = [ns ? `${Math.abs(ns)} m ${ns > 0 ? 'north' : 'south'}` : '', ew ? `${Math.abs(ew)} m ${ew > 0 ? 'east' : 'west'}` : ''].filter(Boolean).join(', ');
        html = `<b>${h(a.name)}</b><span>${where || 'Right at the centre'} of Founders Square</span>`; actions = [['Go here', () => { hide(); travel(t.x, t.z); }]];
      }
    }
    pop.innerHTML = `<div class="mpBody">${html}</div><div class="mpAct">${actions.map((a, i) => `<button class="btn ${i === actions.length - 1 ? 'primary' : ''}" data-a="${i}">${a[0]}</button>`).join('')}<button class="btn ghost" data-x aria-label="Close">✕</button></div>`;
    pop.hidden = false;
    const px = Math.min(r.width - 300, Math.max(10, cx - r.left + 12)), py = Math.min(r.height - 160, Math.max(10, cy - r.top + 12));
    pop.style.left = px + 'px'; pop.style.top = py + 'px';
    $$('[data-a]', pop).forEach((b) => b.onclick = () => actions[+b.dataset.a][1]());
    $('[data-x]', pop).onclick = () => { pop.hidden = true; };
  }
  // search: HQs, plots, Business City HQ, squares, landmarks
  $('#mapSearch').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const q = e.target.value.trim().toLowerCase(); if (!q) return;
    let x = null, z = null;
    const b = app.city.buildings.find((v) => (v.name || '').toLowerCase().includes(q));
    const p = plots.find((v) => v.id.toLowerCase() === q);
    const sq = SQUARES.find((v) => v.name.toLowerCase().includes(q));
    const L = LANDMARKS.find((v) => v.name.toLowerCase().includes(q));
    if (b) { const pp = byId.get(b.plotId); x = pp.x; z = pp.z; } else if (p) { x = p.x; z = p.z; } else if (sq) { const c = blockCenter(sq.block[0], sq.block[1]); x = c.x; z = c.z; } else if (L) { x = L.x; z = L.z; }
    if (x === null) { pop.innerHTML = '<div class="mpBody"><b>No match</b><span>Try an HQ name, a plot id (e.g. p120), a square or Business City HQ.</span></div>'; pop.hidden = false; pop.style.left = '20px'; pop.style.top = '20px'; return; }
    view.cx = x; view.cz = z; view.s = Math.max(view.s, 2); clampView(); render();
    const r = cv.getBoundingClientRect(); pick(r.left + r.width / 2, r.top + r.height / 2);
  });

  return {
    drawMini, show, hide,
    get open() { return open; },
    tick() { if (open) { info(); redraw(); } },
  };
}
