// The front doors of startup HQs. One shared pair of glass leaves moves to whichever
// entrance you are walking toward and swings open as you come close, so the city
// needs no extra meshes per building. main.js decides when you are close enough to go in.
import * as THREE from 'three';
import { Kit } from './geo.js';

const LEAF_W = 1.6, LEAF_H = 2.75;

function leaf(side) {
  // side -1 = left leaf (hinge on the left), +1 = right leaf
  const k = new Kit();
  const x = -side * LEAF_W / 2; // the leaf hangs off its hinge at x = 0
  k.box(LEAF_W, 0.09, 0.07, '#2b3238', { x, y: LEAF_H - 0.045 }, 'metal');
  k.box(LEAF_W, 0.12, 0.07, '#2b3238', { x, y: 0.06 }, 'metal');
  k.box(0.08, LEAF_H, 0.07, '#2b3238', { x: -side * 0.04, y: LEAF_H / 2 }, 'metal');
  k.box(0.08, LEAF_H, 0.07, '#2b3238', { x: -side * (LEAF_W - 0.04), y: LEAF_H / 2 }, 'metal');
  k.cyl(0.026, 0.026, 1.05, 8, '#d9dde1', { x: -side * (LEAF_W - 0.22), y: 1.15, z: 0.09 }, 'metal');
  k.box(0.04, 0.04, 0.09, '#d9dde1', { x: -side * (LEAF_W - 0.22), y: 1.6, z: 0.05 }, 'metal');
  k.box(0.04, 0.04, 0.09, '#d9dde1', { x: -side * (LEAF_W - 0.22), y: 0.7, z: 0.05 }, 'metal');
  const g = k.build({ shadow: false });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(LEAF_W - 0.16, LEAF_H - 0.2), PANE);
  pane.position.set(x, LEAF_H / 2 + 0.01, 0); pane.renderOrder = 2;
  g.add(pane);
  const hinge = new THREE.Group();
  hinge.position.x = side * LEAF_W; // hinge at the outer edge of the opening
  hinge.add(g);
  return hinge;
}
const PANE = new THREE.MeshStandardMaterial({ color: 0xbcd9e4, transparent: true, opacity: 0.34, roughness: 0.06, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });
PANE.userData.shared = true;

export function createDoorRig(scene) {
  const rig = new THREE.Group();
  rig.visible = false;
  const left = leaf(-1), right = leaf(1);
  rig.add(left, right);
  // warm light from inside, seen through the open doorway of a closed shop front
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(LEAF_W * 2 - 0.1, LEAF_H), new THREE.MeshBasicMaterial({ color: 0xffe7c2, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  spill.position.set(0, LEAF_H / 2, -0.12);
  rig.add(spill);
  scene.add(rig);
  let open = 0, want = 0, key = '';
  return {
    get open() { return open; },
    get key() { return key; },
    // x, z: the middle of the doorway on the facade; ry: which way the door faces; solid: a shop front with no glass lobby behind it
    place(id, x, y, z, ry, solid) {
      if (key !== id) { key = id; open = 0; }
      rig.position.set(x, y, z); rig.rotation.y = ry; rig.visible = true;
      spill.visible = !!solid;
    },
    hide() { rig.visible = false; key = ''; open = want = 0; },
    target(v) { want = Math.max(0, Math.min(1, v)); },
    update(dt) {
      if (!rig.visible) return;
      open += (want - open) * Math.min(1, dt * (want > open ? 7 : 4));
      const a = open * 1.45; // the leaves swing out toward the street, about 83 degrees
      left.rotation.y = -a; right.rotation.y = a;
      spill.material.opacity = open * 0.75;
    },
  };
}
