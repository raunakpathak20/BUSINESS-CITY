// The static city: terrain, river, roads, junctions with working signals, sidewalks, street
// furniture, Founders Square with its landmarks, an elevated metro, and hoardings on open plots.
// Layout follows Kevin Lynch's five elements of a legible city: paths (named roads), edges (river,
// metro viaduct), districts (gateway pylons in district colours), nodes (the square, junctions)
// and landmarks (stadium, auction house, city hall, clock tower). A legible city is one people
// can build a mental map of, so they keep exploring instead of getting lost.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITY, DISTRICT_MAP, DISTRICTS, LANDMARKS, BILLBOARD_SPOTS, blockCenter } from '../../../shared/config.js';
import { labelTexture, billboardTexture } from './textures.js';
import { Kit, KIT_MATS, rng, shade } from './geo.js';

export const colliders = []; // {x, z, hw, hd} axis-aligned boxes
export const pickables = []; // meshes that can be clicked

const N = CITY.N, PITCH = CITY.PITCH, ROAD = CITY.ROAD, HALF = (N / 2) * PITCH; // HALF = 300
export const KERB = 0.25;      // sidewalk height
const SW = 6;                  // sidewalk width
const PLAZA = PITCH - ROAD / 2; // 90: half size of Founders Square

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t;
}
function speckle(g, w, h, n, a) { for (let i = 0; i < n; i++) { g.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } }
function mat(color, opts = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02, ...opts }); }

export function labelSprite(text, scale = 1, bg, fg) {
  const t = labelTexture(text, bg, fg);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  s.scale.set(16 * scale, 4 * scale, 1);
  return s;
}

// ---------- Road network (shared with traffic AI) ----------
// Nodes are junctions on a 7x7 grid. The four links into the centre are pedestrianised
// (Founders Square), so the middle node does not exist.
export const roads = { nodes: [], byKey: new Map() };
const nodeKey = (a, b) => a * 10 + b;
for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) {
  if (a === N / 2 && b === N / 2) continue;
  const n = { id: roads.nodes.length, a, b, x: (a - N / 2) * PITCH, z: (b - N / 2) * PITCH, links: [] };
  roads.nodes.push(n); roads.byKey.set(nodeKey(a, b), n);
}
for (const n of roads.nodes) for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
  const m = roads.byKey.get(nodeKey(n.a + da, n.b + db));
  if (m) n.links.push(m.id);
}
roads.nodes.forEach((n) => { n.signal = n.links.length >= 3; n.offset = ((n.a * 7 + n.b * 3) % 8) * 3; });
export const roadSegments = [];
for (const n of roads.nodes) for (const l of n.links) if (l > n.id) roadSegments.push([n, roads.nodes[l]]);

// Signal phases: east-west green, amber, all red, north-south green, amber, all red.
const CYCLE = 26;
export function signalFor(node, axis, t) {
  if (!node.signal) return 'g';
  const k = (t + node.offset) % CYCLE;
  if (axis === 'x') return k < 10 ? 'g' : k < 12.5 ? 'a' : 'r';
  return k >= 13 && k < 23 ? 'g' : k >= 23 && k < 25.5 ? 'a' : 'r';
}

// Where the ground is raised (sidewalks, blocks and the square) for walking and driving.
export function groundY(x, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax < PLAZA && az < PLAZA) return KERB;
  if (ax > HALF + ROAD / 2 || az > HALF + ROAD / 2) return ax < HALF + ROAD / 2 + SW && az < HALF + ROAD / 2 + SW ? KERB : 0;
  const lx = ((x + HALF) % PITCH + PITCH) % PITCH, lz = ((z + HALF) % PITCH + PITCH) % PITCH;
  return lx > ROAD / 2 && lx < PITCH - ROAD / 2 && lz > ROAD / 2 && lz < PITCH - ROAD / 2 ? KERB : 0;
}

// Street names. Roads running east-west are "Streets", north-south ones are "Roads".
const EW = ['Harbour Street', 'Ledger Street', 'Studio Street', 'Founders Avenue', 'Market Street', 'Venture Street', 'Riverside Street'];
const NS = ['Canal Road', 'Arcade Road', 'Mint Road', 'Square Road', 'Bazaar Road', 'Pitch Road', 'Metro Road'];
export const streetName = (axis, k) => (axis === 'x' ? EW[k] : NS[k]);

