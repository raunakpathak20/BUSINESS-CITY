// The square is a pedestrian interchange. Keep the four axial paths open
// between the fountain, rapid transit, landmarks and surrounding streets.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, rng } from './geo.js';
import { labelTexture } from './textures.js';

const dark = '#1d3646', wood = '#9c5f32', stone = '#c3b69c', gold = '#ca9653';
const circle = Math.PI * 2;

export function publicGarden(scene, k, kerb, trees, colliders, picks) {
  const r = rng('public garden');
  // Paved paths, inlaid rings around the basin and lawn parterres.
  for (const [inner, outer, color] of [[10.1,11.5,'#826e56'],[11.5,12.1,'#ebd9ad'],
    [14.2,16.1,'#867f74'],[18,18.25,'#ede4d3'],[19.25,20.2,'#948970']]) {
    k.add(new THREE.RingGeometry(inner,outer,80),color,'matte',{y:kerb+.064,rx:-Math.PI/2});
  }
  const bed = (x,z,w,d,s) => {
    k.box(w+.56,.29,d+.56,stone,{x,y:kerb+.14,z});
    k.box(w,.22,d,'#537c43',{x,y:kerb+.23,z},'leaf');
    const horizontal = w>d;
    const extent = horizontal ? w : d;
    const edge = (horizontal ? d : w)*s*.4;
    const along = a => ({x:horizontal ? x+a : x+edge,z:horizontal ? z+edge : z+a});
    k.box(horizontal ? w-.7 : .82,.57,horizontal ? .82 : d-.7,'#315f3d',
      {...along(0),y:kerb+.55},'leaf');
    for (let i=-extent/2+1;i<extent/2-1;i+=.75) {
      const p=along(i);
      k.add(new THREE.IcosahedronGeometry(.245,0),r()>.48?'#f2a643':'#dc5772','matte',
        {...p,y:kerb+.83,sy:.69,sz:1.3,sx:1.3});
    }
    for (let i=-extent/2+3.5; i<extent/2-1; i+=7.7) {
      trees.push([x+(horizontal?i:0),z+(horizontal?0:i),1.15+r()*.62,kerb+.29]);
    }
  };
  for (const s of [-1,1]) for (const a of [-1,1]) {
    bed(47*s,84*a,66,7,a);
    bed(84*s,46*a,7,61,s);
    bed(17*s,51*a,7,44,s);
    bed(51*s,17*a,43,7,a);
    if (s === a) for (const off of [27,52,75]) {
      k.box(.24,.085,11,'#ebe4ce',{x:s*off,y:kerb+.042,z:0});
      k.box(11,.085,.24,'#ebe4ce',{z:a*off,y:kerb+.042,x:0});
    }
  }
  for (const s of [-1,1]) {
    for (const offset of [1,-1]) {
      k.box(.32,.04,69,'#796957',{x:offset*5.35,y:kerb+.034,z:s*54});
      k.box(69,.04,.32,'#796957',{z:offset*5.35,y:kerb+.034,x:s*54});
    }
  }
  // A waterfront-style promenade beside the metro. Alternating canvas shades
  // make the three public kiosks recognisable from the air.
  const stalls = [];
  for (const [name, id, color, x] of [['MARKET','products','#187d78',-24],['CITY DEALS','deals','#c76431',-34],['CAREERS','jobs','#3952a1',-44]]) {
    const z = 22.9, front = 1;
    const booth = new Kit();
    booth.box(7.5,.22,4.8,'#a59984',{y:.11});
    booth.box(6.6,3.65,2.92,dark,{y:2,z:-.76});
    for (let i=0; i<22; i++) booth.box(.238,1.13,.135,wood,{x:-3.14+i*.30,y:.745,z:1.24});
    booth.box(6.75,.11,1.1,stone,{y:1.29,z:1.14});
    booth.box(5.97,1.46,.08,'#243449',{y:2.1,z:.74});
    for (let i=0;i<3;i++) {
      booth.box(5.85,.049,.4,'#d9aa6d',{y:1.45+i*.41,z:.94});
      for (let m=0;m<10;m++) booth.box(.26,.26,.23,['#a86734','#d4ab65','#e9e4d7','#557982'][(m+i)%4],
        {x:-2.6+.57*m,y:1.61+i*.41,z:.93});
    }
    for (const side of [-1,1]) booth.box(.27,3,.22,wood,{x:side*3.1,y:1.68,z:.93});
    for (let i=0;i<11;i++) {
      const tint=i%2?'#fff4d9':color;
      booth.box(.662,.16,4.96,tint,{x:(i-5)*.66,y:4.23,rx:.165});
      booth.box(.662,.33,.079,tint,{x:(i-5)*.66,y:3.69,z:2.43});
    }
    booth.box(6.2,.78,.18,dark,{y:3.23,z:1});
    booth.box(6,.066,.09,'#fff1cd',{y:2.835,z:1.075},'glow');
    const group=booth.build();
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(5.87,.72),
      new THREE.MeshBasicMaterial({map:labelTexture(name,'#1d3646','#ffffff',768,96,65),toneMapped:false}));
    sign.position.set(0,3.23,1.1);group.add(sign);
    group.position.set(x,kerb,z);scene.add(group);
    const pick = {type:'stall',id,label:name==='MARKET'?'Browse products':id==='deals'?'City Deals':'Find a job'};
    group.traverse(m=>{if(m.isMesh){m.userData.pick=pick;picks.push(m);}});
    colliders.push({x,z,hw:3.74,hd:2.31,h:4.9});
    stalls.push({x,z:z+front*3.1,pick});
  }
  for (const x of [32,48,64]) {
    for (const z of [29,74]) {
      // Wooden pergolas, with table seating underneath.
      for (const dx of [-5,5]) for (const dz of [-2.1,2.1]) {
        k.box(.19,3.88,.19,wood,{x:x+dx,y:kerb+1.94,z:z+dz});
        colliders.push({x:x+dx,z:z+dz,hw:.13,hd:.13,h:4});
      }
      for (const dz of [-2.1,2.1]) k.box(11,.27,.26,dark,{x,y:kerb+3.82,z:z+dz});
      for (let i=-9;i<=9;i++) k.box(.31,.215,5.45,wood,{x:x+i*.57,y:kerb+4,z});
      for (const dx of [-2.4,2.4]) {
        k.cyl(.95,.95,.1,16,wood,{x:x+dx,y:kerb+.78,z});
        k.cyl(.094,.14,.76,8,dark,{x:x+dx,y:kerb+.38,z},'metal');
        for (const dz of [-1.25,1.25]) {
          k.box(2.1,.095,.55,wood,{x:x+dx,y:kerb+.5,z:z+dz});
          for (const d of [-.86,.86]) k.box(.1,.48,.48,dark,{x:x+dx+d,y:kerb+.24,z:z+dz},'metal');
        }
        colliders.push({x:x+dx,z,hw:1,hd:1.46,h:.83});
      }
    }
  }
  return stalls;
}

