// Pedestrians: a few hundred people walking the sidewalks and Founders Square. They are drawn as
// instanced body parts (one draw call per part for everyone) and animated on the CPU.
// They are scenery only and are never counted as visitors anywhere in the product.
import * as THREE from 'three';
import { CITY, DISTRICT_MAP, blockCenter, blockKind } from '../../../shared/config.js';
import { KERB } from './city.js';
import { rng } from './geo.js';
import { profile, contactMap } from './avatar.js';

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
  const std = () => new THREE.MeshLambertMaterial();
  const torso = mk(profile([[-.06,.16,.108],[.012,.19,.135],[.19,.173,.117],
    [.45,.213,.134],[.54,.227,.118],[.605,.115,.094],[.62,.018,.028]], 8),std());
  const head = mk(profile([[-.18,.068,.064],[-.135,.085,.098,.026],[-.025,.116,.127,.012],
    [.095,.112,.104],[.126,.035,.036]], 8),std());
  const hair = mk(new THREE.SphereGeometry(.129,8,5,0,Math.PI*2,0,1.94)
    .scale(1,1.05,1.09).rotateX(-.28),std());
  const legG = profile([[-.827,.067,.073],[-.4,.082,.087,.017],[-.18,.096,.109],[.012,.102,.121]],7);
  const armG = profile([[-.56,.055,.058,.064],[-.32,.063,.063,-.024],
    [-.087,.077,.085],[.011,.066,.073],[.054,.019,.022]],7);
  const shoeG = new THREE.SphereGeometry(1,7,4).scale(.085,.068,.139).translate(0,-.837,.048);
  const handG = new THREE.SphereGeometry(1,6,4).scale(.054,.085,.058).translate(0,-.602,.076);
  const legL = mk(legG,std()), legR = mk(legG,std()), armL = mk(armG,std()), armR = mk(armG,std());
  const shoeL = mk(shoeG,std()), shoeR = mk(shoeG,std()), handL = mk(handG,std()), handR = mk(handG,std());
  const shadow = mk(new THREE.PlaneGeometry(1.01,.78).rotateX(-Math.PI/2),contactMap());
  shadow.castShadow = false;
  const parts = [torso,head,hair,legL,legR,armL,armR,shoeL,shoeR,handL,handR,shadow];
  const c = new THREE.Color();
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
        if (cam && (cam.x - p.x) ** 2 + (cam.z - p.z) ** 2 + cam.y ** 2 > 220 ** 2) continue;
        torso.setColorAt(k, c.set(p.shirt)); armL.setColorAt(k, c); armR.setColorAt(k, c);
        head.setColorAt(k, c.set(p.skin)); handL.setColorAt(k,c); handR.setColorAt(k,c); hair.setColorAt(k, c.set(p.hair));
        legL.setColorAt(k, c.set(p.pants)); legR.setColorAt(k, c);
        shoeL.setColorAt(k,c.set(p.hair)); shoeR.setColorAt(k,c);
        const sw = moving ? Math.sin(p.ph) * 0.42 : Math.sin(p.ph) * 0.04;
        const bob = moving ? (1 - Math.abs(Math.sin(p.ph))) * .03 : 0;
        const sc = p.s;
        M.makeRotationY(p.h); S.makeScale(sc, sc, sc); M.multiply(S); M.setPosition(p.x, KERB + bob, p.z);
        shadow.setMatrixAt(k,O.makeTranslation(p.x,KERB+.071,p.z));
        torso.setMatrixAt(k, O.multiplyMatrices(M, L.makeTranslation(0, 0.9, 0)));
        head.setMatrixAt(k, O.multiplyMatrices(M, L.makeTranslation(0, 1.67, 0)));
        hair.setMatrixAt(k, O.multiplyMatrices(M, L.makeTranslation(0, 1.685, -0.005)));
        legL.setMatrixAt(k, O.multiplyMatrices(M, L.makeRotationX(sw).setPosition(-0.1, 0.9, 0))); shoeL.setMatrixAt(k,O);
        legR.setMatrixAt(k, O.multiplyMatrices(M, L.makeRotationX(-sw).setPosition(0.1, 0.9, 0))); shoeR.setMatrixAt(k,O);
        armL.setMatrixAt(k, O.multiplyMatrices(M, L.makeRotationX(-sw * 0.8).setPosition(-0.24, 1.402, 0))); handL.setMatrixAt(k,O);
        armR.setMatrixAt(k, O.multiplyMatrices(M, L.makeRotationX(sw * 0.8).setPosition(0.24, 1.402, 0))); handR.setMatrixAt(k,O);
        k++;
      }
      for (const m of parts) {
        m.count = k;
        m.visible = k > 0;
        if (k) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      }
    },
  };
}
