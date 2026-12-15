// The metropolis around the startup district: a ring of built-up Manhattan-style blocks, Founders Park,
// the river with two suspension bridges, and the far skyline across the water.
// Why: a business district reads as "real" when it sits inside a dense, continuous city (street walls,
// setback towers, shops at street level, water towers on old roofs). The ring is scenery only: no plots,
// nothing to buy, so it never competes with founders' HQs for attention at street level.
// Performance: every tower is a few boxes merged into one mesh per material (about 15 draw calls for
// ~600 towers), with world-unit UVs so windows line up floor by floor.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITY, WORLD_HALF, PARK, blockKind, blockCenter } from '../../../shared/config.js';
import { Kit, facadeBox, rng, shade } from './geo.js';
import { facadeMaterial, roofMaterial, scatterLights, TILE_W, TILE_H } from './facades.js';

const B = CITY.BLOCK, PITCH = CITY.PITCH;
const SW = 6, LOT = B / 2 - SW; // 34: half the buildable square inside the sidewalks
const SHOP_H = 5.2;

// Shared looks for the background city. Curtain-wall glass, pre-war limestone, brick and modern concrete.
const LOOKS = [
  { id: 'glassBlue', facade: 'glass', windows: 'curtain', primary: '#86a6c0', trim: '#2a3340', kind: 'glass' },
  { id: 'glassTeal', facade: 'glass', windows: 'curtain', primary: '#6f9590', trim: '#1f2b2b', kind: 'glass' },
  { id: 'glassDark', facade: 'glass', windows: 'curtain', primary: '#4a5560', trim: '#15191d', kind: 'glass' },
  { id: 'glassSilver', facade: 'glass', windows: 'curtain', primary: '#b4c0ca', trim: '#5a6670', kind: 'glass' },
  { id: 'limestone', facade: 'stone', windows: 'grid', primary: '#d9cfbb', trim: '#5f5446', kind: 'prewar' },
  { id: 'limeArch', facade: 'stone', windows: 'arched', primary: '#cdbfa6', trim: '#55493a', kind: 'prewar' },
  { id: 'brickRed', facade: 'brick', windows: 'grid', primary: '#8e4a36', trim: '#efe4d2', kind: 'brick' },
  { id: 'brickBrown', facade: 'brick', windows: 'grid', primary: '#6e4b3a', trim: '#ddd0bb', kind: 'brick' },
  { id: 'concrete', facade: 'concrete', windows: 'ribbon', primary: '#d3cec6', trim: '#2f343a', kind: 'modern' },
  { id: 'metal', facade: 'metal', windows: 'ribbon', primary: '#bcc2c8', trim: '#2f343a', kind: 'modern' },
];
// A portion of unused lots have a replaceable shell, keeping streets active
// until an owner claims the plot. The plaza-facing corners stay open.
export function vacantHeight(p) {
  const r = rng('vacant/' + p.id);
  if (r() < .22 || p.tier === 'prime' && Math.min(Math.abs(p.x), Math.abs(p.z)) === 30 && Math.max(Math.abs(p.x), Math.abs(p.z)) < 150) return 0;
  const outside = Math.max(Math.abs(p.x), Math.abs(p.z)) > 200;
  return 5 + CITY.FLOOR_H * (2 + Math.floor(r() ** 1.55 * (outside ? 20 : 9)));
}

const BY_KIND = { glass: LOOKS.filter((l) => l.kind === 'glass'), prewar: LOOKS.filter((l) => l.kind === 'prewar'), brick: LOOKS.filter((l) => l.kind === 'brick'), modern: LOOKS.filter((l) => l.kind === 'modern') };

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

