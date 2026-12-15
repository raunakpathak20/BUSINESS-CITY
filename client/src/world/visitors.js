// Live visitors share geometry with traffic and the local jet. Only the
// avatar and name tag belong to this visitor and need disposal on departure.
import * as THREE from 'three';
import { makeAvatar, animateAvatar, setPose } from './avatar.js';
import { vehicleModel } from './vehicles.js';

export function createVisitors(scene, jet, groundY) {
  const visitors = new Map();
  function remove(id, v) {
    scene.remove(v.root);
    v.avatar.traverse(o => {
      if (o.isMesh) o.geometry.dispose();
      if (o.material && !o.material.userData.shared) {
        if (o.isSprite) o.material.map.dispose();
        o.material.dispose();
      }
    });
    visitors.delete(id);
  }
  function changeMode(v, mode) {
    if (v.vehicle) v.root.remove(v.vehicle);
    v.vehicle = mode === 'jet' ? jet.clone() :
      mode === 'car' ? vehicleModel('suv', '#b3202a') :
      mode === 'bike' ? vehicleModel('scooter', '#1877ce') : null;
    if (v.vehicle) {
      v.vehicle.rotation.set(0, 0, 0);
      v.vehicle.position.set(0, 0, 0);
      v.vehicle.visible = true;
      v.root.add(v.vehicle);
    }
    v.avatar.visible = mode === 'walk' || mode === 'bike';
    setPose(v.avatar, mode === 'bike' ? 'ride' : 'walk');
    v.mode = mode;
    v.root.position.copy(v.target);
  }
  function sync(players) {
    const seen = new Set();
    for (const p of players) {
      if (p.inside) continue;
      const mode = p.m || 'walk';
      seen.add(p.id);
      let v = visitors.get(p.id);
      if (!v) {
        const root = new THREE.Group();
        root.name = 'Visitor';
        v = { root, avatar: makeAvatar({ ...p.avatar, name:p.name }), target:new THREE.Vector3() };
        root.add(v.avatar);
        scene.add(root);
        visitors.set(p.id, v);
      }
      const ground = groundY(p.x, p.z);
      v.target.set(p.x, mode === 'jet' ? Math.max(ground, p.y || 0) : ground, p.z);
      if (v.mode !== mode) changeMode(v, mode);
      // A metro trip or a shared link should not send the model through blocks.
      if (v.root.position.distanceToSquared(v.target) > 50 * 50) v.root.position.copy(v.target);
      v.root.rotation.y = p.r || 0;
    }
    for (const [id, v] of visitors) if (!seen.has(id)) remove(id, v);
  }
  function update(dt, camera) {
    for (const v of visitors.values()) {
      const pos = v.root.position;
      const distance = pos.distanceToSquared(camera);
      const range = v.mode === 'jet' ? 650 : v.mode === 'car' ? 225 : 125;
      v.root.visible = distance < range * range;
      if (!v.root.visible) { pos.copy(v.target); continue; }
      const k = Math.min(1, dt * 8);
      if (v.mode === 'walk') animateAvatar(v.avatar, pos.distanceTo(v.target) * k / Math.max(dt, .001), dt);
      pos.lerp(v.target, k);
    }
  }
  return { sync, update };
}
