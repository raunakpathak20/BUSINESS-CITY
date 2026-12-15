// Garden squares: four public gardens in the startup district (SQUARES in shared/config.js).
// Each one has a lawn crossed by diagonal paths, a fountain with benches in the middle, flower beds
// in the square's own colour, lamps along the paths and a stone sign with its name. Plots that face
// a garden square across the street are premium.
import * as THREE from 'three';
import { CITY, SQUARES, blockCenter } from '../../../shared/config.js';
import { Kit, rng } from './geo.js';
import { labelTexture } from './textures.js';

const IN = CITY.BLOCK / 2 - 6; // 34: half the block inside the sidewalks
const FLOWERS = { banyan: ['#f2a643', '#ffffff'], neem: ['#f4e04d', '#ffffff'], gulmohar: ['#e2482d', '#f28a3a'], amaltas: ['#f2c12e', '#ffe680'] };

export function buildSquares(scene, { colliders, kerb, addTrees }) {
  const kit = new Kit(), trees = [], list = [];
  for (const q of SQUARES) {
    const c = blockCenter(q.block[0], q.block[1]), R = rng('square/' + q.id);
    const y = kerb, at = (x, h, z, o = {}) => ({ x: c.x + x, y: y + h, z: c.z + z, ...o });
    // lawn, a low stone edge, and diagonal paths that meet at a round plaza
    kit.box(2 * IN, 0.1, 2 * IN, '#5e8c4a', at(0, 0.05, 0), 'leaf');
    for (const s of [-1, 1]) {
      kit.box(2 * IN + 0.4, 0.35, 0.4, '#bdb6a8', at(0, 0.17, s * IN));
      kit.box(0.4, 0.35, 2 * IN + 0.4, '#bdb6a8', at(s * IN, 0.17, 0));
    }
    for (const a of [Math.PI / 4, -Math.PI / 4]) kit.box(4, 0.12, 2 * IN * Math.SQRT2 - 2, '#d6ccb8', at(0, 0.11, 0, { ry: a }));
    for (const [ax, az] of [[1, 0], [0, 1]]) kit.box(ax ? 2 * IN : 3.2, 0.115, az ? 2 * IN : 3.2, '#d6ccb8', at(0, 0.108, 0));
    kit.cyl(10, 10, 0.13, 48, '#ddd3bf', at(0, 0.12, 0));
    kit.cyl(10.2, 10.2, 0.05, 48, '#b9ad97', at(0, 0.1, 0));
    // fountain
    kit.cyl(4.2, 4.4, 0.7, 40, '#cfc6b4', at(0, 0.45, 0));
    kit.cyl(3.8, 3.8, 0.08, 40, '#2f8da0', at(0, 0.78, 0), 'glass');
    kit.cyl(0.6, 0.9, 1.6, 20, '#cfc6b4', at(0, 1.3, 0));
    kit.cyl(1.6, 0.5, 0.35, 24, '#cfc6b4', at(0, 2.2, 0));
    kit.cyl(0.25, 0.08, 1.4, 10, '#e8fbff', at(0, 2.9, 0), 'glow');
    colliders.push({ x: c.x, z: c.z, hw: 4.4, hd: 4.4, h: 3 });
    // benches around the plaza, facing the fountain
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8, bx = Math.cos(a) * 7.6, bz = Math.sin(a) * 7.6, ry = -a + Math.PI / 2;
      kit.box(2.4, 0.42, 0.7, '#cfc8bb', at(bx, 0.33, bz, { ry }));
      kit.box(2.2, 0.08, 0.6, '#8a5a3b', at(bx, 0.58, bz, { ry }));
    }
    // flower beds in the square's colours between the paths, and trees around the edge
    const cols = FLOWERS[q.id];
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const bx = Math.cos(a) * 17, bz = Math.sin(a) * 17;
      kit.box(9, 0.35, 9, '#bdb6a8', at(bx, 0.27, bz, { ry: Math.PI / 4 }));
      kit.box(8.4, 0.3, 8.4, '#3f6b35', at(bx, 0.38, bz, { ry: Math.PI / 4 }), 'leaf');
      for (let i = 0; i < 26; i++) {
        const u = (R() - 0.5) * 7.2, v = (R() - 0.5) * 7.2, p = { x: (u - v) * Math.SQRT1_2, z: (u + v) * Math.SQRT1_2 };
        kit.add(new THREE.IcosahedronGeometry(0.32, 0), cols[i % 2], 'matte', at(bx + p.x, 0.62, bz + p.z, { sy: 0.7 }));
      }
      trees.push([c.x + bx, c.z + bz, 1.1 + R() * 0.3, y + 0.5]);
      colliders.push({ x: c.x + bx, z: c.z + bz, hw: 4.4, hd: 4.4, h: 0.5 });
    }
    for (let t = -28; t <= 28; t += 14) for (const s of [-1, 1]) {
      if (Math.abs(t) < 4) continue;
      trees.push([c.x + t, c.z + s * 29, 1 + R() * 0.35, y + 0.1]);
      trees.push([c.x + s * 29, c.z + t, 1 + R() * 0.35, y + 0.1]);
    }
    // lamps along the diagonal paths
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const d of [15, 25]) {
      const lx = sx * d * Math.SQRT1_2 + sx * 2.6, lz = sz * d * Math.SQRT1_2 - sz * 2.6;
      kit.cyl(0.07, 0.09, 3.6, 8, '#2d3135', at(lx, 1.8, lz), 'metal');
      kit.sphere(0.26, '#fff1cf', at(lx, 3.7, lz), 'glow');
    }
    // the name, on a low stone sign at the corner nearest Founders Square
    const sx = -Math.sign(c.x), sz = -Math.sign(c.z), nx = sx * (IN - 3), nz = sz * (IN - 3);
    const ry = Math.atan2(sx, sz); // face the corner toward Founders Square
    kit.box(7.4, 1.3, 0.9, '#cfc6b4', at(nx, 0.65, nz, { ry }));
    const label = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 0.95), new THREE.MeshBasicMaterial({ map: labelTexture(q.name.toUpperCase(), '#cfc6b4', '#2c3a2a', 768, 108, 62) }));
    label.position.set(c.x + nx + Math.sin(ry) * 0.46, y + 0.75, c.z + nz + Math.cos(ry) * 0.46); label.rotation.y = ry;
    scene.add(label);
    colliders.push({ x: c.x + nx, z: c.z + nz, hw: 2.6, hd: 2.6, h: 1.3 });
    list.push({ def: q, x: c.x, z: c.z });
  }
  scene.add(kit.build());
  addTrees(scene, trees, 'squares');
  return list;
}