export function fountain(group, k, anim) {
  k.cyl(10.4,10.64,.24,64,stone,{y:.12});
  k.cyl(10.02,10.32,.34,64,'#447687',{y:.4});
  k.add(new THREE.TorusGeometry(9.94,.39,8,80),stone,'matte',{rx:Math.PI/2,y:.69});
  k.add(new THREE.TorusGeometry(9.56,.051,5,80),'#9bfbef','glow',{rx:Math.PI/2,y:.78});
  const water=new THREE.Mesh(new THREE.CircleGeometry(9.68,80).rotateX(-Math.PI/2),
    new THREE.MeshStandardMaterial({color:0x1eabb5,emissive:0x0b5867,emissiveIntensity:.42,roughness:.18,metalness:.18}));
  water.position.y=.765;group.add(water);
  k.cyl(2.78,3.45,1.86,48,'#415865',{y:.98});
  k.cyl(2.9,2.9,.175,48,gold,{y:1.92},'metal');
  // An open, twisting bronze sculpture rather than a solid needle.
  for(let i=0;i<3;i++){
    const a=i*circle/3;
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.74*Math.cos(a),1.97,1.74*Math.sin(a)),
      new THREE.Vector3(1.25*Math.cos(a+1.2),5.4,1.25*Math.sin(a+1.2)),
      new THREE.Vector3(2.93*Math.cos(a+1.9),9.1,2.93*Math.sin(a+1.9)),
      new THREE.Vector3(.18*Math.cos(a),13.1,.18*Math.sin(a)),
    ]);
    k.add(new THREE.TubeGeometry(path,30,.31,8,false),'#d7a552','metal');
  }
  k.sphere(1.5,'#ffce72',{y:14.56},'metal',28,14);
  k.add(new THREE.TorusGeometry(1.94,.075,7,48),'#fff0c7','glow',{y:14.56,rx:1.13});
  // Parabolic jets meet a fixed water level. Scale their height together in
  // two batches so the streams keep touching the nozzles and the pool.
  const jetMat=new THREE.MeshBasicMaterial({color:0xc7fbff,transparent:true,opacity:.72,depthWrite:false});
  for(let j=0;j<2;j++){
    const streams=[];
    for(let i=0;i<16;i++){
      const a=(i*2+j)*circle/32, c=Math.cos(a), s=Math.sin(a);
      const pts=[];
      for(let b=0;b<=16;b++){
        const t=b/16,d=8.9-(j?4.9:3.84)*t;
        pts.push(new THREE.Vector3(c*d,(j?20:12)*t*(1-t),s*d));
      }
      streams.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),16,.078,5,false));
      k.add(new THREE.TorusGeometry(.36,.038,4,16),'#d4fbfd','glow',{x:c*(j?4:5.06),z:s*(j?4:5.06),y:.785,rx:Math.PI/2});
    }
    const jets = new THREE.Mesh(mergeGeometries(streams),jetMat);
    streams.forEach(g=>g.dispose());
    jets.position.y=.77; group.add(jets);
    anim.push((dt,t)=>{jets.scale.y=.95+.16*Math.sin(t*1.56+j*Math.PI);});
  }
}

