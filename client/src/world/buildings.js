// Procedural startup HQs. One spec (style, business type, materials, windows, ground floor,
// sign, roof, colours, floors, logo) makes one building. Every style has its own massing, so a
// street of HQs reads like a real street, not a row of copies (Lynch 1960: distinct, legible
// landmarks; Norton, Mochon and Ariely 2012: people value what they helped make, so the choices
// are real and visible).
import * as THREE from 'three';
import { CITY, STATUSES, withLook } from '../../../shared/config.js';
import { logoTexture, labelTexture } from './textures.js';
import { pickables, KERB } from './city.js';
import { Kit, KIT_MATS, facadeBox, facadePrism, rng, shade } from './geo.js';
import { facadeMaterial, groundTexture, lobbyWallTexture, roofMaterial, scatterLights, TILE_W, TILE_H } from './facades.js';
import { vehicleModel } from './vehicles.js';
import { profile } from './avatar.js';

const GH = CITY.GROUND_H, FH = CITY.FLOOR_H, W = CITY.FOOT;
const nightMats = new Set(); // materials whose glow follows the day/night cycle
let ROOF = null;
const roofMat = () => (ROOF ||= Object.assign(roofMaterial(), { userData: { shared: true } }));
let nightLevel = 0;

export function setNight(f) {
  nightLevel = f;
  for (const m of nightMats) m.emissiveIntensity = (m.userData.nightBase || 0) + f * (m.userData.nightGain || 1);
}

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const FONT = '"Space Grotesk", Inter, system-ui, sans-serif';

function crownLetters(name, glow) {
  const c = cv(1024, 160), g = c.getContext('2d', { willReadFrequently: true });
  let s = 120; g.font = `700 ${s}px ${FONT}`;
  const txt = String(name || '').toUpperCase();
  while (g.measureText(txt).width > 990 && s > 30) { s -= 4; g.font = `700 ${s}px ${FONT}`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(20,20,20,0.9)'; g.strokeText(txt, 512, 86);
  g.fillStyle = glow; g.fillText(txt, 512, 86);
  return ctex(c);
}
function bladeTexture(name, accent, glow) {
  const c = cv(128, 640), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#121417'; g.fillRect(0, 0, 128, 640);
  g.strokeStyle = accent; g.lineWidth = 8; g.strokeRect(6, 6, 116, 628);
  const txt = String(name || '').toUpperCase().replace(/[^A-Z0-9&]/g, '').slice(0, 9) || 'HQ';
  const step = Math.min(84, 600 / txt.length);
  g.font = `700 ${Math.min(76, step * 0.95)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = glow;
  [...txt].forEach((ch, i) => g.fillText(ch, 64, 20 + step / 2 + i * step));
  return ctex(c);
}
// Backlit storefront sign: dark panel, brand-colour edge, the name fitted to the width.
function fasciaTexture(name, accent, status, statusColor) {
  const c = cv(1024, 256), g = c.getContext('2d', { willReadFrequently: true });
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#22252a'); gr.addColorStop(1, '#111316');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = accent; g.fillRect(0, 0, 22, 256); g.fillRect(0, 238, 1024, 18);
  const txt = String(name || 'Coming soon');
  const room = status ? 650 : 930;
  let s = 132; g.font = `700 ${s}px ${FONT}`;
  while (g.measureText(txt).width > room && s > 40) { s -= 4; g.font = `700 ${s}px ${FONT}`; }
  g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.fillText(txt, 56, 124);
  if (status) {
    g.font = `700 46px ${FONT}`; const w = g.measureText(status).width + 48;
    g.fillStyle = statusColor; g.beginPath(); g.roundRect(1024 - w - 30, 92, w, 68, 34); g.fill();
    g.fillStyle = '#fff'; g.fillText(status, 1024 - w - 6, 128);
  }
  return ctex(c);
}

function muralTexture(b, look) {
  const c = cv(512, 512), g = c.getContext('2d', { willReadFrequently: true }); const R = rng(b.id + 'mural');
  g.fillStyle = look.primary; g.fillRect(0, 0, 512, 512);
  const cols = [look.accent, look.glow, '#ffffff', shade(look.accent, -0.4), '#111111'];
  for (let i = 0; i < 9; i++) {
    g.fillStyle = cols[i % cols.length]; g.globalAlpha = 0.85;
    if (i % 3 === 0) { g.beginPath(); g.arc(R() * 512, R() * 512, 40 + R() * 120, 0, 7); g.fill(); }
    else if (i % 3 === 1) { g.save(); g.translate(R() * 512, R() * 512); g.rotate(R() * 3); g.fillRect(-200, -20, 400, 30 + R() * 30); g.restore(); }
    else { g.beginPath(); g.moveTo(R() * 512, R() * 512); g.lineTo(R() * 512, R() * 512); g.lineTo(R() * 512, R() * 512); g.fill(); }
  }
  g.globalAlpha = 1; g.fillStyle = '#fff'; g.font = `700 64px ${FONT}`; g.textAlign = 'center';
  g.fillText(String(b.name || '').toUpperCase().slice(0, 14), 256, 470);
  return ctex(c);
}

// The rooftop billboard face: logo on the left, big text and a small line, in the owner's colours.
function roofSignTexture(rs, b, accent) {
  const W = 1024, H = 432, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const font = '"Space Grotesk", Inter, system-ui, sans-serif';
  const draw = (im) => {
    g.fillStyle = rs.bg || '#111111'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(0, 0, W, H / 2);
    let x = 56;
    if (rs.logo) {
      g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(48, 76, 280, 280, 36); g.fill();
      if (im) g.drawImage(im, 62, 90, 252, 252);
      else { g.fillStyle = accent; g.beginPath(); g.roundRect(62, 90, 252, 252, 28); g.fill(); g.fillStyle = '#ffffff'; g.font = `700 130px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(b.name || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?', 188, 222); }
      x = 372;
    }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = rs.fg || '#ffffff';
    const text = rs.text || b.name || '';
    let size = 150; g.font = `700 ${size}px ${font}`;
    while (g.measureText(text).width > W - x - 48 && size > 40) { size -= 4; g.font = `700 ${size}px ${font}`; }
    g.fillText(text, x, rs.sub || b.tagline ? 236 : 266);
    const sub = rs.sub || b.tagline || '';
    if (sub) {
      let s2 = 54; g.font = `500 ${s2}px Inter, system-ui, sans-serif`;
      while (g.measureText(sub).width > W - x - 48 && s2 > 26) { s2 -= 2; g.font = `500 ${s2}px Inter, system-ui, sans-serif`; }
      g.globalAlpha = 0.88; g.fillText(sub, x, 320); g.globalAlpha = 1;
    }
    t.needsUpdate = true;
  };
  draw(null);
  if (rs.logo && b.logo) { const im = new Image(); im.onload = () => draw(im); im.src = b.logo; }
  return t;
}

