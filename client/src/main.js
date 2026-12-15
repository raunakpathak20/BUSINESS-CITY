// Business City: client entry. Owns the 3D world, the player, the camera and the glue to the UI.
import * as THREE from 'three';
import { CITY, CITY_HQ, DISTRICT_MAP, DISTRICTS, LANDMARKS, BILLBOARD_SPOTS, generatePlots, plotById, blockCenter, WORLD_HALF, areaAt, PHASES, COURSES, cosmeticById } from '../../shared/config.js';
import { buildCity, colliders, pickables, makePlotMarker, setBillboard, groundY, KERB, roads } from './world/city.js';
import { makeBuilding, disposeBuilding, setNight } from './world/buildings.js';
import { makeAvatar, animateAvatar, setAvatarColors, setPose } from './world/avatar.js';
import { surfacesReady } from './world/surfaces.js';
import { createEnv } from './world/env.js';
import { createScreenNetwork } from './world/screens.js';
import { createTraffic, createPlayerVehicles, setVehicleNight } from './world/vehicles.js';
import { createSkyLife } from './world/sky.js';
import { createDrops } from './world/drops.js';
import { jetModel, createJetPhysics, createRings, JET } from './world/jet.js';
import { createVortices } from './world/aircraft.js';
import { skylineIndex, flightObstacles, scenicRoute, landingSite } from './world/flight.js';
import { createCrashFx } from './world/crashfx.js';
import { createStreetGames } from './world/courses.js';
import { icon, decorate, initialsLogo } from './ui/icons.js';
import { cityPins } from './ui/pins.js';
import { createDiscovery } from './ui/discovery.js';
import { createVisitors } from './world/visitors.js';
import { createPeople } from './world/people.js';
import { setGlowLevel } from './world/geo.js';
import { buildInterior } from './world/interior.js';
import { hqSummary } from './world/cityhq.js';
import { buildHQInterior } from './world/hqInterior.js';
import { createDoorRig } from './world/doors.js';
import { makeSite, makePhaseSite } from './world/construction.js';
import { createCityMap } from './ui/map.js';
import { createEngineSound } from './world/audio.js';
import { burst, updateFx } from './world/fx.js';
import { createLocalApi } from './api/local.js';
import { createRemoteApi } from './api/remote.js';
import * as P from './ui/panels.js';
import { $, $$, h, toast, closePanel, panelOpen } from './ui/dom.js';

decorate();
const api = (document.documentElement.dataset.mode || window.BC_MODE) === 'server' ? createRemoteApi() : createLocalApi();
const plots = generatePlots();
const LIMIT = WORLD_HALF + 50;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Renderer, scene, lights ----------
const stage = $('#stage');
const surface = document.createElement('canvas');
const context = surface.getContext('webgl2', {
  antialias: navigator.hardwareConcurrency > 4, powerPreference: 'high-performance', alpha: false,
});
if (!context) throw new Error('WebGL unavailable');
const renderer = new THREE.WebGLRenderer({ canvas:surface, context });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.localClippingEnabled = true; // construction sites reveal a building floor by floor
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 3600);
const compact = matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4;
let quality = compact ? 'low' : 'high';
try { quality = localStorage.getItem('bc.quality') || quality; } catch {}
const env = createEnv(renderer, scene, camera, { quality });
const screens = createScreenNetwork(env.state);
const world = buildCity(scene, screens);
const HQ_ID = CITY_HQ.id;
const isHQ = (bid) => bid === HQ_ID;
const engine = createEngineSound();
const traffic = createTraffic(scene, matchMedia('(pointer: coarse)').matches ? 60 : 110);
const crowd = createPeople(scene, matchMedia('(pointer: coarse)').matches ? 200 : 380);
const rides = createPlayerVehicles(scene);
try { rides.state.assist = localStorage.getItem('bc.assist') !== '0'; } catch {}
const skyLife = createSkyLife(scene, screens);
const jetMesh = jetModel(); jetMesh.visible = false; scene.add(jetMesh);
const jet = createJetPhysics();
const trails = createVortices(scene, jetMesh);
const cfx = createCrashFx(scene);
const games = createStreetGames(scene);
try { jet.st.assist = localStorage.getItem('bc.flightAssist') !== '0'; } catch {}
// the driving game: camera shake, crash timers (a wreck in the car, a fall off the scooter, a jet crash)
let shake = 0, lastCrash = -9, wrecked = 0, fallen = 0, skidT = 0, smokeT = 0, jetDown = 0, warnT = 0, touchBoost = false;
let roofAt = skylineIndex([]), cameraRoofAt = roofAt;
let paused = false, inOverview = false, snapCamera = true;
const rings = createRings(scene);
const drops = createDrops(scene);
const dropDay = () => 'bc.drops.' + new Date().toISOString().slice(0, 10);
const takenDrops = new Set((() => { try { return JSON.parse(localStorage.getItem(dropDay()) || '[]'); } catch { return []; } })());
let dropBusy = false, dropNagAt = 0;
let tour = null;
window.__bc = { renderer, scene, camera, env, rides, traffic, jet, go: (bid) => teleportToBuilding(bid), get app() { return app; }, get tour() { return tour; }, get paused() { return paused; }, get cam() { return cam; }, teleport: (x, z, y) => teleport(x, z, y), get player() { return player; }, get interior() { return interior; }, setMode: (m) => setMode(m), setTime: (t) => { nightView = t === 'night'; env.setTime(t); renderDriveHud(); }, shotCam: (p, t) => { shotCam = p ? { p, t } : null; } };

// ---------- Player ----------
const player = makeAvatar({ body: '#2f6bff', head: '#f1c27d' });
player.position.set(0, KERB, 30);
scene.add(player);
const CAM_DIST = { walk: 7, bike: 5.8, car: 8.55, jet: 34 };
let arrival = 0;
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
const shownNotes = new Set();
let watching = null;              // bid whose construction the camera was sent to watch
let siteCam = null;               // the crane shot while it goes up (any key, drag or step hands the camera back)
let nearest = null;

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
    applyEquip();
    // notes from the city (a plot phase opening for the waitlist): show once, then mark read
    for (const n of app.me?.user?.notes || []) {
      if (shownNotes.has(n.id)) continue;
      shownNotes.add(n.id);
      toast(n.text, 'good', 9000);
      api.readNote(n.id).catch(() => {});
    }
    return app.me;
  },
  preview(bid, spec) {
    const sum = app.city.buildings.find((b) => b.id === bid);
    if (!sum) return;
    placeBuilding(spec ? { ...sum, ...spec, opening: sum.opening, crown: sum.crown, featured: sum.featured, verified: sum.verified, build: null } : sum, true);
  },
  // what the HQ Builder needs to draw its own 3D preview with the city's look
  world3d: { get environment() { return scene.environment; }, screens },
  openEditor: (bid, tab) => P.showEditor(app, bid, tab),
  // after "Build my HQ": stand across the street and watch the crane put it up
  watchBuild(bid, fresh) {
    const b = app.city.buildings.find((x) => x.id === bid);
    const p = b && plotById(b.plotId);
    if (!p) return;
    closePanel(); if (interior) exitInterior();
    if (mode() === 'jet') setMode('walk', true);
    // across the street, on the far pavement; a slow crane shot frames the site until you move
    teleport(p.x, p.z + p.facing * 43, p.facing > 0 ? 0 : Math.PI);
    watching = bid;
    const rail = Math.min(...[-1, 1].map((sd) => (sd * CITY.N / 2 * CITY.PITCH - p.z) * p.facing).filter((d) => d > 0), 999); // metro viaduct ahead, if any
    siteCam = b.build ? { x: p.x, z: p.z, f: p.facing, rail, t0: performance.now() / 1000, until: 0, first: true } : null;
    const s = b.build ? Math.round(b.build.left / 1000) : 0;
    toast(s ? `${fresh ? 'Construction has started' : 'The builders are back'}: ${b.name} goes up in about ${s} s. Everyone in the city can watch.` : `${b.name} is updated.`, 'good', 6500);
  },
  celebrate(bid, big) {
    const g = buildingMeshes.get(bid);
    if (g) burst(scene, g.position, big ? 5 : 3);
  },
  enterBuilding,
  get inside() { return interior?.b.id; },
  openFloor(n, pid) {
    if (!interior) return;
    const floor = Math.min(interior.b.floors, Math.max(1, n));
    if (floor === interior.floor && (!pid || interior.view.focusProduct(pid))) {
      updateInteriorUrl(pid);
      return;
    }
    setFloor(floor, pid);
  },
  showCard(id) { if (isHQ(id)) P.showHQ(app); else P.showBuildingCard(app, id); },
  goTo(bid) { closePanel(); teleportToBuilding(bid, true); },
  hq: () => world.hq,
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
    flightAssist: () => jet.st.assist, setFlightAssist(on) { jet.st.assist = !!on; jet.st.warn = false; try { localStorage.setItem('bc.flightAssist', on ? '1' : '0'); } catch {} },
    autoDoor: () => autoDoor, setAutoDoor(on) { autoDoor = !!on; try { localStorage.setItem('bc.autodoor', on ? '1' : '0'); } catch {} },
  },
  // Walk to Business City HQ; with enter, go in (optionally straight to a floor).
  goHQ(enter, floor) { closePanel(); teleportToBuilding(HQ_ID, false); if (enter) enterBuilding(HQ_ID, floor ? { floor } : null); },
  openService(panel) { openService(panel); },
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
  initialsLogo,
  startGame(id) { if (id === 'rings') startRace(); else if (id === 'street') startSprint(); else if (id === 'courier') startCourier(); },
  gameBest,
  fmtTime: (ms) => fmtTime(ms),
  applyEquip: () => applyEquip(),
};

const discovery = createDiscovery(app);
app.discovery = discovery;
const pins = cityPins({ onPlace(pick) {
  if (pick.type === 'building') P.showBuildingCard(app, pick.id);
  else if (pick.type === 'hq') P.showHQ(app);
  else {
    const l = LANDMARKS.find(o => o.id === pick.id);
    if (l) { teleport(l.x, l.z + l.r + 2, 0); interact(pick); }
  }
} });

