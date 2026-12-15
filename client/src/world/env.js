import * as THREE from 'three';
import panorama from '../../assets/sky.webp';
import { cityReflection } from './facades.js';
import { rng } from './geo.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const DAY_LEN = 600; // seconds for a full day in the city

export function createEnv(renderer, scene, camera, { quality = 'high' } = {}) {
  // Put the sun in the same sector of the sky as the key light. The horizon
  // grades into the same haze as the skyline, even from the flight ceiling.
  let loaded, lighting;
  const ready = new Promise(resolve => { loaded = resolve; });
  const skyMap = new THREE.TextureLoader().load(panorama, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d'), random = rng('reflection');
    g.drawImage(tex.image, 0, 0, c.width, c.height);
    // A compact city probe. Dark verticals crossing the horizon give polished
    // metal and glass a skyline to reflect, even behind the camera.
    g.fillStyle = '#546476'; g.fillRect(0, 134, 512, 122);
    for (let x = 0; x < 512;) {
      const w = 4 + Math.round(random() * 12), h = 5 + Math.round(random() ** 2 * 44);
      g.fillStyle = ['#9da6a6', '#53677a', '#a6b7c5', '#414656'][Math.floor(random() * 4)];
      g.fillRect(x, 135 - h, w - 1, h);
      g.fillStyle = 'rgba(21,30,45,0.48)';
      for (let y = 136 - h; y < 135; y += 2) g.fillRect(x, y, w - 1, 1);
      x += w;
    }
    const probe = new THREE.CanvasTexture(c);
    probe.colorSpace = THREE.SRGBColorSpace;
    probe.wrapS = THREE.RepeatWrapping;
    cityReflection.value = probe.clone();
    probe.mapping = THREE.EquirectangularReflectionMapping;
    lighting = probe;
    if (quality === 'high') scene.environment = lighting;
    loaded();
  }, undefined, loaded);
  const U = {
    skyMap: { value: skyMap }, haze: { value: new THREE.Color() },
    night: { value: 0 }, dusk: { value: 0 }, angle: { value: 0 },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2600, 48, 24), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D skyMap;
      uniform float night, dusk, angle;
      uniform vec3 haze;
      void main() {
        vec3 v = normalize(ray);
        float u = atan(v.z, v.x) * 0.15915494 + angle;
        float h = max(v.y, 0.);
        vec3 clouds = texture2D(skyMap, vec2(u, .5 + asin(h) * .40)).rgb;
        float warmth = smoothstep(.34, .67, clouds.r);
        vec3 daylight = mix(vec3(.065, .395, .9) * (clouds.b + .28), vec3(1., 1.07, 1.12) * clouds * 1.43, warmth);
        daylight = mix(daylight, clouds * vec3(.82, 1.3, 1.8), .3);
        daylight = mix(daylight, vec3(1., .48, .22) * clouds, dusk * .78);
        vec3 dark = vec3(.001, .005, .023) + clouds * vec3(.012, .019, .045);
        gl_FragColor = vec4(mix(haze, mix(daylight, dark, night), smoothstep(-.02, .115, h)), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = 100; scene.add(sky);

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

  const hemi = new THREE.HemisphereLight(0xdfefff, 0x8792a0, 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.27;
  scene.add(sun, sun.target);
  scene.fog = new THREE.FogExp2(0xcfe0ea, 0.00142);

  // Post-processing: bloom makes screens, neon and headlights glow at night.
  let composer = null, bloom = null;
  const setQuality = (q) => {
    quality = q;
    scene.environment = quality === 'high' && lighting ? lighting : null;
    renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'high' ? 1.6 : 1));
    sun.shadow.autoUpdate = q === 'high';
    sun.shadow.needsUpdate = true;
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
  const fogDay = new THREE.Color(0xb5d6ee), fogDusk = new THREE.Color(0xe3b391), fogNight = new THREE.Color(0x0b1733);
  const sunWarm = new THREE.Color(0xffb27a), sunNoon = new THREE.Color(0xffe7c2), moonCol = new THREE.Color(0x9fb4d9);
  let clockT = DAY_LEN * 0.36; // start mid-morning
  let night = 0;
  const state = { night: 0, elev: 1, timeLabel: '' };

  const lastFocus = new THREE.Vector3(Infinity,Infinity,Infinity);
  let shadowAge = 0;
  function update(dt, focus) {
    if (quality === 'low' && focus) {
      // Reuse the previous sun shadow while stationary. Update on a jump
      // before it reaches the screen, and at least ten times a second in motion.
      shadowAge += dt;
      if (lastFocus.distanceToSquared(focus) > 16 || shadowAge >= .1 || dt === 0) {
        sun.shadow.needsUpdate = true;
        lastFocus.copy(focus); shadowAge = 0;
      }
    }
    clockT = (clockT + dt) % DAY_LEN;
    const a = (clockT / DAY_LEN) * Math.PI * 2 - Math.PI / 2; // -pi/2 = midnight, 0 = 6am
    const elev = Math.sin(a + 0.0001);
    const az = Math.cos(a);
    sunDir.set(az * 0.8, Math.max(-0.4, elev), 0.45).normalize();

    night = THREE.MathUtils.clamp((0.08 - elev) * 5, 0, 1);
    const dusk = THREE.MathUtils.clamp(1 - Math.abs(elev - 0.05) * 5, 0, 1);
    scene.fog.color.copy(fogDay).lerp(fogDusk, dusk * 0.7).lerp(fogNight, night);
    U.angle.value = .602 - Math.atan2(sunDir.z, sunDir.x) / (Math.PI * 2);
    U.night.value = night; U.dusk.value = dusk; U.haze.value.copy(scene.fog.color);
    scene.fog.density = (focus?.y > 0 ? .00138 - Math.min(.00045, focus.y * .0000015) : .00138) + night * .00017;

    // Sun by day, a cool moon light by night (so the city is never pitch black).
    const fx = focus ? focus.x : 0, fz = focus ? focus.z : 0;
    const aerial = (focus?.y || 0) > 25;
    const shadowRadius = aerial ? 350 : 144;
    if (sun.shadow.camera.right !== shadowRadius) shadowBox(shadowRadius);
    if (elev > -0.05) {
      sun.position.set(fx + sunDir.x * 400, Math.max(30, sunDir.y * 400), fz + sunDir.z * 400);
      sun.color.copy(sunWarm).lerp(sunNoon, THREE.MathUtils.clamp(elev * 2.5, 0, 1));
      sun.intensity = 0.18 + THREE.MathUtils.clamp(elev * 3.8, 0, 1) * 3.05;
    } else {
      sun.position.set(fx - sunDir.x * 400, 300, fz - sunDir.z * 400);
      sun.color.copy(moonCol); sun.intensity = 0.35;
    }
    sun.target.position.set(fx, 0, fz);
    hemi.intensity = 0.63 + (1 - night) * (lighting && quality === 'high' ? .81 : 1.23);
    hemi.color.set(night > 0.5 ? 0x5b6f99 : 0xcbe3ff);
    scene.environmentIntensity = 0.22 + (1 - night) * 0.88;
    renderer.toneMappingExposure = 0.99 + night * 0.14;
    stars.visible = moon.visible = night > .03;
    starM.opacity = night * 0.9;
    moon.material.opacity = night;
    moon.position.set(fx - sunDir.x * 1300, 500, fz - sunDir.z * 1300 - 400);
    stars.position.set(fx, 0, fz); sky.position.set(fx, 0, fz);
    if (bloom) bloom.strength = 0.15 + night * 0.4;

    const mins = Math.floor(((clockT / DAY_LEN) * 1440 + 0) % 1440);
    state.timeLabel = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    state.night = night; state.elev = elev;
    return state;
  }

  function render() {
    // The glow pass is visible at dusk. Skip its framebuffer and blur passes in daylight.
    if (composer && quality === 'high' && night > 0.05) composer.render(); else renderer.render(scene, camera);
  }
  // Jump to a time of day: 'day' (10:30) or 'night' (21:00).
  function setTime(which) { sun.shadow.needsUpdate = true; clockT = DAY_LEN * (which === 'night' ? 21 / 24 : 10.5 / 24);  }
  function shadowBox(r) { Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 1000 }); sun.shadow.camera.updateProjectionMatrix(); }
  shadowBox(195);
  setQuality(quality);
  return { ready, update, render, resize, setQuality, setTime, get quality() { return quality; }, state, sun, hemi };
}
