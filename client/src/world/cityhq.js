// Business City HQ: the city's own building, in the middle of Founders Square.
// A five-storey glass tower whose upper floors turn a little more on each level, with planted
// balconies, a colonnade around a double-height Welcome Hall, reflecting pools and LED totems
// out front, and the Business City mark standing on the roof. Inside are the city's services,
// floor by floor (see CITY_HQ in shared/config.js and hqInterior.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITY_HQ } from '../../../shared/config.js';
import { Kit, facadeBox, shade } from './geo.js';
import { facadeMaterial, scatterLights, TILE_W } from './facades.js';

const FONT = 'Inter, system-ui, sans-serif';
const MINT = CITY_HQ.accent, INK = CITY_HQ.ink;
// The Business City mark (three towers), the same path as the logo in index.html, on a 32 × 32 grid.
export const MARK_PATH = 'M2 12 9 8v21l-7-3zm10-6 8-4v27h-8zm11 5 7 4v11l-7 3z';
const MARK_SHAPES = [[[2, 12], [9, 8], [9, 29], [2, 26]], [[12, 6], [20, 2], [20, 29], [12, 29]], [[23, 11], [30, 15], [30, 26], [23, 29]]];

// Storey heights: a double-height Welcome Hall, then four office floors.
export const HQ_DIMS = { G: 10, F: 6, SLAB: 0.9, SIZES: [42, 41, 40, 39], TWIST: (5 * Math.PI) / 180 };

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// Draw the mark at (x, y) with height s.
export function drawMark(g, x, y, s, color = MINT) {
  g.save(); g.translate(x, y); g.scale(s / 32, s / 32);
  g.fillStyle = color; g.fill(new Path2D(MARK_PATH));
  g.restore();
}

// The wordmark: the mark, then "Business City" (and an optional second word in mint).
export function wordmarkCanvas(w = 1024, h = 192, { dark = true, suffix = '', transparent = false } = {}) {
  const c = cv(w, h), g = c.getContext('2d', { willReadFrequently: true });
  if (!transparent) { g.fillStyle = dark ? '#0d1a24' : '#ffffff'; g.fillRect(0, 0, w, h); }
  const m = h * 0.7, pad = h * 0.16;
  drawMark(g, pad, (h - m) / 2, m);
  let size = Math.round(h * 0.5);
  const text = 'Business City', fg = dark ? '#ffffff' : INK;
  const fit = () => { g.font = `800 ${size}px ${FONT}`; return g.measureText(text + (suffix ? ' ' + suffix : '')).width; };
  while (fit() > w - (pad * 2 + m + h * 0.2) && size > 18) size -= 2;
  g.textBaseline = 'middle'; g.textAlign = 'left';
  const x0 = pad + m + h * 0.18;
  g.fillStyle = fg; g.fillText(text, x0, h / 2 + 2);
  if (suffix) { g.fillStyle = MINT; g.fillText(suffix, x0 + g.measureText(text + ' ').width, h / 2 + 2); }
  return c;
}
export const wordmarkTexture = (w, h, o) => ctex(wordmarkCanvas(w, h, o));