// ---------- Textures ----------
function roadTexture() {
  const W = 256, H = 1024, ppm = W / ROAD; // 12.8 px per metre
  const c = cv(W, H), g = c.getContext('2d');
  g.fillStyle = '#3a3d41'; g.fillRect(0, 0, W, H);
  speckle(g, W, H, 9000, 0.06);
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, Math.random() * H, W, 20 + Math.random() * 60); } // patch repairs
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(W * 0.18, 0, W * 0.1, H); g.fillRect(W * 0.72, 0, W * 0.1, H); // tyre wear
  const line = (u, w, color, dash) => {
    g.fillStyle = color;
    if (!dash) { g.fillRect(u * ppm - (w * ppm) / 2, 0, w * ppm, H); return; }
    for (let y = 0; y < H; y += (dash[0] + dash[1]) * ppm) g.fillRect(u * ppm - (w * ppm) / 2, y, w * ppm, dash[0] * ppm);
  };
  line(0.5, 0.15, '#eeeeea'); line(ROAD - 0.5, 0.15, '#eeeeea');            // edge lines
  line(5, 0.15, '#e9e9e4', [3, 6]); line(15, 0.15, '#e9e9e4', [3, 6]);       // lane dividers
  line(9.82, 0.14, '#e8c24a'); line(10.18, 0.14, '#e8c24a');                 // double yellow centre line
  // Zebra crossings at both ends, and stop lines on the incoming half (traffic keeps left).
  const zeb = (y0) => { g.fillStyle = '#f2f2ee'; for (let u = 0.6; u < ROAD - 0.6; u += 1.2) g.fillRect(u * ppm, y0, 0.6 * ppm, 4 * ppm); };
  g.fillStyle = '#3a3d41'; g.fillRect(0, 0, W, 9 * ppm); g.fillRect(0, H - 9 * ppm, W, 9 * ppm);
  speckle(g, W, 9 * ppm, 800, 0.06);
  zeb(1 * ppm); zeb(H - 5 * ppm);
  g.fillStyle = '#f2f2ee';
  g.fillRect(0, 6 * ppm, (ROAD / 2) * ppm, 0.45 * ppm);           // canvas top = far end (v = 1): left half
  g.fillRect((ROAD / 2) * ppm, H - 6.45 * ppm, (ROAD / 2) * ppm, 0.45 * ppm);
  return tex(c);
}
function junctionTexture() {
  const c = cv(256, 256), g = c.getContext('2d');
  g.fillStyle = '#383b3f'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, 3000, 0.06);
  g.strokeStyle = 'rgba(232,194,74,0.55)'; g.lineWidth = 3; g.setLineDash([10, 8]); g.strokeRect(24, 24, 208, 208); // yellow box junction
  return tex(c);
}
function pavingTexture() {
  const c = cv(256, 256), g = c.getContext('2d');
  g.fillStyle = '#c9c4ba'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 64) {
    const o = (y / 32) % 2 ? 32 : 0;
    g.fillStyle = shade('#cdc8be', (Math.random() - 0.5) * 0.1); g.fillRect(x + o + 1, y + 1, 62, 30);
  }
  speckle(g, 256, 256, 2500, 0.05);
  return tex(c);
}
function plazaTexture() {
  const c = cv(512, 512), g = c.getContext('2d');
  g.fillStyle = '#d9d2c5'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) for (let x = 0; x < 512; x += 64) { g.fillStyle = shade((x + y) % 128 ? '#ddd6c9' : '#cfc6b6', (Math.random() - 0.5) * 0.06); g.fillRect(x + 1, y + 1, 62, 62); }
  g.strokeStyle = '#a69c8b'; g.lineWidth = 6; g.strokeRect(3, 3, 506, 506);
  speckle(g, 512, 512, 5000, 0.04);
  return tex(c);
}
function grassTexture() {
  const c = cv(256, 256), g = c.getContext('2d');
  g.fillStyle = '#5f8a4a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) { g.fillStyle = `hsla(${88 + Math.random() * 30},${35 + Math.random() * 25}%,${28 + Math.random() * 20}%,0.6)`; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 2 + Math.random() * 3); }
  return tex(c);
}
function poolTexture() {
  const c = cv(128, 128), g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,214,150,0.9)'); gr.addColorStop(0.5, 'rgba(255,200,130,0.35)'); gr.addColorStop(1, 'rgba(255,190,120,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function hoardingTexture(prime) {
  const c = cv(1024, 128), g = c.getContext('2d');
  const base = prime ? '#1b1406' : '#0f1a24';
  g.fillStyle = base; g.fillRect(0, 0, 1024, 128);
  for (let x = 0; x < 1024; x += 512) {
    g.fillStyle = prime ? '#c9a227' : '#b8f5d0'; g.fillRect(x, 0, 12, 128);
    g.fillStyle = '#fff'; g.font = '700 40px "Space Grotesk", Inter, sans-serif'; g.fillText(prime ? 'PRIME PLOT · OPEN' : 'THIS PLOT IS OPEN', x + 32, 56);
    g.font = '500 26px Inter, sans-serif'; g.fillStyle = prime ? '#f2d57e' : '#b8f5d0'; g.fillText('Build your startup HQ here · Business City', x + 32, 98);
  }
  return tex(c, 1, 1);
}
function latticeTexture() {
  const c = cv(64, 64), g = c.getContext('2d');
  g.strokeStyle = '#f2b705'; g.lineWidth = 5;
  g.strokeRect(2, 2, 60, 60); g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// A flat quad from 4 corners with explicit UVs (for road segments).
function quad(p0, p1, p2, p3, y) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([p0.x, y, p0.z, p1.x, y, p1.z, p2.x, y, p2.z, p3.x, y, p3.z], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
function mergeInto(list) {
  // merge simple geometries (same attributes) into one
  const pos = [], uv = [], nor = [], idx = []; let off = 0;
  for (const g of list) {
    pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); nor.push(...g.attributes.normal.array);
    const ix = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()];
    for (const i of ix) idx.push(i + off);
    off += g.attributes.position.count; g.dispose();
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); m.setIndex(idx);
  return m;
}

// ---------- Build ----------
export function buildCity(scene, screens) {
  const kit = new Kit();      // static solid details, merged
  const anim = [];            // things that move each frame
  buildTerrain(scene, kit);
  buildRoads(scene);
  buildBlocks(scene, kit);
  const furniture = buildStreetFurniture(scene, kit, screens);
  const signals = buildSignals(scene, kit);
  buildPlaza(scene, kit, screens, anim);
  const metro = buildMetro(scene, kit);
  const skyMat = buildSkyline(scene);
  const billboards = buildBillboards(scene, kit);
  scene.add(kit.build());

  return {
    billboards,
    update(dt, t, night) {
      signals.update(t);
      furniture.pools.material.opacity = night * 0.42;
      furniture.pools.visible = night > 0.02;
      metro.update(dt);
      skyMat.emissiveIntensity = 0.02 + night * 0.55;
      for (const a of anim) a(dt, t);
    },
  };
}

function buildTerrain(scene, kit) {
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), mat(0xffffff, { map: grassTexture() }));
  grass.material.map.repeat.set(220, 220);
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.02; grass.receiveShadow = true; scene.add(grass);
  // Outer sidewalk ring beyond the boundary roads.
  const o = HALF + ROAD / 2;
  const pave = mat(0xffffff, { map: pavingTexture() }); pave.map.repeat.set(1, 1);
  const ring = [];
  for (const s of [-1, 1]) {
    ring.push(new THREE.BoxGeometry(2 * o + 2 * SW, KERB, SW).translate(0, KERB / 2, s * (o + SW / 2)));
    ring.push(new THREE.BoxGeometry(SW, KERB, 2 * o).translate(s * (o + SW / 2), KERB / 2, 0));
  }
  ring.forEach((g) => kit.add(g, '#c9c4ba'));
  // River: an edge that closes the city, with stone embankments.
  const rIn = HALF + 55, rOut = HALF + 95;
  const water = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 4, 1, Math.PI / 4), new THREE.MeshStandardMaterial({ color: 0x2f5d6e, roughness: 0.08, metalness: 0.35, envMapIntensity: 1.4 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.05; water.scale.set(Math.SQRT2, Math.SQRT2, 1); scene.add(water);
  for (const r of [rIn, rOut]) {
    for (const s of [-1, 1]) {
      kit.box(2 * r + 2, 1.4, 1.2, '#b9b2a4', { y: -0.1, z: s * r });
      kit.box(1.2, 1.4, 2 * r + 2, '#b9b2a4', { x: s * r, y: -0.1 });
    }
  }
  // Park trees between the outer sidewalk and the river.
  const R = rng('park'); const spots = [];
  for (let i = 0; i < 220; i++) {
    const side = i % 4, t = (R() - 0.5) * 2 * (HALF + 40), d = o + SW + 8 + R() * 24;
    const [x, z] = side === 0 ? [t, -d] : side === 1 ? [t, d] : side === 2 ? [-d, t] : [d, t];
    spots.push([x, z, 0.9 + R() * 0.7]);
  }
  addTrees(scene, spots, 'park');
}

function buildRoads(scene) {
  const segs = [], juncs = [];
  for (const [A, B] of roadSegments) {
    const dx = Math.sign(B.x - A.x), dz = Math.sign(B.z - A.z);
    const nx = dz, nz = -dx; // left normal for travel A -> B
    const a = { x: A.x + dx * ROAD / 2, z: A.z + dz * ROAD / 2 }, b = { x: B.x - dx * ROAD / 2, z: B.z - dz * ROAD / 2 };
    const h = ROAD / 2;
    segs.push(quad({ x: a.x + nx * h, z: a.z + nz * h }, { x: a.x - nx * h, z: a.z - nz * h }, { x: b.x - nx * h, z: b.z - nz * h }, { x: b.x + nx * h, z: b.z + nz * h }, 0.02));
  }
  for (const n of roads.nodes) {
    const h = ROAD / 2;
    juncs.push(quad({ x: n.x - h, z: n.z + h }, { x: n.x + h, z: n.z + h }, { x: n.x + h, z: n.z - h }, { x: n.x - h, z: n.z - h }, 0.025));
  }
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.92, metalness: 0 });
  const r = new THREE.Mesh(mergeInto(segs), roadMat); r.receiveShadow = true; scene.add(r);
  const j = new THREE.Mesh(mergeInto(juncs), new THREE.MeshStandardMaterial({ map: junctionTexture(), roughness: 0.92 })); j.receiveShadow = true; scene.add(j);
}

