// Vehicles: procedural car, SUV, taxi, auto-rickshaw, bus and scooter models; the player's own
// drivable car and bike; and AI traffic that keeps left (India), stops at red lights, turns at
// junctions and keeps a safe distance from whatever is ahead (including you).
import * as THREE from 'three';
import { Kit, shade } from './geo.js';
import { contactMap, profile } from './avatar.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roads, signalFor } from './city.js';

const LANE_IN = 2.6, LANE_OUT = 7.3; // lane centres from the road centre line (left side of travel)

// ---------- Models (built once per type and colour, then cloned) ----------
function profileShape(pts) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; }
function extrude(pts, width, bevel = 0.06) {
  const g = new THREE.ExtrudeGeometry(profileShape(pts), { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  return g;
}
function wheels(k, xs, r, w, half, y = r) {
  for (const x of xs) for (const s of [-1, 1]) {
    k.cyl(r, r, w, 14, '#1a1b1d', { x, y, z: s * half, rx: Math.PI / 2 });
    k.cyl(r * 0.55, r * 0.55, w + 0.02, 10, '#b9bec4', { x, y, z: s * half, rx: Math.PI / 2 }, 'metal');
  }
}
// The body, greenhouse and roof are lofted from horizontal sections. Each
// section gives height, rear, nose, half width and the radius of the corners.
function coachwork(rows, side = 0) {
  const pts = [], faces = [];
  for (const [y,rear,nose,w,c] of rows) {
    const i = pts.length / 3;
    for (const [x,z] of [[rear,-w+c],[rear+c,-w],[nose-c,-w],[nose,-w+c],
      [nose,w-c],[nose-c,w],[rear+c,w],[rear,w-c]]) pts.push(x,y,side ? side*(w-.029) + Math.sign(z)*.029 : z);
    if (i) for (let j=0; j<8; j++) {
      const a = i+j, b = i+(j+1)%8;
      faces.push(a-8,a,b-8,b-8,a,b);
    }
  }
  const last = pts.length/3-8;
  for (let j=1; j<7; j++) faces.push(0,j,j+1,last,last+j+1,last+j);
  const body = new THREE.BufferGeometry();
  body.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  body.setIndex(faces);
  const panels = body.toNonIndexed(); panels.computeVertexNormals();
  return panels;
}

const SPECS = {
  // length, width, wheel radius, axle spacing, belt height, roof height, cabin ends
  hatch: [3.90,1.72,.31,2.55,1.00,1.53,-1.89,-1.48,1.12,.49],
  sedan: [4.60,1.80,.33,2.90,.98,1.47,-1.80,-1.01,1.22,.47],
  suv:   [4.70,1.90,.40,3.00,1.18,1.82,-2.30,-1.99,1.51,.82],
  van:   [5.20,1.95,.36,3.40,1.31,2.34,-2.55,-2.53,2.19,1.63],
};

function automobile(k,type,paint,live) {
  const taxi = type === 'taxi', suv = type === 'suv', van = type === 'van';
  const [length,width,r,axle,b,h,back,bt,front,ft] = SPECS[taxi ? 'sedan' : type];
  const w = width/2, l = length/2, base = r*.82;
  const black = '#202832', chrome = '#b5c4c9', red = '#ff2542', cab = taxi ? '#ffc125' : paint;
  const wx = [axle/2,-axle/2], roof = van ? w-.086 : w-.138;
  k.add(coachwork([[base,-l+.13,l-.13,w-.09,.16],[base+.108,-l,l,w-.018,.12],
    [base+.176,-l+.01,l-.02,w-.01,.11]]),black);
  k.add(coachwork([[base+.11,-l+.02,l-.03,w-.029,.13],
    [b-.32,-l,l,w,.14],[b-.15,-l,l,w,.135],[b-.054,-l+.049,l-.14,w-.024,.12],
    [b,-l+.065,front,w-.052,.085]]),paint,'metal');
  // Both windscreens meet the pillars. The sill stays flush with the doors.
  k.add(coachwork([[b-.014,back,front,w-.052,.072],[h-.074,bt,ft,roof,.072]]),'#334c60','metal');
  k.add(coachwork([[h-.082,bt-.027,ft+.025,roof+.022,.079],
    [h-.029,bt-.013,ft+.019,roof+.013,.087],[h,bt+.073,ft-.07,roof-.06,.08]]),cab,'metal');
  const sill = b-.018;
  const center = (ft + bt)*.5 + (suv || van ? .31 : .06);
  const pillars = [[back+.07,bt+.056,van ? .35 : .138,cab],[center,center,.098,black],
    [front-.14,ft-.041,.093,cab]];
  if (suv || van) pillars.push([bt+.53,bt+.52,.1,black]);
  for (const [lo,hi,size,color] of pillars) {
    for (const side of [-1,1]) {
      k.add(coachwork([[sill,lo-size/2,lo+size/2,w-.035,.019],
        [h-.069,hi-size/2,hi+size/2,roof+.011,.021]],side),color,'metal');
    }
  }
  k.box(front-back-.19,.034,2*w-.058,chrome,{x:(front+back)/2,y:sill},'metal');
  if (taxi) {
    k.box(3.2,.077,width+.016,'#ffbc0e',{x:-.11,y:b-.185});
    k.box(.26,.15,.56,'#ffd85a',{x:-.19,y:h+.075},'glow');
    k.box(.282,.044,.57,black,{x:-.19,y:h+.051});
  }
  if (!live) wheels(k,wx,r,.255,w-.089);
  for (const side of [-1,1]) {
    const z = side*(w+.008);
    // Split LED headlamps, wraparound tail lights, side steps and mirrors.
    k.box(.06,.152,.45,black,{x:-l+.005,y:b-.231,z:side*(w-.355)});
    k.box(.048,.066,.448,red,{x:-l-.024,y:b-.217,z:side*(w-.355)},'glow');
    k.box(.053,.082,.35,'#fff9cd',{x:l+.007,y:b-.217,z:side*(w-.314)},'glow');
    k.box(.33,.062,.046,red,{x:-l+.283,y:b-.211,z:side*w},'glow');
    k.box(.197,.12,.216,black,{x:front-.29,y:b+.109,z:side*(w+.04)},'metal');
    k.box(.163,.083,.214,cab,{x:front-.267,y:b+.154,z:side*(w+.046)},'metal');
    k.box(axle-.53,.062,.095,black,{x:0,y:base+.11,z:side*(w-.02)});
    if (suv || van) k.box(ft-bt-.06,.058,.066,chrome,{x:(ft+bt)/2,y:h+.026,z:side*(roof-.103)},'metal');
    if (!live) continue;
    k.box(.024,.081,.191,'#82b5c5',{x:front-.39,y:b+.113,z:side*(w+.043)},'glass');
    for (const x of [center-.12,center-.946]) {
      k.box(.013,.53,.017,shade(paint,-.58),{x,y:b-.436,z});
      k.box(.205,.038,.04,chrome,{x:x+.2,y:b-.194,z},'metal');
    }
    k.box(2.19,.035,.024,chrome,{x:0,y:base+.151,z},'metal');
    for (const x of wx) {
      k.add(new THREE.TorusGeometry(r+.028,.052,5,20,Math.PI),black,'matte',{x,y:r,z});
    }
    k.box(.124,.072,.22,red,{x:-l-.016,y:base+.117,z:side*.69},'glow');
    k.box(.147,.091,.25,chrome,{x:-l+.015,y:base+.046,z:side*.48},'metal');
    k.box(.05,.055,.212,black,{x:-l-.051,y:base+.046,z:side*.48});
    k.box(.787,.018,.042,shade(paint,.08),{x:l-.57,y:b-.027,z:side*.54,rz:-.055},'metal');
  }
  k.box(.055,.214,.86,black,{x:l-.002,y:b-.263});
  k.box(.05,.135,1.07,black,{x:l-.018,y:base+.17});
  k.box(.03,.153,.512,black,{x:-l-.01,y:b-.462});
  k.box(.025,.124,.443,taxi?'#ffc529':'#e4e6df',{x:-l-.031,y:b-.462});
  k.box(.063,.12,width-.26,black,{x:-l+.003,y:base+.139});
  if (live) {
    // Panoramic roof, spoiler, rear wiper, light bar, diffuser and plate.
    k.box(ft-bt-.42,.022,width-.71,'#223540',{x:(ft+bt)/2,y:h+.012},'metal');
    k.box(.37,.058,width-.251,black,{x:bt-.081,y:h-.03});
    k.box(.29,.039,width-.286,paint,{x:bt-.089,y:h-.001},'metal');
    k.box(.026,.033,.657,red,{x:bt-.265,y:h-.034},'glow');
    k.box(.032,.034,.739,black,{x:back+.026,y:b+.066,z:.123,ry:-.02});
    k.box(.048,.068,width-.388,black,{x:-l-.008,y:b-.229});
    k.box(.039,.027,width-.32,red,{x:-l-.036,y:b-.219},'glow');
    k.box(.037,.064,.142,chrome,{x:-l-.047,y:b-.298},'metal');
    for (let i=-4; i<=4; i++) {
      k.box(.018,.066,.017+(i%3===0?.01:0),'#293238',{x:-l-.047,y:b-.461,z:i*.037});
      k.box(.041,.149,.018,chrome,{x:l+.021,y:b-.269,z:i*.087},'metal');
    }
    k.box(.124,.054,width-.48,chrome,{x:-l,y:base+.015},'metal');
    k.box(.15,.043,width-.314,'#242a32',{x:-l+.005,y:base-.006});
  }
  return { len:length, width, tail:b-.217 };
}

const cache = new Map();

export function vehicleModel(type, color, noWheels = false) {
  const key = type + color + (noWheels ? ':nw' : '');
  if (cache.has(key)) return cache.get(key).clone();
  const k = new Kit();
  let len = 4.6, width = 1.8, tail;
  if (SPECS[type] || type === 'taxi') {
    ({ len, width, tail } = automobile(k, type, color, noWheels));
  } else if (type === 'auto') { // auto-rickshaw: India's three-wheeler
    len = 2.7; width = 1.35;
    k.add(extrude([[-1.1, 0.3], [1.0, 0.3], [1.35, 0.6], [1.3, 1.2], [1.05, 1.25], [1.0, 0.75], [-1.1, 0.75]], 1.35), '#2f8f3a', 'matte');
    k.add(extrude([[-1.25, 1.25], [1.1, 1.25], [1.25, 1.9], [1.0, 1.95], [-1.25, 1.95]], 1.4, 0.04), '#1e1f22', 'matte');
    k.box(0.05, 0.6, 1.2, '#2a3540', { x: 1.27, y: 1.4 }, 'glass');
    k.box(1.8, 0.08, 1.34, '#f2c200', { x: -0.1, y: 0.75 });
    for (const s of [-1, 1]) k.box(0.05, 0.75, 0.05, '#c9ced3', { x: 0.95, y: 1.45, z: s * 0.6 }, 'metal');
    k.cyl(0.26, 0.26, 0.16, 12, '#1a1b1d', { x: 1.1, y: 0.26, rx: Math.PI / 2 });
    for (const s of [-1, 1]) k.cyl(0.26, 0.26, 0.16, 12, '#1a1b1d', { x: -0.8, y: 0.26, z: s * 0.6, rx: Math.PI / 2 });
    k.box(0.06, 0.12, 0.25, '#fff6d8', { x: 1.36, y: 0.9 }, 'glow');
    k.box(0.04, 0.1, 0.9, '#d81e1e', { x: -1.12, y: 0.6 }, 'glow');
  } else if (type === 'bus') {
    len = 11; width = 2.5;
    k.add(extrude([[-5.5, 0.45], [5.5, 0.45], [5.5, 3.1], [5.3, 3.2], [-5.5, 3.2]], 2.5, 0.08), color, 'metal');
    k.box(10.6, 0.9, 2.54, '#1c2630', { x: -0.2, y: 2.25 }, 'glass');
    k.box(0.06, 1.6, 2.2, '#1c2630', { x: 5.61, y: 2.0 }, 'glass');
    k.box(11.02, 0.25, 2.52, '#f2f2ee', { y: 1.65 });
    for (let i=-4; i<=4; i++) k.box(.058,1,2.574,'#232832',{x:i*1.136,y:2.24});
    for (const x of [4.78,-1.4]) {
      k.box(.971,2.22,.064,'#22373e',{x,y:1.6,z:-1.273});
      k.box(.038,2.21,.073,'#c2cccd',{x,y:1.6,z:-1.274},'metal');
    }
    for (const x of [-3,1.25]) k.box(2.44,.21,1.65,'#e4e4dc',{x,y:3.35});
    k.box(.084,1.08,2.21,'#2e4958',{x:-5.553,y:2.32},'metal');
    wheels(k, [3.6, -3.4], 0.5, 0.32, 1.1);
    k.box(0.06, 0.16, 2.0, '#fff6d8', { x: 5.62, y: 0.8 }, 'glow');
    k.box(0.06, 0.2, 2.1, '#d81e1e', { x: -5.59, y: 0.9 }, 'glow');
    k.box(0.05, 0.35, 1.4, '#111', { x: 5.62, y: 2.95 }); k.box(0.06, 0.2, 1.2, '#ffb020', { x: 5.63, y: 2.95 }, 'glow'); // route display
  } else if (type === 'scooter') {
    len = 1.9; width = .74;
    k.add(coachwork([[.326,-.881,.54,.152,.073],[.451,-.946,.616,.218,.09],
      [.57,-.97,-.15,.265,.122],[.762,-.893,-.132,.245,.106],[.814,-.78,-.13,.165,.095]]),color,'metal');
    k.add(coachwork([[.789,-.873,-.099,.196,.069],[.867,-.86,-.071,.217,.083],
      [.919,-.74,-.19,.18,.097]]),'#1f252a');
    k.add(extrude([[.36,.38],[.6,.469],[.73,.86],[.64,1.1],[.52,1.11],[.516,.646]],.394,.035),color,'metal');
    k.box(.76,.033,.44,'#2f3438',{x:.145,y:.434});
    k.box(.067,.059,.769,'#202128',{x:.551,y:1.123},'metal');
    k.sphere(.125,color,{x:.606,y:1.12,sz:1.61,sy:.827},'metal',10,6);
    k.sphere(.082,'#ffefd3',{x:.68,y:1.112,sz:1.74,sy:.81},'glow',8,5);
    for (const side of [-1,1]) {
      k.cyl(.016,.016,.28,6,'#252c34',{x:.595,y:1.224,z:side*.316,rx:.45*side},'metal');
      k.sphere(.079,'#475965',{x:.595,y:1.356,z:side*.379,sx:.34,sz:1.19,sy:.72},'metal',8,5);
      k.box(.282,.064,.061,'#242429',{x:.495,y:1.118,z:side*.368});
      k.box(.098,.062,.055,'#ffc55b',{x:-.942,y:.67,z:side*.179},'glow');
      k.box(.354,.086,.053,'#3b4448',{x:-.564,y:.33,z:side*.166},'metal');
    }
    k.box(.075,.085,.29,'#ff1831',{x:-.979,y:.709},'glow');
    k.box(.041,.179,.251,'#20272e',{x:-.949,y:.45,rz:.148});
    k.box(.039,.11,.194,'#ecebe5',{x:-.979,y:.455,rz:.148});
    if (!noWheels) for (const x of [.65,-.72]) {
      k.cyl(.27,.27,.148,14,'#1a1b1d',{x,y:.27,rx:Math.PI/2});
      k.cyl(.16,.16,.163,10,'#adb8bf',{x,y:.27,rx:Math.PI/2},'metal');
    }
  }
  const grp = k.build({ receive: false });
  grp.children.forEach((m) => m.geometry.rotateY(-Math.PI / 2)); // model faces +z (forward)
  grp.userData = { len, width, tail };
  cache.set(key, grp);
  return grp.clone();
}

// Brake lights, indicators and (at night) a pool of headlight on the road ahead.
const LIGHT = {
  brake: new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }),
  blink: new THREE.MeshBasicMaterial({ color: 0xffa21a, toneMapped: false }),
  beam: null,
};
function beamMaterial() {
  if (LIGHT.beam) return LIGHT.beam;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 40, 4, 64, 120, 130);
  grd.addColorStop(0, 'rgba(255,240,200,0.95)'); grd.addColorStop(0.45, 'rgba(255,230,180,0.35)'); grd.addColorStop(1, 'rgba(255,230,180,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c);
  LIGHT.beam = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return LIGHT.beam;
}
function fitLights(mesh, type) {
  const len = mesh.userData.len || 4.6, w = mesh.userData.width || 1.8;
  const two = type !== 'scooter' && type !== 'auto';
  const tail = mesh.userData.tail || (type === 'bus' ? .9 : type === 'scooter' ? .709 : .6);
  const edge = len / 2 + (type === 'bus' ? .114 : .079);
  const mk = (geoms, m) => { const g = mergeGeometries(geoms); const o = new THREE.Mesh(g, m); o.visible = false; mesh.add(o); return o; };
  const bx = (x, y, z, sx = 0.3, sy = 0.14) => new THREE.BoxGeometry(sx, sy, 0.05).translate(x, y, z);
  const brake = mk(two ? [bx(w / 2 - 0.25, tail, -edge), bx(-w / 2 + 0.25, tail, -edge), bx(0, tail + 0.55, -len / 2 + 0.3, 0.4, 0.05)] : [bx(0, tail, -edge, 0.2, 0.1)], LIGHT.brake);
  const side = (s) => mk(two ? [bx(s * (w / 2 - 0.1), tail, edge, 0.14, 0.1), bx(s * (w / 2 - 0.1), tail, -edge, 0.14, 0.1)] : [bx(s * 0.25, 0.95, len / 2 + 0.03, 0.08, 0.06)], LIGHT.blink);
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(two ? 5 : 2.8, 13).rotateX(-Math.PI / 2).translate(0, 0.05, len / 2 + 6.2), beamMaterial());
  beam.renderOrder = 2; mesh.add(beam);
  mesh.userData.lights = { brake, left: side(1), right: side(-1) };
}
export function setVehicleNight(night) { const b = beamMaterial(); b.opacity = night * 0.55; b.visible = night > 0.05; }

