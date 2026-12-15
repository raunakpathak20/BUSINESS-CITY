// Vehicles: procedural car, SUV, taxi, auto-rickshaw, bus and scooter models; the player's own
// drivable car and bike; and AI traffic that keeps left (India), stops at red lights, turns at
// junctions and keeps a safe distance from whatever is ahead (including you).
import * as THREE from 'three';
import { Kit, shade } from './geo.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roads, signalFor } from './city.js';

const LANE_IN = 2.6, LANE_OUT = 7.3; // lane centres from the road centre line (left side of travel)

// ---------- Models (built once per type and colour, then cloned) ----------
function profileShape(pts) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; }
function extrude(pts, width, bevel = 0.06) {
  const g = new THREE.ExtrudeGeometry(profileShape(pts), { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  return g;
}
function wheels(k, xs, r, w, half, y = r) {
  for (const x of xs) for (const s of [-1, 1]) {
    k.cyl(r, r, w, 14, '#1a1b1d', { x, y, z: s * half, rx: Math.PI / 2 });
    k.cyl(r * 0.55, r * 0.55, w + 0.02, 10, '#b9bec4', { x, y, z: s * half, rx: Math.PI / 2 }, 'metal');
  }
}
const SPECS = {
  hatch: { len: 3.9, w: 1.72, body: [[-1.95, 0.32], [1.95, 0.32], [1.95, 0.85], [1.25, 1.0], [0.55, 1.52], [-1.55, 1.55], [-1.95, 1.0]], glass: [[1.03, 1.0], [0.52, 1.45], [-1.5, 1.48], [-1.86, 1.02]], wx: [1.25, -1.3], r: 0.31 },
  sedan: { len: 4.6, w: 1.8, body: [[-2.3, 0.32], [2.3, 0.32], [2.3, 0.8], [1.25, 0.95], [0.5, 1.45], [-1.0, 1.47], [-1.7, 1.0], [-2.3, 0.92]], glass: [[1.08, 0.96], [0.48, 1.4], [-0.98, 1.42], [-1.6, 0.98]], wx: [1.45, -1.45], r: 0.33 },
  suv: { len: 4.7, w: 1.9, body: [[-2.35, 0.4], [2.35, 0.4], [2.35, 1.05], [1.6, 1.15], [1.0, 1.82], [-2.2, 1.85], [-2.35, 1.2]], glass: [[1.45, 1.16], [0.98, 1.75], [-2.15, 1.77], [-2.28, 1.2]], wx: [1.5, -1.5], r: 0.4 },
  van: { len: 5.2, w: 1.95, body: [[-2.6, 0.38], [2.6, 0.38], [2.6, 1.1], [2.1, 1.4], [1.7, 2.3], [-2.6, 2.35]], glass: [[2.05, 1.42], [1.68, 2.2], [1.0, 2.22], [1.0, 1.42]], wx: [1.7, -1.7], r: 0.36 },
};
const cache = new Map();

export function vehicleModel(type, color, noWheels = false) {
  const key = type + color + (noWheels ? ':nw' : '');
  if (cache.has(key)) return cache.get(key).clone();
  const k = new Kit();
  let len = 4.6, width = 1.8;
  if (SPECS[type] || type === 'taxi') {
    const S = SPECS[type === 'taxi' ? 'sedan' : type]; len = S.len; width = S.w;
    k.add(extrude(S.body, S.w), color, 'metal');
    if (type === 'taxi') { // Mumbai "kaali-peeli": black body, yellow top
      k.add(extrude(S.body.map(([x, y]) => [x, Math.max(y, 0.98)]), S.w + 0.01), '#f2c200', 'metal', { y: 0 });
      k.box(0.6, 0.18, 0.3, '#f2c200', { x: -0.2, y: 1.55 });
    }
    const gc = S.glass.reduce((t, [x]) => t + x, 0) / S.glass.length;
    const gl = S.glass.map(([x, y]) => [gc + (x - gc) * 1.04, y]);
    k.add(extrude(gl, S.w + 0.04, 0.02), '#1c2630', 'glass');
    if (!noWheels) wheels(k, S.wx, S.r, 0.26, S.w / 2 - 0.12);
    k.box(0.06, 0.14, S.w - 0.5, '#fff6d8', { x: len / 2 + 0.01, y: 0.72 }, 'glow');           // headlights
    k.box(0.06, 0.14, S.w - 0.4, '#d81e1e', { x: -len / 2 - 0.01, y: 0.8 }, 'glow');           // tail lights
    k.box(0.08, 0.22, S.w - 0.1, '#2a2c30', { x: len / 2 + 0.02, y: 0.45 });                    // bumper
    k.box(0.08, 0.22, S.w - 0.1, '#2a2c30', { x: -len / 2 - 0.02, y: 0.45 });
    k.box(0.04, 0.16, 0.5, '#e8e8e8', { x: -len / 2 - 0.05, y: 0.55 });                         // number plate
    for (const s of [-1, 1]) k.box(0.22, 0.12, 0.2, color, { x: S.body[3][0] - 0.05, y: S.body[3][1] + 0.12, z: s * (S.w / 2 + 0.08) }, 'metal'); // mirrors
  } else if (type === 'auto') { // auto-rickshaw: India's three-wheeler
    len = 2.7; width = 1.35;
    k.add(extrude([[-1.1, 0.3], [1.0, 0.3], [1.35, 0.6], [1.3, 1.2], [1.05, 1.25], [1.0, 0.75], [-1.1, 0.75]], 1.35), '#2f8f3a', 'matte');
    k.add(extrude([[-1.25, 1.25], [1.1, 1.25], [1.25, 1.9], [1.0, 1.95], [-1.25, 1.95]], 1.4, 0.04), '#1e1f22', 'matte');
    k.box(0.05, 0.6, 1.2, '#2a3540', { x: 1.27, y: 1.4 }, 'glass');
    k.box(1.8, 0.08, 1.34, '#f2c200', { x: -0.1, y: 0.75 });
    for (const s of [-1, 1]) k.box(0.05, 0.75, 0.05, '#c9ced3', { x: 0.95, y: 1.45, z: s * 0.6 }, 'metal');
    k.cyl(0.26, 0.26, 0.16, 12, '#1a1b1d', { x: 1.1, y: 0.26, rx: Math.PI / 2 });
    for (const s of [-1, 1]) k.cyl(0.26, 0.26, 0.16, 12, '#1a1b1d', { x: -0.8, y: 0.26, z: s * 0.6, rx: Math.PI / 2 });
    k.box(0.06, 0.12, 0.25, '#fff6d8', { x: 1.36, y: 0.9 }, 'glow');
    k.box(0.04, 0.1, 0.9, '#d81e1e', { x: -1.12, y: 0.6 }, 'glow');
  } else if (type === 'bus') {
    len = 11; width = 2.5;
    k.add(extrude([[-5.5, 0.45], [5.5, 0.45], [5.5, 3.1], [5.3, 3.2], [-5.5, 3.2]], 2.5, 0.08), color, 'metal');
    k.box(10.6, 0.9, 2.54, '#1c2630', { x: -0.2, y: 2.25 }, 'glass');
    k.box(0.06, 1.6, 2.2, '#1c2630', { x: 5.51, y: 2.0 }, 'glass');
    k.box(11.02, 0.25, 2.52, '#f2f2ee', { y: 1.65 });
    wheels(k, [3.6, -3.4], 0.5, 0.32, 1.1);
    k.box(0.06, 0.16, 2.0, '#fff6d8', { x: 5.52, y: 0.8 }, 'glow');
    k.box(0.06, 0.2, 2.1, '#d81e1e', { x: -5.52, y: 0.9 }, 'glow');
    k.box(0.05, 0.35, 1.4, '#111', { x: 5.52, y: 2.95 }); k.box(0.06, 0.2, 1.2, '#ffb020', { x: 5.53, y: 2.95 }, 'glow'); // route display
  } else if (type === 'scooter') {
    len = 1.9; width = 0.7;
    k.add(extrude([[-0.8, 0.3], [0.2, 0.3], [0.65, 0.35], [0.7, 1.05], [0.55, 1.05], [0.45, 0.55], [-0.2, 0.55], [-0.55, 0.85], [-0.9, 0.8]], 0.55), color, 'metal');
    k.box(0.75, 0.12, 0.34, '#1b1b1b', { x: -0.45, y: 0.86 });
    k.box(0.06, 0.06, 0.7, '#2b2b2b', { x: 0.62, y: 1.1 }, 'metal');
    for (const x of [0.65, -0.72]) k.cyl(0.27, 0.27, 0.12, 14, '#1a1b1d', { x, y: 0.27, rx: Math.PI / 2 });
    k.box(0.05, 0.12, 0.16, '#fff6d8', { x: 0.72, y: 0.95 }, 'glow');
    k.box(0.04, 0.08, 0.2, '#d81e1e', { x: -0.92, y: 0.78 }, 'glow');
  }
  const grp = k.build({ receive: false });
  grp.children.forEach((m) => m.geometry.rotateY(-Math.PI / 2)); // model faces +z (forward)
  grp.userData = { len, width };
  cache.set(key, grp);
  return grp.clone();
}

// Brake lights, indicators and (at night) a pool of headlight on the road ahead.
const LIGHT = {
  brake: new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }),
  blink: new THREE.MeshBasicMaterial({ color: 0xffa21a, toneMapped: false }),
  beam: null,
};
function beamMaterial() {
  if (LIGHT.beam) return LIGHT.beam;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 40, 4, 64, 120, 130);
  grd.addColorStop(0, 'rgba(255,240,200,0.95)'); grd.addColorStop(0.45, 'rgba(255,230,180,0.35)'); grd.addColorStop(1, 'rgba(255,230,180,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c);
  LIGHT.beam = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return LIGHT.beam;
}
function fitLights(mesh, type) {
  const len = mesh.userData.len || 4.6, w = mesh.userData.width || 1.8;
  const two = type !== 'scooter' && type !== 'auto';
  const tail = type === 'bus' ? 0.9 : type === 'scooter' ? 0.78 : type === 'auto' ? 0.6 : 0.8;
  const mk = (geoms, m) => { const g = mergeGeometries(geoms); const o = new THREE.Mesh(g, m); o.visible = false; mesh.add(o); return o; };
  const bx = (x, y, z, sx = 0.3, sy = 0.14) => new THREE.BoxGeometry(sx, sy, 0.05).translate(x, y, z);
  const brake = mk(two ? [bx(w / 2 - 0.25, tail, -len / 2 - 0.05), bx(-w / 2 + 0.25, tail, -len / 2 - 0.05), bx(0, tail + 0.55, -len / 2 + 0.3, 0.4, 0.05)] : [bx(0, tail, -len / 2 - 0.05, 0.2, 0.1)], LIGHT.brake);
  const side = (s) => mk(two ? [bx(s * (w / 2 - 0.1), 0.72, len / 2 + 0.04, 0.14, 0.1), bx(s * (w / 2 - 0.1), tail, -len / 2 - 0.06, 0.14, 0.1)] : [bx(s * 0.25, 0.95, len / 2 + 0.03, 0.08, 0.06)], LIGHT.blink);
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(two ? 5 : 2.8, 13).rotateX(-Math.PI / 2).translate(0, 0.05, len / 2 + 6.2), beamMaterial());
  beam.renderOrder = 2; mesh.add(beam);
  mesh.userData.lights = { brake, left: side(1), right: side(-1) };
}
export function setVehicleNight(night) { const b = beamMaterial(); b.opacity = night * 0.55; b.visible = night > 0.05; }

