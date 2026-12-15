// Inside an HQ. You walk in with your own avatar: real materials (stone, wood, concrete, brick),
// a glass front with the street outside, ceiling light panels, an elevator to other floors,
// staff at work and visitors browsing. The furniture follows the business type, so a café feels
// like a café, a fashion brand like a store, a gaming studio like an arcade, an EV brand like a
// showroom with a car on a turntable. Every product stands on a lit plinth with "View & buy".
import * as THREE from 'three';
import { surfaces } from './surfaces.js';
import { architecturalLighting, floorFinish, column, woodPanels, planter, displayCase, upholstered } from './fitout.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Kit, KIT_MATS, rng, shade } from './geo.js';
import { productCardTexture, logoTexture } from './textures.js';
import { makeAvatar, setPose, animateAvatar } from './avatar.js';
import { vehicleModel } from './vehicles.js';
import { withLook } from '../../../shared/config.js';

export const ROOM = { W: 26, D: 26 };
const W = ROOM.W, D = ROOM.D;

// One neutral studio environment for reflections on polished floors, glass and metal.
let roomEnv = null;
function envFor(renderer) {
  if (!roomEnv) { const pm = new THREE.PMREMGenerator(renderer); roomEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
  return roomEnv;
}

// ---------- Canvas textures ----------
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (rx !== 1 || ry !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  return t;
}
function noise(g, w, h, n, a, dark = true) {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${dark ? '0,0,0' : '255,255,255'},${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
}
function fitText(g, text, max) { let t = String(text || ''); while (g.measureText(t).width > max && t.length > 3) t = t.slice(0, -2) + '…'; return t; }
function wrap(g, text, x, y, max, lh, lines) {
  const words = String(text || '').split(/\s+/); let line = '', n = 0;
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > max && line) { g.fillText(line, x, y + n * lh); line = w; if (++n >= lines - 1) { g.fillText(fitText(g, words.slice(words.indexOf(w)).join(' '), max), x, y + n * lh); return; } }
    else line = t;
  }
  if (line) g.fillText(line, x, y + n * lh);
}

// Floors. Each texture covers 4 x 4 metres.
function floorTex(kind) {
  const S = 1024, c = cv(S, S), g = c.getContext('2d', { willReadFrequently: true });
  if (kind === 'marble' && surfaces.stone) {
    g.drawImage(surfaces.stone,0,0,S,S);
    g.fillStyle = '#d5e0eb40'; g.fillRect(0,0,S,S);
    return tex(c, 6, 6);
  } else if (kind === 'wood' && surfaces.parquet) {
    g.drawImage(surfaces.parquet,0,0,S,S);
    return tex(c, 5, 5);
  } else if (kind === 'concrete') {
    g.fillStyle = '#b9b7b2'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.05})`; g.beginPath(); g.arc(Math.random() * S, Math.random() * S, 40 + Math.random() * 160, 0, 7); g.fill(); }
    noise(g, S, S, 9000, 0.12);
    g.strokeStyle = 'rgba(60,60,60,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(S / 2, 0); g.lineTo(S / 2, S); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.stroke();
  } else if (kind === 'terrazzo') {
    g.fillStyle = '#efede8'; g.fillRect(0, 0, S, S);
    const cols = ['#9a9a94', '#c9b79c', '#6f7a80', '#d8d2c6', '#a48d72'];
    for (let i = 0; i < 2600; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); const x = Math.random() * S, y = Math.random() * S, r = 1.5 + Math.random() * 5; g.ellipse(x, y, r, r * (0.5 + Math.random() * 0.5), Math.random() * 3, 0, 7); g.fill(); }
  } else if (kind === 'dark') {
    g.fillStyle = '#1d1d23'; g.fillRect(0, 0, S, S); noise(g, S, S, 6000, 0.12, false);
    g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 256, 0); g.lineTo(i * 256, S); g.moveTo(0, i * 256); g.lineTo(S, i * 256); g.stroke(); }
  } else { // carpet tiles
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      g.fillStyle = `hsl(215,8%,${30 + ((i + j) % 2) * 4 + Math.random() * 2}%)`; g.fillRect(i * 128, j * 128, 128, 128);
      g.strokeStyle = 'rgba(255,255,255,0.05)';
      for (let k = 0; k < 12; k++) { g.beginPath(); if ((i + j) % 2) { g.moveTo(i * 128 + k * 11, j * 128); g.lineTo(i * 128 + k * 11, j * 128 + 128); } else { g.moveTo(i * 128, j * 128 + k * 11); g.lineTo(i * 128 + 128, j * 128 + k * 11); } g.stroke(); }
    }
    noise(g, S, S, 12000, 0.15);
  }
  return tex(c, W / 4, D / 4);
}

function wallTex(kind, color, w, h) {
  const S = 512, c = cv(S, S), g = c.getContext('2d', { willReadFrequently: true });
  if (kind === 'brick') {
    g.fillStyle = '#8b8378'; g.fillRect(0, 0, S, S);
    const bh = S / 16, bw = S / 4;
    for (let r = 0; r < 16; r++) for (let k = -1; k < 5; k++) {
      g.fillStyle = `hsl(${10 + Math.random() * 8},${40 + Math.random() * 15}%,${32 + Math.random() * 12}%)`;
      g.fillRect(k * bw + (r % 2) * bw / 2 + 2, r * bh + 2, bw - 4, bh - 4);
    }
    noise(g, S, S, 4000, 0.15);
    return tex(c, w / 2.4, h / 2.4);
  }
  if (kind === 'slats') {
    woodPanels(g, 11, S);
    return tex(c, w / 2.9, 1);
  }
  if (kind === 'stone') {
    g.fillStyle = '#d9d0bf'; g.fillRect(0, 0, S, S);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) { g.fillStyle = `hsl(38,22%,${78 + Math.random() * 6}%)`; g.fillRect(k * 256 + (r % 2) * 128 + 2, r * 128 + 2, 252, 124); }
    noise(g, S, S, 5000, 0.08);
    return tex(c, w / 3, h / 3);
  }
  if (kind === 'concrete') {
    g.fillStyle = '#b5b2ac'; g.fillRect(0, 0, S, S); noise(g, S, S, 7000, 0.12);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 128); g.lineTo(S, i * 128); g.stroke(); }
    for (const [x, y] of [[64, 64], [448, 64], [64, 320], [448, 320], [256, 192], [256, 448]]) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    return tex(c, w / 4, h / 4);
  }
  g.fillStyle = color; g.fillRect(0, 0, S, S); noise(g, S, S, 3000, 0.04);
  return tex(c, w / 4, h / 4);
}

function ceilingTex() {
  const S = 512, c = cv(S, S), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#f1f0ec'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, S); g.moveTo(0, i * 128); g.lineTo(S, i * 128); g.stroke(); }
  noise(g, S, S, 3000, 0.05);
  return tex(c, W / 2.4, D / 2.4);
}

// What you see through the glass: the street outside (ground floor) or the skyline (upper floors).
function viewTex(seed, high, night) {
  const r = rng(seed), Wc = 2048, Hc = 768, c = cv(Wc, Hc), g = c.getContext('2d', { willReadFrequently: true });
  const hz = high ? Hc * 0.55 : Hc * 0.72;
  const sky = g.createLinearGradient(0, 0, 0, hz);
  if (night) { sky.addColorStop(0, '#060a18'); sky.addColorStop(1, '#1d2a48'); } else { sky.addColorStop(0, '#7fb2e6'); sky.addColorStop(1, '#dfeaf2'); }
  g.fillStyle = sky; g.fillRect(0, 0, Wc, hz + 2);
  const towers = (n, base, minH, maxH, wMin, wMax, fade) => {
    let x = -40;
    while (x < Wc) {
      const bw = wMin + r() * (wMax - wMin), bh = minH + r() * (maxH - minH), top = base - bh;
      const hue = [210, 30, 200, 20, 0][Math.floor(r() * 5)], light = night ? 10 + r() * 8 : 55 + r() * 25;
      g.fillStyle = `hsl(${hue},${8 + r() * 14}%,${light}%)`; g.fillRect(x, top, bw, bh);
      g.fillStyle = night ? 'rgba(0,0,0,0)' : `rgba(255,255,255,${fade})`; g.fillRect(x, top, bw, bh);
      const cw = 6 + Math.floor(r() * 4), ch = 9;
      for (let yy = top + 8; yy < base - 6; yy += ch + 5) for (let xx = x + 5; xx < x + bw - cw - 3; xx += cw + 5) {
        const lit = night ? r() < 0.45 : false;
        g.fillStyle = lit ? `rgba(255,${200 + r() * 40},${120 + r() * 60},0.9)` : night ? 'rgba(20,30,50,0.8)' : `rgba(${120 + r() * 60},${150 + r() * 50},${180 + r() * 40},0.55)`;
        g.fillRect(xx, yy, cw, ch);
      }
      x += bw + 4 + r() * 18;
    }
  };
  if (high) {
    // haze below the horizon first: the towers do not cover it all, and an unpainted canvas is black
    const haze = g.createLinearGradient(0, hz, 0, Hc);
    haze.addColorStop(0, night ? '#1d2a48' : '#dfe6ea'); haze.addColorStop(1, night ? '#14181f' : '#a9adb0');
    g.fillStyle = haze; g.fillRect(0, hz, Wc, Hc - hz);
    towers(0, hz + 30, 60, 300, 40, 120, 0.45);
    towers(0, Hc * 0.95, 40, 260, 80, 200, 0.15);
    g.fillStyle = night ? '#1c1d22' : '#8d8f91'; g.fillRect(0, Hc * 0.95, Wc, Hc * 0.05);
  } else {
    towers(0, hz - 70, 120, 520, 140, 340, 0.1);
    g.fillStyle = night ? '#2b2c30' : '#c9c4ba'; g.fillRect(0, hz - 70, Wc, 34);
    g.fillStyle = night ? '#1a1b1f' : '#5e6166'; g.fillRect(0, hz - 36, Wc, Hc - hz + 36);
    g.fillStyle = night ? '#d9cf9a' : '#f4f1e6';
    for (let x = 0; x < Wc; x += 120) g.fillRect(x, hz + 40, 60, 6);
    for (let i = 0; i < 9; i++) { // trees along the far pavement
      const x = r() * Wc, y = hz - 70;
      g.fillStyle = '#4a3a2a'; g.fillRect(x - 4, y - 70, 8, 70);
      g.fillStyle = night ? '#16261a' : `hsl(${100 + r() * 30},35%,${30 + r() * 10}%)`; g.beginPath(); g.arc(x, y - 100, 46 + r() * 20, 0, 7); g.fill();
    }
    for (let i = 0; i < 5; i++) { // passing cars
      const x = r() * Wc, y = hz + (r() < 0.5 ? 0 : 70);
      g.fillStyle = `hsl(${r() * 360},${40 + r() * 30}%,${night ? 15 : 40 + r() * 20}%)`; g.beginPath(); g.roundRect(x, y - 42, 190, 46, 14); g.fill();
      g.fillStyle = night ? '#1b2533' : '#9fb8c8'; g.beginPath(); g.roundRect(x + 36, y - 72, 110, 34, 12); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(x + 40, y + 4, 17, 0, 7); g.arc(x + 150, y + 4, 17, 0, 7); g.fill();
      if (night) { g.fillStyle = '#ffd98a'; g.fillRect(x + 176, y - 30, 14, 10); }
    }
  }
  return tex(c);
}

function boardCanvas(b) {
  const c = cv(1600, 640), g = c.getContext('2d', { willReadFrequently: true });
  const grd = g.createLinearGradient(0, 0, 1450, 500);
  grd.addColorStop(0, '#0b1520'); grd.addColorStop(.68, shade(b.accent, -.77)); grd.addColorStop(1, b.accent);
  g.fillStyle = grd; g.fillRect(0, 0, 1600, 640);
  for (let i = 0; i < 13; i++) {
    g.beginPath(); g.arc(1560,650,240 + i * 31,0,Math.PI*2);
    g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 4; g.stroke();
  }
  g.textAlign = 'center';
  const title = b.name;
  g.fillStyle = '#f4fbff'; g.font = '750 153px Inter, sans-serif';
  const fontSize = Math.min(153, Math.floor(153 * 1420 / Math.max(1, g.measureText(title).width)));
  g.font = `750 ${Math.max(62,fontSize)}px Inter, sans-serif`;
  g.fillText(title,800,242 + Math.min(50,fontSize*.34),1420);
  g.font = '500 55px Inter, sans-serif'; g.fillStyle = '#f1f4ef';
  wrap(g, (b.board?.headline !== b.name ? b.board?.headline : '') || b.tagline || 'Welcome to our headquarters', 800, 407, 1400, 69, 2);
  g.fillStyle = '#edc784'; g.fillRect(710,540,180,6);
  return c;
}

function labelCard(p, b) {
  const c = cv(704,232), g = c.getContext('2d');
  g.fillStyle = '#10222f'; g.fillRect(0,0,704,232);
  g.fillStyle = b.accent; g.fillRect(0,0,15,232);
  g.fillStyle = '#fff'; g.font = '680 53px Inter, sans-serif';
  g.fillText(fitText(g,p.name,636),36,78);
  g.font = '600 47px Inter, sans-serif'; g.fillStyle = '#83edcf';
  g.fillText(fitText(g,p.price || 'View details',630),36,150);
  g.font = '500 29px Inter, sans-serif'; g.fillStyle = '#c8d9e3';
  g.fillText('View product',36,205);
  return tex(c);
}


function plaqueTex(title, body, accent, dark = false) {
  const c = cv(800, 560), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = dark ? '#111318' : '#fbfaf7'; g.fillRect(0, 0, 800, 560);
  g.fillStyle = accent; g.fillRect(48, 56, 80, 8);
  g.fillStyle = dark ? '#fff' : '#111'; g.font = '700 52px "Space Grotesk", Inter, sans-serif'; g.fillText(fitText(g, title, 700), 48, 140);
  g.fillStyle = dark ? 'rgba(255,255,255,0.8)' : '#444'; g.font = '400 30px Inter, sans-serif';
  wrap(g, body, 48, 205, 700, 42, 8);
  return tex(c);
}

function teamTex(team, accent) {
  const c = cv(1024, 512), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#f7f5f0'; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#111'; g.font = '700 44px "Space Grotesk", Inter, sans-serif'; g.fillText('Meet the team', 40, 70);
  const list = (team || []).slice(0, 6);
  if (!list.length) { g.font = '400 28px Inter, sans-serif'; g.fillStyle = '#666'; g.fillText('The founders will add the team soon.', 40, 140); }
  list.forEach((t, k) => {
    const x = 40 + (k % 3) * 325, y = 110 + Math.floor(k / 3) * 190;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, y, 300, 170, 16); g.fill();
    g.fillStyle = accent; g.beginPath(); g.arc(x + 62, y + 85, 44, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = '700 36px Inter, sans-serif'; g.textAlign = 'center';
    g.fillText(String(t.name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(), x + 62, y + 98); g.textAlign = 'left';
    g.fillStyle = '#111'; g.font = '700 26px Inter, sans-serif'; g.fillText(fitText(g, t.name, 170), x + 120, y + 78);
    g.fillStyle = '#666'; g.font = '400 22px Inter, sans-serif'; g.fillText(fitText(g, t.role, 170), x + 120, y + 112);
  });
  return tex(c);
}

function signTex(text, bg, fg = '#fff', w = 512, h = 128, size = 54) {
  const c = cv(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = `700 ${size}px "Space Grotesk", Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(fitText(g, text, w - 30), w / 2, h / 2 + 2);
  return tex(c);
}