// A simple seated rider (for AI scooters).
function riderInto(grp, shirt, skin) {
  const k = new Kit();
  k.add(profile([[.92,.18,.14],[1.1,.177,.124],[1.48,.236,.147],[1.57,.09,.07]],8),
    shirt,'matte',{z:-.47,rx:.183});
  k.sphere(0.13, skin, { y: 1.68, z: -0.24 });
  k.sphere(0.155, '#202022', { y: 1.72, z: -0.24 }, 'metal'); // helmet
  for (const s of [-1, 1]) { k.box(0.13, 0.12, 0.5, '#2b3440', { x: s * 0.14, y: 0.95, z: -0.08 }); k.box(0.1, 0.48, 0.1, shirt, { x: s * 0.24, y: 1.25, z: 0.12, rx: -1.0 }); }
  grp.add(k.build());
}

const PAINT = ['#f2f2ee', '#d9dde1', '#8e9399', '#1e2024', '#b3202a', '#1f4e8c', '#6b7f8f', '#e8e2d6', '#4c5a3a', '#7a1f2b', '#cfd8dc', '#2f6bff'];
const SHIRTS = ['#2f6bff', '#e5484d', '#f2b705', '#00a37a', '#7b61ff', '#f4efe6', '#222', '#c06c52'];

// ---------- AI traffic ----------
const _v = new THREE.Vector3();
function leftOf(dx, dz) { return [dz, -dx]; }
function dirOf(A, B) { return [Math.sign(B.x - A.x), Math.sign(B.z - A.z)]; }
function bez(p0, p1, p2, t) { const u = 1 - t; return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]; }

