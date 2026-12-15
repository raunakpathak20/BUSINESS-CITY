// Human proportions at street scale. Lofted profiles join at the hips,
// knees, shoulders and elbows so sitting, steering and walking share one rig.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { labelTexture } from './textures.js';

export function profile(sections, n = 12) {
  const points = [], tris = [];
  for (const [y, w, d, z = 0] of sections) {
    for (let i = 0; i < n; i++) {
      const a = Math.PI * 2 * i / n;
      const j = points.length / 3, next = j + (i + 1 === n ? 1 - n : 1);
      points.push(Math.sin(a) * w, y, Math.cos(a) * d + z);
      if (j >= n) tris.push(j - n, next - n, j, j, next - n, next);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geom.setIndex(tris); geom.computeVertexNormals();
  return geom;
}

const oval = (x, y, z, w, h, d) =>
  new THREE.SphereGeometry(1, 10, 8).scale(w, h, d).translate(x, y, z);
const rounded = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 1, r);
const cap = (t, r, h, y) => new THREE.CylinderGeometry(t, r, h, 12).translate(0, y, 0);
const mesh = (parent, geometry, material) => {
  const items = Array.isArray(geometry) ? geometry : [geometry];
  const part = new THREE.Mesh(items.length === 1 ? items[0] : mergeGeometries(items.map(g => {
    const clone = g.index ? g.toNonIndexed() : g;
    clone.deleteAttribute('uv'); return clone;
  })), material);
  part.castShadow = true;
  parent.add(part);
  return part;
};
const pivot = (parent, x, y, z = 0) => {
  const p = new THREE.Group();
  p.position.set(x, y, z); parent.add(p); return p;
};
const cloth = color => new THREE.MeshLambertMaterial({ color });

let contact;
export function contactMap() {
  if (contact) return contact;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, '#03080d9a'); grad.addColorStop(.55, '#03080d52'); grad.addColorStop(1, '#03080d00');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  contact = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false });
  contact.userData.shared = true;
  return contact;
}

export function makeAvatar({ body = '#27658a', head = '#dc9d77', name = '', badge = '', backpack = true } = {}) {
  const grp = new THREE.Group();
  const shirt = cloth(body), skin = cloth(head), pants = cloth('#263549'), dark = cloth('#242127');
  const bone = cloth('#f7f2e7'), hardware = cloth('#345369');
  const rig = pivot(grp, 0, 0), hips = pivot(rig, 0, .92);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.05, .83).rotateX(-Math.PI / 2), contactMap());
  shadow.position.y = .07; grp.add(shadow);

  mesh(hips, [
    profile([[-.05,.01,.01],[-.045,.185,.135],[.028,.191,.139],[.155,.169,.118],
      [.35,.198,.139],[.455,.218,.135],[.518,.218,.112],[.557,.132,.095],[.57,.06,.065]], 16),
    cap(.101,.115,.06,.566).scale(1,1,.94),
  ], shirt);
  mesh(hips, [cap(.18,.188,.046,-.038).scale(1,1,.72),
    new THREE.BoxGeometry(.016,.55,.01).translate(0,.258,.136)], pants);
  mesh(hips, [cap(.068,.073,.15,.6), oval(0,.704,.028,.099,.109,.097),
    oval(-.106,.714,0,.024,.038,.02), oval(.106,.714,0,.024,.038,.02),
    oval(0,.711,.129,.021,.022,.026)], skin);
  const headM = mesh(hips, oval(0,.735,.011,.111,.144,.118), skin);
  mesh(hips, [
    oval(0,.802,-.015,.126,.111,.126), oval(-.028,.851,.044,.111,.074,.093),
    oval(.056,.831,.059,.074,.06,.079), oval(0,.744,-.069,.099,.101,.063),
    ...[-1,1].flatMap(s => [oval(s * .104,.77,.005,.016,.053,.061),
      oval(s * .044,.736,.119,.009,.012,.007),
      oval(s * .045,.759,.116,.025,.004,.008)]),
  ], dark);
  mesh(hips, oval(0,.666,.12,.027,.004,.004), cloth('#925852'));
  mesh(hips, [cap(.095,.111,.016,.571),
    new THREE.BoxGeometry(.056,.026,.014).translate(-.101,.405,.128)], bone);

  const legs = [], knees = [], arms = [], elbows = [];
  for (const side of [-1, 1]) {
    const leg = pivot(hips, side * .094, 0);
    const knee = pivot(leg, 0, -.45);
    legs.push(leg); knees.push(knee);
    mesh(leg, profile([[-.507,.024,.025],[-.462,.076,.08],[-.34,.076,.087],
      [-.19,.09,.108],[-.055,.098,.117],[.015,.085,.092],[.05,.01,.01]]), pants);
    mesh(knee, profile([[-.385,.05,.059],[-.351,.063,.067],[-.32,.057,.06],
      [-.165,.069,.077,-.02],[-.071,.074,.078,-.008],[.024,.07,.077],[.042,.018,.014]]), pants);
    mesh(knee, [rounded(.148,.1,.262,.043).translate(0,-.407,.048),
      rounded(.139,.092,.15,.036).translate(0,-.378,-.005)], dark);
    mesh(knee, [rounded(.154,.036,.281,.018).translate(0,-.451,.049),
      new THREE.BoxGeometry(.093,.008,.063).rotateX(.34).translate(0,-.358,.082)], bone);

    const arm = pivot(hips, side * .218, .466);
    const elbow = pivot(arm, 0, -.305);
    arms.push(arm); elbows.push(elbow);
    mesh(arm, profile([[-.355,.018,.021],[-.305,.062,.069],[-.1,.072,.081],
      [0,.074,.089],[.047,.059,.071],[.067,.026,.033],[.07,.005,.005]], 10), shirt);
    mesh(elbow, profile([[-.269,.043,.041],[-.25,.051,.048],[-.222,.05,.049],
      [-.08,.066,.068],[.007,.062,.061],[.04,.029,.027]], 10), shirt);
    mesh(elbow, [oval(0,-.322,.005,.041,.084,.048),
      oval(-side*.021,-.311,.041,.021,.049,.024)], skin);
    mesh(elbow, cap(.055,.047,.034,-.251), side === -1 ? dark : hardware);
  }
  const bag = pivot(hips, 0, .29, -.165);
  if (backpack) {
    mesh(bag, [rounded(.332,.41,.153,.07),
      ...[-1,1].map(s => rounded(.045,.27,.22,.022).translate(s*.125,.127,.085))], cloth('#162739'));
    mesh(bag, [rounded(.29,.17,.077,.026).translate(0,-.081,-.09),
      rounded(.17,.063,.06,.019).translate(0,.21,.012)], hardware);
    mesh(bag, [0,1,2].map(i => new THREE.BoxGeometry(.017,[.047,.076,.059][i],.009)
      .translate(.024 - .024*i,.072,-.078)), cloth('#68eeca'));
  } else bag.visible = false;
  let tag = null;
  if (name) {
    tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(badge ? `${name} · ${badge}` : name), transparent: true, depthWrite: false }));
    tag.scale.set(2.8, 0.7, 1); tag.position.y = 2.35; grp.add(tag);
  }
  grp.userData = { rig, hips, legL: legs[0], legR: legs[1], kneeL: knees[0], kneeR: knees[1],
    armL: arms[0], armR: arms[1], elbows, bag, shadow, bodyMat: shirt, pantsMat: pants, head: headM, skin, tag,
    phase: Math.random() * 6, pose: 'walk' };
  return grp;
}