function directoryTex(b) {
  const c = cv(512, 768), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#15171c'; g.fillRect(0, 0, 512, 768);
  g.fillStyle = '#fff'; g.font = '700 40px "Space Grotesk", Inter, sans-serif'; g.fillText('Directory', 36, 70);
  g.fillStyle = b.accent; g.fillRect(36, 92, 60, 6);
  const rows = Array.from({ length: Math.min(b.floors, 12) }, (_, k) => k + 1).reverse();
  rows.forEach((f, k) => {
    const y = 150 + k * 50;
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = '700 30px Inter, sans-serif'; g.fillText(String(f), 40, y);
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = '400 26px Inter, sans-serif';
    const n = b.products.filter((p) => (p.floor || 2) === f).length;
    g.fillText(f === 1 ? 'Lobby · Reception' : n ? `Showroom · ${n} product${n > 1 ? 's' : ''}` : 'Studio floor', 100, y);
  });
  return tex(c);
}

// ---------- Furniture (merged with a Kit: one draw call per material) ----------
function at(k, ox, oz, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  return (geom, color, mat, lx, ly, lz, extra = {}) => k.add(geom, color, mat, { x: ox + lx * c + lz * s, y: ly, z: oz - lx * s + lz * c, ry: ry + (extra.ry || 0), rx: extra.rx || 0, rz: extra.rz || 0 });
}
const BX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const CY = (a, b2, h, n = 16) => new THREE.CylinderGeometry(a, b2, h, n);