export function createTraffic(scene, count = 60) {
  const cars = [];
  const N = roads.nodes;
  const R = Math.random;
  const spawnOK = (x, z) => cars.every((c) => Math.hypot(c.x - x, c.z - z) > 14);
  let guard = 0;
  while (cars.length < count && guard++ < 2000) {
    const A = N[Math.floor(R() * N.length)], B = N[A.links[Math.floor(R() * A.links.length)]];
    const r = R();
    const type = r < 0.08 ? 'bus' : r < 0.2 ? 'auto' : r < 0.34 ? 'scooter' : r < 0.42 ? 'taxi' : r < 0.6 ? 'hatch' : r < 0.78 ? 'sedan' : r < 0.93 ? 'suv' : 'van';
    const slow = type === 'bus' || type === 'auto' || type === 'scooter';
    const lane = slow ? LANE_OUT : (R() < 0.6 ? LANE_IN : LANE_OUT);
    const c = { A, B, lane, s: 10 + R() * 60, phase: 'road', type, max: type === 'bus' ? 10 : type === 'auto' ? 11 : type === 'scooter' ? 13 : 12 + R() * 5, v: 0, x: 0, z: 0, h: 0 };
    path(c);
    const p = pos(c);
    if (!spawnOK(p[0], p[1])) continue;
    c.x = p[0]; c.z = p[1];
    c.h = Math.atan2(...dirOf(A, B));
    c.mesh = vehicleModel(type, type === 'taxi' ? '#1b1b1b' : type === 'bus' ? (R() < 0.5 ? '#b3202a' : '#1f6f43') : type === 'auto' ? '#2f8f3a' : PAINT[Math.floor(R() * PAINT.length)]);
    if (type === 'scooter') riderInto(c.mesh, SHIRTS[Math.floor(R() * SHIRTS.length)], ['#8d5524', '#c68642', '#e0ac69', '#f1c27d'][Math.floor(R() * 4)]);
    c.len = c.mesh.userData.len || 4.6;
    fitLights(c.mesh, type);
    c.v = c.max * 0.6;
    scene.add(c.mesh);
    cars.push(c);
  }

  function path(c) {
    const [dx, dz] = dirOf(c.A, c.B); const [lx, lz] = leftOf(dx, dz);
    c.p0 = [c.A.x + dx * 10 + lx * c.lane, c.A.z + dz * 10 + lz * c.lane];
    c.p1 = [c.B.x - dx * 10 + lx * c.lane, c.B.z - dz * 10 + lz * c.lane];
    c.len0 = Math.hypot(c.p1[0] - c.p0[0], c.p1[1] - c.p0[1]);
    c.axis = dx ? 'x' : 'z';
  }
  function pos(c) {
    if (c.phase === 'road') { const t = c.s / c.len0; return [c.p0[0] + (c.p1[0] - c.p0[0]) * t, c.p0[1] + (c.p1[1] - c.p0[1]) * t]; }
    return bez(c.t0, c.tc, c.t2, Math.min(1, c.s / c.tl));
  }
  function startTurn(c) {
    const B = c.B; const opts = B.links.filter((id) => N[id] !== c.A);
    const [dx, dz] = dirOf(c.A, B); const [lx, lz] = leftOf(dx, dz);
    const turnOf = (id) => { const [ax, az] = dirOf(B, N[id]); const d = lx * ax + lz * az; return d > 0.5 ? 1 : d < -0.5 ? -1 : 0; };
    const planned = c.plan === undefined ? [] : opts.filter((id) => turnOf(id) === c.plan); // honour the indicator
    const pool = planned.length ? planned : opts;
    const C = N[pool.length ? pool[Math.floor(R() * pool.length)] : c.A.id];
    c.plan = undefined;
    const [ex, ez] = dirOf(B, C);
    const [mx, mz] = leftOf(ex, ez);
    c.t0 = [B.x - dx * 10 + lx * c.lane, B.z - dz * 10 + lz * c.lane];
    c.t2 = [B.x + ex * 10 + mx * c.lane, B.z + ez * 10 + mz * c.lane];
    c.tc = dx * ex + dz * ez > 0.5 ? [(c.t0[0] + c.t2[0]) / 2, (c.t0[1] + c.t2[1]) / 2] : (dx * ex + dz * ez < -0.5 ? [B.x, B.z] : [B.x + lx * c.lane + mx * c.lane, B.z + lz * c.lane + mz * c.lane]);
    let L = 0, prev = c.t0; for (let k = 1; k <= 8; k++) { const q = bez(c.t0, c.tc, c.t2, k / 8); L += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; }
    c.tl = Math.max(2, L); c.next = C; c.phase = 'turn'; c.s = 0;
    c.turn = lx * ex + lz * ez > 0.5 ? 1 : lx * ex + lz * ez < -0.5 ? -1 : 0;
  }

  return {
    cars,
    // obstacles: [{x, z, r}] (the player and their vehicle)
    update(dt, t, obstacles, cam) {
      for (const c of cars) {
        // desired speed: cruise, then limit for the signal and for whatever is ahead
        let want = c.max;
        const fx = Math.sin(c.h), fz = Math.cos(c.h);
        if (c.phase === 'road') {
          const toStop = c.len0 - 1.2 - c.s;
          const sig = signalFor(c.B, c.axis, t);
          if (sig !== 'g' && !(sig === 'a' && toStop < 4)) want = Math.min(want, Math.max(0, Math.sqrt(Math.max(0, 2 * 5 * (toStop - 0.5)))));
        } else want = Math.min(want, 8);
        let gap = 1e9;
        for (const o of cars) {
          if (o === c) continue;
          const dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) > 22 || Math.abs(dz) > 22) continue;
          const ahead = dx * fx + dz * fz; if (ahead <= 0 || ahead > 22) continue;
          const side = Math.abs(dx * fz - dz * fx); if (side > 1.9) continue;
          gap = Math.min(gap, ahead - (c.len + o.len) / 2);
        }
        for (const o of obstacles) {
          const dx = o.x - c.x, dz = o.z - c.z;
          const ahead = dx * fx + dz * fz; if (ahead <= 0 || ahead > 22) continue;
          const side = Math.abs(dx * fz - dz * fx); if (side > 1.5 + o.r) continue;
          gap = Math.min(gap, ahead - c.len / 2 - o.r);
        }
        if (gap < 1e9) want = Math.min(want, Math.max(0, (gap - 2.5) * 1.1));
        const prevV = c.v;
        c.v += Math.max(-9 * dt, Math.min(3.5 * dt, want - c.v));
        if (c.v < 0) c.v = 0;
        c.s += c.v * dt;
        if (c.phase === 'road' && c.s >= c.len0) { c.s -= c.len0; startTurn(c); }
        if (c.phase === 'turn' && c.s >= c.tl) { const over = c.s - c.tl; c.A = c.B; c.B = c.next; c.phase = 'road'; path(c); c.s = over; }
        const p = pos(c);
        const dx = p[0] - c.x, dz = p[1] - c.z;
        if (dx * dx + dz * dz > 1e-6) { const h = Math.atan2(dx, dz); let d = h - c.h; d = Math.atan2(Math.sin(d), Math.cos(d)); c.h += d * Math.min(1, dt * 12); }
        c.x = p[0]; c.z = p[1];
        c.mesh.visible = !cam || (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 + cam.y ** 2 < 375 ** 2;
        if (!c.mesh.visible) continue;
        c.mesh.position.set(c.x, 0.02, c.z); c.mesh.rotation.y = c.h;
        const L = c.mesh.userData.lights;
        if (L) {
          L.brake.visible = c.v < prevV - 0.02 || c.v < 0.4;
          const sig = c.phase === 'turn' ? c.turn : (c.phase === 'road' && c.len0 - c.s < 26 ? (c.plan ??= (Math.random() < 0.34 ? 1 : Math.random() < 0.5 ? -1 : 0)) : 0);
          if (c.phase === 'road' && c.len0 - c.s >= 26) c.plan = undefined;
          const on = Math.sin(t * 9.4 + c.lane) > 0;
          L.left.visible = sig === 1 && on; L.right.visible = sig === -1 && on;
        }
      }
    },
  };
}

