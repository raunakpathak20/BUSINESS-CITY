// Canvas-generated textures. No image files are needed, so the demo ships as a single file.
import * as THREE from 'three';

const cache = new Map();
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

// One floor of facade per texture tile, so the window grid repeats once per floor.
export function facadeTexture(template, primary, accent, lit = false) {
  const key = `f:${template}:${primary}:${accent}:${lit}`;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(128, 64), g = c.getContext('2d');
  g.fillStyle = primary; g.fillRect(0, 0, 128, 64);
  const win = lit ? '#ffe9a8' : '#24303c';
  const glass = lit ? '#ffd770' : 'rgba(20,40,60,0.55)';
  if (template === 'glass') {
    g.fillStyle = glass; g.fillRect(0, 4, 128, 54);
    g.fillStyle = accent; for (let x = 0; x <= 128; x += 32) g.fillRect(x - 1, 0, 3, 64);
    g.fillRect(0, 58, 128, 6);
  } else if (template === 'brick') {
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let y = 0; y < 64; y += 8) for (let x = (y / 8) % 2 ? -8 : 0; x < 128; x += 16) g.fillRect(x, y, 15, 1);
    g.fillStyle = accent; for (let x = 10; x < 128; x += 30) g.fillRect(x - 2, 14, 22, 36);
    g.fillStyle = win; for (let x = 10; x < 128; x += 30) g.fillRect(x, 16, 18, 32);
  } else if (template === 'neo') {
    g.fillStyle = win; g.fillRect(6, 10, 116, 34);
    g.fillStyle = accent; g.fillRect(0, 50, 128, 5);
    g.fillStyle = primary; for (let x = 6; x < 128; x += 29) g.fillRect(x + 26, 10, 3, 34);
  } else if (template === 'eco') {
    g.fillStyle = win; g.fillRect(4, 8, 120, 36);
    g.fillStyle = accent; g.fillRect(0, 48, 128, 10);
    g.fillStyle = '#5aa45f'; for (let x = 4; x < 128; x += 12) { g.beginPath(); g.arc(x, 48, 5, Math.PI, 0); g.fill(); }
  } else if (template === 'retro') {
    g.fillStyle = accent; g.fillRect(0, 0, 128, 8);
    g.fillStyle = win; for (let x = 8; x < 128; x += 40) { g.beginPath(); g.roundRect(x, 16, 30, 34, [15, 15, 2, 2]); g.fill(); }
  } else {
    g.fillStyle = win; for (let x = 12; x < 128; x += 52) g.fillRect(x, 18, 40, 26);
    g.fillStyle = accent; g.fillRect(0, 60, 128, 4);
  }
  const t = tex(c, true);
  cache.set(key, t);
  return t;
}

function wrapText(g, text, x, y, maxW, lh, maxLines) {
  const words = String(text || '').split(/\s+/); let line = ''; let n = 0;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > maxW && line) { g.fillText(line, x, y); y += lh; line = w; if (++n >= maxLines - 1) break; }
    else line = test;
  }
  if (line && n < maxLines) g.fillText(n >= maxLines - 1 && words.length ? line + '' : line, x, y);
}

export function signTexture(name, accent, statusLabel, statusColor) {
  const c = canvas(512, 128), g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = accent; g.fillRect(0, 0, 14, 128);
  g.fillStyle = '#111'; g.font = '700 46px "Space Grotesk", Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
  let n = name || 'Coming soon';
  while (g.measureText(n).width > 330 && n.length > 3) n = n.slice(0, -2) + '…';
  g.fillText(n, 36, 64);
  if (statusLabel) {
    g.font = '700 26px Inter, system-ui, sans-serif';
    const w = g.measureText(statusLabel).width + 32;
    g.fillStyle = statusColor; g.beginPath(); g.roundRect(512 - w - 20, 40, w, 48, 24); g.fill();
    g.fillStyle = '#fff'; g.fillText(statusLabel, 512 - w - 4, 65);
  }
  return tex(c);
}

export function boardTexture(lines, accent = '#111') {
  const c = canvas(512, 256), g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = accent; g.fillRect(0, 0, 512, 60);
  g.fillStyle = '#fff'; g.font = '700 32px "Space Grotesk", Inter, sans-serif'; g.textBaseline = 'middle';
  g.fillText(String(lines[0] || '').slice(0, 26), 22, 31);
  g.fillStyle = '#111'; g.font = '500 26px Inter, sans-serif'; g.textBaseline = 'alphabetic';
  wrapText(g, lines[1] || '', 22, 110, 470, 34, 4);
  return tex(c);
}