function sofa(k, x, z, ry, color, len = 2.2) {
  const p = at(k, x, z, ry);
  p(upholstered(len, 0.22, 0.9), shade(color, -0.25), 'matte', 0, 0.2, 0);
  for (let i = 0; i < 3; i++) p(upholstered(len / 3 - 0.04, 0.16, 0.78), color, 'matte', (i - 1) * len / 3, 0.39, 0.05);
  p(upholstered(len, 0.5, 0.2), color, 'matte', 0, 0.55, -0.36);
  p(upholstered(0.18, 0.36, 0.9), shade(color, -0.1), 'matte', -len / 2 - 0.05, 0.4, 0);
  p(upholstered(0.18, 0.36, 0.9), shade(color, -0.1), 'matte', len / 2 + 0.05, 0.4, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p(CY(0.03, 0.03, 0.1, 6), '#222', 'metal', sx * (len / 2 - 0.05), 0.05, sz * 0.38);
}
function chair(k, x, z, ry, color) {
  const p = at(k, x, z, ry);
  p(upholstered(0.46, 0.06, 0.46), color, 'matte', 0, 0.46, 0);
  p(upholstered(0.46, 0.46, 0.05), color, 'matte', 0, 0.72, -0.21);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p(CY(0.015, 0.015, 0.46, 6), '#2a2a2a', 'metal', sx * 0.2, 0.23, sz * 0.2);
}
function officeChair(k, x, z, ry, color) {
  const p = at(k, x, z, ry);
  p(BX(0.5, 0.08, 0.5), color, 'matte', 0, 0.48, 0);
  p(BX(0.48, 0.6, 0.06), color, 'matte', 0, 0.86, -0.24, { rx: -0.08 });
  p(CY(0.03, 0.03, 0.4, 8), '#333', 'metal', 0, 0.26, 0);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; p(BX(0.05, 0.04, 0.32), '#333', 'metal', Math.sin(a) * 0.16, 0.06, Math.cos(a) * 0.16, { ry: a }); }
}
function table(k, x, z, w, d, h, top, leg = '#2a2a2a', ry = 0) {
  const p = at(k, x, z, ry);
  p(BX(w, 0.05, d), top, 'matte', 0, h, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p(BX(0.05, h, 0.05), leg, 'metal', sx * (w / 2 - 0.08), h / 2, sz * (d / 2 - 0.08));
}
function roundTable(k, x, z, r, h, top) {
  k.cyl(r, r, 0.04, 24, top, { x, y: h, z });
  k.cyl(0.04, 0.04, h, 8, '#2a2a2a', { x, y: h / 2, z }, 'metal');
  k.cyl(0.25, 0.28, 0.03, 16, '#2a2a2a', { x, y: 0.015, z }, 'metal');
}
function desk(k, x, z, ry, screenCol) {
  const p = at(k, x, z, ry);
  p(BX(1.6, 0.04, 0.8), '#e8e3da', 'matte', 0, 0.74, 0);
  p(BX(0.04, 0.72, 0.7), '#d0cac0', 'matte', -0.76, 0.36, 0); p(BX(0.04, 0.72, 0.7), '#d0cac0', 'matte', 0.76, 0.36, 0);
  p(BX(1.5, 0.4, 0.02), '#d0cac0', 'matte', 0, 0.5, -0.34);
  p(BX(0.06, 0.32, 0.06), '#222', 'metal', 0, 0.92, -0.22);
  p(BX(0.72, 0.43, 0.03), '#111', 'metal', 0, 1.18, -0.22);
  p(BX(0.66, 0.37, 0.005), screenCol, 'glow', 0, 1.18, -0.203);
  p(BX(0.44, 0.015, 0.14), '#2a2a2a', 'matte', 0, 0.765, 0.05);
  p(BX(0.06, 0.02, 0.1), '#2a2a2a', 'matte', 0.32, 0.765, 0.05);
  p(CY(0.04, 0.035, 0.1, 10), '#f4f1ea', 'matte', -0.55, 0.81, 0.15);
}
const plant = planter;
function tallPlant(k,x,z) { planter(k,x,z,1.45,'#293b3e'); }
function shelf(k, x, z, ry, w, h, r) {
  const p = at(k, x, z, ry);
  p(BX(w, h, 0.04), '#e9e5dd', 'matte', 0, h / 2, -0.2);
  p(BX(0.04, h, 0.42), '#2a2a2a', 'metal', -w / 2, h / 2, 0); p(BX(0.04, h, 0.42), '#2a2a2a', 'metal', w / 2, h / 2, 0);
  const n = Math.max(3, Math.round(h / 0.5));
  for (let i = 0; i < n; i++) {
    const y = 0.15 + i * (h - 0.2) / (n - 1);
    p(BX(w, 0.03, 0.42), '#d8d2c6', 'matte', 0, y, 0);
    if (i === n - 1) break;
    let xx = -w / 2 + 0.12;
    while (xx < w / 2 - 0.15) {
      const bw = 0.08 + r() * 0.14, bh = 0.12 + r() * 0.24;
      const col = `hsl(${Math.floor(r() * 360)},${30 + r() * 40}%,${45 + r() * 30}%)`;
      if (r() < 0.5) p(CY(bw / 2, bw / 2, bh, 10), col, 'matte', xx + bw / 2, y + bh / 2 + 0.015, 0.02);
      else p(BX(bw, bh, 0.16), col, 'matte', xx + bw / 2, y + bh / 2 + 0.015, 0.02);
      xx += bw + 0.05 + r() * 0.06;
    }
  }
}
function clothesRack(k, x, z, ry, r) {
  const p = at(k, x, z, ry);
  p(CY(0.02, 0.02, 1.7, 8), '#1d1d1d', 'metal', -0.9, 0.85, 0); p(CY(0.02, 0.02, 1.7, 8), '#1d1d1d', 'metal', 0.9, 0.85, 0);
  p(CY(0.015, 0.015, 1.84, 8), '#1d1d1d', 'metal', 0, 1.68, 0, { rz: Math.PI / 2 });
  p(BX(1.9, 0.03, 0.4), '#1d1d1d', 'metal', 0, 0.02, 0);
  const tone = r() * 360;
  for (let i = 0; i < 9; i++) {
    const col = `hsl(${(tone + i * 18 * (r() < 0.5 ? 1 : -1)) % 360},${20 + r() * 40}%,${30 + r() * 45}%)`;
    p(BX(0.06, 0.8 + r() * 0.25, 0.46), col, 'double', -0.75 + i * 0.19, 1.22, 0);
  }
}
function counter(k, x, z, ry, w, color, top = '#f2efe8') {
  const p = at(k, x, z, ry);
  p(BX(w, 1.05, 0.7), color, 'matte', 0, 0.525, 0);
  p(BX(w + 0.1, 0.05, 0.8), top, 'matte', 0, 1.075, 0);
  p(BX(w, 0.05, 0.02), '#ffffff', 'glow', 0, 0.06, 0.36);
}
function rug(k, x, z, w, d, color) { k.box(w, 0.012, d, color, { x, y: 0.006, z }); }
function floorLamp(k, x, z) {
  k.cyl(0.18, 0.2, 0.03, 16, '#222', { x, y: 0.015, z }, 'metal');
  k.cyl(0.015, 0.015, 1.55, 6, '#222', { x, y: 0.8, z }, 'metal');
  k.cyl(0.18, 0.24, 0.3, 16, '#fff3d8', { x, y: 1.6, z }, 'glow');
}
function pendant(k, x, z, y) {
  k.cyl(0.005, 0.005, 1, 4, '#222', { x, y: y + 0.5, z }, 'metal');
  k.add(new THREE.ConeGeometry(0.22, 0.24, 16, 1, true), '#1f1f1f', 'double', { x, y: y + 0.05, z });
  k.sphere(0.09, '#ffe2a8', { x, y: y - 0.02, z }, 'glow');
}
function arcade(k, x, z, ry, accent) {
  const p = at(k, x, z, ry);
  p(BX(0.8, 1.9, 0.8), '#15151b', 'matte', 0, 0.95, 0);
  p(BX(0.62, 0.48, 0.02), accent, 'glow', 0, 1.42, 0.38, { rx: -0.2 });
  p(BX(0.8, 0.06, 0.4), shade(accent, -0.2), 'matte', 0, 1.05, 0.48);
  p(BX(0.82, 0.18, 0.04), accent, 'glow', 0, 1.88, 0.4);
}
function gamingDesk(k, x, z, ry, accent) {
  const p = at(k, x, z, ry);
  p(BX(1.5, 0.05, 0.75), '#111', 'matte', 0, 0.74, 0);
  p(BX(1.5, 0.02, 0.02), accent, 'glow', 0, 0.71, 0.37);
  p(BX(0.06, 0.72, 0.6), '#111', 'metal', -0.7, 0.36, 0); p(BX(0.06, 0.72, 0.6), '#111', 'metal', 0.7, 0.36, 0);
  for (const o of [-0.45, 0.45]) { p(BX(0.66, 0.4, 0.03), '#0d0d10', 'metal', o, 1.16, -0.2, { ry: -o * 0.4 }); p(BX(0.6, 0.34, 0.005), o < 0 ? '#5a7dff' : accent, 'glow', o, 1.16, -0.18, { ry: -o * 0.4 }); }
  p(BX(0.44, 0.02, 0.15), '#222', 'matte', 0, 0.775, 0.08);
}
function ringLight(k, x, z, accent) {
  k.cyl(0.02, 0.02, 1.6, 6, '#222', { x, y: 0.8, z }, 'metal');
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.box(0.03, 0.03, 0.6, '#222', { x: x + Math.sin(a) * 0.22, y: 0.1, z: z + Math.cos(a) * 0.22, ry: a, rx: 0.5 }, 'metal'); }
  k.add(new THREE.TorusGeometry(0.32, 0.035, 8, 32), '#fffaf0', 'glow', { x, y: 1.75, z });
}
function cameraRig(k, x, z, ry) {
  const p = at(k, x, z, ry);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; p(BX(0.025, 1.4, 0.025), '#222', 'metal', Math.sin(a) * 0.25, 0.68, Math.cos(a) * 0.25, { rx: Math.cos(a) * 0.2, rz: -Math.sin(a) * 0.2 }); }
  p(BX(0.18, 0.14, 0.3), '#151515', 'metal', 0, 1.42, 0);
  p(CY(0.06, 0.07, 0.16, 12), '#222', 'metal', 0, 1.42, 0.22, { rx: Math.PI / 2 });
  p(BX(0.02, 0.06, 0.02), '#ff3030', 'glow', 0.07, 1.51, 0.1);
}
function micDesk(k, x, z, accent) {
  roundTable(k, x, z, 0.8, 0.74, '#2b2b2b');
  for (const s of [-1, 1]) {
    k.cyl(0.01, 0.01, 0.3, 6, '#222', { x: x + s * 0.4, y: 0.9, z }, 'metal');
    k.cyl(0.045, 0.045, 0.14, 10, '#111', { x: x + s * 0.4, y: 1.07, z }, 'metal');
  }
  k.box(1.8, 0.02, 0.02, accent, { x, y: 0.71, z: z + 0.79 }, 'glow');
}
function espresso(k, x, z, ry) {
  const p = at(k, x, z, ry);
  p(BX(0.7, 0.45, 0.45), '#c9ccd1', 'metal', 0, 1.33, 0);
  p(BX(0.7, 0.05, 0.47), '#1d1d1d', 'metal', 0, 1.58, 0);
  for (const o of [-0.18, 0.18]) p(CY(0.03, 0.03, 0.1, 8), '#1d1d1d', 'metal', o, 1.16, 0.2);
  p(BX(0.1, 0.04, 0.01), '#ff8a3d', 'glow', 0.22, 1.47, 0.23);
}
function pastryCase(k, x, z, ry, r) {
  const p = at(k, x, z, ry);
  p(BX(1.6, 0.35, 0.6), '#e9e2d4', 'glass', 0, 1.27, 0);
  for (let i = 0; i < 8; i++) p(CY(0.07, 0.08, 0.06, 10), `hsl(${25 + r() * 20},${50 + r() * 20}%,${45 + r() * 20}%)`, 'matte', -0.65 + i * 0.18, 1.14, (i % 2 ? 0.1 : -0.1));
}