function glowMat(map, gain = 1.4, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: nightLevel * gain, roughness: 0.5, ...opts });
  m.userData.nightGain = gain; nightMats.add(m); return m;
}

// ---------- The lobby behind the glass ----------
let LOBBY_GLASS = null;
function lobbyGlass() {
  return (LOBBY_GLASS ||= Object.assign(new THREE.MeshStandardMaterial({ color: 0xa9c2d0, transparent: true, opacity: 0.22, roughness: 0.04, metalness: 0.5, envMapIntensity: 1.3, depthWrite: false }), { userData: { shared: true } }));
}
function figure(k, x, z, ry, shirt, skin, pants = '#2b3440', h = 1) {
  const c = Math.cos(ry), sn = Math.sin(ry);
  const P = (lx, lz) => ({ x: x + lx * c + lz * sn, z: z - lx * sn + lz * c });
  for (const side of [-1,1]) {
    const foot = P(side*.102,.05), arm = P(side*.245,0);
    k.cyl(.098,.069,.8*h,7,pants,{...foot,y:.49*h});
    k.box(.156,.11,.26,'#22262a',{...foot,y:.078*h,ry});
    k.cyl(.074,.051,.53*h,7,shirt,{...arm,y:1.208*h});
    k.sphere(.062,skin,{...arm,y:.91*h,sy:1.35},'matte',6,4);
  }
  k.add(profile([[.83,.18,.127],[1.1,.174,.127],[1.41,.232,.135],[1.5,.152,.112],[1.54,.04,.05]],8),
    shirt,'matte',{x,z,ry,sy:h});
  k.sphere(.124,skin,{x,z,y:1.66*h,sy:1.37},'matte',8,6);
  k.sphere(.134,skin===shirt?shirt:'#332920',{...P(0,-.022),y:1.749*h,sy:.77},'matte',8,5);
}
function buildLobby(inner, look, b, front, DEEP, R) {
  const k = new Kit();
  const w = W - 1.2, z0 = front - DEEP, zc = front - DEEP / 2, accent = look.accent;
  const SK = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524'], SH = ['#2f6bff', '#111', '#f4efe6', '#7b61ff', '#00a37a', '#e5484d', accent];
  const pick = (a) => a[Math.floor(R() * a.length)];
  k.box(w, 0.06, DEEP, look.ground === 'showroom' ? '#e9e9e9' : '#d8d2c6', { y: 0.03, z: zc });                 // floor
  k.box(w, 0.1, DEEP, '#f3f1ec', { y: GH - 0.05, z: zc });                                                       // ceiling
  for (let x = -w / 2 + 2; x < w / 2 - 1; x += 3.2) k.box(1.6, 0.03, 0.4, '#fff6e0', { x, y: GH - 0.12, z: zc }, 'glow');
  for (const s of [-1, 1]) k.box(0.2, GH, DEEP, shade(look.primary, -0.2), { x: s * (w / 2 - 0.1), y: GH / 2, z: zc });
  if (look.ground === 'cafe') {
    k.box(9, 1.05, 0.7, shade(accent, -0.35), { x: -3, y: 0.52, z: z0 + 0.6 }); k.box(9.1, 0.05, 0.8, '#efe9dd', { x: -3, y: 1.07, z: z0 + 0.6 });
    k.box(0.6, 0.45, 0.4, '#c9ccd1', { x: -5, y: 1.32, z: z0 + 0.6 }, 'metal');
    for (let i = 0; i < 5; i++) { k.cyl(0.005, 0.005, 1.2, 4, '#222', { x: -6 + i * 2, y: GH - 0.7, z: zc }, 'metal'); k.sphere(0.16, '#ffd59a', { x: -6 + i * 2, y: GH - 1.35, z: zc }, 'glow', 10, 8); }
    for (const x of [5, 9]) { k.cyl(0.4, 0.4, 0.04, 16, '#efe9dd', { x, y: 0.75, z: zc + 0.4 }); k.cyl(0.04, 0.04, 0.75, 6, '#222', { x, y: 0.37, z: zc + 0.4 }, 'metal'); }
    figure(k, -3.5, z0 + 0.1, 0, '#111', pick(SK)); figure(k, 4.4, zc + 0.9, Math.PI * 0.8, pick(SH), pick(SK)); figure(k, -1, zc + 0.6, Math.PI, pick(SH), pick(SK));
  } else if (look.ground === 'shop') {
    for (const x of [-7, -2.5, 2.5, 7]) {
      k.box(3, 0.8, 1.1, '#f1ede6', { x, y: 0.4, z: zc + 0.2 });
      for (let i = 0; i < 5; i++) k.box(0.3, 0.25 + R() * 0.2, 0.3, pick([accent, '#222', '#f4efe6', shade(accent, 0.4), '#c9a227']), { x: x - 1.1 + i * 0.55, y: 0.95, z: zc + 0.2 });
    }
    for (let x = -w / 2 + 1; x < w / 2 - 1; x += 1.2) for (let r = 0; r < 3; r++) k.box(0.9, 0.35, 0.3, pick(SH), { x, y: 0.9 + r * 0.8, z: z0 + 0.2 });
    figure(k, -4.8, zc + 1, 0.4, '#f4efe6', '#f4efe6', '#f4efe6'); figure(k, 4.8, zc + 1, -0.4, '#f4efe6', '#f4efe6', '#f4efe6'); // mannequins
    figure(k, 0.4, zc + 1.2, 2.6, pick(SH), pick(SK));
  } else if (look.ground === 'showroom') {
    k.cyl(3.2, 3.2, 0.1, 40, '#dcdcdc', { y: 0.08, z: zc + 0.3 }, 'metal');
    k.add(new THREE.TorusGeometry(3.2, 0.04, 6, 48), accent, 'glow', { y: 0.13, z: zc + 0.3, rx: Math.PI / 2 });
    figure(k, -7, zc + 0.8, 0.6, '#111', pick(SK)); figure(k, 7.5, zc, -0.8, pick(SH), pick(SK));
  } else { // glass lobby: reception, lounge, plants
    k.box(5, 1.1, 0.9, '#f5f3ee', { y: 0.55, z: z0 + 1 }); k.box(5.1, 0.05, 1, '#1d1d1d', { y: 1.12, z: z0 + 1 }, 'metal');
    k.box(5, 0.05, 0.02, accent, { y: 0.1, z: z0 + 1.46 }, 'glow');
    k.box(2.6, 0.45, 0.9, '#d9d4cc', { x: 7, y: 0.25, z: zc + 0.6 }); k.box(2.6, 0.5, 0.2, '#d9d4cc', { x: 7, y: 0.65, z: zc + 0.2 });
    for (const x of [-9.5, 4]) { k.cyl(0.32, 0.26, 0.6, 12, '#f3f1ec', { x, y: 0.3, z: zc }); k.sphere(0.6, '#3f7f40', { x, y: 1.2, z: zc }, 'leaf', 7, 5); k.sphere(0.45, '#4f8f45', { x: x + 0.2, y: 1.7, z: zc - 0.1 }, 'leaf', 7, 5); }
    figure(k, 0.6, z0 + 0.35, 0, pick(['#111', accent]), pick(SK)); figure(k, -3, zc + 0.9, 2.8, pick(SH), pick(SK)); figure(k, 6.6, zc + 0.6, Math.PI, pick(SH), pick(SK));
  }
  // glass front with mullions and a door in the middle
  for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 8) if (Math.abs(x) > 0.5) k.box(0.1, GH - 0.3, 0.14, look.trim, { x, y: (GH - 0.3) / 2, z: front }, 'metal');
  for (const s of [-1, 1]) k.box(0.12, 2.8, 0.18, look.trim, { x: s * 1.66, y: 1.4, z: front }, 'metal'); // door jambs
  k.box(w, 0.14, 0.16, look.trim, { y: 0.07, z: front }, 'metal'); k.box(w, 0.2, 0.16, look.trim, { y: GH - 0.35, z: front }, 'metal');
  k.box(3.2, 0.1, 0.16, look.trim, { y: 2.8, z: front }, 'metal');
  // the doorway in the middle (x ±1.6, up to the 2.8 m transom) is left open for the swinging doors in doors.js
  const g = k.build({ shadow: false });
  g.children.forEach((m) => { m.receiveShadow = true; });
  inner.add(g);
  if (look.ground === 'showroom') { const car = vehicleModel('sedan', accent); car.position.set(0, 0.14, zc + 0.3); car.rotation.y = Math.PI / 2 + 0.5; car.traverse((o) => { o.userData.keep = true; }); inner.add(car); }
  const gm = lobbyGlass(), side = (w - 3.2) / 2, top = GH - 0.3 - 2.8;
  for (const sx of [-1, 1]) { const g2 = new THREE.Mesh(new THREE.PlaneGeometry(side, GH - 0.3), gm); g2.position.set(sx * (1.6 + side / 2), (GH - 0.3) / 2, front + 0.02); g2.renderOrder = 1; inner.add(g2); }
  const tr = new THREE.Mesh(new THREE.PlaneGeometry(3.2, top), gm); tr.position.set(0, 2.8 + top / 2, front + 0.02); tr.renderOrder = 1; inner.add(tr);
}

