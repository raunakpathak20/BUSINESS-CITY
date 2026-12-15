// Procedural facades. Each building gets three matching textures drawn on canvas:
//   map       - what you see by day (wall material, window frames, glass)
//   emissive  - which windows are lit at night (random per building, like real offices)
//   rm        - roughness (green) and metalness (blue): glass is smooth and reflective, walls are not
// One tile covers 4 bays x 4 floors, so the pattern rarely looks repeated.
import * as THREE from 'three';
import { rng, shade } from './geo.js';

// The same compact skyline is shared by all glass surfaces, including Fast
// graphics which skip the expensive prefiltered environment map.
export const cityReflection = { value: null };
export const BAY = 3.5, FLOOR = 4.5, TILE_W = BAY * 4, TILE_H = FLOOR * 4;
const PX = 512; // canvas size; 128 px per bay and per floor

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

function noise(g, w, h, alpha, n = 2200, seed = Math.random) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = seed() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    g.fillRect(seed() * w, seed() * h, 1 + seed() * 3, 1 + seed() * 3);
  }
}

// Wall surface for a facade material.
function paintWall(g, facade, primary, trim, R) {
  g.fillStyle = primary; g.fillRect(0, 0, PX, PX);
  if (facade === 'brick') {
    for (let y = 0; y < PX; y += 8) for (let x = (y / 8) % 2 ? -10 : 0; x < PX; x += 20) {
      g.fillStyle = shade(primary, (R() - 0.5) * 0.25); g.fillRect(x + 1, y + 1, 18, 6);
    }
    g.fillStyle = 'rgba(230,220,205,0.35)';
    for (let y = 0; y < PX; y += 8) g.fillRect(0, y, PX, 1);
  } else if (facade === 'stone') {
    for (let y = 0; y < PX; y += 32) for (let x = (y / 32) % 2 ? -32 : 0; x < PX; x += 64) {
      g.fillStyle = shade(primary, (R() - 0.5) * 0.12); g.fillRect(x + 1, y + 1, 62, 30);
    }
    noise(g, PX, PX, 0.05, 3000, R);
  } else if (facade === 'metal') {
    for (let x = 0; x < PX; x += 32) { g.fillStyle = shade(primary, (x / 32) % 2 ? 0.04 : -0.04); g.fillRect(x, 0, 32, PX); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 0, 1, PX); }
  } else if (facade === 'wood') {
    for (let x = 0; x < PX; x += 10) { g.fillStyle = shade(primary, (R() - 0.5) * 0.3); g.fillRect(x, 0, 9, PX); }
    noise(g, PX, PX, 0.06, 2500, R);
  } else if (facade === 'glass') {
    const gr = g.createLinearGradient(0, 0, 0, PX); gr.addColorStop(0, shade(primary, -0.45)); gr.addColorStop(1, shade(primary, -0.6));
    g.fillStyle = gr; g.fillRect(0, 0, PX, PX);
  } else { // concrete
    noise(g, PX, PX, 0.04, 4000, R);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let y = 0; y < PX; y += 128) g.fillRect(0, y, PX, 1);
    for (let x = 0; x < PX; x += 64) g.fillRect(x, 0, 1, PX);
  }
}

const LIT = ['#ffe2b0', '#fff3dc', '#ffd38a', '#e8f1ff', '#fff8ee'];

