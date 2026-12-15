// The HQ Builder: a step-by-step designer with a live 3D model of your building.
// It replaces the long settings form for the parts people care about first: who you are,
// a starter template, the look, the height and a few products. Nothing is saved until
// "Build my HQ"; then the plot becomes a construction site for 15 to 30 seconds and the
// camera takes you there to watch it go up. Everything else (screen messages, team, deals,
// analytics) stays in the HQ settings panel (panels.js showEditor).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeBuilding, disposeBuilding } from '../world/buildings.js';
import { pickables } from '../world/city.js';
import { STARTERS, TEMPLATES, CATEGORIES, ROOFS, GROUNDS, SIGNS, LIMITS, FREE_FLOORS, MAX_FLOORS, buildTime, starterById, templateById } from '../../../shared/config.js';
import { $, $$, h, toast, readImage } from './dom.js';

const STEPS = [
  { id: 'about', title: 'Your startup', sub: 'Name, one line about you, and your logo.' },
  { id: 'starter', title: 'Pick a template', sub: 'A finished building for your kind of business, shown at the height you can build now. You can change everything next.' },
  { id: 'style', title: 'Make it yours', sub: 'Architecture, colours, ground floor, roof and sign.' },
  { id: 'height', title: 'How tall?', sub: `${FREE_FLOORS} floors are free forever. Every floor is a showroom.` },
  { id: 'showroom', title: 'Your showroom', sub: 'Up to three products to start. Add more later.' },
  { id: 'done', title: 'Ready to build', sub: 'Check it over, then watch it go up.' },
];
const PALETTES = [
  ['#eef2f6', '#2f6bff'], ['#e6ecff', '#6d5efc'], ['#ebe5d9', '#c9a227'], ['#f7f3ec', '#ee6c3b'], ['#22222b', '#e0399a'],
  ['#f4f8f6', '#00a37a'], ['#a84b35', '#f1e3c8'], ['#86a9c6', '#1f3b57'], ['#2d2d30', '#c9a227'], ['#d8c3a5', '#3a7d44'], ['#ffffff', '#111111'], ['#0f2a2a', '#46f0c0'],
];
const PLOT = { x: 0, z: 0, facing: 1 };