function buildBlocks(scene, kit) {
  const tops = [];
  const B = CITY.BLOCK;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (DISTRICT_MAP[j][i] === 'P') continue;
    const c = blockCenter(i, j);
    const g = new THREE.PlaneGeometry(B, B).rotateX(-Math.PI / 2).translate(c.x, KERB, c.z);
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 20, uv.getY(k) * 20);
    tops.push(g);
    // granite kerbs and a district-coloured inlay line along the sidewalk
    const col = DISTRICTS[DISTRICT_MAP[j][i]].color;
    for (const s of [-1, 1]) {
      kit.box(B, KERB, 0.35, '#9d9a94', { x: c.x, y: KERB / 2, z: c.z + s * (B / 2 - 0.17) });
      kit.box(0.35, KERB, B, '#9d9a94', { x: c.x + s * (B / 2 - 0.17), y: KERB / 2, z: c.z });
      kit.box(B - 2, 0.02, 0.25, col, { x: c.x, y: KERB + 0.01, z: c.z + s * (B / 2 - SW - 0.2) });
      kit.box(0.25, 0.02, B - 2, col, { x: c.x + s * (B / 2 - SW - 0.2), y: KERB + 0.01, z: c.z });
    }
    // block interior: a green courtyard cross between the four plots
    kit.box(10, 0.12, B - 2 * SW - 4, '#5d8b49', { x: c.x, y: KERB + 0.06, z: c.z }, 'leaf');
    kit.box(B - 2 * SW - 4, 0.12, 10, '#5d8b49', { x: c.x, y: KERB + 0.06, z: c.z }, 'leaf');
  }
  const pave = new THREE.MeshStandardMaterial({ map: pavingTexture(), roughness: 0.9 });
  const m = new THREE.Mesh(mergeInto(tops), pave); m.receiveShadow = true; scene.add(m);
  // block sides (visible kerb face)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (DISTRICT_MAP[j][i] === 'P') continue;
    const c = blockCenter(i, j);
    kit.box(B - 0.3, KERB - 0.01, B - 0.3, '#a7a39b', { x: c.x, y: (KERB - 0.01) / 2, z: c.z });
  }
  // District gateway pylons at each district's outer corner (Lynch: districts need clear entrances).
  const seen = new Set();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const d = DISTRICT_MAP[j][i]; if (d === 'P' || seen.has(d)) continue; seen.add(d);
    // find the block of this district closest to the square, put the pylon on its plaza-facing corner
    let best = null;
    for (let jj = 0; jj < N; jj++) for (let ii = 0; ii < N; ii++) if (DISTRICT_MAP[jj][ii] === d) { const c = blockCenter(ii, jj); if (!best || Math.hypot(c.x, c.z) < Math.hypot(best.x, best.z)) best = c; }
    const px = best.x - Math.sign(best.x) * 37, pz = best.z - Math.sign(best.z) * 37;
    const grp = new THREE.Group(); grp.position.set(px, KERB, pz);
    grp.rotation.y = Math.atan2(-px, -pz);
    const t = labelTexture(DISTRICTS[d].name, DISTRICTS[d].color, '#ffffff', 512, 96, 44);
    const faceM = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 9, 1.4), [mat(0x1d1f22), mat(0x1d1f22), mat(0x1d1f22), mat(0x1d1f22), mat(0x1d1f22), mat(0x1d1f22)]);
    body.position.y = 4.5; grp.add(body);
    for (const s of [1, -1]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.6), faceM);
      f.rotation.z = Math.PI / 2; f.rotation.y = s > 0 ? 0 : Math.PI; f.position.set(0, 4.6, s * 0.71); grp.add(f);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3, 0.4, 1.8), mat(DISTRICTS[d].color)); cap.position.y = 9.2; grp.add(cap);
    grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(grp);
    colliders.push({ x: px, z: pz, hw: 1.6, hd: 1.6 });
  }
}

// Trees: one detailed crown (several lumpy leaf clusters, darker underneath like real foliage)
// and a branching trunk, instanced across the city with per-tree size, turn and colour.
let _treeGeo = null;
function treeGeometry() {
  if (_treeGeo) return _treeGeo;
  const parts = [];
  const blobs = [[0, 0, 0, 1.55], [1.05, 0.25, 0.35, 1.15], [-0.95, 0.15, 0.5, 1.2], [0.25, 0.35, -1.05, 1.15], [-0.35, 1.05, -0.25, 1.25], [0.55, 1.25, 0.6, 0.95], [-0.65, -0.35, -0.65, 1.0], [0.8, -0.3, -0.5, 0.9]];
  for (const [bx, by, bz, br] of blobs) {
    const g = new THREE.IcosahedronGeometry(br, 1);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = 1 + 0.09 * (Math.sin(x * 3.1 + bx) + Math.sin(y * 2.7 + 1 + by) + Math.sin(z * 3.7 + 2 + bz));
      x = x * n + bx; y = y * n + by; z = z * n + bz; pos.setXYZ(i, x, y, z);
      const ao = Math.max(0, Math.min(1, (y + 1.6) / 3.6));
      const v = (0.5 + 0.5 * ao) * (0.9 + 0.1 * Math.sin(x * 5 + z * 4));
      col[i * 3] = v * 0.95; col[i * 3 + 1] = v; col[i * 3 + 2] = v * 0.9;
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.deleteAttribute('uv'); parts.push(g);
  }
  const crown = mergeGeometries(parts); crown.computeVertexNormals(); crown.translate(0, 4.6, 0);
  const tparts = [new THREE.CylinderGeometry(0.13, 0.24, 4.0, 7).translate(0, 2.0, 0)];
  for (const [a, tilt, len, y] of [[0.3, 0.6, 1.8, 3.1], [2.4, 0.7, 1.6, 3.4], [4.3, 0.55, 1.7, 2.9]]) {
    const br = new THREE.CylinderGeometry(0.05, 0.09, len, 5).translate(0, len / 2, 0);
    br.rotateZ(tilt); br.rotateY(a); br.translate(0, y, 0); tparts.push(br);
  }
  const trunk = mergeGeometries(tparts.map((g) => g.toNonIndexed()));
  _treeGeo = { crown, trunk };
  return _treeGeo;
}
function addTrees(scene, spots, seed) {
  const R = rng(seed);
  const { crown, trunk } = treeGeometry();
  const trunks = new THREE.InstancedMesh(trunk, mat(0x5e4532, { roughness: 0.95 }), spots.length);
  const leafM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true });
  const c1 = new THREE.InstancedMesh(crown, leafM, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler(), col = new THREE.Color();
  spots.forEach(([x, z, sc = 1, y = 0], k) => {
    const yaw = R() * 6.28;
    trunks.setMatrixAt(k, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw, 0)), s.set(sc, sc, sc)));
    c1.setMatrixAt(k, m.compose(p.set(x, y, z), q.setFromEuler(e.set((R() - 0.5) * 0.15, yaw, (R() - 0.5) * 0.15)), s.set(sc * (1 + R() * 0.15), sc * (0.95 + R() * 0.2), sc * (1 + R() * 0.15))));
    col.setHSL(0.22 + R() * 0.09, 0.42 + R() * 0.2, 0.3 + R() * 0.1); c1.setColorAt(k, col);
  });
  trunks.castShadow = c1.castShadow = true; c1.receiveShadow = true;
  scene.add(trunks, c1);
}

