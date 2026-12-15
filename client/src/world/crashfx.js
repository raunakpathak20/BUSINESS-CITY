// Street and sky effects for the driving game: sparks when you scrape or hit something, smoke from
// a damaged engine or a drift, skid marks on the road, a boost flame and the jet's explosion.
// Everything is pooled (fixed buffers, nothing allocated per frame) so a long drive stays smooth.
import * as THREE from 'three';

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createCrashFx(scene) {
  const dot = softDot();
  // ---- sparks: additive points with gravity ----
  const N = 260;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sparkMat = new THREE.PointsMaterial({ size: 0.32, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const sparks = new THREE.Points(geo, sparkMat); sparks.frustumCulled = false; scene.add(sparks);
  for (let i = 0; i < N; i++) pos[i * 3 + 1] = -999;
  let head = 0, live = 0;
  const tint = { hot: [1, 0.72, 0.25], blue: [0.35, 0.7, 1], fire: [1, 0.42, 0.1] };
  function emit(x, y, z, n, speed, kind = 'hot', dir = null) {
    const c = tint[kind] || tint.hot;
    for (let k = 0; k < n; k++) {
      const i = head++ % N, j = i * 3;
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
      let vx = Math.random() - 0.5, vy = Math.random() * 0.9 + 0.2, vz = Math.random() - 0.5;
      if (dir) { vx = dir.x + vx * 0.5; vy = dir.y + vy * 0.3; vz = dir.z + vz * 0.5; }
      const s = speed * (0.35 + Math.random() * 0.65);
      vel[j] = vx * s; vel[j + 1] = vy * s; vel[j + 2] = vz * s;
      life[i] = 0.35 + Math.random() * 0.55;
      const f = 0.75 + Math.random() * 0.25;
      col[j] = c[0] * f; col[j + 1] = c[1] * f; col[j + 2] = c[2] * f;
    }
    live = Math.min(N, live + n);
  }

  // ---- smoke and fire puffs: billboards that rise, grow and fade ----
  const P = 64, puffs = [];
  for (let i = 0; i < P; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, transparent: true, depthWrite: false, opacity: 0, color: 0x777777 }));
    m.visible = false; scene.add(m); puffs.push({ m, t: 0, life: 1, grow: 1, rise: 1, op: 0.5 });
  }
  let ph = 0;
  function puff(x, y, z, { size = 1.2, grow = 3, rise = 1.6, life = 1.6, color = 0x8a8a8a, op = 0.45, additive = false } = {}) {
    const p = puffs[ph++ % P];
    p.m.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
    p.m.scale.setScalar(size); p.m.material.color.setHex(color);
    p.m.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    Object.assign(p, { t: 0, life: life * (0.8 + Math.random() * 0.4), grow, rise, op, size });
    p.m.visible = true;
  }

  // ---- skid marks: one instanced quad per mark, oldest reused first ----
  const S = 420;
  const skidMat = new THREE.MeshBasicMaterial({ color: 0x15171a, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.28, 0.7).rotateX(-Math.PI / 2), skidMat, S);
  skids.frustumCulled = false; skids.count = 0; scene.add(skids);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  let sh = 0;
  function skid(x, y, z, h) {
    Q.setFromAxisAngle(UP, h); V.set(x, y + 0.03, z);
    M.compose(V, Q, ONE); skids.setMatrixAt(sh % S, M);
    sh++; skids.count = Math.min(S, sh); skids.instanceMatrix.needsUpdate = true;
  }

  // ---- explosion flash ----
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffc36b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 }));
  flash.visible = false; scene.add(flash);
  let flashT = 9;

  return {
    sparks: emit,
    puff,
    skid,
    smoke(x, y, z, n = 3, dark = false) { for (let i = 0; i < n; i++) puff(x, y, z, { size: dark ? 1.6 : 1.1, grow: dark ? 4 : 2.6, color: dark ? 0x2a2a2a : 0xb8b8b8, op: dark ? 0.6 : 0.35, life: dark ? 2.4 : 1.2, rise: dark ? 2.4 : 0.8 }); },
    explode(x, y, z, big = 1) {
      emit(x, y, z, Math.round(90 * big), 26 * big, 'fire');
      emit(x, y, z, Math.round(40 * big), 14 * big, 'hot');
      for (let i = 0; i < 10; i++) puff(x, y, z, { size: 3 * big, grow: 9 * big, rise: 3, life: 1.1, color: 0xff7a1a, op: 0.85, additive: true });
      for (let i = 0; i < 12; i++) puff(x, y + 1, z, { size: 4 * big, grow: 12 * big, rise: 5, life: 3.4, color: 0x262626, op: 0.7 });
      flash.position.set(x, y, z); flash.visible = true; flashT = 0; flash.userData.big = big;
    },
    update(dt) {
      if (live > 0) {
        let any = 0;
        for (let i = 0; i < N; i++) {
          if (life[i] <= 0) continue;
          const j = i * 3;
          life[i] -= dt;
          if (life[i] <= 0) { pos[j + 1] = -999; continue; }
          any++;
          vel[j + 1] -= 18 * dt;
          pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
          if (pos[j + 1] < 0.05) { pos[j + 1] = 0.05; vel[j + 1] *= -0.35; vel[j] *= 0.6; vel[j + 2] *= 0.6; }
          const fade = Math.min(1, life[i] * 3);
          col[j] *= 0.985 + 0.015 * fade; col[j + 1] *= 0.96 + 0.04 * fade; col[j + 2] *= 0.94 + 0.06 * fade;
        }
        live = any;
        geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      }
      for (const p of puffs) {
        if (!p.m.visible) continue;
        p.t += dt;
        const k = p.t / p.life;
        if (k >= 1) { p.m.visible = false; continue; }
        p.m.position.y += p.rise * dt * (1 - k * 0.5);
        p.m.scale.setScalar(p.size + p.grow * k);
        p.m.material.opacity = p.op * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
      }
      if (flash.visible) {
        flashT += dt;
        const big = flash.userData.big || 1;
        flash.scale.setScalar((6 + flashT * 60) * big);
        flash.material.opacity = Math.max(0, 1 - flashT / 0.45);
        if (flashT > 0.45) flash.visible = false;
      }
    },
  };
}
