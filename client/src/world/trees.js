// Three crossed cutouts and a curved cap share a crown. Dappled light and leaf clusters are baked
// once, retaining a detailed silhouette from street level and from the air.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cityTiles, rng } from './geo.js';

function canopy() {
  const r = rng('plane-tree');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const clusters = [];
  for (let i = 0; i < 110; i++) {
    const a = r() * Math.PI * 2, d = 165 * Math.sqrt(r());
    clusters.push({ x: 256 + d * Math.sin(a), y: 256 + d * Math.cos(a), s: 29 + r() * 48, light: r() * .21 });
  }
  for (const { x, y, s, light } of clusters.sort((a, b) => b.y - a.y)) {
    const l = (1 - y / 512) * .52 + light;
    for (let j = 0; j < 450; j++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * s;
      const dx = Math.sin(a) * d, dy = Math.cos(a) * d;
      const v = Math.max(.05, Math.min(1, l + r() * .29 - (dx + dy) / s * .23));
      g.fillStyle = `rgb(${Math.floor(19 + 150 * v)},${Math.floor(48 + 158 * v)},${Math.floor(28 + 61 * v)})`;
      g.beginPath();
      g.ellipse(x + dx, y + dy, 2 + r() * 4, 2 + r() * 2, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let assets;
function geometry() {
  if (assets) return assets;
  const parts = [];
  for (let i = 0; i < 3; i++) {
    parts.push(new THREE.PlaneGeometry(6.9, 6.4).rotateX(.14).rotateY(i * Math.PI * 2 / 3));
  }
  // The dome reads as a leafy mass from above without an exposed flat edge at eye level.
  const cap = new THREE.SphereGeometry(1, 9, 3, 0, Math.PI * 2, 0, Math.PI * .51).scale(3.3, 2.67, 3.3);
  const { uv, position } = cap.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / 6.6 + .5, position.getZ(i) / 6.6 + .5);
  }
  parts.push(cap.translate(0, -.23, 0));
  // Smooth the lighting across the cutouts, including the underside of a crown.
  const crown = mergeGeometries(parts);
  const { position: pos, normal } = crown.attributes;
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  crown.translate(0, 5.35, 0);
  const branches = [new THREE.CylinderGeometry(.11, .22, 4.6, 6, 1, true).translate(0, 2.3, 0)];
  for (let i = 0; i < 3; i++) {
    const twig = new THREE.CylinderGeometry(.04, .12, 2.1, 4, 1, true).translate(0, 1.05, 0);
    branches.push(twig.rotateZ(.72).rotateY(i * 2.09).translate(0, 2.45 + i * .28, 0));
  }
  assets = {
    trunk: mergeGeometries(branches), crown,
    bark: new THREE.MeshLambertMaterial({ color: 0x61483a }),
    leaves: new THREE.MeshLambertMaterial({
      map: canopy(), side: THREE.DoubleSide, alphaTest: .46,
      emissive: 0x16230c, shadowSide: THREE.DoubleSide,
    }),
  };
  return assets;
}

export function addTrees(scene, spots, seed) {
  if (!spots.length) return;
  const R = rng(seed), { trunk, crown, bark, leaves } = geometry();
  // Keep local gardens as a single batch, split only citywide planting.
  const tiles = spots.length > 400 ? cityTiles(spots, spot => spot) : [spots];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const p = new THREE.Vector3(), e = new THREE.Euler(), col = new THREE.Color();
  for (const tile of tiles) {
    const stems = new THREE.InstancedMesh(trunk, bark, tile.length);
    const tops = new THREE.InstancedMesh(crown, leaves, tile.length);
    tile.forEach(([x, z, sc = 1, y = 0], i) => {
      const yaw = R() * 6.28, width = sc * (.96 + R() * .28);
      m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw, 0)), s.set(width, sc, width));
      stems.setMatrixAt(i, m); tops.setMatrixAt(i, m);
      tops.setColorAt(i, col.setRGB(.53 + R() * .65, .64 + R() * .42, .52 + R() * .73));
    });
    stems.castShadow = tops.castShadow = tops.receiveShadow = true;
    scene.add(stems, tops);
  }
}