// ---------- the 3D preview ----------
function createPreview(canvas, app) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cfe6f2');
  scene.fog = new THREE.Fog('#cfe6f2', 160, 340);
  // a soft studio light box, so glass and metal read as glass and metal (the city's own probe
  // belongs to the city's WebGL context and cannot be shared)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture; scene.environmentIntensity = 0.55;
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xf2f7ff, 0x8a8070, 1.25));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
  sun.position.set(40, 70, 55); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 70, bottom: -20, near: 1, far: 220 });
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(70, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c9c4b8', roughness: 0.95 }));
  ground.receiveShadow = true; scene.add(ground);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(140, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3b3f45', roughness: 0.9 }));
  road.position.set(0, 0.02, 27); road.receiveShadow = true; scene.add(road);
  for (let x = -60; x <= 60; x += 8) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.35).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e8e4d8' })); m.position.set(x, 0.04, 27); scene.add(m); }
  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 600);
  let building = null, height = 20, yaw = 0.62, pitch = 0.2, auto = true, raf = 0, dirty = true, alive = true;
  const box = new THREE.Box3(), ball = new THREE.Sphere();
  let fit = { r: 30, y: 10 };
  // frame the whole model, labels and screens included, whatever the canvas shape
  const measure = (g) => { box.setFromObject(g); box.getBoundingSphere(ball); fit = { r: ball.radius, y: Math.min(ball.center.y, ball.radius * 0.9) }; };
  const id = 'builder-preview';
  function set(sum) {
    if (building) { scene.remove(building); disposeBuilding(building); app.world3d?.screens.release(id); }
    building = makeBuilding({ ...sum, id }, PLOT, app.world3d.screens);
    // never clickable from the city view
    building.traverse((o) => { const i = pickables.indexOf(o); if (i >= 0) pickables.splice(i, 1); });
    building.userData.label.visible = false;
    height = building.userData.height;
    scene.add(building);
    measure(building);
    dirty = true;
  }
  function frameCam() {
    const v = THREE.MathUtils.degToRad(camera.fov) / 2, hz = Math.atan(Math.tan(v) * camera.aspect);
    const r = (fit.r / Math.sin(Math.min(v, hz))) * 0.92;
    const ty = fit.y;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * r, ty + Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r);
    camera.far = r * 4; camera.updateProjectionMatrix();
    camera.lookAt(0, ty, 0);
  }
  function resize() {
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    if (!w || !hh) return;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(hh * renderer.getPixelRatio())) { renderer.setSize(w, hh, false); dirty = true; }
    camera.aspect = w / hh; camera.updateProjectionMatrix();
  }
  let last = performance.now();
  function loop(t) {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (auto) { yaw += dt * 0.25; dirty = true; }
    if (building) for (const a of building.userData.anim) { if (a.spin) a.o.rotation.y += a.spin * dt; }
    if (!dirty) return;
    dirty = false;
    resize(); frameCam();
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(loop);
  // drag to turn the model
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; auto = false; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; yaw -= (e.clientX - drag.x) * 0.008; pitch = Math.max(0.02, Math.min(1.2, pitch + (e.clientY - drag.y) * 0.005)); drag = { x: e.clientX, y: e.clientY }; dirty = true; });
  canvas.addEventListener('pointerup', () => { drag = null; setTimeout(() => { auto = true; }, 2500); });
  canvas.addEventListener('pointercancel', () => { drag = null; auto = true; });
  return {
    set,
    // a still picture of a look, for the template gallery
    snapshot(sum, w = 240, hh = 260) {
      const keep = { building, yaw, pitch, h: height };
      if (building) building.visible = false;
      const tmp = makeBuilding({ ...sum, id: 'builder-thumb' }, PLOT, app.world3d.screens);
      tmp.traverse((o) => { const i = pickables.indexOf(o); if (i >= 0) pickables.splice(i, 1); });
      tmp.userData.label.visible = false;
      scene.add(tmp);
      const keepFit = fit; measure(tmp);
      height = tmp.userData.height; yaw = 0.7; pitch = 0.2;
      const size = renderer.getSize(new THREE.Vector2());
      renderer.setSize(w, hh, false); camera.aspect = w / hh; camera.updateProjectionMatrix(); frameCam();
      renderer.render(scene, camera);
      const url = canvas.toDataURL('image/jpeg', 0.82);
      scene.remove(tmp); disposeBuilding(tmp); app.world3d.screens.release('builder-thumb');
      if (building) building.visible = true;
      yaw = keep.yaw; pitch = keep.pitch; height = keep.h; fit = keepFit;
      renderer.setSize(size.x, size.y, false); dirty = true;
      return url;
    },
    dispose() {
      alive = false; cancelAnimationFrame(raf);
      if (building) { scene.remove(building); disposeBuilding(building); app.world3d?.screens.release(id); }
      scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose?.(); } });
      sun.shadow.map?.dispose(); envRT.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
    },
  };
}

