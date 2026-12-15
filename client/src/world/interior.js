// Inside an HQ. You walk in with your own avatar: real materials (stone, wood, concrete, brick),
// a glass front with the street outside, ceiling light panels, an elevator to other floors,
// staff at work and visitors browsing. The furniture follows the business type, so a café feels
// like a café, a fashion brand like a store, a gaming studio like an arcade, an EV brand like a
// showroom with a car on a turntable. Every product stands on a lit plinth with "View & buy".
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Kit, KIT_MATS, rng, shade } from './geo.js';
import { productCardTexture, logoTexture } from './textures.js';
import { makeAvatar, setPose, animateAvatar } from './avatar.js';
import { vehicleModel } from './vehicles.js';
import { withLook, ANCHORS } from '../../../shared/config.js';
import { wordmarkCanvas, directoryTexture } from './anchors.js';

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
  const S = 1024, c = cv(S, S), g = c.getContext('2d');
  if (kind === 'marble') {
    g.fillStyle = '#e8e4dc'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `hsl(36,12%,${86 + Math.random() * 5}%)`; g.fillRect(i * 256, j * 256, 256, 256); }
    g.lineWidth = 1.2;
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(120,110,100,${0.08 + Math.random() * 0.16})`; g.beginPath();
      let x = Math.random() * S, y = Math.random() * S; g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (Math.random() - 0.3) * 160; y += (Math.random() - 0.5) * 120; g.lineTo(x, y); }
      g.stroke();
    }
    g.strokeStyle = 'rgba(90,80,70,0.35)'; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 256, 0); g.lineTo(i * 256, S); g.stroke(); g.beginPath(); g.moveTo(0, i * 256); g.lineTo(S, i * 256); g.stroke(); }
  } else if (kind === 'wood') {
    const rows = 16;
    for (let r = 0; r < rows; r++) {
      let x = -Math.random() * 300;
      while (x < S) {
        const len = 220 + Math.random() * 260;
        g.fillStyle = `hsl(${28 + Math.random() * 6},${38 + Math.random() * 10}%,${42 + Math.random() * 12}%)`;
        g.fillRect(x, r * (S / rows), len, S / rows);
        g.strokeStyle = 'rgba(60,35,15,0.18)'; g.lineWidth = 1;
        for (let k = 0; k < 4; k++) { const yy = r * (S / rows) + 8 + Math.random() * (S / rows - 16); g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x + len * 0.3, yy + 4, x + len * 0.6, yy - 4, x + len, yy + 1); g.stroke(); }
        g.fillStyle = 'rgba(40,22,10,0.5)'; g.fillRect(x, r * (S / rows), 2, S / rows);
        x += len;
      }
      g.fillStyle = 'rgba(40,22,10,0.45)'; g.fillRect(0, r * (S / rows), S, 2);
    }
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
  const S = 512, c = cv(S, S), g = c.getContext('2d');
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
    g.fillStyle = shade(color, -0.55); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 16; i++) { g.fillStyle = `hsl(30,35%,${36 + Math.random() * 10}%)`; g.fillRect(i * 32 + 4, 0, 24, S); }
    return tex(c, w / 2, 1);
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
  const S = 512, c = cv(S, S), g = c.getContext('2d');
  g.fillStyle = '#f1f0ec'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, S); g.moveTo(0, i * 128); g.lineTo(S, i * 128); g.stroke(); }
  noise(g, S, S, 3000, 0.05);
  return tex(c, W / 2.4, D / 2.4);
}

// What you see through the glass: the street outside (ground floor) or the skyline (upper floors).
function viewTex(seed, high, night) {
  const r = rng(seed), Wc = 2048, Hc = 768, c = cv(Wc, Hc), g = c.getContext('2d');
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
  const c = cv(1600, 640), g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 1600, 640); grd.addColorStop(0, '#0d0f14'); grd.addColorStop(1, shade(b.accent, -0.55));
  g.fillStyle = grd; g.fillRect(0, 0, 1600, 640);
  g.fillStyle = b.accent; g.fillRect(0, 0, 18, 640);
  g.fillStyle = '#fff'; g.font = '700 84px "Space Grotesk", Inter, sans-serif';
  g.fillText(fitText(g, b.board?.headline || b.name, 1460), 70, 150);
  g.font = '400 40px Inter, sans-serif'; g.fillStyle = 'rgba(255,255,255,0.82)';
  wrap(g, b.board?.announcement || b.tagline || 'Welcome to our HQ.', 70, 230, 1460, 52, 3);
  const ms = (b.board?.metrics || []).slice(0, 4);
  ms.forEach((m, k) => {
    const x = 70 + k * 370;
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.roundRect(x, 420, 340, 160, 18); g.fill();
    g.fillStyle = '#fff'; g.font = '700 60px "Space Grotesk", Inter, sans-serif'; g.fillText(fitText(g, m.value, 300), x + 24, 500);
    g.fillStyle = 'rgba(255,255,255,0.65)'; g.font = '500 28px Inter, sans-serif'; g.fillText(fitText(g, m.label, 300), x + 24, 548);
  });
  if (!ms.length) { g.fillStyle = 'rgba(255,255,255,0.5)'; g.font = '500 30px Inter, sans-serif'; g.fillText('Tap the screen to read more', 70, 560); }
  return c;
}

function plaqueTex(title, body, accent, dark = false) {
  const c = cv(800, 560), g = c.getContext('2d');
  g.fillStyle = dark ? '#111318' : '#fbfaf7'; g.fillRect(0, 0, 800, 560);
  g.fillStyle = accent; g.fillRect(48, 56, 80, 8);
  g.fillStyle = dark ? '#fff' : '#111'; g.font = '700 52px "Space Grotesk", Inter, sans-serif'; g.fillText(fitText(g, title, 700), 48, 140);
  g.fillStyle = dark ? 'rgba(255,255,255,0.8)' : '#444'; g.font = '400 30px Inter, sans-serif';
  wrap(g, body, 48, 205, 700, 42, 8);
  return tex(c);
}

function teamTex(team, accent) {
  const c = cv(1024, 512), g = c.getContext('2d');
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
  const c = cv(w, h), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = `700 ${size}px "Space Grotesk", Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(fitText(g, text, w - 30), w / 2, h / 2 + 2);
  return tex(c);
}

