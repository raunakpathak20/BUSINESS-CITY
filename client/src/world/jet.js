// Fly over the city: a personal jet with arcade flight (throttle, bank-to-turn, climb and dive),
// an autopilot for the guided Sky Tour, and the Sky Rings: a timed course of glowing rings
// threaded between the towers. Flying is the fastest way to see the whole city, and seeing the
// skyline from above is what makes people want their own tower in it.
import * as THREE from 'three';
import { Kit } from './geo.js';
import { labelTexture } from './textures.js';

export const JET = { min: 16, cruise: 42, max: 95, floor: 4, ceiling: 420 };

export function jetModel(accent = '#2f6bff') {
  const k = new Kit();
  k.cyl(0.85, 0.75, 9, 16, '#f4f5f7', { rx: Math.PI / 2 }, 'metal');
  k.add(new THREE.ConeGeometry(0.85, 3.2, 16), '#f4f5f7', 'metal', { z: 6.1, rx: Math.PI / 2 });
  k.sphere(1, '#1b2836', { y: 0.55, z: 2.3, sx: 0.62, sy: 0.55, sz: 1.9 }, 'glass', 16, 12);
  for (const s of [-1, 1]) {
    k.box(5.4, 0.16, 2.6, '#e9ebee', { x: s * 3.1, y: -0.15, z: -0.6, ry: s * 0.32 }, 'metal');
    k.box(0.5, 0.18, 0.8, s > 0 ? '#ff3b30' : '#34c759', { x: s * 5.6, y: -0.12, z: -1.6 }, 'glow'); // nav lights
    k.box(2.2, 0.12, 1.1, '#e9ebee', { x: s * 1.4, y: 0.1, z: -4.3, ry: s * 0.3 }, 'metal');
    k.cyl(0.42, 0.38, 2.4, 12, '#2b2e33', { x: s * 1.05, y: 0.1, z: -3.9, rx: Math.PI / 2 }, 'metal');
    k.cyl(0.3, 0.3, 0.05, 12, '#ffb14a', { x: s * 1.05, y: 0.1, z: -5.12, rx: Math.PI / 2 }, 'glow');
  }
  k.box(0.14, 2.2, 1.9, accent, { y: 1.2, z: -4.1, rx: -0.35 }, 'metal');
  k.box(0.05, 0.25, 8.5, accent, { x: 0.86, y: 0, z: 0.4 }); k.box(0.05, 0.25, 8.5, accent, { x: -0.86, y: 0, z: 0.4 });
  const g = k.build({ shadow: true, receive: false });
  // afterburner flames grow with the throttle
  const flameM = new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flames = [-1, 1].map((s) => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.3, 2.4, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.2), flameM); f.position.set(s * 1.05, 0.1, -5.15); g.add(f); return f; });
  g.userData.flames = flames;
  return g;
}

// Arcade flight model. input: { throttle, turn (+1 = left), climb }, topAt(x, z) -> roof height or -Infinity
export function createJetPhysics() {
  const st = { v: JET.cruise, h: 0, pitch: 0, roll: 0, y: 40 };
  return {
    st,
    step(dt, pos, input, topAt, groundAt, bound) {
      const { throttle = 0, turn = 0, climb = 0 } = input;
      st.v += (throttle > 0 ? throttle * 20 : throttle * 26) * dt;
      if (!throttle) st.v += (JET.cruise - st.v) * Math.min(1, dt * 0.25);
      st.v = Math.max(JET.min, Math.min(JET.max, st.v));
      st.roll += (turn * 0.75 - st.roll) * Math.min(1, dt * 3);
      st.h += st.roll * 1.05 * dt * (0.65 + 0.35 * Math.min(1, st.v / 45));
      st.pitch += (climb * 0.55 - st.pitch) * Math.min(1, dt * 2.5);
      // keep inside the map: gently turn back toward the centre
      const r = Math.hypot(pos.x, pos.z);
      if (r > bound) { const want = Math.atan2(-pos.x, -pos.z); let d = want - st.h; d = Math.atan2(Math.sin(d), Math.cos(d)); st.h += d * Math.min(1, dt * 1.2); }
      const cp = Math.cos(st.pitch);
      pos.x += Math.sin(st.h) * cp * st.v * dt;
      pos.z += Math.cos(st.h) * cp * st.v * dt;
      st.y += Math.sin(st.pitch) * st.v * dt;
      const floor = Math.max(groundAt(pos.x, pos.z) + JET.floor, topAt(pos.x, pos.z) + 3);
      if (st.y < floor) { st.y += (floor - st.y) * Math.min(1, dt * 8); if (st.pitch < 0) st.pitch *= 0.5; }
      st.y = Math.min(JET.ceiling, st.y);
      pos.y = st.y;
      return st.v;
    },
    pose(mesh, t) {
      mesh.rotation.set(-st.pitch, st.h, -st.roll, 'YXZ');
      const f = 0.6 + (st.v - JET.min) / (JET.max - JET.min) * 1.4;
      for (const fl of mesh.userData.flames) { fl.scale.set(1, 1, f * (0.9 + Math.sin(t * 40) * 0.1)); }
    },
  };
}

