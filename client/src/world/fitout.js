// Interior finishes shared by the lobbies, stores and upper-floor galleries.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Kit, rng, shade } from './geo.js';
import { surfaces } from './surfaces.js';

const brass = '#c69755', charcoal = '#192730', cream = '#f4e7cb';
const rounded = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 1, r);

// One soft shadow layer over the whole floor. Bake it after the layout is
// complete so it follows furniture, columns and products on every floor.
export function floorFinish(tile, room, boxes, ground, grand, night, quality) {
  const size = quality === 'high' ? 2048 : 1280;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true }), f = size / room;
  const repeats = Math.round(tile.repeat.x), step = size / repeats;
  for (let i = 0; i < repeats; i++) for (let j = 0; j < repeats; j++) {
    g.drawImage(tile.image, i * step, j * step, Math.ceil(step), Math.ceil(step));
  }
  g.translate(size / 2, size / 2);
  g.scale(f, f);
  const gradient = (x, z, w, d, color) => {
    g.save(); g.translate(x, z); g.scale(w, d);
    const shade = g.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0, color); shade.addColorStop(1, '#301e1100');
    g.fillStyle = shade; g.fillRect(-1,-1,2,2); g.restore();
  };
  if (ground) {
    // Dark edge inlays guide the eye from the entry to the reception desk.
    for (const side of [-1,1]) {
      g.fillStyle = '#392a206b'; g.fillRect(side * 2.19 - .095, -8.22, .19, 21.22);
      g.fillStyle = '#cca25b'; g.fillRect(side * 2.19 - .026, -8.22, .052, 21.22);
      g.fillStyle = '#322e298f'; g.fillRect(side * 2.43, -8.22, .022, 21.22);
    }
    g.fillStyle = '#59473570'; g.fillRect(-2.285,-8.22,4.57,.12);
    gradient(0,-6.3,6,7,'#332b2c68');
    if (grand) gradient(0,4.6,3.4,2.7,'#17251f75');
  }
  for (let i = 0; i < 4; i++) {
    const edge = g.createLinearGradient(0,-room/2,0,-room/2+2.1);
    edge.addColorStop(0, '#1f130aca'); edge.addColorStop(.2, '#27180b44'); edge.addColorStop(1, '#17212700');
    g.fillStyle = edge; g.fillRect(-room/2, -room/2, room, 2.1); g.rotate(Math.PI/2);
  }
  // Window light falls through the vertical mullions from the entrance side.
  if (night < .9) {
    g.save(); g.transform(1,0,-.47,1,5,0);
    const sun = g.createLinearGradient(0,12.7,0,.6);
    sun.addColorStop(0,'#ffe7ba74'); sun.addColorStop(1,'#fef1cc00');
    g.globalAlpha = (1 - night) * .78; g.globalCompositeOperation = 'screen'; g.fillStyle = sun;
    for (let i = -5; i < 5; i++) g.fillRect(i*2.6, .6, 2.46, 12.1);
    g.restore();
  }
  for (const b of boxes) {
    const { x, z, hw, hd } = b;
    gradient(x, z, (hw + .65) * 1.55, (hd + .6) * 1.55, '#241f1876');
    g.save();
    g.shadowColor = '#1b1411c9'; g.shadowBlur = f * .27; g.shadowOffsetY = -.08 * f;
    g.fillStyle = '#25150962'; g.fillRect(x - hw * .84, z - hd * .84, hw * 1.68, hd * 1.68);
    g.restore();
  }
  for (const x of [-8.4, -3.6, 3.6, 8.4]) {
    for (const z of [-7.7, 1, 7.8]) gradient(x, z, 2.9, 2.4, '#ffe7aa37');
  }
  tile.image = c; tile.repeat.set(1,1); tile.anisotropy = 4; tile.needsUpdate = true;
}

export function woodPanels(ctx, count, width) {
  const rand = rng('oak battens');
  ctx.fillStyle = '#2d211c'; ctx.fillRect(0, 0, width, width);
  const step = width / count;
  for (let i = 0; i < count; i++) {
    const x = step * i, w = step * .81;
    if (surfaces.oak) {
      ctx.save(); ctx.translate(x, width); ctx.rotate(-Math.PI / 2);
      ctx.drawImage(surfaces.oak, 0, rand() * 680, 768, 45, 0, 0, width, w);
      ctx.restore();
    }
    ctx.fillStyle = `rgba(98,47,17,${.57 + rand() * .22})`;
    ctx.fillRect(x, 0, w, width);
    ctx.fillStyle = '#ffe5b641'; ctx.fillRect(x, 0, 2, width);
    ctx.fillStyle = '#1a0c0970'; ctx.fillRect(x + w - 3, 0, 3, width);
  }
  const falloff = ctx.createLinearGradient(0,0,0,width);
  for (const [t, a] of [[0,.76],[.15,.08],[.74,0],[1,.7]]) falloff.addColorStop(t, 'rgba(22,12,7,' + a + ')');
  ctx.fillStyle = falloff; ctx.fillRect(0,0,width,width);
}

