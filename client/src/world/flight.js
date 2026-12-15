import * as THREE from 'three';
import { CITY, LANDMARKS, WORLD_HALF, plotById } from '../../../shared/config.js';

// Index the actual skyline once per city change. The extra margin covers the
// wings during a bank as well as a frame's travel at full throttle.
export function skylineIndex(boxes, margin = 13) {
  const cells = new Map(), cell = v => Math.floor(v / 50), key = (x, z) => x * 128 + z;
  for (const b of boxes) {
    if (!Number.isFinite(b.h)) continue;
    const l = b.x - b.hw - margin, r = b.x + b.hw + margin;
    const t = b.z - b.hd - margin, d = b.z + b.hd + margin;
    const bounds = { l, r, t, d, h: b.h };
    for (let i = cell(l); i <= cell(r); i++) for (let j = cell(t); j <= cell(d); j++) {
      const k = key(i, j);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(bounds);
    }
  }
  return (x, z) => {
    const block = cells.get(key(cell(x), cell(z)));
    let height = 14; // trees, signals and the elevated train
    if (block) for (const b of block) {
      if (b.l <= x && x <= b.r && b.t <= z && z <= b.d) height = Math.max(height, b.h);
    }
    return height;
  };
}

export function flightObstacles() {
  const heights = { fountain: 18, stadium: 22, auction: 22, cityhall: 44, metro: 11 };
  return [
    ...LANDMARKS.map(p => ({ x: p.x, z: p.z, hw: p.r, hd: p.r, h: heights[p.id] })),
    { x: WORLD_HALF + 100, z: -200, hw: 75, hd: 14, h: 56 },
    { x: 200, z: WORLD_HALF + 100, hw: 14, hd: 75, h: 56 },
  ];
}

// A continuous scenic loop, independent of which plots happen to be filled.
// Each chapter features a business from the district under the flight path.
// Empty districts still have an anchor or a landmark to visit.
const CHAPTERS = [
  ['V', 0, 219, 'haven'], ['C', -130, 216, 'haven'], ['D', -222, 85, 'haven'],
  ['A', -244, -128, 'frontier'], ['F', -64, -252, 'frontier'],
  ['S', 165, -236, 'nimbus'], ['G', 247, -41, 'nimbus'], ['X', 221, 148, 'bazaar'],
];

export function scenicRoute(buildings, anchors, roofAt) {
  const stops = CHAPTERS.map(([district, x, z, anchor]) => {
    const score = b => {
      const p = plotById(b.plotId);
      return (b.deal ? 120 : 0) + (b.products ? 80 : 0) - Math.hypot(p.x - x, p.z - z);
    };
    const b = buildings.filter(b => b.district === district && b.name !== 'Coming soon' && plotById(b.plotId))
      .sort((a, b) => score(b) - score(a))[0];
    const a = anchors.find(a => a.def.id === anchor);
    const place = b || a.def;
    return { x, z, district, bid: b ? b.id : a.id, name: place.name, tagline: place.deal?.title || place.tagline };
  });
  const curve = new THREE.CatmullRomCurve3(stops.map(s => new THREE.Vector3(s.x, 0, s.z)), true);
  const length = curve.getLength(), steps = Math.ceil(length / 3);
  const points = curve.getSpacedPoints(steps).slice(0, -1);
  const heights = points.map(p => Math.max(110, roofAt(p.x, p.z) + 22));
  // Bound vertical speed on either side of every roof, including the loop seam.
  for (const direction of [1, -1]) for (let i = 0; i < steps * 2; i++) {
    const n = (steps * 2 + i * direction) % steps, last = (n - direction + steps) % steps;
    heights[n] = Math.max(heights[n], heights[last] - 1.27);
  }
  points.forEach((p, i) => { p.y = heights[i]; });
  const pointAt = (u, target) => {
    const f = ((u + 1) % 1) * steps, n = Math.floor(f) % steps;
    return target.copy(points[n]).lerp(points[(n + 1) % steps], f % 1);
  };
  const ahead = new THREE.Vector3(), next = new THREE.Vector3();
  const fractions = stops.map(s => {
    let best = Infinity, at = 0;
    points.forEach((p, i) => {
      const d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2;
      if (d < best) { best = d; at = i; }
    });
    return at / steps;
  });
  return {
    stops, index: 0, progress: 0,
    jump(i) {
      this.index = ((i % stops.length) + stops.length) % stops.length;
      this.progress = fractions[this.index];
    },
    step(dt, pos, st) {
      const speed = 25;
      this.progress = Math.min(1, this.progress + dt * speed / length);
      const u = this.progress;
      this.index = 0;
      while (this.index + 1 < fractions.length && u >= fractions[this.index + 1]) this.index++;
      pointAt(u, pos);
      pointAt(u + 12 / length, ahead); pointAt(u + 34 / length, next);
      const heading = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
      const turn = Math.atan2(next.x - ahead.x, next.z - ahead.z) - heading;
      st.roll = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 1.6, -.53, .53);
      st.pitch = Math.atan2(ahead.y - pos.y, 12);
      st.h = heading; st.y = pos.y; st.v = speed;
      return u === 1;
    },
  };
}

// A landing request above the water, a park wall or a tower must still end
// within the playable boundary. Prefer the nearest unblocked point on land.
export function landingSite(x, z, blocked) {
  const edge = WORLD_HALF + 40;
  x = THREE.MathUtils.clamp(x, -edge, edge);
  z = THREE.MathUtils.clamp(z, -edge, edge);
  for (let r = 0; r <= CITY.PITCH; r += 2) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (!blocked(px, pz)) return { x: px, z: pz };
    }
  }
  return { x: 0, z: 37 };
}