// Draw one window and record it in the emissive and rm maps.
function win(ctx, x, y, w, h, opts) {
  const { g, e, r, glass, trim, R, glow, arched, lit = 0.52 } = { ...ctx, ...opts };
  const shape = (c) => {
    c.beginPath();
    if (arched) { c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.closePath(); }
    else c.rect(x, y, w, h);
  };
  // frame
  g.fillStyle = trim; g.save(); g.translate(0, 0); shape(g); g.fill(); g.restore();
  const inset = 4;
  const gx = x + inset, gy = y + inset, gw = w - inset * 2, gh = h - inset * 2;
  const grad = g.createLinearGradient(gx, gy, gx + gw * 0.4, gy + gh);
  grad.addColorStop(0, shade(glass, 0.18)); grad.addColorStop(0.5, glass); grad.addColorStop(1, shade(glass, -0.25));
  g.fillStyle = grad;
  g.beginPath();
  if (arched) { g.moveTo(gx, gy + gh); g.lineTo(gx, gy + gw / 2); g.arc(gx + gw / 2, gy + gw / 2, gw / 2, Math.PI, 0); g.lineTo(gx + gw, gy + gh); g.closePath(); }
  else g.rect(gx, gy, gw, gh);
  g.fill();
  g.fillStyle = 'rgba(6,16,28,.38)'; g.fillRect(gx, gy, gw, 5);
  g.fillRect(gx, gy, 4, gh);
  g.fillStyle = 'rgba(196,222,244,.35)'; g.fillRect(gx, gy + gh - 2, gw, 2);
  // blinds in some windows by day
  if (R() < 0.25) { g.fillStyle = 'rgba(235,230,220,0.55)'; g.fillRect(gx, gy, gw, gh * (0.2 + R() * 0.5)); }
  // mullion
  g.fillStyle = trim; if (gw > 40) g.fillRect(gx + gw / 2 - 1.5, gy, 3, gh);
  // roughness/metalness: smooth, reflective glass
  r.fillStyle = 'rgb(0,18,215)';
  r.beginPath(); if (arched) { r.moveTo(gx, gy + gh); r.lineTo(gx, gy + gw / 2); r.arc(gx + gw / 2, gy + gw / 2, gw / 2, Math.PI, 0); r.lineTo(gx + gw, gy + gh); r.closePath(); } else r.rect(gx, gy, gw, gh); r.fill();
  // night: about half the offices have lights on (look.lit), in slightly different whites
  if (R() < lit) {
    const c = R() < 0.25 ? glow : LIT[Math.floor(R() * LIT.length)];
    const eg = e.createLinearGradient(gx, gy, gx, gy + gh); eg.addColorStop(0, c); eg.addColorStop(1, shade(c, -0.35));
    e.fillStyle = eg; e.globalAlpha = 0.55 + R() * 0.45;
    e.fillRect(gx, gy, gw, gh);
    if (R() < 0.3) { e.fillStyle = 'rgba(0,0,0,0.6)'; e.fillRect(gx + gw * R() * 0.6, gy + gh * 0.35, gw * 0.18, gh * 0.65); } // a person or plant
    e.globalAlpha = 1;
  }
}