export function architecturalLighting(k, height, ground, grand, arcade, accent) {
  const warm = arcade ? accent : '#fff2d1';
  const slat = arcade ? '#252837' : '#905638';
  // A recessed central ceiling flanked by oak fins and perimeter coves.
  for (const s of [-1, 1]) {
    const cx = 8.95 * s;
    k.box(7.84, .34, 25.45, arcade ? '#15151f' : '#493126', { x: cx, y: height - .17 });
    for (let i = 0; i < 28; i++) {
      k.box(.178, .205, 25.42, shade(slat, (i % 5 - 2) * .018),
        { x: s * (5.2 + i * .275), y: height - .43 });
    }
    for (const x of [4.92, 10.43]) {
      k.box(.18, .15, 25.7, charcoal, { x: x * s, y: height - .44 }, 'metal');
      k.box(.08, .04, 25.5, warm, { x: x * s, y: height - .53 }, 'glow');
    }
    k.box(.065, .1, 25.9, warm, { x: s * 12.86, y: height - .34 }, 'glow');
    k.box(9.85, .22, .22, charcoal, { y: height - .14, z: s * 12.72 }, 'metal');
    k.box(9.72, .038, .08, warm, { y: height - .255, z: s * 12.71 }, 'glow');
    for (const z of [-10.9,-7.4,-4.1,-.8,2.5,5.8,9.1,12.1]) {
      for (const x of [3.64,8.5]) {
        const y = height - (x > 5 ? .53 : .025);
        k.cyl(.132,.132,.08,12,charcoal,{ x: s*x, y, z },'metal');
        k.cyl(.09,.09,.019,12,warm,{ x: s*x, y: y - .045, z },'glow');
      }
    }
  }
  if (!ground) {
    for (const x of [-1.6,1.6]) k.box(.06,.025,23.5,warm,{ x, y:height-.019 },'glow');
    return;
  }
  // Three suspended, slightly offset brass hoops around diffused LED strips.
  const base = grand ? 2.8 : 1.86;
  for (let i = 0; i < 3; i++) {
    const radius = base - i * .46;
    const y = height - (grand ? 1.72 : .73) - i * .39;
    const x = (i - 1) * .33, z = grand ? 3.4 : 2;
    for (const [dy, color, mat] of [[.065,brass,'metal'],[0,warm,'glow']]) {
      k.add(new THREE.TorusGeometry(radius,.053,6,64),color,mat,{ x, y:y + dy, z, rx:Math.PI/2 });
    }
    for (let j = 0; j < 3; j++) {
      const a = j * 2.094 + i;
      k.cyl(.009,.009,height-y,4,charcoal,{ x:x+Math.cos(a)*radius, y:(height+y)/2, z:z+Math.sin(a)*radius });
    }
  }
}

export function column(k, x, z, height, neon, accent) {
  k.box(.78,height,.78,neon ? '#1d2134' : '#726355',{ x,y:height/2,z });
  for (const s of [-1,1]) {
    for (const [a,b] of [[0,s],[s,0]]) {
      const w = a ? .045 : .68, d = a ? .68 : .045;
      k.box(w,height-.35,d,neon ? '#313649' : '#d8c7aa',{ x:x+a*.395, y:height/2, z:z+b*.395 });
      k.box(a ? .042 : .033,height-.4,b ? .042 : .033,neon ? accent : '#ffeece',
        { x:x+a*.417+b*.26, y:height/2, z:z+b*.417+a*.26 },'glow');
    }
  }
  for (const y of [.122,height-.13]) {
    k.box(.91,.24,.91,charcoal,{x,y,z},'metal');
    k.box(.92,.034,.92,brass,{x,y:y+.065,z},'metal');
  }
}


