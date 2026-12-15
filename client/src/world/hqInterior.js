// Inside Business City HQ: five floors with the city's own services (CITY_HQ in shared/config.js).
//   1 Welcome Hall: a 10 m atrium with the Welcome Center, a scale model of the city, directory kiosks,
//     a café and a live LED wall with the city's numbers.
//   2 Deals & Jobs Exchange: deal kiosks, a live deals wall, a jobs wall, interview pods and co-working.
//   3 Pitch Hall & Auction Room: a stage with tiered seating, and an auction room with a rostrum.
//   4 Founders Lounge: passport desk, quest board, the City Ledger, a library and a coffee bar.
//   5 Sky Deck: an open roof terrace with the Business City mark, the Skyline board and telescopes.
// Every service is something you walk up to; E (or a tap) opens its panel. The room runtime (walking,
// camera, people, doors) is shared with the startup interiors (roomRuntime in interior.js).
import * as THREE from 'three';
import { CITY_HQ, CITY, DISTRICTS, blockKind, blockCenter, generatePlots } from '../../../shared/config.js';
import { Kit, rng, shade } from './geo.js';
import { upholstered } from './fitout.js';
import { cv, tex, fitText, wrap, floorTex, wallTex, viewTex, signTex, at, BX, CY, sofa, chair, officeChair, table, roundTable, desk, plant, tallPlant,
  shelf, counter, rug, floorLamp, pendant, espresso, pastryCase, envFor, roomRuntime, npcFactory } from './interior.js';
import { drawMark, wordmarkCanvas, markGeometry } from './cityhq.js';

const MINT = CITY_HQ.accent, INK = CITY_HQ.ink;
const W = 36, D = 36;
const HEIGHTS = { 1: 10, 2: 5.6, 3: 7, 4: 5.2, 5: 22 };
const FONT = 'Inter, system-ui, sans-serif';
const svc = (id) => CITY_HQ.floors.flatMap((f) => f.services).find((s) => s.id === id);