// Detail every elevation. The rear faces of these civic buildings are often
// the first thing seen when arriving from a side street or a jet.
export function civicDetails(k, hall) {
  const w = hall ? 30 : 26, d = hall ? 18 : 15, z0 = hall ? 0 : -1.5;
  const cornice = hall ? 13.95 : 13.72;
  for (let i=0;i<4;i++) {
    const a = i*Math.PI/2, c = Math.cos(a), s = Math.sin(a), face = i%2 ? w/2 : d/2;
    const pos=(x,y,z)=>({x:x*c+z*s,y,z:z0-x*s+z*c,ry:a});
    const cols = i%2 ? 5 : 8;
    for(let j=0;j<cols;j++){
      const x=(j-(cols-1)/2)*2.88;
      if (!i && hall) continue;
      for (let f=0;f<3;f++) {
        const y=(hall ? 2.57 : 3.55)+f*(hall ? 4 : 3.44);
        k.box(1.76,2.56,.2,'#7c7062',pos(x,y,face+.01));
        k.box(1.55,2.34,.205,'#354e62',pos(x,y,face+.036),'metal');
        k.box(.066,2.3,.115,'#d8c7af',pos(x,y,face+.144));
        k.box(1.6,.09,.15,'#f2e4ce',pos(x,y+.43,face+.14));
        k.box(2,.15,.46,stone,pos(x,y-1.264,face+.094));
      }
    }
    if (hall) {
      for (const dx of [-2.85,2.85]) k.box(.26,19,.22,stone,pos(dx,24,3));
      for (const dx of [-1.47,0,1.47]) k.box(.8,4,.18,dark,pos(dx,20.3,3),'metal');
      if(i!==0){
        k.add(new THREE.CylinderGeometry(2.05,2.05,.14,32).rotateX(Math.PI/2),'#fff4d3','glow',pos(0,30,3.087));
        k.box(.11,1.85,.1,dark,pos(0,30.67,3.22));
        k.box(1.31,.12,.1,dark,pos(.49,30,3.23));
      }
    }
  }
  for (const y of [hall?1.1:1.8,hall?5:5.3,hall?9:8.73,cornice]) {
    k.box(w+.66,.18,d+.66,'#aea18c',{y,z:z0});
  }
  k.box(w+1,.36,d+1,stone,{y:cornice+.25,z:z0});
  k.box(w,.12,d,hall?'#74808a':'#525f68',{y:cornice+.46,z:z0},'metal');
  k.box(3.5,3.74,.33,'#273f52',{y:2.15,z:z0+d/2+.15},'metal');
  k.box(4.7,.23,2.41,dark,{y:4.12,z:z0+d/2+1.15});
  if (hall) {
    for (const [y,w] of [[15,7],[24,6.6],[26,7.15],[33.46,6.71],[34.85,7.55]]) {
      k.box(w,.38,w,stone,{y}); k.box(w-.18,.118,w-.18,gold,{y:y-.28},'metal');
    }
    k.cyl(.085,.15,4,6,gold,{y:43.7},'metal');k.sphere(.37,gold,{y:45.8},'metal');
  }
}