// ---------- World sync ----------
const sites = new Map();          // bid -> construction site (world/construction.js)
const phaseSites = new Map();     // phase number -> hoarded lots of a phase that is not open yet
function clearSite(bid) { const st = sites.get(bid); if (st) { st.dispose(false); sites.delete(bid); } }
function placeBuilding(sum, force) {
  const plot = plotById(sum.plotId);
  if (!plot) return;
  // the time left on a construction timer changes on every reload; it must not rebuild the HQ
  const key = JSON.stringify({ ...sum, build: sum.build ? 1 : 0 });
  if (!force && buildingKey.get(sum.id) === key && buildingMeshes.has(sum.id)) return;
  const old = buildingMeshes.get(sum.id);
  clearSite(sum.id);
  if (old) { scene.remove(old); disposeBuilding(old); }
  const g = makeBuilding(sum, plot, screens);
  scene.add(g);
  buildingMeshes.set(sum.id, g);
  buildingKey.set(sum.id, force ? '' : key);
  bColliders.set(sum.id, { x: plot.x, z: plot.z, hw: CITY.FOOT / 2, hd: CITY.FOOT / 2, h: g.userData.height + 3 });
  if (sum.build && sum.build.left > 300) {
    g.userData.building = true;
    sites.set(sum.id, makeSite(scene, g, sum, plot, Date.now() + sum.build.left, sum.build.ms));
  }
}
// Called every frame: move the cranes, raise the buildings, and finish the ones whose time is up.
function updateSites(t) {
  if (!sites.size) return;
  const now = Date.now();
  for (const [bid, st] of sites) {
    if (!st.update(t, now, camera.position)) continue;
    sites.delete(bid);
    const sum = { ...st.sum, build: null };
    const i = app.city.buildings.findIndex((b) => b.id === bid);
    if (i >= 0) app.city.buildings[i] = { ...app.city.buildings[i], build: null };
    st.dispose(false);
    placeBuilding(sum, true);
    buildingKey.set(bid, JSON.stringify({ ...sum, build: 0 }));
    const g = buildingMeshes.get(bid);
    if (g && g.position.distanceTo(player.position) < 220) burst(scene, new THREE.Vector3(g.position.x, g.userData.height + 2, g.position.z), 4);
    const mine = app.me?.user?.buildingIds?.includes(bid);
    if (watching === bid) { watching = null; if (siteCam) siteCam.until = performance.now() / 1000 + 3.2; }
    const nm = sum.name === 'Coming soon' ? 'Your HQ' : sum.name;
    if (mine) toast(`${nm} is built. Walk up to the door to go in.`, 'good', 9000,
      { label: 'Share on X', href: xIntent(`${nm === 'Your HQ' ? 'Our' : nm + "'s"} HQ just went up in Business City, an open-world 3D city of startups. Walk in:`, hqLink(bid)) });
    else toast(`${nm === 'Your HQ' ? 'A new HQ' : nm} just finished building.`, '', 3000);
  }
}

