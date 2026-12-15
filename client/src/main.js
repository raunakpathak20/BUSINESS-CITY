// Business City: client entry. Owns the 3D world, the player, the camera and the glue to the UI.
import * as THREE from 'three';
import { CITY, DISTRICT_MAP, DISTRICTS, LANDMARKS, BILLBOARD_SPOTS, generatePlots, plotById, blockCenter, WORLD_HALF, areaAt } from '../../shared/config.js';
import { buildCity, colliders, pickables, makePlotMarker, setBillboard, groundY, KERB, roads } from './world/city.js';
import { makeBuilding, disposeBuilding, setNight } from './world/buildings.js';
import { makeAvatar, animateAvatar, setAvatarColors, setPose } from './world/avatar.js';
import { createEnv } from './world/env.js';
import { createScreenNetwork } from './world/screens.js';
import { createTraffic, createPlayerVehicles, setVehicleNight } from './world/vehicles.js';
import { createSkyLife } from './world/sky.js';
import { createDrops } from './world/drops.js';
import { jetModel, createJetPhysics, createRings, JET } from './world/jet.js';
import { createPeople } from './world/people.js';
import { setGlowLevel } from './world/geo.js';
import { buildInterior } from './world/interior.js';
import { anchorSummary } from './world/anchors.js';
import { createCityMap } from './ui/map.js';
import { createEngineSound } from './world/audio.js';
import { burst, updateFx } from './world/fx.js';
import { createLocalApi } from './api/local.js';
import { createRemoteApi } from './api/remote.js';
import * as P from './ui/panels.js';
import { $, $$, h, toast, closePanel, panelOpen } from './ui/dom.js';

const api = (document.documentElement.dataset.mode || window.BC_MODE) === 'server' ? createRemoteApi() : createLocalApi();
const plots = generatePlots();
const LIMIT = WORLD_HALF + 50;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Renderer, scene, lights ----------
const stage = $('#stage');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch {
  $('#intro').innerHTML = '<div class="introBox"><h1>Business City</h1><p>Your browser could not start 3D graphics (WebGL). Try a recent Chrome, Edge, Safari or Firefox, or turn on hardware acceleration.</p></div>';
  throw new Error('WebGL unavailable');
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 3600);
let quality = 'high';
try { quality = localStorage.getItem('bc.quality') || (matchMedia('(pointer: coarse)').matches ? 'low' : 'high'); } catch {}
const env = createEnv(renderer, scene, camera, { quality });
const screens = createScreenNetwork(env.state);
const world = buildCity(scene, screens);
const engine = createEngineSound();
const traffic = createTraffic(scene, matchMedia('(pointer: coarse)').matches ? 60 : 110);
const crowd = createPeople(scene, matchMedia('(pointer: coarse)').matches ? 200 : 380);
const rides = createPlayerVehicles(scene);
try { rides.state.assist = localStorage.getItem('bc.assist') !== '0'; } catch {}
const skyLife = createSkyLife(scene, screens);
const jetMesh = jetModel('#2f6bff'); jetMesh.visible = false; scene.add(jetMesh);
const jet = createJetPhysics();
const rings = createRings(scene);
const drops = createDrops(scene);
const dropDay = () => 'bc.drops.' + new Date().toISOString().slice(0, 10);
const takenDrops = new Set((() => { try { return JSON.parse(localStorage.getItem(dropDay()) || '[]'); } catch { return []; } })());
let dropBusy = false, dropNagAt = 0;
let tour = null; // { stops: [{ x, y, z, bid, name }], i }
window.__bc = { scene, camera, env, rides, traffic, jet, go: (bid) => teleportToBuilding(bid), get app() { return app; }, get cam() { return cam; }, teleport: (x, z, y) => teleport(x, z, y), get player() { return player; }, get interior() { return interior; }, setMode: (m) => setMode(m), setTime: (t) => env.setTime(t), shotCam: (p, t) => { shotCam = p ? { p, t } : null; } };

// ---------- Player ----------
const player = makeAvatar({ body: '#2f6bff', head: '#f1c27d' });
player.position.set(0, KERB, 30);
scene.add(player);
const CAM_DIST = { walk: 9, bike: 10, car: 14, jet: 26 };
const cam = { yaw: 0, pitch: 0.32, dist: 16, lastDrag: -10 };
const keys = new Set();
let walkTo = null;
let speedNow = 0;
const mode = () => rides.state.mode;

// ---------- App state ----------
const buildingMeshes = new Map(); // bid -> group
const buildingKey = new Map();    // bid -> json of the summary used to build it
const plotMarkers = new Map();    // pid -> group
const bColliders = new Map();     // bid -> collider
let interior = null;              // { b, floor, view }
let currentDistrict = '';
let nearest = null;
const logoCache = new Map();

const app = {
  // In the Claude artifact viewer, files are saved through its downloads capability (see showPhoto).
  inViewer: !!(window.claude && typeof window.claude.use === 'function'),
  downloads: null,
  api, me: null, city: { plots: {}, buildings: [], billboards: {}, counts: { total: 0, available: 0, taken: 0, founders: 0 } },
  refFromUrl: '', viaFromUrl: '',
  myBuildings: () => (app.me ? app.city.buildings.filter((b) => b.ownerId === app.me.user.id) : []),
  async reload() { app.city = await api.city(); syncWorld(); await app.refreshMe(); },
  async refreshMe(r) {
    if (r === null) app.me = null;
    else app.me = await api.me();
    renderHud();
    return app.me;
  },
  preview(bid, spec) {
    const sum = app.city.buildings.find((b) => b.id === bid);
    if (!sum) return;
    placeBuilding(spec ? { ...sum, ...spec, opening: sum.opening, crown: sum.crown, featured: sum.featured, verified: sum.verified } : sum, true);
  },
  celebrate(bid, big) {
    const g = buildingMeshes.get(bid);
    if (g) burst(scene, g.position, big ? 5 : 3);
  },
  enterBuilding,
  goTo(bid) { closePanel(); teleportToBuilding(bid, true); },
  anchors: () => world.anchors,
  goPlot(pid, open = true) {
    const p = plotById(pid); if (!p) return;
    closePanel(); if (interior) exitInterior();
    if (mode() === 'jet') setMode('walk', true);
    teleport(p.x, p.z + p.facing * (CITY.PLOT / 2 + 3), p.facing > 0 ? 0 : Math.PI);
    if (open) P.showPlot(app, pid);
  },
  settings: {
    sound: () => engine.on, setSound(on) { if (on !== engine.on) engine.toggle(); if (on && mode() !== 'walk') engine.wake(); renderDriveHud(); },
    assist: () => rides.state.assist, setAssist(on) { rides.state.assist = on; try { localStorage.setItem('bc.assist', on ? '1' : '0'); } catch {} },
    hd: () => env.quality === 'high', setHd(on) { env.setQuality(on ? 'high' : 'low'); resize(); try { localStorage.setItem('bc.quality', on ? 'high' : 'low'); } catch {} renderDriveHud(); },
    night: () => nightView, setNight(on) { if (on !== nightView) toggleTime(); },
  },
  goAnchor(id, enter) { closePanel(); teleportToBuilding('anchor:' + id, false); if (enter) enterBuilding('anchor:' + id); },
  metro(d) {
    if (d === 'P') { teleport(0, 44, 0); return; }
    let target = null;
    for (let j = 0; j < CITY.N && !target; j++) for (let i = 0; i < CITY.N; i++) if (DISTRICT_MAP[j][i] === d) { target = blockCenter(i + 0.5, j + 0.5); break; }
    if (target) teleport(target.x, target.z, cam.yaw);
  },
  shareUrl: (bid) => location.href.split('#')[0] + '#b-' + bid,
  inviteUrl: () => location.href.split('#')[0] + '#ref-' + (app.me ? app.me.user.refCode : ''),
  questDone(r) {
    if (!r) return;
    const stamps = r.stamps || [];
    for (const st of stamps) toast(`Passport stamp: ${st}`, 'good', 5000);
    if (!r.completed || !r.completed.length) { if (stamps.length) app.refreshMe(); return; }
    for (const q of r.completed) toast(`Quest complete: ${q.label}  +${q.coins} coins`, 'good', 5000);
    burst(scene, player.position, 2);
    app.refreshMe();
  },
  setAvatar(c) { setAvatarColors(player, c); },
  photo: () => takePhoto(),
  initialsLogo(name, color) {
    const k = name + color;
    if (logoCache.has(k)) return logoCache.get(k);
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const g = c.getContext('2d'); g.fillStyle = color || '#111'; g.fillRect(0, 0, 96, 96);
    g.fillStyle = '#fff'; g.font = '700 42px "Space Grotesk", Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(name || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?', 48, 52);
    const u = c.toDataURL(); logoCache.set(k, u); return u;
  },
};