// ---------- The interior ----------
const KIND = { food: 'cafe', fashion: 'retail', beauty: 'beauty', gaming: 'gaming', creator: 'studio', mobility: 'showroom' };
const FLOOR_OF = { bank: 'marble', stone: 'marble', glass: 'marble', spire: 'terrazzo', neo: 'concrete', cube: 'terrazzo', brick: 'wood', retro: 'wood', arcade: 'dark', studio: 'concrete', eco: 'wood' };
const WALL_OF = { brick: 'brick', studio: 'brick', bank: 'stone', stone: 'stone', neo: 'concrete' };
const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#d4a373'];
const SHIRT = ['#2f6bff', '#111111', '#ffffff', '#7b61ff', '#00a37a', '#e5484d', '#f2b705', '#3b3b46', '#9aa5b1', '#c06c52'];

export function buildInterior(b0, floor, { renderer, night = 0, quality = 'high', avatar = {}, highlight } = {}) {
  const b = withLook(b0);
  const r = rng(b.id + ':' + floor);
  const kind = KIND[b.category] || 'office';
  const ground = floor === 1;
  const H = ground ? 6 : 4.2;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(night > 0.5 ? 0x0b1020 : 0xdfe9f2);
  if (renderer && quality === 'high') { scene.environment = envFor(renderer); scene.environmentIntensity = .37; }
  const picks = [];       // meshes you can click
  const spots = [];       // interactive points for the E prompt: { x, z, pick, label }
  const boxes = [];       // colliders: { x, z, hw, hd }
  const npcs = [];        // { av, mode, path, t }
  const spin = [];        // objects that turn
  const disposables = [];
  const k = new Kit();
  const npc = npcFactory(scene, npcs, r, b.accent);
  const solid = (x, z, w, d) => boxes.push({ x, z, hw: w / 2, hd: d / 2 });
  const pickable = (obj, pick, label, x, z) => {
    obj.traverse((m) => { if (m.isMesh) { m.userData.pick = pick; picks.push(m); } });
    if (label) spots.push({ x, z, pick, label });
    return obj;
  };
  const plane = (w, h, mat) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  const basic = (map, o = {}) => { const m = new THREE.MeshBasicMaterial({ map, toneMapped: false, ...o }); disposables.push(m); if (map) disposables.push(map); return m; };
  const std = (o) => { const m = new THREE.MeshStandardMaterial(o); disposables.push(m); if (o.map) disposables.push(o.map); return m; };

  // ----- Lights -----
  const dayF = 1 - night;
  scene.add(new THREE.HemisphereLight(0xfff4db, 0x9a968f, (quality === 'high' ? .63 : .99) + .19 * dayF));
  const sun = new THREE.DirectionalLight(0xfff3db, 1.18 * dayF + .12);
  sun.position.set(-15, 13, D / 2 + 15); sun.target.position.set(2, 0, -4);
  if (quality === 'high' && dayF > 0.2) {
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
    sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -.0005; sun.shadow.normalBias = .034;
  }
  scene.add(sun, sun.target);
  for (const [x, z] of [[-4.3, -8.4], [4.3, -8.4], [-8.4, 3.6], [7.9, 3.6], [0, 1.9]]) {
    const top = x ? H - .78 : ground ? H - 1.8 : H - .56;
    const pl = new THREE.PointLight(0xffdfb4, (ground ? 36 : 17) * (.85 + night*.55), 13, 2);
    pl.position.set(x,top,z); scene.add(pl);
  }

  // ----- Shell: floor, walls, ceiling -----
  const floorKind = !ground && kind === 'office' ? 'carpet'
    : ['cafe', 'retail', 'studio'].includes(kind) ? 'wood'
    : kind === 'office' || kind === 'beauty' ? 'marble' : FLOOR_OF[b.template] || 'terrazzo';
  const roughF = { marble: .29, terrazzo: .26, concrete: 0.32, wood: 0.38, dark: 0.26, carpet: 0.95 }[floorKind];
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std({ map: floorTex(floorKind), roughness: roughF, metalness: 0.0 }));
  floorMesh.rotation.x = -Math.PI / 2; floorMesh.receiveShadow = true; scene.add(floorMesh);
  const wallKind = WALL_OF[b.template] || 'plaster';
  const wallCol = b.template === 'arcade' ? '#242937' : '#cdc6b9';
  const wallM = std({ map: wallTex(wallKind, wallCol, W, H), roughness: 0.9 });
  const feature = std({ map: wallTex(b.template === 'arcade' ? 'plaster' : 'slats', b.template === 'arcade' ? '#1b1b22' : b.primary, W, H), roughness: 0.75 });
  const back = plane(W, H, feature); back.position.set(0, H / 2, -D / 2); back.receiveShadow = true; scene.add(back);
  const left = plane(D, H, wallM); left.rotation.y = Math.PI / 2; left.position.set(-W / 2, H / 2, 0); left.receiveShadow = true; scene.add(left);
  const rightGlass = !ground; // upper floors have glass on two sides
  if (!rightGlass) { const right = plane(D, H, wallM); right.rotation.y = -Math.PI / 2; right.position.set(W / 2, H / 2, 0); right.receiveShadow = true; scene.add(right); }
  const ceil = plane(W, D, std({ map: ceilingTex(), roughness: 0.95 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);
  // skirting
  k.box(W, 0.1, 0.03, '#2a2a2a', { x: 0, y: 0.05, z: -D / 2 + 0.015 });
  k.box(0.03, 0.1, D, '#2a2a2a', { x: -W / 2 + 0.015, y: 0.05, z: 0 });
  if (!rightGlass) k.box(0.03, 0.1, D, '#2a2a2a', { x: W / 2 - 0.015, y: 0.05, z: 0 });
  architecturalLighting(k,H,ground,false,b.template === 'arcade',b.accent);
  for (const x of [-6.5,6.5]) for (const z of [-6.5,6.5]) {
    column(k,x,z,H,b.template === 'arcade',b.accent); solid(x,z,.89,.89);
  }
  // The feature wall is framed by vertical lighting and solid fins.
  for (const s of [-1,1]) {
    k.box(.21,H,.25,'#302c29',{ x:5.43*s,y:H/2,z:-12.85 },'metal');
    k.box(.072,H-.32,.045,'#ffe9b7',{ x:5.43*s,y:H/2,z:-12.71 },'glow');
    for (let i=0;i<5;i++) {
      const z = -10.5 + 5.2*i;
      if (s > 0 && !ground) break;
      k.box(.12,H-.42,.105,'#765a45',{ x:s*12.92,y:H/2,z });
      k.box(.035,H-.6,.04,'#ffe5ba',{ x:s*12.84,y:H/2,z },'glow');
    }
    if (ground) {
      for (let i=0;i<5;i++) k.box(.15,4.5,.18,'#503522',{x:s*(5.84+i*.24),y:2.25,z:-12.85});
    }
  }

  // ----- Glass walls and the view outside -----
  const glassM = std({ color: 0xcfe3ee, transparent: true, opacity: 0.12, roughness: 0.04, metalness: 0.1, depthWrite: false });
  const glassWall = (len, cx, cz, ry) => {
    const g = plane(len, H, glassM); g.position.set(cx, H / 2, cz); g.rotation.y = ry; scene.add(g);
    const p = at(k, cx, cz, ry);
    for (let x = -len / 2; x <= len / 2 + 0.01; x += 2.6) p(BX(0.08, H, 0.14), '#2b2d31', 'metal', x, H / 2, 0);
    p(BX(len, 0.12, 0.16), '#2b2d31', 'metal', 0, 0.06, 0); p(BX(len, 0.12, 0.16), '#2b2d31', 'metal', 0, H - 0.06, 0);
    if (!ground) p(BX(len, 0.06, 0.14), '#2b2d31', 'metal', 0, 1.05, 0.02);
  };
  glassWall(W, 0, D / 2, Math.PI);
  const view = plane(120, 46, basic(viewTex(b.id + floor, !ground, night > 0.5), { color: new THREE.Color().setScalar(night > 0.5 ? 1 : 0.95) }));
  view.position.set(0, ground ? 11.9 : 3.9, D / 2 + 26); view.rotation.y = Math.PI; scene.add(view);
  if (rightGlass) {
    glassWall(D, W / 2, 0, -Math.PI / 2);
    const v2 = plane(120, 46, basic(viewTex(b.id + 'side' + floor, true, night > 0.5), { color: new THREE.Color().setScalar(night > 0.5 ? 1 : 0.95) }));
    v2.position.set(W / 2 + 26, 3.9, 0); v2.rotation.y = -Math.PI / 2; scene.add(v2);
  }
  // the outside ground plane under the windows, so looking down you see a pavement, not the void
  const outside = plane(140, 140, basic(null, { color: night > 0.5 ? 0x15161a : 0x9b978e })); outside.rotation.x = -Math.PI / 2; outside.position.y = ground ? -0.02 : -14; scene.add(outside);
  outside.position.z = 70 + D / 2; outside.scale.set(1, 1, 1);

  // ----- Entrance (ground) / elevator lobby (all floors) -----
  const doors = [];
  if (ground) {
    // sliding glass doors with an EXIT sign above
    const dm = std({ color: 0xbfd8e6, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.2 });
    for (const s of [-1, 1]) {
      const d = new THREE.Mesh(BX(1.5, 2.7, 0.04), dm); d.position.set(s * 0.75, 1.35, D / 2 - 0.1); scene.add(d);
      const fr = new THREE.Mesh(BX(1.5, 0.08, 0.06), KIT_MATS.metal); fr.position.y = 1.31; d.add(fr);
      doors.push({ m: d, s });
    }
    k.box(3.4, 0.25, 0.2, '#2b2d31', { x: 0, y: 2.83, z: D / 2 - 0.1 }, 'metal');
    const exitSign = plane(1.0, 0.3, basic(signTex('EXIT', '#0f7a3a', '#fff', 256, 80, 44))); exitSign.position.set(0, 3.15, D / 2 - 0.15); exitSign.rotation.y = Math.PI; scene.add(exitSign);
    // doormat
    rug(k, 0, D / 2 - 1.4, 3.2, 1.8, '#2b2b2b');
    const exitHit = new THREE.Mesh(BX(3, 2.8, 0.4), new THREE.MeshBasicMaterial({ visible: false })); exitHit.position.set(0, 1.4, D / 2 - 0.3); scene.add(exitHit);
    pickable(exitHit, { type: 'exit' }, 'Exit to the street', 0, D / 2 - 1.4);
  }
  // elevators on the left wall
  const elevZ = [-3.2, -0.2];
  for (const z of elevZ) {
    k.box(0.12, 2.9, 1.9, '#33363b', { x: -W / 2 + 0.06, y: 1.45, z }, 'metal');
    k.box(0.05, 2.6, 0.78, '#b8bcc2', { x: -W / 2 + 0.14, y: 1.3, z: z - 0.4 }, 'metal');
    k.box(0.05, 2.6, 0.78, '#b8bcc2', { x: -W / 2 + 0.14, y: 1.3, z: z + 0.4 }, 'metal');
    k.box(0.03, 0.18, 0.5, '#ffb347', { x: -W / 2 + 0.17, y: 3.05, z }, 'glow');
    k.box(0.04, 0.16, 0.1, '#e8f4ff', { x: -W / 2 + 0.16, y: 1.2, z: z + 1.15 }, 'glow');
  }
  const elevHit = new THREE.Mesh(BX(0.4, 2.8, 5), new THREE.MeshBasicMaterial({ visible: false })); elevHit.position.set(-W / 2 + 0.3, 1.4, -1.7); scene.add(elevHit);
  pickable(elevHit, { type: 'elevator' }, b.floors > 1 ? 'Take the elevator' : 'Elevator (1 floor)', -W / 2 + 1.6, -1.7);
  const dir = plane(1.1, 1.65, basic(directoryTex(b))); dir.position.set(-W / 2 + 0.03, 1.9, 2.2); dir.rotation.y = Math.PI / 2; scene.add(dir);
  solid(-W / 2 + 0.2, -1.7, 0.4, 5.2);

  // ----- Brand: the LED board on the back wall, logo, floor label -----
  const boardTexx = tex(boardCanvas(b));
  const boardW = ground ? 9.69 : 6, boardH = boardW * .4;
  const board = plane(boardW, boardH, basic(boardTexx, { color: new THREE.Color().setScalar(0.92) }));
  board.position.set(0, ground ? 3.54 : 1.95, -D / 2 + .21); scene.add(board);
  k.box(boardW + .19, boardH + .19, .17, '#212225', { x: 0, y: board.position.y, z: -D / 2 + .09 }, 'metal');
  pickable(board, { type: 'board' }, 'Read the board', 0, -D / 2 + (ground ? 7.5 : 3));
  const logoMat = basic(logoTexture(b.logo, b.name, b.accent, () => { logoMat.needsUpdate = true; }));
  const flTag = plane(ground ? 3 : 2.4, ground ? 0.6 : 0.5, basic(signTex(ground ? `${b.name}` : `Floor ${floor}`, '#111', '#fff', 768, 160, 70)));

  if (ground) {
    // reception desk with the logo on its front, and a receptionist
    const rz = -D / 2 + 4.2;
    k.add(upholstered(5.08,1.05,1,.095),'#eee1c6','matte',{ y:.584,z:rz });
    k.box(4.96,.15,.95,'#211b17',{ y:.075,z:rz },'metal');
    for (let i=0;i<9;i++) {
      k.box(.065,.97,.046,'#9b653f',{ x:-2.43 + i*.092, y:.62, z:rz+.502 });
      k.box(.065,.97,.046,'#9b653f',{ x:1.68 + i*.092, y:.62, z:rz+.502 });
    }
    k.box(5.12,.055,1.07,'#ffe8b8',{ y:1.083,z:rz },'glow');
    k.box(5.2, 0.06, 1.15, '#1d1d1d', { x: 0, y: 1.13, z: rz }, 'metal');
    k.box(5, 0.04, 0.02, b.accent, { x: 0, y: 0.08, z: rz + 0.51 }, 'glow');
    k.box(1.4, 0.03, 0.02, '#fff', { x: 0, y: 1.0, z: rz + 0.51 });
    const logo = plane(0.8, 0.8, logoMat); logo.position.set(-1.1,.625,rz+.546); scene.add(logo);
    flTag.position.set(.4, .625, rz + .54); flTag.scale.setScalar(0.6); scene.add(flTag);
    desk(k, 1.2, rz - 0.9, Math.PI, '#9fc3ff'); officeChair(k, 1.2, rz - 1.5, Math.PI, '#222');
    solid(0, rz, 5.2, 1.2); solid(1.2, rz - 0.9, 1.6, 0.8);
    npc({ x: 1.2, z: rz - 1.55, ry: 0, pose: 'type', staff: true });
    for (const x of [-3.4,3.4]) {
      plant(k,x,rz,1.26,'#252c32'); solid(x,rz,.84,.84);
    }
    // reception is also the guestbook
    const rec = new THREE.Mesh(BX(5, 1.2, 1.2), new THREE.MeshBasicMaterial({ visible: false })); rec.position.set(0, 0.6, rz); scene.add(rec);
    pickable(rec, { type: 'guestbook' }, 'Sign the guestbook & review', 0, rz + 1.6);
  } else {
    flTag.position.set(0, H - 0.5, -D / 2 + 0.08); scene.add(flTag);
    const lg = plane(0.7, 0.7, logoMat); lg.position.set(-1.7, H - 0.5, -D / 2 + 0.08); scene.add(lg);
  }

  // ----- Left wall: founder story and team -----
  if (ground) {
    const story = plane(3.2, 2.24, std({ map: plaqueTex('Our story', b.story || 'The founders have not written their story yet.', b.accent), roughness: 0.6 }));
    story.rotation.y = Math.PI / 2; story.position.set(-W / 2 + .11, 2.1, 5.2); scene.add(story);
    k.box(0.05, 2.36, 3.32, '#1a1a1a', { x: -W / 2 + 0.025, y: 2.1, z: 5.2 });
    pickable(story, { type: 'story' }, 'Read the founder story', -W / 2 + 1.6, 5.2);
    const team = plane(4, 2, std({ map: teamTex(b.team, b.accent), roughness: 0.6 }));
    team.rotation.y = Math.PI / 2; team.position.set(-W / 2 + .11, 2.1, 9.6); scene.add(team);
    k.box(0.05, 2.12, 4.12, '#1a1a1a', { x: -W / 2 + 0.025, y: 2.1, z: 9.6 });
  }

  // ----- Right side: jobs screen, perk kiosk, website totem, data room -----
  const jobsX = ground ? W / 2 - .115 : W / 2 - 3;
  if (ground) {
    const jt = b.jobs.length ? b.jobs.slice(0, 5).map((j) => `• ${j.title}${j.type ? ' (' + j.type + ')' : ''}`).join('   ') : 'No open roles right now. Follow us to hear first.';
    const jobs = plane(3.4, 1.9, basic(plaqueTex(b.jobs.length ? "We're hiring" : 'Careers', jt, '#2f6bff', true)));
    jobs.rotation.y = -Math.PI / 2; jobs.position.set(jobsX, 2.2, -7.5); scene.add(jobs);
    k.box(0.06, 2.02, 3.52, '#0d0d0d', { x: W / 2 - 0.03, y: 2.2, z: -7.5 }, 'metal');
    pickable(jobs, { type: 'jobs' }, b.jobs.length ? `See ${b.jobs.length} open role${b.jobs.length > 1 ? 's' : ''}` : 'Careers', W / 2 - 1.6, -7.5);
  }
  if (ground) {
    // "Visit website" totem near the doors: the most important exit, so it is lit
    const tx = 3.4, tz = D / 2 - 3.2;
    k.box(0.9, 2.2, 0.3, '#121317', { x: tx, y: 1.1, z: tz }, 'metal');
    k.box(0.04, 2.0, 0.31, b.accent, { x: tx - 0.45, y: 1.1, z: tz }, 'glow');
    const wt = plane(0.8, 1.4, basic(signTex2('Visit our website', b.website ? safeHost(b.website) : 'Coming soon', b.accent)));
    wt.position.set(tx, 1.3, tz + 0.16); scene.add(wt);
    pickable(wt, { type: 'website' }, 'Visit the website', tx, tz + 1.2); solid(tx, tz, 0.9, 0.3);
    if (b.perk) {
      const px = -3.4;
      k.box(0.9, 2.2, 0.3, '#121317', { x: px, y: 1.1, z: tz }, 'metal');
      k.box(0.04, 2.0, 0.31, '#00a37a', { x: px + 0.45, y: 1.1, z: tz }, 'glow');
      const pt = plane(0.8, 1.4, basic(signTex2('Visitor perk', `${b.perk.cost} coins`, '#00a37a'))); pt.position.set(px, 1.3, tz + 0.16); scene.add(pt);
      pickable(pt, { type: 'perk' }, `Unlock the perk (${b.perk.cost} coins)`, px, tz + 1.2); solid(px, tz, 0.9, 0.3);
    }
    if (b.deal) {
      // City Deal totem: the code visitors walked here for. Green when the deal is free.
      const dx = 6.2, dc = b.deal.free ? '#2fd38a' : '#ffb800';
      k.box(0.9, 2.2, 0.3, '#121317', { x: dx, y: 1.1, z: tz }, 'metal');
      k.box(0.04, 2.0, 0.31, dc, { x: dx - 0.45, y: 1.1, z: tz }, 'glow');
      k.box(0.04, 2.0, 0.31, dc, { x: dx + 0.45, y: 1.1, z: tz }, 'glow');
      const dt2 = plane(0.8, 1.4, basic(signTex2(b.deal.free ? 'FREE deal' : 'City Deal', b.deal.title, dc))); dt2.position.set(dx, 1.3, tz + 0.16); scene.add(dt2);
      pickable(dt2, { type: 'deal' }, b.deal.code ? 'See your deal code' : `Unlock: ${b.deal.title}`, dx, tz + 1.2); solid(dx, tz, 0.9, 0.3);
    }
  }
  // meeting room / data room in the back-left corner
  {
    const x0 = -W / 2, z0 = -D / 2, w = 6, d = 5.2, cx = x0 + w / 2, cz = z0 + d / 2;
    const gm = std({ color: 0xd6e6ee, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false });
    const g1 = plane(w, Math.min(H, 3), gm); g1.position.set(cx, Math.min(H, 3) / 2, z0 + d); scene.add(g1);
    const g2 = plane(d, Math.min(H, 3), gm); g2.position.set(x0 + w, Math.min(H, 3) / 2, cz); g2.rotation.y = Math.PI / 2; scene.add(g2);
    k.box(w, 0.06, 0.08, '#2b2d31', { x: cx, y: Math.min(H, 3), z: z0 + d }, 'metal'); k.box(0.08, 0.06, d, '#2b2d31', { x: x0 + w, y: Math.min(H, 3), z: cz }, 'metal');
    k.box(w, 0.06, 0.08, '#2b2d31', { x: cx, y: 0.03, z: z0 + d }, 'metal'); k.box(0.08, 0.06, d, '#2b2d31', { x: x0 + w, y: 0.03, z: cz }, 'metal');
    k.box(w * 0.8, 0.22, 0.01, '#ffffff', { x: cx, y: 1.5, z: z0 + d + 0.01 }, 'double'); // frosted manifestation band
    table(k, cx, cz, 2.8, 1.2, 0.74, '#3a2f27');
    for (const s of [-1, 1]) for (const o of [-0.8, 0, 0.8]) chair(k, cx + o, cz + s * 0.95, s > 0 ? Math.PI : 0, '#2b2b2b');
    k.box(0.03, 1, 1.8, '#111', { x: x0 + 0.03, y: 1.7, z: cz }, 'metal');
    k.box(0.01, 0.9, 1.7, '#3b6fd8', { x: x0 + 0.06, y: 1.7, z: cz }, 'glow');
    solid(cx, z0 + d, w, 0.2); solid(x0 + w, cz, 0.2, d); solid(cx, cz, 3, 1.4);
    const label = b.listing ? 'Data room · For sale' : 'Meeting room';
    const sign = plane(2.2, 0.42, basic(signTex(label, b.listing ? '#e5484d' : '#1a1a1a'))); sign.position.set(cx, 2.4, z0 + d + 0.02); scene.add(sign);
    if (b.listing) pickable(sign, { type: 'dataroom' }, 'Open the data room (startup for sale)', cx, z0 + d + 1.2);
    else { npc({ x: cx - 0.8, z: cz - 0.95, ry: 0, pose: 'sit' }); npc({ x: cx + 0.8, z: cz + 0.95, ry: Math.PI, pose: 'sit' }); }
  }

  // ----- Business-specific zone -----
  if (ground) {
    for (const z of [-4.9,4.65]) {
      for (const x of [-5.67,5.67]) {
        if (x > 0 && kind !== 'office') continue;
        plant(k,x,z,1.18,'#3b3937'); solid(x,z,.83,.83);
      }
    }
  }
  const available = ground ? b.products : b.products.filter(p => Math.min(p.floor || 1, b.floors) === floor);
  const productsHere = available.slice(0, ground ? 3 : 8);
  // Small rooms display a selection. A direct link to any of the 12 items
  // can bring that piece to the first display without changing the store.
  const featured = available.find(p => p.id === highlight);
  if (featured && !productsHere.includes(featured)) productsHere[0] = featured;
  const accent = b.accent;
  if (kind === 'cafe') {
    // counter along the right wall with an espresso machine, pastry case and a barista
    const cx = W / 2 - 1.6;
    counter(k, cx, -1, -Math.PI / 2, 7, shade(accent, -0.35), '#efe9dd');
    espresso(k, cx, -3, -Math.PI / 2); pastryCase(k, cx, 0.8, -Math.PI / 2, r);
    solid(cx, -1, 0.9, 7.2);
    npc({ x: cx + 0.9, z: -2.2, ry: -Math.PI / 2, pose: 'walk', staff: true });
    for (let i = 0; i < 3; i++) { k.cyl(0.2, 0.2, 0.05, 14, '#2b2b2b', { x: cx - 1, y: 0.78, z: -3 + i * 1.6 }); k.cyl(0.03, 0.03, 0.75, 6, '#222', { x: cx - 1, y: 0.38, z: -3 + i * 1.6 }, 'metal'); }
    // bistro tables
    const tables = ground ? [[5, -10.2], [8, -10.2], [4, 5.6], [7, 5.6], [9.4, 4.4]] : [[2, -6], [5.4, -6], [2, 2], [5.4, 2], [2, 7], [5.4, 7], [8.6, 7]];
    tables.forEach(([x, z], i) => {
      roundTable(k, x, z, 0.45, 0.75, '#f0ebe1'); chair(k, x, z - 0.75, 0, '#6b4a33'); chair(k, x, z + 0.75, Math.PI, '#6b4a33');
      pendant(k, x, z, H - 1.4); solid(x, z, 1, 1.6);
      if (i % 2 === 0) npc({ x, z: z - 0.75, ry: 0, pose: 'sit' });
      if (i % 3 === 1) npc({ x, z: z + 0.75, ry: Math.PI, pose: 'sit' });
      k.cyl(0.04, 0.035, 0.09, 10, '#ffffff', { x: x + 0.1, y: 0.82, z: z - 0.1 });
    });
  } else if (kind === 'retail' || kind === 'beauty') {
    for (let i = 0; i < 4; i++) {
      const z = -9 + i * 4;
      if (kind === 'retail') clothesRack(k, W / 2 - 1, z, Math.PI / 2, r); else shelf(k, W / 2 - 0.5, z, -Math.PI / 2, 3, 2.2, r);
      solid(W / 2 - 0.8, z, 0.8, 2.6);
    }
    if (kind === 'retail') for (const [x, z] of [[5, 5.5], [8.5, 5.5]]) { clothesRack(k, x, z, 0, r); solid(x, z, 2, 0.5); }
    else for (const [x, z] of [[5, 5.5], [8.5, 5.5]]) { table(k, x, z, 1.8, 0.9, 0.9, '#f1e6de'); for (let i = 0; i < 6; i++) k.cyl(0.05, 0.05, 0.18, 10, `hsl(${15 + i * 20},50%,${55 + i * 5}%)`, { x: x - 0.6 + i * 0.24, y: 1.0, z }); solid(x, z, 1.8, 0.9); }
    // mirror and fitting rooms against the back wall
    k.box(1.6, 2.4, 0.05, '#dfe7ec', { x: 8, y: 1.3, z: -D / 2 + 0.05 }, 'glass');
    for (const x of [3.5, 5.3]) { k.box(0.05, 2.4, 1.5, '#e9e3da', { x: x - 0.9, y: 1.2, z: -D / 2 + 0.75 }); k.box(1.7, 2.3, 0.04, shade(accent, 0.3), { x, y: 1.25, z: -D / 2 + 1.5 }, 'double'); solid(x, -D / 2 + 0.75, 1.8, 1.5); }
    counter(k, 8.5, -D / 2 + 4.5, 0, 3, '#1b1b1b'); solid(8.5, -D / 2 + 4.5, 3.1, 0.8);
    npc({ x: 8.5, z: -D / 2 + 3.7, ry: 0, pose: 'walk', staff: true });
    npc({ x: 6, z: 2, pose: 'walk', path: [[6, 2], [9, -4], [6, -8], [3, -2]] });
  } else if (kind === 'gaming') {
    for (let i = 0; i < 4; i++) {
      const z = -9 + i * 3.4;
      gamingDesk(k, W / 2 - 1.2, z, -Math.PI / 2, accent); officeChair(k, W / 2 - 2.2, z, Math.PI / 2, accent);
      solid(W / 2 - 1.2, z, 0.8, 1.6);
      if (i % 2 === 0) npc({ x: W / 2 - 2.25, z, ry: Math.PI / 2, pose: 'type' });
    }
    for (const x of [3, 4.2, 5.4]) { arcade(k, x, 6.6, Math.PI, x === 4.2 ? '#00e0ff' : accent); solid(x, 6.6, 0.8, 0.8); }
    for (let i = -2; i <= 2; i++) k.box(0.06, 0.04, D - 2, i % 2 ? accent : '#00e0ff', { x: i * 4.8 + 2.4, y: H - 0.06, z: 0 }, 'glow');
    npc({ x: 4.2, z: 5.6, ry: 0, pose: 'walk' });
  } else if (kind === 'studio') {
    k.box(5, 3, 0.05, shade(accent, -0.1), { x: 7, y: 1.5, z: -D / 2 + 0.3 });
    k.box(5, 0.02, 2.4, shade(accent, -0.1), { x: 7, y: 0.01, z: -D / 2 + 1.5 });
    micDesk(k, 7, -D / 2 + 2.6, accent); solid(7, -D / 2 + 2.6, 1.7, 1.7);
    chair(k, 6.1, -D / 2 + 2.6, Math.PI / 2, '#222'); chair(k, 7.9, -D / 2 + 2.6, -Math.PI / 2, '#222');
    npc({ x: 6.1, z: -D / 2 + 2.6, ry: Math.PI / 2, pose: 'sit' }); npc({ x: 7.9, z: -D / 2 + 2.6, ry: -Math.PI / 2, pose: 'sit' });
    ringLight(k, 4.4, -D / 2 + 4.8, accent); ringLight(k, 9.6, -D / 2 + 4.8, accent);
    cameraRig(k, 7, -D / 2 + 6.2, Math.PI); solid(7, -D / 2 + 6.2, 0.6, 0.6);
    k.box(0.5, 0.05, 0.05, '#ff3030', { x: 7, y: 3.4, z: -D / 2 + 0.33 }, 'glow');
    sofa(k, 8, 6, Math.PI, '#2b2b33', 2.4); rug(k, 8, 4.8, 3.2, 2.2, shade(accent, -0.4)); solid(8, 6, 2.6, 1);
  } else if (kind === 'showroom') {
    // a car on a turntable in the middle of the showroom
    const tt = new THREE.Group(); tt.position.set(6, 0, -2);
    const disc = new THREE.Mesh(CY(3.4, 3.4, 0.12, 48), std({ color: 0xdedede, roughness: 0.2, metalness: 0.6 })); disc.position.y = 0.06; tt.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.42, 0.03, 6, 64), KIT_MATS.glow); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; tt.add(ring);
    const car = vehicleModel(b.template === 'eco' ? 'hatch' : 'sedan', accent); car.position.y = 0.12; tt.add(car); car.traverse((o) => { o.userData.keep = true; });
    scene.add(tt); spin.push({ o: tt, v: 0.25 }); solid(6, -2, 6.8, 6.8);
    pickable(car, { type: 'website' }, 'Book a test drive (website)', 6, 2.2);
    const sc = vehicleModel('scooter', shade(accent, 0.2)); sc.traverse((o) => { o.userData.keep = true; }); sc.position.set(9.5, 0, 6.5); sc.rotation.y = -0.7; scene.add(sc); solid(9.5, 6.5, 1.2, 2);
    k.box(1.4, 0.05, 2.4, '#1d1d1d', { x: 9.5, y: 0.025, z: 6.5 });
    npc({ x: 3, z: 3.5, ry: 2.4, pose: 'walk', staff: true });
  } else if (ground) {
    // A seating area faces reception. The central aisle stays open.
    rug(k,7.5,-1,6.6,6.1,'#283e46');
    sofa(k,7.8,-3.1,0,'#b8734d',3.3);
    sofa(k,9.86,-1,-Math.PI/2,'#d3b084',2.5);
    sofa(k,7.8,1.2,Math.PI,'#b8734d',2.8);
    roundTable(k,7.68,-1,.93,.4,'#b59973');
    plant(k,7.68,-1,.345,'#e8e0ce');
    floorLamp(k,10.8,-3.38);
    solid(7.8,-3.1,3.4,1); solid(9.86,-1,1,2.6);
    solid(7.8,1.2,2.8,.96); solid(7.68,-1,1.86,1.86);
    npc({ x:7.7,z:-2.98,ry:0,pose:'sit' });
    // The back of the lounge has a working sample of the team's office.
    for (let j=0;j<2;j++) {
      const x=7.64+j*2.66;
      desk(k,x,-9.96,0,'#8cc8df'); officeChair(k,x,-9.2,0,'#39333a');
      solid(x,-9.96,1.7,.96);
      npc({ x,z:-9.26,ry:Math.PI,pose:'type' });
    }
    shelf(k,9.1,-12.54,0,4.5,3.2,r); solid(9.1,-12.54,4.5,.58);
  } else {
    // open-plan office: rows of desks with people at work
    for (let row = 0; row < 3; row++) for (let i = 0; i < 3; i++) {
      const x = 3 + i * 3.4, z = -8 + row * 4;
      desk(k, x, z, 0, i % 2 ? '#9fc3ff' : '#c2f0d8'); officeChair(k, x, z + 0.7, 0, '#2b2b2b');
      solid(x, z, 1.6, 0.8);
      if ((row + i) % 2 === 0) npc({ x, z: z + 0.65, ry: Math.PI, pose: 'type' });
    }
    // whiteboard
    k.box(3, 1.4, 0.04, '#ffffff', { x: 6, y: 1.7, z: -D / 2 + 0.05 });
    for (let i = 0; i < 6; i++) k.box(0.6 + r() * 1.4, 0.03, 0.01, ['#2f6bff', '#e5484d', '#111'][i % 3], { x: 5 + r(), y: 2.2 - i * 0.16, z: -D / 2 + 0.08 }, 'glow');
  }

  // ----- Floor inventory -----
  const prodSpots = productSpots(productsHere.length, ground, kind);
  const loaders = [];
  productsHere.forEach((p, i) => {
    const [x,z,ry] = prodSpots[i];
    const g = displayCase(kind, accent, i, !!p.image);
    g.position.set(x,0,z); g.rotation.y = ry;
    const label = plane(1.28,.435,basic(labelCard(p,b)));
    label.position.set(0,.476,.637); g.add(label);
    if (p.image || !['cafe','retail','beauty'].includes(kind)) {
      const cardMat = basic(productCardTexture(p,accent,null));
      if (p.image) {
        const im = new Image();
        im.onload = () => {
          cardMat.map.dispose(); cardMat.map = productCardTexture(p,accent,im);
          cardMat.needsUpdate = true;
        };
        im.src = p.image; loaders.push(im);
      }
      const card = plane(1.11,.946,cardMat);
      card.position.set(0,1.612,.049); g.add(card);
    }
    scene.add(g); solid(x,z,1.85,1.27);
    pickable(g,{ type:'product',id:p.id },`View product · ${p.name}`,
      x + Math.sin(ry)*1.4, z + Math.cos(ry)*1.4);
    if (quality === 'high' && i < 3) {
      const sp = new THREE.SpotLight(0xffedcb, ground ? 27 : 13, 10, .39, .79, 1.65);
      sp.position.set(x, H - .52, z + .84); sp.target = label; scene.add(sp);
    }
    k.cyl(.093,.093,.05,12,'#fff8db',{x,y:H-.54,z:z+.84},'glow');
  });
  if (!productsHere.length && !ground) {
    // Floors without inventory double as a lounge with a city view.
    rug(k,-5,4,7,5,'#3f505c');
    for (const s of [-1,1]) {
      sofa(k,-5+s*2.1,4,-s*Math.PI/2,'#cc9168',2.95);
      solid(-5+s*2.1,4,.95,3);
      plant(k,-5+s*2.18,6.25,.92,'#233236');
    }
    roundTable(k,-5,4,.84,.4,'#af784b');
    solid(-5,4,1.65,1.65);
    npc({ x:-7.08,z:4,ry:Math.PI/2,pose:'sit' });
  }


  // greenery in corners and by the windows
  plant(k, -W / 2 + 1, D / 2 - 1.2, 1.2); plant(k, W / 2 - 1, D / 2 - 1.2, 1.2);
  tallPlant(k, -W / 2 + 7, -D / 2 + 0.8); solid(-W / 2 + 7, -D / 2 + 0.8, 0.8, 0.8);
  if (kind !== 'cafe' && kind !== 'gaming') { tallPlant(k, W / 2 - 0.9, -D / 2 + 0.9); solid(W / 2 - 0.9, -D / 2 + 0.9, 0.8, 0.8); }
  solid(-W / 2 + 1, D / 2 - 1.2, 0.8, 0.8); solid(W / 2 - 1, D / 2 - 1.2, 0.8, 0.8);
  if (ground) {
    rug(k,-7.25,3.8,5.8,3.68,'#56423b');
    sofa(k,-7.45,2.66,0,'#37605e',3.1); solid(-7.45,2.66,3.32,.98);
    sofa(k,-9.51,4.02,Math.PI/2,'#ddba89',1.89); solid(-9.51,4.02,1,2.03);
    roundTable(k,-7.42,4.26,.7,.45,'#a88658'); solid(-7.42,4.26,1.4,1.4);
    floorLamp(k,-9.69,2.19);
    npc({ x:-8.12,z:2.78,ry:0,pose:'sit' });
  }
  // visitors browsing
  npc({ x: -1.8, z: 2.24, ry: -1.94, pose: 'walk', path: [[-1.8, 2.24], [-1.75, -5.8], [-4.68, -5.8], [-4.82, 1.62]] });
  if (productsHere.length > 1) npc({ x: 4.48, z: 3.8, ry: -2.74, pose: 'walk', path: [[4.48, 3.8], [2.34, 2.4], [2.04, 5.6], [4.59, 6.8]] });

  floorFinish(floorMesh.material.map, W, boxes, ground, false, night, quality);
  const furniture = k.build({ shadow: quality === 'high', receive: true });
  scene.add(furniture);

  const rt = roomRuntime({ scene, W, D, H, boxes, spots, npcs, spin, doors, loaders, sun, disposables, picks, floorMesh, r, avatar,
    spawn: ground ? { x: 0, z: 6.98, ry: Math.PI } : { x: -4, z: 7.15, ry: Math.PI }, pitch: ground ? .135 : .189 });
  // Walk up to a display and switch to a close first-person view.
  rt.view.focusProduct = (pid) => {
    const index = productsHere.findIndex(p => p.id === pid);
    if (index < 0) return false;
    const [x,z,angle] = prodSpots[index];
    for (const d of [2.34,2,1.64]) {
      const px = x + Math.sin(angle)*d, pz = z + Math.cos(angle)*d;
      if (!rt.free(px,pz)) continue;
      rt.standAt(px, pz, angle + Math.PI);
      Object.assign(rt.cam,{ yaw:angle, pitch:.165, dist:.83 });
      rt.placeCamera(0); return true;
    }
    return false;
  };
  return rt.view;
}

