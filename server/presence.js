// Live presence: where everyone is, five times a second. Each person gets the 60 people nearest
// to them, found through a 100 m grid instead of sorting the whole city for every player, so the
// cost grows with the crowd around you, not with the square of everyone online.
import crypto from 'node:crypto';

const CELL = 100, NEAR = 60;
const MODES = ['walk', 'bike', 'car', 'jet'];

export function createPresence({ limit = 550, max = 2000 } = {}) {
  const players = new Map(); // ws -> state
  const clamp = (v) => Math.max(-limit, Math.min(limit, v));
  return {
    count: () => players.size,
    join(ws, { name, avatar, equip }) {
      if (players.size >= max) return false;
      players.set(ws, {
        id: crypto.randomBytes(4).toString('hex'), name: name || 'Guest', avatar: avatar || { body: '#888888', head: '#f1c27d' },
        equip: equip || {}, x: 0, z: 40, y: 0, r: 0, inside: true, m: 'walk', last: Date.now(), json: '',
      });
      return true;
    },
    leave(ws) { players.delete(ws); },
    message(ws, raw) {
      const st = players.get(ws); if (!st) return;
      let d; try { d = JSON.parse(raw); } catch { return; }
      if (d.t !== 'pos' || !Number.isFinite(d.x) || !Number.isFinite(d.z)) return;
      st.x = clamp(d.x); st.z = clamp(d.z);
      st.r = Number.isFinite(d.r) ? Math.round(d.r * 100) / 100 : 0;
      st.inside = !!d.inside;
      st.m = MODES.includes(d.m) ? d.m : 'walk';
      st.y = Math.max(0, Math.min(450, Number(d.y) || 0));
      st.last = Date.now();
    },
    tick() {
      if (!players.size) return;
      const grid = new Map(), list = [];
      for (const [ws, p] of players) {
        // serialise each person once per tick, not once per receiver
        p.json = JSON.stringify({ id: p.id, name: p.name, avatar: p.avatar, x: p.x, z: p.z, y: p.y, r: p.r, inside: p.inside, m: p.m, equip: p.equip });
        const k = Math.floor(p.x / CELL) + ':' + Math.floor(p.z / CELL);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(p);
        list.push([ws, p]);
      }
      const count = players.size;
      for (const [ws, me] of list) {
        if (ws.readyState !== 1 || ws.bufferedAmount > 256 * 1024) continue; // skip slow connections this tick
        const cx = Math.floor(me.x / CELL), cz = Math.floor(me.z / CELL);
        let near = [];
        for (let r = 1; r <= 12 && near.length < NEAR; r += 2) {
          near = [];
          for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) {
            const cell = grid.get(i + ':' + j); if (cell) for (const p of cell) if (p !== me) near.push(p);
          }
          if (near.length >= NEAR || r >= 11) break;
        }
        if (near.length > NEAR) near = near.map((p) => [p, (p.x - me.x) ** 2 + (p.z - me.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, NEAR).map((a) => a[0]);
        ws.send(`{"t":"state","count":${count},"players":[${near.map((p) => p.json).join(',')}]}`);
      }
    },
  };
}
