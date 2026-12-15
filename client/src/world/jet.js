// Fly over the city: a personal jet with arcade flight (throttle, bank-to-turn, climb and dive),
// an autopilot for the guided Sky Tour, and the Sky Rings: a timed course of glowing rings
// threaded between the towers. Flying is the fastest way to see the whole city, and seeing the
// skyline from above is what makes people want their own tower in it.
import * as THREE from 'three';
export { jetModel } from './aircraft.js';
import { labelTexture } from './textures.js';

export const JET = { min: 12, cruise: 34, max: 86, burn: 118, floor: 16, ceiling: 420 };

// Arcade flight model. input: { throttle, turn (+1 = left), climb }, topAt(x, z) -> roof height or -Infinity
export function createJetPhysics() {
  // assist: flight assist climbs over buildings for you (the default). Off, you fly it yourself:
  // touch a roof or the ground and you crash (st.crashed), with a PULL UP warning first (st.warn).
  // burn: the afterburner, lit by holding full throttle at top speed.
  const st = { v: JET.cruise, h: 0, pitch: 0, roll: 0, y: 40, assist: true, crashed: false, warn: false, burn: 0 };
  return {
    st,
    step(dt, pos, input, topAt, groundAt, bound) {
      const { throttle = 0, turn = 0, climb = 0 } = input;
      st.burn += ((throttle > 0 && st.v > JET.max - 3 ? 1 : 0) - st.burn) * Math.min(1, dt * (throttle > 0 ? 1.2 : 3));
      st.v += (throttle > 0 ? throttle * (20 + st.burn * 18) : throttle * 26) * dt;
      if (!throttle) st.v += (JET.cruise - st.v) * Math.min(1, dt * 0.25);
      st.v = Math.max(JET.min, Math.min(JET.max + (JET.burn - JET.max) * st.burn, st.v));
      st.roll += (turn * 0.75 - st.roll) * Math.min(1, dt * 3);
      st.h += st.roll * 1.05 * dt * (0.65 + 0.35 * Math.min(1, st.v / 45));
      st.pitch += (climb * 0.55 - st.pitch) * Math.min(1, dt * 2.5);
      // keep inside the map: gently turn back toward the centre
      const r = Math.max(Math.abs(pos.x), Math.abs(pos.z));
      if (r > bound) { const want = Math.atan2(-pos.x, -pos.z); let d = want - st.h; d = Math.atan2(Math.sin(d), Math.cos(d)); st.h += d * Math.min(1, dt * 1.2); }
      const cp = Math.cos(st.pitch);
      pos.x += Math.sin(st.h) * cp * st.v * dt;
      pos.z += Math.cos(st.h) * cp * st.v * dt;
      st.y += Math.sin(st.pitch) * st.v * dt;
      if (!st.assist) {
        // you fly it: hitting a roof, a wall or the ground is a crash
        const ground = groundAt(pos.x, pos.z), roof = topAt(pos.x, pos.z);
        if (st.y < ground + 1.2 || st.y < roof + 0.8) { st.crashed = true; pos.y = st.y; return st.v; }
        // PULL UP when the next 2.5 seconds of this flight path meet a roof or the ground
        st.warn = false;
        const sp = Math.sin(st.pitch), step = st.v * 0.25;
        for (let k = 1; k <= 10 && !st.warn; k++) {
          const d = step * k, x = pos.x + Math.sin(st.h) * cp * d, z = pos.z + Math.cos(st.h) * cp * d, y = st.y + sp * d;
          if (y < Math.max(groundAt(x, z) + 2, topAt(x, z) + 2)) st.warn = true;
        }
        st.y = Math.min(JET.ceiling, st.y);
        pos.y = st.y;
        return st.v;
      }
      st.warn = false;
      // Project forward and start climbing before the nose reaches a wall.
      // A hard lower bound protects the wingtips during a sudden turn.
      const floor = Math.max(groundAt(pos.x, pos.z) + JET.floor, topAt(pos.x, pos.z) + 9);
      let safe = floor;
      for (let ahead = 8; ahead <= 248; ahead += 8) {
        const roof = topAt(pos.x + Math.sin(st.h) * ahead, pos.z + Math.cos(st.h) * ahead);
        safe = Math.max(safe, roof + 21 - ahead * 1.22);
      }
      if (st.y < safe) {
        st.y += (safe - st.y) * (1 - Math.exp(-dt * 6));
        st.pitch += (.42 - st.pitch) * (1 - Math.exp(-dt * 4));
      }
      st.y = THREE.MathUtils.clamp(st.y, floor, JET.ceiling);
      pos.y = st.y;
      return st.v;
    },
    pose(mesh) {
      mesh.rotation.set(-st.pitch, st.h, -st.roll, 'YXZ');
    },
  };
}