// Sharing to X: the HQ's crawlable page on the live server (it carries the preview card), the #b- link in the demo.
const xIntent = (text, url) => `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
const hqLink = (bid) => api.mode === 'server' ? `${location.origin}/b/${bid}` : app.shareUrl(bid);

function syncWorld() {
  const live = new Set();
  for (const b of app.city.buildings) { placeBuilding(b); live.add(b.id); }
  for (const [bid, g] of buildingMeshes) if (!live.has(bid)) { clearSite(bid); scene.remove(g); disposeBuilding(g); screens.release(bid); buildingMeshes.delete(bid); bColliders.delete(bid); buildingKey.delete(bid); }
  // Later plot phases stand behind hoardings until the city opens them.
  const openPhase = app.city.phase?.open || 1;
  for (const ph of PHASES) {
    if (ph.n <= openPhase) { const st = phaseSites.get(ph.n); if (st) { st.dispose(); phaseSites.delete(ph.n); } continue; }
    if (!phaseSites.has(ph.n)) phaseSites.set(ph.n, makePhaseSite(scene, plots.filter((p) => p.phase === ph.n && !app.city.plots[p.id]), ph, pickables));
  }
  for (const p of plots) {
    if (p.phase > openPhase) continue;
    const taken = !!app.city.plots[p.id];
    if (taken && plotMarkers.has(p.id)) {
      const m = plotMarkers.get(p.id);
      scene.remove(m);
      m.userData.dispose();
      plotMarkers.delete(p.id);
    }
    if (!taken && !plotMarkers.has(p.id)) { const m = makePlotMarker(p); scene.add(m); plotMarkers.set(p.id, m); }
  }
  world.refreshVacant(plots.filter(p => plotMarkers.has(p.id)));
  plotColliders = [...plotMarkers.values()].flatMap((m) => m.userData.colliders || []).concat([...phaseSites.values()].flatMap((st) => st.colliders));
  cameraBarriers = [...plotColliders, ...colliders];
  const obstacles = [...cameraBarriers, ...bColliders.values(), ...flightObstacles()];
  roofAt = skylineIndex(obstacles);
  cameraRoofAt = skylineIndex(obstacles, 2);
  rings.fit(roofAt);
  pins.sync(app.city, world.hq, buildingMeshes);
  screens.setCity(app.city);
  drops.setDrops(app.city.drops || [], doorOf, groundY, takenDrops);
  drops.setDeals(app.city.buildings, doorOf, groundY);
  rings.setSponsors((app.city.screenAds || []).map((a) => a.name));
  for (const s of BILLBOARD_SPOTS) {
    const d = app.city.billboards[s.id];
    const b = d && app.city.buildings.find((x) => x.id === d.bid);
    setBillboard(world.billboards[s.id], d, b ? b.accent : null);
  }
  env.sun.shadow.needsUpdate = true;
  renderHud();
}

// ---------- Movement and collision ----------
let plotColliders = [], cameraBarriers = [];
function blocked(x, z, r = 0.45) {
  if (Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return true;
  for (const c of colliders) if (Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r) return true;
  for (const c of bColliders.values()) if (Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r) return true;
  for (const c of plotColliders) if (Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r) return true;
  return false;
}

function teleport(x, z, yaw) {
  if (interior) exitInterior();
  if (mode() !== 'walk') setMode('walk', true);
  const { x: tx, z: tz } = landingSite(x, z, blocked);
  snapCamera = true; arrival = 0; nearTimer = mmTimer = 1; speedNow = 0;
  cam.dist = CAM_DIST.walk; cam.pitch = .16;
  player.position.set(tx, groundY(tx, tz), tz);
  if (yaw !== undefined) { cam.yaw = yaw; player.rotation.y = yaw + Math.PI; }
  walkTo = null;
}

function doorOf(bid) {
  if (isHQ(bid)) return { ...world.hq.door, b: null };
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
  arrival = 1;
  cam.yaw += .18; cam.pitch = .055;
  if (openCard) { if (isHQ(bid)) P.showHQ(app); else P.showBuildingCard(app, bid); }
}

// Walk, ride or drive. Vehicles stay parked where you leave them.
const MODE_LABEL = { walk: 'Walking', bike: 'Scooter', car: 'Car', jet: 'Jet' };
function setMode(m, quiet) {
  const cur = mode();
  if (m === cur) { if (m === 'jet' && paused) setPaused(false); return; }
  snapCamera = true; arrival = 0; nearTimer = mmTimer = 1; speedNow = 0;
  if (wrecked > 0 || fallen > 0) resetRide(true);
  if (games.run && !(games.run.kind === 'street' && m === 'car') && !(games.run.kind === 'courier' && m === 'bike')) endGame('You left the vehicle, so the run is off.');
  jetDown = 0; jet.st.crashed = false; jet.st.warn = false; $('#pullUp').hidden = true;
  cam.pitch = m === 'car' || m === 'bike' ? .205 : .16;
  nearest = null; $('#prompt').hidden = true;
  keys.clear();
  if (m !== 'walk' && !quiet) engine.wake();
  if (cur === 'jet') { // land: the jet flies itself back to the hangar, you step down where you are
    tour = null; rings.cancel();
    jetMesh.visible = false;
    trails(false); $('#raceHud').hidden = true;
    const { x, z } = inOverview ? (m === 'walk' ? { x: 0, z: 35 } : { x: -2.6, z: 166 }) : landingSite(player.position.x, player.position.z, blocked);
    if (inOverview) { cam.yaw = 0; jet.st.h = Math.PI; }
    paused = inOverview = false;
    player.position.set(x, groundY(x, z), z); player.rotation.set(0, jet.st.h, 0);
    rides.state.mode = 'walk'; setPose(player, 'walk'); player.visible = true;
    if (m === 'walk') { cam.dist = CAM_DIST.walk; cam.pitch = .16; renderDriveHud(); return; }
  }
  if (m === 'jet') {
    if (mode() !== 'walk') setMode('walk', true);
    const px = player.position.x, pz = player.position.z;
    jet.st.h = cam.yaw + Math.PI; jet.st.v = JET.cruise; jet.st.pitch = .06; jet.st.roll = 0;
    jet.st.y = Math.max(98, roofAt(px, pz) + 25);
    player.position.y = jet.st.y; jetMesh.position.set(px, jet.st.y, pz); jetMesh.visible = true;
    rides.state.mode = 'jet'; player.visible = false; walkTo = null;
    cam.dist = CAM_DIST.jet; cam.pitch = .28; cam.yaw = jet.st.h + Math.PI;
    for (const k of ['car', 'bike']) if (!rides.state.parked[k]) rides.meshes[k].visible = false;
    renderDriveHud();
    if (!quiet) toast(isTouch ? 'Steer and climb with the joystick.' : 'A / D to turn · Space to climb · Shift to dive · F to pause', '', 3700);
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

// ---------- City overview, piloted flight and the guided skyline loop ----------
function overview() {
  if (interior) exitInterior();
  closePanel();
  if (mode() !== 'jet') setMode('jet', true);
  tour = null; rings.cancel(); $('#raceHud').hidden = true;
  inOverview = paused = true;
  const x = 61, z = 222, y = Math.max(114, roofAt(x, z) + 14);
  player.position.set(x, y, z);
  player.rotation.y = Math.PI - .17;
  Object.assign(jet.st, { h: Math.PI - .17, v: JET.cruise, y, pitch: .035, roll: -.135 });
  Object.assign(cam, { pitch: .305, yaw: .285, dist: 34, lastDrag: -10 });
  speedNow = 0; snapCamera = true;
  renderDriveHud();
}

function setPaused(value) {
  if (mode() !== 'jet') return;
  if (!value) { inOverview = false; engine.wake(); }
  paused = value;
  renderDriveHud();
}

function startTour() {
  closePanel();
  if (interior) exitInterior();
  setMode('jet', true);
  rings.cancel(); $('#raceHud').hidden = true;
  tour = scenicRoute(app.city.buildings, world.hq, roofAt);
  jumpTour(0);
  setPaused(false);
}

function jumpTour(index) {
  tour.jump(index);
  tour.step(0, player.position, jet.st);
  cam.yaw = jet.st.h + Math.PI;
  cam.pitch = .41; cam.dist = 36; cam.lastDrag = -10;
  snapCamera = true;
  renderTour();
}

function startRace() {
  closePanel();
  if (interior) exitInterior();
  setMode('jet', true);
  tour = null; rings.cancel(); $('#raceHud').hidden = true;
  const [gate, after] = rings.course;
  const h = Math.atan2(after.x - gate.x, after.z - gate.z);
  player.position.copy(gate);
  player.position.x -= Math.sin(h) * 68;
  player.position.z -= Math.cos(h) * 68;
  Object.assign(jet.st, { h, y: gate.y, v: 29, pitch: 0, roll: 0 });
  cam.yaw = h + Math.PI; cam.pitch = .15; cam.dist = 35; cam.lastDrag = -10;
  snapCamera = true;
  setPaused(false);
  toast('Fly through the blue rings. Return to START to finish.', '', 3800);
}

// ---------- Street games: Downtown Sprint (car) and Courier Run (scooter) ----------
function fmtTime(ms) { const s = ms / 1000, m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`; }
function gameBest(id) { try { return Number(localStorage.getItem('bc.best.' + id)) || 0; } catch { return 0; } }
function startSprint() {
  closePanel(); if (interior) exitInterior();
  games.cancel();
  const g = games.start;
  rides.state.parked.car = null;
  setMode('walk', true); setMode('car', true);
  player.position.set(g.x - Math.sin(g.h) * 14, groundY(g.x, g.z), g.z - Math.cos(g.h) * 14);
  Object.assign(rides.state, { h: g.h, vh: g.h, v: 0, damage: 0, nitro: 1 });
  cam.yaw = g.h + Math.PI; cam.pitch = .2; snapCamera = true;
  games.begin('street', { countdown: 3 });
  engine.wake();
  toast('Downtown Sprint: 16 gates round the core. Shift for boost, Space to drift, T to reset.', '', 4200);
}
function startCourier() {
  closePanel(); if (interior) exitInterior();
  games.cancel();
  // pick-up on the street just south of Founders Square, so the scooter starts on an open road
  const sx = 0, sz = 100;
  // a customer somewhere across town: a startup HQ, or a street corner in a district
  const cands = [];
  for (const b of app.city.buildings) { const o = !b.build && doorOf(b.id); if (o) cands.push({ x: o.x, z: o.z, name: b.name === 'Coming soon' ? 'a new HQ' : b.name }); }
  for (const x of [-300, -200, -100, 100, 200, 300]) for (const z of [-300, -200, -100, 100, 200, 300]) cands.push({ x, z, name: `a customer in ${areaAt(x, z).name}` });
  const far = cands.filter((c) => Math.abs(c.x - sx) + Math.abs(c.z - sz) > 280 && Math.abs(c.x - sx) + Math.abs(c.z - sz) < 720);
  const to = far[Math.floor(Math.random() * far.length)] || cands[0];
  const dist = Math.abs(to.x - sx) + Math.abs(to.z - sz);
  rides.state.parked.bike = null;
  setMode('walk', true); teleport(sx, sz, 0); setMode('bike', true);
  // face along the street toward the customer: east or west, or south down the avenue
  const h0 = Math.abs(to.x - sx) < 40 && to.z > sz + 40 ? 0 : (to.x >= sx ? Math.PI / 2 : -Math.PI / 2);
  Object.assign(rides.state, { h: h0, v: 0, damage: 0, nitro: 1 });
  rides.state.vh = rides.state.h;
  cam.yaw = rides.state.h + Math.PI; snapCamera = true;
  games.begin('courier', { countdown: 2, to, limit: Math.round(dist / 10.5 + 18) });
  parcel(true);
  engine.wake();
  toast(`Courier Run: take this parcel to ${to.name}. Follow the gold beam.`, '', 4500);
}
function parcel(on) {
  let box = rides.meshes.bike.userData.parcel;
  if (!box && on) {
    box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.5), new THREE.MeshStandardMaterial({ color: 0xb07a45, roughness: 0.9 }));
    box.position.set(0, 1.05, -0.62); rides.meshes.bike.add(box); rides.meshes.bike.userData.parcel = box;
  }
  if (box) box.visible = on;
}
function endGame(msg) {
  if (!games.run) return;
  games.cancel(); parcel(false);
  $('#raceHud').hidden = true; $('#countdown').hidden = true;
  if (msg) toast(msg, '', 3000);
}
function onGame(ev) {
  const cd = $('#countdown');
  if (ev.type === 'count') { cd.hidden = false; if (cd.textContent !== String(ev.n)) { cd.textContent = String(ev.n); engine.fx('warn'); } return; }
  if (ev.type === 'go') { cd.textContent = 'GO!'; engine.fx('chime'); setTimeout(() => { cd.hidden = true; }, 700); return; }
  if (ev.type === 'gate') { engine.fx('chime'); cfx.sparks(player.position.x, 2, player.position.z, 18, 6, 'blue'); return; }
  $('#raceHud').hidden = true; parcel(false);
  if (ev.type === 'finish' || ev.type === 'deliver') {
    const id = ev.type === 'finish' ? 'street' : 'courier', C = COURSES[id];
    const best = gameBest(id), pb = !best || ev.ms < best;
    if (pb) try { localStorage.setItem('bc.best.' + id, String(ev.ms)); } catch {}
    engine.fx('done'); burst(scene, player.position, 4);
    const brag = ev.type === 'finish' ? `I drove the Downtown Sprint in Business City in ${fmtTime(ev.ms)}${ev.hits ? '' : ' without a scratch'}. Beat that:` : `I delivered a parcel across Business City in ${fmtTime(ev.ms)} on a scooter. Beat that:`;
    toast(ev.type === 'finish' ? `Finished the Downtown Sprint in ${fmtTime(ev.ms)}${ev.hits ? ` with ${ev.hits} hit${ev.hits === 1 ? '' : 's'}` : ', a clean lap'}${pb ? ' · personal best!' : ''}` : `Delivered to ${ev.to.name} with ${Math.ceil(ev.left)} s to spare${pb ? ' · personal best!' : ''}`, 'good', pb ? 9000 : 6000,
      pb ? { label: 'Share on X', href: xIntent(brag, location.href.split('#')[0]) } : undefined);
    if (app.me && api.race) api.race(ev.ms, id).then((r) => {
      if (r?.coins) { toast(`Courier pay: +${r.coins} coins`, 'good', 4000); app.refreshMe(); }
      if (r?.rank) toast(`You are #${r.rank} on this week's ${C.name} board.`, 'good', 5000);
    }).catch((e) => toast(e.message, 'bad'));
    else if (!app.me) toast('Sign in to put your time on the weekly board.', '', 4000);
  } else if (ev.type === 'late') {
    engine.fx('fail');
    toast(ev.to ? `Too late: the parcel for ${ev.to.name} did not make it. Try again from the Games menu.` : 'The sprint timed out.', 'bad', 5000);
  }
}
function renderGameHud() {
  const r = games.run, el = $('#raceHud');
  if (!r) { el.hidden = true; return; }
  el.hidden = false;
  const tt = Math.max(0, r.t);
  if (r.kind === 'street') {
    const best = gameBest('street');
    el.innerHTML = `<b>Downtown Sprint</b> gate ${Math.min(r.next, 16)}/16 · ${fmtTime(tt * 1000)}${best ? ` · best ${fmtTime(best)}` : ''} <button class="rhX" aria-label="Quit the race">Quit</button>`;
  } else {
    const p = player.position, dx = r.to.x - p.x, dz = r.to.z - p.z, dist = Math.round(Math.hypot(dx, dz));
    // the arrow points to the drop-off, relative to where the camera looks
    const rel = Math.atan2(dx, dz) - (cam.yaw + Math.PI);
    const left = Math.max(0, r.limit - tt);
    el.innerHTML = `<b>Courier Run</b> <i class="rhArrow" style="transform:rotate(${(-rel * 180 / Math.PI).toFixed(0)}deg)">↑</i> ${h(r.to.name)} · ${dist} m · <span class="${left < 10 ? 'rhLate' : ''}">${Math.ceil(left)} s left</span> <button class="rhX" aria-label="Quit the run">Quit</button>`;
  }
  const q = $('.rhX', el); if (q) q.onclick = () => endGame('Run cancelled.');
}

// Garage looks: paint the car and scooter, the jet's livery and its smoke trails.
function applyEquip() {
  const e = app.me?.user?.equip || {};
  const look = (k) => cosmeticById(e[k]);
  rides.paint('car', look('car')?.color || '#b3202a');
  rides.paint('bike', look('bike')?.color || '#1877ce');
  const jl = look('jet'), jc = jl && jl.id !== 'jet-white' ? jl.color : null;
  if (jc !== (jetMesh.userData.livery || null)) {
    const fresh = jc ? jetModel(jc) : jetModel();
    jetMesh.clear(); for (const c of [...fresh.children]) jetMesh.add(c);
    jetMesh.userData.livery = jc;
  }
  const tr = look('trail');
  trails.setColors?.(tr ? tr.colors || [tr.color] : ['#ffffff']);
}