// ---------- World sync ----------
function placeBuilding(sum, force) {
  const plot = plotById(sum.plotId);
  if (!plot) return;
  const key = JSON.stringify(sum);
  if (!force && buildingKey.get(sum.id) === key && buildingMeshes.has(sum.id)) return;
  const old = buildingMeshes.get(sum.id);
  if (old) { scene.remove(old); disposeBuilding(old); }
  const g = makeBuilding(sum, plot, screens);
  scene.add(g);
  buildingMeshes.set(sum.id, g);
  buildingKey.set(sum.id, force ? '' : key);
  bColliders.set(sum.id, { x: plot.x, z: plot.z, hw: CITY.FOOT / 2, hd: CITY.FOOT / 2, h: g.userData.height + 3 });
}

function syncWorld() {
  const live = new Set();
  for (const b of app.city.buildings) { placeBuilding(b); live.add(b.id); }
  for (const [bid, g] of buildingMeshes) if (!live.has(bid)) { scene.remove(g); disposeBuilding(g); screens.release(bid); buildingMeshes.delete(bid); bColliders.delete(bid); buildingKey.delete(bid); }
  for (const p of plots) {
    const taken = !!app.city.plots[p.id];
    if (taken && plotMarkers.has(p.id)) { const m = plotMarkers.get(p.id); scene.remove(m); m.traverse((o) => { const i = pickables.indexOf(o); if (i >= 0) pickables.splice(i, 1); }); plotMarkers.delete(p.id); }
    if (!taken && !plotMarkers.has(p.id)) { const m = makePlotMarker(p); scene.add(m); plotMarkers.set(p.id, m); }
  }
  plotColliders = [...plotMarkers.values()].flatMap((m) => m.userData.colliders || []);
  screens.setCity(app.city);
  drops.setDrops(app.city.drops || [], doorOf, groundY, takenDrops);
  drops.setDeals(app.city.buildings, doorOf, groundY);
  rings.setSponsors((app.city.screenAds || []).map((a) => a.name));
  for (const s of BILLBOARD_SPOTS) {
    const d = app.city.billboards[s.id];
    const b = d && app.city.buildings.find((x) => x.id === d.bid);
    setBillboard(world.billboards[s.id], d, b ? b.accent : null);
  }
  renderHud();
}

