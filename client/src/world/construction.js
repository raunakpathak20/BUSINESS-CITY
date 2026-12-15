// Construction sites. A new HQ (or a new style, or new floors) takes 15 to 30 seconds to build
// (CONSTRUCTION in shared/config.js; the engine keeps the timer). Meanwhile the plot is a site:
// a printed hoarding, a tower crane that swings and lifts, scaffolding with safety netting that
// climbs with the building, a fresh concrete slab at the working level, and the finished
// building revealed floor by floor underneath it. When the timer ends main.js swaps in the
// finished building with a small celebration.
import * as THREE from 'three';
import { Kit, KIT_MATS } from './geo.js';
import { CITY } from '../../../shared/config.js';

const W = CITY.FOOT;
const KEEP = new Set(Object.values(KIT_MATS));

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texture(c, repeat) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
let SCAFFOLD = null;
function scaffoldMaterial() {
  if (SCAFFOLD) return SCAFFOLD;
  // a 2 m bay of tubes and boards, mostly see-through
  const c = canvas(128, 128), g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = '#c9ced3'; g.lineWidth = 5;
  g.strokeRect(2, 2, 124, 124);
  g.beginPath(); g.moveTo(4, 124); g.lineTo(124, 4); g.stroke();
  g.fillStyle = '#b07a3e'; g.fillRect(0, 112, 128, 12); // boards
  g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 0, 128, 112);
  const t = texture(c, true);
  SCAFFOLD = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, roughness: 0.8, metalness: 0.3, depthWrite: false });
  SCAFFOLD.userData.shared = true;
  return SCAFFOLD;
}
function hoardingTexture(name, accent) {
  const c = canvas(1024, 128), g = c.getContext('2d');
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = accent; g.fillRect(0, 0, 1024, 18); g.fillRect(0, 110, 1024, 18);
  g.fillStyle = '#16212b'; g.font = '700 46px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
  const title = `Coming soon · ${name || 'A new HQ'}`;
  g.fillText(title.length > 34 ? title.slice(0, 33) + '…' : title, 30, 62);
  g.font = '600 26px Inter, system-ui, sans-serif'; g.fillStyle = '#4a5a66'; g.textAlign = 'right';
  g.fillText('Built in Business City', 994, 64);
  return texture(c);
}
function labelCanvas() { return canvas(512, 112); }
function drawLabel(c, name, pct) {
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 112); g.textAlign = 'left';
  g.fillStyle = 'rgba(16,24,32,0.88)'; g.beginPath(); g.roundRect(4, 4, 504, 104, 22); g.fill();
  g.fillStyle = '#ffc531'; g.beginPath(); g.roundRect(4, 4, 18, 104, [22, 0, 0, 22]); g.fill();
  g.fillStyle = '#fff'; g.font = '700 34px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
  const n = name.length > 18 ? name.slice(0, 17) + '…' : name;
  g.fillText(`Building ${n}`, 40, 40);
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.roundRect(40, 70, 360, 16, 8); g.fill();
  g.fillStyle = '#ffc531'; g.beginPath(); g.roundRect(40, 70, Math.max(16, 360 * pct), 16, 8); g.fill();
  g.fillStyle = '#fff'; g.font = '700 30px Inter, system-ui, sans-serif'; g.textAlign = 'right';
  g.fillText(`${Math.round(pct * 100)}%`, 488, 78);
}