// A simple seated rider (for AI scooters).
function riderInto(grp, shirt, skin) {
  const k = new Kit();
  k.box(0.38, 0.55, 0.24, shirt, { x: 0, y: 1.25, z: -0.3, rx: 0.15 });
  k.sphere(0.13, skin, { y: 1.68, z: -0.24 });
  k.sphere(0.155, '#202022', { y: 1.72, z: -0.24 }, 'metal'); // helmet
  for (const s of [-1, 1]) { k.box(0.13, 0.12, 0.5, '#2b3440', { x: s * 0.14, y: 0.95, z: -0.08 }); k.box(0.1, 0.48, 0.1, shirt, { x: s * 0.24, y: 1.25, z: 0.12, rx: -1.0 }); }
  const r = k.build(); r.children.forEach((m) => grp.add(m));
}

const PAINT = ['#f2f2ee', '#d9dde1', '#8e9399', '#1e2024', '#b3202a', '#1f4e8c', '#6b7f8f', '#e8e2d6', '#4c5a3a', '#7a1f2b', '#cfd8dc', '#2f6bff'];
const SHIRTS = ['#2f6bff', '#e5484d', '#f2b705', '#00a37a', '#7b61ff', '#f4efe6', '#222', '#c06c52'];

// ---------- AI traffic ----------
const _v = new THREE.Vector3();
function leftOf(dx, dz) { return [dz, -dx]; }
function dirOf(A, B) { return [Math.sign(B.x - A.x), Math.sign(B.z - A.z)]; }
function bez(p0, p1, p2, t) { const u = 1 - t; return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]; }