// ---------- Movement and collision ----------
let plotColliders = [];
function blocked(x, z, r = 0.45) {
  if (Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return true;
  for (const c of colliders) if (Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r) return true;
  for (const c of bColliders.values()) if (Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r) return true;
  for (const c of plotColliders) if (Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r) return true;
  return false;
}

function teleport(x, z, yaw) {
  if (mode() !== 'walk') setMode('walk', true);
  let tx = x, tz = z, k = 0;
  while (blocked(tx, tz) && k < 40) { tz += 1.5; k++; }
  player.position.set(tx, groundY(tx, tz), tz);
  if (yaw !== undefined) { cam.yaw = yaw; player.rotation.y = yaw + Math.PI; }
  walkTo = null;
}

function doorOf(bid) {
  if (String(bid).startsWith('anchor:')) { const a = world.anchors.find((x) => x.id === bid); return a ? { ...a.door, b: null } : null; }
  const b = app.city.buildings.find((x) => x.id === bid);
  const p = b && plotById(b.plotId);
  if (!p) return null;
  return { x: p.x, z: p.z + p.facing * (CITY.FOOT / 2 + 3.2), yaw: p.facing > 0 ? 0 : Math.PI, b };
}

function teleportToBuilding(bid, openCard) {
  const d = doorOf(bid);
  if (!d) return toast('That HQ is not in the city any more.', 'bad');
  if (interior) exitInterior();
  teleport(d.x, d.z, d.yaw);
  if (openCard) { if (String(bid).startsWith('anchor:')) P.showAnchor(app, bid.slice(7)); else P.showBuildingCard(app, bid); }
}

// Walk, ride or drive. Vehicles stay parked where you leave them.
const MODE_LABEL = { walk: 'Walking', bike: 'Scooter', car: 'Car', jet: 'Jet' };
function setMode(m, quiet) {
  const cur = mode();
  if (m === cur) return;
  if (m !== 'walk') engine.wake();
  if (cur === 'jet') { // land: the jet flies itself back to the hangar, you step down where you are
    tour = null; rings.cancel();
    jetMesh.visible = false;
    let x = player.position.x, z = player.position.z;
    for (let r = 0; r < 60 && blocked(x, z); r += 2) { x = player.position.x + Math.cos(r) * r; z = player.position.z + Math.sin(r) * r; }
    player.position.set(x, groundY(x, z), z); player.rotation.set(0, jet.st.h, 0);
    rides.state.mode = 'walk'; setPose(player, 'walk'); player.visible = true;
    if (m === 'walk') { cam.dist = CAM_DIST.walk; cam.pitch = 0.32; renderDriveHud(); if (!quiet) toast('Landed. The jet went back to the hangar.', '', 3000); return; }
  }
  if (m === 'jet') {
    if (mode() !== 'walk') setMode('walk', true);
    const px = player.position.x, pz = player.position.z;
    jet.st.h = cam.yaw + Math.PI; jet.st.v = JET.cruise; jet.st.pitch = 0.35; jet.st.roll = 0;
    jet.st.y = Math.max(player.position.y + 10, 18);
    jetMesh.position.set(px, jet.st.y, pz); jetMesh.visible = true;
    rides.state.mode = 'jet'; player.visible = false; walkTo = null;
    cam.dist = CAM_DIST.jet; cam.pitch = 0.2; cam.yaw = jet.st.h + Math.PI;
    for (const k of ['car', 'bike']) if (!rides.state.parked[k]) rides.meshes[k].visible = false;
    renderDriveHud();
    if (!quiet) toast(isTouch ? 'You are flying. Joystick: left/right to turn, up/down to climb or dive.' : 'You are flying! W/S speed, A/D turn, Space climb, Shift dive. Fly through the glowing START ring to race the Sky Rings.', '', 6500);
    return;
  }
  const px = player.position.x, pz = player.position.z;
  if (cur !== 'walk' && cur !== 'jet') { // get out: park the vehicle and step onto the pavement beside it
    rides.state.parked[cur] = { x: px, z: pz, h: rides.state.h };
    rides.place(cur, px, groundY(px, pz), pz, rides.state.h);
    const h = rides.state.h, sx = Math.cos(h) * 2.6, sz = -Math.sin(h) * 2.6;
    for (const [ox, oz] of [[sx, sz], [-sx, -sz], [0, 0]]) if (!blocked(px + ox, pz + oz)) { player.position.x = px + ox; player.position.z = pz + oz; break; }
    player.rotation.y = h;
  }
  rides.state.v = 0; rides.state.lean = 0;
  if (m !== 'walk') {
    const parked = rides.state.parked[m];
    if (parked && Math.hypot(parked.x - px, parked.z - pz) < 45) { player.position.set(parked.x, groundY(parked.x, parked.z), parked.z); rides.state.h = parked.h; }
    else {
      rides.state.h = player.rotation.y;
      if (!quiet && cur === 'walk') toast(m === 'car' ? 'Your car is here. W/S to drive, A/D to steer, Space to brake.' : 'Your scooter is here. W/S to ride, A/D to steer.', '', 4500);
    }
    rides.state.parked[m] = null;
    if (blocked(player.position.x, player.position.z, rides.cfg(m).r)) {
      // find room nearby (e.g. on the road) so you never start stuck in a wall
      for (let r = 2; r < 30; r += 2) { let ok = false; for (let a = 0; a < 8 && !ok; a++) { const x = px + Math.cos(a * 0.785) * r, z = pz + Math.sin(a * 0.785) * r; if (!blocked(x, z, rides.cfg(m).r)) { player.position.x = x; player.position.z = z; ok = true; } } if (ok) break; }
    }
  }
  rides.state.mode = m;
  player.visible = m !== 'car';
  setPose(player, m === 'bike' ? 'ride' : 'walk');
  for (const k of ['car', 'bike']) if (k !== m && !rides.state.parked[k]) rides.meshes[k].visible = false;
  cam.dist = CAM_DIST[m];
  walkTo = null;
  renderDriveHud();
}

// Highest roof under a point (for the jet): buildings are boxes with a known height.
function roofAt(x, z) {
  let top = -Infinity;
  for (const c of bColliders.values()) if (Math.abs(x - c.x) < c.hw + 3 && Math.abs(z - c.z) < c.hd + 3) top = Math.max(top, c.h + 4);
  return top;
}

// ---------- Sky Tour: an autopilot flight over the city's best HQs ----------
function startTour() {
  const top = [...app.city.buildings].sort((a, b) => (b.featured - a.featured) || (b.score || 0) - (a.score || 0)).slice(0, 8);
  if (!top.length) return toast('No HQs to visit yet.', '', 3000);
  const stops = top.map((b) => { const p = plotById(b.plotId); const g = buildingMeshes.get(b.id); return { x: p.x, z: p.z, y: (g ? g.userData.height : 20) + 26, bid: b.id, name: b.name, tagline: b.tagline }; });
  stops.push({ x: 0, z: 0, y: 70, name: 'Founders Square', tagline: 'The heart of the city' });
  setMode('jet', true);
  tour = { stops, i: 0, announced: -1 };
  renderDriveHud();
  toast('Sky Tour: sit back. Press any movement key to take over. Press E to land at any HQ.', '', 6000);
}
function autopilot(pos) {
  const s = tour.stops[tour.i];
  const dx = s.x - pos.x, dz = s.z - pos.z, dist = Math.hypot(dx, dz);
  if (dist < 70 && tour.announced !== tour.i) {
    tour.announced = tour.i;
    toast(s.bid ? `Now flying over ${s.name}${s.tagline ? ' · ' + s.tagline : ''}. Press E to land.` : `${s.name}`, 'good', 4500);
  }
  if (dist < 28) { tour.i++; if (tour.i >= tour.stops.length) { tour = null; renderDriveHud(); toast('Tour complete. Keep flying, or press 1 to land and walk.', 'good', 5000); return { throttle: 0, turn: 0, climb: 0 }; } }
  let d = Math.atan2(dx, dz) - jet.st.h; d = Math.atan2(Math.sin(d), Math.cos(d));
  return { throttle: dist < 120 ? -0.4 : 0.2, turn: Math.max(-1, Math.min(1, d * 1.8)), climb: Math.max(-1, Math.min(1, (s.y - pos.y) / 25)) };
}
// Coin crates: walk (or ride) up to one to collect it. Signed-out visitors get one gentle nudge a minute.
function collectCrate(bid, t) {
  if (dropBusy) return;
  if (!app.me) { if (t - dropNagAt > 60) { dropNagAt = t; toast('Sign in to collect coin crates (+15 coins each).', '', 4000); } return; }
  dropBusy = true;
  api.collectDrop(bid).then((r) => {
    takenDrops.add(bid); drops.markTaken(bid);
    try { localStorage.setItem(dropDay(), JSON.stringify([...takenDrops])); } catch {}
    if (r.reward) { burst(scene, player.position, 2); toast(`Coin crate: +${r.reward} coins`, 'good', 2500); }
    app.questDone(r); app.refreshMe();
  }).catch((e) => { if (e.code === 'own' || e.code === 'no_drop') { takenDrops.add(bid); drops.markTaken(bid); } else toast(e.message, 'bad'); })
    .finally(() => { dropBusy = false; });
}
function onRing(ev) {
  const el = $('#raceHud');
  if (ev.type === 'start') { el.hidden = false; toast('Sky Rings started! Fly through the glowing blue rings in order.', 'good', 3500); }
  else if (ev.type === 'ring') burst(scene, player.position, 1);
  else if (ev.type === 'finish') {
    el.hidden = true; burst(scene, player.position, 4);
    toast(`Finished the Sky Rings in ${(ev.ms / 1000).toFixed(1)} s${ev.pb ? ' · personal best!' : ''}`, 'good', 6000);
    if (app.me && api.race) api.race(ev.ms).then((r) => { app.questDone(r); if (r && r.rank) toast(`You are #${r.rank} on this week's Sky Rings board.`, 'good', 5000); }).catch(() => {});
  } else if (ev.type === 'timeout') { el.hidden = true; toast('Race timed out. Fly through START to try again.', '', 3500); }
}

function inputAxes() {
  let mx = 0, mz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  return { mx: mx + joy.x, mz: mz + joy.y };
}

function updatePlayer(dt) {
  const { mx, mz } = inputAxes();
  const m = mode();
  if (m === 'jet') {
    const pos = player.position;
    let input;
    const manual = mx || mz || keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyC');
    if (tour && manual) { tour = null; toast('Sky Tour stopped. You have the controls.', '', 3000); }
    if (tour) input = autopilot(pos);
    else if (isTouch && joy.id !== null) input = { throttle: 0, turn: -joy.x, climb: -joy.y };
    else input = { throttle: -mz, turn: -mx, climb: (keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyC') ? 1 : 0) };
    const v = jet.step(dt, pos, input, roofAt, groundY, LIMIT + 120);
    engine.update('jet', v, input.throttle || 0.4);
    jetMesh.position.copy(pos); jet.pose(jetMesh, clock.elapsedTime);
    player.rotation.y = jet.st.h;
    speedNow = v;
    if (clock.elapsedTime - cam.lastDrag > 1.2) {
      let d = jet.st.h + Math.PI - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      cam.yaw += d * Math.min(1, dt * 2.2);
      cam.pitch += (0.18 - jet.st.pitch * 0.4 - cam.pitch) * Math.min(1, dt * 2);
    }
    return;
  }
  if (m !== 'walk') {
    const pos = player.position;
    const thr = Math.max(-1, Math.min(1, -mz));
    const v = rides.drive(dt, pos, { throttle: thr, steer: Math.max(-1, Math.min(1, -mx)), brake: keys.has('Space') || touchBrake }, blocked);
    engine.update(m, v, thr);
    // nudge away from AI vehicles you run into
    for (const c of traffic.cars) {
      const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), min = (c.len || 4) / 2 + rides.cfg(m).r * 0.8;
      if (d < min && d > 0.01) { pos.x += (dx / d) * (min - d); pos.z += (dz / d) * (min - d); rides.state.v *= 0.5; }
    }
    pos.y += (groundY(pos.x, pos.z) - pos.y) * Math.min(1, dt * 14);
    rides.place(m, pos.x, pos.y, pos.z, rides.state.h);
    player.rotation.y = rides.state.h;
    if (m === 'bike') player.rotation.z = rides.state.lean; else player.rotation.z = 0;
    speedNow = Math.abs(v);
    // the camera swings behind you while you drive, unless you are looking around
    if (Math.abs(v) > 1.5 && clock.elapsedTime - cam.lastDrag > 1.6) {
      const want = rides.state.h + (v < -0.5 ? 0 : Math.PI);
      let d = want - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      cam.yaw += d * Math.min(1, dt * 2.4);
    }
    return;
  }
  player.rotation.z = 0;
  engine.update('walk', 0, 0);
  let dir = null;
  let ix = mx, iz = mz;
  if (ix || iz) {
    walkTo = null;
    const len = Math.hypot(ix, iz); ix /= Math.max(1, len); iz /= Math.max(1, len);
    // Camera-relative: "up" walks away from the camera.
    const sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw);
    dir = new THREE.Vector3(ix * cos + iz * sin, 0, -ix * sin + iz * cos);
    dir.multiplyScalar(Math.min(1, len));
  } else if (walkTo) {
    const dx = walkTo.x - player.position.x, dz = walkTo.z - player.position.z, dd = Math.hypot(dx, dz);
    if (dd < 0.8) walkTo = null; else dir = new THREE.Vector3(dx / dd, 0, dz / dd);
  }
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || (walkTo && Math.hypot(walkTo.x - player.position.x, walkTo.z - player.position.z) > 25);
  const speed = run ? 9.5 : 5.2;
  if (dir && dir.lengthSq() > 0.0001) {
    const step = dir.clone().multiplyScalar(speed * dt);
    const nx = player.position.x + step.x, nz = player.position.z + step.z;
    let moved = false;
    if (!blocked(nx, player.position.z)) { player.position.x = nx; moved = true; }
    if (!blocked(player.position.x, nz)) { player.position.z = nz; moved = true; }
    if (!moved && walkTo) walkTo = null;
    const target = Math.atan2(dir.x, dir.z);
    let d = target - player.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    player.rotation.y += d * Math.min(1, dt * 12);
    speedNow = speed * dir.length();
  } else speedNow = 0;
  player.position.y += (groundY(player.position.x, player.position.z) - player.position.y) * Math.min(1, dt * 18);
  animateAvatar(player, speedNow, dt);
}

let shotCam = null; // debug: a fixed camera for screenshots (window.__bc.shotCam)
let camSpeed = 0;     // 0..1, smoothed speed for the chase camera
let touchBrake = false;
function updateCamera(dt) {
  if (shotCam) { camera.position.set(...shotCam.p); camera.lookAt(...shotCam.t); return; }
  const t = player.position;
  const lookH = mode() === 'car' ? 1.6 : mode() === 'jet' ? 2.5 : 1.5;
  // at speed the chase camera pulls back a little and the view widens, so you see what is coming
  const riding = mode() === 'car' || mode() === 'bike';
  const fast = riding ? Math.min(1, Math.abs(speedNow) / 30) : 0;
  camSpeed += (fast - camSpeed) * Math.min(1, dt * 2);
  const fov = 55 + camSpeed * 10;
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const off = new THREE.Vector3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(cam.dist + camSpeed * 4);
  const want = new THREE.Vector3(t.x + off.x, Math.max(t.y + 0.8, t.y + lookH + off.y), t.z + off.z);
  // Keep the camera out of buildings: walk from the player toward the camera and stop before a wall.
  const from = new THREE.Vector3(t.x, t.y + lookH, t.z);
  for (let k = 1; k <= 24; k++) {
    const q = from.clone().lerp(want, k / 24);
    let inside = false;
    for (const c of bColliders.values()) if (q.y < c.h && Math.abs(q.x - c.x) < c.hw + 0.6 && Math.abs(q.z - c.z) < c.hd + 0.6) { inside = true; break; }
    if (inside) { want.copy(from.lerp(want, Math.max(0.1, (k - 1.5) / 24))); break; }
  }
  camera.position.lerp(want, reduced ? 1 : Math.min(1, dt * (mode() === 'walk' ? 9 : 6)));
  camera.lookAt(t.x, t.y + lookH, t.z);
}

// ---------- Proximity prompt and district tracking ----------
function updateNearest() {
  let best = null, bd = 1e9;
  const px = player.position.x, pz = player.position.z;
  if (mode() === 'jet') {
    if (player.position.y < 180) for (const b of app.city.buildings) {
      const p = plotById(b.plotId); if (!p) continue;
      const dist = Math.hypot(p.x - px, p.z - pz);
      if (dist < 55 && dist < bd) { bd = dist; best = { type: 'land', id: b.id, label: `Land at ${b.name}` }; }
    }
    const key = best ? best.id : '';
    if (key !== (nearest ? nearest.id : '')) { nearest = best; const el = $('#prompt'); if (best) { el.innerHTML = `<kbd>E</kbd> ${h(best.label)}`; el.hidden = false; } else el.hidden = true; }
    return;
  }
  for (const b of app.city.buildings) {
    const d = doorOf(b.id); if (!d) continue;
    const dist = Math.hypot(d.x - px, d.z - pz);
    if (dist < (mode() === 'walk' ? 7 : 11) && dist < bd) { bd = dist; best = { type: 'building', id: b.id, label: `Enter ${b.name}` }; }
  }
  for (const a of world.anchors) {
    const dist = Math.hypot(a.door.x - px, a.door.z - pz);
    if (dist < (mode() === 'walk' ? 8 : 12) && dist < bd) { bd = dist; best = { type: 'building', id: a.id, label: `Enter ${a.def.name} HQ` }; }
  }
  for (const L of LANDMARKS) {
    const dist = Math.hypot(L.x - px, L.z - pz) - L.r;
    if (dist < 7 && dist < bd) { bd = dist; best = { type: 'landmark', id: L.id, label: L.name }; }
  }
  for (const [pid] of plotMarkers) {
    const p = plotById(pid); const dist = Math.min(Math.hypot(p.x - px, p.z - pz) - 8, Math.hypot(p.x - px, p.z + p.facing * (CITY.PLOT / 2) - pz));
    if (dist < 8 && dist < bd) { bd = dist; best = { type: 'plot', id: pid, label: p.tier === 'prime' ? 'View prime plot' : 'Claim this plot' }; }
  }
  const key = best ? best.type + best.id + best.label : '';
  if (key !== (nearest ? nearest.type + nearest.id + nearest.label : '')) {
    nearest = best;
    const el = $('#prompt');
    if (best) { el.innerHTML = `<kbd>E</kbd> ${h(best.label)}`; el.hidden = false; } else el.hidden = true;
  }
  // Where you are: a district, an anchor HQ, the park, a ring neighbourhood or the waterfront
  const area = areaAt(px, pz);
  if (area.id !== currentDistrict) {
    const prevDistrict = DISTRICTS[currentDistrict] ? currentDistrict : null;
    currentDistrict = area.id;
    $('#where').textContent = area.name;
    $('#where').style.setProperty('--c', area.color || '#111');
    if (area.district && area.district !== prevDistrict && app.me) api.district(area.district).then(app.questDone).catch(() => {});
  }
}

function interact(t) {
  if (!t) return;
  if (t.type === 'building') enterBuilding(t.id);
  else if (t.type === 'land') { setMode('walk', true); teleportToBuilding(t.id, true); toast('Landed at the door.', 'good', 2500); }
  else if (t.type === 'plot') P.showPlot(app, t.id);
  else if (t.type === 'billboard') P.showBillboard(app, t.id);
  else if (t.type === 'landmark') {
    const L = LANDMARKS.find((x) => x.id === t.id);
    if (app.me) api.landmark(L.id).then(app.questDone).catch(() => {});
    ({ directory: P.showDirectory, pitch: P.showPitch, market: P.showMarket, ledger: P.showLedger, metro: P.showMetro })[L.panel](app);
  }
}

// ---------- Interiors ----------
async function enterBuilding(bid) {
  if (mode() !== 'walk') setMode('walk', true);
  let b;
  const anchor = String(bid).startsWith('anchor:');
  if (anchor) b = anchorSummary(bid);
  else try { b = await api.building(bid); } catch (e) { return toast(e.message, 'bad'); }
  if (!b) return;
  closePanel();
  interior = { b, floor: 1, view: buildInterior(b, 1, interiorOpts()) };
  resize();
  $('#interiorHud').hidden = false; $('#prompt').hidden = true; $('#minimap').hidden = true; $('#mapBtn').hidden = true; $('#questMini').hidden = true; $('#joy').hidden = !isTouch; $('#drive').hidden = true;
  nearest = null;
  renderInteriorHud();
  if (anchor) {
    if (app.me) api.landmark(bid).then(app.questDone).catch(() => {});
    toast(`Welcome to ${b.name}. Take the lift to see what they offer, floor by floor.`, '', 4000);
    if (location.hash !== '#b-' + bid) history.replaceState(null, '', '#b-' + bid);
    return;
  }
  api.visit(bid).then((r) => {
    app.questDone(r);
    // Walking in is what unlocks a City Deal, so do it right away instead of making people hunt for a button.
    if (b.deal && !b.deal.code && !b.isOwner) {
      if (!app.me) return toast(`${b.deal.free ? 'Free deal' : 'Deal'} here: ${b.deal.title}. Sign in to unlock it at the totem by the door.`, '', 5000);
      api.claimDeal(bid).then((c) => {
        app.questDone(c);
        if (interior && interior.b.id === bid) interior.b.deal.code = c.code;
        toast(`Deal unlocked: ${b.deal.title} · code ${c.code}`, 'good', 6000);
      }).catch(() => {});
    }
  }).catch(() => {});
  if (location.hash !== '#b-' + bid) history.replaceState(null, '', '#b-' + bid);
}
function interiorOpts() {
  return { renderer, night: env.state.night, quality: env.quality, avatar: { body: '#' + player.userData.bodyMat.color.getHexString(), head: '#' + player.userData.skin.color.getHexString() } };
}
function setFloor(n) {
  interior.view.dispose();
  interior.floor = n; interior.view = buildInterior(interior.b, n, interiorOpts()); resize(); renderInteriorHud();
  if (n > 1) toast(`Floor ${n}`, '', 1500);
}
function exitInterior() {
  if (!interior) return;
  const bid = interior.b.id;
  interior.view.dispose(); interior = null;
  $('#interiorHud').hidden = true; $('#minimap').hidden = false; $('#mapBtn').hidden = false; $('#questMini').hidden = false; $('#joy').hidden = !isTouch; $('#drive').hidden = false; $('#prompt').hidden = true; nearest = null;
  closePanel();
  const d = doorOf(bid); if (d) teleport(d.x, d.z, d.yaw);
  history.replaceState(null, '', location.pathname + location.search);
  resize();
}
async function refreshInterior() {
  if (!interior || interior.b.anchor) return;
  interior.b = await api.building(interior.b.id);
  setFloor(interior.floor);
}
function renderInteriorHud() {
  const b = interior.b;
  $('#interiorHud').innerHTML = `
    <div class="ihead"><b>${h(b.name)}</b><span>${h(b.tagline || '')}</span></div>
    <div class="floors" role="group" aria-label="Floors">${Array.from({ length: b.floors }, (_, k) => k + 1).reverse().map((f) => `<button class="${f === interior.floor ? 'on' : ''}" data-floor="${f}" aria-label="Floor ${f}">${f}</button>`).join('')}</div>
    <div class="iact">
      ${b.isOwner ? '<button class="btn primary" id="iEdit">Edit HQ</button>' : ''}
      <button class="btn" id="iShare">Share</button>
      <button class="btn" id="iPhoto" title="Take a photo (P)">Photo</button>
      <button class="btn" id="iExit">Exit to street</button>
    </div>
    <p class="ihint">${isTouch ? 'Joystick to walk, drag to look. Tap products, screens and kiosks.' : 'WASD to walk, drag to look, E to use what is in front of you. Click products to view and buy.'}</p>`;
  $$('[data-floor]').forEach((x) => x.onclick = () => setFloor(+x.dataset.floor));
  $('#iExit').onclick = exitInterior;
  $('#iShare').onclick = () => P.shareModal(app, b);
  $('#iPhoto').onclick = takePhoto;
  $('#iEdit')?.addEventListener('click', () => P.showEditor(app, b.id));
}
function interiorPick(pick) {
  const b = interior.b;
  const again = () => refreshInterior().then(() => interiorPick(pick));
  if (b.anchor) {
    if (pick.type === 'product') return P.showService(app, b, pick.id);
    if (pick.type === 'exit') return exitInterior();
    if (pick.type === 'elevator') return showElevator();
    if (pick.type === 'board' || pick.type === 'story') return P.showAnchor(app, b.anchor);
    return toast(`${b.name} is an anchor company on HQ Row.`, '', 2500);
  }
  if (pick.type === 'product') P.showProduct(app, b, pick.id);
  else if (pick.type === 'board') P.showText(b.board.headline || b.name, [b.board.announcement, ...(b.board.metrics || []).map((m) => `${m.label}: ${m.value}`), b.tagline].filter(Boolean).join('\n'));
  else if (pick.type === 'story') P.showText(`The story of ${b.name}`, b.story || 'Not written yet.');
  else if (pick.type === 'jobs') P.showJobs(app, b);
  else if (pick.type === 'guestbook') P.showGuestbook(app, b, again);
  else if (pick.type === 'perk') P.showPerk(app, b, again);
  else if (pick.type === 'deal') P.showDeal(app, b, again);
  else if (pick.type === 'dataroom') P.showDataRoom(app, b);
  else if (pick.type === 'website') P.showWebsite(app, b);
  else if (pick.type === 'exit') exitInterior();
  else if (pick.type === 'elevator') showElevator();
}
function showElevator() {
  const b = interior.b;
  if (b.floors < 2) return toast(b.isOwner ? 'Your HQ has 1 floor. Open Edit HQ to add floors (floors 1 and 2 are free).' : 'This HQ has one floor for now.', '', 4000);
  P.showElevator(app, b, interior.floor, (n) => { closePanel(); setFloor(n); });
}
function updateInteriorPrompt() {
  const n = interior.view.nearest;
  const key = n ? n.label : '';
  if (key !== interiorPromptKey) {
    interiorPromptKey = key;
    const el = $('#prompt');
    if (n) { el.innerHTML = `<kbd>E</kbd> ${h(n.label)}`; el.hidden = false; } else el.hidden = true;
  }
}
let interiorPromptKey = '';

// ---------- Input ----------
const isTouch = matchMedia('(pointer: coarse)').matches;
const joy = { x: 0, y: 0, id: null };
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let drag = null;
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -KERB);

