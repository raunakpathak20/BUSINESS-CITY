// Project interactive wayfinding markers from real roof coordinates. Reserved
// screen areas keep labels off the jet, flight controls and neighbouring pins.
import * as THREE from 'three';
import { plotById, LANDMARKS } from '../../../shared/config.js';
import { $, h } from './dom.js';
import { icon } from './icons.js';

const colors = {
  A: '#8764ed', F: '#0a9d79', S: '#3e79ea', D: '#ef7042', G: '#eb4f92',
  C: '#c17a0c', V: '#5c66ad', X: '#c05022', P: '#098769',
};

export function cityPins({ onPlace }) {
  const root = $('#pins'), v = new THREE.Vector3();
  let markers = [];
  function sync(city, anchors, meshes) {
    const places = [];
    for (const b of city.buildings) {
      const p = plotById(b.plotId), mesh = meshes.get(b.id);
      if (!mesh || !p || b.name === 'Coming soon') continue;
      places.push({ x: p.x, z: p.z, y: mesh.userData.height + 2, label: b.name, icon: b.category,
        district: b.district, pick: { type: 'building', id: b.id } });
    }
    for (const a of anchors) {
      const images = { nimbus: 'cloud', frontier: 'ai', haven: 'beauty', bazaar: 'bag' };
      places.push({ x: a.x, z: a.z, y: a.def.height + 4, label: a.def.name, icon: images[a.def.id],
        district: a.def.district, pick: { type: 'anchor', id: a.def.id } });
    }
    const heights = { cityhall: 43, auction: 21, stadium: 20, fountain: 17, metro: 11 };
    for (const a of LANDMARKS) {
      places.push({ x: a.x, z: a.z, y: heights[a.id], label: a.name,
        icon: a.id === 'fountain' ? 'pin' : a.id === 'cityhall' ? 'hq' : a.panel, district: 'P',
        pick: { type: 'landmark', id: a.id } });
    }
    root.hidden = false;
    root.replaceChildren();
    markers = places.map(p => {
      const el = document.createElement('button');
      el.className = 'placePin'; el.style.setProperty('--pin', colors[p.district]);
      el.innerHTML = `<i>${icon(p.icon, 16)}</i><span>${h(p.label)}</span>`;
      el.setAttribute('aria-label', 'Explore ' + p.label);
      el.onclick = () => onPlace(p.pick);
      root.appendChild(el);
      return { ...p, el, point: new THREE.Vector3(p.x, p.y, p.z) };
    });
    for (const p of markers) { p.width = p.el.offsetWidth || 140; p.el.hidden = true; }
  }

  function update(camera, position, flying, visible, roofAt) {
    root.hidden = !visible;
    if (!visible) return;
    camera.updateMatrixWorld();
    const w = innerWidth, hgt = innerHeight, narrow = w < 700;
    const candidates = [], used = [];
    for (const p of markers) {
      p.active = false;
      const dist = camera.position.distanceTo(p.point);
      if (dist > (flying ? 530 : 160) || dist < 11) continue;
      v.copy(p.point).project(camera);
      if (v.z > 1 || v.z < -1) continue;
      const x = (v.x + 1) * w / 2, y = (1 - v.y) * hgt / 2;
      const hw = p.width * .5;
      if (x < hw + 14 || x > w - hw - 15 || y < (narrow ? 171 : 147) || y > hgt - 99) continue;
      if (x < hw + 244 && (y < 225 || y > hgt - 205)) continue;
      if (x > w - hw - 80 && y > hgt * .32 && y < hgt * .76 + 54) continue;
      if (flying && Math.abs(x - w / 2) < w * .177 + hw && y > hgt * .465 && y < hgt * .78) continue;
      if (flying && x > w - hw - 200 && y > hgt - 176) continue;
      // Do not invite the visitor to click a roof hidden by a taller building.
      let hidden = false;
      for (let t = .05; t < .91; t += .06) {
        v.lerpVectors(camera.position, p.point, t);
        if (roofAt(v.x, v.z) > v.y + 8) { hidden = true; break; }
      }
      if (hidden) continue;
      const priority = dist + (p.pick.type === 'landmark' && p.pick.id !== 'fountain' ? 170 : 0);
      candidates.push({ p, priority, x, y, hw });
    }
    candidates.sort((a,b) => a.priority - b.priority);
    for (const q of candidates) {
      const { p, x, y, hw } = q;
      if (used.some(a => Math.abs(x - a.x) < hw + a.hw + 32 && Math.abs(y - a.y) < 85)) continue;
      p.el.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0) translate(-50%,-100%)`;
      p.active = true;
      used.push(q);
      if (used.length >= (narrow ? 2 : flying ? 5 : 3)) break;
    }
    for (const p of markers) if (p.el.hidden === p.active) p.el.hidden = !p.active;
  }
  return { sync, update };
}
