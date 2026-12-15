// The four anchor headquarters ("HQ Row"): big, distinctive towers for established tech companies,
// each on a whole block with a public forecourt (fountain, seating, trees and a services directory).
// They pull people the way anchor stores pull shoppers into a mall, which is why the plots next door
// are the most wanted in the city. The tenants are FICTIONAL until real companies sign: see ANCHORS in
// shared/config.js for why, and how to swap a real tenant in.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITY, ANCHORS, blockCenter, generatePlots } from '../../../shared/config.js';
import { Kit, facadeBox, shade } from './geo.js';
import { facadeMaterial, scatterLights, TILE_W, TILE_H } from './facades.js';

const B = CITY.BLOCK, SW = 6, IN = B / 2 - SW; // 34: half the block inside the sidewalks
const LOBBY = 8;                                  // glass lobby height
const FONT = 'Inter, system-ui, sans-serif';

// Facade looks per tower style (the colours come from the anchor).
const LOOK = {
  stack: { facade: 'metal', windows: 'ribbon' },
  crown: { facade: 'glass', windows: 'curtain' },
  terraces: { facade: 'stone', windows: 'ribbon' },
  twin: { facade: 'glass', windows: 'curtain' },
};

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

// The company wordmark: a rounded mark with the initial, then the name. Sharp at any distance.
export function wordmarkCanvas(def, w = 1024, h = 192, dark = true) {
  const c = cv(w, h), g = c.getContext('2d', { willReadFrequently: true });
  const bg = dark ? '#0d0f12' : '#ffffff', fg = dark ? '#ffffff' : '#111111';
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const m = h * 0.64, mx = h * 0.18, my = (h - m) / 2;
  g.fillStyle = def.accent === '#111111' && dark ? '#ffffff' : def.accent; rr(g, mx, my, m, m, m * 0.24); g.fill();
  g.fillStyle = def.accent === '#111111' && dark ? '#111111' : '#ffffff';
  g.font = `800 ${Math.round(m * 0.6)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(def.name[0], mx + m / 2, my + m / 2 + 2);
  let size = Math.round(h * 0.48);
  g.textAlign = 'left'; g.fillStyle = fg; g.font = `800 ${size}px ${FONT}`;
  while (g.measureText(def.name).width > w - (mx * 2 + m + h * 0.25) && size > 20) { size -= 2; g.font = `800 ${size}px ${FONT}`; }
  g.fillText(def.name, mx + m + h * 0.2, h / 2 + 2);
  return c;
}

// The services directory by the door: what is inside, floor by floor.
export function directoryTexture(def, near) {
  const W = 512, H = 768, c = cv(W, H), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#0f1216'; g.fillRect(0, 0, W, H);
  g.drawImage(wordmarkCanvas(def, 512, 96), 0, 18);
  g.fillStyle = '#9aa4ae'; g.font = `500 22px ${FONT}`; g.textBaseline = 'top';
  wrap(g, def.tagline, 28, 130, W - 56, 28);
  g.fillStyle = def.accent === '#111111' ? '#ffffff' : def.accent; g.fillRect(28, 200, 60, 4);
  g.fillStyle = '#ffffff'; g.font = `700 26px ${FONT}`; g.fillText('Inside this HQ', 28, 220);
  let y = 266;
  g.fillStyle = '#1b2027'; rr(g, 28, y, W - 56, 56, 10); g.fill();
  g.fillStyle = '#ffffff'; g.font = `700 22px ${FONT}`; g.fillText('1  Lobby · reception and demos', 46, y + 16);
  y += 68;
  for (const s of def.services) {
    g.fillStyle = '#1b2027'; rr(g, 28, y, W - 56, 82, 10); g.fill();
    g.fillStyle = def.accent === '#111111' ? '#ffffff' : def.accent; g.font = `800 22px ${FONT}`; g.fillText(String(s.floor), 46, y + 14);
    g.fillStyle = '#ffffff'; g.font = `700 22px ${FONT}`; g.fillText(s.name, 76, y + 14);
    g.fillStyle = '#9aa4ae'; g.font = `400 17px ${FONT}`; wrap(g, s.desc, 76, y + 42, W - 130, 20, 2);
    y += 92;
  }
  g.fillStyle = '#16a34a'; rr(g, 28, H - 86, W - 56, 58, 12); g.fill();
  g.fillStyle = '#ffffff'; g.font = `700 22px ${FONT}`; g.textAlign = 'center';
  g.fillText(near ? `${near} plots for startups next door` : 'Plots next door are taken', W / 2, H - 70);
  return ctex(c);
}
function wrap(g, text, x, y, w, lh, max = 3) {
  const words = String(text).split(' '); let line = '', n = 0;
  for (const wd of words) {
    const t = line ? line + ' ' + wd : wd;
    if (g.measureText(t).width > w && line) { g.fillText(line, x, y + n * lh); line = wd; if (++n >= max) return; } else line = t;
  }
  if (line) g.fillText(line, x, y + n * lh);
}

export function buildAnchors(scene, { colliders, kerb, addTrees, pickables }) {
  const out = [];
  const trees = [];
  const nearCount = {};
  for (const p of generatePlots()) if (p.near) nearCount[p.near] = (nearCount[p.near] || 0) + 1;
  const glowMats = [];

  for (const def of ANCHORS) {
    const c = blockCenter(def.block[0], def.block[1]);
    const sx = Math.sign(c.x) || 1, sz = Math.sign(c.z) || 1; // outward, away from Founders Square
    const tx = c.x + sx * 13, tz = c.z + sz * 13;               // the tower sits in the outer corner
    const F = 20, H = def.height;
    const kit = new Kit();
    const boxes = [];                                           // facade volumes {w,h,d,x,y0,z}
    const add = (w, h, d, x, y0, z) => { boxes.push({ w, h, d, x: tx + x, y0: kerb + y0, z: tz + z }); return y0 + h; };
    const band = (w, d, x, y, z, h = 0.6) => kit.box(w + 0.3, h, d + 0.3, def.glow, { x: tx + x, y: kerb + y, z: tz + z }, 'glow');
    const roofTop = []; // {w,d,x,y,z} of the top surfaces where the logo goes
    // inward = toward the square: -sx, -sz. Local offsets below use (ix, iz) for "toward the square".
    const ix = -sx, iz = -sz;

    if (def.style === 'stack') {
      // Cantilevered blocks stacked with alternating offsets.
      const n = 6, hh = (H - LOBBY) / n;
      let y = LOBBY; // the glass lobby below is open on all sides
      for (let k = 0; k < n; k++) {
        const wide = k % 2 === 0;
        const w = wide ? 38 : 28, d = wide ? 28 : 38, ox = wide ? 0 : ix * 3 * (k % 4 === 1 ? 1 : -1), oz = wide ? iz * 4 * (k % 4 === 0 ? 1 : -1) : 0;
        add(w, hh - 0.6, d, ox, y, oz); band(w, d, ox, y + hh - 0.3, oz);
        if (k === n - 1) roofTop.push({ w, d, x: ox, y: y + hh, z: oz });
        y += hh;
      }
    } else if (def.style === 'crown') {
      // Podium, a tall shaft, then a stepped crown with lit bands and a spire.
      let y = add(40, 26, 40, 0, 0, 0); band(40, 40, 0, y, 0);
      const shaftTop = H * 0.8;
      y = add(32, shaftTop - y, 32, 0, y, 0);
      roofTop.push({ w: 32, d: 32, x: 0, y, z: 0 });
      for (const [w, hh] of [[27, 12], [22, 10], [16, 9]]) { band(w + 5, w + 5, 0, y, 0, 0.8); y = add(w, hh, w, 0, y, 0); }
      kit.cyl(0.5, 1.6, H - y + 30, 8, '#d7dde3', { x: tx, y: kerb + y + (H - y + 30) / 2, z: tz }, 'metal');
      kit.sphere(0.9, '#ff3b30', { x: tx, y: kerb + H + 31, z: tz }, 'glow');
    } else if (def.style === 'terraces') {
      // Stepped terraces down toward the square, each with a roof garden.
      const n = 5, hh = (H - LOBBY) / n;
      let y = LOBBY;
      for (let k = 0; k < n; k++) {
        const w = 40 - k * 6.5, d = 40 - k * 6.5, ox = -ix * (40 - w) / 2, oz = -iz * (40 - d) / 2;
        add(w, hh, d, ox, y, oz);
        // the garden on the exposed L-shaped step in front of the next tier
        if (k < n - 1) {
          const nw = w - 6.5, gx = ox + ix * (w / 2 - 3.25), gz = oz + iz * (d / 2 - 3.25);
          kit.box(6, 0.9, d - 0.6, '#4f7a3c', { x: tx + gx, y: kerb + y + hh + 0.45, z: tz + oz }, 'leaf');
          kit.box(nw, 0.9, 6, '#4f7a3c', { x: tx + ox - ix * 3.25, y: kerb + y + hh + 0.45, z: tz + gz }, 'leaf');
          kit.box(w, 1.1, 0.25, '#cfd7dc', { x: tx + ox, y: kerb + y + hh + 0.55, z: tz + oz + iz * (d / 2 - 0.1) }, 'glass');
          kit.box(0.25, 1.1, d, '#cfd7dc', { x: tx + ox + ix * (w / 2 - 0.1), y: kerb + y + hh + 0.55, z: tz + oz }, 'glass');
          for (let t = 0; t < 4; t++) trees.push([tx + gx, tz + oz + (t - 1.5) * (d / 4.5), 0.55 + 0.1 * (t % 2), kerb + y + hh + 0.9]);
        } else roofTop.push({ w, d, x: ox, y: y + hh, z: oz });
        y += hh;
      }
    } else {
      // Twin towers on a shared podium, joined by a glass sky bridge.
      let y = add(40, 16, 40, 0, 0, 0); band(40, 40, 0, y, 0);
      const ax = 11, hA = H, hB = H * 0.84;
      add(16, hA - y, 16, -ax, y, 0); add(16, hB - y, 16, ax, y, 0);
      band(16, 16, -ax, hA, 0, 1); band(16, 16, ax, hB, 0, 1);
      kit.box(6.4, 7, 10, '#6f8799', { x: tx, y: kerb + H * 0.58, z: tz }, 'glass');
      kit.box(6.6, 0.6, 10.4, def.glow, { x: tx, y: kerb + H * 0.58 - 3.7, z: tz }, 'glow');
      roofTop.push({ w: 16, d: 16, x: -ax, y: hA, z: 0 }, { w: 16, d: 16, x: ax, y: hB, z: 0 });
      for (const [x, hh] of [[-ax, hA], [ax, hB]]) { kit.cyl(0.3, 0.9, 16, 6, '#d7dde3', { x: tx + x, y: kerb + hh + 8, z: tz }, 'metal'); kit.sphere(0.6, '#ff3b30', { x: tx + x, y: kerb + hh + 16.4, z: tz }, 'glow'); }
    }

    // ----- Facade mesh -----
    const look = { ...LOOK[def.style], primary: def.primary, trim: def.style === 'twin' ? def.accent : shade(def.primary, -0.5), accent: def.accent };
    const fm = scatterLights(facadeMaterial(look, 'anchor-' + def.id), 0.8);
    fm.userData.nightBase = 0.05; fm.userData.nightGain = 1;
    glowMats.push(fm);
    const cap = new THREE.MeshStandardMaterial({ color: shade(def.primary, -0.35), roughness: 0.85 });
    const geos = boxes.map((b) => facadeBox(b.w, b.h, b.d, TILE_W, TILE_H, b.y0).translate(b.x, b.y0 + b.h / 2, b.z));
    const merged = mergeGeometries(geos, false);
    merged.clearGroups(); // every box contributes 36 indices: sides, caps, sides
    for (let k = 0, off = 0; k < geos.length; k++, off += 36) { merged.addGroup(off, 12, 0); merged.addGroup(off + 12, 12, 1); merged.addGroup(off + 24, 12, 0); }
    const tower = new THREE.Mesh(merged, [fm, cap]);
    geos.forEach((g) => g.dispose());
    tower.castShadow = true; tower.receiveShadow = true;
    tower.userData.pick = { type: 'anchor', id: def.id };
    scene.add(tower); pickables.push(tower);

    // ----- Glass lobby and the entrance on the side facing the square -----
    const LW = def.style === 'crown' ? 40 : def.style === 'stack' ? 36 : 40;
    if (def.style !== 'crown' && def.style !== 'twin') kit.box(LW + 0.2, LOBBY - 0.4, LW + 0.2, '#7f98aa', { x: tx, y: kerb + LOBBY / 2, z: tz }, 'glass');
    const half = LW / 2;
    const doorX = tx, doorZ = tz + iz * (half + 0.2);
    kit.box(12, 0.5, 5, def.accent === '#111111' ? '#1a1a1a' : def.accent, { x: doorX, y: kerb + 6, z: doorZ + iz * 2.5 }, 'metal'); // canopy
    kit.box(11, 0.08, 4.6, def.glow, { x: doorX, y: kerb + 5.72, z: doorZ + iz * 2.5 }, 'glow');
    kit.box(4.4, 5, 0.2, '#2b3440', { x: doorX, y: kerb + 2.5, z: doorZ + iz * 0.1 }, 'glass');
    for (const o of [-2.3, 2.3]) kit.box(0.3, 5.2, 0.4, '#1d1f22', { x: doorX + o, y: kerb + 2.6, z: doorZ + iz * 0.1 }, 'metal');

    // ----- Logos high on the four faces of the top volume -----
    const wm = ctex(wordmarkCanvas(def, 1024, 256));
    const logoMat = new THREE.MeshBasicMaterial({ map: wm, toneMapped: false });
    for (const r of roofTop.slice(0, 1)) {
      const lw = Math.min(r.w, r.d) * 0.92, lh = lw / 4;
      const y = kerb + r.y - lh / 2 - 2;
      // and one on the roof, readable from the jet and the aerial views
      if (def.style !== 'crown') {
        const top = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh).rotateX(-Math.PI / 2), logoMat);
        top.position.set(tx + r.x, kerb + r.y + 0.08, tz + r.z + (def.style === 'twin' ? 0 : 0)); scene.add(top);
      }
      for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh), logoMat);
        m.position.set(tx + r.x + nx * (r.w / 2 + 0.12), y, tz + r.z + nz * (r.d / 2 + 0.12));
        m.rotation.y = Math.atan2(nx, nz); scene.add(m);
      }
    }

    // ----- Forecourt: the "extra space" in front, open to everyone -----
    const fx = c.x + ix * 18, fz = c.z + iz * 18; // centre of the open corner
    kit.box(2 * IN, 0.04, 2 * IN, '#d9d4ca', { x: c.x, y: kerb + 0.02, z: c.z });
    // a ring of paving in the accent colour around the fountain
    kit.cyl(9, 9, 0.05, 40, shade(def.primary, -0.15), { x: fx, y: kerb + 0.05, z: fz });
    kit.cyl(6.2, 6.6, 0.8, 32, '#bfb8aa', { x: fx, y: kerb + 0.4, z: fz });
    kit.cyl(5.7, 5.7, 0.1, 32, '#3f7f96', { x: fx, y: kerb + 0.72, z: fz }, 'glass');
    kit.cyl(0.25, 0.4, 3.2, 10, '#e8f6ff', { x: fx, y: kerb + 2.2, z: fz }, 'glow');
    kit.sphere(0.9, '#e8f6ff', { x: fx, y: kerb + 3.8, z: fz }, 'glow');
    colliders.push({ x: fx, z: fz, hw: 6.4, hd: 6.4 });
    // benches facing the fountain
    for (let a = 0; a < 6; a++) {
      const ang = (a / 6) * Math.PI * 2 + 0.3, bx = fx + Math.cos(ang) * 8.2, bz = fz + Math.sin(ang) * 8.2, ry = -ang + Math.PI / 2;
      kit.box(2.4, 0.1, 0.6, '#8a5a3b', { x: bx, y: kerb + 0.5, z: bz, ry });
      kit.box(2.4, 0.5, 0.6, '#3a3d41', { x: bx, y: kerb + 0.22, z: bz, ry }, 'metal');
    }
    // planters with trees along the two open edges
    for (let t = -26; t <= 26; t += 13) {
      for (const [px, pz] of [[c.x + t, c.z + iz * 30], [c.x + ix * 30, c.z + t]]) {
        if (Math.abs(px - tx) < F + 2 && Math.abs(pz - tz) < F + 2) continue;
        kit.box(3, 0.7, 3, '#8f897f', { x: px, y: kerb + 0.35, z: pz });
        trees.push([px, pz, 0.95, kerb + 0.7]);
        colliders.push({ x: px, z: pz, hw: 1.5, hd: 1.5 });
      }
    }
    // the logo monolith on the corner nearest the square
    const mx = c.x + ix * 19.5, mz = c.z + iz * 30;
    kit.box(7.6, 3.4, 1.2, '#16181b', { x: mx, y: kerb + 1.7, z: mz }, 'metal');
    const mono = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), logoMat);
    mono.position.set(mx, kerb + 2.2, mz + iz * 0.62); mono.rotation.y = iz > 0 ? 0 : Math.PI; scene.add(mono);
    const mono2 = mono.clone(); mono2.position.z = mz - iz * 0.62; mono2.rotation.y += Math.PI; scene.add(mono2);
    colliders.push({ x: mx, z: mz, hw: 3.8, hd: 0.6 });
    // services directory beside the door
    const dirX = doorX + 7.5, dirZ = doorZ + iz * 3;
    kit.box(2.4, 3.6, 0.3, '#16181b', { x: dirX, y: kerb + 1.8, z: dirZ }, 'metal');
    const dir = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.3), new THREE.MeshBasicMaterial({ map: directoryTexture(def, nearCount[def.id] || 0), toneMapped: false }));
    dir.position.set(dirX, kerb + 1.85, dirZ + iz * 0.16); dir.rotation.y = iz > 0 ? 0 : Math.PI; scene.add(dir);
    colliders.push({ x: dirX, z: dirZ, hw: 1.2, hd: 0.4 });

    colliders.push({ x: tx, z: tz, hw: half, hd: half, h: kerb + H + (def.style === 'crown' ? 32 : 18) });
    scene.add(kit.build());
    out.push({ def, id: 'anchor:' + def.id, x: tx, z: tz, half, door: { x: doorX, z: doorZ + iz * 3.2, yaw: iz > 0 ? 0 : Math.PI }, near: nearCount[def.id] || 0 });
  }
  addTrees(scene, trees, 'anchors');
  return {
    list: out,
    update(n) { for (const m of glowMats) m.emissiveIntensity = m.userData.nightBase + n * m.userData.nightGain; },
  };
}

// A building summary for an anchor, in the shape the interior and the panels expect.
export function anchorSummary(id) {
  const def = ANCHORS.find((a) => a.id === id || 'anchor:' + a.id === id);
  if (!def) return null;
  return {
    id: 'anchor:' + def.id, anchor: def.id, name: def.name, tagline: def.tagline, story: `${def.name} is one of the four anchor companies on HQ Row. ${def.tagline}.`,
    primary: def.primary, accent: def.accent === '#111111' ? '#2b2b2b' : def.accent, glow: def.glow, template: 'glass', category: 'tech', district: def.district,
    floors: Math.max(...def.services.map((s) => s.floor)), logo: null, website: '', isOwner: false, jobs: [], team: [], deal: null, perk: null, listing: null,
    board: { headline: def.name, announcement: def.tagline, metrics: [] },
    products: def.services.map((s, k) => ({ id: 's' + k, name: s.name, desc: s.desc, price: 'Service', floor: s.floor, badge: k === 0 ? 'Flagship' : '' })),
  };
}