function jetCrash(pos) {
  cfx.explode(pos.x, pos.y, pos.z, 1.2);
  engine.fx('boom'); shake = 1.2;
  jetMesh.visible = false; trails(false);
  jetDown = 2.4; jet.st.warn = false;
  if (rings.race.on) { rings.cancel(); $('#raceHud').hidden = true; }
  toast('You crashed! Turn on Flight assist in Controls and the jet climbs over buildings for you.', 'bad', 4500);
}
function updateFlight(dt, mx, mz) {
  const pos = player.position;
  const manual = mx || mz || keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyC');
  if (manual && (tour || paused)) {
    tour = null;
    setPaused(false);
  }
  const hold = paused || panelOpen() || cityMap.open || !$('#modal').hidden || document.hidden;
  let throttle = 0;
  if (hold) {
    speedNow = 0;
  } else if (tour) {
    const previous = tour.index;
    const done = tour.step(dt, pos, jet.st);
    speedNow = jet.st.v;
    if (done) {
      tour = null; setPaused(true);
      toast('Tour complete. Keep flying or choose a business to visit.', 'good');
    } else if (previous !== tour.index) renderTour();
  } else {
    const input = isTouch && joy.id !== null
      ? { throttle: 0, turn: -joy.x, climb: -joy.y }
      : { throttle: -mz, turn: -mx, climb: (keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyC') ? 1 : 0) };
    throttle = input.throttle;
    if (jetDown > 0) {
      // after a crash: a moment of smoke, then a fresh jet over the same spot
      jetDown -= dt; speedNow = 0;
      if (jetDown <= 0) {
        Object.assign(jet.st, { crashed: false, warn: false, v: 30, pitch: 0.1, roll: 0, y: Math.max(90, roofAt(pos.x, pos.z) + 45) });
        pos.y = jet.st.y; jetMesh.visible = true; snapCamera = true;
        toast(jet.st.assist ? 'Back in the air.' : 'Back in the air. Flight assist is off: you fly it yourself.', '', 2600);
      }
    } else {
      speedNow = jet.step(dt, pos, input, roofAt, groundY, WORLD_HALF + 74);
      if (jet.st.crashed) jetCrash(pos);
    }
  }
  // PULL UP: a beep and a red banner while the flight path meets a roof or the ground
  const pull = !hold && jet.st.warn && jetDown <= 0;
  $('#pullUp').hidden = !pull;
  if (pull) { warnT -= dt; if (warnT <= 0) { warnT = 0.55; engine.fx('warn'); } } else warnT = 0;
  engine.update(hold ? 'walk' : 'jet', speedNow, throttle || .4);
  jetMesh.position.copy(pos); jet.pose(jetMesh);
  trails(!hold && !reduced && !snapCamera && jetDown <= 0);
  player.rotation.y = jet.st.h;
  if (!hold && clock.elapsedTime - cam.lastDrag > 1.4) {
    const d = jet.st.h + Math.PI - cam.yaw;
    cam.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 2.65));
    cam.pitch += ((tour ? .41 : .28) - jet.st.pitch * .46 - cam.pitch) * (1 - Math.exp(-dt * 2));
  }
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
    toast(`Finished the Sky Rings in ${(ev.ms / 1000).toFixed(1)} s${ev.pb ? ' · personal best!' : ''}`, 'good', ev.pb ? 9000 : 6000,
      ev.pb ? { label: 'Share on X', href: xIntent(`I flew a jet through all 14 Sky Rings over Business City in ${(ev.ms / 1000).toFixed(1)} s. Beat that:`, location.href.split('#')[0]) } : undefined);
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

// ---------- Crashes, drifts and boosts ----------
// A hit at speed throws sparks, shakes the camera, crunches and adds damage. At 100 % the car is
// wrecked (it smokes, then you are back on the road repaired); a hard hit on the scooter throws
// you off. Damage mends slowly while you drive carefully, and T fixes everything at once.
function crash(impact, x, z) {
  const t = clock.elapsedTime, m = mode(), st = rides.state;
  if (t - lastCrash < 0.3) return;
  lastCrash = t;
  const k = Math.min(1, (impact - 6) / 22);
  cfx.sparks(x, 0.9, z, Math.round(10 + k * 46), 4 + k * 9);
  if (k > 0.35) cfx.smoke(x, 1, z, 2 + Math.round(k * 3));
  shake = Math.max(shake, 0.12 + k * 0.7);
  engine.fx('hit', k);
  if (games.run) games.run.hits++;
  st.damage = Math.min(100, st.damage + (impact - 6) * (m === 'bike' ? 4.2 : 3));
  if (st.damage >= 100 && m === 'car') { wrecked = 3; st.v = 0; cfx.smoke(player.position.x, 1.5, player.position.z, 6, true); toast('Wrecked! The tow truck puts you back on the road in a moment. (Press T any time to reset.)', 'bad', 3500); }
  else if (m === 'bike' && (impact > 12 || st.damage >= 100)) { fallen = 1.9; st.v = 0; toast('Ouch! You came off the scooter.', '', 2200); }
}
function resetRide(quiet) {
  const st = rides.state;
  st.damage = 0; st.nitro = 1; st.v = 0; wrecked = 0; fallen = 0; st.vh = st.h;
  // step back from whatever you hit
  const p = player.position, bx = p.x - Math.sin(st.h) * 3, bz = p.z - Math.cos(st.h) * 3;
  if (!blocked(bx, bz, 1.6)) { p.x = bx; p.z = bz; }
  player.rotation.x = 0;
  if (!quiet) toast('Repaired and ready.', 'good', 1800);
}
function driveFx(dt, m, pos, st) {
  const sin = Math.sin(st.h), cos = Math.cos(st.h);
  // skid marks and tyre smoke from the rear wheels while you drift or lock up at speed
  skidT -= dt;
  const locking = (keys.has('Space') || touchBrake) && Math.abs(st.v) > 9;
  if ((st.drifting || locking) && skidT <= 0) {
    skidT = 0.035;
    const wheels = m === 'car' ? [[0.86, -1.5], [-0.86, -1.5]] : [[0, -0.72]];
    for (const [wx, wz] of wheels) cfx.skid(pos.x + cos * wx + sin * wz, pos.y, pos.z - sin * wx + cos * wz, st.h);
    if (Math.random() < 0.35) cfx.puff(pos.x - sin * 1.6, pos.y + 0.4, pos.z - cos * 1.6, { size: 0.8, grow: 2.4, rise: 0.6, life: 1, color: 0xd6d6d6, op: 0.32 });
  }
  // the boost flame
  if (st.boosting) cfx.sparks(pos.x - sin * (m === 'car' ? 2.4 : 1.1), pos.y + 0.55, pos.z - cos * (m === 'car' ? 2.4 : 1.1), 2, 5, 'blue', { x: -sin, y: 0.05, z: -cos });
  // a damaged engine smokes; a wreck smokes black
  smokeT -= dt;
  if (smokeT <= 0 && (st.damage > 55 || wrecked > 0)) { smokeT = wrecked > 0 ? 0.12 : 0.4; cfx.smoke(pos.x + sin * (m === 'car' ? 1.7 : 0.5), pos.y + 1.1, pos.z + cos * (m === 'car' ? 1.7 : 0.5), 1, wrecked > 0 || st.damage > 80); }
  if (!wrecked && !fallen && Math.abs(st.v) > 2) st.damage = Math.max(0, st.damage - dt * 0.8);
  if (wrecked > 0) { wrecked -= dt; if (wrecked <= 0) resetRide(); }
  if (fallen > 0) {
    fallen -= dt;
    // you tumble off and lie on the road for a moment, then get back on
    player.rotation.x = -Math.min(1.35, (1.9 - fallen) * 4) * (fallen > 0.4 ? 1 : fallen / 0.4);
    if (fallen <= 0) { player.rotation.x = 0; st.damage = Math.min(st.damage, 60); }
  }
}

function updatePlayer(dt) {
  const { mx, mz } = inputAxes();
  const m = mode();
  if (m === 'jet') return updateFlight(dt, mx, mz);
  if (m !== 'walk') {
    const pos = player.position, st = rides.state;
    const out = wrecked > 0 || fallen > 0 || (games.run && games.run.t < 0); // no control while wrecked, fallen, or on the grid
    const thr = out ? 0 : Math.max(-1, Math.min(1, -mz));
    const v = rides.drive(dt, pos, { throttle: thr, steer: out ? 0 : Math.max(-1, Math.min(1, -mx)), brake: out || keys.has('Space') || touchBrake,
      boost: !out && (keys.has('ShiftLeft') || keys.has('ShiftRight') || touchBoost) }, blocked);
    engine.update(m, v, thr);
    if (st.impact > 6) crash(st.impact, st.hitX, st.hitZ);
    // AI traffic: a slow touch nudges you apart, a fast one is a crash
    for (const c of traffic.cars) {
      const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), min = (c.len || 4) / 2 + rides.cfg(m).r * 0.8;
      if (d < min && d > 0.01) {
        const hit = Math.abs(st.v);
        pos.x += (dx / d) * (min - d); pos.z += (dz / d) * (min - d); st.v *= 0.5;
        if (hit > 8) crash(hit, c.x + dx / 2, c.z + dz / 2);
      }
    }
    driveFx(dt, m, pos, st);
    pos.y += (groundY(pos.x, pos.z) - pos.y) * Math.min(1, dt * 14);
    rides.place(m, pos.x, pos.y, pos.z, st.h);
    player.rotation.y = st.h;
    if (m === 'bike') player.rotation.z = fallen > 0 ? 0 : st.lean; else player.rotation.z = 0;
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
  if (siteCam) {
    const now = performance.now() / 1000;
    if (interior || keys.size || drag || walkTo || joy.id !== null || speedNow > .05 || (siteCam.until && now > siteCam.until) || now - siteCam.t0 > 50) { siteCam = null; snapCamera = true; }
    else {
      const g = buildingMeshes.get(watching) || null, H = g ? g.userData.height : 30;
      // high enough to clear street trees, lamps and the elevated metro, close enough to fill the frame
      // when the elevated metro runs past the front of the plot, fly right above it and look down,
      // so the viaduct stays out of the picture
      const rail = siteCam.rail < 60, a = Math.sin((now - siteCam.t0) * 0.14) * 0.6;
      const D = rail ? siteCam.rail / Math.cos(a) : 48 + H * 0.6;
      const want = new THREE.Vector3(siteCam.x + Math.sin(a) * D, (rail ? 38 : 18) + H * 0.45, siteCam.z + siteCam.f * Math.cos(a) * D);
      camera.position.lerp(want, siteCam.first ? 1 : 1 - Math.exp(-dt * 3));
      siteCam.first = false;
      if (Math.abs(camera.fov - 50) > .05) { camera.fov = 50; camera.near = .24; camera.updateProjectionMatrix(); }
      camera.lookAt(siteCam.x, Math.min(4 + H * 0.3, 26), siteCam.z);
      return;
    }
  }
  const t = player.position;
  // Frame both the storefront and the player on arrival. Ease into the normal
  // walking camera as soon as the visitor starts exploring.
  if (speedNow > .01 || drag) arrival *= Math.exp(-dt * 2.65);
  const lookH = mode() === 'car' ? 1.65 : mode() === 'jet' ? 5.8 : 1.5 + 1.9 * arrival;
  // at speed the chase camera pulls back a little and the view widens, so you see what is coming
  const riding = mode() === 'car' || mode() === 'bike';
  const fast = riding ? Math.min(1, Math.abs(speedNow) / 30) : 0;
  camSpeed += (fast - camSpeed) * Math.min(1, dt * 2);
  const fov = mode() === 'jet' ? 60 + jet.st.burn * 8 : 56 + camSpeed * 10 + (rides.state.boosting ? 5 : 0);
  const near = mode() === 'jet' ? 3 : .24;
  if (Math.abs(camera.fov - fov) > .05 || camera.near !== near) {
    camera.fov = fov; camera.near = near; camera.updateProjectionMatrix();
  }
  // Below a shallow angle the camera stops orbiting lower and tilts up instead, so dragging up
  // lets you look up at the towers (and the sky) instead of hitting a wall.
  const floorPitch = mode() === 'jet' ? -0.2 : 0.06;
  const orbit = Math.max(floorPitch, cam.pitch), tilt = Math.max(0, floorPitch - cam.pitch);
  const reach = (cam.dist + camSpeed * 4 + arrival * (camera.aspect < 1 ? 8 : 5.4)) * (mode() === 'jet' ? Math.max(1, 1.04 / camera.aspect) : 1) * (1 - Math.min(0.35, tilt * 0.4));
  const off = new THREE.Vector3(Math.sin(cam.yaw) * Math.cos(orbit), Math.sin(orbit), Math.cos(cam.yaw) * Math.cos(orbit)).multiplyScalar(reach);
  const want = new THREE.Vector3(t.x + off.x, Math.max(t.y + 0.8, t.y + lookH + off.y), t.z + off.z);
  // Keep the camera out of buildings: walk from the player toward the camera and stop before a wall.
  const from = new THREE.Vector3(t.x, t.y + lookH, t.z);
  if (mode() === 'jet') {
    // Raise the camera above intervening rooftops even on a long zoom.
    for (let j = 1; j <= 12; j++) {
      const f = j / 12, top = cameraRoofAt(t.x + off.x * f, t.z + off.z * f);
      want.y = Math.max(want.y, from.y + (top + 4 - from.y) / f);
    }
  } else for (let k = 1; k <= 24; k++) {
    const q = from.clone().lerp(want, k / 24);
    let inside = false;
    for (const c of bColliders.values()) if (q.y < c.h && Math.abs(q.x - c.x) < c.hw + 0.6 && Math.abs(q.z - c.z) < c.hd + 0.6) { inside = true; break; }
    if (!inside) for (const c of cameraBarriers) {
      if (q.y < c.h && Math.abs(q.x - c.x) < c.hw + .6 && Math.abs(q.z - c.z) < c.hd + .6) { inside = true; break; }
    }
    if (inside) { want.copy(from.lerp(want, Math.max(0.1, (k - 1.5) / 24))); break; }
  }
  camera.position.lerp(want, snapCamera || reduced || mode() === 'jet' ? 1 : 1 - Math.exp(-dt * 12));
  snapCamera = false;
  if (shake > 0.001 && !reduced) {
    camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake * 0.6; camera.position.z += (Math.random() - 0.5) * shake;
    shake *= Math.exp(-dt * 5);
  } else shake = 0;
  const lift = tilt > 0 ? Math.tan(Math.min(1.25, tilt * 1.15)) * Math.hypot(camera.position.x - t.x, camera.position.z - t.z) : 0;
  camera.lookAt(t.x, t.y + lookH + lift, t.z);
}

// ---------- Doors that open by themselves ----------
// Walk up to an entrance (or roll up slowly in a car or on the scooter): the doors swing open
// and you go straight in. No key to press. The door you just came out of stays shut for you
// until you step away from it, so leaving never bounces you back inside.
const doorRig = createDoorRig(scene);
let autoDoor = (() => { try { return localStorage.getItem('bc.autodoor') !== '0'; } catch { return true; } })();
let doorHold = null;   // { bid, x, z } the entrance you just left
let entering = null;   // { bid, t } the short walk-in before the interior opens
let doorDwell = 0;
function startEntering(bid, name) {
  if (entering) return;
  entering = { bid, t: 0 };
  walkTo = null; keys.clear();
  const f = $('#doorFade');
  f.querySelector('b').textContent = name;
  f.hidden = false; requestAnimationFrame(() => f.classList.add('on'));
}
function updateDoors(dt) {
  const px = player.position.x, pz = player.position.z, m = mode();
  world.hq.animate?.(dt, px, pz);
  doorRig.update(dt);
  if (entering) {
    doorRig.target(1);
    if ((entering.t += dt) > 0.42) { const bid = entering.bid; entering = null; enterBuilding(bid).finally(() => { const f = $('#doorFade'); f.classList.remove('on'); setTimeout(() => { f.hidden = true; }, 320); }); }
    return;
  }
  if (doorHold && Math.hypot(doorHold.x - px, doorHold.z - pz) > 7) doorHold = null;
  if (m === 'jet' || paused || tour) { doorRig.hide(); return; }
  const riding = m !== 'walk', slow = !riding || Math.abs(rides.state.v) < 3;
  // startup HQs: the shared pair of doors moves to the nearest front door
  let best = null, bd = 1e9;
  for (const b of app.city.buildings) {
    const p = plotById(b.plotId), g = buildingMeshes.get(b.id);
    if (!p || !g || g.userData.building) continue;
    const fz = p.z + p.facing * (g.userData.doorZ + 0.22);
    const along = px - p.x, out = (pz - fz) * p.facing;
    if (out < -0.5 || out > 12 || Math.abs(along) > 8) continue;
    const d = Math.hypot(along, Math.max(0, out));
    if (d < bd) { bd = d; best = { b, p, g, fz, along, out }; }
  }
  let target = null;
  if (best) {
    doorRig.place(best.b.id, best.p.x, KERB, best.fz, best.p.facing > 0 ? 0 : Math.PI, best.g.userData.solidFront);
    doorRig.target(bd < 6 ? 1 : 0);
    const zone = riding ? best.out < 4.6 && Math.abs(best.along) < 3.2 : best.out < 1.9 && Math.abs(best.along) < 1.75;
    if (zone) target = { bid: best.b.id, name: best.b.name };
  } else doorRig.hide();
  // Business City HQ: four entrances
  if (!target) for (const [i, d] of world.hq.doors.entries()) {
    const nx = Math.sin(d.yaw), nz = Math.cos(d.yaw), rx = px - world.hq.x, rz = pz - world.hq.z;
    const out = rx * nx + rz * nz, along = rx * nz - rz * nx;
    const zone = riding ? out < 27 && out > 21 && Math.abs(along) < (i ? 4 : 7.5) : out < 24.8 && out > 21 && Math.abs(along) < (i ? 2.6 : 6.4);
    if (zone) { target = { bid: HQ_ID, name: CITY_HQ.name }; break; }
  }
  if (!target || !autoDoor || !slow || (doorHold && doorHold.bid === target.bid) || panelOpen() || cityMap.open || !$('#modal').hidden) { doorDwell = 0; return; }
  if ((doorDwell += dt) > (riding ? 0.45 : 0.05)) { doorDwell = 0; startEntering(target.bid, target.name); }
}

// ---------- Proximity prompt and district tracking ----------
function updateNearest() {
  let best = null, bd = 1e9;
  const px = player.position.x, pz = player.position.z;
  const area = areaAt(px, pz);
  if (area.id !== currentDistrict) {
    const prevDistrict = DISTRICTS[currentDistrict] ? currentDistrict : null;
    currentDistrict = area.id;
    $('#where').textContent = area.name;
    $('#where').style.setProperty('--c', area.color || '#111');
    if (mode() !== 'jet' && area.district && area.district !== prevDistrict && app.me) api.district(area.district).then(app.questDone).catch(() => {});
  }
  if (mode() === 'jet') {
    if (!inOverview && !tour && !rings.race.on) for (const b of app.city.buildings) {
      const p = plotById(b.plotId); if (!p) continue;
      const dist = Math.hypot(p.x - px, p.z - pz);
      if (dist < 55 && dist < bd) { bd = dist; best = { type: 'land', id: b.id, label: `Land at ${b.name}` }; }
    }
    if (!inOverview && !tour && !rings.race.on) {
      const dist = Math.hypot(world.hq.x - px, world.hq.z - pz);
      if (dist < 70 && dist < bd) { bd = dist; best = { type: 'land', id: HQ_ID, label: 'Land at ' + CITY_HQ.name }; }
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
  for (const d of world.hq.doors) { // four entrances, one on each side
    const dist = Math.hypot(d.x - px, d.z - pz);
    if (dist < (mode() === 'walk' ? 8 : 12) && dist < bd) { bd = dist; best = { type: 'building', id: HQ_ID, label: `Enter ${CITY_HQ.name}` }; }
  }
  for (const L of LANDMARKS) {
    if (L.id === 'hq') continue; // the HQ has real doors (above)
    const dist = Math.hypot(L.x - px, L.z - pz) - L.r;
    if (dist < 7 && dist < bd) { bd = dist; best = { type: 'landmark', id: L.id, label: L.name }; }
  }
  for (const stall of world.stalls) {
    const d = Math.hypot(stall.x - px, stall.z - pz);
    if (d < 5 && d < bd) { best = stall.pick; bd = d; }
  }
  if (!games.run && (mode() === 'car' || mode() === 'walk')) {
    const g = games.start, dist = Math.hypot(g.x - px, g.z - pz) - 4;
    if (dist < 8 && dist < bd) { bd = dist; best = { type: 'game', id: 'street', label: 'Start the Downtown Sprint' }; }
  }
  for (const [pid] of plotMarkers) {
    const p = plotById(pid); const dist = Math.min(Math.hypot(p.x - px, p.z - pz) - 8, Math.hypot(p.x - px, p.z + p.facing * (CITY.PLOT / 2) - pz));
    if (dist < 8 && dist < bd) { bd = dist; best = { type: 'plot', id: pid, label: p.tier === 'prime' ? 'View premium plot' : 'Claim this plot' }; }
  }
  const key = best ? best.type + best.id + best.label : '';
  if (key !== (nearest ? nearest.type + nearest.id + nearest.label : '')) {
    nearest = best;
    const el = $('#prompt');
    if (best) { el.innerHTML = `<kbd>E</kbd> ${h(best.label)}`; el.hidden = false; } else el.hidden = true;
  }
}

function interact(t) {
  if (!t) return;
  if (t.type === 'building') enterBuilding(t.id);
  else if (t.type === 'land') { setMode('walk', true); teleportToBuilding(t.id, true); toast('Landed at the door.', 'good', 2500); }
  else if (t.type === 'stall') {
    if (t.id === 'products') discovery.browse('', '', '', 'products');
    else if (t.id === 'jobs') P.showJobsBoard(app);
    else P.showDeals(app);
  }
  else if (t.type === 'plot') P.showPlot(app, t.id);
  else if (t.type === 'game') app.startGame(t.id);
  else if (t.type === 'billboard') P.showBillboard(app, t.id);
  else if (t.type === 'landmark') {
    const L = LANDMARKS.find((x) => x.id === t.id);
    if (app.me) api.landmark(L.id).then(app.questDone).catch(() => {});
    openService(L.panel);
  }
}

// ---------- Interiors ----------
function updateInteriorUrl(pid) {
  const bid = interior.b.id;
  const hash = pid && !interior.b.hq
    ? '#product-' + encodeURIComponent(bid) + '/' + encodeURIComponent(pid)
    : '#b-' + bid;
  if (location.hash !== hash) history.replaceState(null, '', hash);
}
async function enterBuilding(bid, product, building) {
  let b;
  const hq = isHQ(bid);
  const site = sites.get(bid);
  if (site) return toast(`Still being built: it opens in ${Math.max(1, Math.ceil((site.end - Date.now()) / 1000))} s. Watch the crane!`, '', 3000);
  if (hq) b = hqSummary();
  else try { b = building?.id === bid ? building : await api.building(bid); } catch (e) { return toast(e.message, 'bad'); }
  if (!b) return;
  if (interior) exitInterior();
  if (mode() !== 'walk') setMode('walk', true);
  closePanel(); keys.clear();
  document.body.classList.add('indoors');
  $('#pins').hidden = true;
  engine.update('walk', 0, 0);
  interiorPromptKey = '';
  const floor = Math.max(1, Math.min(b.floors, product?.floor || 1));
  wakeView();
  interior = { b, floor, view: makeInterior(b, floor, product?.id) };
  if (product?.id) interior.view.focusProduct(product.id);
  discovery.visit(bid);
  resize();
  $('#interiorHud').hidden = false; $('#prompt').hidden = true; $('#minimap').hidden = true; $('#mapBtn').hidden = true; $('#questMini').hidden = true; $('#joy').hidden = !isTouch; $('#drive').hidden = true;
  nearest = null;
  renderInteriorHud();
  updateInteriorUrl(product?.id);
  if (hq) {
    if (app.me) api.landmark('hq').then(app.questDone).catch(() => {});
    if (floor === 1) toast(`Welcome to ${b.name}. Claim a plot at the Welcome Center, or take the lift to the Sky Deck.`, '', 5000);
    else toast(`${b.name} · floor ${floor}: ${CITY_HQ.floors[floor - 1].name}`, '', 3000);
    return;
  }
  api.visit(bid).then((r) => {
    app.questDone(r);
    // Walking in is what unlocks a City Deal, so do it right away instead of making people hunt for a button.
    if (interior?.b.id !== bid || (product && !app.me)) return;
    if (b.deal && !b.deal.code && !b.isOwner) {
      if (!app.me) return toast(`${b.deal.free ? 'Free deal' : 'Deal'} here: ${b.deal.title}. Choose Deal to unlock it.`, '', 5000);
      api.claimDeal(bid).then((c) => {
        app.questDone(c);
        if (interior && interior.b.id === bid) interior.b.deal.code = c.code;
        toast(`Deal unlocked: ${b.deal.title} · code ${c.code}`, 'good', 6000);
      }).catch(() => {});
    }
  }).catch(() => {});
}
function interiorOpts() {
  return { renderer, night: env.state.night, quality: env.quality, avatar: { body: '#' + player.userData.bodyMat.color.getHexString(), head: '#' + player.userData.skin.color.getHexString() } };
}
// Business City HQ has its own building; every startup HQ uses the shared interior.
function makeInterior(b, floor, pid) {
  return b.hq ? buildHQInterior(floor, { ...interiorOpts(), city: app.city }) : buildInterior(b, floor, { ...interiorOpts(), highlight: pid });
}
function setFloor(n, pid) {
  wakeView();
  interior.view.dispose();
  interiorPromptKey = ''; $('#prompt').hidden = true;
  interior.floor = n; interior.view = makeInterior(interior.b, n, pid);
  if (pid) interior.view.focusProduct(pid);
  updateInteriorUrl(pid);
  resize(); renderInteriorHud();
  if (interior.b.hq) toast(`Floor ${n} · ${CITY_HQ.floors[n - 1].name}`, '', 2200);
  else if (n > 1 && !pid) toast(`Floor ${n}`, '', 1500);
}
function exitInterior() {
  if (!interior) return;
  const bid = interior.b.id;
  interior.view.dispose(); interior = null;
  document.body.classList.remove('indoors');
  keys.clear();
  renderQuestMini();
  $('#interiorHud').hidden = true; $('#minimap').hidden = false; $('#mapBtn').hidden = false;  $('#joy').hidden = !isTouch; $('#drive').hidden = false; $('#prompt').hidden = true; nearest = null;
  closePanel();
  if (doorOf(bid)) teleportToBuilding(bid, false);
  doorHold = { bid, x: player.position.x, z: player.position.z };
  history.replaceState(null, '', location.pathname + location.search);
  resize();
}
async function refreshInterior() {
  if (!interior || interior.b.hq) return;
  interior.b = await api.building(interior.b.id);
  setFloor(interior.floor);
}
function renderInteriorHud() {
  const b = interior.b;
  $('#interiorHud').innerHTML = `
    <div class="ihead"><b>${h(b.name)}</b><span>${h(b.hq ? `Floor ${interior.floor} · ${CITY_HQ.floors[interior.floor - 1].name}` : b.tagline || '')}</span></div>
    <div class="floors" role="group" aria-label="Floors">${Array.from({ length: b.floors }, (_, k) => k + 1).reverse().map((f) => { const fn = b.hq ? `Floor ${f}: ${CITY_HQ.floors[f - 1].name}` : `Floor ${f}`; return `<button class="${f === interior.floor ? 'on' : ''}" data-floor="${f}" aria-label="${h(fn)}" title="${h(fn)}">${f}</button>`; }).join('')}</div>
    <div class="iact">
      ${b.products.length ? `<button class="btn primary" id="iShop">${icon('bag')}${b.hq ? 'Services' : 'Shop'} · ${b.products.length}</button>` : ''}
      ${b.deal && !b.isOwner ? `<button class="btn" id="iDeal">${icon('deals')} Deal</button>` : ''}
      ${discovery.next(b.id) ? `<button class="btn" id="iNext">${icon('route')} Next stop</button>` : ''}
      ${b.isOwner ? '<button class="btn primary" id="iEdit">Edit HQ</button>' : ''}
      <button class="btn" id="iShare">Share</button>
      <button class="btn" id="iPhoto" title="Take a photo (P)">Photo</button>
      <button class="btn" id="iExit">Exit to street</button>
    </div>
    <p class="ihint">${isTouch ? 'Joystick to walk, drag to look. Tap products, screens and kiosks.' : 'WASD to walk, drag to look, E to use what is in front of you. Click products to view and buy.'}</p>`;
  $$('[data-floor]').forEach((x) => x.onclick = () => setFloor(+x.dataset.floor));
  $('#iExit').onclick = exitInterior;
  $('#iShop')?.addEventListener('click', () => b.hq ? P.showHQ(app) : discovery.showcase(b));
  $('#iDeal')?.addEventListener('click', () => interiorPick({ type: 'deal' }));
  $('#iNext')?.addEventListener('click', () => discovery.trail());
  $('#iShare').onclick = () => P.shareModal(app, b);
  $('#iPhoto').onclick = takePhoto;
  $('#iEdit')?.addEventListener('click', () => P.showEditor(app, b.id));
}
function interiorPick(pick) {
  const b = interior.b;
  const again = () => refreshInterior().then(() => interiorPick(pick));
  if (b.hq) {
    if (pick.type === 'panel') return openService(pick.id);
    if (pick.type === 'exit') return exitInterior();
    if (pick.type === 'elevator') return showElevator();
    return P.showHQ(app);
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
canvas.tabIndex = -1;
// Looking around: drag anywhere (also across the name pins) to turn the camera in every direction.
// Drag down to look down from above, drag up until the camera sits low and tilts up at the skyline.
// Two fingers pinch to zoom on phones.
const touches = new Map();
let pinch = 0, pinPress = null, eatPinClick = false;
const LOOK = { x: 0.0062, y: 0.0052 };
function pitchRange() { return interior ? [-0.95, 1.3] : mode() === 'jet' ? [-0.7, 1.45] : [-0.95, 1.45]; }
function lookBy(dx, dy) {
  const k = isTouch ? 1.25 : 1;
  if (interior) interior.view.look(-dx * LOOK.x * k, dy * LOOK.y * k);
  else {
    const [lo, hi] = pitchRange();
    cam.yaw -= dx * LOOK.x * k;
    cam.pitch = Math.max(lo, Math.min(hi, cam.pitch + dy * LOOK.y * k));
  }
  cam.lastDrag = clock.elapsedTime;
}
function zoomBy(f) {
  if (interior) interior.view.zoom((1 - f) * 20);
  else cam.dist = Math.max(mode() === 'jet' ? 20 : 3.5, Math.min(120, cam.dist * f));
}
function trackTouch(e) {
  if (e.pointerType !== 'touch') return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
}
function pinchMove(e) {
  if (e.pointerType !== 'touch' || !touches.has(e.pointerId)) return false;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size !== 2) return false;
  const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
  if (pinch > 0 && d > 0) zoomBy(pinch / d);
  pinch = d;
  if (drag) drag.moved = 99; // a pinch is never a tap
  return true;
}
function endTouch(e) { touches.delete(e.pointerId); if (touches.size < 2) pinch = 0; }
canvas.addEventListener('pointerdown', (e) => {
  if (!$('#moreMenu').hidden) { toggleMenu(false); return; }
  canvas.focus({preventScroll: true});
  trackTouch(e);
  if (drag && touches.size > 1) return; // second finger: pinch, keep the first finger's drag
  drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId, moved: 0 };
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});
canvas.addEventListener('pointermove', (e) => {
  if (pinchMove(e)) return;
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    lookBy(dx, dy);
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
// A drag that starts on a name pin turns the camera too; only a still tap opens the pin.
$('#pins').addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.placePin')) return;
  pinPress = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 };
  eatPinClick = false;
});
addEventListener('pointermove', (e) => {
  if (!pinPress || pinPress.id !== e.pointerId) return;
  const dx = e.clientX - pinPress.x, dy = e.clientY - pinPress.y;
  pinPress.x = e.clientX; pinPress.y = e.clientY; pinPress.moved += Math.abs(dx) + Math.abs(dy);
  if (pinPress.moved > 8) lookBy(dx, dy);
});
addEventListener('pointerup', (e) => { if (pinPress && pinPress.id === e.pointerId) { eatPinClick = pinPress.moved > 8; pinPress = null; } });
addEventListener('pointercancel', (e) => { if (pinPress && pinPress.id === e.pointerId) pinPress = null; });
$('#pins').addEventListener('click', (e) => { if (eatPinClick) { e.stopPropagation(); e.preventDefault(); eatPinClick = false; } }, true);
canvas.addEventListener('pointercancel', (e) => { endTouch(e); if (drag && drag.id === e.pointerId) drag = null; });
canvas.addEventListener('lostpointercapture', (e) => { if (drag && drag.id === e.pointerId && !touches.has(e.pointerId) && e.pointerType === 'touch') drag = null; });
canvas.addEventListener('pointerup', (e) => {
  const multi = touches.size > 1;
  endTouch(e);
  if (!drag || drag.id !== e.pointerId) return;
  if (multi) drag.moved = 99;
  const click = drag.moved < 8; drag = null;
  if (!click) return;
  const hit = pickAt(e.clientX, e.clientY);
  if (!hit) return;
  if (interior) { if (hit.pick) interiorPick(hit.pick); else if (hit.point) interior.view.walkTo(hit.point); return; }
  if (hit.pick) {
    if (hit.pick.type === 'building') P.showBuildingCard(app, hit.pick.id);
    else if (hit.pick.type === 'hq') P.showHQ(app);
    else interact(hit.pick);
  } else if (hit.point && mode() === 'walk') walkTo = { x: hit.point.x, z: hit.point.z };
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (interior) interior.view.zoom(-e.deltaY * 0.02 * 2);
  else zoomBy(1 + Math.max(-0.25, Math.min(0.25, e.deltaY * 0.001)));
}, { passive: false });

addEventListener('keydown', (e) => {
  if (cityMap.open) { // the map takes the keyboard while it is open
    if (e.code === 'Escape' || (e.code === 'KeyM' && !e.target.closest('input'))) { e.preventDefault(); cityMap.hide(); }
    return;
  }
  if (e.target.closest('input,textarea,select,[contenteditable]')) {
    if (e.code === 'Escape' && panelOpen() && $('#modal').hidden) closePanel();
    return;
  }
  if (!$('#modal').hidden) return;
  if (e.code === 'Escape') { if (!$('#moreMenu').hidden) { toggleMenu(false); return; } if (panelOpen()) closePanel(); else if (interior) exitInterior(); return; }
  if (e.target.closest('button,a') && (e.code === 'Enter' || e.code === 'Space')) return;
  if (panelOpen()) return;
  if (e.code === 'KeyP') { takePhoto(); return; }
  if (interior) {
    if ((e.code === 'KeyE' || e.code === 'Enter') && interior.view.nearest) { e.preventDefault(); interiorPick(interior.view.nearest.pick); return; }
    if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); }
    return;
  }
  if (e.code === 'KeyF' && mode() === 'jet' && !e.repeat) { setPaused(!paused); return; }
  if (e.code === 'KeyE' || e.code === 'Enter') { if (tour) { e.preventDefault(); enterBuilding(tour.stops[tour.index].bid); return; } if (nearest) { e.preventDefault(); interact(nearest); } return; }
  if (e.code === 'KeyQ') cam.yaw += 0.3;
  if (e.code === 'KeyR') cam.yaw -= 0.3;
  if (e.code === 'KeyM') { if (cityMap.open) cityMap.hide(); else cityMap.show(); }
  if (e.code === 'KeyT' && (mode() === 'car' || mode() === 'bike') && !e.repeat) resetRide();
  if (e.code === 'Slash' && e.key !== '?') { e.preventDefault(); discovery.browse(); }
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

// ---------- City and travel controls ----------
let nightView = false;
function toggleTime() { nightView = !nightView; env.setTime(nightView ? 'night' : 'day'); renderDriveHud(); }

function renderTour() {
  const card = $('#flightCard');
  card.hidden = !tour;
  if (!tour) return;
  const stop = tour.stops[tour.index];
  card.innerHTML = `
    <div class="flightInfo">
      <small>${icon('route', 14)} Sky tour · ${tour.index + 1}/${tour.stops.length} · ${h(DISTRICTS[stop.district].name)}</small>
      <b>${h(stop.name)}</b><span>${h(stop.tagline)}</span>
    </div>
    <div class="flightActions">
      <button id="prevStop" aria-label="Previous stop">${icon('prev')}</button>
      <button id="landHere" class="cta">${icon('land')} Visit HQ</button>
      <button id="nextStop" aria-label="Next stop">${icon('next')}</button>
    </div>`;
  $('#prevStop').onclick = () => jumpTour(tour.index - 1);
  $('#nextStop').onclick = () => jumpTour(tour.index + 1);
  $('#landHere').onclick = () => enterBuilding(stop.bid);
}

function renderDriveHud() {
  const el = $('#drive'), m = mode();
  const modes = [['walk', 'Walk'], ['bike', 'Scooter'], ['car', 'Car'], ['jet', 'Jet']];
  const call = inOverview ? (isTouch ? 'Start flying' : 'Fly jet') : paused ? 'Resume flight' : 'Pause flight';
  el.innerHTML = `
    ${m === 'jet' ? `<button id="flightToggle" class="glass">${icon(paused ? 'play' : 'pause', 15)}${call}${isTouch ? '' : `<kbd>${inOverview ? 'W' : 'F'}</kbd>`}</button>` : ''}
    <div class="modes glass" role="group" aria-label="Travel mode">
      ${modes.map(([k, l], i) => `<button class="mode ${m === k ? 'on' : ''}" aria-pressed="${m === k}" data-mode="${k}" title="${l} (${i + 1} or V)">${icon(k, 21)}<span>${l}</span></button>`).join('')}
      <i class="sep"></i>
      <button data-t="tour" aria-pressed="${!!tour}" title="Take a guided flight across the city">${icon(tour ? 'close' : 'route', 20)} ${tour ? 'End tour' : 'Sky tour'}</button>
    </div>`;
  $$('[data-mode]', el).forEach((b) => b.onclick = () => setMode(b.dataset.mode));
  $('#flightToggle')?.addEventListener('click', () => setPaused(!paused));
  $('[data-t="tour"]').onclick = () => {
    if (tour) { tour = null; setPaused(true); } else startTour();
  };
  const tool = (k, svg, label, active) => {
    const btn = $('[data-t="' + k + '"]');
    btn.innerHTML = icon(svg, 20);
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-pressed', String(active));
  };
  tool('time', nightView ? 'day' : 'night', nightView ? 'Switch to day (N)' : 'Switch to night (N)', nightView);
  tool('sound', engine.on ? 'sound' : 'mute', engine.on ? 'Mute engine' : 'Enable engine sound', engine.on);
  $('.speedo').hidden = m === 'walk';
  $('#altitude').hidden = m !== 'jet';
  $('#gear').hidden = m === 'jet';
  $('#gear').textContent = 'N';
  $('#alt').textContent = Math.round(player.position.y);
  $('#kmh').textContent = m === 'jet' && !paused ? Math.round(jet.st.v * 3.6) : 0;
  let bb = $('#brakeBtn');
  if (!bb && isTouch) {
    bb = document.createElement('button'); bb.id = 'brakeBtn'; bb.className = 'brakeBtn'; bb.textContent = 'Brake';
    bb.onpointerdown = (e) => { e.preventDefault(); touchBrake = true; };
    bb.onpointerup = bb.onpointerleave = bb.onpointercancel = () => { touchBrake = false; };
    document.body.appendChild(bb);
  }
  if (bb) { bb.hidden = !(m === 'car' || m === 'bike'); if (bb.hidden) touchBrake = false; }
  let nb = $('#boostBtn');
  if (!nb && isTouch) {
    nb = document.createElement('button'); nb.id = 'boostBtn'; nb.className = 'brakeBtn boostBtn'; nb.textContent = 'Boost';
    nb.onpointerdown = (e) => { e.preventDefault(); touchBoost = true; };
    nb.onpointerup = nb.onpointerleave = nb.onpointercancel = () => { touchBoost = false; };
    document.body.appendChild(nb);
  }
  if (nb) { nb.hidden = !(m === 'car' || m === 'bike'); if (nb.hidden) touchBoost = false; }
  $('#vstat').hidden = !(m === 'car' || m === 'bike');
  renderTour();
}

function renderHud() {
  const u = app.me?.user;
  $('#wallet').innerHTML = u ? `<button id="coinBtn">${icon('coins', 16)}${u.coins} coins · ${u.streak.count} day streak</button>` : '';
  $('#coinBtn')?.addEventListener('click', () => { toggleMenu(false); P.showQuests(app); });
  const account = $('#account');
  account.innerHTML = u ? h(u.name.substring(0, 2).toUpperCase()) : icon('user', 21);
  account.title = u ? u.name : 'Sign in';
  account.setAttribute('aria-label', account.title);
  if (u?.avatar) setAvatarColors(player, u.avatar);
  $('#demoBar').hidden = !(api.mode === 'local' || app.city.demo);
  renderQuestMini();
  const mine = app.myBuildings()[0];
  $('#myHq').setAttribute('aria-label', mine ? 'Edit my headquarters' : 'Build HQ');
  $('#myHq span').textContent = mine ? 'My HQ' : 'Build HQ';
  $('#myHq .ic').outerHTML = icon(mine ? 'hq' : 'plus');
  $('#plotsLeft').textContent = app.city.counts.available ? `${app.city.counts.available} plots open` : 'All plots are taken. Join the waitlist for the next row.';
}
function renderQuestMini() { discovery.mini(); }
function toggleMenu(on) {
  $('#moreMenu').hidden = !on;
  for (const el of $$('#moreButton, #mobileMore')) el.setAttribute('aria-expanded', String(on));
}
for (const el of $$('#moreButton, #mobileMore')) el.onclick = () => toggleMenu($('#moreMenu').hidden);
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#moreMenu,#moreButton,#mobileMore')) toggleMenu(false);
  if (e.target.closest('button') && !e.target.closest('#modal,#panel,#cityMap')) keys.clear();
});
$('#account').onclick = () => P.showAccount(app);
$('#saved').onclick = () => discovery.saved();
$('#brand').onclick = overview;
$('#demoBar').onclick = () => P.showText('Business City demo', 'This is a preview. Payments are simulated: you can try an order without entering payment details.' + (api.mode === 'local' ? ' This copy keeps your city in this browser only, so nothing you build here is public.' : ' Any sample startups in this preview are fictional.'));
$('#panelClose').onclick = closePanel;
$('#myHq').onclick = async () => {
  if (!app.me && !(await P.signIn(app, 'Sign in to claim your free plot'))) return;
  const mine = app.myBuildings()[0];
  if (mine) return P.showEditor(app, mine.id);
  claimNearest();
};
const help = () => P.showControls(app, mode(), isTouch);
// The services in Business City HQ (CITY_HQ.floors[].services[].panel) and the plaza landmarks.
function openService(panel) {
  if (panel === 'build') return $('#myHq').click();
  if (panel === 'map') return cityMap.show();
  if (panel === 'hq') return P.showHQ(app);
  const fn = nav[panel];
  if (fn) fn(app);
}
const nav = { directory: P.showDirectory, metro: P.showMetro, quests: P.showQuests, skyline: P.showSkyline,
  market: P.showMarket, pitch: P.showPitch, ledger: P.showLedger, deals: P.showDeals, jobs: P.showJobsBoard,
  passport: P.showPassport, account: P.showAccount, rings: startRace, help, waitlist: (a) => P.showWaitlist(a), games: (a) => P.showGames(a), garage: (a) => P.showGarage(a) };
