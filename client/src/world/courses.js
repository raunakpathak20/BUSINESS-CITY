// Street games. Downtown Sprint: a timed lap of 16 checkpoint gates on the avenues round the
// core, in the car. Courier Run: pick up a parcel at Business City HQ and ride it to a business or
// landmark across town on the scooter before the clock runs out. Both post to weekly boards
// (COURSES in shared/config.js); a courier run also pays a few coins, a few times a day.
import * as THREE from 'three';
import { labelTexture } from './textures.js';

// Mid-block points on the avenues at ±200 m, clockwise from the north-west. Gate 0 is START/FINISH.
export const SPRINT = (() => {
  const pts = [];
  for (const x of [-150, -50, 50, 150]) pts.push([x, -200]);
  for (const z of [-150, -50, 50, 150]) pts.push([200, z]);
  for (const x of [150, 50, -50, -150]) pts.push([x, 200]);
  for (const z of [150, 50, -50, -150]) pts.push([-200, z]);
  return pts.map(([x, z], i) => {
    const [nx, nz] = pts[(i + 1) % pts.length];
    return { x, z, h: Math.atan2(nx - x, nz - z) }; // heading toward the next gate
  });
})();

const GATE_HALF = 9.2;

function gateMesh(label, start) {
  const g = new THREE.Group();
  const post = new THREE.MeshStandardMaterial({ color: start ? 0x111418 : 0x23303a, roughness: 0.4, metalness: 0.6 });
  const glow = new THREE.MeshBasicMaterial({ color: start ? 0xffc531 : 0x46f0c0, toneMapped: false });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 0.6), post); p.position.set(s * GATE_HALF, 3.5, 0); g.add(p);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.4, 0.66), glow); l.position.set(s * (GATE_HALF - 0.36), 3.5, 0); g.add(l);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(GATE_HALF * 2 + 0.6, 1.6, 0.4), post); beam.position.y = 7.4; g.add(beam);
  const tex = labelTexture(label, start ? '#111418' : '#1d2a33', start ? '#ffc531' : '#ffffff', 1024, 96, 52);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(GATE_HALF * 2, 1.45), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  banner.position.set(0, 7.4, 0.21); g.add(banner);
  const back = banner.clone(); back.rotation.y = Math.PI; back.position.z = -0.21; g.add(back);
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(GATE_HALF * 2, 1.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: start ? 0xffffff : 0x46f0c0, transparent: true, opacity: 0.55, depthWrite: false }));
  strip.position.y = 0.06; g.add(strip);
  g.userData = { glow, strip };
  return g;
}

function beamMesh(color) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 120, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  m.position.y = 60;
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.4, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
  ring.position.y = 0.08;
  const g = new THREE.Group(); g.add(m, ring); g.userData.ring = ring;
  return g;
}

export function createStreetGames(scene) {
  // the START/FINISH arch stands all the time (it invites a race); the other gates only during one
  const gates = SPRINT.map((p, i) => {
    const g = gateMesh(i === 0 ? 'DOWNTOWN SPRINT · START / FINISH' : `CHECKPOINT ${i} / ${SPRINT.length - 1}`, i === 0);
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.h; // the gate faces along the road
    g.visible = i === 0;
    scene.add(g);
    return g;
  });
  const beam = beamMesh(0x46f0c0); beam.visible = false; scene.add(beam);
  const drop = beamMesh(0xffc531); drop.visible = false; scene.add(drop);
  let run = null;

  const paintGates = () => gates.forEach((g, i) => {
    if (!run || run.kind !== 'street') { g.visible = i === 0; g.userData.strip.material.opacity = 0.55; return; }
    const next = run.next % SPRINT.length;
    g.visible = i === next || i === (next + 1) % SPRINT.length || i === 0;
    g.userData.strip.material.opacity = i === next ? 0.85 : 0.25;
  });

  return {
    get run() { return run; },
    start: SPRINT[0],
    gates,
    // kind 'street': { countdown } ; kind 'courier': { to: {x, z, name}, limit (s) }
    begin(kind, opts = {}) {
      run = { kind, t: -(opts.countdown ?? 3), next: 1, hits: 0, ...opts };
      if (kind === 'street') { paintGates(); beam.visible = true; const g = SPRINT[1]; beam.position.set(g.x, 0, g.z); }
      if (kind === 'courier') { drop.visible = true; drop.position.set(opts.to.x, 0, opts.to.z); }
      return run;
    },
    cancel() { run = null; beam.visible = drop.visible = false; paintGates(); },
    // returns an event or null: {type:'go'} {type:'gate', n, of} {type:'finish', ms} {type:'deliver', ms} {type:'late'}
    update(dt, pos, t) {
      if (beam.visible) beam.userData.ring.rotation.y += dt;
      if (drop.visible) drop.rotation.y += dt * 0.8;
      if (!run) return null;
      const before = run.t;
      run.t += dt;
      if (before < 0 && run.t >= 0) return { type: 'go' };
      if (run.t < 0) return { type: 'count', n: Math.ceil(-run.t) };
      if (run.kind === 'street') {
        const next = run.next % SPRINT.length, g = SPRINT[next];
        // a gate counts when you cross it between its posts
        const dx = pos.x - g.x, dz = pos.z - g.z;
        const along = dx * Math.sin(g.h) + dz * Math.cos(g.h), across = dx * Math.cos(g.h) - dz * Math.sin(g.h);
        if (Math.abs(along) < 3.2 && Math.abs(across) < GATE_HALF + 0.5) {
          if (run.next === SPRINT.length) { const ms = Math.round(run.t * 1000); const r = { type: 'finish', ms, hits: run.hits }; this.cancel(); return r; }
          run.next++;
          paintGates();
          const nn = SPRINT[run.next % SPRINT.length]; beam.position.set(nn.x, 0, nn.z);
          return { type: 'gate', n: run.next - 1, of: SPRINT.length - 1 };
        }
        if (run.t > 15 * 60) { this.cancel(); return { type: 'late' }; }
      } else if (run.kind === 'courier') {
        if (Math.hypot(pos.x - run.to.x, pos.z - run.to.z) < 7) { const ms = Math.round(run.t * 1000); const r = { type: 'deliver', ms, left: run.limit - run.t, to: run.to }; this.cancel(); return r; }
        if (run.t > run.limit) { const r = { type: 'late', to: run.to }; this.cancel(); return r; }
      }
      return null;
    },
  };
}