// building: the finished group from makeBuilding (already in the scene). end: Date.now() when done.
export function makeSite(scene, building, sum, plot, end, ms) {
  const site = new THREE.Group();
  site.position.copy(building.position);
  site.rotation.y = plot.facing > 0 ? 0 : Math.PI; // local +z = the street side
  const H = building.userData.height;
  const accent = sum.accent || '#ffb000';

  // Reveal the finished building from the ground up: its materials get a clipping plane
  // (cloned, so no other building is affected) that rises with the work.
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const clones = [];
  building.traverse((o) => {
    if (!o.isMesh && !o.isSprite) return;
    if (o.isSprite) { o.userData.hideWhileBuilding = true; o.visible = false; return; }
    const one = (m) => { const c = m.clone(); c.clippingPlanes = [plane]; c.clipShadows = true; clones.push(c); return c; };
    o.userData.origMat = o.material;
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });

  // Hoarding round the plot, with the gate on the street side
  const k = new Kit();
  const F = W / 2 + 2.2, fh = 2.6;
  for (const s of [-1, 1]) {
    k.box(0.12, fh, F * 2, '#2a3036', { x: s * F, y: fh / 2 }, 'metal');
    k.box(F * 2, fh, 0.12, '#2a3036', { z: -F, y: fh / 2 }, 'metal');
    k.box(F - 3, fh, 0.12, '#2a3036', { x: s * (F + 3) / 2, z: F, y: fh / 2 }, 'metal');
  }
  // tower crane at the back corner
  const cx = W / 2 + 1, cz = -W / 2 - 1, mastH = Math.max(28, H + 14);
  for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) k.box(0.18, mastH, 0.18, '#f2b705', { x: cx + dx, y: mastH / 2, z: cz + dz }, 'metal');
  for (let y = 2; y < mastH; y += 2.4) {
    k.box(1.9, 0.1, 0.1, '#f2b705', { x: cx, y, z: cz - 0.9 }, 'metal'); k.box(1.9, 0.1, 0.1, '#f2b705', { x: cx, y, z: cz + 0.9 }, 'metal');
    k.box(0.1, 0.1, 1.9, '#f2b705', { x: cx - 0.9, y, z: cz }, 'metal'); k.box(0.1, 0.1, 1.9, '#f2b705', { x: cx + 0.9, y, z: cz }, 'metal');
  }
  k.box(3.2, 0.6, 3.2, '#8b9197', { x: cx, y: 0.3, z: cz }); // base
  const fixed = k.build({ shadow: true });
  site.add(fixed);
  const hoard = new THREE.MeshStandardMaterial({ map: hoardingTexture(sum.name === 'Coming soon' ? '' : sum.name, accent), roughness: 0.85 });
  for (const [x, z, ry, w] of [[0, -F - 0.07, Math.PI, F * 2], [F + 0.07, 0, Math.PI / 2, F * 2], [-F - 0.07, 0, -Math.PI / 2, F * 2], [(F + 3) / 2, F + 0.07, 0, F - 3], [-(F + 3) / 2, F + 0.07, 0, F - 3]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, fh - 0.3), hoard); p.position.set(x, fh / 2, z); p.rotation.y = ry; site.add(p);
  }
  // the slewing part: jib, counter-jib, cab, trolley and hook
  const top = new THREE.Group(); top.position.set(cx, mastH, cz); site.add(top);
  const kj = new Kit(), jib = 30;
  kj.box(jib, 0.9, 1.1, '#f2b705', { x: -jib / 2 + 2, y: 0.45 }, 'metal');
  kj.box(9, 0.8, 1.1, '#f2b705', { x: 6.5, y: 0.4 }, 'metal');
  kj.box(2.6, 1.6, 2.2, '#5c6670', { x: 10, y: -0.5 }); // counterweights
  kj.box(1.8, 1.7, 1.6, '#f4f4f0', { x: 1.6, y: -1.1, z: 1.2 }); // cab
  kj.box(0.2, 5, 0.2, '#f2b705', { y: 3, x: 0 }, 'metal'); // apex
  const slew = kj.build({ shadow: true }); top.add(slew);
  const trolley = new THREE.Group(); top.add(trolley);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 4), new THREE.MeshBasicMaterial({ color: 0x222222 }));
  const hook = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 1.4), new THREE.MeshStandardMaterial({ color: 0x8a5a3b, roughness: 0.9 }));
  trolley.add(cable, hook);
  // scaffolding and the working slab
  const scaffold = new THREE.Mesh(new THREE.BoxGeometry(W + 0.8, 1, W + 0.8, 1, 1, 1), scaffoldMaterial());
  scaffold.geometry.translate(0, 0.5, 0);
  site.add(scaffold);
  const netMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const net = new THREE.Mesh(new THREE.BoxGeometry(W + 1.0, 2.2, W + 1.0, 1, 1, 1).translate(0, 1.1, 0), netMat);
  site.add(net);
  const slab = new THREE.Group(); site.add(slab);
  const ks = new Kit();
  ks.box(W - 1.2, 0.35, W - 1.2, '#b9b6ae', { y: 0.17 });
  for (let x = -W / 2 + 1.5; x <= W / 2 - 1.4; x += (W - 3) / 4) for (let z = -W / 2 + 1.5; z <= W / 2 - 1.4; z += (W - 3) / 4) ks.box(0.45, 2.6, 0.45, '#9e9a92', { x, y: 1.5, z });
  for (const [x, z] of [[-W / 2 + 2, -W / 2 + 2], [W / 2 - 2, W / 2 - 2]]) ks.box(0.5, 0.5, 0.5, '#ffd76a', { x, y: 3, z }, 'glow');
  slab.add(ks.build({ shadow: true }));
  // progress label
  const lc = labelCanvas(), lt = texture(lc);
  // drawn over the scaffold and net (which would otherwise cut it), and only from nearby
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: lt, transparent: true, depthWrite: false, depthTest: false }));
  label.scale.set(16, 3.5, 1); label.renderOrder = 10; site.add(label);
  const here = new THREE.Vector3();
  scene.add(site);

  let lastPct = -1;
  return {
    sum,
    get end() { return end; },
    // t: seconds of game time (for the crane), now: Date.now(). Returns true once finished.
    update(t, now, eye) {
      const p = Math.max(0, Math.min(1, 1 - (end - now) / ms));
      // 0..0.08 the site opens, then the building rises; the last 10% strips the scaffold
      const rise = Math.max(0, Math.min(1, (p - 0.08) / 0.82));
      const h = 0.05 + rise * (H + 0.5);
      plane.constant = h;
      slab.position.y = Math.min(h, H - 0.3);
      slab.visible = rise < 0.98;
      const sh = Math.min(H + 1.5, h + 2.2) * (p > 0.92 ? Math.max(0, 1 - (p - 0.92) / 0.08) : 1);
      scaffold.scale.y = Math.max(0.01, sh); scaffold.visible = sh > 0.2;
      net.position.y = Math.max(0, sh - 2.2); net.visible = sh > 0.2;
      // the crane swings between the stack of materials and the working level
      const swing = Math.sin(t * 0.35) * 0.9 - 0.4;
      top.rotation.y = swing;
      const reach = 9 + (Math.sin(t * 0.5) * 0.5 + 0.5) * 16;
      const hookY = Math.max(h + 3, 4) + (Math.sin(t * 0.9) * 0.5 + 0.5) * 6;
      trolley.position.set(-reach, 0, 0);
      const drop = mastH - hookY;
      cable.scale.y = Math.max(0.5, drop); cable.position.y = -drop / 2; hook.position.y = -drop;
      label.position.set(0, Math.max(h, 6) + 7, W / 2 + 2);
      label.visible = !eye || site.getWorldPosition(here).distanceTo(eye) < 170;
      const pct = Math.floor(p * 100);
      if (pct !== lastPct) { lastPct = pct; drawLabel(lc, sum.name === 'Coming soon' ? 'a new HQ' : sum.name, p); lt.needsUpdate = true; }
      return p >= 1;
    },
    dispose(restore = true) {
      scene.remove(site);
      site.traverse((o) => { if (o.isMesh || o.isSprite) { o.geometry?.dispose(); const ms2 = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms2) if (m && !m.userData?.shared && !KEEP.has(m) && m !== SCAFFOLD) { m.map?.dispose(); m.dispose(); } } });
      if (restore) building.traverse((o) => {
        if (o.userData.origMat) { o.material = o.userData.origMat; delete o.userData.origMat; }
        if (o.userData.hideWhileBuilding) { o.visible = true; delete o.userData.hideWhileBuilding; }
      });
      for (const c of clones) c.dispose();
    },
  };
}