// ---------- LED boards ----------
function board(title, lines, { kicker = '', foot = 'Walk up and press E', w = 1600, h = 900, empty = '' } = {}) {
  const c = cv(w, h), g = c.getContext('2d', { willReadFrequently: true });
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#0b1720'); bg.addColorStop(1, '#10293a');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(97,239,194,0.12)'; g.lineWidth = 2;
  for (let x = 0; x < w; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  drawMark(g, 60, 52, 70);
  g.fillStyle = MINT; g.font = `700 30px ${FONT}`; g.textBaseline = 'top'; g.fillText(kicker.toUpperCase(), 150, 58);
  g.fillStyle = '#ffffff'; g.font = `800 76px ${FONT}`; g.fillText(fitText(g, title, w - 200), 150, 92);
  g.fillStyle = MINT; g.fillRect(60, 200, 120, 8);
  g.font = `500 44px ${FONT}`;
  const list = lines.length ? lines : [empty];
  list.slice(0, 7).forEach((ln, i) => {
    const y = 250 + i * 76;
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.beginPath(); g.roundRect(60, y - 8, w - 120, 64, 14); g.fill();
    g.fillStyle = lines.length ? MINT : 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(92, y + 24, 9, 0, 7); g.fill();
    g.fillStyle = lines.length ? '#ffffff' : 'rgba(255,255,255,0.75)'; g.fillText(fitText(g, ln, w - 220), 120, y + 2);
  });
  g.fillStyle = MINT; g.beginPath(); g.roundRect(60, h - 104, 520, 64, 32); g.fill();
  g.fillStyle = INK; g.font = `700 32px ${FONT}`; g.textBaseline = 'middle'; g.fillText(foot, 92, h - 71);
  return tex(c);
}

// The big LED wall in the Welcome Hall: the wordmark, a welcome line and the city's live numbers.
function mediaWall(city) {
  const w = 2400, h = 900, c = cv(w, h), g = c.getContext('2d', { willReadFrequently: true });
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#081520'); bg.addColorStop(0.6, '#0e2a37'); bg.addColorStop(1, '#0f4a45');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(w - 120, h + 80, 260 + i * 46, 0, 7); g.strokeStyle = 'rgba(97,239,194,0.07)'; g.lineWidth = 4; g.stroke(); }
  g.drawImage(wordmarkCanvas(1400, 230, { transparent: true }), 110, 90);
  g.fillStyle = '#e8f6f1'; g.font = `600 64px ${FONT}`; g.textBaseline = 'top';
  g.fillText('Build your startup HQ. Show the world what you make.', 130, 360);
  const n = city?.counts || { total: 0, available: 0, taken: 0, founders: 0 };
  const stats = [[n.available, 'plots open'], [n.taken, n.taken === 1 ? 'HQ built' : 'HQs built'], [n.founders, n.founders === 1 ? 'founder' : 'founders'], [Object.keys(DISTRICTS).length, 'districts']];
  stats.forEach(([v, label], i) => {
    const x = 130 + i * 540, y = 520;
    g.fillStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.roundRect(x, y, 480, 210, 26); g.fill();
    g.fillStyle = MINT; g.font = `800 120px ${FONT}`; g.fillText(String(v), x + 36, y + 22);
    g.fillStyle = '#cfe3ea'; g.font = `500 44px ${FONT}`; g.fillText(label, x + 40, y + 150);
  });
  g.fillStyle = MINT; g.font = `700 40px ${FONT}`; g.fillText('Floors 1 and 2 of your HQ are free · claim a plot at the Welcome Center', 130, 790);
  return tex(c);
}

// The directory by the lifts: what is on each floor.
function floorsBoard() {
  const w = 700, h = 1100, c = cv(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#0d1a24'; g.fillRect(0, 0, w, h);
  g.drawImage(wordmarkCanvas(620, 104, { transparent: true, suffix: 'HQ' }), 40, 40);
  g.fillStyle = MINT; g.fillRect(48, 170, 90, 6);
  [...CITY_HQ.floors].reverse().forEach((f, i) => {
    const y = 210 + i * 176;
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.beginPath(); g.roundRect(40, y, w - 80, 156, 16); g.fill();
    g.fillStyle = MINT; g.font = `800 64px ${FONT}`; g.textBaseline = 'top'; g.fillText(String(f.n), 66, y + 40);
    g.fillStyle = '#ffffff'; g.font = `700 36px ${FONT}`; g.fillText(fitText(g, f.name, w - 230), 150, y + 26);
    g.fillStyle = '#9fb3bf'; g.font = `400 26px ${FONT}`; wrap(g, f.services.map((s) => s.name).join(' · '), 150, y + 78, w - 210, 32, 2);
  });
  return tex(c);
}

// A wall label: white text on a dark band.
const label = (text, w = 1024, h = 160, bg = '#0d1a24', fg = '#ffffff', size = 82) => signTex(text, bg, fg, w, h, size);

// ---------- The city as an architect's model ----------
function cityModel(k, x0, z0, y, R, city) {
  const s = (R * 0.98) / (540 * Math.SQRT2); // the land square fits in the round table
  const P = (wx, wz) => ({ x: x0 + wx * s, z: z0 + wz * s });
  k.cyl(R, R, 0.03, 64, '#3d8fb0', { x: x0, y: y + 0.015, z: z0 }, 'glass');            // the river
  k.box(1080 * s, 0.05, 1080 * s, '#cfcac0', { x: x0, y: y + 0.04, z: z0 });           // land and streets
  const taken = new Map();
  for (const b of city?.buildings || []) taken.set(b.plotId, b);
  const plots = generatePlots(), r = rng('model');
  for (let j = -CITY.RING; j < CITY.N + CITY.RING; j++) for (let i = -CITY.RING; i < CITY.N + CITY.RING; i++) {
    const kind = blockKind(i, j); if (kind === 'outside') continue;
    const c = blockCenter(i, j), p = P(c.x, c.z), B = CITY.BLOCK * s;
    if (kind === 'fabric') {
      k.box(B, 0.02, B, '#bdb8ae', { x: p.x, y: y + 0.075, z: p.z });
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        if (r() < 0.25) continue;
        const h = (40 + r() * 170) * s * 0.55;
        k.box(B * 0.42, h, B * 0.42, '#f4f2ed', { x: p.x + dx * B * 0.24, y: y + 0.085 + h / 2, z: p.z + dz * B * 0.24 });
      }
    } else if (kind === 'park' || kind === 'square') {
      k.box(B, 0.03, B, '#8fbf6f', { x: p.x, y: y + 0.08, z: p.z }, 'leaf');
    } else if (kind === 'plaza') {
      k.box(B, 0.025, B, '#ebe6dc', { x: p.x, y: y + 0.078, z: p.z });
    } else {
      k.box(B, 0.022, B, shade(DISTRICTS[plots.find((q) => q.i === i && q.j === j)?.district || 'A'].color, 0.55), { x: p.x, y: y + 0.077, z: p.z });
    }
  }
  for (const pl of plots) {
    const b = taken.get(pl.id), p = P(pl.x, pl.z), F = CITY.FOOT * s;
    if (b) { const h = (CITY.GROUND_H + CITY.FLOOR_H * b.floors) * s * 1.6; k.box(F, h, F, shade(b.primary || '#ffffff', 0.35), { x: p.x, y: y + 0.09 + h / 2, z: p.z }); }
    else k.box(F, 0.012, F, pl.tier === 'prime' ? '#e8c66a' : '#9fd98a', { x: p.x, y: y + 0.094, z: p.z });
  }
  // Business City HQ in the middle, glowing
  const h = CITY_HQ.height * s * 1.6, hq = P(CITY_HQ.x, CITY_HQ.z);
  k.box(44 * s, h, 44 * s, MINT, { x: hq.x, y: y + 0.09 + h / 2, z: hq.z }, 'glow');
}

// ---------- Small furniture for the HQ ----------
function kiosk(k, x, z, ry, accent = MINT) {
  const p = at(k, x, z, ry);
  p(BX(0.7, 0.9, 0.5), '#1b2229', 'metal', 0, 0.45, 0);
  p(BX(0.9, 0.62, 0.06), '#0d1218', 'metal', 0, 1.25, 0.05, { rx: -0.35 });
  p(BX(0.82, 0.54, 0.01), '#bff9e6', 'glow', 0, 1.26, 0.085, { rx: -0.35 });
  p(BX(0.72, 0.03, 0.52), accent, 'glow', 0, 0.02, 0);
}
function stall(k, x, z, ry, color) {
  const p = at(k, x, z, ry);
  p(BX(2.8, 1.05, 1), '#f4f1ea', 'matte', 0, 0.525, 0);
  p(BX(2.9, 0.06, 1.1), '#2b2f33', 'metal', 0, 1.08, 0);
  for (const sx of [-1, 1]) p(BX(0.08, 2.6, 0.08), '#2b2f33', 'metal', sx * 1.35, 1.3, -0.4);
  p(BX(3, 0.12, 1.4), color, 'matte', 0, 2.62, 0.05, { rx: 0.18 });
  p(BX(2.6, 0.5, 0.04), '#0d1218', 'metal', 0, 1.85, -0.42);
  p(BX(2.5, 0.42, 0.01), shade(color, 0.45), 'glow', 0, 1.85, -0.395);
}
function tree(k, x, z, y = 0, s = 1) {
  k.cyl(0.12 * s, 0.18 * s, 2.2 * s, 8, '#6b4f3a', { x, y: y + 1.1 * s, z });
  k.add(new THREE.IcosahedronGeometry(1.25 * s, 1), '#4f8a43', 'leaf', { x, y: y + 2.7 * s, z, sy: 0.85 });
  k.add(new THREE.IcosahedronGeometry(0.85 * s, 1), '#5f9a4c', 'leaf', { x: x + 0.5 * s, y: y + 3.2 * s, z: z - 0.3 * s });
}
function telescope(k, x, z, ry) {
  const p = at(k, x, z, ry);
  p(CY(0.05, 0.08, 1.2, 10), '#2b2f33', 'metal', 0, 0.6, 0);
  p(CY(0.16, 0.12, 0.9, 14), MINT, 'metal', 0, 1.35, 0.15, { rx: Math.PI / 2 - 0.25 });
  p(CY(0.18, 0.18, 0.05, 14), '#2b2f33', 'metal', 0, 1.25, 0.6, { rx: Math.PI / 2 - 0.25 });
}

// ---------- The building ----------
export function buildHQInterior(floor, { renderer, night = 0, quality = 'high', avatar = {}, city } = {}) {
  const H = HEIGHTS[floor] || 5.6, sky = floor === 5;
  const r = rng('city-hq:' + floor);
  const scene = new THREE.Scene();
  const dayF = 1 - night;
  scene.background = new THREE.Color(night > 0.5 ? 0x0a1222 : sky ? 0x9cc6ea : 0xdfe9f2);
  if (renderer && quality === 'high') { scene.environment = envFor(renderer); scene.environmentIntensity = 0.42; }
  const picks = [], spots = [], boxes = [], npcs = [], spin = [], ticks = [], disposables = [], doors = [];
  const k = new Kit();
  const npc = npcFactory(scene, npcs, r, MINT);
  const solid = (x, z, w, d) => boxes.push({ x, z, hw: w / 2, hd: d / 2 });
  const plane = (w, h, mat) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  const basic = (map, o = {}) => { const m = new THREE.MeshBasicMaterial({ map, toneMapped: false, ...o }); disposables.push(m); if (map) disposables.push(map); return m; };
  const std = (o) => { const m = new THREE.MeshStandardMaterial(o); disposables.push(m); if (o.map) disposables.push(o.map); return m; };
  const pickable = (obj, pick, text, x, z, reach) => {
    obj.traverse((m) => { if (m.isMesh) { m.userData.pick = pick; picks.push(m); } });
    if (text) spots.push({ x, z, pick, label: text, r: reach });
    return obj;
  };
  // A screen or sign you can use: a lit plane in a dark frame.
  const screen = (w, h, map, { x, y, z, ry = 0 }, pick, text, sx, sz, reach) => {
    const m = plane(w, h, basic(map)); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
    k.box(w + 0.24, h + 0.24, 0.12, '#12171c', { x: x - Math.sin(ry) * 0.07, y, z: z - Math.cos(ry) * 0.07, ry }, 'metal');
    if (pick) pickable(m, pick, text, sx, sz, reach);
    return m;
  };
  const service = (id) => ({ type: 'panel', id: svc(id).panel, service: id });

  // ----- Light -----
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x8f8a82, (quality === 'high' ? 0.7 : 1.05) + 0.25 * dayF));
  const sun = new THREE.DirectionalLight(0xfff3db, 1.25 * dayF + 0.12);
  sun.position.set(-22, 30, 26); sun.target.position.set(2, 0, -4);
  if (quality === 'high' && dayF > 0.2) {
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 });
    sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  }
  scene.add(sun, sun.target);
  if (!sky) for (const [x, z] of [[-9, -9], [9, -9], [-9, 7], [9, 7], [0, -1]]) {
    const pl = new THREE.PointLight(0xffe3bd, (floor === 1 ? 150 : floor === 3 ? 70 : 46) * (0.85 + night * 0.6), floor === 1 ? 26 : 18, 2);
    pl.position.set(x, H - 0.9, z); scene.add(pl);
  }

  // ----- Shell: floor, glass on every side, ceiling -----
  const fk = { 1: 'marble', 2: 'wood', 3: 'concrete', 4: 'wood', 5: 'wood' }[floor];
  const ft = floorTex(fk); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(W / 4, D / 4);
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std({ map: ft, roughness: { marble: 0.25, wood: 0.4, dark: 0.3 }[fk], metalness: 0 }));
  floorMesh.rotation.x = -Math.PI / 2; floorMesh.receiveShadow = true; scene.add(floorMesh);
  const glassM = std({ color: 0xcfe3ee, transparent: true, opacity: sky ? 0.18 : 0.12, roughness: 0.04, metalness: 0.1, depthWrite: false });
  const glassH = sky ? 1.2 : H;
  const side = (len, cx, cz, ry) => {
    const g = plane(len, glassH, glassM); g.position.set(cx, glassH / 2, cz); g.rotation.y = ry; scene.add(g);
    const p = at(k, cx, cz, ry);
    if (!sky) for (let x = -len / 2; x <= len / 2 + 0.01; x += 3) p(BX(0.09, H, 0.16), '#e9eef0', 'metal', x, H / 2, 0);
    p(BX(len, 0.12, 0.18), '#2b2d31', 'metal', 0, 0.06, 0);
    p(BX(len, sky ? 0.08 : 0.14, 0.2), sky ? '#e9eef0' : '#2b2d31', 'metal', 0, glassH - 0.05, 0);
  };
  const northSolid = floor === 1 || floor === 3;
  side(W, 0, D / 2, Math.PI); side(D, W / 2, 0, -Math.PI / 2); side(D, -W / 2, 0, Math.PI / 2);
  if (!northSolid) side(W, 0, -D / 2, 0);
  else {
    const wall = plane(W, H, std({ map: wallTex(floor === 1 ? 'stone' : 'plaster', '#2a2f36', W, H), roughness: 0.85 }));
    wall.position.set(0, H / 2, -D / 2); scene.add(wall);
  }
  // views: the square and the city on every side (the skyline from upstairs)
  const views = [[0, D / 2 + 34, Math.PI], [W / 2 + 34, 0, -Math.PI / 2], [-W / 2 - 34, 0, Math.PI / 2], [0, -D / 2 - 34, 0]];
  views.forEach(([x, z, ry], i) => {
    if (i === 3 && northSolid) return;
    const v = plane(190, 72, basic(viewTex('hq' + floor + i, floor > 1, night > 0.5), { color: new THREE.Color().setScalar(night > 0.5 ? 1 : 0.96) }));
    v.position.set(x, floor === 1 ? 14 : sky ? 4 : 6, z); v.rotation.y = ry; scene.add(v);
  });
  const outside = plane(260, 260, basic(null, { color: night > 0.5 ? 0x15161a : 0x9b978e })); outside.rotation.x = -Math.PI / 2;
  outside.position.y = floor === 1 ? -0.02 : -(10 + (floor - 2) * 6 + 2); scene.add(outside);
  if (!sky) {
    const ct = (() => { const c = cv(512, 512), g = c.getContext('2d'); g.fillStyle = '#f3f2ee'; g.fillRect(0, 0, 512, 512); g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); } const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 3, D / 3); return t; })();
    const ceil = plane(W, D, std({ map: ct, roughness: 0.95 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);
    // linear lights in the ceiling
    for (let x = -14; x <= 14; x += 7) k.box(0.18, 0.05, D - 6, '#fff3dc', { x, y: H - 0.03, z: 0 }, 'glow');
  }

  // ----- The lift core (west wall, every floor) and the floors directory beside it -----
  const coreH = sky ? 4.2 : H, cx0 = -W / 2 + 0.35, face = -W / 2 + 0.7;
  k.box(0.7, coreH, 9.6, '#ece7dd', { x: cx0, y: coreH / 2, z: -7.4 });
  if (sky) k.box(1.2, 0.2, 10, '#2b2f33', { x: cx0 + 0.2, y: coreH + 0.1, z: -7.4 }, 'metal');
  for (const z of [-9.6, -5.6]) {
    k.box(0.05, 2.75, 1.75, '#2b2f33', { x: face + 0.01, y: 1.375, z }, 'metal');            // frame
    for (const s2 of [-1, 1]) k.box(0.05, 2.55, 0.66, '#c9ced3', { x: face + 0.04, y: 1.275, z: z + s2 * 0.34 }, 'metal'); // doors
    k.box(0.06, 2.55, 0.02, '#7d848b', { x: face + 0.045, y: 1.275, z }, 'metal');
    k.box(0.04, 0.16, 0.7, MINT, { x: face + 0.04, y: 2.95, z }, 'glow');                     // floor indicator
  }
  k.box(0.04, 0.32, 0.16, '#2b2f33', { x: face + 0.03, y: 1.2, z: -7.6 }, 'metal');           // call buttons
  k.sphere(0.035, MINT, { x: face + 0.06, y: 1.26, z: -7.6 }, 'glow'); k.sphere(0.035, '#ffffff', { x: face + 0.06, y: 1.14, z: -7.6 }, 'glow');
  solid(cx0, -7.4, 0.7, 9.6);
  const liftHit = new THREE.Mesh(BX(0.6, 2.8, 6), new THREE.MeshBasicMaterial({ visible: false })); liftHit.position.set(face + 0.2, 1.4, -7.6); scene.add(liftHit);
  pickable(liftHit, { type: 'elevator' }, 'Take the lift · 5 floors', face + 1.7, -7.6, 2.2);
  const tag = plane(3.8, 0.66, basic(label(`${floor} · ${CITY_HQ.floors[floor - 1].name}`, 1024, 178, '#0d1a24', '#ffffff', 62)));
  tag.position.set(face + 0.02, Math.min(coreH - 0.55, 3.75), -7.6); tag.rotation.y = Math.PI / 2; scene.add(tag);
  screen(1.5, 2.36, floorsBoard(), { x: -W / 2 + 3.2, y: 1.55, z: -0.6, ry: Math.PI / 2 }, { type: 'elevator' }, 'Floors and services', -W / 2 + 4.6, -0.6);
  k.box(0.3, 3.1, 1.7, '#12171c', { x: -W / 2 + 2.95, y: 1.55, z: -0.6 }, 'metal');
  solid(-W / 2 + 2.95, -0.6, 0.4, 1.8);

  if (floor === 1) welcomeHall(); else if (floor === 2) exchange(); else if (floor === 3) pitchHall(); else if (floor === 4) lounge(); else skyDeck();

  // ----- 1. Welcome Hall -----
  function welcomeHall() {
    // entrance: sliding doors in the glass front, the EXIT sign and a mat
    const dm = std({ color: 0xbfd8e6, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.2 });
    for (const s of [-1, 1]) { const d = new THREE.Mesh(BX(1.5, 2.9, 0.04), dm); d.position.set(s * 0.75, 1.45, D / 2 - 0.12); scene.add(d); doors.push({ m: d, s }); }
    k.box(3.6, 0.3, 0.24, '#2b2d31', { x: 0, y: 3.05, z: D / 2 - 0.12 }, 'metal');
    const exit = plane(1.1, 0.32, basic(signTex('EXIT', '#0f7a3a', '#fff', 256, 80, 44))); exit.position.set(0, 3.45, D / 2 - 0.16); exit.rotation.y = Math.PI; scene.add(exit);
    rug(k, 0, D / 2 - 1.6, 3.6, 2, '#2b2b2b');
    const exitHit = new THREE.Mesh(BX(3.2, 3, 0.4), new THREE.MeshBasicMaterial({ visible: false })); exitHit.position.set(0, 1.5, D / 2 - 0.3); scene.add(exitHit);
    pickable(exitHit, { type: 'exit' }, 'Exit to Founders Square', 0, D / 2 - 1.6);

    // the LED wall with the city's live numbers, over the Welcome Center
    screen(16, 6, mediaWall(city), { x: 0, y: 5.1, z: -D / 2 + 0.16 }, { type: 'board' }, null);
    k.box(17, 0.2, 0.5, MINT, { x: 0, y: 1.95, z: -D / 2 + 0.3 }, 'glow');
    for (const s of [-1, 1]) { // stone fins framing it, with light lines
      k.box(0.6, H, 0.6, '#d8d2c6', { x: s * 9, y: H / 2, z: -D / 2 + 0.3 });
      k.box(0.08, H - 0.6, 0.62, '#fff0cf', { x: s * 8.66, y: H / 2, z: -D / 2 + 0.3 }, 'glow');
    }
    // the Welcome Center: a long curved desk with three hosts
    const rz = -D / 2 + 9.5, R = 9;
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.11, x = Math.sin(a) * R, z = rz - R + Math.cos(a) * R;
      k.add(upholstered(2.02, 1.08, 0.95, 0.08), '#f2ede3', 'matte', { x, y: 0.54, z, ry: a });
      k.box(2.06, 0.06, 1.05, '#1d2227', { x, y: 1.1, z, ry: a }, 'metal');
      k.box(2.02, 0.04, 0.02, MINT, { x: x + Math.sin(a) * 0.49, y: 0.08, z: z + Math.cos(a) * 0.49, ry: a }, 'glow');
    }
    solid(0, rz - 0.2, 18.4, 1.8);
    const wc = plane(4.2, 0.54, basic(label('WELCOME CENTER', 1024, 132, '#f2ede3', INK, 72))); wc.position.set(0, 0.64, rz + 0.5); scene.add(wc);
    for (const x of [-4.5, 0, 4.5]) { desk(k, x, rz - 1.4, Math.PI, '#bff9e6'); officeChair(k, x, rz - 2.1, Math.PI, '#2b2b2b'); npc({ x, z: rz - 2.15, ry: 0, pose: 'type', staff: true }); }
    const wcHit = new THREE.Mesh(BX(18, 1.3, 1.8), new THREE.MeshBasicMaterial({ visible: false })); wcHit.position.set(0, 0.65, rz); scene.add(wcHit);
    pickable(wcHit, service('build'), 'Welcome Center · claim your free plot', 0, rz + 1.9, 3.2);

    // the city model, on a round table in the middle of the hall
    const mx = 0, mz = 2.5, TR = 4.4;
    k.cyl(TR + 0.15, TR + 0.15, 0.08, 64, '#e9e5dd', { x: mx, y: 0.92, z: mz });
    k.cyl(TR - 0.6, TR - 0.2, 0.88, 64, '#2b2f33', { x: mx, y: 0.44, z: mz }, 'metal');
    k.add(new THREE.TorusGeometry(TR + 0.16, 0.035, 6, 96), MINT, 'glow', { x: mx, y: 0.92, z: mz, rx: Math.PI / 2 });
    cityModel(k, mx, mz, 0.96, TR, city);
    solid(mx, mz, TR * 2 + 0.3, TR * 2 + 0.3);
    const cmHit = new THREE.Mesh(new THREE.CylinderGeometry(TR, TR, 1.5, 24), new THREE.MeshBasicMaterial({ visible: false })); cmHit.position.set(mx, 0.75, mz); scene.add(cmHit);
    pickable(cmHit, service('map'), 'City model · open the live map', mx, mz + TR + 1.1, 2.4);
    const cmSign = plane(2.6, 0.4, basic(label('THE CITY · LIVE MODEL', 1024, 158, '#2b2f33', '#ffffff', 70))); cmSign.position.set(mx, 0.55, mz + TR - 0.18); scene.add(cmSign);
    // a ring chandelier over the model
    k.add(new THREE.TorusGeometry(6.2, 0.11, 8, 120), MINT, 'glow', { x: mx, y: H - 2.3, z: mz, rx: Math.PI / 2 });
    k.add(new THREE.TorusGeometry(4.6, 0.08, 8, 120), '#fff1d6', 'glow', { x: mx, y: H - 1.9, z: mz, rx: Math.PI / 2 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.cyl(0.01, 0.01, 2.3, 4, '#2b2f33', { x: mx + Math.cos(a) * 6.2, y: H - 1.15, z: mz + Math.sin(a) * 6.2 }, 'metal'); }

    // Startup Directory: kiosks on the west side, and the founders wall
    for (const z of [3, 6, 9]) { kiosk(k, -12.6, z, Math.PI / 2); solid(-12.6, z, 0.8, 1); }
    const dirHit = new THREE.Mesh(BX(1.2, 1.6, 8), new THREE.MeshBasicMaterial({ visible: false })); dirHit.position.set(-12.6, 0.8, 6); scene.add(dirHit);
    pickable(dirHit, service('directory'), 'Startup Directory · search every HQ', -11, 6, 2.6);
    const sd = plane(5.2, 0.7, basic(label('STARTUP DIRECTORY', 1024, 138, '#0d1a24', MINT, 70))); sd.position.set(-12.62, 2.6, 6); sd.rotation.y = Math.PI / 2; scene.add(sd);
    const names = (city?.buildings || []).filter((b) => b.name && b.name !== 'Coming soon').map((b) => `${b.name} · ${DISTRICTS[b.district]?.name || ''}`);
    screen(7, 3.9, board('Founders wall', names, { kicker: 'The first HQs in the city', empty: 'No HQs yet: your startup can be the first name here', foot: 'Search the directory' }),
      { x: -15.3, y: 2.6, z: 6, ry: Math.PI / 2 }, service('directory'), null);
    k.box(0.3, 4.4, 7.4, '#12171c', { x: -15.55, y: 2.2, z: 6 }, 'metal'); solid(-15.55, 6, 0.5, 7.6);

    // the café on the east side
    const cx = W / 2 - 3.2;
    counter(k, cx, -4.5, -Math.PI / 2, 7, '#3a2f27', '#efe9dd'); espresso(k, cx, -6.4, -Math.PI / 2); pastryCase(k, cx, -2.6, -Math.PI / 2, r);
    solid(cx, -4.5, 1, 7.2);
    npc({ x: cx + 1, z: -5.4, ry: -Math.PI / 2, pose: 'walk', staff: true });
    const cs = plane(3.4, 0.5, basic(label('FOUNDERS CAFÉ', 1024, 150, '#3a2f27', '#f2d3a0', 72))); cs.position.set(cx - 0.36, 1.6, -4.5); cs.rotation.y = -Math.PI / 2; scene.add(cs);
    [[9, 1.5], [12.2, 1.5], [9, 5], [12.2, 5], [10.6, 8.5]].forEach(([x, z], i) => {
      roundTable(k, x, z, 0.5, 0.75, '#f0ebe1'); chair(k, x, z - 0.8, 0, '#6b4a33'); chair(k, x, z + 0.8, Math.PI, '#6b4a33'); solid(x, z, 1.1, 1.8);
      if (i % 2 === 0) npc({ x, z: z - 0.8, ry: 0, pose: 'sit' });
      if (i % 3 === 1) npc({ x, z: z + 0.8, ry: Math.PI, pose: 'sit' });
    });
    // planters, benches by the glass, and people crossing the hall
    for (const [x, z] of [[-W / 2 + 1.4, D / 2 - 1.4], [W / 2 - 1.4, D / 2 - 1.4], [-W / 2 + 1.4, -D / 2 + 1.4], [W / 2 - 1.4, -D / 2 + 1.4], [-10.5, -12], [10.5, -12]]) { tallPlant(k, x, z); solid(x, z, 1, 1); }
    for (const x of [-11, -6, 6, 11]) { k.box(3.2, 0.45, 0.8, '#d8d2c6', { x, y: 0.23, z: D / 2 - 2.2 }); k.box(3, 0.08, 0.7, '#8a5a3b', { x, y: 0.5, z: D / 2 - 2.2 }); solid(x, D / 2 - 2.2, 3.2, 0.8); }
    npc({ x: 4, z: 12, pose: 'walk', path: [[4, 12], [6, -6], [-6, -6], [-5, 12]] });
    npc({ x: -8, z: 0, pose: 'walk', path: [[-8, 0], [-8, 11], [7, 11], [7, -2]] });
    npc({ x: 2, z: -5.5, ry: Math.PI, pose: 'walk', path: [[2, -5.5], [-3, -5.5]] });
    npc({ x: -2.5, z: 8.2, ry: Math.PI, pose: 'walk' }); npc({ x: 3.1, z: 8, ry: -2.8, pose: 'walk' });
  }

  // ----- 2. Deals & Jobs Exchange -----
  function exchange() {
    const deals = (city?.buildings || []).filter((b) => b.deal).map((b) => `${b.deal.free ? 'FREE · ' : ''}${b.deal.title} · ${b.name}`);
    const hiring = (city?.buildings || []).filter((b) => b.hiring).map((b) => `${b.name} is hiring · ${DISTRICTS[b.district]?.name || ''}`);
    screen(13, 4.1, board('City Deals', deals, { kicker: 'Live in the city', empty: 'Deals appear here when founders add them', foot: 'See every deal' }),
      { x: -9, y: 2.75, z: -D / 2 + 0.2 }, service('deals'), 'City Deals · every deal in the city', -9, -D / 2 + 3, 3);
    screen(13, 4.1, board('Jobs Board', hiring, { kicker: 'Open roles', empty: 'Startups post their open roles here', foot: 'Browse the jobs' }),
      { x: 9, y: 2.75, z: -D / 2 + 0.2 }, service('jobs'), 'Jobs Board · open roles', 9, -D / 2 + 3, 3);
    // deal kiosks in two rows on the west half
    const tones = ['#e5484d', '#f2b705', '#00a37a', '#2f6bff', '#7b61ff', '#ff6b3d'];
    [[-9, -7], [-4.5, -7], [0, -7], [-9, -1], [-4.5, -1], [0, -1]].forEach(([x, z], i) => { stall(k, x, z, 0, tones[i]); solid(x, z, 3, 1.2); if (i % 2 === 0) npc({ x, z: z - 0.9, ry: 0, pose: 'walk', staff: true }); });
    npc({ x: -9, z: 3, pose: 'walk', path: [[-9, 3], [-12, 3], [-12, -4], [2, -4]] });
    npc({ x: -6, z: 4.5, pose: 'walk', path: [[-6, 4.5], [-2, 1], [-11, 1]] });
    // interview pods (glass) and co-working desks on the east half
    const gm = std({ color: 0xd6e6ee, transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false });
    [-8.5, -2.5].forEach((z) => {
      const x0 = W / 2 - 5;
      const g1 = plane(6, 2.8, gm); g1.position.set(x0 - 3, 1.4, z); g1.rotation.y = Math.PI / 2; scene.add(g1);
      k.box(0.08, 0.06, 6, '#2b2d31', { x: x0 - 3, y: 2.8, z }, 'metal');
      table(k, x0, z, 2, 1, 0.74, '#3a2f27');
      chair(k, x0 - 0.6, z - 0.9, 0, '#2b2b2b'); chair(k, x0 + 0.6, z + 0.9, Math.PI, '#2b2b2b');
      npc({ x: x0 - 0.6, z: z - 0.9, ry: 0, pose: 'sit' }); npc({ x: x0 + 0.6, z: z + 0.9, ry: Math.PI, pose: 'sit' });
      solid(x0 - 3, z, 0.2, 6); solid(x0, z, 2.2, 2.6);
    });
    const ps = plane(4.2, 0.5, basic(label('INTERVIEW PODS', 1024, 122, '#0d1a24', '#ffffff', 64))); ps.position.set(W / 2 - 8.05, 2.4, -5.5); ps.rotation.y = -Math.PI / 2; scene.add(ps);
    for (let row = 0; row < 2; row++) for (let i = 0; i < 3; i++) {
      const x = 3.5 + i * 3.2, z = 4 + row * 4;
      desk(k, x, z, 0, i % 2 ? '#bff9e6' : '#c8dcff'); officeChair(k, x, z + 0.7, 0, '#2b2b2b'); solid(x, z, 1.7, 0.9);
      if ((row + i) % 2 === 0) npc({ x, z: z + 0.65, ry: Math.PI, pose: 'type' });
    }
    const cw = plane(3.4, 0.5, basic(label('CO-WORKING', 1024, 150, '#0d1a24', MINT, 72))); cw.position.set(6.7, 3.8, 2.4); scene.add(cw);
    // lounge in the middle and planting
    rug(k, -8.5, 9, 8, 5, '#2f4a52'); sofa(k, -8.5, 7.4, 0, '#cc9168', 3); sofa(k, -8.5, 10.6, Math.PI, '#cc9168', 3); roundTable(k, -8.5, 9, 0.8, 0.4, '#af784b');
    solid(-8.5, 7.4, 3.2, 1); solid(-8.5, 10.6, 3.2, 1); solid(-8.5, 9, 1.6, 1.6);
    npc({ x: -8.5, z: 7.45, ry: 0, pose: 'sit' });
    for (const [x, z] of [[-W / 2 + 1.4, D / 2 - 1.4], [W / 2 - 1.4, D / 2 - 1.4], [0, -D / 2 + 1.2], [W / 2 - 1.4, -D / 2 + 1.4], [0, 8]]) { plant(k, x, z, 1.3); solid(x, z, 0.9, 0.9); }
  }

  // ----- 3. Pitch Hall & Auction Room -----
  function pitchHall() {
    // stage, screen and lectern
    k.box(19, 0.6, 5.5, '#1d2227', { x: -6.5, y: 0.3, z: -D / 2 + 2.75 });
    k.box(19.1, 0.05, 0.08, MINT, { x: -6.5, y: 0.62, z: -D / 2 + 5.5 }, 'glow');
    solid(-6.5, -D / 2 + 2.75, 19, 5.5);
    const pitches = (city?.buildings || []).filter((b) => b.name && b.name !== 'Coming soon').slice(0, 5).map((b) => `${b.name} · ${b.tagline || DISTRICTS[b.district]?.name || ''}`);
    screen(14, 5, board('Pitch Battle', pitches, { kicker: 'This week on stage', empty: 'Pitch your startup here: one vote per visitor, every week', foot: 'Vote or apply to pitch' }),
      { x: -6.5, y: 3.9, z: -D / 2 + 0.2 }, service('pitch'), null);
    const lect = at(k, -6.5, -D / 2 + 4, 0);
    lect(BX(0.9, 1.15, 0.6), '#2b2f33', 'metal', 0, 0.6 + 0.58, 0); lect(BX(0.92, 0.05, 0.65), MINT, 'glow', 0, 0.6 + 1.18, 0.02);
    npc({ x: -6.5, z: -D / 2 + 3.3, ry: 0, pose: 'walk', staff: true }).position.y = 0.6;
    for (const s of [-1, 1]) { k.box(0.5, 3.2, 0.5, '#2b2f33', { x: -6.5 + s * 9, y: 0.6 + 1.6, z: -D / 2 + 3 }, 'metal'); k.box(0.3, 0.3, 0.3, '#fff3dc', { x: -6.5 + s * 9, y: 3.95, z: -D / 2 + 3.1 }, 'glow'); }
    const stageHit = new THREE.Mesh(BX(19, 1.4, 5.5), new THREE.MeshBasicMaterial({ visible: false })); stageHit.position.set(-6.5, 0.7, -D / 2 + 2.75); scene.add(stageHit);
    pickable(stageHit, service('pitch'), 'Pitch Hall · vote for this week\'s pitch', -2, -D / 2 + 7.2, 3.4);
    // tiered seating with a centre aisle
    for (let row = 0; row < 5; row++) {
      const z = -5.6 + row * 2.6, h = 0.22 * (row + 1);
      for (const [x0, x1] of [[-12.6, -8.1], [-4.9, 3]]) {
        const cx = (x0 + x1) / 2, w = x1 - x0;
        k.box(w, h, 2.6, '#55606b', { x: cx, y: h / 2, z });
        k.box(w, 0.04, 0.06, '#5a6a72', { x: cx, y: h + 0.02, z: z + 1.27 }, 'glow');
        k.box(w - 0.4, 0.45, 0.55, '#7d2f3a', { x: cx, y: h + 0.23, z: z + 0.25 });
        k.box(w - 0.4, 0.6, 0.12, '#6a2731', { x: cx, y: h + 0.6, z: z + 0.6 });
        solid(cx, z, w, 2.6);
        for (let x = x0 + 0.8; x < x1 - 0.5; x += 1.5) if (r() < 0.5) { const a = npc({ x, z: z + 0.25, ry: Math.PI, pose: 'sit' }); a.position.y = h; }
      }
    }
    const ph = plane(5.4, 0.66, basic(label('PITCH HALL', 1024, 126, '#0d1a24', MINT, 76))); ph.position.set(-6.5, 6.6, -D / 2 + 0.22); scene.add(ph);
    // the Auction Room behind a glass wall on the east side
    const gm = std({ color: 0xd6e6ee, transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false });
    for (const [z0, z1] of [[-D / 2, 1.5], [5.5, D / 2]]) {
      const len = z1 - z0, g1 = plane(len, H, gm); g1.position.set(5.6, H / 2, (z0 + z1) / 2); g1.rotation.y = -Math.PI / 2; scene.add(g1);
      k.box(0.1, 0.1, len, '#2b2d31', { x: 5.6, y: 0.05, z: (z0 + z1) / 2 }, 'metal'); k.box(0.1, 0.1, len, '#2b2d31', { x: 5.6, y: H - 0.05, z: (z0 + z1) / 2 }, 'metal');
      solid(5.6, (z0 + z1) / 2, 0.2, len);
    }
    const listings = []; // the board fills from the Auction House panel; keep it honest when empty
    screen(9, 3.6, board('Auction Room', listings, { kicker: 'Startups for sale', empty: 'List your startup here from Edit HQ · Grow', foot: 'See the listings' }),
      { x: 12, y: 3.4, z: -D / 2 + 0.2 }, service('market'), null);
    const ros = at(k, 12, -D / 2 + 4.2, 0);
    ros(BX(2.4, 1.1, 0.8), '#5a3d2b', 'matte', 0, 0.55, 0); ros(BX(2.5, 0.06, 0.9), '#2b2f33', 'metal', 0, 1.13, 0);
    ros(CY(0.05, 0.05, 0.3, 8), '#8a5a3b', 'matte', 0.6, 1.2, 0.1, { rz: Math.PI / 2 });
    solid(12, -D / 2 + 4.2, 2.6, 1);
    npc({ x: 12, z: -D / 2 + 3.3, ry: 0, pose: 'walk', staff: true });
    for (let row = 0; row < 4; row++) for (let i = 0; i < 5; i++) {
      const x = 8 + i * 1.9, z = -6 + row * 2.4;
      chair(k, x, z, Math.PI, '#1d2a36'); solid(x, z, 0.6, 0.6);
      if ((row * 5 + i) % 3 === 0) npc({ x, z, ry: Math.PI, pose: 'sit' });
    }
    const arHit = new THREE.Mesh(BX(9, 2, 4), new THREE.MeshBasicMaterial({ visible: false })); arHit.position.set(12, 1, -D / 2 + 3); scene.add(arHit);
    pickable(arHit, service('market'), 'Auction Room · startups for sale', 12, -D / 2 + 6, 3);
    const ar = plane(4.6, 0.6, basic(label('AUCTION ROOM', 1024, 134, '#0d1a24', '#f2d3a0', 72))); ar.position.set(5.68, 3.6, 3.5); ar.rotation.y = Math.PI / 2; scene.add(ar);
    for (const [x, z] of [[-W / 2 + 1.4, D / 2 - 1.4], [W / 2 - 1.4, D / 2 - 1.4], [4, D / 2 - 1.4]]) { plant(k, x, z, 1.2); solid(x, z, 0.9, 0.9); }
    npc({ x: -6.5, z: 9.5, pose: 'walk', path: [[-6.5, 9.5], [-6.5, 14], [2, 14], [2, 9]] });
  }

  // ----- 4. Founders Lounge -----
  function lounge() {
    // library along the north glass, sofas, the coffee bar, passport desk, quest board, ledger
    for (let i = 0; i < 5; i++) { shelf(k, -12 + i * 4.2, -D / 2 + 0.9, 0, 4, 2.6, r); solid(-12 + i * 4.2, -D / 2 + 0.9, 4, 0.6); }
    const lib = plane(3.6, 0.5, basic(label('LIBRARY', 1024, 142, '#3a2f27', '#f2d3a0', 76))); lib.position.set(-3.6, 3.1, -D / 2 + 1.2); scene.add(lib);
    [[-4, -9.5], [5, -9.5], [-4, 0.5]].forEach(([x, z], i) => {
      rug(k, x, z, 6.4, 5, ['#2f4a52', '#56423b', '#3a3f5a'][i]);
      sofa(k, x, z - 1.6, 0, ['#cc9168', '#37605e', '#b8734d'][i], 3); sofa(k, x, z + 1.6, Math.PI, ['#cc9168', '#37605e', '#b8734d'][i], 3);
      roundTable(k, x, z, 0.8, 0.4, '#af784b'); floorLamp(k, x + 2.6, z - 1.6);
      solid(x, z - 1.6, 3.2, 1); solid(x, z + 1.6, 3.2, 1); solid(x, z, 1.6, 1.6);
      npc({ x: x - 0.8, z: z - 1.55, ry: 0, pose: 'sit' }); if (i !== 1) npc({ x: x + 0.7, z: z + 1.55, ry: Math.PI, pose: 'sit' });
    });
    // passport desk
    counter(k, 12.5, -13, 0, 5, '#0d1a24', '#f4f1ea'); solid(12.5, -13, 5.2, 0.9);
    npc({ x: 12.5, z: -13.9, ry: 0, pose: 'walk', staff: true });
    screen(4.4, 2.2, board('Passport Desk', [], { kicker: 'City Passport', empty: 'Collect a stamp in every district and landmark', foot: 'Open your passport', w: 1200, h: 600 }),
      { x: 12.5, y: 2.9, z: -D / 2 + 0.2 }, service('passport'), 'Passport Desk · your stamps', 12.5, -11, 2.8);
    // quest board and City Ledger on freestanding walls
    k.box(0.4, 3.4, 6, '#12171c', { x: 15.2, y: 1.7, z: -1 }, 'metal'); solid(15.2, -1, 0.6, 6.2);
    screen(5.6, 2.9, board('Quest Board', [], { kicker: 'Today', empty: 'Visit HQs, collect crates and earn coins', foot: 'See today\'s quests', w: 1400, h: 720 }),
      { x: 14.95, y: 1.9, z: -1, ry: -Math.PI / 2 }, service('quests'), 'Quest Board · today\'s quests', 13, -1, 2.8);
    k.box(6, 3.4, 0.4, '#12171c', { x: 4, y: 1.7, z: 6.5 }, 'metal'); solid(4, 6.5, 6.2, 0.6);
    screen(5.6, 2.9, board('City Ledger', [], { kicker: 'This week', empty: 'Openings, pitch winners and sales, as they happen', foot: 'Read the Ledger', w: 1400, h: 720 }),
      { x: 4, y: 1.9, z: 6.75, ry: 0 }, service('ledger'), 'City Ledger · this week', 4, 8.6, 2.8);
    // coffee bar and high tables
    counter(k, -12, 8, Math.PI / 2, 6, '#3a2f27', '#efe9dd'); espresso(k, -12, 6.6, Math.PI / 2); solid(-12, 8, 1, 6.2);
    npc({ x: -12.9, z: 8.4, ry: Math.PI / 2, pose: 'walk', staff: true });
    for (const [x, z] of [[-7, 9], [-7, 12.5], [-3.5, 11]]) { roundTable(k, x, z, 0.45, 1.05, '#f0ebe1'); solid(x, z, 1, 1); npc({ x: x + 0.7, z, ry: -Math.PI / 2, pose: 'walk' }); }
    // a ping-pong table
    k.box(2.74, 0.05, 1.52, '#1f5f8b', { x: 11, y: 0.76, z: 11 }); k.box(0.02, 0.15, 1.6, '#f4f4f4', { x: 11, y: 0.86, z: 11 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.06, 0.74, 0.06, '#2b2f33', { x: 11 + sx * 1.2, y: 0.37, z: 11 + sz * 0.65 }, 'metal');
    solid(11, 11, 2.8, 1.6);
    npc({ x: 9.2, z: 11, ry: Math.PI / 2, pose: 'walk' }); npc({ x: 12.8, z: 11, ry: -Math.PI / 2, pose: 'walk' });
    for (const [x, z] of [[-W / 2 + 1.4, D / 2 - 1.4], [W / 2 - 1.4, D / 2 - 1.4], [W / 2 - 1.4, -D / 2 + 1.4], [0, 3]]) { tallPlant(k, x, z); solid(x, z, 0.9, 0.9); }
    for (let i = -2; i <= 2; i++) pendant(k, -12, 8 + i * 1.3, H - 1.2);
  }

  // ----- 5. Sky Deck -----
  function skyDeck() {
    scene.fog = new THREE.Fog(scene.background, 120, 260);
    // the mark, standing on the deck
    const markMat = std({ color: MINT, emissive: new THREE.Color(MINT), emissiveIntensity: 0.12 + night * 0.9, roughness: 0.28, metalness: 0.35 });
    const mark = new THREE.Mesh(markGeometry(0.5, 2.2), markMat); mark.position.set(0, 0.4, -2); mark.castShadow = true; scene.add(mark);
    k.box(16, 0.4, 3.4, '#2c3238', { x: 0, y: 0.2, z: -2 }, 'metal'); solid(0, -2, 16.2, 3.6);
    // the Skyline board and the City Lookout telescopes
    const top = [...(city?.buildings || [])].filter((b) => b.name && b.name !== 'Coming soon').sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 6).map((b, i) => `#${i + 1}  ${b.name}`);
    screen(8, 4.5, board('The Skyline', top, { kicker: 'Top startups this week', empty: 'The first HQs to open start the ranking', foot: 'See the full ranking' }),
      { x: 10, y: 3.2, z: -12, ry: -0.5 }, service('skyline'), 'The Skyline · this week\'s ranking', 8.4, -9.4, 3);
    k.box(0.3, 3.2, 0.3, '#2b2f33', { x: 10 + Math.sin(-0.5) * -0.2, y: 0.6, z: -12.1 }, 'metal');
    for (const [x, z, ry] of [[-8, D / 2 - 1.2, 0], [0, D / 2 - 1.2, 0], [8, D / 2 - 1.2, 0], [W / 2 - 1.2, 6, Math.PI / 2]]) {
      telescope(k, x, z, ry); solid(x, z, 0.6, 0.6);
    }
    const tHit = new THREE.Mesh(BX(18, 2, 1.2), new THREE.MeshBasicMaterial({ visible: false })); tHit.position.set(0, 1, D / 2 - 1.2); scene.add(tHit);
    pickable(tHit, service('metro'), 'City Lookout · jump to a district', 0, D / 2 - 2.8, 4);
    // bar pavilion, loungers, planters with trees, string lights
    k.box(14, 0.35, 6, '#f4f4f0', { x: -6, y: 3.6, z: -13.5 }); for (const a of [-6.6, 6.6]) for (const b of [-2.7, 2.7]) k.cyl(0.1, 0.1, 3.5, 8, '#2c3238', { x: -6 + a, y: 1.75, z: -13.5 + b }, 'metal');
    counter(k, -6, -14.6, 0, 8, '#2c3238', '#f4f1ea'); k.box(8.2, 0.05, 0.9, MINT, { x: -6, y: 1.12, z: -14.6 }, 'glow'); solid(-6, -14.6, 8.2, 0.9);
    npc({ x: -6, z: -15.5, ry: 0, pose: 'walk', staff: true });
    for (const [x, z] of [[-9, -11], [-5, -11], [-1.5, -11]]) { roundTable(k, x, z, 0.45, 1.05, '#f0ebe1'); solid(x, z, 1, 1); npc({ x: x + 0.7, z, ry: -Math.PI / 2, pose: 'walk' }); }
    for (const [x, z] of [[-13, 4], [-13, 8], [-13, 12]]) {
      const p = at(k, x, z, Math.PI / 2);
      p(upholstered(2, 0.3, 0.8), '#f2ede3', 'matte', 0, 0.3, 0); p(upholstered(0.7, 0.5, 0.8), '#f2ede3', 'matte', -0.7, 0.55, 0, { rz: 0.5 });
      solid(x, z, 0.9, 2.1);
    }
    npc({ x: -13, z: 8, ry: Math.PI / 2, pose: 'sit' }).position.y = 0.05;
    for (const [x, z] of [[-15, -15], [15, -15], [-15, 15], [15, 15], [15, -4]]) { k.box(3, 0.9, 3, '#8b7d6b', { x, y: 0.45, z }); tree(k, x, z, 0.9, 0.9); solid(x, z, 3, 3); }
    for (let i = 0; i < 24; i++) { const x = -16 + (i % 12) * 2.9, z = i < 12 ? 9.5 : 13.5; k.sphere(0.12, '#fff1cf', { x, y: 3.1 + Math.sin(i) * 0.12, z }, 'glow'); }
    for (const x of [-16.5, 16.5]) for (const z of [9.5, 13.5]) k.cyl(0.06, 0.06, 3.2, 6, '#2b2f33', { x, y: 1.6, z }, 'metal');
    npc({ x: 3, z: 10, pose: 'walk', path: [[3, 10], [10, 14], [12, 4], [4, 4]] });
    npc({ x: -3, z: 14, pose: 'walk', path: [[-3, 14], [-9, 15.5], [-8, 6]] });
    npc({ x: 6, z: D / 2 - 2.2, ry: Math.PI, pose: 'walk' });
    const deck = plane(4.8, 0.62, basic(label('SKY DECK', 1024, 132, '#0d1a24', MINT, 80))); deck.position.set(-6, 3.95, -10.48); scene.add(deck);
  }

  const furniture = k.build({ shadow: quality === 'high', receive: true });
  scene.add(furniture);

  const spawn = floor === 1 ? { x: 0, z: D / 2 - 3.6, ry: Math.PI, yaw: 0 } : { x: -W / 2 + 6.5, z: -7.6, ry: Math.PI / 2, yaw: -Math.PI / 2 };
  const rt = roomRuntime({ scene, W, D, H: sky ? 14 : H, boxes, spots, npcs, spin, doors, ticks, sun, disposables, picks, floorMesh, r, avatar,
    spawn, pitch: floor === 1 ? 0.12 : sky ? 0.16 : 0.18, camDist: floor === 1 ? 6.5 : 5.5 });
  return rt.view;
}