// The Welcome Hall seen through the glass: a bright double-height lobby with the reception desk,
// the city model, a mint LED wall and people. Emissive at night.
function lobbyTextures() {
  const W = 2048, H = 512, c = cv(W, H), g = c.getContext('2d', { willReadFrequently: true });
  const ce = cv(W / 2, H / 2), e = ce.getContext('2d', { willReadFrequently: true }); e.scale(0.5, 0.5);
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#dfe6e6'); sky.addColorStop(0.7, '#f4efe4'); sky.addColorStop(1, '#d9cfbf');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  e.fillStyle = '#1d1a14'; e.fillRect(0, 0, W, H);
  // back wall with the LED wall in the middle
  g.fillStyle = '#c9c1b4'; g.fillRect(0, 150, W, 230);
  g.fillStyle = '#0d1a24'; g.fillRect(W / 2 - 330, 90, 660, 230);
  g.drawImage(wordmarkCanvas(600, 112), W / 2 - 300, 150);
  e.fillStyle = '#9ff5d9'; e.fillRect(W / 2 - 330, 90, 660, 230);
  for (const x of [380, W - 380]) { // side screens
    g.fillStyle = '#122a36'; g.fillRect(x - 150, 150, 300, 150);
    g.fillStyle = MINT; g.fillRect(x - 120, 180, 120, 14); g.fillStyle = '#ffffff'; g.fillRect(x - 120, 210, 220, 10); g.fillRect(x - 120, 232, 180, 10);
    e.fillStyle = '#4a8a7a'; e.fillRect(x - 150, 150, 300, 150);
  }
  // ceiling light lines and a ring chandelier
  e.fillStyle = '#ffe9c4'; for (let x = 40; x < W; x += 180) e.fillRect(x, 28, 110, 8);
  g.fillStyle = '#ffffff'; for (let x = 40; x < W; x += 180) g.fillRect(x, 28, 110, 8);
  g.strokeStyle = MINT; g.lineWidth = 6; g.beginPath(); g.ellipse(W / 2, 70, 260, 26, 0, 0, Math.PI * 2); g.stroke();
  e.strokeStyle = '#bfffe9'; e.lineWidth = 8; e.beginPath(); e.ellipse(W / 2, 70, 260, 26, 0, 0, Math.PI * 2); e.stroke();
  // floor and the reception desk
  g.fillStyle = '#e8e2d6'; g.fillRect(0, 380, W, 132);
  g.fillStyle = '#2b2f33'; g.fillRect(W / 2 - 300, 352, 600, 70);
  g.fillStyle = MINT; g.fillRect(W / 2 - 300, 346, 600, 8);
  e.fillStyle = '#7fe8c8'; e.fillRect(W / 2 - 300, 346, 600, 8);
  // people, plants
  let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const x = 60 + R() * (W - 120), hgt = 95 + R() * 30, y = 470;
    if (Math.abs(x - W / 2) < 320 && R() < 0.7) continue;
    g.fillStyle = ['#2b3440', '#3b4a5a', '#5a4a3a', '#1d1d1d', '#2f6bff', '#e5484d'][Math.floor(R() * 6)];
    g.fillRect(x - 11, y - hgt, 22, hgt); g.fillStyle = '#c59a77'; g.beginPath(); g.arc(x, y - hgt - 12, 11, 0, 7); g.fill();
  }
  for (const x of [140, 700, 1350, 1910]) { g.fillStyle = '#3e6b3a'; g.beginPath(); g.ellipse(x, 400, 40, 70, 0, 0, 7); g.fill(); g.fillStyle = '#8f8576'; g.fillRect(x - 26, 430, 52, 50); }
  // mullions every 2.5 m (64 px), a transom at the mezzanine
  g.fillStyle = '#e9eef0'; for (let x = 0; x <= W; x += 64) g.fillRect(x - 3, 0, 6, H);
  g.fillRect(0, 236, W, 6);
  const map = ctex(c), emissiveMap = ctex(ce);
  return { map, emissiveMap };
}

// The mark as a solid: three extruded towers standing on y = 0, `scale` metres per grid unit.
export function markGeometry(scale = 0.5, depth = 2.2) {
  const shapes = MARK_SHAPES.map((pts) => new THREE.Shape(pts.map(([px, py]) => new THREE.Vector2((px - 16) * scale, (32 - py) * scale))));
  const geo = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: depth * 0.055, bevelSize: depth * 0.045, bevelSegments: 2 });
  return geo.translate(0, -3 * scale, -depth / 2); // the lowest point of the mark sits on y = 0
}

const rot = (x, z, a) => ({ x: x * Math.cos(a) + z * Math.sin(a), z: -x * Math.sin(a) + z * Math.cos(a) });