// Lots of a plot phase that is not open yet: a printed hoarding round each lot and a board that
// says when it opens. One merged mesh per phase; the boards are clickable (they open the plot
// panel, which offers the waitlist). Removed when the phase opens.
export function makePhaseSite(scene, plots, phase, pickables) {
  const grp = new THREE.Group();
  const k = new Kit();
  const F = CITY.PLOT / 2 - 2.2, fh = 2.4;
  const c = canvas(1024, 128), g = c.getContext('2d');
  g.fillStyle = '#152430'; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#ffc531'; for (let x = -40; x < 1024; x += 80) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 40, 128); g.lineTo(x + 80, 104); g.lineTo(x + 40, 104); g.fill(); }
  g.fillStyle = '#fff'; g.font = '700 44px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
  g.fillText(`Opening soon · ${phase.name}`, 28, 50);
  g.fillStyle = '#9fe9d2'; g.font = '600 26px Inter, system-ui, sans-serif'; g.textAlign = 'right'; g.fillText('Join the waitlist for first pick', 996, 52);
  const mat = new THREE.MeshStandardMaterial({ map: texture(c), roughness: 0.85 });
  const bc = canvas(512, 300), bg = bc.getContext('2d');
  bg.fillStyle = '#152430'; bg.fillRect(0, 0, 512, 300);
  bg.fillStyle = '#ffc531'; bg.fillRect(0, 0, 512, 16);
  bg.fillStyle = '#fff'; bg.font = '700 46px Inter, system-ui, sans-serif'; bg.fillText('Opening soon', 30, 86);
  bg.font = '600 32px Inter, system-ui, sans-serif'; bg.fillStyle = '#cfe0ea'; bg.fillText(phase.name, 30, 140);
  bg.fillStyle = '#9fe9d2'; bg.font = '600 28px Inter, system-ui, sans-serif'; bg.fillText('Walk up to join the waitlist', 30, 230);
  const boardMat = new THREE.MeshBasicMaterial({ map: texture(bc), toneMapped: false });
  const boards = [];
  for (const p of plots) {
    const f = p.facing;
    const at = (x, z) => ({ x: p.x + x, z: p.z + z * f });
    for (const s of [-1, 1]) {
      const a = at(s * F, 0); k.box(0.12, fh, F * 2, '#2a3036', { ...a, y: fh / 2 + 0.25 }, 'metal');
      const b = at(0, s * F); k.box(F * 2, fh, 0.12, '#2a3036', { ...b, y: fh / 2 + 0.25 }, 'metal');
    }
    for (const [x, z, ry] of [[0, F + 0.07, 0], [0, -F - 0.07, Math.PI], [F + 0.07, 0, Math.PI / 2], [-F - 0.07, 0, -Math.PI / 2]]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(F * 2 - 0.4, fh - 0.25), mat);
      const q = at(x, z); pl.position.set(q.x, fh / 2 + 0.25, q.z); pl.rotation.y = (f > 0 ? 0 : Math.PI) + ry; grp.add(pl);
    }
    const bq = at(F - 6, F + 1.6);
    for (const o of [-1.6, 1.6]) k.box(0.14, 3.4, 0.14, '#2d3135', { x: bq.x + o, y: 1.95, z: bq.z }, 'metal');
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.1), boardMat);
    board.position.set(bq.x, 2.7, bq.z + 0.06 * f); board.rotation.y = f > 0 ? 0 : Math.PI;
    board.userData.pick = { type: 'plot', id: p.id }; pickables.push(board); boards.push(board);
    grp.add(board);
  }
  grp.add(k.build({ shadow: false }));
  scene.add(grp);
  return {
    group: grp,
    colliders: plots.map((p) => ({ x: p.x, z: p.z, hw: F + 0.3, hd: F + 0.3, h: fh + 0.4 })),
    dispose() {
      scene.remove(grp);
      for (const b of boards) { const i = pickables.indexOf(b); if (i >= 0) pickables.splice(i, 1); }
      grp.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (!KEEP.has(o.material)) o.material.dispose?.(); } });
      mat.map.dispose(); boardMat.map.dispose();
    },
  };
}