export function setAvatarColors(av, { body, head }) {
  if (body) av.userData.bodyMat.color.set(body);
  if (head) av.userData.skin.color.set(head);
}

// pose: 'walk' (standing/walking), 'ride' (on a scooter), 'sit' (on a chair), 'type' (sitting at a desk), 'fly' (jet)
export function setPose(av, pose) {
  const u = av.userData; if (u.pose === pose) return; u.pose = pose;
  u.shadow.visible = pose !== 'fly' && pose !== 'ride';
  if (u.helmet) u.helmet.visible = pose === 'ride';
  for (const e of u.elbows) e.rotation.x = pose === 'type' ? -1.1 : pose === 'ride' ? -.56 : -.135;
  u.hips.position.set(0, 0.92, 0); u.hips.rotation.set(0, 0, 0);
  for (const l of [u.legL, u.legR, u.armL, u.armR, u.kneeL, u.kneeR]) l.rotation.set(0, 0, 0);
  if (pose === 'ride') {
    if (!u.helmet) {
      const helmet = u.helmet = new THREE.Group();
      u.hips.add(helmet);
      mesh(helmet, profile([[.593,.11,.14],[.619,.143,.166],[.773,.162,.181],
        [.866,.151,.162],[.927,.105,.116],[.957,.043,.046],[.962,.001,.001]], 20), cloth('#11273c'));
      mesh(helmet, oval(0,.755,.102,.154,.087,.109),
        new THREE.MeshStandardMaterial({ color: '#416a78', roughness:.09, metalness:.5 }));
      mesh(helmet, profile([[.62,.146,.17],[.645,.149,.173]], 20), cloth('#62edcb'));
    }
    u.hips.position.set(0, 0.86, -0.32);
    u.legL.rotation.x = u.legR.rotation.x = -1.25; u.kneeL.rotation.x = u.kneeR.rotation.x = 0.95;
    u.armL.rotation.x = u.armR.rotation.x = -.92;
    u.legL.rotation.z = 0.12; u.legR.rotation.z = -0.12;
  } else if (pose === 'sit' || pose === 'type') {
    u.hips.position.set(0, 0.52, 0);
    u.legL.rotation.x = u.legR.rotation.x = -1.5; u.kneeL.rotation.x = u.kneeR.rotation.x = 1.5;
    u.armL.rotation.x = u.armR.rotation.x = pose === 'type' ? -.58 : -0.35;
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
    if (u.pose === 'type') { u.armL.rotation.x = -.58 + Math.sin(u.phase * 11) * 0.05; u.armR.rotation.x = -.58 + Math.sin(u.phase * 13 + 1) * 0.05; }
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
  for (const e of u.elbows) e.rotation.x = moving ? -.26 - Math.min(.78, speed * .06) : -.135;
  u.hips.rotation.y = sw * .08;
  u.hips.rotation.x = moving ? Math.min(0.12, speed * 0.012) : 0;
}
