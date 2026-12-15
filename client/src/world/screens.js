// The city's LED screen network. Every screen in the city (on HQs, in Founders Square, on the
// stadium) plays from a few shared channels. Paid screen ads play first and always carry an
// "Ad" label (ASCI and CCPA guidance: ads must be identifiable as ads). When no paid ad is
// booked, the screens run the city's own promos, all of which are true: real plot counts,
// real openings, the real Pitch Battle.
import * as THREE from 'three';
import { SKUS, DISTRICTS, MARKETPLACE_FEE_PCT } from '../../../shared/config.js';

// Slides are laid out on a 512 x 256 grid and drawn at 2x for sharp text. A slide moves only in its
// first seconds (the push transition and its entrance), then holds still: the texture is not
// re-uploaded while nothing changes, and nothing ever flashes to black or flickers.
const W = 512, H = 256, SLIDE = 8; // seconds per slide
const SCALE = 2, TRANS = 0.6, INTRO = 2.9, FPS = 30;
const FONT = '"Space Grotesk", Inter, system-ui, sans-serif';

function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function ease(t) { return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3); }
function fit(g, text, max, size, weight = 700) {
  let s = size; g.font = `${weight} ${s}px ${FONT}`;
  while (g.measureText(text).width > max && s > 12) { s -= 2; g.font = `${weight} ${s}px ${FONT}`; }
  return s;
}
function wrap(g, text, x, y, max, lh, lines = 2) {
  const words = String(text || '').split(/\s+/); let line = '', n = 0;
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > max && line) { g.fillText(line, x, y); y += lh; line = w; if (++n >= lines) return; } else line = t;
  }
  if (line && n < lines) g.fillText(line, x, y);
}
const imgCache = new Map();
function img(src) {
  if (!src) return null;
  if (imgCache.has(src)) return imgCache.get(src);
  const im = new Image(); im.src = src; imgCache.set(src, im); return im;
}

// ---------- Slide designs ----------
function bg(g, a, b, p, t) {
  const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, a); gr.addColorStop(1, b);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}
// Slides used to carry a running progress bar; it forced a texture upload every frame, so it is gone.
function progress() {}
function tag(g, text, x, y, fill, color = '#111') { g.font = `700 16px ${FONT}`; const w = g.measureText(text).width + 20; g.fillStyle = fill; rr(g, x, y, w, 26, 13); g.fill(); g.fillStyle = color; g.fillText(text, x + 10, y + 19); return w; }

function slideAd(g, ad, p, t) {
  bg(g, ad.primary || '#222', ad.accent || '#555', p, t);
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, W, H);
  const k = ease(p * 5);
  const logo = img(ad.logo);
  g.save(); g.globalAlpha = k;
  if (logo && logo.complete && logo.naturalWidth) { g.fillStyle = '#fff'; rr(g, 26, 52, 108, 108, 18); g.fill(); g.drawImage(logo, 34, 60, 92, 92); }
  else { g.fillStyle = ad.accent || '#2f6bff'; rr(g, 26, 52, 108, 108, 18); g.fill(); g.fillStyle = '#fff'; g.font = `700 52px ${FONT}`; g.textAlign = 'center'; g.fillText((ad.name || '?').slice(0, 2).toUpperCase(), 80, 124); g.textAlign = 'left'; }
  g.restore();
  g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
  fit(g, ad.name, W - 180, 44); g.fillText(ad.name, 152 + (1 - k) * 40, 96);
  g.font = `500 22px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.92)'; wrap(g, ad.text, 152, 130, W - 176, 28, 2);
  tag(g, 'Ad', W - 58, 14, 'rgba(255,255,255,0.92)');
  g.font = `600 17px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillText(`Visit their HQ in ${ad.district || 'Business City'}  →`, 26, H - 24);
  progress(g, p);
}

function slideBrand(g, b, p, t) {
  bg(g, b.primary || '#222', b.accent || '#444', p, t);
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, W, H);
  const logo = img(b.logo);
  if (logo && logo.complete && logo.naturalWidth) { g.fillStyle = '#fff'; rr(g, W / 2 - 46, 24, 92, 92, 16); g.fill(); g.drawImage(logo, W / 2 - 40, 30, 80, 80); }
  g.fillStyle = '#fff'; g.textAlign = 'center';
  fit(g, b.name, W - 60, 46); g.fillText(b.name, W / 2, 162);
  g.font = `500 20px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.9)'; wrap(g, b.tagline || 'Now open in Business City', W / 2, 196, W - 60, 24, 1);
  g.font = `600 15px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.75)';
  g.fillText(b.hiring ? 'We are hiring · walk in' : b.products ? `${b.products} products inside · walk in` : 'Walk in and say hi', W / 2, 228);
  g.textAlign = 'left';
  progress(g, p);
}

