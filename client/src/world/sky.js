// Life above the city: drifting clouds, flocks of birds, an advertising blimp whose LED screens
// play the city's ad network, a helicopter doing loops, and an airliner with a contrail.
// Things that move in the sky make a world feel alive, and the blimp gives advertisers a slot
// that every flyer and every street-level visitor can see.
import * as THREE from 'three';
import { Kit, rng } from './geo.js';

function cloudTexture(seed) {
  const r = rng('cloud' + seed), c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = 70 + r() * 372, y = 110 + (r() - 0.5) * 70 - Math.sin((x / 512) * Math.PI) * 30, rad = 40 + r() * 70;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, 'rgba(255,255,255,0.75)'); grd.addColorStop(0.6, 'rgba(250,250,252,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createSkyLife(scene, screens) {
  const R = rng('sky');
  const items = [];

  // ---- Clouds ----
  const cloudTex = [0, 1, 2].map(cloudTexture);
  const clouds = [];
  // High and sparse, so they never hide the skyline from the jet or the aerial views.
  for (let i = 0; i < 20; i++) {
    const m = new THREE.SpriteMaterial({ map: cloudTex[i % 3], transparent: true, depthWrite: false, opacity: 0.7, fog: false });
    const s = new THREE.Sprite(m);
    const w = 220 + R() * 260;
    s.scale.set(w, w * 0.4, 1);
    s.position.set((R() - 0.5) * 3000, 480 + R() * 140, (R() - 0.5) * 3000);
    s.userData.v = 2 + R() * 3;
    scene.add(s); clouds.push(s);
  }

  // ---- Birds (instanced, flapping) ----
  const wingG = (s) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.28, s * 0.75, 0, -0.12, 0, 0, -0.12], 3)); return g; };
  const NB = 36;
  const birdM = new THREE.MeshBasicMaterial({ color: 0x23262b, side: THREE.DoubleSide });
  const birdL = new THREE.InstancedMesh(wingG(-1), birdM, NB), birdR = new THREE.InstancedMesh(wingG(1), birdM, NB);
  const birds = new THREE.Group(); birds.add(birdL, birdR);
  const flocks = [0, 1, 2, 3].map((k) => ({ cx: (R() - 0.5) * 500, cz: (R() - 0.5) * 500, y: 38 + R() * 40, r: 60 + R() * 90, w: (0.08 + R() * 0.05) * (k % 2 ? 1 : -1), a: R() * 6 }));
  const offs = Array.from({ length: NB }, (_, i) => ({ f: flocks[i % 4], dx: (R() - 0.5) * 14, dy: (R() - 0.5) * 5, dz: (R() - 0.5) * 14, ph: R() * 6, s: 1.2 + R() * 0.6 }));
  scene.add(birds);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();

  // ---- Blimp with LED screens on both sides ----
  const blimp = new THREE.Group();
  {
    const k = new Kit();
    k.sphere(1, '#eef0f2', { sx: 26, sy: 7, sz: 7 }, 'matte', 28, 18);
    k.box(10, 2.2, 3, '#2b2d31', { y: -7.4 }, 'metal');
    k.box(9, 0.8, 3.1, '#9fb8c8', { y: -7.1 }, 'glass');
    for (const [rx, ry] of [[0, 0], [Math.PI / 2, 0]]) k.box(0.4, 9, 6, '#e5484d', { x: -23, rx, ry });
    blimp.add(k.build());
    for (const s of [1, -1]) {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(18, 8.4), screens.channel(3 + (s > 0 ? 0 : 1)));
      scr.position.set(1, -0.6, s * 7.2); scr.rotation.y = s > 0 ? 0 : Math.PI; blimp.add(scr);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(18.6, 9, 0.2), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 })); fr.position.set(1, -0.6, s * 7.08); blimp.add(fr);
    }
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3030, toneMapped: false })); nav.position.set(-26, 0, 0); blimp.add(nav);
    blimp.userData.nav = nav;
  }
  scene.add(blimp);

  // ---- Helicopter ----
  const heli = new THREE.Group();
  const rotor = new THREE.Group();
  {
    const k = new Kit();
    k.sphere(1, '#1f3b57', { sx: 2.2, sy: 1.3, sz: 1.3 }, 'metal', 16, 12);
    k.sphere(1, '#9fc3e0', { x: 1.1, y: 0.25, sx: 1.2, sy: 0.9, sz: 1.1 }, 'glass', 14, 10);
    k.box(5, 0.45, 0.45, '#1f3b57', { x: -3.6, y: 0.4 }, 'metal');
    k.box(0.8, 1.8, 0.15, '#f2b705', { x: -6, y: 1.1 });
    for (const s of [-1, 1]) k.box(3.4, 0.12, 0.12, '#222', { y: -1.45, z: s * 0.9 }, 'metal');
    k.cyl(0.12, 0.12, 0.7, 8, '#222', { y: 1.5 }, 'metal');
    heli.add(k.build());
    const blade = new THREE.Mesh(new THREE.BoxGeometry(11, 0.08, 0.5), new THREE.MeshStandardMaterial({ color: 0x1a1a1a }));
    const blade2 = blade.clone(); blade2.rotation.y = Math.PI / 2;
    rotor.add(blade, blade2); rotor.position.y = 1.85; heli.add(rotor);
  }
  heli.scale.setScalar(1.1);
  scene.add(heli);

  // ---- Airliner with a contrail ----
  const plane = new THREE.Group();
  {
    const k = new Kit();
    k.cyl(1.6, 1.6, 34, 12, '#f4f4f4', { rz: Math.PI / 2 }, 'matte');
    k.box(10, 0.4, 34, '#e9e9e9', { x: 2 });
    k.box(4, 0.3, 11, '#e9e9e9', { x: -15 });
    k.box(4, 6, 0.4, '#2f6bff', { x: -15, y: 3 });
    plane.add(k.build({ shadow: false }));
    const trail = new THREE.Mesh(new THREE.PlaneGeometry(420, 3), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    trail.position.x = -228; trail.rotation.x = Math.PI / 2; plane.add(trail);
  }
  plane.scale.setScalar(0.9);
  scene.add(plane);

  return {
    blimp,
    update(dt, t, night) {
      // clouds drift with the wind and wrap around
      for (const c of clouds) {
        c.position.x += c.userData.v * dt; if (c.position.x > 1500) c.position.x = -1500;
        c.material.opacity = 0.7 - night * 0.5;
        c.material.color.setScalar(1 - night * 0.75);
      }
      // birds circle in loose flocks
      for (const f of flocks) f.a += f.w * dt;
      offs.forEach((o, i) => {
        const f = o.f, a = f.a + o.dx * 0.004;
        P.set(f.cx + Math.cos(a) * (f.r + o.dx), f.y + o.dy + Math.sin(t * 0.7 + o.ph) * 1.5, f.cz + Math.sin(a) * (f.r + o.dz));
        const yaw = -a + (f.w > 0 ? 0 : Math.PI);
        const flap = Math.sin(t * 9 + o.ph) * 0.55;
        S.set(o.s, o.s, o.s);
        birdL.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(0, yaw, -flap, 'YXZ')), S));
        birdR.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(0, yaw, flap, 'YXZ')), S));
      });
      birdL.instanceMatrix.needsUpdate = birdR.instanceMatrix.needsUpdate = true;
      birds.visible = night < 0.7;
      // blimp: a slow lap around the city
      const ba = t * 0.012;
      blimp.position.set(Math.cos(ba) * 330, 105 + Math.sin(t * 0.2) * 2, Math.sin(ba) * 330);
      blimp.rotation.y = -ba - Math.PI / 2;
      blimp.userData.nav.visible = Math.sin(t * 4) > 0.6;
      // helicopter: a figure of eight over the districts
      const ha = t * 0.07;
      const hx = Math.sin(ha) * 230, hz = Math.sin(ha * 2) * 120;
      const nx = Math.sin(ha + 0.01) * 230, nz = Math.sin((ha + 0.01) * 2) * 120;
      heli.position.set(hx, 72 + Math.sin(t * 0.5) * 3, hz);
      heli.rotation.set(0, Math.atan2(nx - hx, nz - hz) - Math.PI / 2, 0.12);
      rotor.rotation.y += dt * 38;
      // airliner crossing high above, every ~3 minutes
      const pt = (t % 180) / 180;
      plane.position.set(-1100 + pt * 2200, 620, -380 + pt * 300);
      plane.rotation.y = -Math.atan2(300, 2200);
    },
  };
}