// Street-level shops: 4 shopfronts per 48 m tile, with signs, awnings and lit windows at night.
const SHOPS = [['DELI', '#1d5c3a'], ['PIZZA', '#b3202a'], ['BAGELS', '#c9822b'], ['PHARMACY', '#1f6f9a'], ['CAFÉ', '#3b2a1e'], ['BANK', '#20344f'], ['FLOWERS', '#7a3e6d'],
  ['BOOKS', '#5b3a29'], ['SUSHI', '#111111'], ['CHAI', '#9c4a1a'], ['HARDWARE', '#8a6d1d'], ['GYM', '#222831'], ['TAILOR', '#4b3f72'], ['OPTICIAN', '#2e5e5a'], ['BAKERY', '#a35a2a'], ['GROCERY', '#2f6b2f']];
function shopfrontMaterial(seed) {
  const R = rng('shops' + seed);
  const Wpx = 1024, Hpx = 128;
  const c = cv(Wpx, Hpx), g = c.getContext('2d', { willReadFrequently: true });
  const ce = cv(Wpx, Hpx), e = ce.getContext('2d', { willReadFrequently: true }); e.fillStyle = '#000'; e.fillRect(0, 0, Wpx, Hpx);
  g.fillStyle = '#2a2b2e'; g.fillRect(0, 0, Wpx, Hpx);
  for (let k = 0; k < 4; k++) {
    const x0 = k * 256, [name, col] = SHOPS[Math.floor(R() * SHOPS.length)];
    // pier between shops
    g.fillStyle = '#3a3b3f'; g.fillRect(x0, 0, 10, Hpx);
    // sign band
    g.fillStyle = col; g.fillRect(x0 + 10, 6, 246, 24);
    g.fillStyle = '#f7f2e8'; g.font = '700 17px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, x0 + 133, 19);
    e.fillStyle = shade(col, 0.35); e.fillRect(x0 + 10, 6, 246, 24); e.fillStyle = '#ffffff'; e.font = '700 17px Inter, Arial, sans-serif'; e.textAlign = 'center'; e.textBaseline = 'middle'; e.fillText(name, x0 + 133, 19);
    // awning
    if (R() < 0.6) { g.fillStyle = shade(col, -0.15); g.fillRect(x0 + 14, 30, 238, 9); for (let s = 0; s < 238; s += 20) { g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x0 + 14 + s, 30, 10, 9); } }
    // glass shopfront with goods and a door
    const gy = 40, gh = Hpx - gy - 4;
    const gr = g.createLinearGradient(0, gy, 0, gy + gh); gr.addColorStop(0, '#5d6b77'); gr.addColorStop(1, '#2c343b');
    g.fillStyle = gr; g.fillRect(x0 + 16, gy, 234, gh);
    for (let s = 0; s < 7; s++) { g.fillStyle = `hsl(${Math.floor(R() * 360)},35%,${45 + R() * 25}%)`; g.fillRect(x0 + 24 + s * 30 + R() * 6, gy + 30 + R() * 20, 14 + R() * 8, 14 + R() * 20); }
    g.fillStyle = '#1b1d20'; g.fillRect(x0 + 112, gy + 4, 34, gh - 4); g.fillStyle = '#7f8c96'; g.fillRect(x0 + 116, gy + 8, 26, gh - 12);
    g.fillStyle = '#1b1d20'; for (const mx of [64, 190]) g.fillRect(x0 + mx, gy, 3, gh);
    // night: warm interior light
    const eg = e.createLinearGradient(0, gy, 0, gy + gh); eg.addColorStop(0, '#ffe6b8'); eg.addColorStop(1, '#c79a5a');
    e.globalAlpha = 0.65 + R() * 0.3; e.fillStyle = eg; e.fillRect(x0 + 16, gy, 234, gh); e.globalAlpha = 1;
  }
  const m = new THREE.MeshStandardMaterial({ map: ctex(c), emissiveMap: ctex(ce), emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.45, metalness: 0.2 });
  m.userData.nightBase = 0.05; m.userData.nightGain = 1.1;
  return m;
}