function buildStreetFurniture(scene, kit, screens) {
  const trees = [], lamps = [];
  const glow = new Kit();
  const R = rng('street');
  const lampAt = (x, z, ry) => {
    // double-height pole with an arm over the road and an LED head
    kit.cyl(0.11, 0.16, 8.5, 8, '#2d3135', { x, y: KERB + 4.25, z }, 'metal');
    kit.box(0.12, 0.12, 2.6, '#2d3135', { x: x + Math.sin(ry) * 1.2, y: KERB + 8.3, z: z + Math.cos(ry) * 1.2, ry }, 'metal');
    kit.box(0.5, 0.16, 1.1, '#2d3135', { x: x + Math.sin(ry) * 2.4, y: KERB + 8.2, z: z + Math.cos(ry) * 2.4, ry }, 'metal');
    glow.box(0.42, 0.05, 0.95, '#ffe7b8', { x: x + Math.sin(ry) * 2.4, y: KERB + 8.1, z: z + Math.cos(ry) * 2.4, ry }, 'glow');
    lamps.push([x + Math.sin(ry) * 3.2, z + Math.cos(ry) * 3.2]);
    kit.cyl(0.26, 0.3, 0.6, 8, '#2d3135', { x, y: KERB + 0.3, z }, 'metal');
  };
  const bench = (x, z, ry) => {
    kit.box(2.2, 0.08, 0.55, '#8a5a3b', { x, y: KERB + 0.48, z, ry });
    kit.box(2.2, 0.5, 0.06, '#8a5a3b', { x: x - Math.sin(ry) * 0.28, y: KERB + 0.78, z: z - Math.cos(ry) * 0.28, ry });
    for (const o of [-0.9, 0.9]) kit.box(0.08, 0.48, 0.5, '#2d3135', { x: x + Math.cos(ry) * o, y: KERB + 0.24, z: z - Math.sin(ry) * o, ry }, 'metal');
  };
  const bin = (x, z) => { kit.cyl(0.28, 0.24, 0.95, 10, '#2f4f3a', { x, y: KERB + 0.48, z }, 'metal'); kit.cyl(0.3, 0.3, 0.08, 10, '#1d1f22', { x, y: KERB + 0.98, z }); };
  const hydrant = (x, z) => { kit.cyl(0.14, 0.17, 0.7, 8, '#c8312e', { x, y: KERB + 0.35, z }); kit.sphere(0.15, '#c8312e', { x, y: KERB + 0.72, z }); };
  const bollard = (x, z) => kit.cyl(0.1, 0.12, 0.9, 8, '#3a3d41', { x, y: KERB + 0.45, z }, 'metal');

  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const d = DISTRICT_MAP[j][i]; if (d === 'P') continue;
    const c = blockCenter(i, j);
    const E = 38.6; // kerb-side line of the sidewalk
    for (const [ax, s] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) {
      // for edges along x (constant z = c.z + s*E) the road is on side s in z
      for (const t of [-27, 0, 27]) {
        const x = ax === 'x' ? c.x + t : c.x + s * E, z = ax === 'x' ? c.z + s * E : c.z + t;
        const ry = ax === 'x' ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2);
        lampAt(x, z, ry);
      }
      for (const t of [-34, -13.5, 13.5, 34]) {
        const x = ax === 'x' ? c.x + t : c.x + s * (E - 0.4), z = ax === 'x' ? c.z + s * (E - 0.4) : c.z + t;
        trees.push([x, z, 0.85 + R() * 0.35, KERB]);
        kit.box(1.6, 0.06, 1.6, '#4b4033', { x, y: KERB + 0.03, z }); // tree pit
      }
      // benches and bins between trees, facing the road
      const bt = R() < 0.5 ? -20 : 20;
      const bx = ax === 'x' ? c.x + bt : c.x + s * (E - 0.3), bz = ax === 'x' ? c.z + s * (E - 0.3) : c.z + bt;
      const bry = ax === 'x' ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2);
      bench(bx, bz, bry);
      bin(ax === 'x' ? bx + 2 : bx, ax === 'x' ? bz : bz + 2);
      if (R() < 0.35) hydrant(ax === 'x' ? c.x + bt * -0.4 : c.x + s * (E - 0.3), ax === 'x' ? c.z + s * (E - 0.3) : c.z + bt * -0.4);
    }
    // corner bollards
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const k of [0, 1, 2]) bollard(c.x + sx * (39.4 - (k === 1 ? 1.2 : 0)), c.z + sz * (39.4 - (k === 2 ? 1.2 : 0)));
  }
  // Bus shelters: one per district, with a live LED ad panel.
  const seen = new Set();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const d = DISTRICT_MAP[j][i]; if (d === 'P' || seen.has(d)) continue; seen.add(d);
    const c = blockCenter(i, j);
    const s = c.z > 0 ? -1 : 1; // face toward the square
    const x = c.x, z = c.z + s * 38.3;
    const ry = s > 0 ? 0 : Math.PI;
    kit.box(7, 0.15, 2.4, '#d0d4d8', { x, y: KERB + 2.75, z, ry }, 'metal');
    for (const o of [-3.3, 3.3]) kit.box(0.12, 2.7, 0.12, '#596068', { x: x + o, y: KERB + 1.35, z: z - s * 1.0 }, 'metal');
    kit.box(6.6, 2.2, 0.05, '#9fb4c4', { x, y: KERB + 1.5, z: z - s * 1.1, ry }, 'glass');
    kit.box(4, 0.08, 0.5, '#8a5a3b', { x, y: KERB + 0.5, z: z - s * 0.7, ry });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.4), screens.channel(i + j));
    panel.position.set(x + 3.35, KERB + 1.45, z - s * 0.2); panel.rotation.y = Math.PI / 2; scene.add(panel);
    const sign = labelSprite(`Bus · ${DISTRICTS[d].name}`, 0.35, '#1f6f43', '#fff'); sign.position.set(x - 3.3, KERB + 3.5, z); scene.add(sign);
  }
  addTrees(scene, trees, 'streets');
  scene.add(glow.build({ shadow: false }));

  // Fake light pools under lamps at night: cheap and convincing.
  const pg = new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 }), lamps.length);
  const m = new THREE.Matrix4();
  lamps.forEach(([x, z], k) => pools.setMatrixAt(k, m.makeTranslation(x, 0.3, z)));
  pools.renderOrder = 2; scene.add(pools);
  return { pools };
}

function buildSignals(scene, kit) {
  const heads = []; // {node, axis, pos, dir}
  for (const n of roads.nodes) {
    if (!n.signal) continue;
    for (const [sx, sz, axis, fx, fz] of [[-1, -1, 'x', -1, 0], [1, 1, 'x', 1, 0], [1, -1, 'z', 0, -1], [-1, 1, 'z', 0, 1]]) {
      const x = n.x + sx * 11.6, z = n.z + sz * 11.6;
      // only where a road actually arrives from that side
      const fromA = n.a + fx, fromB = n.b + fz;
      if (!roads.byKey.get(fromA * 10 + fromB)) continue;
      kit.cyl(0.1, 0.13, 5.2, 8, '#2d3135', { x, y: KERB + 2.6, z }, 'metal');
      kit.box(0.4, 1.5, 0.4, '#1b1d20', { x: x + fx * 0.25, y: KERB + 4.6, z: z + fz * 0.25 }, 'metal');
      kit.box(0.35, 0.5, 0.35, '#e7c43c', { x, y: KERB + 1.2, z }); // push-button box for pedestrians
      heads.push({ n, axis, x: x + fx * 0.47, z: z + fz * 0.47 });
    }
  }
  const lampG = new THREE.CircleGeometry(0.16, 12);
  const mk = () => new THREE.InstancedMesh(lampG, new THREE.MeshBasicMaterial({ toneMapped: false }), heads.length);
  const red = mk(), amb = mk(), grn = mk();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  heads.forEach((hd, k) => {
    // face toward the approaching traffic
    const ry = hd.axis === 'x' ? (hd.x < hd.n.x ? -Math.PI / 2 : Math.PI / 2) : (hd.z < hd.n.z ? Math.PI : 0);
    q.setFromEuler(e.set(0, ry, 0));
    red.setMatrixAt(k, m.compose(p.set(hd.x, KERB + 5.05, hd.z), q, s));
    amb.setMatrixAt(k, m.compose(p.set(hd.x, KERB + 4.6, hd.z), q, s));
    grn.setMatrixAt(k, m.compose(p.set(hd.x, KERB + 4.15, hd.z), q, s));
  });
  scene.add(red, amb, grn);
  const ON = { r: new THREE.Color(3, 0.15, 0.1), a: new THREE.Color(3, 1.6, 0.1), g: new THREE.Color(0.2, 2.6, 1.0) };
  const OFF = new THREE.Color(0.08, 0.08, 0.08);
  const last = new Array(heads.length).fill('');
  return {
    update(t) {
      let dirty = false;
      heads.forEach((hd, k) => {
        const st = signalFor(hd.n, hd.axis, t);
        if (st === last[k]) return; last[k] = st; dirty = true;
        red.setColorAt(k, st === 'r' ? ON.r : OFF); amb.setColorAt(k, st === 'a' ? ON.a : OFF); grn.setColorAt(k, st === 'g' ? ON.g : OFF);
      });
      if (dirty) for (const im of [red, amb, grn]) im.instanceColor.needsUpdate = true;
    },
  };
}

