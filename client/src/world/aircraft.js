// A civil twin-engine business jet, modelled nose-forward along local +Z.
// Cross-sections change radius and centreline along the fuselage. Paint
// stripes, windows and the swept wing surfaces follow that geometry.
import * as THREE from 'three';
import { Kit } from './geo.js';

const WHITE = '#e6eef3', NAVY = '#102642', SILVER = '#b1c2d1', INK = '#101c2d';
const BODY = [
  [-9.7, .06, .85], [-9.2, .21, .79], [-7.4, .48, .59], [-5.3, .89, .24],
  [-3.2, 1.10, .06], [-1, 1.17, 0], [4.4, 1.17, 0], [5.6, 1.13, -.01],
  [6.5, 1.01, -.09], [7.52, .77, -.25], [8.8, .43, -.36], [9.32, .20, -.38], [9.5, .01, -.38],
];

// The angles are measured from the dorsal centreline. Share vertices
// along each strip for smooth highlights around the cabin and turbine pods.
function skin(stations, a = 0, b = Math.PI * 2, steps = 36) {
  const points = [], faces = [];
  stations.forEach(([z, radius, y], row) => {
    for (let i = 0; i <= steps; i++) {
      const t = a + (b - a) * i / steps;
      const v = points.length / 3;
      points.push(Math.sin(t) * radius, Math.cos(t) * radius + y, z);
      if (row && i) {
        const j = v - steps - 1;
        faces.push(j - 1, v - 1, v, j - 1, v, j);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(faces); g.computeVertexNormals();
  return g;
}

function panel(kit, pts, color, mat = 'double') {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
  g.setIndex([0, 1, 2, 2, 3, 0]); g.computeVertexNormals();
  kit.add(g, color, mat);
}

export function jetModel(accent = '#25d6ad') {
  const k = new Kit();
  k.add(skin(BODY), WHITE, 'matte');
  const stripe = (a, b, color, gap = .014) =>
    k.add(skin(BODY.map(([z, r, y]) => [z, r + gap, y]), a, b, Math.max(3, Math.ceil((b - a) * 10))), color);
  stripe(1.83, 4.453, NAVY);
  stripe(1.71, 1.79, accent);
  stripe(4.493, 4.573, accent);
  // A fine cheatline follows the cabin from the nose around the tail.
  for (const [left,right] of [[.99,1.039],[5.244,5.293]]) stripe(left,right,NAVY,.019);
  const pod = [[-2.08, .54, 0], [-1.45, .76, 0], [.52, .85, 0], [1.25, .8, 0], [1.35, .71, 0]];
  for (const s of [-1, 1]) {
    const x = s * 1.96, z = -4.95, y = .54;
    // Engine mounts, nacelle, exhaust lips and the recessed turbine cone.
    k.box(1.6, .25, 2.2, SILVER, { x: s * 1.2, y: .35, z: -4.7, ry: s * .23 }, 'metal');
    k.add(skin(pod), NAVY, 'metal', { x, y, z });
    k.add(skin([[-1.28, .785, 0], [-1.04, .797, 0]]), accent, 'matte', { x, y, z });
    for (const [dz, r, len, col, mat] of [
      [1.29,.81,.19,SILVER,'metal'], [1.4,.7,.05,INK,'matte'],
      [-1.97,.61,.48,'#717e8d','metal'], [-2.17,.58,.16,SILVER,'metal'],
      [-2.26,.5,.03,'#0b1019','matte'], [-2.29,.31,.06,'#303b50','metal'],
    ]) k.cyl(r, r, len, 28, col, { x, y, z: z + dz, rx: Math.PI / 2 }, mat);
    k.add(new THREE.ConeGeometry(.23, .58, 22), '#59636c', 'metal', { x, y, z: z - 2.46, rx: -Math.PI / 2 });

    for (let j = 0; j < 10; j++) {
      const wz = 4.55 - j * .8;
      const wx = s * (1.12 - Math.max(0, -wz - 1) * .032);
      k.sphere(1, SILVER, { x: wx, y: .26, z: wz, sx: .083, sy: .278, sz: .214 }, 'metal', 10, 8);
      k.sphere(1, '#192d45', { x: wx + s * .025, y: .26, z: wz, sx: .073, sy: .236, sz: .176 }, 'glass', 10, 8);
    }
    // Wraparound windscreen with a slim white centre pillar.
    const winds = [[5.82,1.147,-.02],[6.5,1.038,-.09],[7.37,.84,-.22]];
    for (const [lo, hi] of [[.05,.8],[.84,1.34]]) {
      k.add(skin(winds, s < 0 ? -hi : lo, s < 0 ? -lo : hi, 10), INK, 'glass');
    }

    // Swept, tapered wings with dihedral, separate leading edges and ailerons.
    const pt = (r, h, z) => [s * r, h, z];
    const leading = pt(.84, -.43, 2.05), border = pt(10.4, .58, -3.22);
    const back = pt(.84, -.43, -2.54), tip = pt(10.4,.58,-4.47);
    panel(k, [leading, border, tip, back], WHITE);
    panel(k, [pt(.84,-.59,2.05), pt(10.4,.52,-3.22), tip, back], '#a2b9cc');
    panel(k, [leading,border,pt(10.4,.52,-3.22),pt(.84,-.59,2.05)], '#7c97ad');
    panel(k, [leading,border,pt(10.4,.598,-3.37),pt(.84,-.401,1.79)], SILVER);
    panel(k, [pt(1.11,-.38,-1.65),pt(10.33,.59,-4.11),pt(10.33,.59,-4.15),pt(1.11,-.38,-1.69)], '#8494a4');
    for (const q of [.32,.64,.84]) {
      const l = 9.56 * q, h = -.407 + q * 1.01;
      panel(k, [pt(.84 + l,h,-2.54 - q * 1.93),pt(.84 + l,h,-1.57 - q * 2.57),
        pt(.87 + l,h,-1.57 - q * 2.57),pt(.87 + l,h,-2.54 - q * 1.93)],'#97aabb');
      k.sphere(1, '#8a9cb0', { x: s * (.84 + l), y: h - .14, z: -2.32 - q * 1.93, sx: .105, sy: .14, sz: .73 }, 'metal');
    }
    // Wing walk boundary and the two-tone tips are visible from the chase camera.
    for (const [q1,q2,paint] of [[.115,.12,'#688093'],[.77,.799,NAVY],[.811,.851,accent],[.871,1,NAVY]]) {
      const edge = (q, rear) => pt(.84 + 9.56*q,-.398 + 1.01*q, rear ? -2.54 - 1.93*q : 2.05 - 5.27*q);
      panel(k, [edge(q1,false),edge(q2,false),edge(q2,true),edge(q1,true)],paint);
    }
    panel(k, [border,pt(10.96,2.04,-4.28),pt(10.96,2.04,-4.78),tip],NAVY);
    panel(k, [pt(10.961,2.03,-4.27),pt(11.02,2.18,-4.42),pt(11.02,2.18,-4.83),pt(10.961,2.03,-4.78)],accent);
    k.sphere(.09, s > 0 ? '#ff4940' : '#00f79b', { x: s * 10.4, y: .58, z: -3.26 }, 'glow', 8, 6);
    // Tailplane and the fin's three-bar skyline livery.
    panel(k, [pt(.03,3.72,-8.09),pt(3.9,3.97,-9.92),pt(3.9,3.97,-10.77),pt(.03,3.72,-10.07)],WHITE);
    panel(k, [pt(3.32,3.952,-9.64),pt(3.9,3.99,-9.92),pt(3.9,3.99,-10.77),pt(3.32,3.952,-10.67)],accent);
    panel(k, [pt(.12,.79,-5.48),pt(.12,4.07,-9.08),pt(.12,4.07,-10.18),pt(.12,.79,-9.4)], NAVY);
    panel(k, [pt(.13,.81,-5.55),pt(.13,4.07,-9.08),pt(.13,4.07,-9.38),pt(.13,.81,-6.24)], accent);
    for (let i = 0; i < 3; i++) {
      const dz = -7.89 - i * .35, h = [2.27,2.78,2.5][i];
      panel(k, [pt(.136,1.65,dz),pt(.136,h,dz-.22),pt(.136,h,dz-.44),pt(.136,1.65,dz-.22)],WHITE);
    }
  }
  panel(k, [[-.12,.79,-9.4],[-.12,4.07,-10.18],[.12,4.07,-10.18],[.12,.79,-9.4]],NAVY);
  panel(k, [[-.12,.79,-5.48],[-.12,4.07,-9.08],[.12,4.07,-9.08],[.12,.79,-5.48]],accent);
  k.sphere(1, WHITE, { y: 3.78, z: -9.32, sx: .18, sy: .2, sz: 1.46 },'matte',16,10);
  k.sphere(.09,'#ff4d37',{ y: 1.18, z: .43 },'glow',8,6);
  const g = k.build({ receive: false });
  g.name = 'CityJet';
  return g;
}

// Short wingtip vortices follow the actual flight path. Clear on a teleport.
export function createVortices(scene, jet) {
  const size = 32;
  const trails = [-1, 1].map(s => {
    const geometry = new THREE.BufferGeometry(), points = new Float32Array(size * 3);
    const color = [];
    for (let i = 0; i < size; i++) color.push(1, 1, 1, .54 * (1 - i / (size - 1)) ** 2);
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
    line.frustumCulled = false;
    scene.add(line);
    return { line, points, wing: new THREE.Vector3(10.4 * s,.58,-4.47) };
  });
  const p = new THREE.Vector3(), prev = new THREE.Vector3();
  const tint = new THREE.Color();
  // trail colours (garage cosmetic): one colour for both, or [left, ..., right]
  const setColors = (list) => trails.forEach(({ line }, i) => {
    tint.set(list[i === 0 ? 0 : list.length - 1] || '#ffffff');
    const c = line.geometry.attributes.color;
    for (let k = 0; k < size; k++) { c.array[k * 4] = tint.r; c.array[k * 4 + 1] = tint.g; c.array[k * 4 + 2] = tint.b; }
    c.needsUpdate = true;
  });
  update.setColors = setColors;
  return update;
  function update(active) {
    for (const { line, points, wing } of trails) {
      if (active) {
        p.copy(wing).applyQuaternion(jet.quaternion).add(jet.position);
        if (!line.visible || p.distanceToSquared(prev.fromArray(points)) > 2500) {
          for (let i = 0; i < size; i++) p.toArray(points, i * 3);
        } else {
          points.copyWithin(3, 0, points.length - 3);
          p.toArray(points, 0);
        }
        line.geometry.attributes.position.needsUpdate = true;
      }
      line.visible = active;
    }
  }
}