// Curved broad-leaf foliage. Each frond is a folded strip with a drooping tip.
export function planter(k, x, z, scale = 1, pot = '#d7c7ae') {
  const r = rng('fern' + x + z);
  k.cyl(.35 * scale,.26 * scale,.58 * scale,18,pot,{ x, y:.29 * scale, z });
  k.cyl(.364 * scale,.364 * scale,.056 * scale,20,brass,{ x, y:.555 * scale, z },'metal');
  k.cyl(.335 * scale,.335 * scale,.035 * scale,18,'#372418',{ x, y:.581 * scale, z });
  for (let j = 0; j < 23; j++) {
    const t = j / 23, a = j * 2.4, ca = Math.cos(a), sa = Math.sin(a);
    const length = (.22 + t * .42 + .2 * r()) * scale;
    const h = (1.64 - t * .85 + r() * .29) * scale;
    const pts = [], tris = [];
    for (let i = 0; i <= 6; i++) {
      const f = i / 6, w = .14 * scale * Math.sin(f*f*Math.PI);
      const d = length * f * f;
      for (const s of [-1,0,1]) {
        pts.push(x + ca*d - sa*s*w, .57*scale + h*f*(1.76 - f) - Math.abs(s)*w*.35, z + sa*d + ca*s*w);
      }
      if (i) {
        const n = (i - 1) * 3;
        tris.push(n,n+3,n+1, n+1,n+3,n+4, n+1,n+4,n+2, n+2,n+4,n+5);
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pts,3));
    geom.setIndex(tris); geom.computeVertexNormals();
    k.add(geom, ['#32694b','#729646','#376d3d','#275637','#56834b'][j%5], 'double');
  }
}

// Each exhibit occupies a real plinth and has its own clickable price screen.
// Brand inventory and images come from the public HQ. The models only suggest
// the category when a seller hasn't uploaded a photograph.
export function displayCase(kind, accent, i, hasImage) {
  const k = new Kit();
  k.add(rounded(1.76,.16,1.16,.06),charcoal,'metal',{ y:.08 });
  k.add(rounded(1.67,.66,1.06,.055),'#b2a18a','matte',{ y:.45 });
  for (let j = -9; j <= 9; j++) k.box(.067,.62,.049,'#9b6745',{ x:j*.084, y:.45, z:.54 });
  k.box(1.67,.055,1.13,cream,{ y:.738 },'glow');
  k.add(rounded(1.85,.12,1.24,.04),'#efeae2','matte',{ y:.838 });
  k.box(1.68,.039,1.1,accent,{ y:.134 });
  k.box(1.34,.5,.088,charcoal,{ y:.476, z:.587 },'metal');
  if (kind === 'cafe' && !hasImage) {
    k.cyl(.58,.58,.041,32,'#67412b',{ y:.919 });
    for (let j = -1; j <= 1; j++) {
      const x = j * .345, z = j ? .16 : -.16;
      const h = j ? .285 : .46;
      k.cyl(.169,.122,h,20,i === 1 ? '#cb7244' : j ? cream : accent, { x, y:.94 + h*.5, z });
      k.cyl(.15,.15,.016,20,'#784827',{x,y:.94+h,z});
      if (j) k.add(new THREE.TorusGeometry(.068,.017,6,12),cream,'matte',{x:x+Math.sign(j)*.164,y:1.1,z});
      else k.cyl(.172,.172,.035,20,brass,{x,y:1.423,z},'metal');
    }
  } else if (kind === 'beauty' && !hasImage) {
    for (const j of [-1,0,1]) {
      const x = j*.39, z = j ? .14 : -.08, h = j === 1 ? .28 : j ? .48 : .65;
      k.cyl(.15,.15,h,24,j === 0 ? accent : '#fff0e5',{x,y:.899+h*.5,z});
      k.cyl(.155,.155,.13,24,brass,{x,y:.96+h,z},'metal');
      k.cyl(.153,.153,.124,24,j ? shade(accent,.3) : cream,{x,y:.899+h*.5,z});
    }
  } else if (kind === 'retail' && !hasImage) {
    for (const s of [-1,1]) {
      const x = .35*s, y = s > 0 ? .76 : .6, z = -.11*s;
      k.box(.62,y,.4,s < 0 ? accent : cream,{ x,y:.9+y*.5,z });
      k.box(.57,.009,.34,'#3d2d2a',{ x, y:.904+y, z });
      for (const d of [-1,1]) k.add(new THREE.TorusGeometry(.124,.016,6,18),charcoal,'matte',{x,y:y+.906,z:z+d*.128});
      k.box(.25,.18,.009,s > 0 ? accent : cream,{ x,y:.9+y*.5,z:z+.201 });
    }
  } else {
    // A display on a metal riser, with real artwork on its front.
    k.box(.51,.044,.34,'#657586',{y:.923},'metal');
    k.box(.09,.54,.085,'#49525d',{y:1.151},'metal');
    k.add(rounded(1.18,1.04,.087,.044),'#151f28','metal',{ y:1.603 });
    k.box(.349,.019,.024,accent,{y:1.103,z:.046},'glow');
  }
  return k.build();
}

export function upholstered(w, h, d, radius = .065) { return rounded(w, h, d, radius); }