function buildPlaza(scene, kit, screens, anim) {
  // paving
  const t = plazaTexture(); t.repeat.set(2 * PLAZA / 8, 2 * PLAZA / 8);
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(2 * PLAZA, KERB, 2 * PLAZA), [mat(0xa7a39b), mat(0xa7a39b), mat(0xffffff, { map: t, roughness: 0.7 }), mat(0xa7a39b), mat(0xa7a39b), mat(0xa7a39b)]);
  plaza.position.y = KERB / 2; plaza.receiveShadow = true; scene.add(plaza);
  // boulevards from each entrance to the fountain, lined with trees and benches
  const trees = [];
  for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    kit.box(ux ? 70 : 12, 0.03, ux ? 12 : 70, '#bfb5a3', { x: ux * 55, y: KERB + 0.015, z: uz * 55 });
    for (const d of [24, 36, 48, 60, 72, 84]) for (const s of [-1, 1]) {
      const x = ux * d + (ux ? 0 : s * 8), z = uz * d + (uz ? 0 : s * 8);
      trees.push([x, z, 1.05, KERB]);
      kit.cyl(1.1, 1.2, 0.5, 14, '#bdb6a8', { x, y: KERB + 0.25, z });
      kit.cyl(1.0, 1.0, 0.06, 14, '#4b4033', { x, y: KERB + 0.5, z });
    }
  }
  addTrees(scene, trees, 'plaza');

  for (const L of LANDMARKS) {
    const grp = new THREE.Group(); grp.position.set(L.x, KERB, L.z);
    const k = new Kit();
    const facing = Math.atan2(-L.x, -L.z); // front faces the fountain
    if (L.id === 'fountain') {
      k.cyl(10, 10.4, 0.9, 48, '#cfc8bb', { y: 0.45 });
      k.cyl(9.3, 9.3, 0.92, 48, '#a9a194', { y: 0.47 });
      k.cyl(3.2, 3.6, 1.6, 24, '#d8d2c6', { y: 0.8 });
      k.cyl(2.2, 2.4, 0.3, 24, '#cfc8bb', { y: 3.2 });
      k.cyl(0.5, 0.7, 2, 12, '#cfc8bb', { y: 2.4 });
      // monument: a rising arrow, the city's symbol of growth
      k.box(0.7, 11, 0.7, '#1a1c1f', { y: 7.5 }, 'metal');
      k.add(new THREE.ConeGeometry(1.4, 2.6, 4), '#c9a227', 'metal', { y: 14.3, ry: Math.PI / 4 });
      const water = new THREE.Mesh(new THREE.CircleGeometry(9.3, 48), new THREE.MeshStandardMaterial({ color: 0x3f7f95, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.92 }));
      water.rotation.x = -Math.PI / 2; water.position.y = 0.8; grp.add(water);
      // animated water jets
      const jetMat = new THREE.MeshStandardMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.55, roughness: 0.1, emissive: 0x335566, emissiveIntensity: 0.2 });
      const jets = [];
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const j = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1, 6).translate(0, 0.5, 0), jetMat);
        j.position.set(Math.cos(ang) * 6.5, 0.8, Math.sin(ang) * 6.5); j.rotation.z = -Math.cos(ang) * 0.35; j.rotation.x = Math.sin(ang) * 0.35;
        grp.add(j); jets.push(j);
      }
      const centre = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.35, 1, 8).translate(0, 0.5, 0), jetMat); centre.position.y = 3.4; grp.add(centre);
      anim.push((dt, tt) => {
        jets.forEach((j, i) => { j.scale.y = 2.6 + Math.sin(tt * 2 + i * 0.8) * 1.2; });
        centre.scale.y = 3.5 + Math.sin(tt * 1.3) * 0.8;
      });
      for (let a = 0; a < 10; a++) { // benches around the fountain
        const ang = (a / 10) * Math.PI * 2 + 0.3; const bx = Math.cos(ang) * 15, bz = Math.sin(ang) * 15;
        k.box(2.4, 0.45, 0.7, '#cfc8bb', { x: bx, y: 0.23, z: bz, ry: -ang + Math.PI / 2 });
        k.box(2.2, 0.08, 0.6, '#8a5a3b', { x: bx, y: 0.5, z: bz, ry: -ang + Math.PI / 2 });
      }
      colliders.push({ x: L.x, z: L.z, hw: 10, hd: 10 });
    } else if (L.id === 'stadium') {
      // arena: an elliptical bowl with ribbed facade and a ring roof
      const pts = []; for (let s = 0; s <= 12; s++) pts.push(new THREE.Vector2(13 + s * 0.9, s * 0.95));
      k.add(new THREE.LatheGeometry(pts, 48), '#e2ddd3', 'double');
      k.add(new THREE.CylinderGeometry(24.2, 24.2, 13, 48, 1, true), '#2d3135', 'double', { y: 6.5 });
      k.add(new THREE.TorusGeometry(24.6, 0.8, 8, 48), '#e2ddd3', 'matte', { y: 13.4, rx: Math.PI / 2 });
      for (let a = 0; a < 32; a++) { const ang = (a / 32) * Math.PI * 2; k.box(0.6, 13, 1.4, '#f2efe9', { x: Math.cos(ang) * 24.6, y: 6.5, z: Math.sin(ang) * 24.6, ry: -ang }); }
      k.cyl(13, 13, 0.1, 32, '#3f8a45', { y: 0.06 }, 'leaf');
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), screens.hero());
      screen.position.set(Math.sin(facing) * 25.4, 16.5, Math.cos(facing) * 25.4); screen.rotation.y = facing; grp.add(screen);
      k.box(16.8, 8.8, 0.6, '#111317', { x: Math.sin(facing) * 25.05, y: 16.5, z: Math.cos(facing) * 25.05, ry: facing }, 'metal');
      colliders.push({ x: L.x, z: L.z, hw: 24, hd: 24 });
    } else if (L.id === 'auction') {
      const f = new THREE.Group(); f.rotation.y = facing; grp.add(f);
      const kk = new Kit();
      for (let s = 0; s < 4; s++) kk.box(30 - s * 0.8, 0.4, 22 - s * 0.8, '#d7d0c2', { y: 0.2 + s * 0.4 });
      kk.box(26, 12, 15, '#efe9dc', { y: 7.6, z: -1.5 });
      for (let c = 0; c < 8; c++) kk.cyl(0.65, 0.75, 10.5, 16, '#f7f3ea', { x: -11.2 + c * 3.2, y: 6.85, z: 7.2 });
      kk.box(27, 1.4, 3, '#efe9dc', { y: 12.8, z: 6.8 });
      const tri = new THREE.Shape([new THREE.Vector2(-14, 0), new THREE.Vector2(14, 0), new THREE.Vector2(0, 4.5)]);
      kk.add(new THREE.ExtrudeGeometry(tri, { depth: 3, bevelEnabled: false }), '#efe9dc', 'matte', { y: 13.5, z: 5.3 });
      kk.add(new THREE.SphereGeometry(6, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), '#b08b2c', 'metal', { y: 13.6, z: -3 });
      f.add(kk.build());
      const frieze = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.1), new THREE.MeshBasicMaterial({ map: labelTexture('AUCTION HOUSE', '#efe9dc', '#5a4710', 512, 48, 34) }));
      frieze.position.set(0, 12.8, 8.32); f.add(frieze);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), screens.channel(2)); scr.position.set(-9, 4, 5.9); f.add(scr);
      colliders.push({ x: L.x, z: L.z, hw: 15, hd: 15 });
    } else if (L.id === 'cityhall') {
      const f = new THREE.Group(); f.rotation.y = facing; grp.add(f);
      const kk = new Kit();
      kk.box(30, 13, 18, '#ece6da', { y: 6.5 });
      kk.box(31, 1, 19, '#d7d0c2', { y: 13.3 });
      for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) kk.box(1.6, 2.6, 0.2, '#41505c', { x: -12 + c * 3, y: 2.6 + r * 4, z: 9.05 }, 'glass');
      kk.box(6, 22, 6, '#ece6da', { y: 24 });               // clock tower
      kk.add(new THREE.ConeGeometry(4.6, 7, 4), '#2f4f6b', 'metal', { y: 38.5, ry: Math.PI / 4 });
      for (const s of [-1, 1]) { kk.cyl(0.08, 0.08, 9, 6, '#cfd3d6', { x: s * 11, y: 4.5 + 13.5, z: 7 }, 'metal'); }
      f.add(kk.build());
      const clockT = labelTexture('', '#f7f3ea', '#111', 128, 128, 10);
      const cface = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32), new THREE.MeshBasicMaterial({ map: clockT })); cface.position.set(0, 30, 3.02); f.add(cface);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 0.05).translate(0, 0.8, 0), new THREE.MeshBasicMaterial({ color: 0x111111 })); hand.position.set(0, 30, 3.08); f.add(hand);
      const hand2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.2, 0.05).translate(0, 0.5, 0), hand.material); hand2.position.set(0, 30, 3.1); f.add(hand2);
      anim.push((dt, tt) => { hand.rotation.z = -tt * 0.2; hand2.rotation.z = -tt * 0.2 / 12; });
      for (const s of [-1, 1]) { // flags
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4), mat(s < 0 ? 0xff9933 : 0x2f6bff, { side: THREE.DoubleSide })); fl.position.set(s * 11 + 1.2, 21.6, 7); f.add(fl);
        anim.push((dt, tt) => { fl.rotation.y = Math.sin(tt * 3 + s) * 0.25; });
      }
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.2), new THREE.MeshBasicMaterial({ map: labelTexture('CITY HALL · THE LEDGER', '#ece6da', '#2f4f6b', 512, 48, 30) }));
      sign.position.set(0, 11.7, 9.06); f.add(sign);
      colliders.push({ x: L.x, z: L.z, hw: 16, hd: 16 });
    } else if (L.id === 'metro') {
      const f = new THREE.Group(); f.rotation.y = facing; grp.add(f);
      const kk = new Kit();
      for (const [px, pz] of [[-8, -5], [8, -5], [-8, 5], [8, 5]]) kk.cyl(0.35, 0.35, 6, 12, '#59606a', { x: px, y: 3, z: pz }, 'metal');
      kk.box(20, 0.5, 14, '#2d3135', { y: 6.2 }, 'metal');
      kk.box(19, 0.08, 13, '#9fb4c4', { y: 6.5 }, 'glass');
      kk.box(10, 0.1, 8, '#16181b', { y: 0.06 });  // stairwell opening
      kk.box(0.3, 1, 8, '#c9ced3', { x: -5.2, y: 0.5 }, 'metal'); kk.box(0.3, 1, 8, '#c9ced3', { x: 5.2, y: 0.5 }, 'metal');
      kk.cyl(0.25, 0.25, 9, 10, '#2d3135', { x: 10.5, y: 4.5, z: 6 }, 'metal');
      f.add(kk.build());
      const mk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 0.6), [mat(0xc8312e), mat(0xc8312e), mat(0xc8312e), mat(0xc8312e), new THREE.MeshStandardMaterial({ map: labelTexture('M', '#c8312e', '#fff', 128, 128, 96), emissive: 0xffffff, emissiveMap: labelTexture('M', '#c8312e', '#fff', 128, 128, 96), emissiveIntensity: 0.4 }), mat(0xc8312e)]);
      mk.position.set(10.5, 10, 6); f.add(mk);
      colliders.push({ x: L.x, z: L.z, hw: 10, hd: 7 });
    }
    // LED pylons on the boulevards: Founders Square's "Times Square" moment.
    grp.add(k.build());
    grp.traverse((o) => { if (o.isMesh) { o.userData.pick = { type: 'landmark', id: L.id }; pickables.push(o); } });
    const label = labelSprite(L.name, 0.9); label.position.set(0, L.id === 'cityhall' ? 46 : L.id === 'stadium' ? 26 : 22, 0); grp.add(label);
    scene.add(grp);
  }
  // Four double-sided LED pylons where the boulevards meet the square.
  [[0, -64], [64, 0], [0, 64], [-64, 0]].forEach(([x, z], i) => {
    const ry = Math.atan2(-x, -z);
    const p = new THREE.Group(); p.position.set(x, KERB, z); p.rotation.y = ry;
    const kk = new Kit();
    kk.box(1.2, 8, 1.2, '#1d1f22', { y: 4 }, 'metal'); kk.box(12.4, 7.2, 1.0, '#16181b', { y: 11.6 }, 'metal');
    kk.box(12.6, 0.3, 1.2, '#2d3135', { y: 15.35 }, 'metal');
    p.add(kk.build());
    for (const s of [1, -1]) {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 6.4), screens.channel(i + (s > 0 ? 1 : 4)));
      scr.position.set(0, 11.6, s * 0.52); scr.rotation.y = s > 0 ? 0 : Math.PI; p.add(scr);
    }
    scene.add(p);
    colliders.push({ x, z, hw: 1.2, hd: 1.2 });
  });
}