export function billboardTexture(title, sub, accent = '#2f6bff') {
  const c = canvas(512, 256), g = c.getContext('2d');
  g.fillStyle = accent; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#fff'; g.font = '700 52px "Space Grotesk", Inter, sans-serif'; g.textBaseline = 'alphabetic';
  wrapText(g, title, 28, 90, 460, 58, 2);
  g.font = '500 26px Inter, sans-serif'; g.globalAlpha = 0.9;
  wrapText(g, sub, 28, 200, 460, 30, 2);
  return tex(c);
}

export function labelTexture(text, bg = 'rgba(17,17,17,0.82)', fg = '#fff', w = 256, h = 64, size = 28) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.font = `600 ${size}px Inter, system-ui, sans-serif`;
  let t = String(text); while (g.measureText(t).width > w - 24 && t.length > 2) t = t.slice(0, -2) + '…';
  const tw = Math.min(w - 4, g.measureText(t).width + 28);
  g.fillStyle = bg; g.beginPath(); g.roundRect((w - tw) / 2, 6, tw, h - 12, (h - 12) / 2); g.fill();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 1);
  return tex(c);
}

export function productCardTexture(p, accent, img) {
  const c = canvas(256, 320), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 320);
  if (img) {
    const s = Math.min(img.width, img.height);
    g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 190);
  } else {
    g.fillStyle = accent; g.fillRect(0, 0, 256, 190);
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.font = '700 96px "Space Grotesk", Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText((p.name || '?').slice(0, 1).toUpperCase(), 128, 98);
    g.textAlign = 'left';
  }
  if (p.badge) {
    g.font = '700 18px Inter, sans-serif'; const w = g.measureText(p.badge).width + 20;
    g.fillStyle = '#111'; g.beginPath(); g.roundRect(10, 10, w, 30, 15); g.fill();
    g.fillStyle = '#b8f5d0'; g.textBaseline = 'middle'; g.fillText(p.badge, 20, 26);
  }
  g.fillStyle = '#111'; g.textBaseline = 'alphabetic'; g.font = '700 24px Inter, sans-serif';
  let n = p.name; while (g.measureText(n).width > 232 && n.length > 3) n = n.slice(0, -2) + '…';
  g.fillText(n, 12, 226);
  g.font = '500 20px Inter, sans-serif'; g.fillStyle = '#444'; g.fillText(String(p.price || '').slice(0, 22), 12, 256);
  g.fillStyle = accent; g.beginPath(); g.roundRect(12, 272, 232, 36, 18); g.fill();
  g.fillStyle = '#fff'; g.font = '700 18px Inter, sans-serif'; g.textAlign = 'center'; g.fillText('View & buy', 128, 296);
  return tex(c);
}

export function logoTexture(dataUrl, fallbackText, accent, onReady) {
  const c = canvas(256, 256), g = c.getContext('2d');
  const t = tex(c);
  const drawFallback = () => {
    g.fillStyle = accent; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#fff'; g.font = '700 120px "Space Grotesk", Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText((fallbackText || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?', 128, 136);
    t.needsUpdate = true;
  };
  drawFallback();
  if (dataUrl) {
    const im = new Image();
    im.onload = () => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
      const s = Math.max(im.width, im.height); const w = (im.width / s) * 220, h = (im.height / s) * 220;
      g.drawImage(im, 128 - w / 2, 128 - h / 2, w, h); t.needsUpdate = true; onReady && onReady();
    };
    im.src = dataUrl;
  }
  return t;
}

export function groundTextures() {
  if (cache.has('ground')) return cache.get('ground');
  const road = canvas(128, 128), r = road.getContext('2d');
  r.fillStyle = '#3a3d42'; r.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 500; k++) { r.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; r.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  r.fillStyle = '#e8e3d0'; for (let y = 0; y < 128; y += 32) r.fillRect(62, y + 4, 4, 18);
  const plaza = canvas(128, 128), p = plaza.getContext('2d');
  p.fillStyle = '#d9d3c7'; p.fillRect(0, 0, 128, 128);
  p.strokeStyle = 'rgba(0,0,0,0.08)'; p.lineWidth = 2;
  for (let x = 0; x <= 128; x += 32) { p.beginPath(); p.moveTo(x, 0); p.lineTo(x, 128); p.stroke(); p.beginPath(); p.moveTo(0, x); p.lineTo(128, x); p.stroke(); }
  const grass = canvas(128, 128), q = grass.getContext('2d');
  q.fillStyle = '#7fb069'; q.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 900; k++) { q.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '0,40,0'},0.05)`; q.fillRect(Math.random() * 128, Math.random() * 128, 2, 3); }
  const out = { road: tex(road, true), plaza: tex(plaza, true), grass: tex(grass, true) };
  cache.set('ground', out);
  return out;
}
