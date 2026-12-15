// Street-level reasons to walk somewhere new.
// 1) Coin crates: a glowing crate with a light beam at a few HQ doors each day (the same for everyone).
//    Walking up to one collects it. A visible beam works as a landmark you can steer toward (Lynch 1960).
// 2) Deal A-boards: a sidewalk sign outside every HQ with a live City Deal ("FREE" in green when it is free).
//    It is the street-shop cue people already know, and it tells a passer-by there is a reason to step in.
import * as THREE from 'three';

function boardTexture(deal) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = '#16181c'; g.fillRect(0, 0, 256, 320);
  g.strokeStyle = '#8b6a3e'; g.lineWidth = 14; g.strokeRect(7, 7, 242, 306);
  g.fillStyle = deal.free ? '#2fd38a' : '#ffcc4d';
  g.font = '800 64px "Space Grotesk", Inter, sans-serif'; g.textAlign = 'center';
  g.fillText(deal.free ? 'FREE' : 'DEAL', 128, 86);
  g.fillStyle = '#f4f1ea'; g.font = '600 25px Inter, sans-serif';
  const words = String(deal.title).split(/\s+/); const lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > 214 && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  lines.slice(0, 5).forEach((l, i) => g.fillText(l, 128, 132 + i * 32));
  g.fillStyle = '#9aa0a6'; g.font = '500 18px Inter, sans-serif'; g.fillText('Step inside to unlock', 128, 296);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function createDrops(scene) {
  const group = new THREE.Group(); group.name = 'drops'; scene.add(group);
  const crateGeo = new THREE.BoxGeometry(0.9, 0.7, 0.9);
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7, metalness: 0.1 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xffc23d, emissive: 0xffa400, emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.3 });
  const coinGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.07, 28);
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xffd24a, emissive: 0xffa800, emissiveIntensity: 0.9, metalness: 0.9, roughness: 0.25 });
  const beamGeo = new THREE.CylinderGeometry(0.35, 0.9, 60, 16, 1, true); beamGeo.translate(0, 30, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const sponsorBeamMat = beamMat.clone(); sponsorBeamMat.color.set(0xffe27a); sponsorBeamMat.opacity = 0.3;
  const ringGeo = new THREE.RingGeometry(1.1, 1.35, 40); ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.7, depthWrite: false });

  const crates = new Map(); // bid -> { g, coin, ring, x, z, sponsored, taken }
  const boards = new Map(); // bid -> { g, key }
  const boardGeo = new THREE.PlaneGeometry(0.8, 1.0);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x5b4126, roughness: 0.8 });
  const legGeo = new THREE.BoxGeometry(0.05, 1.25, 0.05);

  function makeCrate(x, z, y, sponsored) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const box = new THREE.Mesh(crateGeo, crateMat); box.position.y = 0.35; box.castShadow = true; g.add(box);
    for (const yy of [0.08, 0.62]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.07, 0.94), bandMat); b.position.y = yy; g.add(b); }
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 0.07), bandMat); p.position.set(sx * 0.44, 0.35, sz * 0.44); g.add(p); }
    const coin = new THREE.Mesh(coinGeo, coinMat); coin.rotation.x = Math.PI / 2; coin.position.y = 1.35; g.add(coin);
    const beam = new THREE.Mesh(beamGeo, sponsored ? sponsorBeamMat : beamMat); beam.renderOrder = 2; g.add(beam);
    const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.y = 0.03; g.add(ring);
    return { g, coin, ring, beam };
  }

  function makeBoard(deal) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ map: boardTexture(deal), roughness: 0.85 });
    for (const s of [1, -1]) {
      const face = new THREE.Mesh(boardGeo, mat); face.position.set(0, 0.68, s * 0.17); face.rotation.x = -s * 0.24; if (s < 0) face.rotation.y = Math.PI; g.add(face);
      for (const lx of [-0.42, 0.42]) { const l = new THREE.Mesh(legGeo, frameMat); l.position.set(lx, 0.62, s * 0.15); l.rotation.x = -s * 0.24; g.add(l); }
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  return {
    // list: [{ bid, sponsored }]; doorOf(bid) -> { x, z, yaw } ; taken: Set of bids already collected today
    setDrops(list, doorOf, groundY, taken) {
      const want = new Set(list.map((d) => d.bid));
      for (const [bid, c] of crates) if (!want.has(bid)) { group.remove(c.g); crates.delete(bid); }
      for (const d of list) {
        if (crates.has(d.bid)) { crates.get(d.bid).taken = taken.has(d.bid); continue; }
        const door = doorOf(d.bid); if (!door) continue;
        const x = door.x + 3.2, z = door.z;
        const c = makeCrate(x, z, groundY(x, z), d.sponsored);
        group.add(c.g);
        crates.set(d.bid, { ...c, x, z, sponsored: d.sponsored, taken: taken.has(d.bid) });
      }
    },
    setDeals(buildings, doorOf, groundY) {
      const want = new Set();
      for (const b of buildings) {
        if (!b.deal) continue;
        want.add(b.id);
        const key = b.deal.title + b.deal.free;
        const cur = boards.get(b.id);
        if (cur && cur.key === key) continue;
        if (cur) { group.remove(cur.g); cur.g.traverse((o) => o.material?.map?.dispose()); }
        const door = doorOf(b.id); if (!door) continue;
        const g = makeBoard(b.deal);
        const x = door.x - 3.0, z = door.z;
        g.position.set(x, groundY(x, z), z); g.rotation.y = door.yaw + Math.PI / 2;
        group.add(g); boards.set(b.id, { g, key });
      }
      for (const [bid, cur] of boards) if (!want.has(bid)) { group.remove(cur.g); boards.delete(bid); }
    },
    // Returns the bid of an untaken crate within reach of `pos`, or null.
    update(dt, t, pos, reach) {
      let hit = null;
      for (const [bid, c] of crates) {
        c.g.visible = !c.taken; c.beam.visible = !!pos;
        if (c.taken) continue;
        c.coin.rotation.z = t * 2.4; c.coin.position.y = 1.35 + Math.sin(t * 2.2 + c.x) * 0.12;
        const s = 1 + ((t * 0.8 + c.x * 0.01) % 1) * 0.6; c.ring.scale.set(s, 1, s); c.ring.material.opacity = 0.7 * (1.6 - s) / 0.6;
        if (pos && Math.hypot(pos.x - c.x, pos.z - c.z) < reach) hit = bid;
      }
      return hit;
    },
    markTaken(bid) { const c = crates.get(bid); if (c) c.taken = true; },
    positions() { return [...crates.values()].filter((c) => !c.taken).map((c) => ({ x: c.x, z: c.z, sponsored: c.sponsored })); },
    group,
  };
}
