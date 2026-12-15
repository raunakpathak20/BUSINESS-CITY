// Pedestrians: a few hundred people walking the sidewalks and Founders Square. They are drawn as
// instanced body parts (one draw call per part for everyone) and animated on the CPU.
// They are scenery only and are never counted as visitors anywhere in the product.
import * as THREE from 'three';
import { CITY, DISTRICT_MAP, blockCenter, blockKind } from '../../../shared/config.js';
import { KERB } from './city.js';
import { rng } from './geo.js';

const SKIN = ['#8d5524', '#a8683a', '#c68642', '#d79a64', '#e0ac69', '#f1c27d'];
const SHIRT = ['#f4efe6', '#2f6bff', '#e5484d', '#f2b705', '#00a37a', '#7b61ff', '#222222', '#c06c52', '#5aa0c8', '#ffffff', '#ff9933', '#8a2b5d', '#3a6b4a'];
const PANTS = ['#2b3440', '#1d1f22', '#4a4d52', '#6b5a43', '#2f3e5c', '#d8cfc0'];
const HAIR = ['#141414', '#2b1d12', '#3b2a1e', '#5a5a5a'];

export function createPeople(scene, count = 260) {
  const R = rng('people');
  const people = [];
  const blocks = [];
  for (let j = -CITY.RING; j < CITY.N + CITY.RING; j++) for (let i = -CITY.RING; i < CITY.N + CITY.RING; i++) { const k = blockKind(i, j); if (k !== 'plaza' && k !== 'park' && k !== 'outside') blocks.push(blockCenter(i, j)); }
  const E = 36.6; // walking line along the sidewalk (between shop fronts and the trees)
  const per = 8 * E;
  for (let k = 0; k < count; k++) {
    const kind = k < count * 0.78 ? 'street' : k < count * 0.92 ? 'ring' : 'idle';
    const p = {
      kind, b: blocks[Math.floor(R() * blocks.length)], t: R() * per, dir: R() < 0.5 ? 1 : -1, off: (R() - 0.5) * 1.6,
      v: 1.05 + R() * 0.6, ph: R() * 6, h: 0, x: 0, z: 0, r: 13 + R() * 30, a: R() * 6.283, idleH: R() * 6.283,
      skin: SKIN[Math.floor(R() * SKIN.length)], shirt: SHIRT[Math.floor(R() * SHIRT.length)], pants: PANTS[Math.floor(R() * PANTS.length)], hair: HAIR[Math.floor(R() * HAIR.length)],
      s: 0.92 + R() * 0.16,
    };
    if (kind === 'idle') { const c = p.b; const side = Math.floor(R() * 4); const u = (R() - 0.5) * 60; p.x = side < 2 ? c.x + u : c.x + (side === 2 ? -35.2 : 35.2); p.z = side < 2 ? c.z + (side === 0 ? -35.2 : 35.2) : c.z + u; p.h = Math.atan2(c.x - p.x, c.z - p.z) + Math.PI; }
    people.push(p);
  }
  const n = people.length;
  const mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const std = () => new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const torso = mk(new THREE.BoxGeometry(0.42, 0.62, 0.24).translate(0, 0.31, 0), std());
  const head = mk(new THREE.SphereGeometry(0.12, 10, 8), std());
  const hair = mk(new THREE.SphereGeometry(0.128, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), std());
  const legG = new THREE.BoxGeometry(0.15, 0.86, 0.17).translate(0, -0.43, 0);
  const armG = new THREE.BoxGeometry(0.1, 0.6, 0.11).translate(0, -0.3, 0);
  const legL = mk(legG, std()), legR = mk(legG, std()), armL = mk(armG, std()), armR = mk(armG, std());
  const c = new THREE.Color();
  people.forEach((p, k) => {
    torso.setColorAt(k, c.set(p.shirt)); armL.setColorAt(k, c); armR.setColorAt(k, c);
    head.setColorAt(k, c.set(p.skin)); hair.setColorAt(k, c.set(p.hair));
    legL.setColorAt(k, c.set(p.pants)); legR.setColorAt(k, c);
  });
  const M = new THREE.Matrix4(), L = new THREE.Matrix4(), O = new THREE.Matrix4(), S = new THREE.Matrix4();

  function place(p) {
    if (p.kind === 'street') {
      const t = ((p.t % per) + per) % per, side = Math.floor(t / (2 * E)), u = (t % (2 * E)) - E;
      const e = E + p.off, cx = p.b.x, cz = p.b.z;
      // clockwise loop around the block; heading follows the direction of travel
      if (side === 0) { p.x = cx + u; p.z = cz - e; p.h = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else if (side === 1) { p.x = cx + e; p.z = cz + u; p.h = p.dir > 0 ? 0 : Math.PI; }
      else if (side === 2) { p.x = cx - u; p.z = cz + e; p.h = p.dir > 0 ? -Math.PI / 2 : Math.PI / 2; }
      else { p.x = cx - e; p.z = cz - u; p.h = p.dir > 0 ? Math.PI : 0; }
    } else if (p.kind === 'ring') {
      p.x = Math.cos(p.a) * p.r; p.z = Math.sin(p.a) * p.r;
      p.h = Math.atan2(-Math.sin(p.a) * p.dir, Math.cos(p.a) * p.dir);
    }
  }

  return {
    people,
    update(dt, cam) {
      let k = 0;
      for (const p of people) {
        const moving = p.kind !== 'idle';
        if (p.kind === 'street') p.t += p.dir * p.v * dt;
        else if (p.kind === 'ring') p.a += (p.dir * p.v * dt) / p.r;
        if (moving) place(p); else p.h = p.idleH;
        p.ph += dt * (moving ? p.v * 5.2 : 1.2);
        const sw = moving ? Math.sin(p.ph) * 0.55 : Math.sin(p.ph) * 0.04;
        const bob = moving ? Math.abs(Math.sin(p.ph)) * 0.04 : 0;
        const sc = p.s;
        M.makeRotationY(p.h); S.makeScale(sc, sc, sc); M.multiply(S); M.setPosition(p.x, KERB + bob, p.z);
        torso.setMatrixAt(k, O.multiplyMatrices(M, L.makeTranslation(0, 0.9, 0)));
        head.setMatrixAt(k, O.multiplyMatrices(M, L.makeTranslation(0, 1.67, 0)));
        hair.setMatrixAt(k, O.multiplyMatrices(M, L.makeTranslation(0, 1.685, -0.005)));
        legL.setMatrixAt(k, O.multiplyMatrices(M, L.makeRotationX(sw).setPosition(-0.1, 0.9, 0)));
        legR.setMatrixAt(k, O.multiplyMatrices(M, L.makeRotationX(-sw).setPosition(0.1, 0.9, 0)));
        armL.setMatrixAt(k, O.multiplyMatrices(M, L.makeRotationX(-sw * 0.8).setPosition(-0.27, 1.48, 0)));
        armR.setMatrixAt(k, O.multiplyMatrices(M, L.makeRotationX(sw * 0.8).setPosition(0.27, 1.48, 0)));
        k++;
      }
      for (const m of [torso, head, hair, legL, legR, armL, armR]) m.instanceMatrix.needsUpdate = true;
    },
  };
}