$$('[data-nav]').forEach((b) => b.onclick = () => { toggleMenu(false); nav[b.dataset.nav](app); });
$('[data-t="time"]').onclick = toggleTime;
$('[data-t="sound"]').onclick = () => app.settings.setSound(!engine.on);
$('[data-t="help"]').onclick = $('#controlsBtn').onclick = help;
$('[data-t="photo"]').onclick = takePhoto;
const fullscreen = $('[data-t="full"]');
fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { toast('Fullscreen is unavailable in this browser.'); }
};
document.addEventListener('fullscreenchange', () => {
  fullscreen.innerHTML = icon(document.fullscreenElement ? 'shrink' : 'full', 19);
  fullscreen.title = document.fullscreenElement ? 'Leave fullscreen' : 'Fullscreen';
  fullscreen.setAttribute('aria-label', fullscreen.title);
});


function claimNearest() {
  const px = player.position.x, pz = player.position.z;
  const ph = app.city.phase || { open: 1 };
  const early = Date.now() < (ph.priorityUntil || 0) && !app.me?.user?.waitlist; // a new row is waitlist-only for a while
  const free = plots.filter((p) => !app.city.plots[p.id] && p.tier === 'standard' && p.phase <= ph.open && !(early && p.phase === ph.open && p.phase > 1))
    .sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz))[0];
  if (!free) return P.showWaitlist(app); // sold out: join the queue for the next row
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
  showHQ: () => P.showHQ(app),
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
const visitors = createVisitors(scene, jetMesh, groundY);
function connectLive() {
  if (api.mode !== 'server') return;
  let ws;
  try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); } catch { return; }
  ws.onmessage = (m) => {
    let d; try { d = JSON.parse(m.data); } catch { return; }
    if (d.t === 'state') {
      $('#live').textContent = `${d.count} online`; $('#live').hidden = app.city.demo;
      visitors.sync(d.players);
    }
  };
  ws.onclose = () => { clearInterval(send); visitors.sync([]); $('#live').hidden = true; setTimeout(connectLive, 4000); };
  const send = setInterval(() => {
    if (ws.readyState !== 1) return;
    ws.send(JSON.stringify({ t: 'pos', x: Math.round(player.position.x * 10) / 10, z: Math.round(player.position.z * 10) / 10, y: mode() === 'jet' ? Math.round(player.position.y) : 0, r: Math.round(player.rotation.y * 100) / 100, inside: !!interior || inOverview, m: mode() }));
  }, 150);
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
let slowFrames = 0, lastDraw = 0, wake = true;
const wakeView = () => { wake = true; };
for (const event of ['resize','wheel','pointerdown','pointerup','keydown','click','hashchange']) {
  addEventListener(event, wakeView, { passive:true, capture:true });
}
document.addEventListener('visibilitychange', () => {
  keys.clear(); wakeView();
  if (document.hidden || !app.city.trail || app.city.trail.day === new Date().toISOString().slice(0,10)) return;
  takenDrops.clear();
  app.reload().catch(() => toast('The new daily trail will load when you reconnect.'));
});
let mmTimer = 0, nearTimer = 0, hudTimer = 0;
const obstacles = [{ x: 0, z: 0, r: 1 }];
const tmp = new THREE.Vector3();
function frame(stamp) {
  const elapsed = clock.getDelta();
  const dt = Math.min(.05, elapsed);
  // The HQ Builder draws its own model full screen; the city waits behind it.
  if (document.body.classList.contains('building')) { requestAnimationFrame(frame); return; }
  // On slow graphics devices avoid queuing identical WebGL frames under a
  // menu or a paused camera. Pointer and keyboard events always wake the view.
  if (stamp && !wake && !snapCamera && !drag && !keys.size && joy.id === null &&
      (panelOpen() || !$('#modal').hidden || cityMap.open || (paused && (reduced || slowFrames >= 3))) &&
      stamp - lastDraw < (slowFrames >= 3 || reduced ? 15000 : 150)) {
    requestAnimationFrame(frame);
    return;
  }
  wake = false;
  const start = performance.now();
  const interval = start - lastDraw;
  if (lastDraw && interval < 6000) {
    slowFrames = Math.max(0,Math.min(5,slowFrames + (interval > 240 ? 1 : -1)));
  }
  lastDraw = start;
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
    if (!entering) updatePlayer(dt); else speedNow = 0;
    updateDoors(dt);
    updateCamera(dt);
    const night = updateDay(dt);
    world.update(dt, t, night);
    obstacles[0].x = mode() === 'jet' ? 1e6 : player.position.x; obstacles[0].z = player.position.z; obstacles[0].r = mode() === 'car' ? 1.8 : 0.8;
    traffic.update(dt, t, obstacles, camera.position);
    crowd.update(dt, camera.position);
    skyLife.update(dt, t, env.state.night);
    screens.update(t); // each channel redraws only while it moves, at most 30 times a second
    if ((hudTimer += dt) > 0.15 && mode() !== 'walk') {
      hudTimer = 0; const k = $('#kmh'); if (k) k.textContent = Math.round(Math.abs(mode() === 'jet' ? speedNow : rides.state.v) * 3.6);
      const gr = $('#gear'); if (gr && mode() !== 'jet') gr.textContent = rides.state.v < -0.3 ? 'R' : Math.abs(rides.state.v) < 0.3 ? 'N' : 'D';
      const a = $('#alt'); if (a) a.textContent = Math.round(player.position.y);
      if (mode() === 'car' || mode() === 'bike') {
        const st = rides.state;
        $('#nitroBar').style.width = Math.round((st.nitro ?? 1) * 100) + '%';
        $('#dmgBar').style.width = Math.round(Math.min(100, st.damage || 0)) + '%';
        $('#vstat').classList.toggle('boosting', !!st.boosting);
        $('#driftTag').hidden = !st.drifting;
      }
      if (rings.race.on) $('#raceHud').innerHTML = `<b>Sky Rings</b> ring ${rings.race.next}/${rings.course.length} · ${(t - rings.race.t0).toFixed(1)} s${rings.race.best ? ` · best ${(rings.race.best / 1000).toFixed(1)} s` : ''}`;
    }
    const ev = rings.update(t, player.position, mode() === 'jet' && !inOverview && !tour && !paused);
    if (ev) onRing(ev);
    const gev = games.update(dt, player.position, t);
    if (gev) onGame(gev);
    if (games.run && (hudTimer === 0 || games.run.t < 0.05)) renderGameHud();
    cfx.update(dt);
    const crate = drops.update(dt, t, mode() === 'jet' ? null : player.position, mode() === 'car' ? 4 : 2.6);
    if (crate) collectCrate(crate, t);
    visitors.update(dt, camera.position);
    updateFx(dt);
    updateSites(t);
    for (const g of buildingMeshes.values()) {
      const u = g.userData;
      const dist = tmp.copy(g.position).distanceTo(camera.position);
      u.podium.visible = dist < 122;
      u.label.visible = dist < 115 && mode() !== 'jet' && !u.building;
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
      m.userData.surround.visible = hd < 162 && camera.position.y < 82;
      m.userData.board.visible = hd < 135 && camera.position.y < 65;
      m.userData.ring.visible = hd < 60 && camera.position.y < 25;
      if (hd < holoD) { holoD = hd; holoPlot = m; }
      m.userData.holo.visible = false;
    }
    if (holoPlot && holoD > 30 && camera.position.y < 40) {
      holoPlot.userData.holo.visible = true;
      holoPlot.userData.band.position.y = bandY;
    }
    if ((nearTimer += dt) > 0.12) { nearTimer = 0; updateNearest(); }
    if ((mmTimer += dt) > 0.2) { mmTimer = 0; drawMinimap(); }
    pins.update(camera, player.position, mode() === 'jet', !tour && !rings.race.on && !panelOpen() && !cityMap.open, roofAt);
    env.render();
  }
  if (performance.now() - start > 850) slowFrames = 5;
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