// People who walk a path, sit or work at a desk. Returns npc({ x, z, ry, pose, path, staff }).
export function npcFactory(scene, npcs, r, accent) {
  return function npc({ x, z, ry = 0, pose = 'walk', path = null, staff = false }) {
    const av = makeAvatar({ backpack: !staff && pose === 'walk', body: staff ? (r() < 0.5 ? '#111111' : accent) : SHIRT[Math.floor(r() * SHIRT.length)], head: SKIN[Math.floor(r() * SKIN.length)] });
    av.position.set(x, 0, z); av.rotation.y = ry;
    if (r() < 0.6) av.userData.bag.visible = false;
    av.userData.pantsMat.color.set(['#2b3440', '#1d1d1d', '#5a4a3a', '#2f3b55', '#d8cfc0'][Math.floor(r() * 5)]);
    if (pose !== 'walk') setPose(av, pose);
    scene.add(av);
    npcs.push({ av, path, i: 0, wait: r() * 3, pose });
    return av;
  };
}

// The walking visitor, the third-person camera that stays inside the room, people on their paths,
// doors that slide open, and the nearest thing you can use. Shared by every interior.
// W, D: room size (the room is centred on 0, 0); H: ceiling height; the glass front is at z = D / 2.
export function roomRuntime({ scene, W, D, H, boxes, spots, npcs, spin = [], doors = [], ticks = [], loaders = [], sun, disposables = [], picks, floorMesh, r, avatar = {}, spawn, pitch = .135, camDist = 5.5 }) {
  const me = makeAvatar(avatar);
  me.position.set(spawn.x, 0, spawn.z); me.rotation.y = spawn.ry; scene.add(me);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 260);
  const cam = { yaw: spawn.yaw ?? 0, pitch, dist: camDist };
  let walkTo = null, speed = 0, nearest = null;

  const free = (x, z, rr = 0.32) => {
    if (Math.abs(x) > W / 2 - rr - 0.1 || Math.abs(z) > D / 2 - rr - 0.1) return false;
    for (const c of boxes) if (Math.abs(x - c.x) < c.hw + rr && Math.abs(z - c.z) < c.hd + rr) return false;
    return true;
  };
  // start free of furniture
  if (!free(me.position.x, me.position.z)) for (let i = 0; i < 40 && !free(me.position.x, me.position.z); i++) me.position.z -= 0.3;

  const target = new THREE.Vector3(), want = new THREE.Vector3();
  function placeCamera(dt) {
    target.set(me.position.x, 1.55, me.position.z);
    // below a shallow angle the camera tilts up (to see the ceiling, the lift sign, the mezzanine) instead of going under the floor
    const orbit = Math.max(0.02, cam.pitch), tilt = Math.max(0, 0.02 - cam.pitch);
    want.set(target.x + Math.sin(cam.yaw) * Math.cos(orbit) * cam.dist, target.y + Math.sin(orbit) * cam.dist, target.z + Math.cos(cam.yaw) * Math.cos(orbit) * cam.dist);
    want.x = Math.max(-W / 2 + 0.3, Math.min(W / 2 - 0.3, want.x));
    want.z = Math.max(-D / 2 + 0.3, Math.min(D / 2 - 0.3, want.z));
    // when a wall pushes the camera in, lower it too, so you keep the same angle instead of looking straight down
    const hd = Math.hypot(want.x - target.x, want.z - target.z);
    if (orbit > 0) want.y = Math.min(want.y, target.y + Math.tan(orbit) * Math.max(hd, 1.2));
    want.y = Math.max(0.4, Math.min(H - 0.25, want.y));
    if (dt === 0) camera.position.copy(want); else camera.position.lerp(want, Math.min(1, dt * 10));
    if (tilt > 0) target.y += Math.tan(Math.min(1.2, tilt * 1.2)) * Math.max(0.8, Math.hypot(camera.position.x - target.x, camera.position.z - target.z));
    camera.lookAt(target);
    me.visible = cam.dist > 1.1;
  }
  placeCamera(0);

  const tmp = new THREE.Vector3();
  const view = {
    scene, camera, picks, floorMesh, height: H, focusProduct: () => false,
    get nearest() { return nearest; },
    walkTo(p) { walkTo = { x: p.x, z: p.z }; },
    look(dx, dy) { cam.yaw += dx; cam.pitch = Math.max(-0.95, Math.min(1.3, cam.pitch + dy)); },
    zoom(d) { cam.dist = Math.max(0.6, Math.min(9, cam.dist * (1 - d * 0.05))); },
    update(dt, t, input = {}) {
      // walk (camera-relative, like outside)
      let ix = input.mx || 0, iz = input.mz || 0; let dir = null;
      if (ix || iz) {
        walkTo = null; const len = Math.hypot(ix, iz); ix /= Math.max(1, len); iz /= Math.max(1, len);
        const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
        dir = tmp.set(ix * c + iz * s, 0, -ix * s + iz * c).multiplyScalar(Math.min(1, len));
      } else if (walkTo) {
        const dx = walkTo.x - me.position.x, dz = walkTo.z - me.position.z, dd = Math.hypot(dx, dz);
        if (dd < 0.4) walkTo = null; else dir = tmp.set(dx / dd, 0, dz / dd);
      }
      const v = input.run ? 5.2 : 3.0;
      if (dir && dir.lengthSq() > 1e-4) {
        const nx = me.position.x + dir.x * v * dt, nz = me.position.z + dir.z * v * dt;
        let moved = false;
        if (free(nx, me.position.z)) { me.position.x = nx; moved = true; }
        if (free(me.position.x, nz)) { me.position.z = nz; moved = true; }
        if (!moved) walkTo = null;
        let d = Math.atan2(dir.x, dir.z) - me.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); me.rotation.y += d * Math.min(1, dt * 12);
        speed = v * dir.length();
        // the camera drifts behind you as you walk
        if (!input.dragging) { let dy = me.rotation.y + Math.PI - cam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); cam.yaw += dy * Math.min(1, dt * 1.2) * (iz < 0 || walkTo ? 1 : 0); }
      } else speed = 0;
      animateAvatar(me, speed, dt);
      // doors slide open when you come close
      for (const d of doors) { const open = Math.hypot(me.position.x, me.position.z - D / 2) < 3.2 ? 1 : 0; const tx = d.s * (0.75 + open * 1.3); d.m.position.x += (tx - d.m.position.x) * Math.min(1, dt * 5); }
      // people
      for (const n of npcs) {
        if (n.path) {
          if (n.wait > 0) { n.wait -= dt; animateAvatar(n.av, 0, dt); continue; }
          const [tx, tz] = n.path[n.i]; const dx = tx - n.av.position.x, dz = tz - n.av.position.z, dd = Math.hypot(dx, dz);
          if (dd < 0.3) { n.i = (n.i + 1) % n.path.length; n.wait = 1.5 + r() * 4; continue; }
          const sx = (dx / dd) * 1.2 * dt, sz = (dz / dd) * 1.2 * dt;
          if (free(n.av.position.x + sx, n.av.position.z + sz, 0.25) && Math.hypot(n.av.position.x + sx - me.position.x, n.av.position.z + sz - me.position.z) > 0.7) { n.av.position.x += sx; n.av.position.z += sz; animateAvatar(n.av, 1.2, dt); }
          else { n.i = (n.i + 1) % n.path.length; animateAvatar(n.av, 0, dt); }
          let d = Math.atan2(dx, dz) - n.av.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); n.av.rotation.y += d * Math.min(1, dt * 6);
        } else animateAvatar(n.av, 0, dt);
      }
      for (const s of spin) s.o.rotation.y += s.v * dt;
      for (const f of ticks) f(dt, t);
      // nearest thing you can use
      // (a spot may set its own reach `r`; the default is 1.9 m)
      let best = null, bs = Infinity;
      for (const s of spots) {
        const d = Math.hypot(s.x - me.position.x, s.z - me.position.z), reach = s.r || 1.9;
        if (d < reach && d - reach < bs) { bs = d - reach; best = s; }
      }
      nearest = best;
      placeCamera(dt);
    },
    resize(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); },
    avatar: me,
    dispose() {
      sun?.shadow?.dispose();
      for (const im of loaders) im.onload = null;
      scene.traverse((o) => {
        if ((o.isMesh || o.isSprite) && !o.userData.keep) {
          o.geometry?.dispose();
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) if (m && !Object.values(KIT_MATS).includes(m) && !m.userData?.shared) { m.map?.dispose(); m.dispose(); }
        }
      });
      for (const d of disposables) d.dispose?.();
    },
  };
  return {
    me, cam, free, placeCamera, view,
    standAt(x, z, ry) { walkTo = null; me.position.set(x, 0, z); me.rotation.y = ry; },
  };
}