export function createTraffic(scene, count = 60) {
  const cars = [];
  const N = roads.nodes;
  const R = Math.random;
  const spawnOK = (x, z) => cars.every((c) => Math.hypot(c.x - x, c.z - z) > 14);
  let guard = 0;
  while (cars.length < count && guard++ < 2000) {
    const A = N[Math.floor(R() * N.length)], B = N[A.links[Math.floor(R() * A.links.length)]];
    const r = R();
    const type = r < 0.08 ? 'bus' : r < 0.2 ? 'auto' : r < 0.34 ? 'scooter' : r < 0.42 ? 'taxi' : r < 0.6 ? 'hatch' : r < 0.78 ? 'sedan' : r < 0.93 ? 'suv' : 'van';
    const slow = type === 'bus' || type === 'auto' || type === 'scooter';
    const lane = slow ? LANE_OUT : (R() < 0.6 ? LANE_IN : LANE_OUT);
    const c = { A, B, lane, s: 10 + R() * 60, phase: 'road', type, max: type === 'bus' ? 10 : type === 'auto' ? 11 : type === 'scooter' ? 13 : 12 + R() * 5, v: 0, x: 0, z: 0, h: 0 };
    path(c);
    const p = pos(c);
    if (!spawnOK(p[0], p[1])) continue;
    c.mesh = vehicleModel(type, type === 'taxi' ? '#1b1b1b' : type === 'bus' ? (R() < 0.5 ? '#b3202a' : '#1f6f43') : type === 'auto' ? '#2f8f3a' : PAINT[Math.floor(R() * PAINT.length)]);
    if (type === 'scooter') riderInto(c.mesh, SHIRTS[Math.floor(R() * SHIRTS.length)], ['#8d5524', '#c68642', '#e0ac69', '#f1c27d'][Math.floor(R() * 4)]);
    c.len = c.mesh.userData.len || 4.6;
    fitLights(c.mesh, type);
    c.v = c.max * 0.6;
    scene.add(c.mesh);
    cars.push(c);
  }

  function path(c) {
    const [dx, dz] = dirOf(c.A, c.B); const [lx, lz] = leftOf(dx, dz);
    c.p0 = [c.A.x + dx * 10 + lx * c.lane, c.A.z + dz * 10 + lz * c.lane];
    c.p1 = [c.B.x - dx * 10 + lx * c.lane, c.B.z - dz * 10 + lz * c.lane];
    c.len0 = Math.hypot(c.p1[0] - c.p0[0], c.p1[1] - c.p0[1]);
    c.axis = dx ? 'x' : 'z';
  }
  function pos(c) {
    if (c.phase === 'road') { const t = c.s / c.len0; return [c.p0[0] + (c.p1[0] - c.p0[0]) * t, c.p0[1] + (c.p1[1] - c.p0[1]) * t]; }
    return bez(c.t0, c.tc, c.t2, Math.min(1, c.s / c.tl));
  }
  function startTurn(c) {
    const B = c.B; const opts = B.links.filter((id) => N[id] !== c.A);
    const [dx, dz] = dirOf(c.A, B); const [lx, lz] = leftOf(dx, dz);
    const turnOf = (id) => { const [ax, az] = dirOf(B, N[id]); const d = lx * ax + lz * az; return d > 0.5 ? 1 : d < -0.5 ? -1 : 0; };
    const planned = c.plan === undefined ? [] : opts.filter((id) => turnOf(id) === c.plan); // honour the indicator
    const pool = planned.length ? planned : opts;
    const C = N[pool.length ? pool[Math.floor(R() * pool.length)] : c.A.id];
    c.plan = undefined;
    const [ex, ez] = dirOf(B, C);
    const [mx, mz] = leftOf(ex, ez);
    c.t0 = [B.x - dx * 10 + lx * c.lane, B.z - dz * 10 + lz * c.lane];
    c.t2 = [B.x + ex * 10 + mx * c.lane, B.z + ez * 10 + mz * c.lane];
    c.tc = dx * ex + dz * ez > 0.5 ? [(c.t0[0] + c.t2[0]) / 2, (c.t0[1] + c.t2[1]) / 2] : (dx * ex + dz * ez < -0.5 ? [B.x, B.z] : [B.x + lx * c.lane + mx * c.lane, B.z + lz * c.lane + mz * c.lane]);
    let L = 0, prev = c.t0; for (let k = 1; k <= 8; k++) { const q = bez(c.t0, c.tc, c.t2, k / 8); L += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; }
    c.tl = Math.max(2, L); c.next = C; c.phase = 'turn'; c.s = 0;
    c.turn = lx * ex + lz * ez > 0.5 ? 1 : lx * ex + lz * ez < -0.5 ? -1 : 0;
  }

  return {
    cars,
    // obstacles: [{x, z, r}] (the player and their vehicle)
    update(dt, t, obstacles) {
      for (const c of cars) {
        // desired speed: cruise, then limit for the signal and for whatever is ahead
        let want = c.max;
        const fx = Math.sin(c.h), fz = Math.cos(c.h);
        if (c.phase === 'road') {
          const toStop = c.len0 - 1.2 - c.s;
          const sig = signalFor(c.B, c.axis, t);
          if (sig !== 'g' && !(sig === 'a' && toStop < 4)) want = Math.min(want, Math.max(0, Math.sqrt(Math.max(0, 2 * 5 * (toStop - 0.5)))));
        } else want = Math.min(want, 8);
        let gap = 1e9;
        for (const o of cars) {
          if (o === c) continue;
          const dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) > 22 || Math.abs(dz) > 22) continue;
          const ahead = dx * fx + dz * fz; if (ahead <= 0 || ahead > 22) continue;
          const side = Math.abs(dx * fz - dz * fx); if (side > 1.9) continue;
          gap = Math.min(gap, ahead - (c.len + o.len) / 2);
        }
        for (const o of obstacles) {
          const dx = o.x - c.x, dz = o.z - c.z;
          const ahead = dx * fx + dz * fz; if (ahead <= 0 || ahead > 22) continue;
          const side = Math.abs(dx * fz - dz * fx); if (side > 1.5 + o.r) continue;
          gap = Math.min(gap, ahead - c.len / 2 - o.r);
        }
        if (gap < 1e9) want = Math.min(want, Math.max(0, (gap - 2.5) * 1.1));
        const prevV = c.v;
        c.v += Math.max(-9 * dt, Math.min(3.5 * dt, want - c.v));
        if (c.v < 0) c.v = 0;
        c.s += c.v * dt;
        if (c.phase === 'road' && c.s >= c.len0) { c.s -= c.len0; startTurn(c); }
        if (c.phase === 'turn' && c.s >= c.tl) { const over = c.s - c.tl; c.A = c.B; c.B = c.next; c.phase = 'road'; path(c); c.s = over; }
        const p = pos(c);
        const dx = p[0] - c.x, dz = p[1] - c.z;
        if (dx * dx + dz * dz > 1e-6) { const h = Math.atan2(dx, dz); let d = h - c.h; d = Math.atan2(Math.sin(d), Math.cos(d)); c.h += d * Math.min(1, dt * 12); }
        c.x = p[0]; c.z = p[1];
        c.mesh.position.set(c.x, 0.02, c.z); c.mesh.rotation.y = c.h;
        const L = c.mesh.userData.lights;
        if (L) {
          L.brake.visible = c.v < prevV - 0.02 || c.v < 0.4;
          const sig = c.phase === 'turn' ? c.turn : (c.phase === 'road' && c.len0 - c.s < 26 ? (c.plan ??= (Math.random() < 0.34 ? 1 : Math.random() < 0.5 ? -1 : 0)) : 0);
          if (c.phase === 'road' && c.len0 - c.s >= 26) c.plan = undefined;
          const on = Math.sin(t * 9.4 + c.lane) > 0;
          L.left.visible = sig === 1 && on; L.right.visible = sig === -1 && on;
        }
      }
    },
  };
}