// An elevated metro line around the city, on its own viaduct, with a train that runs all day.
function buildMetro(scene, kit) {
  const r = HALF + 40, h = 11;
  for (const s of [-1, 1]) {
    kit.box(2 * r + 6, 1.4, 6, '#bdb8ae', { y: h, z: s * r });
    kit.box(6, 1.4, 2 * r + 6, '#bdb8ae', { x: s * r, y: h });
    for (let t = -r; t <= r; t += 30) {
      kit.box(2, h, 2, '#b3ada2', { x: t, y: h / 2, z: s * r });
      kit.box(2, h, 2, '#b3ada2', { x: s * r, y: h / 2, z: t });
    }
  }
  const train = new THREE.Group();
  const cars = [];
  const tk = new Kit();
  tk.box(16, 3.2, 3, '#e9ecef', { y: 1.9 }, 'metal');
  tk.box(16.1, 0.5, 3.05, '#c8312e', { y: 1.2 }, 'metal');
  tk.box(14, 1.1, 3.06, '#24303c', { y: 2.4 }, 'glass');
  const carMesh = tk.build();
  for (let i = 0; i < 5; i++) { const c = carMesh.clone(); train.add(c); cars.push(c); }
  scene.add(train);
  const per = 8 * r; let s0 = 0;
  const at = (s) => { // position on the square loop
    s = ((s % per) + per) % per; const side = Math.floor(s / (2 * r)), u = (s % (2 * r)) - r;
    return side === 0 ? [u, -r, 0] : side === 1 ? [r, u, -Math.PI / 2] : side === 2 ? [-u, r, Math.PI] : [-r, -u, Math.PI / 2];
  };
  return {
    update(dt) {
      s0 += dt * 22;
      cars.forEach((c, i) => { const [x, z, ry] = at(s0 - i * 17); c.position.set(x, h + 0.7, z); c.rotation.y = ry; });
    },
  };
}