function pickAt(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  if (interior) {
    raycaster.setFromCamera(ndc, interior.view.camera);
    const hit = raycaster.intersectObjects(interior.view.picks, false)[0];
    if (hit) return { pick: hit.object.userData.pick };
    const fl = raycaster.intersectObject(interior.view.floorMesh, false)[0];
    return fl ? { point: fl.point } : null;
  }
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(pickables, false)[0];
  if (hit) return { pick: hit.object.userData.pick, point: hit.point };
  const p = new THREE.Vector3();
  return raycaster.ray.intersectPlane(ground, p) ? { point: p } : null;
}

const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (e) => {
  if (isTouch && e.clientX < innerWidth * 0.4 && e.clientY > innerHeight * 0.5) return; // joystick zone
  drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId, moved: 0 };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (interior) { interior.view.look(-dx * 0.006, dy * 0.004); cam.lastDrag = clock.elapsedTime; }
    else { cam.yaw -= dx * 0.006; cam.pitch = Math.max(0.04, Math.min(1.3, cam.pitch + dy * 0.004)); cam.lastDrag = clock.elapsedTime; }
    return;
  }
  if (!isTouch) {
    const hit = pickAt(e.clientX, e.clientY);
    const p = hit && hit.pick;
    canvas.style.cursor = p ? 'pointer' : 'default';
    const tip = $('#hover');
    if (p && !interior && p.type === 'building') {
      const b = app.city.buildings.find((x) => x.id === p.id);
      if (b) { tip.textContent = b.name + (b.tagline ? ' · ' + b.tagline : ''); tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 14 + 'px'; tip.hidden = false; return; }
    }
    tip.hidden = true;
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const click = drag.moved < 8; drag = null;
  if (!click) return;
  const hit = pickAt(e.clientX, e.clientY);
  if (!hit) return;
  if (interior) { if (hit.pick) interiorPick(hit.pick); else if (hit.point) interior.view.walkTo(hit.point); return; }
  if (hit.pick) {
    if (hit.pick.type === 'building') P.showBuildingCard(app, hit.pick.id);
    else if (hit.pick.type === 'anchor') P.showAnchor(app, hit.pick.id);
    else interact(hit.pick);
  } else if (hit.point && mode() === 'walk') walkTo = { x: hit.point.x, z: hit.point.z };
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (interior) interior.view.zoom(-e.deltaY * 0.02 * 2);
  else cam.dist = Math.max(3.5, Math.min(120, cam.dist * (1 + e.deltaY * 0.001)));
}, { passive: false });