// The city's own promos. Text is true by construction: counts and names come from live data.
function housePromos(city) {
  const list = [];
  const avail = city.counts ? city.counts.available : 0;
  list.push((g, p, t) => {
    bg(g, '#0c1b2a', '#123e63', p, t);
    // skyline silhouette rising
    const k = ease(p * 3);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    [40, 90, 60, 130, 80, 110, 50, 140, 70, 100].forEach((hh, i) => g.fillRect(250 + i * 25, H - 20 - hh * k, 20, hh * k));
    g.fillStyle = '#b8f5d0'; g.font = `700 16px ${FONT}`; g.fillText('BUSINESS CITY', 26, 40);
    g.fillStyle = '#fff'; g.font = `700 38px ${FONT}`; g.fillText('Your startup', 26, 92); g.fillText('deserves an address.', 26, 134);
    g.font = `500 19px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillText(`Claim a free HQ plot · ${avail} plots open`, 26, 176);
    tag(g, 'Free · 2 floors included', 26, 196, '#b8f5d0');
    progress(g, p, '#b8f5d0');
  });
  list.push((g, p, t) => {
    bg(g, '#1a0f2e', '#5b2a86', p, t);
    g.fillStyle = '#f2b705'; g.font = `700 16px ${FONT}`; g.fillText('PITCH STADIUM · THIS WEEK', 26, 40);
    g.fillStyle = '#fff'; g.font = `700 42px ${FONT}`; g.fillText('Pitch Battle', 26, 96);
    g.font = `500 21px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillText('Founders pitch. The city votes.', 26, 132); g.fillText('One vote per person, every week.', 26, 160);
    g.fillStyle = '#e5484d'; g.beginPath(); g.arc(W - 60, 50, 10, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = `700 15px ${FONT}`; g.fillText('LIVE', W - 44, 56);
    tag(g, 'Vote at the stadium  →', 26, 192, '#f2b705');
    progress(g, p, '#f2b705');
  });
  list.push((g, p, t) => {
    bg(g, '#2a1d07', '#6b4f12', p, t);
    g.fillStyle = '#f2d57e'; g.font = `700 16px ${FONT}`; g.fillText('AUCTION HOUSE', 26, 40);
    g.fillStyle = '#fff'; g.font = `700 38px ${FONT}`; g.fillText('Buy a business', 26, 92); g.fillText('that already works.', 26, 134);
    g.font = `500 19px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillText('Startups for sale · data rooms · direct inquiries', 26, 172);
    tag(g, `${MARKETPLACE_FEE_PCT}% success fee, only on a closed deal`, 26, 192, '#f2d57e');
    progress(g, p, '#f2d57e');
  });
  list.push((g, p, t) => {
    bg(g, '#111', '#333', p, t);
    const k = ease(p * 4);
    g.fillStyle = '#fff'; g.font = `700 16px ${FONT}`; g.fillText('ADVERTISE ON THIS SCREEN', 26, 40);
    g.font = `700 40px ${FONT}`; g.fillText('Your brand here.', 26 + (1 - k) * 30, 96);
    g.font = `500 20px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillText('Every LED screen in the city, for 7 days.', 26, 134);
    g.fillStyle = '#b8f5d0'; g.font = `700 30px ${FONT}`; g.fillText(`₹${SKUS.screenAd.price.toLocaleString('en-IN')} / week`, 26, 182);
    g.font = `500 15px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillText('Book it from your HQ editor → Grow', 26, 214);
    progress(g, p);
  });
  list.push((g, p, t) => {
    bg(g, '#06281f', '#0b5d45', p, t);
    g.fillStyle = '#b8f5d0'; g.font = `700 16px ${FONT}`; g.fillText('DAILY QUESTS', 26, 40);
    g.fillStyle = '#fff'; g.font = `700 38px ${FONT}`; g.fillText('Explore. Earn coins.', 26, 92);
    g.font = `500 20px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.88)';
    g.fillText('Visit 5 HQs  ·  +50 coins', 26, 132); g.fillText('Walk 3 districts  ·  +30 coins', 26, 160);
    g.fillText('Spend coins on real founder perks', 26, 188);
    progress(g, p, '#b8f5d0');
  });
  list.push((g, p, t) => {
    bg(g, '#0e1a3a', '#2f6bff', p, t);
    g.fillStyle = '#fff'; g.font = `700 16px ${FONT}`; g.fillText('TRUST', 26, 40);
    g.font = `700 40px ${FONT}`; g.fillText('Get verified ✓', 26, 96);
    g.font = `500 20px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillText('Prove you own your domain with one DNS', 26, 134); g.fillText('record. Visitors see the tick.', 26, 160);
    progress(g, p);
  });
  // Live data: latest openings and the top of the skyline
  const opened = (city.buildings || []).filter((b) => b.name && b.name !== 'Coming soon').slice(-6);
  const latest = (city.buildings || []).filter((b) => b.opening)[0] || opened[opened.length - 1];
  if (latest) list.push((g, p, t) => {
    bg(g, latest.primary || '#222', latest.accent || '#444', p, t);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#b8f5d0'; g.font = `700 16px ${FONT}`; g.fillText(latest.opening ? 'GRAND OPENING' : 'NOW OPEN', 26, 40);
    g.fillStyle = '#fff'; fit(g, latest.name, W - 52, 44); g.fillText(latest.name, 26, 100);
    g.font = `500 20px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.9)'; wrap(g, latest.tagline || '', 26, 136, W - 52, 26, 2);
    g.font = `600 16px ${FONT}`; g.fillText(`${DISTRICTS[latest.district] ? DISTRICTS[latest.district].name : ''}  ·  walk in and say hi`, 26, 210);
    progress(g, p);
  });
  const top = (city.buildings || []).filter((b) => b.crown).sort((a, b) => a.crown - b.crown);
  if (top.length) list.push((g, p, t) => {
    bg(g, '#1b1406', '#3d2c06', p, t);
    g.fillStyle = '#f2d57e'; g.font = `700 16px ${FONT}`; g.fillText('THE SKYLINE · TOP HQs THIS WEEK', 26, 40);
    top.slice(0, 3).forEach((b, i) => {
      const k = ease(p * 4 - i * 0.3);
      g.globalAlpha = k; g.fillStyle = i === 0 ? '#f2d57e' : '#fff'; g.font = `700 ${i === 0 ? 34 : 26}px ${FONT}`;
      g.fillText(`${i + 1}.  ${b.name}`, 26, 92 + i * 44); g.globalAlpha = 1;
    });
    g.font = `500 15px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillText('Ranked by visits, reviews and activity. Not for sale.', 26, 226);
    progress(g, p, '#f2d57e');
  });
  return list;
}

// A city "info" slide like a real square's screen: the clock.
function slideClock(g, p, t, env) {
  bg(g, '#05070a', '#14202e', p, t);
  g.fillStyle = '#fff'; g.font = `700 86px ${FONT}`; g.textAlign = 'center'; g.fillText(env.timeLabel || '--:--', W / 2, 140);
  g.font = `500 20px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText('Business City · Founders Square', W / 2, 186);
  g.textAlign = 'left'; progress(g, p);
}

// The owner's own message ("custom" screen mode): their logo, title and text in their colours.
function slideCustom(g, b, p) {
  const m = b.screenMsg || {};
  const bgc = m.bg || b.primary || '#111111', fg = m.fg || '#ffffff';
  g.fillStyle = bgc; g.fillRect(0, 0, W, H);
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const k = ease(p * 6);
  const logo = img(b.logo);
  const hasLogo = logo && logo.complete && logo.naturalWidth;
  const x0 = hasLogo ? 150 : 30;
  if (hasLogo) { g.fillStyle = '#fff'; rr(g, 26, 40, 104, 104, 18); g.fill(); g.drawImage(logo, 32, 46, 92, 92); }
  g.globalAlpha = k; g.fillStyle = fg;
  const title = m.title || b.name || '';
  fit(g, title, W - x0 - 26, 44); g.fillText(title, x0 + (1 - k) * 24, 92);
  g.font = `500 22px ${FONT}`; g.globalAlpha = k * 0.92; wrap(g, m.text || b.tagline || '', x0, 128, W - x0 - 26, 28, 3);
  g.globalAlpha = 1;
  g.font = `600 16px ${FONT}`; g.fillStyle = fg; g.globalAlpha = 0.75; g.fillText(b.name ? `${b.name} · walk in` : 'Walk in', 26, H - 24); g.globalAlpha = 1;
}

// ---------- Channels ----------
class Channel {
  constructor(offset, brand) {
    this.c = document.createElement('canvas'); this.c.width = W * SCALE; this.c.height = H * SCALE;
    this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.tex.userData.shared = true;
    this.offset = offset; this.brand = brand || null; this.only = null;
    this.key = ''; this.still = false; this.drawnAt = -1;
  }
  invalidate() { this.key = ''; }
  draw(slides, t) {
    const list = this.only ? [this.only] : this.brand ? interleave(this.brand, slides) : slides;
    if (!list.length) return;
    const tt = t + this.offset * SLIDE;
    const k = Math.floor(tt / SLIDE), s = tt - k * SLIDE, p = s / SLIDE;
    const n = list.length, idx = ((k % n) + n) % n, prev = (((k - 1) % n) + n) % n;
    const moving = n > 1 && s < INTRO;
    const key = idx + ':' + n;
    if (!moving && this.still && key === this.key) return;          // still: keep the uploaded texture
    if (moving && key === this.key && t - this.drawnAt < 1 / FPS) return; // cap the animation rate
    const g = this.g;
    g.setTransform(SCALE, 0, 0, SCALE, 0, 0); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.globalAlpha = 1;
    const tr = n > 1 ? Math.min(1, s / TRANS) : 1;
    if (tr < 1) { // push transition: the old slide leaves to the left as the new one comes in
      const e = 1 - Math.pow(1 - tr, 3);
      g.save(); g.translate(-W * e, 0); list[prev](g, 1, t); g.restore();
      g.save(); g.translate(W * (1 - e), 0); list[idx](g, p, t); g.restore();
    } else { g.save(); list[idx](g, n > 1 ? p : 1, t); g.restore(); }
    this.key = key; this.still = !moving; this.drawnAt = t;
    this.tex.needsUpdate = true;
  }
}
function interleave(brandSlide, slides) { const out = []; slides.forEach((s, i) => { if (i % 2 === 0) out.push(brandSlide); out.push(s); }); return out.length ? out : [brandSlide]; }

export function createScreenNetwork(envState) {
  const channels = [];
  for (let i = 0; i < 6; i++) channels.push(new Channel(i * 1.37));
  const brandCh = new Map(); // bid -> Channel
  let slides = [];
  const screenMat = (tex) => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  let assign = 0;
  const mats = new Map(); // channel -> material (shared)
  const matFor = (ch) => { if (!mats.has(ch)) { const m = screenMat(ch.tex); m.userData.shared = true; mats.set(ch, m); } return mats.get(ch); };

  return {
    // A material for a building screen. mode 'own' alternates the brand with the network.
    material(b) {
      if (b && (b.screen === 'own' || b.screen === 'custom')) {
        let ch = brandCh.get(b.id);
        if (!ch) { ch = new Channel(Math.random() * 3); brandCh.set(b.id, ch); }
        ch.brand = (g, p, t) => slideBrand(g, b, p, t);
        ch.only = b.screen === 'custom' ? (g, p) => slideCustom(g, b, p) : null;
        ch.invalidate();
        return matFor(ch);
      }
      return matFor(channels[assign++ % channels.length]);
    },
    hero() { return matFor(channels[0]); },
    channel(i) { return matFor(channels[i % channels.length]); },
    release(bid) { const ch = brandCh.get(bid); if (ch) { brandCh.delete(bid); const m = mats.get(ch); m && m.dispose(); mats.delete(ch); ch.tex.dispose(); } },
    setCity(city) {
      const ads = (city.screenAds || []).map((a) => {
        const b = (city.buildings || []).find((x) => x.id === a.bid);
        return { ...a, district: b && DISTRICTS[b.district] ? DISTRICTS[b.district].name : '' };
      });
      const house = housePromos(city);
      const clock = (g, p, t) => slideClock(g, p, t, envState);
      // Paid ads get every other slot; the city's promos fill the rest.
      const out = [];
      const n = Math.max(house.length, ads.length * 2);
      for (let i = 0; i < n; i++) {
        if (ads.length && i % 2 === 0) { const ad = ads[(i / 2) % ads.length]; out.push((g, p, t) => slideAd(g, ad, p, t)); }
        out.push(house[i % house.length]);
        if (i === 2) out.push(clock);
      }
      slides = out;
      for (const ch of channels) ch.invalidate();
      for (const ch of brandCh.values()) ch.invalidate();
    },
    // Redraw a few times a second (cheap): screens animate without costing frame rate.
    update(t) {
      for (const ch of channels) ch.draw(slides, t);
      for (const ch of brandCh.values()) ch.draw(slides, t);
    },
  };
}
