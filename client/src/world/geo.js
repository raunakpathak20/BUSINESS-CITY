// Geometry helpers. A city has thousands of small parts (kerbs, benches, window frames, rooftop
// plant). Drawing each one separately would be slow, so a Kit collects parts with a colour and
// merges them into one mesh per material: a whole building's details cost a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _c = new THREE.Color();

// Shared materials for merged parts. Vertex colours carry the colour of each part.
export const KIT_MATS = {
  matte: new THREE.MeshLambertMaterial({ vertexColors: true }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.52 }),
  glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.2 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  double: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05, side: THREE.DoubleSide }),
  leaf: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
};
// Glowing parts (neon, lamps, LEDs) get brighter at night; with bloom they bleed light like the real thing.
export function setGlowLevel(f) { KIT_MATS.glow.color.setScalar(0.75 + f * 1.1); }

// Limit a solid city's draw batches to a few blocks at a time. Three.js can
// then skip whole streets behind the camera in both colour and shadow passes.
export function cityTiles(parts, locate, size = 250) {
  const tiles = new Map();
  for (const part of parts) {
    const [x, z] = locate(part);
    const key = Math.floor(x / size) + '/' + Math.floor(z / size);
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(part);
  }
  return tiles.values();
}

export class Kit {
  constructor() { this.parts = {}; }
  add(geom, color, mat = 'matte', { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
    let g = geom.index ? geom.toNonIndexed() : geom.clone();
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    g.applyMatrix4(_m);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    _c.set(color);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    (this.parts[mat] ||= []).push(g);
    return this;
  }
  box(w, h, d, color, at = {}, mat) { return this.add(new THREE.BoxGeometry(w, h, d), color, mat, at); }
  cyl(rt, rb, h, seg, color, at = {}, mat) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, mat, at); }
  sphere(r, color, at = {}, mat, ws = 10, hs = 8) { return this.add(new THREE.SphereGeometry(r, ws, hs), color, mat, at); }
  // Merge into one mesh per material, optionally per tile for citywide geometry.
  build({ shadow = true, receive = true, tiled = false } = {}) {
    const grp = new THREE.Group();
    for (const [mat, list] of Object.entries(this.parts)) {
      if (!list.length) continue;
      const batches = tiled && list.length > 500
        ? cityTiles(list, g => [g.attributes.position.getX(0), g.attributes.position.getZ(0)])
        : [list];
      for (const batch of batches) {
        const mesh = new THREE.Mesh(mergeGeometries(batch, false), KIT_MATS[mat]);
        batch.forEach(g => g.dispose());
        mesh.castShadow = shadow && mat !== 'glow'; mesh.receiveShadow = receive;
        grp.add(mesh);
      }
    }
    this.parts = {};
    return grp;
  }
}

// Box with UVs in world units: one texture tile = tileW x tileH metres, aligned to the building's
// ground so windows line up floor by floor on every face. Top/bottom faces get group 1.
export function facadeBox(w, h, d, tileW, tileH, yBase = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = nor.getX(i), nz = nor.getZ(i);
    const y = pos.getY(i) + h / 2 + yBase;
    let u;
    if (Math.abs(nz) > 0.5) u = (nz > 0 ? pos.getX(i) + w / 2 : w / 2 - pos.getX(i));
    else if (Math.abs(nx) > 0.5) u = (nx > 0 ? d / 2 - pos.getZ(i) : pos.getZ(i) + d / 2);
    else { uv.setXY(i, 0, 0); continue; }
    uv.setXY(i, u / tileW, y / tileH);
  }
  // Groups in BoxGeometry order: +x, -x, +y, -y, +z, -z -> sides 0, caps 1
  g.clearGroups();
  g.addGroup(0, 12, 0); g.addGroup(12, 12, 1); g.addGroup(24, 12, 0);
  return g;
}

// Prism (n sides, e.g. 8 for an octagonal tower) with world-unit UVs.
export function facadePrism(r, h, sides, tileW, tileH, yBase = 0, taper = 1) {
  const g = new THREE.CylinderGeometry(r * taper, r, h, sides, 1, false, Math.PI / sides);
  const pos = g.attributes.position, uv = g.attributes.uv;
  const side = 2 * r * Math.sin(Math.PI / sides);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + h / 2 + yBase;
    uv.setXY(i, (uv.getX(i) * sides * side) / tileW, y / tileH);
  }
  // CylinderGeometry groups: 0 = sides, 1 = top, 2 = bottom
  g.groups.forEach((gr, k) => { gr.materialIndex = k === 0 ? 0 : 1; });
  return g;
}

// Deterministic pseudo-random numbers from a string seed (so a building looks the same for everyone).
export function rng(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}

export function shade(hex, f) { // f < 0 darker, f > 0 lighter
  const c = new THREE.Color(hex);
  if (f < 0) c.multiplyScalar(1 + f); else c.lerp(new THREE.Color(1, 1, 1), f);
  return '#' + c.getHexString();
}