// facadeBox split into side walls and the roof face, translated into place.
function boxParts(w, h, d, x, y0, z, tileW, tileH, uOff = 0, vOff = 0) {
  const g = facadeBox(w, h, d, tileW, tileH, y0).toNonIndexed();
  g.translate(x, y0 + h / 2, z);
  const take = (ranges) => {
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const src = g.attributes[name], sz = src.itemSize, arr = [];
      for (const [a, b] of ranges) for (let i = a; i < b; i++) for (let k = 0; k < sz; k++) arr.push(src.array[i * sz + k] + (name === 'uv' ? (k === 0 ? uOff : vOff) : 0));
      out.setAttribute(name, new THREE.Float32BufferAttribute(arr, sz));
    }
    return out;
  };
  const sides = take([[0, 12], [24, 36]]), top = take([[12, 18]]);
  g.dispose();
  return { sides, top };
}

export function buildManhattan(scene, { colliders, kerb, addTrees }) {
  const R = rng('manhattan');
  const mats = new Map(); // look id -> material
  const sideLists = new Map(); // look id -> geometries
  const shopMats = [shopfrontMaterial('a'), shopfrontMaterial('b')];
  const shopLists = [[], []];
  const roofs = [];
  const kit = new Kit();
  const night = [...shopMats];
  const mat = (look) => {
    if (!mats.has(look.id)) {
      const m = scatterLights(facadeMaterial(look, 'city-' + look.id), 0.45);
      m.userData.nightBase = 0; m.userData.nightGain = 0.72;
      mats.set(look.id, m); sideLists.set(look.id, []); night.push(m);
    }
    return look.id;
  };
  const addBox = (look, w, h, d, x, y0, z) => {
    const id = mat(look);
    const { sides, top } = boxParts(w, h, d, x, y0, z, TILE_W, TILE_H, Math.floor(R() * 4) * 0.25, Math.floor(R() * 4) * 0.25);
    sideLists.get(id).push(sides); roofs.push(top);
  };
  const addShops = (w, d, x, z) => {
    const { sides, top } = boxParts(w, SHOP_H, d, x, kerb, z, 48, SHOP_H, R(), 0);
    shopLists[R() < 0.5 ? 0 : 1].push(sides); top.dispose();
  };
  // Rooftop details that make a skyline read as New York.
  const waterTower = (x, y, z) => {
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kit.box(0.25, 3, 0.25, '#2d2a26', { x: x + lx * 1.3, y: y + 1.5, z: z + lz * 1.3 }, 'metal');
    kit.cyl(2.1, 2.1, 4.2, 14, '#6b4a33', { x, y: y + 5.1, z });
    for (const hy of [3.6, 5.1, 6.6]) kit.cyl(2.15, 2.15, 0.12, 14, '#2d2a26', { x, y: y + hy, z }, 'metal');
    kit.cyl(0.2, 2.3, 1.6, 14, '#3b2f25', { x, y: y + 8, z });
  };
  const plant = (x, y, z, w, d) => { kit.box(w, 3.2, d, '#8f8b84', { x, y: y + 1.6, z }); kit.box(w * 0.5, 1.2, d * 0.4, '#6f6b64', { x, y: y + 3.8, z }, 'metal'); };
  const spire = (x, y, z, h) => { kit.cyl(0.25, 1.4, h, 8, '#c9ccd0', { x, y: y + h / 2, z }, 'metal'); kit.sphere(0.5, '#ff3b30', { x, y: y + h + 0.3, z }, 'glow'); };
  const crown = (x, y, z, w, d, col) => { // Art Deco stepped crown, lit at night
    for (let k = 0; k < 3; k++) kit.box(w * (0.8 - k * 0.22), 4, d * (0.8 - k * 0.22), col, { x, y: y + 2 + k * 4, z });
    kit.box(w * 0.16, 0.5, d * 0.16, '#fff1c9', { x, y: y + 12.4, z }, 'glow');
  };

  // One building on a lot (cx, cz, half sizes hw, hd), facing the street on its outer sides.
  function tower(cx, cz, hw, hd, H, kind) {
    const look = BY_KIND[kind][Math.floor(R() * BY_KIND[kind].length)];
    addShops(hw * 2, hd * 2, cx, cz);
    let y = kerb + SHOP_H, w = hw * 2, d = hd * 2;
    const top = kerb + H;
    if (kind === 'glass') {
      // podium, then a slender shaft; the tallest get a spire or a lit crown
      const pod = Math.min(top, y + 14 + R() * 10);
      addBox(look, w, pod - y, d, cx, y, cz); y = pod;
      if (top > y + 4) { w -= 4 + R() * 4; d -= 4 + R() * 4; addBox(look, w, top - y, d, cx, y, cz); }
      if (H > 170 && R() < 0.6) spire(cx, top, cz, 18 + R() * 30);
      else if (H > 120 && R() < 0.5) crown(cx, top, cz, w, d, shade(look.primary, -0.2));
      else plant(cx, top, cz, w * 0.4, d * 0.4);
    } else {
      // wedding-cake setbacks, as the 1916 zoning law shaped pre-war New York
      const tiers = H > 90 ? 3 : H > 45 ? 2 : 1;
      let rem = top - y;
      for (let t = 0; t < tiers; t++) {
        const hh = t === tiers - 1 ? rem : rem * (0.5 + R() * 0.15);
        addBox(look, w, hh, d, cx, y, cz); y += hh; rem -= hh;
        w = Math.max(10, w - 6 - R() * 4); d = Math.max(10, d - 6 - R() * 4);
      }
      if (kind !== 'modern' && R() < 0.75) waterTower(cx + (R() - 0.5) * w * 0.4, top, cz + (R() - 0.5) * d * 0.4);
      else plant(cx, top, cz, Math.min(10, w * 0.5), Math.min(8, d * 0.5));
      if (H > 150 && R() < 0.5) spire(cx, top, cz, 14 + R() * 20);
    }
    // Include rooftop equipment and pinnacles in the flight envelope.
    colliders.push({ x: cx, z: cz, hw, hd, h: top + (H > 150 ? 48 : H > 120 ? 13 : 9) });
  }

  // Taller toward the startup district (a "midtown" peak), lower at the waterfront.
  const ring = (i, j) => Math.max(-i - 1, -j - 1, i - CITY.N, j - CITY.N); // 0 = next to the core
  for (let j = -CITY.RING; j < CITY.N + CITY.RING; j++) for (let i = -CITY.RING; i < CITY.N + CITY.RING; i++) {
    if (blockKind(i, j) !== 'fabric') continue;
    const c = blockCenter(i, j);
    const rg = ring(i, j);
    const peak = rg === 0 ? 1 : 0.62;
    const pick = R();
    const H = (base) => Math.max(22, base * peak * (0.55 + R() * 0.9));
    const kindFor = (h) => (h > 110 ? (R() < 0.8 ? 'glass' : 'prewar') : h > 60 ? ['glass', 'prewar', 'modern', 'glass'][Math.floor(R() * 4)] : ['brick', 'brick', 'prewar', 'modern'][Math.floor(R() * 4)]);
    if (pick < 0.12) { // one supertall on a podium
      const h = 180 + R() * 110;
      tower(c.x, c.z, LOT, LOT, h, 'glass');
    } else if (pick < 0.5) { // four towers
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const h = H(120); tower(c.x + sx * LOT / 2, c.z + sz * LOT / 2, LOT / 2 - 0.5, LOT / 2 - 0.5, h, kindFor(h)); }
    } else if (pick < 0.8) { // street wall of six mid-rise buildings
      for (const sz of [-1, 1]) for (const k of [-1, 0, 1]) { const h = H(70); tower(c.x + k * (LOT * 2 / 3), c.z + sz * LOT / 2, LOT / 3 - 0.5, LOT / 2 - 0.5, h, kindFor(h)); }
    } else { // a slab tower along one street and a row of brick buildings behind
      const s = R() < 0.5 ? -1 : 1, h = H(170);
      tower(c.x, c.z + s * LOT * 0.45, LOT, LOT * 0.55 - 0.5, h, 'glass');
      for (const k of [-1, 0, 1]) { const hh = 22 + R() * 30; tower(c.x + k * (LOT * 2 / 3), c.z - s * LOT * 0.55, LOT / 3 - 0.5, LOT * 0.45 - 0.5, hh, 'brick'); }
    }
  }

  // ---------- Founders Park ----------
  const p0 = blockCenter(PARK.i0, PARK.j0), p1 = blockCenter(PARK.i1, PARK.j1);
  const px0 = p0.x - B / 2, px1 = p1.x + B / 2, pz0 = p0.z - B / 2, pz1 = p1.z + B / 2;
  const pcx = (px0 + px1) / 2, pcz = (pz0 + pz1) / 2, pw = px1 - px0, pd = pz1 - pz0;
  const grassC = cv(256, 256), gg = grassC.getContext('2d', { willReadFrequently: true }); gg.fillStyle = '#5f8d47'; gg.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 5000; k++) { gg.fillStyle = `rgba(${R() < 0.5 ? '30,60,20' : '140,180,90'},0.18)`; gg.fillRect(R() * 256, R() * 256, 2, 2); }
  const gt = ctex(grassC); gt.repeat.set(pw / 12, pd / 12);
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 }));
  lawn.position.set(pcx, kerb + 0.01, pcz); lawn.receiveShadow = true; scene.add(lawn);
  // stone wall, perimeter path and two cross paths
  for (const s of [-1, 1]) { kit.box(pw, 0.9, 0.5, '#a49d90', { x: pcx, y: kerb + 0.45, z: pcz + s * (pd / 2 - 0.3) }); kit.box(0.5, 0.9, pd, '#a49d90', { x: pcx + s * (pw / 2 - 0.3), y: kerb + 0.45, z: pcz }); }
  const pathC = '#cfc6b4';
  for (const s of [-1, 1]) { kit.box(pw - 8, 0.04, 4, pathC, { x: pcx, y: kerb + 0.03, z: pcz + s * (pd / 2 - 5) }); kit.box(4, 0.04, pd - 8, pathC, { x: pcx + s * (pw / 2 - 5), y: kerb + 0.03, z: pcz }); }
  kit.box(pw - 8, 0.04, 4, pathC, { x: pcx, y: kerb + 0.03, z: pcz });
  for (const fx of [-0.25, 0.25]) kit.box(4, 0.04, pd - 8, pathC, { x: pcx + fx * pw, y: kerb + 0.03, z: pcz });
  // the reservoir, with a stone edge (not walkable)
  const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3b6a7a, roughness: 0.06, metalness: 0.3, envMapIntensity: 1.5 }));
  const lx = pcx + pw * 0.32, lz = pcz - pd * 0.18, lr = 34;
  lake.scale.set(lr * 1.4, 1, lr); lake.position.set(lx, kerb + 0.05, lz); scene.add(lake);
  const rim = new THREE.Mesh(new THREE.RingGeometry(1, 1.04, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb9b2a4 }));
  rim.scale.set(lr * 1.4, 1, lr); rim.position.set(lx, kerb + 0.07, lz); scene.add(rim);
  colliders.push({ x: lx, z: lz, hw: lr * 1.3, hd: lr * 0.9 });
  // bandstand on the great lawn
  const bx = pcx - pw * 0.3, bz = pcz + pd * 0.15;
  kit.cyl(7, 7.4, 0.8, 16, '#d8d1c2', { x: bx, y: kerb + 0.4, z: bz });
  for (let a = 0; a < 8; a++) kit.cyl(0.18, 0.18, 4, 8, '#f2efe8', { x: bx + Math.cos(a * Math.PI / 4) * 6, y: kerb + 2.8, z: bz + Math.sin(a * Math.PI / 4) * 6 });
  kit.cyl(0.4, 7.6, 2.6, 16, '#3f6b55', { x: bx, y: kerb + 6.1, z: bz });
  colliders.push({ x: bx, z: bz, hw: 7, hd: 7 });
  // trees in groves, kept off the paths and the lake
  const trees = [];
  for (let k = 0; k < 420 && trees.length < 320; k++) {
    const x = px0 + 6 + R() * (pw - 12), z = pz0 + 6 + R() * (pd - 12);
    if (Math.abs(z - pcz) < 5 || Math.abs(z - pcz) > pd / 2 - 8 || Math.abs(x - pcx) > pw / 2 - 8) continue;
    if (Math.abs(x - (pcx - 0.25 * pw)) < 5 || Math.abs(x - (pcx + 0.25 * pw)) < 5) continue;
    if (((x - lx) / (lr * 1.4 + 6)) ** 2 + ((z - lz) / (lr + 6)) ** 2 < 1) continue;
    if (Math.hypot(x - bx, z - bz) < 26) continue;
    trees.push([x, z, 0.9 + R() * 0.9, kerb]);
  }
  addTrees(scene, trees, 'park-groves');

  // ---------- River, promenade and bridges ----------
  const rIn = WORLD_HALF + 50, rOut = WORLD_HALF + 170;
  function bridge(axis, along) { // a suspension bridge across the river; axis = 'x' crosses the east/west channel
    const k = new Kit();
    const L = rOut - rIn + 60, deckY = 9, span = rOut - rIn;
    const mid = (rIn + rOut) / 2;
    const P = (u, y, v) => (axis === 'x' ? { x: Math.sign(along.side) * (mid + u), y, z: along.at + v } : { x: along.at + v, y, z: Math.sign(along.side) * (mid + u) });
    const deck = (u, len, y, w, col, m) => { const q = P(u, y, 0); k.box(axis === 'x' ? len : w, 1.2, axis === 'x' ? w : len, col, q, m); };
    deck(0, L, deckY, 22, '#5d5f63');
    deck(0, L, deckY + 0.65, 20, '#2f3236');
    for (const s of [-1, 1]) { // stone towers with twin gothic openings
      const tu = s * span * 0.32;
      for (const v of [-9, 9]) { const q = P(tu, 22, v); k.box(axis === 'x' ? 6 : 5, 44, axis === 'x' ? 5 : 6, '#b7a88f', q); }
      const top = P(tu, 46, 0); k.box(axis === 'x' ? 7 : 24, 4, axis === 'x' ? 24 : 7, '#a8997f', top);
      const mid2 = P(tu, 30, 0); k.box(axis === 'x' ? 5.4 : 14, 3, axis === 'x' ? 14 : 5.4, '#a8997f', mid2);
    }
    // main cables as sagging segments, with vertical suspenders
    for (const v of [-9.5, 9.5]) {
      const pts = [];
      for (let t = 0; t <= 40; t++) { const u = -L / 2 + (L * t) / 40; const a = Math.abs(u) / (span * 0.32); const y = a <= 1 ? deckY + 6 + 40 * a * a : deckY + 46 - 36 * Math.min(1, (a - 1) * 1.6); pts.push(P(u, y, v)); }
      for (let t = 0; t < pts.length - 1; t++) {
        const a = new THREE.Vector3(pts[t].x, pts[t].y, pts[t].z), b = new THREE.Vector3(pts[t + 1].x, pts[t + 1].y, pts[t + 1].z);
        const len = a.distanceTo(b), mid3 = a.clone().add(b).multiplyScalar(0.5);
        const g = new THREE.CylinderGeometry(0.35, 0.35, len, 6);
        const m4 = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0)); const q = new THREE.Quaternion().setFromRotationMatrix(m4);
        g.rotateX(Math.PI / 2); g.applyQuaternion(q); g.translate(mid3.x, mid3.y, mid3.z);
        k.add(g, '#4a4f55', 'metal');
        if (t % 2 === 0 && pts[t].y > deckY + 2) { const sy = (pts[t].y + deckY) / 2; const len2 = pts[t].y - deckY; k.cyl(0.08, 0.08, len2, 4, '#4a4f55', { x: pts[t].x, y: sy, z: pts[t].z }, 'metal'); }
      }
    }
    // lamps along the deck
    for (let u = -L / 2 + 8; u < L / 2; u += 16) for (const v of [-10.5, 10.5]) { const q = P(u, deckY + 3.2, v); k.cyl(0.08, 0.08, 4.4, 6, '#2d3135', q, 'metal'); k.sphere(0.3, '#ffe2a8', { ...q, y: deckY + 5.5 }, 'glow'); }
    scene.add(k.build());
  }
  bridge('x', { side: 1, at: -200 }); // east river, on the line of Ledger Street
  bridge('z', { side: 1, at: 200 });  // south river, on the line of Pitch Road

  // ---------- The far city across the river ----------
  for (let gx = -15; gx <= 15; gx++) for (let gz = -15; gz <= 15; gz++) {
    const x = gx * 95 + (R() - 0.5) * 20, z = gz * 95 + (R() - 0.5) * 20;
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m < rOut + 38 || m > 1420 || R() < 0.12) continue;
    const far = (m - rOut) / 900;
    const h = (18 + Math.pow(R(), 2.2) * 155) * (1.1 - far * 0.6);
    const kind = h > 110 ? 'glass' : R() < 0.5 ? 'prewar' : 'modern';
    const look = BY_KIND[kind][Math.floor(R() * BY_KIND[kind].length)];
    const w = 40 + R() * 29, d = 40 + R() * 29;
    addBox(look, w, h * 0.6, d, x, 0, z);
    addBox(look, w * 0.72, h * 0.4, d * 0.72, x, h * 0.6, z);
    if (h > 220 && R() < 0.5) spire(x, h, z, 20 + R() * 25);
  }

  // A lower waterfront street wall fills the spaces between distant towers.
  for (let i = -11; i <= 11; i++) for (const s of [-1, 1]) for (const across of [true, false]) {
    const pos = s * (rOut + 23), h = 7 + R() * 28;
    addBox(LOOKS[4 + Math.floor(R() * 6)], across ? 57 : 32, h, across ? 32 : 57, across ? i * 60 : pos, 0, across ? pos : i * 60);
  }

  // ---------- Merge into a few meshes ----------
  for (const [id, list] of sideLists) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list, false), mats.get(id));
    mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
    list.forEach((g) => g.dispose());
  }
  shopLists.forEach((list, k) => { if (!list.length) return; const mesh = new THREE.Mesh(mergeGeometries(list, false), shopMats[k]); mesh.receiveShadow = true; scene.add(mesh); list.forEach((g) => g.dispose()); });
  const roofMesh = new THREE.Mesh(mergeGeometries(roofs, false), roofMaterial()); roofMesh.receiveShadow = true; scene.add(roofMesh);
  roofs.forEach((g) => g.dispose());
  scene.add(kit.build({ tiled: true }));

  const vacantRoof = roofMaterial();
  let fill = null, lastEmpty = null;
  function refreshVacant(plots) {
    const key = plots.map(p => p.id).join(',');
    if (key === lastEmpty) return;
    lastEmpty = key;
    if (fill) {
      scene.remove(fill);
      fill.traverse(o => { if (o.isMesh && !o.isInstancedMesh) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    }
    fill = new THREE.Group();
    const facades = new Map(), detail = new Kit(), trees = [];
    const batch = (material, geo) => {
      if (!facades.has(material)) facades.set(material, []);
      facades.get(material).push(geo);
    };
    for (const p of plots) {
      const H = vacantHeight(p), R = rng('district/' + p.id);
      const x = p.x, z = p.z, front = p.facing;
      if (!H) {
        // Plant the back and edges of the garden, leaving the plot board and
        // the centre of the lawn accessible.
        for (const dx of [-11, -4, 4, 11]) trees.push([x + dx, z - front * (10 + 3 * R()), .9 + R() * .8, kerb]);
        for (const side of [-1, 1]) {
          detail.box(1.2, .65, 16, '#507046', { x: x + side * 14, y: kerb + .34, z }, 'leaf');
          trees.push([x + side * 13.5, z + 6 * front, .85 + R() * .4, kerb]);
        }
        continue;
      }
      const look = H > 58 ? LOOKS[Math.floor(R() * 4)] : LOOKS[Math.floor(R() * LOOKS.length)];
      const fm = mats.get(mat(look));
      const volume = (w, d, y, h) => {
        const parts = boxParts(w, h, d, x, kerb + y, z, TILE_W, TILE_H, 0, -(kerb + 5) / TILE_H);
        batch(fm, parts.sides); batch(vacantRoof, parts.top);
      };
      const steel = '#38434b', trim = look.kind === 'brick' ? '#ddc6aa' : shade(look.primary, -.17);
      const base = kerb + 5;
      // Fit two whole storefronts per face. Reuse the outer avenues' lit
      // shop materials so the street reads well even without reflections.
      const shops = boxParts(26.8, 4.5, 26.8, x, kerb, z, 53.6, 4.5,
        (Math.abs(x + z) % 4) * .25, -kerb / 4.5);
      batch(shopMats[front > 0 ? 0 : 1], shops.sides);
      shops.top.dispose();
      for (const i of [-1, 0, 1]) for (const side of [-1, 1]) {
        detail.box(.34, 4.5, .38, trim, { x: x + i * 13.35, y: kerb + 2.25, z: z + side * 13.43 });
        if (i === 0) detail.box(.38, 4.5, .34, trim, { x: x + side * 13.43, y: kerb + 2.25, z });
      }
      detail.box(27.6, .74, 27.6, trim, { x, y: base - .3, z });
      detail.box(7.2, .22, 3.6, steel, { x, y: kerb + 3.9, z: z + front * 15 }, 'metal');
      detail.box(6.8, .06, .15, '#ffe3ab', { x, y: kerb + 3.77, z: z + front * 16.6 }, 'glow');
      let w = 27;
      if (H >= 32) {
        const lower = 13.5;
        volume(27, 27, 5, lower);
        detail.box(27.9, .55, 27.9, trim, { x, y: base + lower, z });
        w = 21 + Math.floor(R() * 4);
        volume(w, w, 5 + lower, H - lower - 5);
        if (look.kind === 'glass') {
          for (const a of [-1, 1]) for (const b of [-1, 1])
            detail.box(.52, H - 18.5, .52, '#c6d1d4', { x: x + a * w / 2, y: kerb + (H + 18.5) / 2, z: z + b * w / 2 }, 'metal');
        }
      } else volume(w, w, 5, H - 5);
      const top = H + kerb;
      detail.box(w + .65, .45, w + .65, trim, { x, y: top - .2, z });
      detail.box(w - .85, .12, w - .85, '#817f78', { x, y: top + .05, z });
      detail.box(7.5, 2.8, 5.8, '#98948b', { x: x - 3, y: top + 1.4, z: z - 3 });
      for (const a of [0, 1]) {
        detail.box(3, 1.4, 3, '#b5bec0', { x: x + 5, y: top + .8, z: z + a * 4 });
        detail.cyl(1.1, 1.1, .16, 8, steel, { x: x + 5, y: top + 1.53, z: z + a * 4 }, 'metal');
      }
      if (R() < .38) {
        detail.box(w - 2, .3, 4, '#538049', { x, y: top + .2, z: z + w / 2 - 3 });
        for (const i of [-2, -1, 0, 1, 2]) trees.push([x + i * 4, z + w / 2 - 3, .48 + R() * .3, top + .35]);
      }
    }
    for (const [material, list] of facades) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), material);
      mesh.castShadow = mesh.receiveShadow = true;
      fill.add(mesh);
      list.forEach(g => g.dispose());
    }
    fill.add(detail.build());
    addTrees(fill, trees, 'vacant-gardens');
    scene.add(fill);
  }

  return {
    refreshVacant,
    park: { x0: px0, x1: px1, z0: pz0, z1: pz1, lake: { x: lx, z: lz, rx: lr * 1.4, rz: lr }, bandstand: { x: bx, z: bz } },
    bridges: [{ axis: 'x', at: -200, from: rIn - 30, to: rOut + 30 }, { axis: 'z', at: 200, from: rIn - 30, to: rOut + 30 }],
    update(n) { for (const m of night) m.emissiveIntensity = (m.userData.nightBase || 0) + n * (m.userData.nightGain || 1); },
  };
}
