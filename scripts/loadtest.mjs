// Load test: many people in the city at once.
//   node scripts/loadtest.mjs [baseUrl] [people] [seconds]
//   node scripts/loadtest.mjs http://localhost:8080 150 30
// Each simulated person loads the page and the city like a browser does, opens the live-presence
// WebSocket, walks around sending its position 4 times a second (like the real client) and
// sometimes opens an HQ. At the end it prints how fast the server answered and how far behind
// the presence updates ran. Run it against your own server, never someone else's.
import WebSocket from 'ws';

const base = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
const PEOPLE = Number(process.argv[3] || 150);
const SECONDS = Number(process.argv[4] || 30);
const wsUrl = base.replace(/^http/, 'ws') + '/ws';

const timings = { page: [], city: [], building: [] };
let errors = 0, states = 0, gaps = [], maxPlayersSeen = 0, wsOpen = 0, wsFailed = 0;
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
async function timed(kind, url) {
  const t = performance.now();
  try {
    const r = await fetch(url, { headers: { 'Accept-Encoding': 'br, gzip' } });
    await r.arrayBuffer();
    if (!r.ok) errors++;
    timings[kind].push(performance.now() - t);
    return r;
  } catch { errors++; return null; }
}

async function person(k) {
  await new Promise((r) => setTimeout(r, Math.random() * 3000)); // people do not all arrive in the same millisecond
  await timed('page', base + '/');
  const r = await timed('city', base + '/api/city');
  let ids = [];
  try { ids = r ? (await fetch(base + '/api/city').then((x) => x.json())).buildings.map((b) => b.id) : []; } catch {}
  return new Promise((resolve) => {
    const ws = new WebSocket(wsUrl);
    let x = (Math.random() - 0.5) * 600, z = (Math.random() - 0.5) * 600, h = Math.random() * 6.28, last = 0, timer;
    const end = setTimeout(() => { clearInterval(timer); ws.close(); resolve(); }, SECONDS * 1000);
    ws.on('open', () => {
      wsOpen++;
      timer = setInterval(() => {
        h += (Math.random() - 0.5) * 0.4; x += Math.sin(h) * 1.5; z += Math.cos(h) * 1.5;
        ws.send(JSON.stringify({ t: 'pos', x, z, y: 0, r: h, inside: false, m: k % 7 === 0 ? 'car' : 'walk' }));
        if (ids.length && Math.random() < 0.01) timed('building', base + '/api/buildings/' + ids[Math.floor(Math.random() * ids.length)]);
      }, 250);
    });
    ws.on('message', (m) => {
      const d = JSON.parse(m); if (d.t !== 'state') return;
      states++; maxPlayersSeen = Math.max(maxPlayersSeen, d.count);
      const now = performance.now(); if (last) gaps.push(now - last); last = now;
    });
    ws.on('error', () => { wsFailed++; clearTimeout(end); clearInterval(timer); resolve(); });
  });
}

console.log(`Load test: ${PEOPLE} people for ${SECONDS} s against ${base}`);
const t0 = performance.now();
await Promise.all(Array.from({ length: PEOPLE }, (_, k) => person(k)));
const health = await fetch(base + '/api/health').then((r) => r.json()).catch(() => ({}));
const line = (k) => `${k.padEnd(9)} n=${String(timings[k].length).padEnd(5)} median ${pct(timings[k], 0.5).toFixed(0)} ms · p95 ${pct(timings[k], 0.95).toFixed(0)} ms`;
console.log(line('page')); console.log(line('city')); console.log(line('building'));
console.log(`presence  sockets ${wsOpen}/${PEOPLE} (failed ${wsFailed}) · updates ${states} · gap median ${pct(gaps, 0.5).toFixed(0)} ms, p95 ${pct(gaps, 0.95).toFixed(0)} ms (target 200) · most online ${maxPlayersSeen}`);
console.log(`errors ${errors} · server memory ${health.memoryMb ?? '?'} MB · took ${((performance.now() - t0) / 1000).toFixed(1)} s`);
const ok = errors === 0 && wsFailed === 0 && pct(gaps, 0.95) < 400 && pct(timings.city, 0.95) < 1000;
console.log(ok ? 'PASS: the server kept up.' : 'CHECK: the server fell behind (see above).');
process.exit(ok ? 0 : 1);