export function buildCityHQ(scene, { colliders, kerb, addTrees, pickables, screens }) {
  const { G, F, SLAB, SIZES, TWIST } = HQ_DIMS;
  const cx = CITY_HQ.x, cz = CITY_HQ.z, y0 = kerb;
  const kit = new Kit(), trees = [], glowMats = [];
  const at = (x, y, z, o = {}) => ({ x: cx + x, y: y0 + y, z: cz + z, ...o });

  // ----- Forecourt: dark granite square, a stone step, and the four approaches -----
  kit.box(62, 0.05, 62, '#8f8a83', at(0, 0.025, 0));
  kit.box(60, 0.06, 60, '#a49e95', at(0, 0.04, 0));
  for (let k = -28; k <= 28; k += 4) { // inlaid joints
    kit.box(0.08, 0.065, 60, '#7e786f', at(k, 0.045, 0));
    kit.box(60, 0.065, 0.08, '#7e786f', at(0, 0.045, k));
  }
  kit.box(47, 0.3, 47, '#dcd7cd', at(0, 0.15, 0)); // the building's stone step
  kit.box(47.2, 0.04, 47.2, '#c9c3b8', at(0, 0.31, 0));

  // ----- Welcome Hall: double-height glass lobby behind a white colonnade -----
  const lobby = lobbyTextures();
  const lobbyMat = new THREE.MeshStandardMaterial({ map: lobby.map, emissiveMap: lobby.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.18, metalness: 0.25 });
  const hall = new THREE.Mesh(new THREE.BoxGeometry(40, G - 0.3, 40), [lobbyMat, lobbyMat, new THREE.MeshBasicMaterial({ color: 0xf2f2ee }), lobbyMat, lobbyMat, lobbyMat]);
  hall.position.set(cx, y0 + 0.3 + (G - 0.3) / 2, cz); hall.receiveShadow = true;
  scene.add(hall);
  const cols = [];
  for (let k = -20; k <= 20; k += 5) for (const s of [-1, 1]) {
    if (Math.abs(k) < 4) continue; // keep the entrances open
    cols.push([k, s * 22], [s * 22, k]);
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) cols.push([s * 22, t * 22]);
  const seen = new Set();
  for (const [x, z] of cols) {
    const key = x + ',' + z; if (seen.has(key)) continue; seen.add(key);
    kit.cyl(0.42, 0.48, G - 0.3, 18, '#f4f3ef', at(x, 0.3 + (G - 0.3) / 2, z));
    kit.cyl(0.6, 0.6, 0.25, 18, '#d9d4ca', at(x, 0.43, z));
  }
  // The slab over the hall: a white fascia with an LED line under its edge.
  kit.box(46, SLAB, 46, '#f3f3ef', at(0, G + SLAB / 2, 0));
  kit.box(46.2, 0.07, 46.2, '#a8f7dc', at(0, G - 0.04, 0), 'glow');
  kit.box(45.6, 0.06, 45.6, '#d6dcdc', at(0, G - 0.03, 0));

  // Entrances: a big canopy and a revolving door on the south (main) side, smaller ones elsewhere.
  // Door glass is clear (one shared transparent mesh), so you see into the lobby.
  const doors = [], clear = [], sliders = [];
  const pane = (geo, x, y, z, ry = 0) => clear.push(geo.rotateY(ry).translate(cx + x, y0 + y, cz + z));
  const doorGlass = new THREE.MeshStandardMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  let revolve = null;
  for (const [nx, nz, main] of [[0, 1, true], [0, -1, false], [1, 0, false], [-1, 0, false]]) {
    const ry = Math.atan2(nx, nz);
    const P = (a, b) => ({ x: nx * b + nz * a, z: nz * b - nx * a }); // a = along the face, b = outward
    const cw = main ? 16 : 10, cd = main ? 7 : 4, ch = main ? 6.2 : 5;
    const cp = P(0, 20 + cd / 2);
    kit.box(nx ? cd : cw, 0.5, nx ? cw : cd, '#f4f4f0', at(cp.x, ch, cp.z));
    kit.box(nx ? cd - 0.4 : cw - 0.4, 0.05, nx ? cw - 0.4 : cd - 0.4, '#d9fff2', at(cp.x, ch - 0.27, cp.z), 'glow');
    if (main) for (const a of [-7, 7]) { const p = P(a, 20 + cd - 0.6); kit.cyl(0.18, 0.18, ch, 10, '#2c3238', at(p.x, ch / 2, p.z), 'metal'); }
    // revolving drum (main) or sliding doors
    const dp = P(0, 20.2);
    if (main) {
      // revolving door: a clear drum, four glass wings on a steel post, a steel canopy ring
      pane(new THREE.CylinderGeometry(1.9, 1.9, 3.1, 32, 1, true), dp.x, 0.3 + 1.55, dp.z);
      // the wings turn slowly all the time, faster when someone walks up (see animate)
      revolve = new THREE.Mesh(mergeGeometries([Math.PI / 4, -Math.PI / 4].map((a) => new THREE.BoxGeometry(3.7, 2.9, 0.04).rotateY(a).toNonIndexed()), false), doorGlass);
      revolve.position.set(cx + dp.x, y0 + 0.3 + 1.5, cz + dp.z); revolve.renderOrder = 2; scene.add(revolve);
      kit.cyl(0.07, 0.07, 3.1, 10, '#c9ced3', at(dp.x, 0.3 + 1.55, dp.z), 'metal');
      kit.cyl(2.0, 2.0, 0.3, 32, '#2c3238', at(dp.x, 3.55, dp.z), 'metal');
      kit.cyl(2.0, 2.0, 0.06, 32, '#2c3238', at(dp.x, 0.33, dp.z), 'metal');
      kit.add(new THREE.TorusGeometry(1.98, 0.03, 6, 48), MINT, 'glow', at(dp.x, 3.38, dp.z, { rx: Math.PI / 2 }));
      // a pair of side doors in steel frames
      for (const a of [-4.4, 4.4]) {
        const p = P(a, 20.1);
        pane(new THREE.BoxGeometry(2.6, 3, 0.05), p.x, 1.8, p.z, ry);
        for (const e of [-1.3, 0, 1.3]) { const q = P(a + e, 20.1); kit.box(nx ? 0.12 : 0.08, 3, nx ? 0.08 : 0.12, '#2c3238', at(q.x, 1.8, q.z), 'metal'); }
        kit.box(nx ? 0.14 : 2.7, 0.12, nx ? 2.7 : 0.14, '#2c3238', at(p.x, 3.3, p.z), 'metal');
        const h2 = P(a + (a > 0 ? -0.35 : 0.35), 20.25); kit.box(nx ? 0.05 : 0.04, 1, nx ? 0.04 : 0.05, '#c9ced3', at(h2.x, 1.4, h2.z), 'metal');
      }
    } else {
      // sliding doors: two glass leaves in a steel frame
      // two leaves that slide apart when you come close (see animate)
      const leaves = [-1, 1].map((a0) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(2, 3.2, 0.05), doorGlass);
        m.rotation.y = ry; m.renderOrder = 2; scene.add(m);
        return { m, a0 };
      });
      const place = (open) => { for (const l of leaves) { const q = P(l.a0 * (1 + open * 1.85), 20.2); l.m.position.set(cx + q.x, y0 + 1.9, cz + q.z); } };
      place(0);
      sliders.push({ i: doors.length, place, open: 0 });
      for (const e of [-2, 0, 2]) { const q = P(e, 20.2); kit.box(nx ? 0.12 : 0.08, 3.2, nx ? 0.08 : 0.12, '#2c3238', at(q.x, 1.9, q.z), 'metal'); }
      kit.box(nx ? 0.14 : 4.1, 0.14, nx ? 4.1 : 0.14, '#2c3238', at(dp.x, 3.55, dp.z), 'metal');
    }
    const door = P(0, 20 + (main ? 7.5 : 5.5));
    doors.push({ x: cx + door.x, z: cz + door.z, yaw: ry });
    // the name over each entrance
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(main ? 15 : 9, main ? 2.4 : 1.45), new THREE.MeshBasicMaterial({ map: wordmarkTexture(1024, 164, { dark: false, suffix: 'HQ', transparent: true }), transparent: true, toneMapped: false }));
    const sp = P(0, 20.08 + (main ? 0 : 0));
    sign.position.set(cx + sp.x, y0 + (main ? 7.9 : 6.6), cz + sp.z); sign.rotation.y = ry;
    scene.add(sign);
  }

  // ----- Four office floors that turn 5° more on each level -----
  const look = { facade: 'glass', windows: 'curtain', primary: '#9fc6d4', trim: '#eef2f2', accent: MINT, glow: '#ffeed6', lit: 0.9 }; // open late: most floors lit
  const fm = scatterLights(facadeMaterial(look, 'city-hq'), 1.6);
  fm.userData.nightBase = 0.06; fm.userData.nightGain = 1.5; glowMats.push(fm);
  const cap = new THREE.MeshStandardMaterial({ color: 0xe9ebe8, roughness: 0.8 });
  const geos = [];
  let y = G + SLAB;
  SIZES.forEach((size, k) => {
    const a = TWIST * (k + 1), glassH = F - SLAB, gs = size - 3.2;
    geos.push(facadeBox(gs, glassH, gs, TILE_W, glassH * 4, y0 + y).rotateY(a).translate(cx, y0 + y + glassH / 2, cz));
    // slab above, with an LED line, a glass balustrade and planting on the balcony below
    const top = y + glassH;
    kit.box(size, SLAB, size, '#f4f4f0', at(0, top + SLAB / 2, 0, { ry: a }));
    kit.box(size + 0.1, 0.06, size + 0.1, '#bff9e6', at(0, top + 0.02, 0, { ry: a }), 'glow');
    for (const [ex, ez, len, ax] of [[0, 1, size, 'x'], [0, -1, size, 'x'], [1, 0, size, 'z'], [-1, 0, size, 'z']]) {
      const half = size / 2 - 0.15, p = rot(ex * half, ez * half, a);
      const w = ax === 'x' ? len : 0.08, d = ax === 'x' ? 0.08 : len;
      kit.box(w, 1.1, d, '#bcd9e2', at(p.x, y + 0.55, p.z, { ry: a }), 'glass');
      const pin = rot(ex * (half - 0.7), ez * (half - 0.7), a);
      kit.box(ax === 'x' ? len - 2.6 : 0.9, 0.55, ax === 'x' ? 0.9 : len - 2.6, '#7a6a58', at(pin.x, y + 0.28, pin.z, { ry: a }));
      kit.box(ax === 'x' ? len - 2.8 : 0.75, 0.5, ax === 'x' ? 0.75 : len - 2.8, '#4d7c3d', at(pin.x, y + 0.7, pin.z, { ry: a }), 'leaf');
    }
    y = top + SLAB;
  });
  const roofY = y; // top of the last slab
  const merged = mergeGeometries(geos, false); merged.clearGroups();
  for (let k = 0, off = 0; k < geos.length; k++, off += 36) { merged.addGroup(off, 12, 0); merged.addGroup(off + 12, 12, 1); merged.addGroup(off + 24, 12, 0); }
  geos.forEach((g) => g.dispose());
  const tower = new THREE.Mesh(merged, [fm, cap]); tower.castShadow = tower.receiveShadow = true;
  scene.add(tower);

  // ----- The roof: Sky Deck terrace, trees, a pavilion and the Business City mark -----
  const ra = TWIST * SIZES.length, rs = SIZES[SIZES.length - 1];
  for (const [ex, ez, ax] of [[0, 1, 'x'], [0, -1, 'x'], [1, 0, 'z'], [-1, 0, 'z']]) {
    const p = rot(ex * (rs / 2 - 0.2), ez * (rs / 2 - 0.2), ra);
    kit.box(ax === 'x' ? rs : 0.08, 1.2, ax === 'x' ? 0.08 : rs, '#bcd9e2', at(p.x, roofY + 0.6, p.z, { ry: ra }), 'glass');
  }
  kit.box(rs - 1, 0.08, rs - 1, '#b9a58a', at(0, roofY + 0.04, 0, { ry: ra })); // timber deck
  for (const [lx, lz] of [[-14, -14], [14, -14], [-14, 14], [14, 14], [0, -15], [-15, 0], [15, 0]]) {
    const p = rot(lx, lz, ra);
    kit.box(3.2, 0.9, 3.2, '#8b7d6b', at(p.x, roofY + 0.45, p.z, { ry: ra }));
    trees.push([cx + p.x, cz + p.z, 0.75, y0 + roofY + 0.9]);
  }
  { // pavilion with a bar on the north side of the deck
    const p = rot(0, -10, ra);
    kit.box(14, 0.4, 6, '#f4f4f0', at(p.x, roofY + 3.6, p.z, { ry: ra }));
    for (const a of [-6.6, 6.6]) for (const b of [-2.7, 2.7]) { const q = rot(a, -10 + b, ra); kit.cyl(0.12, 0.12, 3.4, 8, '#2c3238', at(q.x, roofY + 1.7, q.z), 'metal'); }
    const q = rot(0, -11.5, ra); kit.box(9, 1.1, 1, '#2c3238', at(q.x, roofY + 0.55, q.z, { ry: ra }), 'metal');
    kit.box(9.2, 0.05, 1.2, MINT, at(q.x, roofY + 1.12, q.z, { ry: ra }), 'glow');
  }
  // The mark: three extruded towers, 16 m tall, facing the main entrance.
  const markGeo = markGeometry(0.5, 2.2);
  const markMat = new THREE.MeshStandardMaterial({ color: MINT, emissive: new THREE.Color(MINT), emissiveIntensity: 0.12, roughness: 0.28, metalness: 0.35 });
  const mark = new THREE.Mesh(markGeo, markMat);
  mark.position.set(cx, y0 + roofY + 0.4, cz + 2); mark.castShadow = true;
  scene.add(mark);
  kit.box(16, 0.4, 3.4, '#2c3238', at(0, roofY + 0.2, 2), 'metal');
  kit.cyl(0.08, 0.12, 6, 6, '#d7dde3', at(0, roofY + 0.4 + 13.5 + 3, 1.8), 'metal'); // mast on the tallest tower
  kit.sphere(0.32, '#ff3b30', at(0, roofY + 0.4 + 19.7, 1.8), 'glow');

  // ----- Out front: reflecting pools on the main approach and two LED totems -----
  const water = new THREE.MeshStandardMaterial({ color: 0x2f8da0, roughness: 0.08, metalness: 0.35, emissive: 0x08303a, emissiveIntensity: 0.4 });
  for (const s of [-1, 1]) {
    const px = s * 9.5, pz = 38;
    kit.box(6.4, 0.5, 15.4, '#d9d4ca', at(px, 0.25, pz));
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 14.6).rotateX(-Math.PI / 2), water);
    pool.position.set(cx + px, y0 + 0.46, cz + pz); scene.add(pool);
    for (let i = 0; i < 4; i++) kit.cyl(0.09, 0.09, 0.1, 8, '#e8fbff', at(px, 0.5, pz - 6 + i * 4), 'glow');
    colliders.push({ x: cx + px, z: cz + pz, hw: 3.2, hd: 7.7, h: 0.6 });
    // LED totem, facing the approach
    const tx = s * 17, tz = 30;
    kit.box(4.2, 7.4, 0.7, '#1a2026', at(tx, 3.9, tz), 'metal');
    kit.box(4.3, 0.3, 0.8, MINT, at(tx, 0.15, tz), 'glow');
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 6.6), screens.channel(s > 0 ? 5 : 2));
    scr.position.set(cx + tx, y0 + 4.05, cz + tz + 0.37); scene.add(scr);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 6.6), screens.channel(s > 0 ? 3 : 6));
    back.position.set(cx + tx, y0 + 4.05, cz + tz - 0.37); back.rotation.y = Math.PI; scene.add(back);
    colliders.push({ x: cx + tx, z: cz + tz, hw: 2.2, hd: 0.5, h: 7.6 });
  }
  // planters with trees at the corners of the forecourt, benches facing the building
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (const [a, b] of [[26, 18], [18, 26], [26, 26]]) {
      const x = sx * a, z = sz * b;
      kit.box(3, 0.7, 3, '#bdb6a8', at(x, 0.35, z)); kit.box(2.6, 0.08, 2.6, '#4b4033', at(x, 0.72, z));
      trees.push([cx + x, cz + z, 1.05, y0 + 0.72]); colliders.push({ x: cx + x, z: cz + z, hw: 1.5, hd: 1.5, h: 0.8 });
    }
    for (const [a, b, ry] of [[sx * 26, sz * 9, sx > 0 ? -Math.PI / 2 : Math.PI / 2], [sx * 9, sz * 26, sz > 0 ? Math.PI : 0]]) {
      if (sz > 0 && b === 26 && Math.abs(a) < 12) continue; // keep the main approach clear
      kit.box(2.6, 0.45, 0.7, '#cfc8bb', at(a, 0.23, b, { ry })); kit.box(2.4, 0.08, 0.6, '#8a5a3b', at(a, 0.5, b, { ry }));
    }
  }

  // ----- Colliders, picking, night lighting -----
  colliders.push({ x: cx, z: cz, hw: 22.6, hd: 22.6, h: y0 + roofY + 20 });
  const built = kit.build();
  scene.add(built);
  const glassDoors = new THREE.Mesh(mergeGeometries(clear.map((g) => g.index ? g.toNonIndexed() : g), false), doorGlass);
  glassDoors.renderOrder = 2; scene.add(glassDoors);
  addTrees(scene, trees, 'city-hq');
  for (const m of [hall, tower, mark]) { m.userData.pick = { type: 'hq' }; pickables.push(m); }
  built.traverse((m) => { if (m.isMesh) { m.userData.pick = { type: 'hq' }; pickables.push(m); } });

  return {
    def: CITY_HQ, id: CITY_HQ.id, x: cx, z: cz, half: 23, height: roofY + 20.5,
    door: doors[0], doors,
    // doors: the revolving door turns, the sliding doors open for whoever walks up
    animate(dt, px, pz) {
      const main = doors[0], nearMain = Math.hypot(main.x - px, main.z - pz) < 12;
      if (revolve) revolve.rotation.y += dt * (nearMain ? 1.5 : 0.3);
      for (const sl of sliders) {
        const d = doors[sl.i], want = Math.hypot(d.x - px, d.z - pz) < 8 ? 1 : 0;
        if (Math.abs(want - sl.open) < 0.002) continue;
        sl.open += (want - sl.open) * Math.min(1, dt * (want ? 6 : 3));
        sl.place(sl.open);
      }
    },
    update(n) {
      for (const m of glowMats) m.emissiveIntensity = m.userData.nightBase + n * m.userData.nightGain;
      lobbyMat.emissiveIntensity = 0.3 + n * 0.85;
      markMat.emissiveIntensity = 0.12 + n * 0.9;
      water.emissiveIntensity = 0.4 + n * 0.8;
    },
  };
}

// The HQ in the shape the interior, the HUD and the panels expect from a building.
export function hqSummary() {
  const services = CITY_HQ.floors.flatMap((f) => f.services.map((s) => ({ ...s, floor: f.n })));
  return {
    id: CITY_HQ.id, hq: true, name: CITY_HQ.name, tagline: CITY_HQ.tagline,
    story: 'Business City HQ is the city\'s own building. It is where founders claim their plots and where visitors find every startup, deal, job and pitch in the city.',
    primary: '#e9eef0', accent: MINT, glow: '#bff9e6', template: 'glass', category: 'tech', district: 'P',
    floors: CITY_HQ.floors.length, logo: null, website: '', isOwner: false, jobs: [], team: [], deal: null, perk: null, listing: null,
    board: { headline: CITY_HQ.name, announcement: CITY_HQ.tagline, metrics: [] },
    products: services.map((s) => ({ id: s.id, name: s.name, desc: s.desc, price: 'City service', floor: s.floor, panel: s.panel })),
  };
}
