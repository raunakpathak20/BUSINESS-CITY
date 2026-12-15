// Sky, sun, fog, reflections and bloom. A physical sky model (Preetham) drives the light colour,
// and the same sky is baked into an environment map so glass towers and car paint reflect it.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const DAY_LEN = 600; // seconds for a full day in the city

export function createEnv(renderer, scene, camera, { quality = 'high' } = {}) {
  const sky = new Sky();
  sky.scale.setScalar(1800);
  const U = sky.material.uniforms;
  U.turbidity.value = 5.5; U.rayleigh.value = 1.35; U.mieCoefficient.value = 0.004; U.mieDirectionalG.value = 0.82;
  scene.add(sky);

  // Stars and moon for the night.
  const starG = new THREE.BufferGeometry(); const sp = [];
  for (let i = 0; i < 1400; i++) {
    const u = Math.random() * Math.PI * 2, v = Math.random() * 0.9 + 0.08;
    const r = 1500; sp.push(Math.cos(u) * Math.cos(v) * r, Math.sin(v) * r, Math.sin(u) * Math.cos(v) * r);
  }
  starG.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starM = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new THREE.Points(starG, starM); scene.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(26, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf3f0e6, fog: false, transparent: true, opacity: 0 }));
  scene.add(moon);

  const hemi = new THREE.HemisphereLight(0xdfefff, 0x5d6650, 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(0xcfe0ea, 320, 1250);

  // Environment map baked from the sky (re-baked as the sun moves).
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new Sky(); envSky.scale.setScalar(100); envScene.add(envSky);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 24), new THREE.MeshBasicMaterial({ color: 0x5a5f63 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -2; envScene.add(ground);
  let envRT = null;
  const bake = () => {
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) envSky.material.uniforms[k].value = U[k].value;
    envSky.material.uniforms.sunPosition.value.copy(U.sunPosition.value);
    const old = envRT; envRT = pmrem.fromScene(envScene, 0, 1, 1000); scene.environment = envRT.texture;
    old?.dispose();
  };

  // Post-processing: bloom makes screens, neon and headlights glow at night.
  let composer = null, bloom = null;
  const setQuality = (q) => {
    quality = q;
    renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'high' ? 2 : 1));
    sun.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
    sun.shadow.map?.dispose(); sun.shadow.map = null;
    if (q === 'high' && !composer) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.82);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
    }
    resize();
  };
  const resize = () => {
    const w = renderer.domElement.clientWidth || innerWidth, h = renderer.domElement.clientHeight || innerHeight;
    if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  };

  const sunDir = new THREE.Vector3();
  const fogDay = new THREE.Color(0xc9dbe6), fogDusk = new THREE.Color(0xe3b391), fogNight = new THREE.Color(0x0c1420);
  const sunWarm = new THREE.Color(0xffb27a), sunNoon = new THREE.Color(0xfff6ea), moonCol = new THREE.Color(0x9fb4d9);
  let clockT = DAY_LEN * 0.36; // start mid-morning
  let lastBake = -1, night = 0;
  const state = { night: 0, elev: 1, timeLabel: '' };

  function update(dt, focus) {
    clockT = (clockT + dt) % DAY_LEN;
    const a = (clockT / DAY_LEN) * Math.PI * 2 - Math.PI / 2; // -pi/2 = midnight, 0 = 6am
    const elev = Math.sin(a + 0.0001);
    const az = Math.cos(a);
    sunDir.set(az * 0.8, Math.max(-0.4, elev), 0.45).normalize();
    U.sunPosition.value.copy(sunDir);
    night = THREE.MathUtils.clamp((0.08 - elev) * 5, 0, 1);
    const dusk = THREE.MathUtils.clamp(1 - Math.abs(elev - 0.05) * 5, 0, 1);
    scene.fog.color.copy(fogDay).lerp(fogDusk, dusk * 0.7).lerp(fogNight, night);
    U.rayleigh.value = 1.35 + dusk * 1.2;

    // Sun by day, a cool moon light by night (so the city is never pitch black).
    const fx = focus ? focus.x : 0, fz = focus ? focus.z : 0;
    if (elev > -0.05) {
      sun.position.set(fx + sunDir.x * 400, Math.max(30, sunDir.y * 400), fz + sunDir.z * 400);
      sun.color.copy(sunWarm).lerp(sunNoon, THREE.MathUtils.clamp(elev * 2.5, 0, 1));
      sun.intensity = 0.15 + THREE.MathUtils.clamp(elev * 4, 0, 1) * 2.1;
    } else {
      sun.position.set(fx - sunDir.x * 400, 300, fz - sunDir.z * 400);
      sun.color.copy(moonCol); sun.intensity = 0.35;
    }
    sun.target.position.set(fx, 0, fz);
    hemi.intensity = 0.22 + (1 - night) * 0.33;
    hemi.color.set(night > 0.5 ? 0x5b6f99 : 0xdfefff);
    scene.environmentIntensity = 0.12 + (1 - night) * 0.33;
    renderer.toneMappingExposure = 0.78 + night * 0.3;
    starM.opacity = night * 0.9;
    moon.material.opacity = night;
    moon.position.set(fx - sunDir.x * 1300, 500, fz - sunDir.z * 1300 - 400);
    stars.position.set(fx, 0, fz); sky.position.set(fx, 0, fz);
    if (bloom) bloom.strength = 0.15 + night * 0.4;

    // Re-bake reflections when the light has changed noticeably.
    const step = Math.round(clockT / (DAY_LEN / 48));
    if (step !== lastBake) { lastBake = step; bake(); }

    const mins = Math.floor(((clockT / DAY_LEN) * 1440 + 0) % 1440);
    state.timeLabel = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    state.night = night; state.elev = elev;
    return state;
  }

  function render() {
    if (composer && quality === 'high') composer.render(); else renderer.render(scene, camera);
  }
  // Jump to a time of day: 'day' (10:30) or 'night' (21:00).
  function setTime(which) { clockT = DAY_LEN * (which === 'night' ? 21 / 24 : 10.5 / 24); lastBake = -1; }
  function shadowBox(r) { Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 1000 }); sun.shadow.camera.updateProjectionMatrix(); }
  shadowBox(150);
  setQuality(quality);
  return { update, render, resize, setQuality, setTime, get quality() { return quality; }, state, sun, hemi };
}