// ---------- The player's own vehicles ----------
// steerRate: how fast the wheel turns toward your input; centre: how fast it returns.
// grip: how fast the direction of travel catches up with where the nose points (higher = more
// planted); slide: the same while the handbrake is on, so the tail steps out and you drift.
// boost: extra pull and top speed while the nitro lasts (Shift); it refills on its own.
const CFG = {
  car: { accel: 9, brake: 20, rev: 7, max: 34, steer: 0.55, wheelbase: 2.7, r: 2.0, drag: 2.2, steerRate: 3.2, centre: 5.5, grip: 9, slide: 1.5, driftYaw: 1.75, boost: 2.1, boostMax: 1.3 },
  bike: { accel: 8, brake: 18, rev: 3, max: 25, steer: 0.75, wheelbase: 1.3, r: 0.9, drag: 2.0, steerRate: 4.5, centre: 6.5, grip: 11, slide: 2.6, driftYaw: 1.45, boost: 1.8, boostMax: 1.25 },
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Separate wheels for the player's car, so they turn with the steering and spin with the speed.
function addLiveWheels(vehicle, scooter = false) {
  const k = new Kit(), r = scooter ? .27 : .403, width = scooter ? .135 : .29;
  const metal = '#c8d3d9', rim = .686*r, rx = Math.PI/2;
  k.cyl(r,r,width,26,'#171a1e',{rx});
  k.cyl(rim,rim,width+.01,22,'#3a424b',{rx},'metal');
  k.cyl(.23*r,.23*r,width+.044,12,metal,{rx},'metal');
  for (const side of [-1,1]) {
    const z = side*(width/2+.009);
    k.add(new THREE.TorusGeometry(rim,.016,5,24),metal,'metal',{z});
    for (let i=0;i<8;i++) {
      const a = i*Math.PI/4;
      k.box(r*.54,.041,.026,metal,{x:r*.41*Math.cos(a),y:r*.41*Math.sin(a),z,rz:a+.19},'metal');
    }
  }
  const wheel = k.build({receive:false});
  wheel.rotation.y = Math.PI/2;
  const sockets = scooter ? [[0,.65],[0,-.72]] : [[.863,1.5],[-.863,1.5],[.863,-1.5],[-.863,-1.5]];
  vehicle.userData.wheels = sockets.map(([x,z]) => {
    const steer = new THREE.Group(), spin = new THREE.Group();
    steer.position.set(x,r,z); spin.add(wheel.clone()); steer.add(spin);
    vehicle.add(steer); return { steer, spin, front:z>0 };
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(vehicle.userData.width*1.88,
    vehicle.userData.len*1.46).rotateX(-Math.PI/2), contactMap());
  shadow.position.y=.054; vehicle.add(shadow);
}
function playerModel(kind, color) {
  const type = kind === 'car' ? 'suv' : 'scooter';
  const m = vehicleModel(type, color, true); // its wheels are added live below
  fitLights(m, type); addLiveWheels(m, kind === 'bike');
  m.rotation.order = 'YXZ';
  m.userData.paint = color;
  return m;
}
export function createPlayerVehicles(scene, colors = {}) {
  const car = playerModel('car', colors.car || '#b3202a');
  const bike = playerModel('bike', colors.bike || '#1877ce');
  car.visible = bike.visible = false; scene.add(car, bike);
  // headlight beams for the player's car at night
  const spot = new THREE.SpotLight(0xfff1d0, 0, 70, 0.5, 0.6, 1.2);
  spot.position.set(0, 1, 2.2); car.add(spot); car.add(spot.target); spot.target.position.set(0, 0, 18);
  const state = { mode: 'walk', v: 0, h: 0, vh: 0, slip: 0, lean: 0, steer: 0, pitch: 0, roll: 0, spin: 0, assist: true, parked: { car: null, bike: null },
    nitro: 1, boosting: false, drifting: false, drift: 0, damage: 0, impact: 0, hitX: 0, hitZ: 0 };
  const meshes = { car, bike };
  return {
    state, meshes, spot,
    cfg: (m) => CFG[m],
    // a new paint job (garage cosmetics): rebuild the body in place, keeping the same object
    paint(kind, color) {
      const old = meshes[kind];
      if (!old || !color || old.userData.paint === color) return;
      const fresh = playerModel(kind, color);
      const keep = old.userData.parcel;
      old.clear();
      for (const c of [...fresh.children]) old.add(c);
      old.userData = fresh.userData;
      if (keep) { old.add(keep); old.userData.parcel = keep; }
      if (kind === 'car') { old.add(spot); old.add(spot.target); }
    },
    // physics step. input: {throttle, steer, brake}. blocked(x, z, r) -> bool
    drive(dt, pos, input, blocked) {
      const C = CFG[state.mode]; if (!C) return 0;
      const { throttle, brake } = input;
      state.impact = 0;
      // The wheel turns toward your input and returns to centre on its own, so a tap of A or D
      // makes a smooth lane change instead of a jerk.
      const want = Math.max(-1, Math.min(1, input.steer));
      state.steer += (want - state.steer) * Math.min(1, dt * (Math.abs(want) > 0.05 ? C.steerRate : C.centre));
      const steer = state.steer;
      let v = state.v;
      const v0 = v;
      // nitro: Shift while accelerating forwards
      state.boosting = !!input.boost && throttle > 0 && v > -0.5 && state.nitro > 0.02;
      if (state.boosting) state.nitro = Math.max(0, state.nitro - dt * 0.3);
      else state.nitro = Math.min(1, state.nitro + dt * (Math.abs(v) < 1 ? 0.2 : 0.08));
      const max = C.max * (state.boosting ? C.boostMax : 1), accel = C.accel * (state.boosting ? C.boost : 1);
      // the handbrake (Space): at speed with the wheel turned it kicks the tail out; otherwise it stops you
      const hand = !!brake, sliding = hand && Math.abs(v) > 7 && Math.abs(want) > 0.2;
      if (throttle > 0) v += (v < -0.5 ? C.brake : accel * (1 - Math.max(0, v) / max)) * throttle * dt;
      else if (throttle < 0) v += (v > 0.5 ? -C.brake : -C.rev * (1 - Math.max(0, -v) / C.max)) * -throttle * dt;
      else v -= Math.sign(v) * Math.min(Math.abs(v), (C.drag + 0.004 * v * v) * dt);
      if (v > max) v += (max - v) * Math.min(1, dt * 1.5); // easing off after the boost
      if (hand) v -= Math.sign(v) * Math.min(Math.abs(v), (sliding ? 4.5 : C.brake * 1.3) * dt);
      v = Math.max(-C.max * 0.35, Math.min(C.max * C.boostMax, v));
      const steerAngle = steer * C.steer / (1 + Math.abs(v) / 22);
      const yawRate = (v / C.wheelbase) * Math.tan(steerAngle) * (sliding ? C.driftYaw : 1);
      state.h += yawRate * dt;
      // where the car is actually going lags behind where its nose points: a little in a fast
      // corner, a lot with the handbrake on (a drift). Reversing always follows the nose.
      if (v < 0.5) state.vh = state.h;
      else state.vh += wrap(state.h - state.vh) * Math.min(1, dt * (sliding ? C.slide : C.grip * (1 - Math.min(0.5, Math.abs(v) / 90))));
      state.slip = wrap(state.h - state.vh);
      if (Math.abs(state.slip) > 1.2) state.vh = state.h - Math.sign(state.slip) * 1.2; // never fully sideways
      state.drifting = Math.abs(state.slip) > 0.2 && Math.abs(v) > 8;
      if (state.drifting) { state.drift += dt; v -= Math.sign(v) * Math.abs(Math.sin(state.slip)) * 3 * dt; } else state.drift = 0;
      // Street assist: the city is a grid, so when you are not steering and are nearly lined up
      // with a street, the car straightens itself out along it.
      if (state.assist && Math.abs(want) < 0.05 && Math.abs(v) > 3 && !hand) {
        const q = Math.round(state.h / (Math.PI / 2)) * (Math.PI / 2);
        const d = q - state.h;
        if (Math.abs(d) < 0.2) state.h += d * Math.min(1, dt * 1.8);
      }
      const fx = Math.sin(state.vh), fz = Math.cos(state.vh);
      const nx = pos.x + fx * v * dt, nz = pos.z + fz * v * dt;
      // Hitting something: the speed lost into the wall is the impact (main.js turns it into
      // sparks, a shake, a sound and damage). Scraping along a wall costs a little.
      const hit = (lost) => { if (lost > state.impact) { state.impact = lost; state.hitX = pos.x + fx * C.r * Math.sign(v || 1); state.hitZ = pos.z + fz * C.r * Math.sign(v || 1); } };
      if (!blocked(nx, nz, C.r)) { pos.x = nx; pos.z = nz; }
      else if (!blocked(nx, pos.z, C.r)) { pos.x = nx; hit(Math.abs(fz * v)); v *= Math.max(0.35, 1 - Math.abs(fz) * 0.6); state.vh = state.h; }
      else if (!blocked(pos.x, nz, C.r)) { pos.z = nz; hit(Math.abs(fx * v)); v *= Math.max(0.35, 1 - Math.abs(fx) * 0.6); state.vh = state.h; }
      else { hit(Math.abs(v)); v = -v * 0.25; state.vh = state.h; } // bump
      state.braking = !!brake || (throttle < 0 && v > 0.3) || (throttle > 0 && v < -0.3) || v < -0.1;
      state.v = v;
      // body pitch under acceleration and braking, and roll in corners (the car only)
      const acc = (v - v0) / Math.max(dt, 1e-3);
      const wantPitch = state.mode === 'car' ? Math.max(-0.05, Math.min(0.05, -acc * 0.0035)) : 0;
      const wantRoll = state.mode === 'car' ? Math.max(-0.08, Math.min(0.08, v * yawRate * 0.0035 + state.slip * 0.05)) : 0;
      state.pitch += (wantPitch - state.pitch) * Math.min(1, dt * 5);
      state.roll += (wantRoll - state.roll) * Math.min(1, dt * 5);
      state.spin += v / (state.mode === 'bike' ? .27 : .403) * dt;
      state.lean += ((state.mode === 'bike' ? -steer * Math.min(1, Math.abs(v) / 12) * 0.35 : 0) - state.lean) * Math.min(1, dt * 6);
      return v;
    },
    place(mode, x, y, z, h) {
      const m = meshes[mode]; if (!m) return;
      m.visible = true; m.position.set(x, y, z);
      const live = state.mode === mode;
      m.rotation.set(live ? state.pitch : 0, h, live ? (mode === 'bike' ? state.lean : state.roll) : 0);
      const L = m.userData.lights; if (L) L.brake.visible = live && !!state.braking;
      for (const w of m.userData.wheels || []) {
        if (w.front) w.steer.rotation.y = live ? state.steer * CFG[mode].steer : 0;
        w.spin.rotation.x = state.spin;
      }
    },
  };
}