// The wider metropolis on the horizon: low-detail towers beyond the river.
function buildSkyline(scene) {
  const R = rng('skyline');
  const n = 260;
  const c = cv(64, 128), g = c.getContext('2d');
  g.fillStyle = '#7f8b96'; g.fillRect(0, 0, 64, 128);
  const ce = cv(64, 128), e = ce.getContext('2d'); e.fillStyle = '#000'; e.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 8) for (let x = 4; x < 64; x += 8) { g.fillStyle = '#4b5865'; g.fillRect(x, y, 5, 5); if (Math.random() < 0.45) { e.fillStyle = '#ffd9a0'; e.fillRect(x, y, 5, 5); } }
  const t = tex(c, 1, 1), te = tex(ce, 1, 1);
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: te, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.6, metalness: 0.2 });
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const im = new THREE.InstancedMesh(box, m, n);
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const ang = R() * Math.PI * 2, d = 520 + R() * 520;
    const w = 20 + R() * 35, hh = 25 + Math.pow(R(), 2) * 190;
    im.setMatrixAt(i, mx.compose(p.set(Math.cos(ang) * d, 0, Math.sin(ang) * d), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 3), s.set(w, hh, w * (0.6 + R() * 0.6))));
    col.setHSL(0.58, 0.08, 0.55 + R() * 0.3); im.setColorAt(i, col);
  }
  scene.add(im);
  return m;
}

function buildBillboards(scene, kit) {
  const out = {};
  for (const s of BILLBOARD_SPOTS) {
    const grp = new THREE.Group(); grp.position.set(s.x, KERB, s.z); grp.rotation.y = s.rot;
    const kk = new Kit();
    for (const px of [-5, 5]) kk.box(0.6, 9, 0.6, '#2d3135', { x: px, y: 4.5 }, 'metal');
    kk.box(15, 7.8, 0.6, '#1b1d20', { y: 12.2 }, 'metal');
    kk.box(15, 0.2, 1.6, '#2d3135', { y: 8.2 }, 'metal'); // catwalk
    grp.add(kk.build());
    const face = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 7.2), new THREE.MeshStandardMaterial({ map: billboardTexture('Your brand here', 'Rent this plaza billboard for a week', '#111111'), emissive: 0xffffff, emissiveIntensity: 0.2 }));
    face.position.set(0, 12.2, 0.31); grp.add(face);
    const face2 = new THREE.Mesh(face.geometry, face.material); face2.position.set(0, 12.2, -0.31); face2.rotation.y = Math.PI; grp.add(face2);
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.pick = { type: 'billboard', id: s.id }; pickables.push(o); } });
    colliders.push({ x: s.x, z: s.z, hw: Math.abs(Math.cos(s.rot)) * 5 + 0.8, hd: Math.abs(Math.sin(s.rot)) * 5 + 0.8 });
    scene.add(grp);
    out[s.id] = face;
  }
  return out;
}

export function setBillboard(face, data, color) {
  face.material.map?.dispose();
  face.material.map = data ? billboardTexture(data.name, data.text, color || '#2f6bff') : billboardTexture('Your brand here', 'Rent this plaza billboard for a week', '#111111');
  face.material.needsUpdate = true;
}

// ---------- Open plots: branded construction hoardings ----------
// Visible vacancies make the city's growth tangible: you can see exactly where you could build.
// The counts printed on them are real; there is no fake scarcity.
let HOARD = null;
function hoardMats() {
  if (HOARD) return HOARD;
  HOARD = {
    std: new THREE.MeshStandardMaterial({ map: hoardingTexture(false), roughness: 0.8 }),
    prime: new THREE.MeshStandardMaterial({ map: hoardingTexture(true), roughness: 0.8 }),
    dirt: new THREE.MeshStandardMaterial({ color: 0x8a7b66, roughness: 1 }),
    lattice: new THREE.MeshStandardMaterial({ map: latticeTexture(), alphaTest: 0.5, side: THREE.DoubleSide }),
    lattice2: new THREE.MeshStandardMaterial({ map: latticeTexture(), alphaTest: 0.5, side: THREE.DoubleSide }),
  };
  HOARD.lattice2.map.repeat.set(20, 1);
  return HOARD;
}
// Standard open plots are kept as tidy lawns with a hologram of the HQ that could stand there.
// A well-kept empty lot reads as "a city with room to grow"; rows of hoardings read as a building site.
let HOLO = null;
function holoAssets() {
  if (HOLO) return HOLO;
  const F = CITY.FOOT, H = CITY.GROUND_H + CITY.FLOOR_H * 2;
  const edges = [];
  const box = new THREE.BoxGeometry(F, H, F).translate(0, H / 2, 0);
  edges.push(new THREE.EdgesGeometry(box));
  const lines = [];
  for (const y of [CITY.GROUND_H, CITY.GROUND_H + CITY.FLOOR_H]) for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) lines.push(ax * F / 2, y, az * F / 2, bx * F / 2, y, bz * F / 2);
  for (let x = -F / 2 + 3.5; x < F / 2; x += 3.5) for (const z of [-F / 2, F / 2]) lines.push(x, 0, z, x, H, z);
  for (let z = -F / 2 + 3.5; z < F / 2; z += 3.5) for (const x of [-F / 2, F / 2]) lines.push(x, 0, z, x, H, z);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = 'rgba(120,255,220,0.95)'; g.font = '700 96px "Space Grotesk", Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('YOUR HQ HERE', 512, 96); g.font = '500 54px Inter, sans-serif'; g.fillStyle = 'rgba(200,255,240,0.9)'; g.fillText('Free plot · floors 1-2 free', 512, 190);
  const tt = new THREE.CanvasTexture(c); tt.colorSpace = THREE.SRGBColorSpace;
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: true };
  HOLO = {
    H, edge: edges[0], lines: lg, box,
    lineM: new THREE.LineBasicMaterial({ color: 0x55ffd0, opacity: 0.4, ...add }),
    faceM: new THREE.MeshBasicMaterial({ color: 0x2bd9a8, opacity: 0.035, side: THREE.DoubleSide, ...add }),
    bandM: new THREE.MeshBasicMaterial({ color: 0x7dffe0, opacity: 0.35, side: THREE.DoubleSide, ...add }),
    textM: new THREE.MeshBasicMaterial({ map: tt, ...add }),
    band: new THREE.EdgesGeometry(new THREE.BoxGeometry(F + 0.3, 0.25, F + 0.3)),
    lawn: new THREE.MeshStandardMaterial({ map: lawnTexture(), roughness: 0.95 }),
    pad: new THREE.MeshStandardMaterial({ color: 0xc9c3b6, roughness: 0.9 }),
  };
  return HOLO;
}
function lawnTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#5d8a43' : '#66934a'; g.fillRect(0, i * 32, 256, 32); } // mowing stripes
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '30,60,20' : '140,180,90'},${Math.random() * 0.25})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); return t;
}
function makeOpenLot(plot) {
  const A = holoAssets();
  const grp = new THREE.Group(); grp.position.set(plot.x, KERB, plot.z);
  const inner = new THREE.Group(); inner.rotation.y = plot.facing > 0 ? 0 : Math.PI; grp.add(inner);
  const S = CITY.PLOT - 4, h = S / 2;
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), A.lawn); lawn.position.y = 0.04; lawn.receiveShadow = true; inner.add(lawn);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(CITY.FOOT, CITY.FOOT).rotateX(-Math.PI / 2), A.pad); pad.position.y = 0.06; pad.receiveShadow = true; inner.add(pad);
  const k = new Kit();
  // low clipped hedge on three sides, a paved path in from the pavement
  for (const [w, d, x, z] of [[S, 0.9, 0, -h + 0.45], [0.9, S, -h + 0.45, 0], [0.9, S, h - 0.45, 0], [S / 2 - 3, 0.9, -(S / 4 + 1.5), h - 0.45], [S / 2 - 3, 0.9, S / 4 + 1.5, h - 0.45]]) k.box(w, 0.8, d, '#3f6b33', { x, y: 0.4, z }, 'leaf');
  k.box(4, 0.06, h - CITY.FOOT / 2 + 0.5, '#d9d3c7', { x: 0, y: 0.07, z: h - (h - CITY.FOOT / 2) / 2 });
  // stone monument sign at the path
  k.box(3.6, 1.4, 0.6, '#3b3e44', { x: 4.2, y: 0.7, z: h - 1.4 }, 'metal');
  k.box(3.7, 0.08, 0.7, '#55ffd0', { x: 4.2, y: 1.42, z: h - 1.4 }, 'glow');
  // ground lights along the pad
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) k.box(0.18, 0.12, 0.18, '#bff7e8', { x: sx * (CITY.FOOT / 2 + 0.6), y: 0.1, z: -CITY.FOOT / 2 + 3 + i * 7.5 }, 'glow');
  inner.add(k.build({ shadow: false }));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.05), new THREE.MeshBasicMaterial({ map: labelTexture('Claim this plot · free', '#0b5d45', '#fff', 512, 160, 52) }));
  sign.position.set(4.2, 0.72, h - 1.09); inner.add(sign);
  // hologram of the HQ you could build here
  const holo = new THREE.Group();
  holo.add(new THREE.LineSegments(A.edge, A.lineM), new THREE.LineSegments(A.lines, A.lineM), new THREE.Mesh(A.box, A.faceM));
  const band = new THREE.LineSegments(A.band, A.bandM); holo.add(band);
  const txt = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), A.textM); txt.position.set(0, A.H * 0.55, CITY.FOOT / 2 + 0.2); holo.add(txt);
  inner.add(holo); grp.userData.holo = holo;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.0, 32), new THREE.MeshBasicMaterial({ color: 0xb8f5d0, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.09, h - 3); inner.add(ring);
  grp.userData.ring = ring; grp.userData.band = band; grp.userData.holoH = A.H;
  const pick = { type: 'plot', id: plot.id };
  [lawn, pad, sign].forEach((o) => { o.userData.pick = pick; pickables.push(o); });
  const f = plot.facing, X = plot.x, Z = plot.z;
  grp.userData.colliders = [{ x: X + 4.2 * f, z: Z + f * (h - 1.4), hw: 1.9, hd: 0.4 }];
  return grp;
}