addEventListener('keydown', (e) => {
  if (cityMap.open) { // the map takes the keyboard while it is open
    if (e.code === 'Escape' || (e.code === 'KeyM' && !e.target.closest('input'))) { e.preventDefault(); cityMap.hide(); }
    return;
  }
  if (e.target.closest('input,textarea,select,[contenteditable]')) return;
  if (e.code === 'Escape') { if (!$('#modal').hidden) return; if (panelOpen()) closePanel(); else if (interior) exitInterior(); return; }
  if (e.code === 'KeyP') { takePhoto(); return; }
  if (interior) {
    if ((e.code === 'KeyE' || e.code === 'Enter') && interior.view.nearest) { e.preventDefault(); interiorPick(interior.view.nearest.pick); return; }
    if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); }
    return;
  }
  if (e.code === 'KeyE' || e.code === 'Enter') { if (nearest) { e.preventDefault(); interact(nearest); } return; }
  if (e.code === 'KeyQ') cam.yaw += 0.3;
  if (e.code === 'KeyR') cam.yaw -= 0.3;
  if (e.code === 'KeyM') { if (cityMap.open) cityMap.hide(); else cityMap.show(); }
  if (e.code === 'Slash') { e.preventDefault(); P.showDirectory(app); }
  if (e.code === 'KeyV') setMode({ walk: 'bike', bike: 'car', car: 'jet', jet: 'walk' }[mode()]);
  if (e.code === 'Digit1') setMode('walk');
  if (e.code === 'Digit2') setMode('bike');
  if (e.code === 'Digit3') setMode('car');
  if (e.code === 'Digit4') setMode('jet');
  if (e.code === 'KeyN') toggleTime();
  if (e.key === '?' || e.code === 'KeyH') P.showControls(app, mode(), isTouch);
  if (/^(Key[WASDC]|Arrow|Shift|Space)/.test(e.code)) { keys.add(e.code); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
$('#prompt').addEventListener('click', () => { if (interior) { if (interior.view.nearest) interiorPick(interior.view.nearest.pick); } else interact(nearest); });

// Touch joystick
const joyEl = $('#joy');
joyEl.hidden = !isTouch;
joyEl.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); moveJoy(e); });
joyEl.addEventListener('pointermove', (e) => { if (joy.id === e.pointerId) moveJoy(e); });
const endJoy = () => { joy.id = null; joy.x = joy.y = 0; $('#joyKnob').style.transform = ''; };
joyEl.addEventListener('pointerup', endJoy); joyEl.addEventListener('pointercancel', endJoy);
function moveJoy(e) {
  const r = joyEl.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
  const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
  joy.x = dx; joy.y = dy; $('#joyKnob').style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
}