// ---------- Sky Rings: a timed course ----------
export function createRings(scene) {
  const course = [];
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const rad = 210 + Math.sin(a * 3) * 90;
    course.push(new THREE.Vector3(Math.cos(a) * rad, 34 + Math.sin(a * 2 + 1) * 22 + (i % 4 === 0 ? 18 : 0), Math.sin(a) * rad));
  }
  const mats = {
    next: new THREE.MeshBasicMaterial({ color: 0x46f0ff, toneMapped: false }),
    idle: new THREE.MeshBasicMaterial({ color: 0xfff1c2, toneMapped: false, transparent: true, opacity: 0.55 }),
    done: new THREE.MeshBasicMaterial({ color: 0x37d67a, toneMapped: false, transparent: true, opacity: 0.6 }),
  };
  const geo = new THREE.TorusGeometry(10, 0.7, 10, 48);
  const rings = course.map((p, i) => {
    const n = course[(i + 1) % N], pr = course[(i - 1 + N) % N];
    const m = new THREE.Mesh(geo, mats.idle);
    m.position.copy(p);
    m.lookAt(p.clone().add(n.clone().sub(pr)));
    scene.add(m);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: i === 0 ? labelTexture('START · Sky Rings', 'rgba(17,17,17,0.85)', '#46f0ff', 512, 128, 52) : labelTexture(`Ring ${i + 1}`), transparent: true, depthWrite: false }));
    if (i === 0) tag.scale.set(24, 6, 1); else tag.scale.set(12, 3, 1);
    tag.position.copy(p).add(new THREE.Vector3(0, i === 0 ? 16 : 13.5, 0)); scene.add(tag);
    return { m, tag, p };
  });
  const race = { on: false, next: 0, t0: 0, best: Number(localStorage.getItem('bc.ringsBest')) || 0 };
  // Rings show only while you fly, so they never clutter the street or the skyline.
  // Before a race: only START. During a race: the ring to fly through, and a faint one after it.
  let shown = null;
  const show = (flying) => {
    const key = !flying ? 'off' : race.on ? 'r' + race.next : 'start';
    if (key === shown) return; shown = key;
    rings.forEach((r, i) => {
      const nx = race.next % N;
      const vis = flying && (race.on ? i === nx || i === (nx + 1) % N : i === 0);
      r.m.visible = vis; r.tag.visible = vis && (race.on ? i === nx : true);
    });
  };
  const paint = () => rings.forEach((r, i) => { r.m.material = !race.on ? (i === 0 ? mats.next : mats.idle) : i < race.next ? mats.done : i === race.next % N ? mats.next : mats.idle; });
  paint(); show(false);
  return {
    race, course,
    setSponsors(names) {
      rings.forEach((r, i) => {
        if (i === 0) return;
        const s = names.length ? names[i % names.length] : null;
        const old = r.tag.material.map; r.tag.material.map = labelTexture(s ? `Ad · ${s}` : `Ring ${i + 1}`, s ? 'rgba(17,17,17,0.85)' : undefined); old.dispose(); r.tag.material.needsUpdate = true;
      });
    },
    // returns an event: { type: 'start' | 'ring' | 'finish', ... } or null
    update(t, pos, flying) {
      const time = t - race.t0;
      show(flying);
      if (!flying) return null;
      for (const r of rings) if (r.m.visible) r.m.rotation.z += 0.01;
      const target = rings[race.on ? race.next % N : 0];
      if (target.p.distanceTo(pos) < 11) {
        if (!race.on) { race.on = true; race.next = 1; race.t0 = t; paint(); return { type: 'start' }; }
        if (race.next === N) {
          race.on = false; const ms = Math.round(time * 1000); const pb = !race.best || ms < race.best;
          if (pb) { race.best = ms; try { localStorage.setItem('bc.ringsBest', String(ms)); } catch {} }
          paint(); return { type: 'finish', ms, pb };
        }
        race.next++; paint(); return { type: 'ring', n: race.next - 1, of: N, time };
      }
      if (race.on && time > 300) { race.on = false; paint(); return { type: 'timeout' }; }
      return null;
    },
    cancel() { race.on = false; paint(); show(false); },
  };
}
