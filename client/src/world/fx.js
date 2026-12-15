// Celebrations: firework bursts for a grand opening or a finished quest.
// Peak-end rule (Kahneman et al. 1993): people judge an experience by its peak and its end,
// so the moments that matter most (opening day, a quest finished) get a visible peak.
import * as THREE from 'three';

const bursts = [];
const COLORS = [0xe5484d, 0xf2b705, 0x2f6bff, 0x00a37a, 0xb8f5d0, 0xe0399a];

export function burst(scene, pos, n = 3) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let k = 0; k < n; k++) {
    const count = 160;
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3), v = [];
    const c = new THREE.Vector3(pos.x + (Math.random() - 0.5) * 20, pos.y + 30 + Math.random() * 20, pos.z + (Math.random() - 0.5) * 20);
    for (let i = 0; i < count; i++) {
      p.set([c.x, c.y, c.z], i * 3);
      const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(14 + Math.random() * 10);
      v.push(d);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const mat = new THREE.PointsMaterial({ color: COLORS[(k + Math.floor(Math.random() * 6)) % 6], size: 1.4, transparent: true, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    bursts.push({ pts, v, life: 0, delay: k * 0.35, scene });
  }
}

export function updateFx(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    if (b.delay > 0) { b.delay -= dt; b.pts.visible = false; continue; }
    b.pts.visible = true; b.life += dt;
    const a = b.pts.geometry.attributes.position;
    for (let k = 0; k < b.v.length; k++) {
      b.v[k].y -= 9 * dt; b.v[k].multiplyScalar(0.985);
      a.array[k * 3] += b.v[k].x * dt; a.array[k * 3 + 1] += b.v[k].y * dt; a.array[k * 3 + 2] += b.v[k].z * dt;
    }
    a.needsUpdate = true;
    b.pts.material.opacity = Math.max(0, 1 - b.life / 2.2);
    if (b.life > 2.2) { b.scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
  }
}