// ---------- Drive HUD: walk / scooter / car, speed, time of day, graphics ----------
let nightView = false;
function toggleTime() { nightView = !nightView; env.setTime(nightView ? 'night' : 'day'); renderDriveHud(); }
function renderDriveHud() {
  const el = $('#drive'); if (!el) return;
  const m = mode();
  el.innerHTML = `
    <div class="modes" role="group" aria-label="How to move">
      ${[['walk', 'Walk', '1'], ['bike', 'Scooter', '2'], ['car', 'Car', '3'], ['jet', 'Jet', '4']].map(([k, l, n]) => `<button class="${m === k ? 'on' : ''}" data-mode="${k}" title="${l} (${n} or V)">${l}</button>`).join('')}
    </div>
    <div class="speedo" ${m === 'walk' ? 'hidden' : ''}><b id="gear" class="gear">${m === 'jet' ? '' : 'D'}</b><b id="kmh">0</b><span>km/h</span>${m === 'jet' ? '<b id="alt" class="alt">0</b><span>m up</span>' : ''}</div>
    <div class="tools">
      <button data-t="tour" title="A guided flight over the best HQs" class="${tour ? 'on' : ''}">${tour ? 'Stop tour' : 'Sky tour'}</button>
      <button data-t="time" title="Day / night (N)">${nightView ? 'Day' : 'Night'}</button>
      <button data-t="gfx" title="Graphics quality">${env.quality === 'high' ? 'HD' : 'Fast'}</button>
      <button data-t="sound" title="Engine sound" aria-pressed="${engine.on}">${engine.on ? 'Sound on' : 'Sound off'}</button>
      <button data-t="photo" title="Take a photo (P)">Photo</button>
      <button data-t="help" title="Controls (?)">? Help</button>
    </div>`;
  $$('[data-mode]', el).forEach((b) => b.onclick = () => setMode(b.dataset.mode));
  el.querySelector('[data-t="time"]').onclick = toggleTime;
  el.querySelector('[data-t="sound"]').onclick = () => { engine.toggle(); if (mode() !== 'walk') engine.wake(); renderDriveHud(); };
  el.querySelector('[data-t="help"]').onclick = () => P.showControls(app, mode(), isTouch);
  el.querySelector('[data-t="photo"]').onclick = takePhoto;
  // a brake button for phones; it lives outside #drive, whose backdrop blur would trap a fixed element
  let bb = $('#brakeBtn');
  if (!bb && isTouch) {
    bb = document.createElement('button'); bb.id = 'brakeBtn'; bb.className = 'brakeBtn'; bb.textContent = 'Brake'; bb.setAttribute('aria-label', 'Brake');
    bb.onpointerdown = (e) => { e.preventDefault(); touchBrake = true; };
    bb.onpointerup = bb.onpointerleave = bb.onpointercancel = () => { touchBrake = false; };
    document.body.appendChild(bb);
  }
  if (bb) { bb.hidden = !(m === 'car' || m === 'bike'); if (bb.hidden) touchBrake = false; }
  el.querySelector('[data-t="tour"]').onclick = () => (tour ? (tour = null, renderDriveHud()) : startTour());
  el.querySelector('[data-t="gfx"]').onclick = () => {
    const q = env.quality === 'high' ? 'low' : 'high'; env.setQuality(q); resize();
    try { localStorage.setItem('bc.quality', q); } catch {}
    renderDriveHud();
  };
}