function streetFront(group, look, front, recessed) {
  const k = new Kit();
  const { ground, accent } = look;
  const metal = '#27323a', oak = '#b8804f', brass = '#d5ad73', light = '#ffeac5';
  // Tinted display bays wrap the two returns and the rear service wall.
  for (let i = -3; i <= 3; i++) {
    const d = i * 3.57;
    for (const side of [-1, 1]) {
      k.box(.13,3.77,3.32,'#45606b',{x:side*(front+.055),y:2.64,z:d},'glass');
      k.box(.28,4.72,.19,metal,{x:side*(front+.12),y:2.62,z:d+1.68},'metal');
    }
    k.box(3.32,3.77,.13,'#425763',{x:d,y:2.64,z:-front-.045},'glass');
  }
  for (const side of [-1,1]) {
    k.box(.32,.19,26.9,metal,{x:side*(front+.12),y:.74},'metal');
    k.box(.25,.14,26.8,brass,{x:side*(front+.11),y:3.65},'metal');
    k.box(.23,.04,26.8,light,{x:side*(front+.115),y:4.57},'glow');
  }
  // Recessed double door, metal inlay, wall washers and a clear path from the kerb.
  if (recessed) {
    k.box(3.61,.2,.42,metal,{y:3.24,z:front+.16},'metal');
    k.box(3.17,.043,.05,light,{y:3.147,z:front+.36},'glow');
    k.box(3.32,.035,1.6,'#33414a',{y:.019,z:front+1.05});
    k.box(3.44,.038,.053,brass,{y:.02,z:front+1.89},'metal');
    for (const side of [-1,1]) {
      k.box(.19,3.2,.41,metal,{x:side*1.69,y:1.6,z:front+.16},'metal');
      k.box(.06,3.09,.07,brass,{x:side*1.63,y:1.55,z:front+.373},'metal');
      for (const offset of [-.26,0,.26]) {
        k.box(.15,GH-.44,.21,oak,{x:side*(12.57+offset),y:GH/2,z:front+.14});
      }
      k.box(.14,1.86,.157,light,{x:side*12.56,y:2.89,z:front+.235},'glow');
      k.cyl(.47,.34,.79,10,metal,{x:side*2.57,y:.4,z:front+.84});
      for (let j = -1; j <= 1; j++) {
        k.sphere(.43,j ? '#527743' : '#759647',{x:side*2.57+j*.205,y:1.19-(j ? .082 : 0),z:front+.84,sy:j ? 1.26:2,rz:-j*.38},'leaf',6,4);
      }
    }
  }
  if (ground === 'lobby') {
    k.box(11,.3,3.4,metal,{y:4.7,z:front+1.7},'metal');
    for (let i=-8; i<=8; i++) k.box(.52,.08,3.2,oak,{x:i*.631,y:4.52,z:front+1.7});
    k.box(10.85,.055,.095,light,{y:4.6,z:front+3.41},'glow');
    for (const x of [-4.42,-2.52,0,2.52,4.42]) k.cyl(.137,.137,.045,8,light,{x,y:4.468,z:front+2.3},'glow');
  } else if (ground === 'cafe') {
    // Centre aisle stays open, including the arrival point at x = 0.
    for (const x of [-9.21,-5.95,5.95,9.21]) {
      const z = front+2.89, canopy = Math.abs(x)>7 ? accent : '#fff1d8';
      k.cyl(.62,.62,.074,16,oak,{x,y:.76,z});
      k.cyl(.065,.09,.75,8,metal,{x,y:.37,z},'metal');
      k.cyl(.28,.34,.05,10,metal,{x,y:.03,z},'metal');
      for (const side of [-1,1]) {
        k.box(.47,.078,.52,oak,{x:x+side*.863,y:.478,z});
        for (const dz of [-.2,.2]) k.box(.145,.45,.048,metal,{x:x+side*.91,y:.225,z:z+dz},'metal');
        k.box(.07,.46,.52,oak,{x:x+side*1.08,y:.72,z,rz:-side*.13});
        k.cyl(.082,.062,.136,8,'#fef6de',{x:x+side*.38,y:.865,z:z+.14});
        k.cyl(.069,.069,.009,8,'#6f4124',{x:x+side*.38,y:.933,z:z+.14});
      }
      k.cyl(.034,.034,2.7,6,brass,{x,y:1.36,z},'metal');
      k.cyl(.058,1.48,.52,10,canopy,{x,y:2.55,z},'double');
      k.cyl(1.48,1.49,.117,10,canopy,{x,y:2.24,z},'double');
      k.cyl(.065,.065,.14,6,brass,{x,y:2.86,z},'metal');
    }
  } else if (ground === 'showroom') {
    k.box(W-1.6,.25,.4,accent,{y:GH-.4,z:front+.2},'glow');
  } else if (ground === 'studio') {
    for (const x of [-6,6]) k.cyl(.15,.15,.9,8,'#f2b705',{x,y:.45,z:front+1});
  }
  group.add(k.build({shadow:false}));
}