export function makeFacade(look, seed) {
  const R = rng(seed + look.facade + look.windows + look.primary);
  const c = cv(PX, PX), ce = cv(256, 256), cr = cv(256, 256);
  const g = c.getContext('2d', { willReadFrequently: true }), e0 = ce.getContext('2d', { willReadFrequently: true }), r0 = cr.getContext('2d', { willReadFrequently: true });
  // emissive and rm maps are drawn at half resolution through a scale
  e0.scale(0.5, 0.5); r0.scale(0.5, 0.5);
  e0.fillStyle = '#000'; e0.fillRect(0, 0, PX, PX);
  const wallMetal = look.facade === 'metal' ? 120 : look.facade === 'glass' ? 190 : 0;
  const wallRough = look.facade === 'metal' ? 120 : look.facade === 'glass' ? 40 : 225;
  r0.fillStyle = `rgb(0,${wallRough},${wallMetal})`; r0.fillRect(0, 0, PX, PX);

  const primary = look.primary || '#cccccc', trim = look.trim || '#2b2b2b', accent = look.accent || '#2f6bff';
  const glass = look.facade === 'glass' ? shade(primary, -0.55) : '#2e3d4a';
  paintWall(g, look.facade, primary, trim, R);
  const ctx = { g, e: e0, r: r0, glass, trim, R, glow: look.glow || '#ffd98a', lit: look.lit ?? 0.52 };
  const B = 128, F = 128; // px per bay / floor

  for (let f = 0; f < 4; f++) {
    const y0 = PX - (f + 1) * F; // canvas y grows down; floor 0 at the bottom
    if (look.windows === 'curtain') {
      // full-height glazing with slab bands and thin mullions
      for (let b = 0; b < 4; b++) win(ctx, b * B, y0 + 10, B, F - 10, {});
      g.fillStyle = look.facade === 'glass' ? shade(primary, -0.2) : trim; g.fillRect(0, y0, PX, 10);
      r0.fillStyle = 'rgb(0,90,120)'; r0.fillRect(0, y0, PX, 10);
      g.fillStyle = trim; for (let b = 0; b <= 4; b++) g.fillRect(b * B - 2, y0, 4, F);
    } else if (look.windows === 'ribbon') {
      g.fillStyle = 'rgba(0,0,0,0.0)';
      for (let b = 0; b < 4; b++) win(ctx, b * B, y0 + 34, B, 62, {});
      g.fillStyle = shade(primary, -0.08); g.fillRect(0, y0 + 96, PX, 4); // sill line
      g.fillStyle = accent; g.globalAlpha = 0.85; g.fillRect(0, y0 + F - 6, PX, 3); g.globalAlpha = 1;
    } else if (look.windows === 'arched') {
      for (let b = 0; b < 4; b++) {
        win(ctx, b * B + 30, y0 + 22, 68, 92, { arched: true });
        g.fillStyle = shade(primary, -0.12); g.fillRect(b * B + 24, y0 + 112, 80, 6); // sill
        g.fillStyle = shade(primary, 0.08); g.fillRect(b * B, y0, 10, F); // pilaster
      }
      g.fillStyle = shade(primary, -0.15); g.fillRect(0, y0, PX, 5);
    } else { // grid: punched windows
      for (let b = 0; b < 4; b++) {
        win(ctx, b * B + 22, y0 + 26, 84, 78, {});
        g.fillStyle = shade(primary, -0.18); g.fillRect(b * B + 18, y0 + 104, 92, 5); // sill
        if (look.facade === 'brick') { g.fillStyle = shade(primary, -0.25); g.fillRect(b * B + 18, y0 + 18, 92, 8); } // lintel
      }
    }
  }
  noise(g, PX, PX, 0.025, 1500, R); // grime
  const map = toTex(c), emissiveMap = toTex(ce), rmMap = toTex(cr, false);
  return { map, emissiveMap, rmMap };
}

export function facadeMaterial(look, seed) {
  const { map, emissiveMap, rmMap } = makeFacade(look, seed);
  return new THREE.MeshStandardMaterial({
    map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0,
    roughnessMap: rmMap, metalnessMap: rmMap, roughness: 1, metalness: 1, envMapIntensity: 1,
  });
}