// ---------- HUD ----------
function renderHud() {
  const u = app.me && app.me.user;
  $('#wallet').innerHTML = u ? `<button class="pill" id="coinBtn" title="Coins and quests"><b>${u.coins}</b> coins</button><button class="pill" id="streakBtn" title="Daily streak"><b>${u.streak.count}</b> day streak</button>` : '';
  $('#account').textContent = u ? u.name : 'Sign in';
  $('#coinBtn')?.addEventListener('click', () => P.showQuests(app));
  $('#streakBtn')?.addEventListener('click', () => P.showQuests(app));
  if (u && u.avatar) setAvatarColors(player, u.avatar);
  renderQuestMini();
  const mine = app.myBuildings()[0];
  $('#myHq').textContent = mine ? 'My HQ' : 'Claim a free plot';
  $('#plotsLeft').textContent = `${app.city.counts.available} plots open`;
}
async function renderQuestMini() {
  const el = $('#questMini');
  if (!app.me) { el.innerHTML = '<button class="qm" id="qmIn"><b>Earn coins while you explore</b><span>Sign in to track quests</span></button>'; $('#qmIn').onclick = () => P.signIn(app); return; }
  const qs = await api.quests();
  const q = qs.find((x) => !x.done) || null;
  // Goal-gradient: the closest unfinished quest is always on screen with its progress bar.
  const doneN = qs.filter((x) => x.done).length;
  el.innerHTML = q ? `<button class="qm" id="qmGo"><b>${h(q.label)}</b><span class="meter"><i style="width:${Math.round((q.progress / q.target) * 100)}%"></i></span><span>${q.progress}/${q.target} · +${q.coins} coins · ${doneN}/${qs.length} done</span></button>`
    : '<button class="qm" id="qmGo"><b>All quests done today</b><span>New quests at 05:30 IST. Spend coins on perks.</span></button>';
  $('#qmGo').onclick = () => P.showQuests(app);
}

$('#account').onclick = () => P.showAccount(app);
$('#brand').onclick = () => app.metro('P');
$('#panelClose').onclick = closePanel;
$('#myHq').onclick = async () => {
  if (!app.me && !(await P.signIn(app, 'Sign in to claim your free plot'))) return;
  const mine = app.myBuildings()[0];
  if (mine) return P.showEditor(app, mine.id);
  claimNearest();
};
$$('[data-nav]').forEach((b) => b.onclick = () => ({ directory: P.showDirectory, metro: P.showMetro, quests: P.showQuests, skyline: P.showSkyline, market: P.showMarket, pitch: P.showPitch, ledger: P.showLedger, deals: P.showDeals, jobs: P.showJobsBoard, passport: P.showPassport })[b.dataset.nav](app));

function claimNearest() {
  const px = player.position.x, pz = player.position.z;
  const free = plots.filter((p) => !app.city.plots[p.id] && p.tier === 'standard').sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz))[0];
  if (!free) return toast('All standard plots are taken. Prime plots are still available.', 'bad');
  teleport(free.x, free.z + free.facing * (CITY.PLOT / 2 + 3), free.facing > 0 ? 0 : Math.PI);
  P.showPlot(app, free.id);
}

// ---------- Minimap ----------
const mm = $('#minimap');
const cityMap = createCityMap({
  app, world, plots, drops,
  getPlayer: () => ({ x: player.position.x, z: player.position.z, yaw: player.rotation.y }),
  travel: (x, z, yaw) => { if (interior) exitInterior(); if (mode() === 'jet') setMode('walk', true); teleport(x, z, yaw); },
  goPlot: (pid) => app.goPlot(pid, true),
  showPlot: (pid) => P.showPlot(app, pid),
  showHq: (bid) => P.showBuildingCard(app, bid),
  showAnchor: (id) => P.showAnchor(app, id),
});
function drawMinimap() { cityMap.drawMini(mm); if (cityMap.open) cityMap.tick(); }
mm.addEventListener('click', () => cityMap.show());
mm.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cityMap.show(); } });
$('#mapBtn').onclick = () => cityMap.show();

// ---------- Day and night ----------
function updateDay(dt) {
  const st = env.update(dt, player.position);
  setNight(st.night);
  setGlowLevel(st.night);
  rides.spot.intensity = st.night * 60;
  setVehicleNight(st.night);
  return st.night;
}

// ---------- Multiplayer (live server only) ----------
const others = new Map();
function connectLive() {
  if (api.mode !== 'server') return;
  let ws;
  try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); } catch { return; }
  ws.onmessage = (m) => {
    let d; try { d = JSON.parse(m.data); } catch { return; }
    if (d.t === 'state') {
      $('#live').textContent = `${d.count} in the city now`; $('#live').hidden = false;
      const seen = new Set();
      for (const p of d.players) {
        seen.add(p.id);
        let o = others.get(p.id);
        if (!o) { o = makeAvatar({ ...p.avatar, name: p.name }); scene.add(o); others.set(p.id, o); o.userData.target = new THREE.Vector3(p.x, groundY(p.x, p.z), p.z); o.position.copy(o.userData.target); }
        o.userData.target.set(p.x, p.m === 'jet' ? Math.max(groundY(p.x, p.z), p.y || 0) : groundY(p.x, p.z), p.z); o.userData.rot = p.r; o.visible = !p.inside;
        setPose(o, p.m === 'jet' ? 'fly' : p.m === 'bike' ? 'ride' : 'walk');
      }
      for (const [id, o] of others) if (!seen.has(id)) { scene.remove(o); others.delete(id); }
    }
  };
  ws.onclose = () => { setTimeout(connectLive, 4000); };
  setInterval(() => {
    if (ws.readyState !== 1) return;
    ws.send(JSON.stringify({ t: 'pos', x: Math.round(player.position.x * 10) / 10, z: Math.round(player.position.z * 10) / 10, y: mode() === 'jet' ? Math.round(player.position.y) : 0, r: Math.round(player.rotation.y * 100) / 100, inside: !!interior, m: mode() }));
  }, 150);
}
function updateOthers(dt) {
  for (const o of others.values()) {
    const before = o.position.clone();
    o.position.lerp(o.userData.target, Math.min(1, dt * 8));
    o.rotation.y = o.userData.rot || 0;
    animateAvatar(o, before.distanceTo(o.position) / Math.max(dt, 0.001), dt);
  }
}

// ---------- Loop ----------
function resize() {
  const w = stage.clientWidth, hgt = stage.clientHeight;
  renderer.setSize(w, hgt, false);
  env.resize();
  const c = interior ? interior.view.camera : camera;
  c.aspect = w / hgt; c.updateProjectionMatrix();
}
addEventListener('resize', resize);