function safeHost(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }
function signTex2(title, sub, accent) {
  const c = cv(320, 560), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#121317'; g.fillRect(0, 0, 320, 560);
  g.fillStyle = accent; g.beginPath(); g.arc(160, 150, 70, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.moveTo(130, 180); g.lineTo(190, 120); g.moveTo(150, 118); g.lineTo(192, 118); g.lineTo(192, 160); g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 34px "Space Grotesk", Inter, sans-serif';
  wrap(g, title, 160, 290, 270, 40, 2);
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = '500 26px Inter, sans-serif'; g.fillText(fitText(g, sub, 280), 160, 400);
  g.fillStyle = accent; g.beginPath(); g.roundRect(40, 450, 240, 60, 30); g.fill();
  g.fillStyle = '#fff'; g.font = '700 26px Inter, sans-serif'; g.fillText('Tap or press E', 160, 488);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Where product plinths go, per layout: a gallery row in the lobby, two rows upstairs.
function productSpots(n, ground, kind) {
  if (ground) {
    const slots = kind === 'office'
      ? [[-3.46,.46,.3],[3.32,.46,-.26],[-3.65,-3.28,.38]]
      : [[-3.56,1.02,.39],[-3.67,-2.82,.42],[2.37,-3.02,-.13]];
    return slots.slice(0,n);
  }
  const out = [];
  for (const z of [2,-3.45]) for (const x of [-8.98,-5.92,-2.84,.24]) {
    out.push([x,z,(-4.33 - x)*.05]);
  }
  return out.slice(0,n);
}

// Shared with hqInterior.js (Business City HQ).
export { cv, tex, noise, fitText, wrap, floorTex, wallTex, viewTex, signTex, plaqueTex, at, BX, CY, sofa, chair, officeChair, table, roundTable,
  desk, plant, tallPlant, shelf, counter, rug, floorLamp, pendant, espresso, pastryCase, envFor };