// ---------- the builder ----------
export async function showBuilder(app, bid, { fresh = false, step = 0, onDone } = {}) {
  let b;
  try { b = await app.api.building(bid); } catch (e) { return toast(e.message, 'bad'); }
  if (!b.isOwner) return;
  const server = app.api.mode === 'server';
  const draft = {
    name: b.name === 'Coming soon' ? '' : b.name, tagline: b.tagline || '', website: b.website || '', logo: b.logo || null,
    category: b.category, template: b.template, primary: b.primary, accent: b.accent, trim: b.trim || '#2b2b2b', glow: b.glow || '#ffd98a',
    facade: b.facade, windows: b.windows, ground: b.ground, roof: b.roof, sign: b.sign, screen: b.screen, floors: b.floors,
    board: { headline: b.board?.headline || 'Welcome to our HQ', announcement: b.board?.announcement || '', metrics: b.board?.metrics || [] },
    products: (b.products || []).map((p) => ({ ...p })), story: b.story || '',
  };
  if (fresh && draft.floors < FREE_FLOORS) draft.floors = Math.min(b.allowedFloors || FREE_FLOORS, FREE_FLOORS);
  const before = { template: b.template, floors: fresh ? 0 : b.floors };
  let starter = '';
  let at = Math.max(0, Math.min(STEPS.length - 1, step));
  const allowed = b.allowedFloors || FREE_FLOORS;

  const root = document.createElement('div');
  root.id = 'builder'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'HQ Builder');
  root.innerHTML = `
    <div class="bShell">
      <section class="bStage">
        <canvas id="bCanvas" aria-label="3D preview of your HQ. Drag to turn it."></canvas>
        <div class="bBadge" id="bBadge"></div>
        <p class="bHint">Drag to turn · this is exactly what goes up on your plot</p>
      </section>
      <section class="bSide">
        <header class="bHead">
          <div class="bSteps" role="list">${STEPS.map((s, i) => `<button role="listitem" class="bDot" data-go="${i}" title="${h(s.title)}" aria-label="Step ${i + 1}: ${h(s.title)}"><i></i></button>`).join('')}</div>
          <button class="bClose" id="bClose" aria-label="Close the builder">✕</button>
        </header>
        <div class="bBody" id="bBody"></div>
        <footer class="bFoot">
          <button class="btn ghost" id="bBack">Back</button>
          <span class="bTime" id="bTime"></span>
          <button class="btn primary" id="bNext">Next</button>
        </footer>
      </section>
    </div>`;
  document.body.appendChild(root);
  document.body.classList.add('building');
  const preview = createPreview($('#bCanvas', root), app);
  const sumOf = () => ({ ...b, ...draft, name: draft.name || 'Your HQ', opening: false, crown: 0, featured: false, verified: false, roofSign: b.roofSign || null, screenMsg: b.screenMsg || null, build: null });
  let t = 0;
  const refresh = () => { clearTimeout(t); t = setTimeout(() => preview.set(sumOf()), 90); badge(); };
  const badge = () => {
    const tpl = templateById(draft.template);
    $('#bBadge', root).innerHTML = `<b>${h(draft.name || 'Your HQ')}</b><span>${h(tpl.name)} · ${draft.floors} floor${draft.floors > 1 ? 's' : ''}</span>`;
    const changed = draft.template !== before.template || draft.floors > before.floors || fresh;
    $('#bTime', root).textContent = changed ? `Builds in about ${Math.round(buildTime(draft.template !== before.template || fresh ? draft.floors - 1 : draft.floors - before.floors) / 1000)} s` : '';
  };
  preview.set(sumOf()); badge();

  const thumbs = new Map();
  function makeThumbs() {
    // one template per frame, so the panel stays responsive
    const todo = STARTERS.filter((s) => !thumbs.has(s.id));
    const next = () => {
      const s = todo.shift(); if (!s || !root.isConnected) return;
      thumbs.set(s.id, preview.snapshot({ ...sumOf(), ...s.look, floors: Math.max(FREE_FLOORS, allowed) }));
      const img = $(`[data-starter="${s.id}"] img`, root); if (img) img.src = thumbs.get(s.id);
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }

  function chips(list, key, label) {
    return `<div class="bGroup"><b>${label}</b><div class="bChips">${list.map((x) => `<button class="bChip ${draft[key] === x.id ? 'on' : ''}" data-k="${key}" data-v="${x.id}">${h(x.name)}</button>`).join('')}</div></div>`;
  }
  function body() {
    const s = STEPS[at];
    let html = `<p class="bKicker">Step ${at + 1} of ${STEPS.length}</p><h2>${h(s.title)}</h2><p class="muted">${h(s.sub)}</p>`;
    if (s.id === 'about') html += `
      ${server ? `<div class="bImport"><label class="bField grow"><span>Website</span><input id="b_site" maxlength="${LIMITS.url}" value="${h(draft.website)}" placeholder="yourstartup.in" inputmode="url" autocomplete="url"></label><button class="btn" id="b_fill">Fill from my site</button></div>`
        : `<label class="bField"><span>Website</span><input id="b_site" maxlength="${LIMITS.url}" value="${h(draft.website)}" placeholder="yourstartup.in" inputmode="url"></label>`}
      <label class="bField"><span>Startup name</span><input id="b_name" maxlength="${LIMITS.name}" value="${h(draft.name)}" placeholder="e.g. Chai Republic" autocomplete="organization"></label>
      <label class="bField"><span>One line about you <em id="b_tl_n">${draft.tagline.length}/${LIMITS.tagline}</em></span><input id="b_tagline" maxlength="${LIMITS.tagline}" value="${h(draft.tagline)}" placeholder="What you do, for whom"></label>
      <div class="bLogo" id="b_drop">
        <img alt="" id="b_logo" src="${draft.logo ? h(draft.logo) : app.initialsLogo(draft.name || '?', draft.accent)}">
        <div><b>Logo</b><span>PNG, JPG or WebP. Drop it here or</span>
        <div class="row"><label class="btn small">Choose a file<input type="file" id="b_logofile" accept="image/png,image/jpeg,image/webp" hidden></label>${draft.logo ? '<button class="btn ghost small" id="b_rmlogo">Remove</button>' : ''}</div></div>
      </div>
      <div class="bGroup"><b>What do you do?</b><div class="bChips">${CATEGORIES.map((c) => `<button class="bChip ${draft.category === c.id ? 'on' : ''}" data-cat="${c.id}">${h(c.name)}</button>`).join('')}</div></div>`;
    if (s.id === 'starter') html += `<div class="bGallery">${STARTERS.map((st) => `<button class="bCard ${starter === st.id ? 'on' : ''}" data-starter="${st.id}" style="--a:${st.look.accent}"><img alt="" src="${thumbs.get(st.id) || ''}"><b>${h(st.name)}</b><small>${h(st.blurb)}</small></button>`).join('')}</div>`;
    if (s.id === 'style') html += `
      <div class="bGroup"><b>Architecture</b><div class="bArch">${TEMPLATES.map((tp) => `<button class="bArchCard ${draft.template === tp.id ? 'on' : ''}" data-tpl="${tp.id}" style="--a:${tp.primary};--b:${tp.accent}"><i></i><span>${h(tp.name)}</span></button>`).join('')}</div></div>
      <div class="bGroup"><b>Colours</b><div class="bPalettes">${PALETTES.map(([p, a]) => `<button class="bPal ${draft.primary === p && draft.accent === a ? 'on' : ''}" data-pal="${p},${a}" aria-label="Colours ${p} and ${a}" style="--p:${p};--a:${a}"><i></i><i></i></button>`).join('')}</div>
        <div class="bColors"><label><input type="color" id="b_primary" value="${h(draft.primary)}"><span>Main</span></label><label><input type="color" id="b_accent" value="${h(draft.accent)}"><span>Accent</span></label><label><input type="color" id="b_trim" value="${h(draft.trim)}"><span>Trim</span></label><label><input type="color" id="b_glow" value="${h(draft.glow)}"><span>Night glow</span></label></div></div>
      ${chips(GROUNDS, 'ground', 'Ground floor')}${chips(ROOFS, 'roof', 'Roof')}${chips(SIGNS, 'sign', 'Name sign')}`;
    if (s.id === 'height') html += `
      <div class="bHeight">
        <button class="bStep" id="b_minus" aria-label="One floor less">−</button>
        <div class="bStack" aria-live="polite">${Array.from({ length: Math.max(draft.floors, allowed, FREE_FLOORS) }, (_, i) => i + 1).reverse().map((f) => `<i class="${f <= draft.floors ? 'on' : ''} ${f > FREE_FLOORS ? 'paid' : ''}"></i>`).join('')}<b>${draft.floors}</b><span>floor${draft.floors > 1 ? 's' : ''}</span></div>
        <button class="bStep" id="b_plus" aria-label="One floor more">+</button>
      </div>
      <p class="muted">You can build up to <b>${allowed}</b> floors now${allowed > FREE_FLOORS ? '' : ` (the first ${FREE_FLOORS} are free)`}. Taller HQs are seen from further away, show more products and look great from the jet.</p>
      ${allowed < MAX_FLOORS ? `<button class="btn" id="b_more">Unlock more floors</button>` : ''}`;
    if (s.id === 'showroom') html += `
      <label class="bField"><span>Board headline (in your lobby)</span><input id="b_bh" maxlength="60" value="${h(draft.board.headline)}"></label>
      <label class="bField"><span>Announcement</span><input id="b_ba" maxlength="140" value="${h(draft.board.announcement)}" placeholder="e.g. 20% off this week"></label>
      <div class="bProducts">${[0, 1, 2].map((i) => { const p = draft.products[i] || {}; return `<div class="bProd"><b>Product ${i + 1}</b>
        <input data-pn="${i}" maxlength="50" value="${h(p.name || '')}" placeholder="Name">
        <input data-pp="${i}" maxlength="20" value="${h(p.price || '')}" placeholder="Price, e.g. ₹499">
        <input data-pu="${i}" maxlength="${LIMITS.url}" value="${h(p.url || '')}" placeholder="Link to buy or learn more"></div>`; }).join('')}</div>
      <p class="fine">${draft.products.length > 3 ? `You have ${draft.products.length} products; the rest are kept. ` : ''}Photos, descriptions and more products: HQ settings → Products.</p>`;
    if (s.id === 'done') {
      const tpl = templateById(draft.template);
      html += `<ul class="facts">
        <li><span>Name</span><b>${h(draft.name || 'Not set yet')}</b></li>
        <li><span>Line</span><b>${h(draft.tagline || '—')}</b></li>
        <li><span>Building</span><b>${h(tpl.name)} · ${draft.floors} floor${draft.floors > 1 ? 's' : ''}</b></li>
        <li><span>Showroom</span><b>${draft.products.filter((p) => p.name).length} product${draft.products.filter((p) => p.name).length === 1 ? '' : 's'}</b></li>
        <li><span>Website</span><b>${h(draft.website || '—')}</b></li></ul>
        ${draft.name ? '' : '<p class="note">Give your HQ a name in step 1 before you build.</p>'}
        <p class="muted">Your plot becomes a construction site with a crane, and the camera takes you there to watch. Everyone in the city sees it rise.</p>`;
    }
    $('#bBody', root).innerHTML = html;
    $$('.bDot', root).forEach((d, i) => { d.classList.toggle('on', i === at); d.classList.toggle('done', i < at); });
    $('#bBack', root).hidden = at === 0;
    $('#bNext', root).textContent = at === STEPS.length - 1 ? (fresh || draft.template !== before.template || draft.floors > before.floors ? 'Build my HQ' : 'Save') : at === 4 && !draft.products.some((p) => p.name) ? 'Skip' : 'Next';
    $('#bNext', root).classList.toggle('build', at === STEPS.length - 1);
    mount();
    $('#bBody', root).scrollTop = 0;
    if (s.id === 'starter') makeThumbs();
  }
  function mount() {
    const on = (sel, ev, fn) => { const el = $(sel, root); if (el) el.addEventListener(ev, fn); };
    on('#b_name', 'input', (e) => { draft.name = e.target.value; badge(); if (!draft.logo) $('#b_logo', root).src = app.initialsLogo(draft.name || '?', draft.accent); refresh(); });
    on('#b_tagline', 'input', (e) => { draft.tagline = e.target.value; $('#b_tl_n', root).textContent = `${draft.tagline.length}/${LIMITS.tagline}`; });
    on('#b_site', 'input', (e) => { draft.website = e.target.value; });
    on('#b_fill', 'click', async (e) => {
      const btn = e.currentTarget; if (!draft.website.trim()) return toast('Type your website address first.', 'bad');
      btn.disabled = true; btn.textContent = 'Reading your site…';
      try {
        const r = await app.api.importSite(draft.website);
        if (r.name && !draft.name) draft.name = r.name;
        if (r.tagline) draft.tagline = r.tagline.slice(0, LIMITS.tagline);
        if (r.story && !draft.story) draft.story = r.story;
        if (r.logo) draft.logo = r.logo;
        if (r.color) draft.accent = r.color;
        draft.website = r.website || draft.website;
        toast('Filled in from your website. Check it over.', 'good'); body(); refresh();
      } catch (x) { toast(x.message, 'bad'); btn.disabled = false; btn.textContent = 'Fill from my site'; }
    });
    const setLogo = async (file) => { try { draft.logo = await readImage(file, 512); body(); refresh(); } catch (x) { toast(x.message, 'bad'); } };
    on('#b_logofile', 'change', (e) => e.target.files[0] && setLogo(e.target.files[0]));
    on('#b_rmlogo', 'click', () => { draft.logo = null; body(); refresh(); });
    const drop = $('#b_drop', root);
    if (drop) {
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) setLogo(f); });
    }
    $$('[data-cat]', root).forEach((el) => el.onclick = () => {
      const c = CATEGORIES.find((x) => x.id === el.dataset.cat); if (!c) return;
      draft.category = c.id;
      // the template step will suggest the starter that fits this business
      starter = (STARTERS.find((st) => st.look.category === c.id) || {}).id || starter;
      $$('[data-cat]', root).forEach((x) => x.classList.toggle('on', x === el));
    });
    $$('[data-starter]', root).forEach((el) => el.onclick = () => {
      const st = starterById(el.dataset.starter); if (!st) return;
      starter = st.id; Object.assign(draft, st.look);
      if (!draft.board.headline || draft.board.headline === 'Welcome to our HQ') draft.board.headline = st.headline;
      $$('[data-starter]', root).forEach((x) => x.classList.toggle('on', x === el));
      refresh();
    });
    $$('[data-tpl]', root).forEach((el) => el.onclick = () => {
      const tp = TEMPLATES.find((x) => x.id === el.dataset.tpl); Object.assign(draft, { template: tp.id, facade: tp.facade, windows: tp.windows });
      $$('[data-tpl]', root).forEach((x) => x.classList.toggle('on', x === el)); refresh();
    });
    $$('[data-pal]', root).forEach((el) => el.onclick = () => {
      const [p, a] = el.dataset.pal.split(','); draft.primary = p; draft.accent = a;
      $('#b_primary', root).value = p; $('#b_accent', root).value = a;
      $$('[data-pal]', root).forEach((x) => x.classList.toggle('on', x === el)); refresh();
    });
    for (const k of ['primary', 'accent', 'trim', 'glow']) on('#b_' + k, 'input', (e) => { draft[k] = e.target.value; refresh(); });
    $$('[data-k]', root).forEach((el) => el.onclick = () => {
      draft[el.dataset.k] = el.dataset.v;
      $$(`[data-k="${el.dataset.k}"]`, root).forEach((x) => x.classList.toggle('on', x === el)); refresh();
    });
    const floors = (n) => { draft.floors = Math.max(1, Math.min(allowed, n)); body(); refresh(); };
    on('#b_minus', 'click', () => floors(draft.floors - 1));
    on('#b_plus', 'click', () => { if (draft.floors >= allowed) return toast(`Floor ${draft.floors + 1} needs more floors unlocked.`, ''); floors(draft.floors + 1); });
    on('#b_more', 'click', () => { close(); app.openEditor(bid, 'grow'); });
    on('#b_bh', 'input', (e) => { draft.board.headline = e.target.value; });
    on('#b_ba', 'input', (e) => { draft.board.announcement = e.target.value; });
    for (const [a, k] of [['pn', 'name'], ['pp', 'price'], ['pu', 'url']]) $$(`[data-${a}]`, root).forEach((el) => el.addEventListener('input', () => {
      const i = +el.dataset[a];
      while (draft.products.length <= i) draft.products.push({ name: '', price: '', url: '', desc: '', badge: '', floor: Math.min(2, draft.floors), image: null });
      draft.products[i][k] = el.value;
      $('#bNext', root).textContent = draft.products.some((p) => p.name) ? 'Next' : 'Skip';
    }));
  }
  function go(n) {
    if (n > 0 && at === 0 && !draft.name.trim()) { toast('Give your HQ a name first.', 'bad'); $('#b_name', root)?.focus(); return; }
    at = Math.max(0, Math.min(STEPS.length - 1, at + n)); body();
  }
  async function build() {
    if (!draft.name.trim()) { at = 0; body(); return toast('Give your HQ a name first.', 'bad'); }
    const btn = $('#bNext', root); btn.disabled = true; btn.textContent = 'Building…';
    const patch = { ...draft, products: draft.products.filter((p) => p.name && p.name.trim()) };
    try {
      const wasOpen = !!b.openedAt;
      await app.api.save(bid, patch);
      await app.reload();
      close();
      app.watchBuild(bid, !wasOpen);
      onDone?.();
    } catch (x) { toast(x.message, 'bad'); btn.disabled = false; btn.textContent = 'Build my HQ'; }
  }
  function close() {
    preview.dispose();
    root.remove();
    document.body.classList.remove('building');
    removeEventListener('keydown', onKey, true);
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (!e.target.closest('input,textarea,select')) e.stopPropagation(); // keep WASD out of the game while designing
  }
  addEventListener('keydown', onKey, true);
  $('#bClose', root).onclick = close;
  $('#bBack', root).onclick = () => go(-1);
  $('#bNext', root).onclick = () => (at === STEPS.length - 1 ? build() : go(1));
  $$('.bDot', root).forEach((d) => d.onclick = () => { if (+d.dataset.go > 0 && !draft.name.trim()) return toast('Give your HQ a name first.', 'bad'); at = +d.dataset.go; body(); });
  body();
  return { close };
}