async function route() {
  const hsh = location.hash.slice(1);
  if (hsh.startsWith('at-')) {
    const [x, z, yaw] = hsh.slice(3).split('_').map(Number);
    if (Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) <= LIMIT && Math.abs(z) <= LIMIT) {
      if (interior) exitInterior();
      teleport(x, z, Number.isFinite(yaw) ? (yaw * Math.PI) / 180 : undefined);
      toast(`A friend sent you here: ${areaAt(x, z).name}.`, '', 4500);
    }
    return;
  }
  if (hsh.startsWith('ref-')) { app.refFromUrl = hsh.slice(4); return; }
  if (hsh.startsWith('product-')) {
    const parts = hsh.slice(8).split('/');
    if (parts.length === 2) {
      try { await discovery.link(...parts.map(decodeURIComponent)); }
      catch { toast('Check the product link.', 'bad'); }
    }
    return;
  }
  if (hsh === 'b-' + HQ_ID) { teleportToBuilding(HQ_ID, false); await enterBuilding(HQ_ID); return; }
  if (hsh.startsWith('b-')) {
    const bid = hsh.slice(2);
    if (app.city.buildings.some((b) => b.id === bid)) {
      teleportToBuilding(bid, false); await enterBuilding(bid);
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

// ---------- Boot ----------
export const ready = (async function boot() {
  resize();
  renderDriveHud();

  try {
    app.city = await api.city();
    syncWorld();
    const me = await app.refreshMe();
    if (me && me.checkin && me.checkin.reward) toast(`Day ${me.checkin.streak} streak: +${me.checkin.reward} coins${me.checkin.usedFreeze ? ' (a streak freeze saved your streak)' : ''}`, 'good', 5000);
  } catch (e) {
    if (!app.city.trail) throw e;
    toast('Could not load your profile. You can still explore.', 'bad', 5000);
  }
  await Promise.all([env.ready, surfacesReady]);
  overview();
  await route();
  if (!interior) updateNearest();
  drawMinimap();
  connectLive();
  frame();
  $('#loading').remove();
})();