// Ground floor frontage, drawn across the whole building width (one tile).
export function groundTexture(look, width, name) {
  const W = 1024, H = 256;
  const c = cv(W, H), g = c.getContext('2d', { willReadFrequently: true });
  const ce = cv(W / 2, H / 2), e = ce.getContext('2d', { willReadFrequently: true }); e.scale(0.5, 0.5); e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  const cr = cv(W / 2, H / 2), r = cr.getContext('2d', { willReadFrequently: true }); r.scale(0.5, 0.5); r.fillStyle = 'rgb(0,210,20)'; r.fillRect(0, 0, W, H);
  const R = rng(name + look.ground);
  const trim = look.trim || '#2b2b2b', accent = look.accent || '#2f6bff', glow = look.glow || '#ffd98a';
  g.fillStyle = look.ground === 'studio' ? shade(look.primary || '#888', -0.1) : '#2a2f35'; g.fillRect(0, 0, W, H);
  const pane = (x, y, w, h, inside) => {
    const gr = g.createLinearGradient(x, y, x + w * 0.5, y + h); gr.addColorStop(0, '#5b6b78'); gr.addColorStop(0.6, '#26323c'); gr.addColorStop(1, '#1b232a');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    inside && inside(x, y, w, h);
    r.fillStyle = 'rgb(0,10,220)'; r.fillRect(x, y, w, h);
    e.fillStyle = shade(glow, -0.1); e.globalAlpha = 0.85; e.fillRect(x, y, w, h); e.globalAlpha = 1;
    g.fillStyle = trim; g.fillRect(x - 3, y, 6, h); g.fillRect(x + w - 3, y, 6, h);
  };
  const people = (x, y, w, h) => { for (let k = 0; k < 3; k++) { if (R() < 0.5) continue; const px = x + R() * (w - 30); g.fillStyle = `rgba(20,20,20,0.55)`; g.fillRect(px, y + h - 90, 22, 90); g.beginPath(); g.arc(px + 11, y + h - 100, 11, 0, 7); g.fill(); } };
  if (look.ground === 'shop') {
    for (let x = 30; x < W - 60; x += 240) pane(x, 70, 210, 170, (px, py, pw, ph) => {
      // display shelves with products
      g.fillStyle = '#d8cfc0'; g.fillRect(px, py + ph - 40, pw, 6); g.fillRect(px, py + ph - 95, pw, 6);
      for (let k = 0; k < 6; k++) { g.fillStyle = [accent, '#f2efe9', shade(accent, 0.4), '#222'][k % 4]; g.fillRect(px + 12 + k * 32, py + ph - 70 - (k % 2) * 8, 20, 30 + (k % 2) * 8); g.fillRect(px + 16 + k * 32, py + ph - 124, 18, 28); }
    });
  } else if (look.ground === 'cafe') {
    for (let x = 30; x < W - 60; x += 240) pane(x, 70, 210, 170, (px, py, pw, ph) => {
      g.fillStyle = '#6b4a32'; g.fillRect(px, py + ph - 50, pw, 50); // counter
      for (let k = 0; k < 5; k++) { g.fillStyle = '#e9dcc8'; g.beginPath(); g.arc(px + 25 + k * 40, py + 40, 12, 0, 7); g.fill(); } // pendant lights
      e.fillStyle = '#ffcf87'; for (let k = 0; k < 5; k++) { e.beginPath(); e.arc(px + 25 + k * 40, py + 40, 14, 0, 7); e.fill(); }
      people(px, py, pw, ph);
    });
  } else if (look.ground === 'showroom') {
    pane(20, 20, W - 40, 220, (px, py, pw, ph) => {
      g.fillStyle = '#e8e8e8'; g.fillRect(px, py + ph - 30, pw, 30); // bright floor
      g.fillStyle = accent; g.beginPath(); g.ellipse(px + pw / 2, py + ph - 30, 180, 18, 0, 0, 7); g.fill();
      g.fillStyle = '#ddd'; g.fillRect(px + pw / 2 - 110, py + ph - 90, 220, 50); g.fillRect(px + pw / 2 - 60, py + ph - 120, 120, 34);
      g.fillStyle = '#111'; for (const dx of [-70, 70]) { g.beginPath(); g.arc(px + pw / 2 + dx, py + ph - 40, 18, 0, 7); g.fill(); }
      people(px, py, pw, ph);
    });
    for (let x = 20; x < W; x += 164) { g.fillStyle = trim; g.fillRect(x, 20, 5, 220); }
  } else if (look.ground === 'studio') {
    // roller shutter + side door
    g.fillStyle = '#9aa0a6'; g.fillRect(140, 40, 520, 216);
    for (let y = 44; y < 256; y += 9) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(140, y, 520, 2); }
    g.fillStyle = accent; g.font = '700 54px "Space Grotesk", Inter, sans-serif'; g.textAlign = 'center'; g.fillText('STUDIO', 400, 170);
    pane(740, 70, 150, 186, people);
    g.fillStyle = trim; g.fillRect(140, 34, 520, 8);
  } else { // lobby: glass entrance hall
    pane(20, 20, W - 40, 236, (px, py, pw, ph) => {
      g.fillStyle = '#cfc8bd'; g.fillRect(px, py + ph - 20, pw, 20);
      g.fillStyle = '#3d3d3d'; g.fillRect(px + pw / 2 - 120, py + ph - 70, 240, 50); // reception desk
      g.fillStyle = accent; g.fillRect(px + pw / 2 - 120, py + ph - 74, 240, 6);
      e.fillStyle = '#fff1d9'; e.fillRect(px + 30, py + 8, pw - 60, 10); // ceiling light line
      people(px, py, pw, ph);
    });
    for (let x = 20; x < W; x += 128) { g.fillStyle = trim; g.fillRect(x - 2, 20, 5, 236); }
    g.fillStyle = trim; g.fillRect(20, 130, W - 40, 5);
  }
  return { map: toTex(c), emissiveMap: toTex(ce), rmMap: toTex(cr, false) };
}