const clock = new THREE.Clock();
let mmTimer = 0, nearTimer = 0, hudTimer = 0;
const obstacles = [{ x: 0, z: 0, r: 1 }];
const tmp = new THREE.Vector3();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;
  if (interior) {
    if (!$('#modal').hidden || (document.activeElement && document.activeElement.closest('input,textarea,select'))) keys.clear();
    const ax = inputAxes();
    interior.view.update(dt, t, { mx: ax.mx, mz: ax.mz, run: keys.has('ShiftLeft') || keys.has('ShiftRight'), dragging: !!drag || t - cam.lastDrag < 1.2 });
    if ((nearTimer += dt) > 0.12) { nearTimer = 0; updateInteriorPrompt(); }
    renderer.toneMappingExposure = 1.0;
    renderer.render(interior.view.scene, interior.view.camera);
  } else {
    if (!$('#modal').hidden || (document.activeElement && document.activeElement.closest('input,textarea,select'))) keys.clear();
    updatePlayer(dt);
    updateCamera(dt);
    const night = updateDay(dt);
    world.update(dt, t, night);
    obstacles[0].x = mode() === 'jet' ? 1e6 : player.position.x; obstacles[0].z = player.position.z; obstacles[0].r = mode() === 'car' ? 1.8 : 0.8;
    traffic.update(dt, t, obstacles);
    crowd.update(dt);
    skyLife.update(dt, t, env.state.night);
    screens.update(t); // each channel redraws only while it moves, at most 30 times a second
    if ((hudTimer += dt) > 0.15 && mode() !== 'walk') {
      hudTimer = 0; const k = $('#kmh'); if (k) k.textContent = Math.round(Math.abs(mode() === 'jet' ? speedNow : rides.state.v) * 3.6);
      const gr = $('#gear'); if (gr && mode() !== 'jet') gr.textContent = rides.state.v < -0.3 ? 'R' : Math.abs(rides.state.v) < 0.3 ? 'N' : 'D';
      const a = $('#alt'); if (a) a.textContent = Math.round(player.position.y);
      if (rings.race.on) $('#raceHud').innerHTML = `<b>Sky Rings</b> ring ${rings.race.next}/${rings.course.length} · ${(t - rings.race.t0).toFixed(1)} s${rings.race.best ? ` · best ${(rings.race.best / 1000).toFixed(1)} s` : ''}`;
    }
    const ev = rings.update(t, player.position, mode() === 'jet');
    if (ev) onRing(ev);
    const crate = drops.update(dt, t, mode() === 'jet' ? null : player.position, mode() === 'car' ? 4 : 2.6);
    if (crate) collectCrate(crate, t);
    updateOthers(dt);
    updateFx(dt);
    for (const g of buildingMeshes.values()) {
      const u = g.userData;
      const dist = tmp.copy(g.position).distanceTo(camera.position);
      u.label.material.opacity = Math.max(0, Math.min(1, (170 - dist) / 60));
      for (const a of u.anim) { if (a.spin) a.o.rotation.y += a.spin * dt; a.o.position.y = a.base + Math.sin(t * 2) * a.amp; }
    }
    const pulse = 1 + Math.sin(t * 3) * 0.25;
    const bandY = (t * 2.2) % 15.5;
    // The hologram shows on one plot at a time: the nearest open plot, when you are near the ground
    // and 30 to 75 m away (never from inside it). All the others are just the painted lawn.
    let holoPlot = null, holoD = 75;
    for (const m of plotMarkers.values()) {
      m.userData.ring.scale.set(pulse, pulse, 1);
      const hd = Math.hypot(m.position.x - camera.position.x, m.position.z - camera.position.z);
      if (hd < holoD) { holoD = hd; holoPlot = m; }
      m.userData.holo.visible = false;
    }
    if (holoPlot && holoD > 30 && camera.position.y < 40) { holoPlot.userData.holo.visible = true; holoPlot.userData.band.position.y = bandY; }
    if ((nearTimer += dt) > 0.12) { nearTimer = 0; updateNearest(); }
    if ((mmTimer += dt) > 0.2) { mmTimer = 0; drawMinimap(); }
    env.render();
  }
  requestAnimationFrame(frame);
}

// ---------- Routing (#b-<id> opens an HQ, #ref-<code> carries an invite) ----------
let arrived = false;
// ---------- Photo mode and "meet me here" links ----------
// A picture of what you see, with a caption strip, to save or share; and a link that drops a friend on this exact spot.
function spotUrl() {
  const p = player.position;
  return location.href.split('#')[0] + `#at-${Math.round(p.x)}_${Math.round(p.z)}_${Math.round(((cam.yaw * 180) / Math.PI) % 360)}`;
}
function placeName() {
  if (interior) return `Inside ${interior.b.name}${interior.floor > 1 ? ', floor ' + interior.floor : ''}`;
  return areaAt(player.position.x, player.position.z).name;
}
function snapPhoto() {
  if (interior) renderer.render(interior.view.scene, interior.view.camera); else env.render();
  const src = renderer.domElement, w = src.width, h0 = src.height;
  const bar = Math.round(h0 * 0.09);
  const c = document.createElement('canvas'); c.width = w; c.height = h0 + bar;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.fillStyle = '#0f1115'; g.fillRect(0, h0, w, bar);
  g.fillStyle = '#b9f5d0'; g.fillRect(0, h0, w, Math.max(2, bar * 0.05));
  g.textBaseline = 'middle'; g.fillStyle = '#fff';
  g.font = `800 ${Math.round(bar * 0.38)}px "Space Grotesk", Inter, sans-serif`;
  g.fillText('Business City', bar * 0.4, h0 + bar / 2);
  const bw = g.measureText('Business City').width;
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = `500 ${Math.round(bar * 0.3)}px Inter, sans-serif`;
  g.fillText(placeName(), bar * 0.4 + bw + bar * 0.5, h0 + bar / 2);
  g.textAlign = 'right';
  g.fillText(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), w - bar * 0.4, h0 + bar / 2);
  return c;
}
function takePhoto() {
  const c = snapPhoto();
  P.showPhoto(app, c, interior ? app.shareUrl(interior.b.id) : spotUrl(), placeName());
}

function route() {
  const hsh = location.hash.slice(1);
  if (hsh.startsWith('at-')) {
    const [x, z, yaw] = hsh.slice(3).split('_').map(Number);
    if (Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) <= LIMIT && Math.abs(z) <= LIMIT) {
      $('#intro').hidden = true; if (interior) exitInterior();
      teleport(x, z, Number.isFinite(yaw) ? (yaw * Math.PI) / 180 : undefined);
      toast(`A friend sent you here: ${areaAt(x, z).name}.`, '', 4500);
    }
    return;
  }
  if (hsh.startsWith('ref-')) { app.refFromUrl = hsh.slice(4); return; }
  if (hsh.startsWith('b-anchor:')) {
    const bid = hsh.slice(2);
    if (world.anchors.some((a) => a.id === bid)) { $('#intro').hidden = true; teleportToBuilding(bid, false); enterBuilding(bid); }
    return;
  }
  if (hsh.startsWith('b-')) {
    const bid = hsh.slice(2);
    if (app.city.buildings.some((b) => b.id === bid)) {
      $('#intro').hidden = true; teleportToBuilding(bid, false); enterBuilding(bid);
      // Crowd Pullers: credit the HQ whose link brought this person in (once per browser session).
      if (!arrived) {
        arrived = true;
        let seen = false; try { seen = sessionStorage.getItem('bc.via') === bid; sessionStorage.setItem('bc.via', bid); } catch {}
        if (!app.me) app.viaFromUrl = bid;
        if (!seen) api.arrival(bid).catch(() => {});
      }
    }
  }
}
addEventListener('hashchange', route);
if (app.inViewer) window.claude.use('downloads').then((d) => { app.downloads = d; }).catch(() => {});

// ---------- Intro ----------
function intro() {
  const el = $('#intro');
  let seen = false; try { seen = !!localStorage.getItem('bc.introSeen'); } catch {}
  $('#introCount').textContent = `${app.city.counts.available} of ${app.city.counts.total} plots are open`;
  if (seen || location.hash.startsWith('#b-')) { el.hidden = true; return; }
  const done = () => { el.hidden = true; try { localStorage.setItem('bc.introSeen', '1'); } catch {} };
  $('#introExplore').onclick = () => { done(); toast(isTouch ? 'Use the joystick to move. Tap Scooter or Car to ride. Tap a building to see it.' : 'Walk with WASD or click the ground. Press V (or 2 / 3) to ride a scooter or drive a car. Drag to look around. Press E at a door.', '', 7000); };
  $('#introClaim').onclick = async () => { done(); if (!app.me && !(await P.signIn(app, 'Sign in to claim your free plot'))) return; if (app.myBuildings()[0]) return P.showEditor(app, app.myBuildings()[0].id); claimNearest(); };
}

// ---------- Boot ----------
(async function boot() {
  resize();
  renderDriveHud();
  if (api.mode === 'local') $('#demoBar').hidden = false;
  route();
  try {
    app.city = await api.city();
    syncWorld();
    const me = await app.refreshMe();
    if (me && me.checkin && me.checkin.reward) toast(`Day ${me.checkin.streak} streak: +${me.checkin.reward} coins${me.checkin.usedFreeze ? ' (a streak freeze saved your streak)' : ''}`, 'good', 5000);
  } catch (e) { toast('Could not load the city: ' + e.message, 'bad', 8000); }
  intro();
  route();
  connectLive();
  $('#loading').remove();
  frame();
})();