export function makePlotMarker(plot) {
  if (plot.tier !== 'prime') return makeOpenLot(plot);
  const M = hoardMats();
  const grp = new THREE.Group(); grp.position.set(plot.x, KERB, plot.z);
  const inner = new THREE.Group(); inner.rotation.y = plot.facing > 0 ? 0 : Math.PI; grp.add(inner);
  const prime = plot.tier === 'prime';
  const S = CITY.PLOT - 4, h = S / 2, FH = 2.8, gate = 9;
  const dirt = new THREE.Mesh(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), M.dirt); dirt.position.y = 0.03; dirt.receiveShadow = true; inner.add(dirt);
  const hm = prime ? M.prime : M.std;
  const panel = (w, x, z, ry) => {
    const g = new THREE.BoxGeometry(w, FH, 0.15);
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * (w / 14));
    const p = new THREE.Mesh(g, hm); p.position.set(x, FH / 2, z); p.rotation.y = ry; p.castShadow = true; inner.add(p); return p;
  };
  const parts = [panel(S, 0, -h, Math.PI), panel(S, -h, 0, -Math.PI / 2), panel(S, h, 0, Math.PI / 2), panel((S - gate) / 2, -(gate / 2 + (S - gate) / 4), h, 0), panel((S - gate) / 2, gate / 2 + (S - gate) / 4, h, 0)];
  // site board at the gate
  const board = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.6), new THREE.MeshBasicMaterial({ map: labelTexture(prime ? 'Prime plot' : 'Claim this plot', prime ? '#c9a227' : '#0b5d45', '#fff', 512, 96, 44) }));
  board.position.set(-gate / 2 - 4, 4.2, h + 0.3); inner.add(board);
  const k = new Kit();
  for (const x of [-gate / 2 - 6.5, -gate / 2 - 1.5]) k.box(0.15, 5.4, 0.15, '#2d3135', { x, y: 2.7, z: h + 0.2 }, 'metal');
  // site cabin and materials
  k.box(6, 2.6, 2.4, '#e9e4d8', { x: -h + 4, y: 1.3, z: -h + 2.5 }); k.box(6.2, 0.15, 2.6, '#9aa0a6', { x: -h + 4, y: 2.67, z: -h + 2.5 }, 'metal');
  k.box(3, 0.8, 1.2, '#8a5a3b', { x: h - 4, y: 0.4, z: -h + 3 });
  k.box(1.2, 1.2, 1.2, '#b9b2a4', { x: h - 3, y: 0.6, z: -h + 6 });
  for (let c = 0; c < 4; c++) k.add(new THREE.ConeGeometry(0.2, 0.7, 8), '#f06a1f', 'matte', { x: -gate / 2 + 1 + c * (gate - 2) / 3, y: 0.35, z: h + 1.2 });
  if (prime && (plot.id.charCodeAt(1) + plot.id.charCodeAt(2) + plot.id.charCodeAt(3)) % 3 === 0) {
    // tower crane on some prime plots: the universal sign that the city is growing
    const mast = new THREE.Mesh(new THREE.BoxGeometry(1.6, 34, 1.6), M.lattice); mast.position.set(h - 4, 17, -h + 4);
    M.lattice.map.repeat.set(1, 20); inner.add(mast);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(24, 1.4, 1.4), M.lattice2); jib.position.set(h - 4 - 8, 34.5, -h + 4); inner.add(jib);
    k.box(2.2, 2, 2, '#f2b705', { x: h - 4, y: 33, z: -h + 4.2 });
    k.box(4, 1.6, 2, '#6b6b6b', { x: h - 1, y: 34.5, z: -h + 4 });
    k.cyl(0.03, 0.03, 14, 4, '#222', { x: h - 4 - 14, y: 27.5, z: -h + 4 });
    k.box(1.6, 1, 1.6, '#8a5a3b', { x: h - 4 - 14, y: 20, z: -h + 4 });
  }
  inner.add(k.build());
  // A soft pulsing ring at the gate shows where to walk in.
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.0, 32), new THREE.MeshBasicMaterial({ color: prime ? 0xf2d57e : 0xb8f5d0, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.06, h - 3); inner.add(ring);
  grp.userData.ring = ring;
  const pick = { type: 'plot', id: plot.id };
  [dirt, board, ...parts].forEach((o) => { o.userData.pick = pick; pickables.push(o); });
  // colliders: back and side fences plus the two front panels (the gate stays open)
  const f = plot.facing, X = plot.x, Z = plot.z;
  grp.userData.colliders = [
    { x: X, z: Z - f * h, hw: h, hd: 0.4 }, { x: X - h, z: Z, hw: 0.4, hd: h }, { x: X + h, z: Z, hw: 0.4, hd: h },
    { x: X - (gate / 2 + (S - gate) / 4), z: Z + f * h, hw: (S - gate) / 4, hd: 0.4 }, { x: X + (gate / 2 + (S - gate) / 4), z: Z + f * h, hw: (S - gate) / 4, hd: 0.4 },
  ];
  return grp;
}