// The back wall of the lobby, seen through the glass: brand wall, menu, shelves or a showroom wall.
export function lobbyWallTexture(look, name) {
  const W = 1024, H = 256, c = cv(W, H), g = c.getContext('2d', { willReadFrequently: true });
  const ce = cv(W / 2, H / 2), e = ce.getContext('2d', { willReadFrequently: true }); e.scale(0.5, 0.5); e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  const accent = look.accent || '#2f6bff', R = rng(name + 'wall');
  const label = (txt, x, y, size, col) => { g.font = `700 ${size}px "Space Grotesk", Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = size; while (g.measureText(txt).width > 520 && s > 20) { s -= 4; g.font = `700 ${s}px "Space Grotesk", Inter, sans-serif`; } g.fillStyle = col; g.fillText(txt, x, y); };
  if (look.ground === 'cafe') {
    g.fillStyle = '#3b2a20'; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 40) { g.fillStyle = `rgba(255,255,255,${0.02 + R() * 0.04})`; g.fillRect(x, 0, 36, H); }
    for (const x of [180, 512, 844]) { g.fillStyle = '#151515'; g.fillRect(x - 130, 40, 260, 120); g.fillStyle = '#f4efe6'; g.font = '600 20px Inter, sans-serif'; g.textAlign = 'left'; for (let i = 0; i < 4; i++) g.fillRect(x - 110, 70 + i * 22, 120 + R() * 80, 3); e.fillStyle = '#665040'; e.fillRect(x - 130, 40, 260, 120); }
    label(String(name).toUpperCase(), 512, 200, 44, '#f2d3a0');
  } else if (look.ground === 'shop') {
    g.fillStyle = '#efebe4'; g.fillRect(0, 0, W, H);
    label(String(name), 512, 64, 64, '#111');
    g.fillStyle = accent; g.fillRect(412, 100, 200, 6);
    e.fillStyle = '#5a5246'; e.fillRect(0, 0, W, H);
  } else if (look.ground === 'showroom') {
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, W, H);
    g.fillStyle = accent; g.fillRect(0, 196, W, 8);
    label(String(name).toUpperCase(), 512, 100, 80, '#1b1b1b');
    e.fillStyle = '#6a6a6a'; e.fillRect(0, 0, W, H);
  } else {
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, shade(accent, -0.45)); gr.addColorStop(1, shade(accent, -0.2));
    g.fillStyle = '#ece8e1'; g.fillRect(0, 0, W, H);
    g.fillStyle = gr; g.fillRect(262, 20, 500, 170);
    for (let x = 262; x < 762; x += 25) { g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x, 20, 12, 170); }
    label(String(name), 512, 105, 70, '#ffffff');
    e.fillStyle = '#4a4540'; e.fillRect(0, 0, W, H); e.fillStyle = shade(accent, 0.2); e.fillRect(262, 20, 500, 170);
  }
  return { map: toTex(c), emissiveMap: toTex(ce) };
}

// Roof gravel / membrane
let roofTex = null;
export function roofMaterial() {
  if (!roofTex) {
    const c = cv(256, 256), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#77736c'; g.fillRect(0, 0, 256, 256);
    noise(g, 256, 256, 0.12, 6000);
    roofTex = toTex(c); roofTex.repeat.set(4, 4);
  }
  return new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.95 });
}

// Night lights that do not repeat: the facade tile has only 16 windows, so on a tall tower the lit
// pattern would show as a checkerboard. This picks, per window and per building face, whether its
// light is on and how bright, from a hash in the shader. `lit` is the share of windows left on.
export function scatterLights(m, lit = 0.6) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSkyline = cityReflection;
    sh.uniforms.uLit = { value: lit };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\nuniform float uLit;\nuniform sampler2D uSkyline;\nfloat bcHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }')
      .replace('#include <opaque_fragment>', `
      #ifdef USE_METALNESSMAP
        // Daylight reflected at grazing angles. Per-pane variation breaks
        // the repeated texture and gives curtain walls slight optical ripples.
        vec3 viewRay = normalize(vWPos - cameraPosition);
        vec3 ray = reflect(viewRay, vWNrm);
        float facing = 1. - abs(dot(viewRay, vWNrm));
        vec2 pane = floor(vMapUv * vec2(8., 4.));
        float jitter = bcHash(pane + vWNrm.xz * 4.1) - .5;
        float u = atan(ray.z, ray.x) * .15915494 + .372 + jitter * .003;
        float v = clamp(.54 + ray.y * .43 + jitter * .015 + vWPos.y * .00047, .12, .98);
        vec3 reflection = texture2D(uSkyline, vec2(u,v)).rgb;
        reflection *= vec3(.63,1.,1.36) * (.78 + jitter * .25 + .65 * facing);
        float glass = smoothstep(.48, .86, metalnessFactor) * (1. - smoothstep(.1, .53, roughnessFactor));
        float daylight = 1. - clamp(length(emissive) * .55, 0., .98);
        outgoingLight = mix(outgoingLight, reflection + diffuseColor.rgb * .38, glass * (.56 + facing * .27) * daylight);
        outgoingLight *= .72 + .28 * smoothstep(2., 36., vWPos.y);
      #endif
      #include <opaque_fragment>`)

      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef USE_EMISSIVEMAP
      {
        float face = abs(vWNrm.z) > 0.5 ? vWPos.z : vWPos.x;
        vec2 wuv = vEmissiveMapUv * 4.0; // one unit per window
        vec2 cell = floor(wuv) + vec2(floor(face * 0.37) * 1.7, floor(face * 0.37) * 0.31 + sign(vWNrm.x + vWNrm.z) * 3.0);
        // Offices light up a floor section at a time: some sections are busy, most are half-lit, some are dark.
        vec2 grp = vec2(floor(cell.x / 4.0), cell.y);
        float occ = bcHash(grp + 11.7);
        float p = uLit * (occ < 0.35 ? 0.12 : occ < 0.8 ? 0.85 : 1.7);
        float on = step(bcHash(cell), p);
        float inten = 0.35 + 0.65 * bcHash(cell + 7.13);
        // warm (most offices) or cool (some) light, chosen per section
        vec3 tint = mix(vec3(1.0, 0.8, 0.56), vec3(0.82, 0.9, 1.0), step(0.75, bcHash(grp + 3.1)));
        // Far away a window is smaller than a pixel: show the average glow instead of a flickering speckle.
        float px = max(length(dFdx(wuv)), length(dFdy(wuv)));
        float far = smoothstep(0.25, 0.9, px);
        vec3 nearL = on * inten * tint;
        vec3 farL = vec3(1.0, 0.84, 0.64) * uLit * 0.42;
        totalEmissiveRadiance *= mix(nearL, farL, far);
      }
      #endif`);
  };
  m.customProgramCacheKey = () => 'bc-daylight-and-office-lights-3';
  return m;
}