export function makeBuilding(sum, plot, screens) {
  const b = withLook(sum);
  const look = b;
  const R = rng(b.id + b.template);
  const grp = new THREE.Group();
  grp.position.set(plot.x, KERB, plot.z);
  const inner = new THREE.Group(); // local space: front faces +z
  inner.rotation.y = plot.facing > 0 ? 0 : Math.PI;
  grp.add(inner);
  const kit = new Kit(), podium = new THREE.Group();
  inner.add(podium);
  const floors = Math.max(1, b.floors | 0);
  const up = floors - 1;
  const H = GH + up * FH;
  const trim = look.trim, accent = look.accent, glow = look.glow;
  const front = W / 2 - 0.6; // front wall of the ground floor

  // night windows vary floor by floor instead of repeating the same tile all the way up
  const fMat = scatterLights(facadeMaterial(look, b.id), 0.95); nightMats.add(fMat); fMat.userData.nightGain = 1.3;
  const mats = [fMat, roofMat()];
  const vol = (w, d, y0, h, x = 0, z = 0, m = mats) => {
    const mesh = new THREE.Mesh(facadeBox(w, h, d, TILE_W, TILE_H, y0 - GH), m);
    mesh.position.set(x, y0 + h / 2, z); inner.add(mesh);
    return { w, d, y: y0 + h, x, z };
  };
  const parapet = (t, color = shade(look.primary, -0.25), hgt = 0.9) => {
    kit.box(t.w + 0.3, hgt, 0.35, color, { x: t.x, y: t.y + hgt / 2, z: t.z + t.d / 2 });
    kit.box(t.w + 0.3, hgt, 0.35, color, { x: t.x, y: t.y + hgt / 2, z: t.z - t.d / 2 });
    kit.box(0.35, hgt, t.d, color, { x: t.x + t.w / 2, y: t.y + hgt / 2, z: t.z });
    kit.box(0.35, hgt, t.d, color, { x: t.x - t.w / 2, y: t.y + hgt / 2, z: t.z });
  };
  const cornice = (t, color, out = 0.8, hgt = 0.7) => kit.box(t.w + out * 2, hgt, t.d + out * 2, color, { x: t.x, y: t.y - hgt / 2, z: t.z });

  // ---------- Ground floor ----------
  const gSide = new THREE.MeshStandardMaterial({ color: shade(look.primary, -0.15), roughness: 0.85 });
  const recessed = look.ground !== 'studio';
  const DEEP = 3.6; // a real lobby you can see into, behind a glass front
  let gBox;
  if (recessed) {
    const lw = lobbyWallTexture(look, b.name || b.id);
    const back = new THREE.MeshStandardMaterial({ map: lw.map, emissiveMap: lw.emissiveMap, emissive: 0xffffff, roughness: 0.7 });
    back.userData.nightBase = 0.15; back.userData.nightGain = 0.9; nightMats.add(back);
    gBox = new THREE.Mesh(new THREE.BoxGeometry(W - 1.2, GH, W - 1.2 - DEEP), [gSide, gSide, roofMat(), gSide, back, gSide]);
    gBox.position.set(0, GH / 2, -DEEP / 2); inner.add(gBox);
    buildLobby(podium, look, b, front, DEEP, R);
  } else {
    const gt = groundTexture(look, W, b.name || b.id);
    const gFront = new THREE.MeshStandardMaterial({ map: gt.map, emissiveMap: gt.emissiveMap, emissive: 0xffffff, emissiveIntensity: nightLevel, roughnessMap: gt.rmMap, metalnessMap: gt.rmMap, roughness: 1, metalness: 1 });
    nightMats.add(gFront);
    gBox = new THREE.Mesh(new THREE.BoxGeometry(W - 1.2, GH, W - 1.2), [gSide, gSide, roofMat(), gSide, gFront, gSide]);
    gBox.position.y = GH / 2; inner.add(gBox);
  }
  let top = { w: W - 1.2, d: W - 1.2, y: GH, x: 0, z: 0 };
  kit.box(W - 0.4, 0.5, W - 0.4, trim, { y: GH + 0.2 }); // slab edge between shop floor and offices

  // ---------- Massing by style ----------
  const style = b.template;
  let flatRoof = true;
  let screenAt = null; // {x, y, z, w, h, ry}
  if (up > 0) {
    if (style === 'glass') {
      const crown = up >= 5 ? 2 : 0;
      vol(W - 1, W - 1, GH, (up - crown) * FH);
      top = { w: W - 1, d: W - 1, y: GH + (up - crown) * FH, x: 0, z: 0 };
      if (crown) { parapet(top, trim, 0.4); top = vol(W - 6, W - 6, top.y, crown * FH); }
      for (const s of [-1, 1]) kit.box(0.5, H - GH, 0.8, accent, { x: s * (W / 2 - 0.6), y: GH + (H - GH) / 2, z: W / 2 - 0.2 }, 'metal');
    } else if (style === 'spire') {
      const r = 13.4;
      const pm = new THREE.Mesh(facadePrism(r, up * FH, 8, TILE_W, TILE_H, 0, 0.86), mats); pm.position.y = GH + (up * FH) / 2; inner.add(pm);
      for (let f = 3; f <= up; f += 3) {
        const rr = r * (1 - 0.14 * (f / up)) + 0.12;
        kit.add(new THREE.CylinderGeometry(rr, rr, 0.22, 8, 1, true, Math.PI / 8), accent, 'glow', { y: GH + f * FH });
      }
      const rt = r * 0.86;
      kit.add(new THREE.ConeGeometry(rt * 0.95, 8, 8, 1, false, Math.PI / 8), shade(look.primary, -0.4), 'glass', { y: H + 4 });
      kit.cyl(0.12, 0.25, 10, 6, '#c9ced3', { y: H + 13 }, 'metal');
      kit.sphere(0.4, '#ff3b30', { y: H + 18 }, 'glow');
      flatRoof = false;
      top = { w: rt * 1.5, d: rt * 1.5, y: H, x: 0, z: 0 };
      screenAt = { x: 0, y: GH + 7.2, z: 12.75 - 0.5, w: 8.4, h: 4.2 };
    } else if (style === 'bank') {
      const pod = Math.min(2, up);
      top = vol(W, W - 2, GH, pod * FH, 0, -1);
      cornice({ ...top }, shade(look.primary, 0.1), 0.6, 0.9);
      // colonnade
      const ch = GH + pod * FH - 1.2;
      for (let c = 0; c < 6; c++) {
        const x = -W / 2 + 2.6 + c * ((W - 5.2) / 5);
        kit.cyl(0.55, 0.65, ch, 14, shade(look.primary, 0.12), { x, y: ch / 2, z: W / 2 + 1.0 });
        kit.box(1.6, 0.4, 1.6, shade(look.primary, 0.05), { x, y: 0.2, z: W / 2 + 1.0 });
        kit.box(1.6, 0.5, 1.6, shade(look.primary, 0.05), { x, y: ch + 0.25, z: W / 2 + 1.0 });
      }
      kit.box(W + 0.6, 1.2, 3.2, shade(look.primary, 0.08), { y: ch + 1.1, z: W / 2 });
      kit.box(W - 2, 0.2, 3.6, shade(look.primary, -0.05), { y: 0.1, z: W / 2 + 0.6 });
      if (up > pod) {
        const towerMat = scatterLights(facadeMaterial({ ...look, facade: 'glass', windows: 'curtain', primary: shade(look.accent, -0.1) }, b.id + 't'), 0.95);
        nightMats.add(towerMat); towerMat.userData.nightGain = 1.3;
        parapet(top, shade(look.primary, -0.1), 0.5);
        top = vol(W - 9, W - 9, GH + pod * FH, (up - pod) * FH, 0, -2, [towerMat, roofMat()]);
      }
      screenAt = up > pod ? { x: 0, y: GH + pod * FH + 5, z: top.z + top.d / 2 + 0.2, w: 10, h: 5 } : null;
    } else if (style === 'neo') {
      const chunks = up <= 2 ? [up] : up <= 5 ? [Math.ceil(up / 2), Math.floor(up / 2)] : [Math.ceil(up / 3), Math.ceil(up / 3), up - 2 * Math.ceil(up / 3)];
      let y = GH;
      chunks.forEach((n, i) => {
        if (n <= 0) return;
        const w = i === 0 ? W - 1 : W - 7, d = i === 0 ? W - 1 : W - 5;
        const x = i === 0 ? 0 : (i % 2 ? -3 : 3), z = i === 0 ? 0 : (i % 2 ? -2 : 1);
        if (i > 0) { // roof terrace with glass balustrade and planters on the step
          kit.box(top.w, 1.1, 0.06, '#a9c6d6', { x: top.x, y: y + 0.55, z: top.z + top.d / 2 - 0.1 }, 'glass');
          for (let k = 0; k < 4; k++) kit.box(1.2, 0.6, 1.2, '#5a8f4f', { x: top.x - top.w / 2 + 2 + k * (top.w - 4) / 3, y: y + 0.3, z: top.z + top.d / 2 - 1.2 }, 'leaf');
          kit.box(top.w + 0.4, 0.5, top.d + 0.4, accent, { x: top.x, y: y - 0.1, z: top.z });
        }
        top = vol(w, d, y, n * FH, x, z);
        y += n * FH;
      });
    } else if (style === 'cube') {
      top = vol(W - 1, W - 1, GH, up * FH);
      kit.box(1.4, up * FH + 1.5, 0.5, accent, { x: W / 2 - 5, y: GH + (up * FH) / 2 + 0.75, z: W / 2 - 0.2 });
      kit.box(W - 0.6, 0.6, W - 0.6, accent, { y: H - 0.3 });
    } else if (style === 'brick') {
      top = vol(W - 1, W - 1, GH, up * FH);
      cornice({ ...top, y: H + 0.4 }, trim, 0.7, 1.1);
      for (let f = 3; f < up; f += 3) kit.box(W - 0.4, 0.3, W - 0.4, shade(look.primary, -0.25), { y: GH + f * FH });
      // fire escape on the side wall
      const fx = W / 2 - 0.3;
      for (let f = 1; f <= up; f++) {
        const y = GH + (f - 1) * FH + 0.4;
        kit.box(1.3, 0.1, 7, '#2b2d30', { x: fx + 0.65, y, z: 2 }, 'metal');
        kit.box(0.05, 1, 7, '#2b2d30', { x: fx + 1.3, y: y + 0.5, z: 2 }, 'metal');
        if (f < up) kit.box(0.9, 0.08, 5.6, '#2b2d30', { x: fx + 0.65, y: y + FH / 2, z: 2, rx: f % 2 ? 0.66 : -0.66 }, 'metal');
      }
    } else if (style === 'stone') {
      top = vol(W - 1, W - 1, GH, up * FH);
      cornice({ ...top, y: H + 0.3 }, shade(look.primary, 0.12), 0.8, 1.0);
      for (const s of [-1, 1]) for (const t of [-1, 1]) kit.box(1.4, H, 1.4, shade(look.primary, 0.08), { x: s * (W / 2 - 0.4), y: H / 2, z: t * (W / 2 - 0.4) });
      // mansard roof in weathered copper
      kit.add(new THREE.CylinderGeometry((W - 6) / Math.SQRT2, (W - 0.5) / Math.SQRT2, 4, 4, 1), '#5f8f7e', 'metal', { y: H + 2.3, ry: Math.PI / 4 });
      for (let k = 0; k < 4; k++) kit.box(1.6, 1.6, 1.2, '#e9e4d8', { x: -9 + k * 6, y: H + 2.2, z: W / 2 - 2.3 }); // dormers
      top = { w: W - 7, d: W - 7, y: H + 4.3, x: 0, z: 0 };
      flatRoof = b.roof !== 'none';
    } else if (style === 'retro') {
      top = vol(W - 1, W - 1, GH, up * FH);
      for (let f = 1; f <= up; f++) kit.box(W - 0.2, 0.3, W - 0.2, shade(look.primary, -0.12), { y: GH + f * FH - 0.15 });
    } else if (style === 'arcade') {
      top = vol(W - 1, W - 1, GH, up * FH);
      for (const s of [-1, 1]) for (const t of [-1, 1]) kit.box(0.3, H - GH, 0.3, accent, { x: s * (W / 2 - 0.45), y: GH + (H - GH) / 2, z: t * (W / 2 - 0.45) }, 'glow');
      for (let f = 1; f <= up; f++) kit.box(W - 0.8, 0.15, 0.15, f % 2 ? accent : glow, { y: GH + f * FH - 0.1, z: W / 2 - 0.42 }, 'glow');
      kit.box(W - 0.8, 0.2, 0.2, accent, { y: GH + 0.1, z: W / 2 - 0.42 }, 'glow');
      const sh = Math.min(up * FH - 5, 13);
      if (sh >= 4) { const sw = Math.min(W - 4, sh * 2); screenAt = { x: 0, y: GH + 4.4 + sw / 4, z: W / 2 - 0.25, w: sw, h: sw / 2 }; }
    } else if (style === 'studio') {
      const tower = up > 2;
      if (tower) top = vol(W / 2 - 0.5, W - 1, GH, up * FH, -W / 4, 0);
      // saw-tooth north-light roof over the studio hall
      const sx = tower ? W / 4 : 0, sw = tower ? W / 2 - 1 : W - 1.2;
      const baseY = tower ? GH : GH + (up > 0 ? up * FH : 0);
      if (!tower && up > 0) vol(W - 1.2, W - 1.2, GH, up * FH);
      const teeth = 4, td = (W - 1.2) / teeth;
      for (let k = 0; k < teeth; k++) {
        const z0 = -W / 2 + 0.6 + k * td;
        const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(td, 0), new THREE.Vector2(td, 3)]);
        kit.add(new THREE.ExtrudeGeometry(tri, { depth: sw, bevelEnabled: false }), shade(look.primary, -0.2), 'matte', { x: sx + sw / 2, y: baseY, z: z0, ry: -Math.PI / 2 });
        kit.box(sw, 3, 0.08, '#8fb0c4', { x: sx, y: baseY + 1.5, z: z0 + td - 0.05 }, 'glass');
      }
      if (!tower) { flatRoof = false; top = { w: W - 1.2, d: W - 1.2, y: baseY + 3, x: 0, z: 0 }; }
      // the mural wall
      const mh = (tower ? GH : Math.min(H, 16)) - 1;
      const mural = new THREE.Mesh(new THREE.PlaneGeometry(W - 4, mh), new THREE.MeshStandardMaterial({ map: muralTexture(b, look), roughness: 0.9 }));
      mural.position.set(W / 2 - 0.55, mh / 2 + 0.4, 0); mural.rotation.y = Math.PI / 2; inner.add(mural);
    } else if (style === 'eco') {
      top = vol(W - 4, W - 4, GH, up * FH);
      for (let f = 1; f <= up; f++) {
        const y = GH + f * FH - 0.2;
        kit.box(W + 0.6, 0.35, W + 0.6, '#d8cfc0', { y });
        for (const s of [-1, 1]) {
          kit.box(W + 0.4, 0.7, 0.8, '#5a8f4f', { y: y + 0.5, z: s * (W / 2 - 0.1) }, 'leaf');
          kit.box(0.8, 0.7, W - 1, '#5a8f4f', { x: s * (W / 2 - 0.1), y: y + 0.5 }, 'leaf');
        }
        for (let k = 0; k < 3; k++) if (R() < 0.7) kit.sphere(0.9 + R() * 0.5, shade('#4f8f45', (R() - 0.5) * 0.3), { x: -W / 2 + 3 + k * 11, y: y + 1.6, z: W / 2 }, 'leaf', 7, 5);
        for (let k = -3; k <= 3; k++) kit.box(0.25, FH - 0.4, 0.4, shade(look.primary, -0.3), { x: k * 4, y: y - FH / 2 + 0.2, z: W / 2 - 1.8 });
      }
    }
  } else if (style === 'studio' || style === 'retro' || style === 'arcade') {
    // single-storey: a strong parapet keeps it looking finished
    kit.box(W - 0.4, 1.4, 0.5, style === 'arcade' ? '#16181b' : shade(look.primary, -0.2), { y: GH + 0.7, z: W / 2 - 0.5 });
  }
  if (style === 'retro' || style === 'arcade' || look.ground === 'shop' || look.ground === 'cafe') {
    // awning in the brand colour
    const aw = W - 4;
    kit.box(aw, 0.12, 2.8, accent, { y: GH - 1.4, z: front + 1.25, rx: 0.28 });
    for (let k = 0; k < 10; k++) kit.box(aw / 10 - 0.05, 0.4, 0.05, k % 2 ? accent : '#f4efe6', { x: -aw / 2 + (k + 0.5) * (aw / 10), y: GH - 2.0, z: front + 2.6 });
  }
  if (flatRoof && up > 0 && style !== 'stone') parapet(top);
  if (up === 0) parapet({ w: W - 1.2, d: W - 1.2, y: GH, x: 0, z: 0 });

  // The entry court is a separate batch, culled from the flight view.
  streetFront(podium, look, front, recessed);

  // ---------- Sign ----------
  const st = STATUSES[b.status] || STATUSES.open;
  if (b.sign === 'crown' && up > 0) {
    const t = crownLetters(b.name, look.glow === '#ffd98a' ? '#ffffff' : look.glow);
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false });
    m.color.setScalar(0.9); m.userData.basicGlow = true; nightMats.add(m);
    const sw = Math.min(W - 2, top.w + 2);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 0.156), m);
    sign.position.set(top.x, top.y + 0.9 + sw * 0.078, top.z + top.d / 2 - 0.5); inner.add(sign);
    kit.box(sw * 0.9, 0.2, 0.2, '#2d3135', { x: top.x, y: top.y + 0.9, z: top.z + top.d / 2 - 0.7 }, 'metal');
    for (const s of [-1, 1]) kit.box(0.15, sw * 0.156, 0.15, '#2d3135', { x: top.x + s * sw * 0.35, y: top.y + 0.9 + sw * 0.078, z: top.z + top.d / 2 - 0.8 }, 'metal');
  }
  if (b.sign === 'blade') {
    const t = bladeTexture(b.name, accent, look.glow === '#ffd98a' ? '#ffe7b8' : look.glow);
    const m = glowMat(t, 1.6);
    const bh = Math.min(8, Math.max(4, H - 3));
    for (const s of [1, -1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.5, bh), m);
      p.position.set(W / 2 - 1.6, 4 + bh / 2, front + 1.8); p.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; p.position.x += s * 0.16; inner.add(p);
    }
    kit.box(0.3, bh + 0.4, 1.7, '#16181b', { x: W / 2 - 1.6, y: 4 + bh / 2, z: front + 1.8 }, 'metal');
    kit.box(0.2, 0.2, 2, '#2d3135', { x: W / 2 - 1.6, y: 4 + bh - 0.4, z: front + 1 }, 'metal');
  }
  // the fascia sign (always present above the entrance, so the name is readable from the street)
  const big = b.sign === 'fascia';
  const fasciaMat = glowMat(fasciaTexture(b.name, accent, b.status !== 'open' ? st.label : '', st.color), 1.1);
  const fw = big ? 13 : 8, fh = fw / 4;
  const fascia = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), fasciaMat);
  const retail = look.ground === 'shop' || look.ground === 'cafe' || style === 'retro' || style === 'arcade';
  const fy = look.ground === 'lobby' ? 4.9 + fh / 2 : retail ? GH + 0.2 + fh / 2 : GH - 0.3 - fh / 2;
  fascia.position.set(0, fy, W / 2 + 0.25);
  inner.add(fascia);
  kit.box(fw + 0.3, fh + 0.3, 0.3, '#16181b', { x: 0, y: fy, z: W / 2 + 0.08 }, 'metal');

  // ---------- Logo ----------
  const logoTex = logoTexture(b.logo, b.name, accent);
  if (b.roof === 'logo') {
    const lm = glowMat(logoTex, 0.8);
    const side = kit; side.box(0.5, 2.4, 0.5, '#2d3135', { x: top.x, y: top.y + 1.2, z: top.z }, 'metal');
    const cube = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 8), [lm, lm, new THREE.MeshStandardMaterial({ color: 0x222222 }), new THREE.MeshStandardMaterial({ color: 0x222222 }), lm, lm]);
    cube.position.set(top.x, top.y + 6.4, top.z); inner.add(cube);
  } else if (up >= 1 && style !== 'arcade') {
    const lg = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshStandardMaterial({ map: logoTex, roughness: 0.6 }));
    if (style === 'spire') lg.position.set(0, H - 3.5, 13.4 * 0.86 * Math.cos(Math.PI / 8) + 0.6);
    else lg.position.set(top.x + top.w / 2 - 3.2, Math.max(GH + 3, H - 3.4), top.z + top.d / 2 + 0.08);
    inner.add(lg);
  }

  // ---------- LED screen ----------
  let screenMesh = null;
  if (look.screen !== 'off' && screens) {
    let s = screenAt;
    if (!s) {
      if (up >= 3 && style !== 'studio') s = { x: -top.w / 2 + 6.6 + top.x, y: GH + 4.6 + 2.5, z: top.z + top.d / 2 + 0.25, w: 10, h: 5 };
      else s = { x: top.x, y: top.y + 5.2, z: top.z, w: 11, h: 5.5, roof: true };
    }
    const m = screens.material(b);
    screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), m);
    screenMesh.position.set(s.x, s.y, s.z + 0.12); inner.add(screenMesh);
    kit.box(s.w + 0.5, s.h + 0.5, 0.3, '#121417', { x: s.x, y: s.y, z: s.z - 0.06 }, 'metal');
    if (s.roof) {
      for (const o of [-s.w / 3, s.w / 3]) kit.box(0.35, s.y - s.h / 2 - top.y + 0.2, 0.35, '#2d3135', { x: s.x + o, y: (s.y - s.h / 2 + top.y) / 2, z: s.z - 0.5 }, 'metal');
      const back = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), m); back.position.set(s.x, s.y, s.z - 0.24); back.rotation.y = Math.PI; inner.add(back);
    }
  }

  // ---------- Roof ----------
  let extra = 0;
  const signOn = b.roofSign && b.roofSign.on;
  if (flatRoof && !(screenMesh && screenAt == null && up < 2)) {
    const ty = top.y, tw = top.w, td = top.d, tx = top.x, tz = top.z;
    const roof = b.roof;
    if (roof === 'garden') {
      kit.box(tw - 1.4, 0.5, td - 1.4, '#5f8f4a', { x: tx, y: ty + 0.25, z: tz }, 'leaf');
      for (let k = 0; k < 7; k++) kit.sphere(0.8 + R() * 1.2, shade('#4f8f45', (R() - 0.5) * 0.3), { x: tx + (R() - 0.5) * (tw - 4), y: ty + 1.3, z: tz + (R() - 0.5) * (td - 4) }, 'leaf', 7, 5);
      kit.box(6, 0.15, 4, '#8a5a3b', { x: tx, y: ty + 2.8, z: tz }); for (const s of [-1, 1]) for (const t of [-1, 1]) kit.box(0.15, 2.8, 0.15, '#8a5a3b', { x: tx + s * 2.9, y: ty + 1.4, z: tz + t * 1.9 });
      extra = 3;
    } else if (roof === 'helipad') {
      const r = Math.min(tw, td) / 2 - 1;
      kit.cyl(r, r, 0.4, 32, '#2b2d30', { x: tx, y: ty + 0.9, z: tz });
      for (let a = 0; a < 12; a++) kit.box(0.25, 0.15, 0.25, '#7ee1a6', { x: tx + Math.cos(a / 12 * 6.283) * (r - 0.3), y: ty + 1.15, z: tz + Math.sin(a / 12 * 6.283) * (r - 0.3) }, 'glow');
      const hm = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.3, r * 1.3), new THREE.MeshBasicMaterial({ map: labelTexture('H', 'rgba(0,0,0,0)', '#ffffff', 128, 128, 100), transparent: true }));
      hm.rotation.x = -Math.PI / 2; hm.position.set(tx, ty + 1.12, tz); inner.add(hm);
      for (let k = 0; k < 4; k++) kit.box(0.6, 1.1, 0.6, '#9aa0a6', { x: tx + (k < 2 ? -1 : 1) * r * 0.6, y: ty + 0.55, z: tz + (k % 2 ? -1 : 1) * r * 0.6 }, 'metal');
      extra = 2;
    } else if (roof === 'antenna') {
      kit.cyl(0.25, 0.5, 16, 6, '#c9ced3', { x: tx, y: ty + 8, z: tz }, 'metal');
      for (let k = 1; k < 4; k++) kit.box(1.8 - k * 0.3, 0.12, 0.12, '#c9ced3', { x: tx, y: ty + k * 4, z: tz }, 'metal');
      kit.add(new THREE.SphereGeometry(1.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#e9ecef', 'matte', { x: tx + 4, y: ty + 2.4, z: tz + 3, rx: -1.0 });
      kit.cyl(0.1, 0.1, 2, 6, '#9aa0a6', { x: tx + 4, y: ty + 1, z: tz + 3 }, 'metal');
      kit.sphere(0.45, '#ff3b30', { x: tx, y: ty + 16.4, z: tz }, 'glow');
      extra = 16;
    } else if (roof === 'solar') {
      for (let r = 0; r < Math.floor((td - 3) / 3.2); r++) for (let c = 0; c < Math.floor((tw - 3) / 4.4); c++) {
        const x = tx - tw / 2 + 2.6 + c * 4.4, z = tz - td / 2 + 2.6 + r * 3.2;
        kit.box(4, 0.08, 2.2, '#1d2b4a', { x, y: ty + 1.1, z, rx: -0.45 }, 'glass');
        kit.box(0.1, 0.9, 0.1, '#9aa0a6', { x, y: ty + 0.5, z: z - 0.6 }, 'metal');
      }
      extra = 2;
    } else if (roof === 'watertower') {
      const x = tx - tw / 4, z = tz - td / 4;
      for (const s of [-1, 1]) for (const t of [-1, 1]) kit.box(0.25, 4, 0.25, '#3a3d41', { x: x + s * 1.6, y: ty + 2, z: z + t * 1.6 }, 'metal');
      kit.cyl(2.6, 2.6, 4.2, 18, '#8a6244', { x, y: ty + 6.1, z });
      for (let k = 0; k < 3; k++) kit.cyl(2.65, 2.65, 0.12, 18, '#2d3135', { x, y: ty + 4.6 + k * 1.4, z }, 'metal');
      kit.add(new THREE.ConeGeometry(2.9, 1.8, 18), '#4a4d52', 'metal', { x, y: ty + 9.1, z });
      extra = 10;
    } else if (roof === 'spire') {
      kit.box(Math.min(tw, td) * 0.3, 2, Math.min(tw, td) * 0.3, shade(look.primary, -0.2), { x: tx, y: ty + 1, z: tz });
      kit.add(new THREE.ConeGeometry(Math.min(tw, td) * 0.09, 15, 8), '#c9ced3', 'metal', { x: tx, y: ty + 9.5, z: tz });
      kit.sphere(0.35, '#ff3b30', { x: tx, y: ty + 17.2, z: tz }, 'glow');
      extra = 20;
    } else if (roof !== 'logo') { // plant room + HVAC
      kit.box(tw * 0.4, 3, td * 0.35, shade(look.primary, -0.18), { x: tx - tw * 0.18, y: ty + 1.5, z: tz - td * 0.2 });
      for (let k = 0; k < 3; k++) {
        const x = tx + tw * 0.15 + (k % 2) * 3.2, z = tz + (k - 1) * 3.4;
        kit.box(2.6, 1.4, 2.6, '#b8bcc0', { x, y: ty + 0.7, z }, 'metal');
        kit.cyl(0.9, 0.9, 0.1, 12, '#3a3d41', { x, y: ty + 1.45, z }, 'metal');
      }
      kit.cyl(0.25, 0.25, 2.2, 6, '#9aa0a6', { x: tx - tw * 0.35, y: ty + 1.1, z: tz + td * 0.3 }, 'metal');
      extra = 3;
    } else extra = 10;
  }

  // ---------- Rooftop billboard (the owner's own, New York style) ----------
  if (signOn) {
    const rs = b.roofSign;
    const bw = Math.max(9, Math.min(18, top.w - 1)), bh = bw * (432 / 1024);
    const legs = b.roof === 'watertower' ? 11 : b.roof === 'antenna' || b.roof === 'spire' ? 5 : 4.2;
    const by = top.y + legs + bh / 2, bz = top.z - top.d / 2 + 1.6;
    const sm = glowMat(roofSignTexture(rs, b, accent), 0.9);
    for (const s of [1, -1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), sm);
      p.position.set(top.x, by, bz + s * 0.2); p.rotation.y = s > 0 ? 0 : Math.PI; inner.add(p);
    }
    kit.box(bw + 0.4, bh + 0.4, 0.3, '#1b1d20', { x: top.x, y: by, z: bz }, 'metal');
    // steel frame: legs, cross braces and a catwalk with lamps that light the face at night
    for (const o of [-0.4, 0, 0.4]) {
      kit.box(0.3, legs + 0.2, 0.3, '#3a3d41', { x: top.x + o * bw, y: top.y + legs / 2, z: bz - 0.6 }, 'metal');
      kit.box(0.3, legs + 0.2, 0.3, '#3a3d41', { x: top.x + o * bw, y: top.y + legs / 2, z: bz + 0.6 }, 'metal');
    }
    kit.box(bw, 0.18, 0.18, '#3a3d41', { x: top.x, y: top.y + legs * 0.5, z: bz + 0.6 }, 'metal');
    kit.box(bw + 0.8, 0.12, 1.4, '#4a4d52', { x: top.x, y: top.y + legs - 0.1, z: bz + 0.9 }, 'metal');
    for (let k = 0; k < 4; k++) {
      const x = top.x - bw / 2 + bw * (k + 0.5) / 4;
      kit.box(0.08, 0.08, 1.4, '#2d3135', { x, y: top.y + legs + 0.1, z: bz + 1.2 }, 'metal');
      kit.box(0.5, 0.18, 0.35, '#fff3d6', { x, y: top.y + legs + 0.1, z: bz + 1.9 }, 'glow');
    }
    extra = Math.max(extra, legs + bh);
  }

  // ---------- Status board, celebrations, crown, featured ----------
  if (['forsale', 'hiring', 'raising', 'acquiring', 'dormant'].includes(b.status)) {
    const bt = labelTexture(b.status === 'dormant' ? 'Inactive · may be released' : st.label, st.color, '#fff', 256, 64, 30);
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.95), new THREE.MeshStandardMaterial({ map: bt }));
    bd.position.set(-W / 2 + 4.5, 1.6, front + 2.6); inner.add(bd);
    kit.box(3.8, 2.2, 0.1, '#2d3135', { x: -W / 2 + 4.5, y: 1.1, z: front + 2.54 }, 'metal');
  }
  const anim = [];
  if (b.opening) {
    for (const x of [-5.5, 5.5]) {
      const bal = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), new THREE.MeshStandardMaterial({ color: x < 0 ? 0xe5484d : 0xf2b705, roughness: 0.3 }));
      bal.position.set(x, 4.6, front + 2.6); inner.add(bal); anim.push({ o: bal, base: 4.6, amp: 0.25 });
    }
    kit.box(11, 0.12, 0.04, '#e5484d', { y: 1.2, z: front + 2.4 });
    for (const x of [-5.5, 5.5]) kit.box(0.08, 1.3, 0.08, '#c9a227', { x, y: 0.65, z: front + 2.4 }, 'metal');
  }
  if (b.crown) {
    const cr = new THREE.Group();
    const gm = new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 0.9, roughness: 0.25, emissive: 0x5a4710, emissiveIntensity: 0.6 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.4, 10, 30), gm); ring.rotation.x = Math.PI / 2; cr.add(ring);
    for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.9, 8), gm); const a = (k / 5) * Math.PI * 2; sp.position.set(Math.cos(a) * 2.2, 0.95, Math.sin(a) * 2.2); cr.add(sp); }
    cr.position.set(top.x, top.y + extra + 5, top.z); inner.add(cr); anim.push({ o: cr, spin: 0.8, base: cr.position.y, amp: 0.3 });
  }
  if (b.featured) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 5, 160, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xb8f5d0, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(top.x, top.y + 80, top.z); inner.add(beam);
  }

  inner.add(kit.build());

  // Floating name label (fades with distance; see main.js)
  const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture((b.verified ? '✓ ' : '') + b.name), transparent: true, depthWrite: false }));
  lbl.scale.set(12, 3, 1); lbl.position.set(0, top.y + extra + (b.crown ? 10 : 5), 0); grp.add(lbl);

  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.pick = { type: 'building', id: b.id }; pickables.push(o); } });
  if (screenMesh) screenMesh.castShadow = false;
  grp.userData = { id: b.id, podium, label: lbl, anim, height: Math.max(H, top.y) + extra, doorZ: front, solidFront: !recessed };
  return grp;
}

const KIT_SET = new Set(Object.values(KIT_MATS));
export function disposeBuilding(grp) {
  grp.traverse((o) => {
    if (o.isMesh || o.isSprite) {
      const i = pickables.indexOf(o); if (i >= 0) pickables.splice(i, 1);
      if (o.userData.keep) return;
      o.geometry?.dispose();
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m || KIT_SET.has(m) || m.userData.shared) continue;
        nightMats.delete(m);
        for (const k of ['map', 'emissiveMap', 'roughnessMap']) if (m[k] && !m[k].userData.shared) m[k].dispose();
        m.dispose();
      }
    }
  });
}