// ---------- Sky Rings: a timed course ----------
export function ringCourse(topAt = () => 0) {
  const count = 14;
  const course = Array.from({ length: count }, (_,i) => {
    const a = i / count * Math.PI * 2;
    const rad = 238 + Math.sin(a*3)*22;
    return new THREE.Vector3(Math.cos(a)*rad, 0, Math.sin(a)*rad);
  });
  // Include the launch approach and every leg between gates. The player can
  // fly a whole lap at one altitude even after a new HQ has been built.
  let height = 125;
  for (let i = 0; i < count; i++) {
    const p = course[i], q = course[(i+1)%count], len = p.distanceTo(q);
    for (let d = i ? 0 : -68; d < len; d += 4) {
      const x = p.x + (q.x-p.x)*d/len, z = p.z + (q.z-p.z)*d/len;
      height = Math.max(height, topAt(x,z) + 31);
    }
  }
  for (const p of course) p.y = Math.min(JET.ceiling - 12, height);
  return course;
}

export function createRings(scene) {
  const course = ringCourse(), N = course.length;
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
  const race = { on: false, next: 0, t0: 0, best: 0 };
  try { race.best = Number(localStorage.getItem('bc.ringsBest')) || 0; } catch {}
  // Rings show only while you fly, so they never clutter the street or the skyline.
  // Before a race: only START. During a race: the ring to fly through, and a faint one after it.
  let shown = null, leftStart = true;
  const show = (flying) => {
    const key = !flying ? 'off' : race.on ? 'r' + race.next : 'start';
    if (key === shown) return; shown = key;
    rings.forEach((r, i) => {
      const nx = race.next % N;
      const vis = flying && (race.on ? i === nx || i === (nx + 1) % N : i === 0);
      r.m.visible = vis; r.tag.visible = vis && (race.on ? i === nx : true);
    });
  };
  const paint = () => rings.forEach((r, i) => { r.m.material = !race.on ? (i === 0 ? mats.next : mats.idle) : i === race.next % N ? mats.next : i < race.next ? mats.done : mats.idle; });
  paint(); show(false);
  return {
    race, course,
    fit(roofAt) {
      const route = ringCourse(roofAt);
      rings.forEach(({p,m,tag}, i) => {
        p.copy(route[i]); m.position.copy(p);
        tag.position.y = p.y + (i ? 13.5 : 16);
      });
    },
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
      if (!leftStart) {
        leftStart = course[0].distanceTo(pos) > 16;
        if (!leftStart) return null;
      }
      const target = rings[race.on ? race.next % N : 0];
      if (target.p.distanceTo(pos) < 11) {
        if (!race.on) { race.on = true; race.next = 1; race.t0 = t; paint(); return { type: 'start' }; }
        if (race.next === N) {
          race.on = false; leftStart = false; const ms = Math.round(time * 1000); const pb = !race.best || ms < race.best;
          if (pb) { race.best = ms; try { localStorage.setItem('bc.ringsBest', String(ms)); } catch {} }
          paint(); return { type: 'finish', ms, pb };
        }
        race.next++; paint(); return { type: 'ring', n: race.next - 1, of: N, time };
      }
      if (race.on && time > 300) { race.on = false; paint(); return { type: 'timeout' }; }
      return null;
    },
    cancel() { race.on = false; leftStart = true; paint(); show(false); },
  };
}