function directoryTex(b) {
  const c = cv(512, 768), g = c.getContext('2d');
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
  p(BX(len, 0.22, 0.9), shade(color, -0.25), 'matte', 0, 0.2, 0);
  for (let i = 0; i < 3; i++) p(BX(len / 3 - 0.04, 0.16, 0.78), color, 'matte', (i - 1) * len / 3, 0.39, 0.05);
  p(BX(len, 0.5, 0.2), color, 'matte', 0, 0.55, -0.36);
  p(BX(0.18, 0.36, 0.9), shade(color, -0.1), 'matte', -len / 2 - 0.05, 0.4, 0);
  p(BX(0.18, 0.36, 0.9), shade(color, -0.1), 'matte', len / 2 + 0.05, 0.4, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p(CY(0.03, 0.03, 0.1, 6), '#222', 'metal', sx * (len / 2 - 0.05), 0.05, sz * 0.38);
}
function chair(k, x, z, ry, color) {
  const p = at(k, x, z, ry);
  p(BX(0.46, 0.06, 0.46), color, 'matte', 0, 0.46, 0);
  p(BX(0.46, 0.46, 0.05), color, 'matte', 0, 0.72, -0.21);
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
function plant(k, x, z, s = 1, pot = '#f3f1ec') {
  k.cyl(0.32 * s, 0.26 * s, 0.6 * s, 14, pot, { x, y: 0.3 * s, z });
  k.cyl(0.29 * s, 0.29 * s, 0.02, 14, '#3a2a1c', { x, y: 0.6 * s, z });
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, rr = i === 0 ? 0 : 0.28 * s;
    k.sphere((0.32 + (i % 3) * 0.06) * s, i % 2 ? '#3d7a3f' : '#4f8f45', { x: x + Math.cos(a) * rr, y: (0.95 + (i % 3) * 0.35) * s + (i === 0 ? 0.5 * s : 0), z: z + Math.sin(a) * rr }, 'leaf', 7, 5);
  }
}
function tallPlant(k, x, z) {
  k.cyl(0.35, 0.3, 0.8, 14, '#2c2c2c', { x, y: 0.4, z });
  k.cyl(0.04, 0.05, 1.6, 6, '#5a4632', { x, y: 1.6, z });
  for (let i = 0; i < 9; i++) { const a = i * 0.7; k.add(new THREE.ConeGeometry(0.22, 0.9, 5), i % 2 ? '#2f6b34' : '#3f8240', 'leaf', { x: x + Math.cos(a) * 0.35, y: 1.9 + (i % 3) * 0.3, z: z + Math.sin(a) * 0.35, rx: Math.sin(a) * 0.9, rz: -Math.cos(a) * 0.9 }); }
}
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

export function buildInterior(b0, floor, { renderer, night = 0, quality = 'high', avatar = {} } = {}) {
  const b = withLook(b0);
  const r = rng(b.id + ':' + floor);
  const kind = KIND[b.category] || 'office';
  const ground = floor === 1;
  const anchor = b.anchor ? ANCHORS.find((a) => a.id === b.anchor) : null;
  const grand = !!anchor && ground; // anchor HQs get a double-height lobby
  const H = grand ? 9 : ground ? 6 : 4.2;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(night > 0.5 ? 0x0b1020 : 0xdfe9f2);
  if (renderer) { scene.environment = envFor(renderer); scene.environmentIntensity = 0.5; }
  const picks = [];       // meshes you can click
  const spots = [];       // interactive points for the E prompt: { x, z, pick, label }
  const boxes = [];       // colliders: { x, z, hw, hd }
  const npcs = [];        // { av, mode, path, t }
  const spin = [];        // objects that turn
  const disposables = [];
  const k = new Kit();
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
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0x8a8070, 0.35 + 0.35 * dayF));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4 * dayF + 0.05);
  sun.position.set(-8, 16, D / 2 + 14); sun.target.position.set(2, 0, -4);
  if (quality === 'high' && dayF > 0.2) {
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  }
  scene.add(sun, sun.target);
  for (const [x, z] of [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5], [6.5, 6.5]]) {
    const pl = new THREE.PointLight(0xffe6c4, (grand ? 70 : ground ? 38 : 24) * (0.7 + night * 0.6), grand ? 26 : 20, 2); pl.position.set(x, H - 0.4, z); scene.add(pl);
  }

  // ----- Shell: floor, walls, ceiling -----
  const floorKind = !ground && kind === 'office' ? 'carpet' : FLOOR_OF[b.template] || 'terrazzo';
  const roughF = { marble: 0.14, terrazzo: 0.22, concrete: 0.32, wood: 0.38, dark: 0.26, carpet: 0.95 }[floorKind];
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std({ map: floorTex(floorKind), roughness: roughF, metalness: 0.0 }));
  floorMesh.rotation.x = -Math.PI / 2; floorMesh.receiveShadow = true; scene.add(floorMesh);
  const wallKind = WALL_OF[b.template] || 'plaster';
  const wallCol = b.template === 'arcade' ? '#2a2a33' : '#efece6';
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
  // ceiling light panels and downlights
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    if (ground) k.box(1.2, 0.03, 1.2, '#fffaf0', { x: i * 4.8, y: H - 0.02, z: j * 4.8 }, 'glow');
    else k.box(0.3, 0.03, 3.2, '#fffaf0', { x: i * 4.8, y: H - 0.02, z: j * 4.8 }, 'glow');
  }
  // structural columns
  for (const [x, z] of [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5], [6.5, 6.5]]) {
    k.box(0.7, H, 0.7, b.template === 'arcade' ? '#24242c' : '#f3f1ec', { x, y: H / 2, z });
    k.box(0.72, 0.1, 0.72, '#2a2a2a', { x, y: 0.05, z });
    if (b.template === 'arcade') k.box(0.06, H - 0.4, 0.06, b.accent, { x: x + 0.36, y: H / 2, z: z + 0.36 }, 'glow');
    solid(x, z, 0.7, 0.7);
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
  const boardW = ground ? 10 : 6, boardH = boardW * 0.4;
  const board = plane(boardW, boardH, basic(boardTexx, { color: new THREE.Color().setScalar(0.92) }));
  board.position.set(0, ground ? 3.6 : 1.95, -D / 2 + 0.06); scene.add(board);
  k.box(boardW + 0.16, boardH + 0.16, 0.06, '#111', { x: 0, y: board.position.y, z: -D / 2 + 0.03 }, 'metal');
  pickable(board, { type: 'board' }, 'Read the board', 0, -D / 2 + (ground ? 7.5 : 3));
  const logoMat = basic(logoTexture(b.logo, b.name, b.accent, () => { logoMat.needsUpdate = true; }));
  const flTag = plane(ground ? 3 : 2.4, ground ? 0.6 : 0.5, basic(signTex(ground ? `${b.name}` : `Floor ${floor}`, '#111', '#fff', 768, 160, 70)));

  if (ground) {
    // reception desk with the logo on its front, and a receptionist
    const rz = -D / 2 + 4.2;
    k.box(5, 1.1, 1, '#f5f3ee', { x: 0, y: 0.55, z: rz });
    k.box(5.2, 0.06, 1.15, '#1d1d1d', { x: 0, y: 1.13, z: rz }, 'metal');
    k.box(5, 0.04, 0.02, b.accent, { x: 0, y: 0.08, z: rz + 0.51 }, 'glow');
    k.box(1.4, 0.03, 0.02, '#fff', { x: 0, y: 1.0, z: rz + 0.51 });
    const logo = plane(0.8, 0.8, logoMat); logo.position.set(-1.4, 0.62, rz + 0.51); scene.add(logo);
    flTag.position.set(0.9, 0.62, rz + 0.512); flTag.scale.setScalar(0.6); scene.add(flTag);
    desk(k, 1.2, rz - 0.9, Math.PI, '#9fc3ff'); officeChair(k, 1.2, rz - 1.5, Math.PI, '#222');
    solid(0, rz, 5.2, 1.2); solid(1.2, rz - 0.9, 1.6, 0.8);
    npc({ x: 1.2, z: rz - 1.55, ry: 0, pose: 'type', staff: true });
    plant(k, -3.2, rz, 0.9); plant(k, 3.2, rz, 0.9);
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
    story.rotation.y = Math.PI / 2; story.position.set(-W / 2 + 0.05, 2.1, 5.2); scene.add(story);
    k.box(0.05, 2.36, 3.32, '#1a1a1a', { x: -W / 2 + 0.025, y: 2.1, z: 5.2 });
    pickable(story, { type: 'story' }, 'Read the founder story', -W / 2 + 1.6, 5.2);
    const team = plane(4, 2, std({ map: teamTex(b.team, b.accent), roughness: 0.6 }));
    team.rotation.y = Math.PI / 2; team.position.set(-W / 2 + 0.05, 2.1, 9.6); scene.add(team);
    k.box(0.05, 2.12, 4.12, '#1a1a1a', { x: -W / 2 + 0.025, y: 2.1, z: 9.6 });
  }

  // ----- Right side: jobs screen, perk kiosk, website totem, data room -----
  const jobsX = ground ? W / 2 - 0.06 : W / 2 - 3;
  if (grand) {
    const sv = plane(2.6, 3.9, basic(directoryTexture(anchor, 0)));
    sv.rotation.y = -Math.PI / 2; sv.position.set(W / 2 - 0.06, 2.6, -7.5); scene.add(sv);
    k.box(0.06, 4.02, 2.72, '#0d0d0d', { x: W / 2 - 0.03, y: 2.6, z: -7.5 }, 'metal');
    pickable(sv, { type: 'board' }, 'See all services in this HQ', W / 2 - 1.6, -7.5);
  } else if (ground) {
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
  const productsHere = ground ? b.products.slice(0, 3) : b.products.filter((p) => Math.min(p.floor || 2, b.floors) === floor).slice(0, 8);
  const accent = b.accent;
  const zone = { x0: 1, x1: W / 2 - 1, z0: -D / 2 + 1, z1: D / 2 - 5 }; // right half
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
    // lounge by the window
    rug(k, 7.5, 6.2, 5, 3.4, shade(accent, -0.45));
    sofa(k, 7.5, 8.2, Math.PI, '#d9d4cc', 2.6); sofa(k, 5.1, 6.2, -Math.PI / 2, '#d9d4cc', 1.8); chair(k, 9.9, 6.2, Math.PI / 2, accent);
    table(k, 7.5, 6.2, 1.4, 0.8, 0.42, '#3a2f27'); floorLamp(k, 10.6, 8.8);
    solid(7.5, 8.2, 2.9, 1); solid(5.1, 6.2, 1, 2.1); solid(7.5, 6.2, 1.4, 0.8);
    npc({ x: 7.2, z: 8.1, ry: Math.PI, pose: 'sit' });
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

  // ----- Products on lit plinths with "View & buy" -----
  const prodSpots = productSpots(productsHere.length, ground, kind).map(([x, z, ry]) => [x, z, ground ? ry : Math.atan2(-W / 2 + 2.2 - x, -1.7 - z) * 0.6]);
  const loaders = [];
  productsHere.forEach((p, i) => {
    const [x, z, ry] = prodSpots[i];
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const ped = new THREE.Mesh(CY(0.55, 0.6, 0.9, 32), std({ color: 0xf6f5f2, roughness: 0.25, metalness: 0.05 })); ped.position.y = 0.45; ped.castShadow = ped.receiveShadow = true; g.add(ped);
    const ringM = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.02, 6, 40), basic(null, { color: new THREE.Color(accent) })); ringM.rotation.x = Math.PI / 2; ringM.position.y = 0.9; g.add(ringM);
    const cardMat = new THREE.MeshStandardMaterial({ map: productCardTexture(p, accent, null), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.12 });
    cardMat.emissiveMap = cardMat.map; disposables.push(cardMat, cardMat.map);
    if (p.image) { const im = new Image(); im.onload = () => { cardMat.map.dispose(); cardMat.map = cardMat.emissiveMap = productCardTexture(p, accent, im); cardMat.needsUpdate = true; disposables.push(cardMat.map); }; im.src = p.image; loaders.push(im); }
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), cardMat); card.position.set(0, 1.55, 0); g.add(card);
    const easel = new THREE.Mesh(BX(0.86, 1.06, 0.03), KIT_MATS.metal); easel.position.set(0, 1.55, -0.03); g.add(easel);
    const stem = new THREE.Mesh(BX(0.04, 0.2, 0.04), KIT_MATS.metal); stem.position.set(0, 0.98, -0.03); g.add(stem);
    scene.add(g); solid(x, z, 1.2, 1.2);
    pickable(g, { type: 'product', id: p.id }, `View & buy: ${p.name}`, x + Math.sin(ry) * 1.3, z + Math.cos(ry) * 1.3);
    if (quality === 'high' && i < 4) {
      const sp = new THREE.SpotLight(0xfff4e0, 30, 9, 0.38, 0.6, 1.6); sp.position.set(x, H - 0.1, z + 0.4); sp.target = card; scene.add(sp);
    }
    k.cyl(0.08, 0.08, 0.05, 12, '#fffaf0', { x, y: H - 0.03, z: z + 0.4 }, 'glow');
  });
  if (!productsHere.length && !ground) {
    const s = plane(4, 1.4, basic(signTex(b.isOwner ? 'Empty floor: add products in Edit HQ' : 'This floor is being set up', '#1a1a1a', '#fff', 1024, 160, 46)));
    s.position.set(-2, 1.8, 2); scene.add(s);
  }

  // greenery in corners and by the windows
  plant(k, -W / 2 + 1, D / 2 - 1.2, 1.2); plant(k, W / 2 - 1, D / 2 - 1.2, 1.2);
  tallPlant(k, -W / 2 + 7, -D / 2 + 0.8); solid(-W / 2 + 7, -D / 2 + 0.8, 0.8, 0.8);
  if (kind !== 'cafe' && kind !== 'gaming') { tallPlant(k, W / 2 - 0.9, -D / 2 + 0.9); solid(W / 2 - 0.9, -D / 2 + 0.9, 0.8, 0.8); }
  solid(-W / 2 + 1, D / 2 - 1.2, 0.8, 0.8); solid(W / 2 - 1, D / 2 - 1.2, 0.8, 0.8);
  // a bench for visitors in the lobby
  if (ground && kind !== 'cafe') { k.box(2.4, 0.08, 0.5, '#6b4a33', { x: -6, y: 0.46, z: 2 }); k.box(2.2, 0.42, 0.42, '#2a2a2a', { x: -6, y: 0.21, z: 2 }, 'metal'); solid(-6, 2, 2.4, 0.6); npc({ x: -6, z: 2, ry: 0, pose: 'sit' }); }
  // visitors browsing
  npc({ x: -2, z: 4, pose: 'walk', path: [[-2, 4], [2, -2], [-3, -6], [-8, 0], [-4, 7]] });
  if (productsHere.length > 1) npc({ x: 3, z: 0, pose: 'walk', path: [[3, 0], [-3, 2], [-1, 8], [4, 5]] });

  if (grand) {
    // the company name, big, above the board, on a dark band
    const wm = wordmarkCanvas(anchor, 1536, 288, true);
    const wmT = tex(wm); const wmW = 13, wmH = wmW * 288 / 1536;
    const wmP = plane(wmW, wmH, basic(wmT)); wmP.position.set(0, 7.1, -D / 2 + 0.07); scene.add(wmP);
    k.box(wmW + 0.3, wmH + 0.3, 0.06, '#0d0f12', { x: 0, y: 7.1, z: -D / 2 + 0.035 }, 'metal');
    // a light ring hanging over a round planter bench in the middle of the lobby
    const ringG = new THREE.TorusGeometry(2.7, 0.07, 8, 96);
    const ringMesh = new THREE.Mesh(ringG, basic(null, { color: new THREE.Color(anchor.glow) })); ringMesh.rotation.x = Math.PI / 2; ringMesh.position.set(0, H - 2.4, 4.6); scene.add(ringMesh);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; k.cyl(0.01, 0.01, 2.4, 4, '#888', { x: Math.cos(a) * 2.7, y: H - 1.2, z: 4.6 + Math.sin(a) * 2.7 }, 'metal'); }
    k.cyl(1.45, 1.5, 0.46, 40, '#e9e5dd', { x: 0, y: 0.23, z: 4.6 });
    k.cyl(1.2, 1.2, 0.5, 40, '#3c2e22', { x: 0, y: 0.48, z: 4.6 });
    // low planting, so the board and the name stay in view as you walk in
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; k.sphere(0.42 + (i % 3) * 0.08, ['#4f7d3a', '#5d8f45', '#46713a'][i % 3], { x: Math.cos(a) * 0.75, y: 0.95, z: 4.6 + Math.sin(a) * 0.75 }, 'leaf'); }
    k.sphere(0.5, '#6a9a4c', { x: 0, y: 1.15, z: 4.6 }, 'leaf');
    solid(0, 4.6, 3, 3);
    npc({ x: 1.45, z: 4.6, ry: Math.PI / 2, pose: 'sit' }); npc({ x: -1.45, z: 4.6, ry: -Math.PI / 2, pose: 'sit' });
    // accent light lines in the ceiling, running to the back wall
    for (const x of [-4.8, 4.8]) k.box(0.08, 0.04, D - 4, anchor.accent === '#111111' ? '#ffffff' : anchor.accent, { x, y: H - 0.04, z: 0 }, 'glow');
    // a staff host at the services wall
    npc({ x: W / 2 - 2, z: -5.6, ry: -Math.PI / 2, pose: 'walk', staff: true });
  }

  const furniture = k.build({ shadow: quality === 'high', receive: true });
  scene.add(furniture);

  // ----- People -----
  function npc({ x, z, ry = 0, pose = 'walk', path = null, staff = false }) {
    const av = makeAvatar({ body: staff ? (r() < 0.5 ? '#111111' : b.accent) : SHIRT[Math.floor(r() * SHIRT.length)], head: SKIN[Math.floor(r() * SKIN.length)] });
    av.position.set(x, 0, z); av.rotation.y = ry;
    if (r() < 0.6) av.userData.bag.visible = false;
    av.userData.pantsMat.color.set(['#2b3440', '#1d1d1d', '#5a4a3a', '#2f3b55', '#d8cfc0'][Math.floor(r() * 5)]);
    if (pose !== 'walk') setPose(av, pose);
    scene.add(av);
    npcs.push({ av, path, i: 0, wait: r() * 3, pose });
  }

  // ----- The visitor (you) -----
  const me = makeAvatar(avatar); me.userData.bag.visible = false;
  const spawn = ground ? { x: 0, z: D / 2 - 4.2, ry: Math.PI } : { x: -W / 2 + 2.2, z: -1.7, ry: Math.PI / 2 };
  me.position.set(spawn.x, 0, spawn.z); me.rotation.y = spawn.ry; scene.add(me);

  // ----- Camera (third person, stays inside the room) -----
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 260);
  const cam = { yaw: ground ? 0 : -Math.PI / 2, pitch: 0.24, dist: 5.6 };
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
    want.set(target.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, target.y + Math.sin(cam.pitch) * cam.dist, target.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist);
    want.x = Math.max(-W / 2 + 0.3, Math.min(W / 2 - 0.3, want.x));
    want.z = Math.max(-D / 2 + 0.3, Math.min(D / 2 - 0.3, want.z));
    // when a wall pushes the camera in, lower it too, so you keep the same angle instead of looking straight down
    const hd = Math.hypot(want.x - target.x, want.z - target.z);
    if (cam.pitch > 0) want.y = Math.min(want.y, target.y + Math.tan(cam.pitch) * Math.max(hd, 1.2));
    want.y = Math.max(0.4, Math.min(H - 0.25, want.y));
    if (dt === 0) camera.position.copy(want); else camera.position.lerp(want, Math.min(1, dt * 10));
    camera.lookAt(target);
    me.visible = cam.dist > 1.1;
  }
  placeCamera(0);

  const tmp = new THREE.Vector3();
  return {
    scene, camera, picks, floorMesh, height: H,
    get nearest() { return nearest; },
    walkTo(p) { walkTo = { x: p.x, z: p.z }; },
    look(dx, dy) { cam.yaw += dx; cam.pitch = Math.max(-0.35, Math.min(1.1, cam.pitch + dy)); },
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
      // nearest thing you can use
      let best = null, bd = 1.9;
      for (const s of spots) { const d = Math.hypot(s.x - me.position.x, s.z - me.position.z); if (d < bd) { bd = d; best = s; } }
      nearest = best;
      placeCamera(dt);
    },
    resize(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); },
    avatar: me,
    dispose() {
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
}

function safeHost(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }
function signTex2(title, sub, accent) {
  const c = cv(320, 560), g = c.getContext('2d');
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
    const z = kind === 'office' ? -1.5 : -1.5;
    const xs = kind === 'office' ? [-3, 0, 3] : [-4.5, -2, 0.5];
    return xs.slice(0, n).map((x) => [x, z, 0]);
  }
  const out = [];
  const cols = kind === 'office' ? [-8.5, -5.5, -2.5] : [-8.5, -5.5, -2.5, 0.5];
  const rows = [3.5, 8];
  for (const z of rows) for (const x of cols) out.push([x, z, 0]);
  return out.slice(0, n);
}