// ---------- The player's own vehicles ----------
// steerRate: how fast the wheel turns toward your input; centre: how fast it returns.
const CFG = {
  car: { accel: 9, brake: 20, rev: 7, max: 34, steer: 0.55, wheelbase: 2.7, r: 2.0, drag: 2.2, steerRate: 3.2, centre: 5.5 },
  bike: { accel: 8, brake: 18, rev: 3, max: 25, steer: 0.75, wheelbase: 1.3, r: 0.9, drag: 2.0, steerRate: 4.5, centre: 6.5 },
};

// Separate wheels for the player's car, so they turn with the steering and spin with the speed.
function addLiveWheels(car) {
  const tyre = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.9 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.3, metalness: 0.9 });
  const tg = new THREE.CylinderGeometry(0.415, 0.415, 0.3, 18).rotateZ(Math.PI / 2);
  const rg = new THREE.CylinderGeometry(0.25, 0.25, 0.32, 12).rotateZ(Math.PI / 2);
  const sg = new THREE.BoxGeometry(0.33, 0.05, 0.42);
  const list = [];
  for (const [x, z, front] of [[0.83, 1.5, true], [-0.83, 1.5, true], [0.83, -1.5, false], [-0.83, -1.5, false]]) {
    const steer = new THREE.Group(); steer.position.set(x, 0.4, z);
    const spin = new THREE.Group(); steer.add(spin);
    spin.add(new THREE.Mesh(tg, tyre), new THREE.Mesh(rg, rim));
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(sg, rim); sp.rotation.x = (k * Math.PI) / 3; spin.add(sp); }
    car.add(steer); list.push({ steer, spin, front });
  }
  car.userData.wheels = list;
}
export function createPlayerVehicles(scene, colors = {}) {
  const car = vehicleModel('suv', colors.car || '#b3202a', true); // its wheels are added live below
  const bike = vehicleModel('scooter', colors.bike || '#2f6bff');
  car.visible = bike.visible = false; scene.add(car, bike);
  fitLights(car, 'suv'); fitLights(bike, 'scooter');
  addLiveWheels(car);
  car.rotation.order = 'YXZ'; bike.rotation.order = 'YXZ';
  // headlight beams for the player's car at night
  const spot = new THREE.SpotLight(0xfff1d0, 0, 70, 0.5, 0.6, 1.2);
  spot.position.set(0, 1, 2.2); car.add(spot); car.add(spot.target); spot.target.position.set(0, 0, 18);
  const state = { mode: 'walk', v: 0, h: 0, lean: 0, steer: 0, pitch: 0, roll: 0, spin: 0, assist: true, parked: { car: null, bike: null } };
  const meshes = { car, bike };
  return {
    state, meshes, spot,
    cfg: (m) => CFG[m],
    // physics step. input: {throttle, steer, brake}. blocked(x, z, r) -> bool
    drive(dt, pos, input, blocked) {
      const C = CFG[state.mode]; if (!C) return 0;
      const { throttle, brake } = input;
      // The wheel turns toward your input and returns to centre on its own, so a tap of A or D
      // makes a smooth lane change instead of a jerk.
      const want = Math.max(-1, Math.min(1, input.steer));
      state.steer += (want - state.steer) * Math.min(1, dt * (Math.abs(want) > 0.05 ? C.steerRate : C.centre));
      const steer = state.steer;
      let v = state.v;
      const v0 = v;
      if (throttle > 0) v += (v < -0.5 ? C.brake : C.accel * (1 - Math.max(0, v) / C.max)) * throttle * dt;
      else if (throttle < 0) v += (v > 0.5 ? -C.brake : -C.rev * (1 - Math.max(0, -v) / C.max)) * -throttle * dt;
      else v -= Math.sign(v) * Math.min(Math.abs(v), (C.drag + 0.004 * v * v) * dt);
      if (brake) v -= Math.sign(v) * Math.min(Math.abs(v), C.brake * 1.3 * dt);
      v = Math.max(-C.max * 0.35, Math.min(C.max, v));
      const steerAngle = steer * C.steer / (1 + Math.abs(v) / 22);
      const yawRate = (v / C.wheelbase) * Math.tan(steerAngle);
      state.h += yawRate * dt;
      // Street assist: the city is a grid, so when you are not steering and are nearly lined up
      // with a street, the car straightens itself out along it.
      if (state.assist && Math.abs(want) < 0.05 && Math.abs(v) > 3) {
        const q = Math.round(state.h / (Math.PI / 2)) * (Math.PI / 2);
        const d = q - state.h;
        if (Math.abs(d) < 0.2) state.h += d * Math.min(1, dt * 1.8);
      }
      const fx = Math.sin(state.h), fz = Math.cos(state.h);
      const nx = pos.x + fx * v * dt, nz = pos.z + fz * v * dt;
      if (!blocked(nx, nz, C.r)) { pos.x = nx; pos.z = nz; }
      else if (!blocked(nx, pos.z, C.r)) { pos.x = nx; v *= 0.85; }
      else if (!blocked(pos.x, nz, C.r)) { pos.z = nz; v *= 0.85; }
      else v = -v * 0.25; // bump
      state.braking = !!brake || (throttle < 0 && v > 0.3) || (throttle > 0 && v < -0.3) || v < -0.1;
      state.v = v;
      // body pitch under acceleration and braking, and roll in corners (the car only)
      const acc = (v - v0) / Math.max(dt, 1e-3);
      const wantPitch = state.mode === 'car' ? Math.max(-0.05, Math.min(0.05, -acc * 0.0035)) : 0;
      const wantRoll = state.mode === 'car' ? Math.max(-0.06, Math.min(0.06, v * yawRate * 0.0035)) : 0;
      state.pitch += (wantPitch - state.pitch) * Math.min(1, dt * 5);
      state.roll += (wantRoll - state.roll) * Math.min(1, dt * 5);
      state.spin += (v / 0.41) * dt;
      state.lean += ((state.mode === 'bike' ? -steer * Math.min(1, Math.abs(v) / 12) * 0.35 : 0) - state.lean) * Math.min(1, dt * 6);
      return v;
    },
    place(mode, x, y, z, h) {
      const m = meshes[mode]; if (!m) return;
      m.visible = true; m.position.set(x, y, z);
      const live = state.mode === mode;
      m.rotation.set(live ? state.pitch : 0, h, live ? (mode === 'bike' ? state.lean : state.roll) : 0);
      const L = m.userData.lights; if (L) L.brake.visible = live && !!state.braking;
      for (const w of m.userData.wheels || []) {
        if (w.front) w.steer.rotation.y = live ? state.steer * CFG.car.steer : 0;
        w.spin.rotation.x = state.spin;
      }
    },
  };
}
