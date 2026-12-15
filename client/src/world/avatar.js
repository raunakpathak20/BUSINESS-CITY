// Player and remote avatars: a human-scale figure (about 1.8 m) with jointed arms and legs,
// so walking, riding and standing read naturally. Colours are customisable (shirt and skin).
import * as THREE from 'three';
import { labelTexture } from './textures.js';

export function makeAvatar({ body = '#2f6bff', head = '#f1c27d', name = '', badge = '' } = {}) {
  const grp = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: body, roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: head, roughness: 0.75 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.6 });
  const rig = new THREE.Group(); grp.add(rig);
  const hips = new THREE.Group(); hips.position.y = 0.92; rig.add(hips);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.6, 0.25).translate(0, 0.3, 0), shirt); hips.add(torso);
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.2), skin); collar.position.y = 0.62; hips.add(collar);
  const headM = new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 14), skin); headM.position.y = 0.76; hips.add(headM);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.133, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), dark); hair.position.set(0, 0.775, -0.008); hips.add(hair);
  const limb = (w, h, mat, x, y) => { const piv = new THREE.Group(); piv.position.set(x, y, 0); const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 1.1).translate(0, -h / 2, 0), mat); piv.add(m); return piv; };
  // Legs have a knee, so people can sit at desks and café tables and ride with bent legs.
  const legL = limb(0.16, 0.46, pants, -0.11, 0), legR = limb(0.16, 0.46, pants, 0.11, 0);
  const knees = [];
  for (const l of [legL, legR]) {
    const knee = new THREE.Group(); knee.position.y = -0.46; l.add(knee); knees.push(knee);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.42, 0.16).translate(0, -0.21, 0), pants); knee.add(shin);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.28), dark); shoe.position.set(0, -0.42, 0.05); knee.add(shoe);
  }
  const armL = limb(0.1, 0.6, shirt, -0.28, 0.56), armR = limb(0.1, 0.6, shirt, 0.28, 0.56);
  for (const a of [armL, armR]) { const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin); hand.position.y = -0.62; a.add(hand); }
  hips.add(legL, legR, armL, armR);
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.14), dark); bag.position.set(0, 0.32, -0.2); hips.add(bag);
  grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  let tag = null;
  if (name) {
    tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(badge ? `${name} · ${badge}` : name), transparent: true, depthWrite: false }));
    tag.scale.set(2.8, 0.7, 1); tag.position.y = 2.35; grp.add(tag);
  }
  grp.userData = { rig, hips, legL, legR, kneeL: knees[0], kneeR: knees[1], armL, armR, bag, bodyMat: shirt, pantsMat: pants, head: headM, skin, tag, phase: Math.random() * 6, pose: 'walk' };
  return grp;
}

export function setAvatarColors(av, { body, head }) {
  if (body) av.userData.bodyMat.color.set(body);
  if (head) av.userData.skin.color.set(head);
}

// pose: 'walk' (standing/walking), 'ride' (on a scooter), 'sit' (on a chair), 'type' (sitting at a desk), 'fly' (jet)
export function setPose(av, pose) {
  const u = av.userData; if (u.pose === pose) return; u.pose = pose;
  u.hips.position.set(0, 0.92, 0); u.hips.rotation.set(0, 0, 0);
  for (const l of [u.legL, u.legR, u.armL, u.armR, u.kneeL, u.kneeR]) l.rotation.set(0, 0, 0);
  if (pose === 'ride') {
    u.hips.position.set(0, 0.86, -0.32);
    u.legL.rotation.x = u.legR.rotation.x = -1.25; u.kneeL.rotation.x = u.kneeR.rotation.x = 0.95;
    u.armL.rotation.x = u.armR.rotation.x = -1.1;
    u.legL.rotation.z = 0.12; u.legR.rotation.z = -0.12;
  } else if (pose === 'sit' || pose === 'type') {
    u.hips.position.set(0, 0.52, 0);
    u.legL.rotation.x = u.legR.rotation.x = -1.5; u.kneeL.rotation.x = u.kneeR.rotation.x = 1.5;
    u.armL.rotation.x = u.armR.rotation.x = pose === 'type' ? -1.05 : -0.35;
  } else if (pose === 'fly') {
    u.hips.rotation.x = 0.25; u.legL.rotation.x = u.legR.rotation.x = 0.2; u.kneeL.rotation.x = u.kneeR.rotation.x = 0.3;
    u.armL.rotation.z = -0.5; u.armR.rotation.z = 0.5;
  }
}

export function animateAvatar(av, speed, dt) {
  const u = av.userData;
  if (u.pose === 'ride' || u.pose === 'fly') return;
  if (u.pose === 'sit' || u.pose === 'type') {
    u.phase += dt;
    if (u.pose === 'type') { u.armL.rotation.x = -1.05 + Math.sin(u.phase * 11) * 0.05; u.armR.rotation.x = -1.05 + Math.sin(u.phase * 13 + 1) * 0.05; }
    u.hips.rotation.y = Math.sin(u.phase * 0.4) * 0.08;
    return;
  }
  const moving = speed > 0.3;
  u.phase += dt * (moving ? Math.min(13, 3 + speed * 1.15) : 1.5);
  const amp = moving ? Math.min(0.75, 0.3 + speed * 0.05) : 0;
  const sw = Math.sin(u.phase) * amp;
  u.legL.rotation.x = sw; u.legR.rotation.x = -sw;
  u.kneeL.rotation.x = Math.max(0, -Math.sin(u.phase - 0.9)) * amp * 1.1; u.kneeR.rotation.x = Math.max(0, Math.sin(u.phase - 0.9)) * amp * 1.1;
  u.armL.rotation.x = -sw * 0.85; u.armR.rotation.x = sw * 0.85;
  u.hips.position.y = 0.92 + (moving ? Math.abs(Math.cos(u.phase)) * 0.05 : Math.sin(u.phase) * 0.006);
  u.hips.rotation.x = moving ? Math.min(0.12, speed * 0.012) : 0;
}
