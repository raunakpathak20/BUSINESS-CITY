// Every panel and dialog in the city. Each one is planned around one job for one person
// (see docs/FEATURE_PLAYBOOK.md); comments name the behavioural principle a choice relies on.
import { DISTRICTS, SKUS, TEMPLATES, ROOFS, STATUSES, CATEGORIES, FACADES, WINDOWS, GROUNDS, SCREENS, SIGNS, templateById, MAX_FLOORS, FREE_FLOORS, LIMITS, MARKETPLACE_FEE_PCT, plotById, REFERRALS_FOR_BONUS_FLOOR, ANCHORS, generatePlots, CITY } from '../../../shared/config.js';
import { wordmarkCanvas } from '../world/anchors.js';
import { $, $$, h, inr, inrShort, ago, stars, openPanel, closePanel, modal, toast, bars, readImage, copy } from './dom.js';

const statusChip = (s) => s && s !== 'open' && STATUSES[s] ? `<span class="chip" style="--c:${STATUSES[s].color}">${h(STATUSES[s].label)}</span>` : '';
const sampleChip = (b) => (b && b.demo ? '<span class="chip ghost" title="A fictional startup used to show how the city works">Sample</span>' : '');
const verifiedChip = (b) => (b && b.verified ? '<span class="chip" style="--c:#111" title="Domain ownership verified">✓ Verified</span>' : '');
const distChip = (d) => `<span class="chip" style="--c:${DISTRICTS[d]?.color || '#555'}">${h(DISTRICTS[d]?.name || '')}</span>`;
const err = (e) => toast(e.message || 'Something went wrong.', 'bad');

// ---------- Sign in ----------
export function signIn(app, why = '') {
  const server = app.api.mode === 'server';
  return modal(`
    <h2>${why ? h(why) : 'Join Business City'}</h2>
    <p class="muted">${server ? 'Create an account or sign in. Founders get one free plot and two free floors.' : 'Pick a display name. In this demo your data stays in this browser.'}</p>
    <form id="authForm" class="form">
      <label>Display name<input name="name" required minlength="2" maxlength="32" autocomplete="nickname"></label>
      ${server ? `<label>Email<input name="email" type="email" required autocomplete="email"></label>
      <label>Password<input name="password" type="password" required minlength="8" autocomplete="current-password"></label>` : ''}
      <label>Referral code (optional)<input name="ref" maxlength="20" value="${h(app.refFromUrl || '')}"></label>
      ${app.viaFromUrl ? `<input type="hidden" name="via" value="${h(app.viaFromUrl)}"><p class="note good">Welcome gift: +25 coins for arriving through ${h(app.city.buildings.find((x) => x.id === app.viaFromUrl)?.name || 'an HQ')}'s link.</p>` : ''}
      <div class="row">
        <button class="btn primary" type="submit">${server ? 'Create account' : 'Enter the city'}</button>
        ${server ? '<button class="btn" type="button" id="loginBtn">I have an account</button>' : ''}
        <button class="btn ghost" type="button" data-x>Not now</button>
      </div>
    </form>`, (root, done) => {
    const f = $('#authForm', root);
    const go = async (mode) => {
      const d = Object.fromEntries(new FormData(f));
      try { const r = mode === 'login' ? await app.api.signIn(d) : await app.api.signUp(d); await app.refreshMe(r); done(true); toast(`Welcome, ${app.me.user.name}.`, 'good'); }
      catch (e) { err(e); }
    };
    f.onsubmit = (e) => { e.preventDefault(); go('signup'); };
    $('#loginBtn', root)?.addEventListener('click', () => { if (!f.email.value || !f.password.value) return toast('Enter your email and password.', 'bad'); go('login'); });
    $('[data-x]', root).onclick = () => done(false);
  });
}
async function needUser(app, why) { if (app.me) return true; return !!(await signIn(app, why)); }

// ---------- Plot ----------
export function showPlot(app, plotId) {
  const p = plotById(plotId);
  if (!p) return;
  const owner = app.city.plots[plotId];
  if (owner) return showBuildingCard(app, owner.buildingId);
  const d = DISTRICTS[p.district];
  const hasFree = app.me && app.myBuildings().some((b) => app.city.plots[b.plotId]?.kind === 'free');
  const sku = p.tier === 'prime' ? SKUS.plotPrime : SKUS.plotStd;
  const anchor = p.near && ANCHORS.find((a) => a.id === p.near);
  // Zero-price effect (Shampanier, Mazar and Ariely 2007): "Free" is shown as the headline offer.
  openPanel(p.tier === 'prime' ? 'Prime plot' : 'Available plot', `
    <div class="hero" style="--c:${d.color}"><b>${h(d.name)}</b><span>${h(d.blurb)}</span></div>
    ${anchor ? `<div class="nearAnchor"><img alt="" src="${wordmarkUrl(anchor)}"><span>Next door to <b>${h(anchor.name)} HQ</b>. Its visitors walk past this plot.</span></div>` : ''}
    <ul class="facts">
      <li><span>Plot</span><b>${h(p.id.toUpperCase())} · ${CITY.PLOT} m × ${CITY.PLOT} m</b></li>
      <li><span>Location</span><b>${[p.tier === 'prime' ? 'Next to Founders Square (highest footfall)' : 'District street', anchor ? `beside ${h(anchor.name)} HQ` : ''].filter(Boolean).join(', ')}</b></li>
      <li><span>Includes</span><b>Your HQ, ${FREE_FLOORS} free floors, a lobby board and a showroom</b></li>
    </ul>
    ${!hasFree && p.tier !== 'prime' ? `<div class="offer"><div><b class="big">Free</b><span>Your first plot. One per founder.</span></div><button class="btn primary" id="claim">Claim this plot</button></div>` : ''}
    ${!hasFree && p.tier === 'prime' ? `<p class="muted">Your free plot can be any standard plot. Prime plots next to the plaza are paid.</p>` : ''}
    <div class="offer"><div><b class="big">${inr(sku.price)}</b><span>${h(sku.label)} · ${h(sku.note)}</span></div><button class="btn ${hasFree || p.tier === 'prime' ? 'primary' : ''}" id="buy">Get this plot</button></div>
    <p class="fine">${app.city.counts.available} of ${app.city.counts.total} plots are still open.</p>`, (root) => {
    $('#claim', root)?.addEventListener('click', async () => {
      if (!(await needUser(app, 'Sign in to claim your free plot'))) return;
      try { const bid = await app.api.claim(plotId); await app.reload(); closePanel(); app.celebrate(bid); showEditor(app, bid, 'look', true); }
      catch (e) { err(e); }
    });
    $('#buy', root).addEventListener('click', async () => {
      if (!(await needUser(app, 'Sign in to get this plot'))) return;
      const r = await checkout(app, sku.id, plotId);
      if (r && r.buildingId) { await app.reload(); closePanel(); app.celebrate(r.buildingId); showEditor(app, r.buildingId, 'look', true); }
    });
  });
}

// ---------- Anchor companies (HQ Row) ----------
const wmCache = new Map();
export function wordmarkUrl(a, dark = true) {
  const k = a.id + dark;
  if (!wmCache.has(k)) wmCache.set(k, wordmarkCanvas(a, 640, 120, dark).toDataURL());
  return wmCache.get(k);
}
export function showAnchor(app, id) {
  const a = ANCHORS.find((x) => x.id === id); if (!a) return;
  const near = generatePlots().filter((p) => p.near === id);
  const open = near.filter((p) => !app.city.plots[p.id]);
  openPanel(`${a.name} HQ`, `
    <img class="wordmark" alt="${h(a.name)}" src="${wordmarkUrl(a)}">
    <p class="tag">${h(a.tagline)}</p>
    <div class="chips"><span class="chip" style="--c:#111">Anchor company</span><span class="chip" style="--c:${DISTRICTS[a.district].color}">${h(DISTRICTS[a.district].name)}</span><span class="chip" style="--c:#6b7280">Demo tenant</span></div>
    <h4>Inside the tower</h4>
    <ul class="svc">${a.services.map((s) => `<li><b>${h(s.name)}</b><span>Floor ${s.floor}</span><p>${h(s.desc)}</p></li>`).join('')}</ul>
    <div class="row"><button class="btn primary" id="aEnter">Walk in</button><button class="btn" id="aDoor">Go to the door</button></div>
    <h4>Plots next door</h4>
    ${open.length ? `<p class="muted">${open.length} of ${near.length} plots facing ${h(a.name)} are open. Startups here get the anchor's foot traffic.</p>
      <div class="plotPicks">${open.slice(0, 8).map((p) => `<button class="pp ${p.tier}" data-p="${p.id}"><b>${h(p.id.toUpperCase())}</b><span>${p.tier === 'prime' ? 'Prime' : 'Standard'}</span></button>`).join('')}</div>`
      : '<p class="muted">Every plot next to this HQ is taken. Try another anchor.</p>'}
    <p class="fine">The anchor companies in this demo are fictional. A real company can take an anchor block with a custom tower and its services inside: see the Pitch desk.</p>`, (root) => {
    $('#aEnter', root).addEventListener('click', () => app.goAnchor(id, true));
    $('#aDoor', root).addEventListener('click', () => app.goAnchor(id, false));
    $$('[data-p]', root).forEach((b) => b.addEventListener('click', () => app.goPlot(b.dataset.p)));
  });
}
export function showService(app, b, pid) {
  const p = b.products.find((x) => x.id === pid); if (!p) return;
  const a = ANCHORS.find((x) => x.id === b.anchor);
  openPanel(p.name, `
    <div class="chips"><span class="chip" style="--c:#111">${h(b.name)}</span>${p.badge ? `<span class="chip" style="--c:${h(b.accent)}">${h(p.badge)}</span>` : ''}<span class="chip" style="--c:#6b7280">Floor ${p.floor}</span></div>
    <p class="big">${h(p.name)}</p>
    <p>${h(p.desc)}</p>
    <p class="fine">${h(b.name)} is a fictional anchor company in this demo city, so there is no outside link.</p>
    ${a ? '<button class="btn" id="sMore">About this HQ and the plots next door</button>' : ''}`, (root) => {
    $('#sMore', root)?.addEventListener('click', () => showAnchor(app, a.id));
  });
}

// ---------- Building card (outside) ----------
export async function showBuildingCard(app, bid) {
  let b; try { b = await app.api.building(bid); } catch (e) { return err(e); }
  openPanel(b.name, `
    <div class="bhead">
      <img class="logo" alt="" src="${b.logo ? h(b.logo) : app.initialsLogo(b.name, b.accent)}">
      <div><p class="tag">${h(b.tagline || '')}</p><div class="chips">${distChip(b.district)}${statusChip(b.status)}${verifiedChip(b)}${sampleChip(b)}</div></div>
    </div>
    <ul class="facts">
      <li><span>Rating</span><b>${b.reviewCount ? `${stars(b.rating)} ${b.rating} (${b.reviewCount})` : 'No reviews yet'}</b></li>
      <li><span>Products</span><b>${b.products.length}</b></li>
      <li><span>Floors</span><b>${b.floors}</b></li>
      ${b.perk ? `<li><span>Visitor perk</span><b>${h(b.perk.text)} · ${b.perk.cost} coins</b></li>` : ''}
      ${b.jobs.length ? `<li><span>Hiring</span><b>${b.jobs.length} open role${b.jobs.length > 1 ? 's' : ''}</b></li>` : ''}
      ${b.listing ? `<li><span>For sale</span><b>${inrShort(b.listing.asking)}</b></li>` : ''}
    </ul>
    <div class="row">
      <button class="btn primary" id="enter">Enter HQ</button>
      ${b.isOwner ? '<button class="btn" id="edit">Edit HQ</button>' : ''}
      <button class="btn" id="share">Share</button>
    </div>
    ${b.isOwner ? '' : '<p class="fine"><button class="link" id="report">Report this HQ</button></p>'}`, (root) => {
    $('#enter', root).onclick = () => { closePanel(); app.enterBuilding(bid); };
    $('#report', root)?.addEventListener('click', () => reportModal(app, b));
    $('#edit', root)?.addEventListener('click', () => showEditor(app, bid));
    $('#share', root).onclick = () => shareModal(app, b);
  });
}

function reportModal(app, b) {
  modal(`<h2>Report ${h(b.name)}</h2><p class="muted">Scam, impersonation, illegal products or offensive content? Our team reviews every report.</p>
    <form id="rpF" class="form"><label>What is wrong?<textarea name="reason" rows="4" minlength="10" maxlength="500" required></textarea></label>
    <div class="row"><button class="btn primary" type="submit">Send report</button><button class="btn ghost" type="button" data-x>Cancel</button></div></form>`, (root, done) => {
    $('#rpF', root).onsubmit = async (e) => { e.preventDefault(); try { await app.api.report(b.id, new FormData(e.target).get('reason')); toast('Thanks. Our team will review this HQ.', 'good'); done(); } catch (x) { err(x); } };
    $('[data-x]', root).onclick = () => done();
  });
}

// ---------- Share ----------
export function shareModal(app, b) {
  // On the live server the share link is the HQ's own crawlable page (/b/:id): it previews well in chats
  // and search, and its "Walk in" button opens the 3D HQ. The demo has no server, so it uses the #b- link.
  const server = app.api.mode === 'server';
  const origin = location.origin;
  const link = server ? `${origin}/b/${b.id}` : app.shareUrl(b.id);
  const badge = server
    ? `<a href="${link}" target="_blank" rel="noopener"><img src="${origin}/badge/${b.id}.svg" alt="Visit ${h(b.name)} in Business City" height="48"></a>`
    : `<a href="${link}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;background:#111;color:#b8f5d0;font:600 14px system-ui;text-decoration:none">Visit our HQ in Business City →</a>`;
  modal(`
    <h2>Share ${h(b.name)}</h2>
    <p class="muted">Anyone with this link lands right at your door. Every new person it brings counts toward this week's Crowd Pullers board (top 3 are featured free).</p>
    <label class="form">HQ link<input readonly value="${h(link)}" id="shLink"></label>
    <div class="row"><button class="btn primary" id="cpLink">Copy link</button>
      <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Visit ${b.name}'s HQ in Business City: ${link}`)}">WhatsApp</a>
      <a class="btn" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}">LinkedIn</a>
      <a class="btn" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(`Visit ${b.name}'s HQ in Business City`)}&url=${encodeURIComponent(link)}">X</a></div>
    ${b.isOwner ? `<h3>Website badge</h3><p class="muted">Put this on your website. Every click brings a visitor to your HQ.</p>
    <div class="badgePrev">${badge}</div><textarea readonly rows="4" id="shBadge">${h(badge)}</textarea><button class="btn" id="cpBadge">Copy badge HTML</button>` : ''}
    <div class="row end"><button class="btn ghost" data-x>Done</button></div>`, (root, done) => {
    const mark = () => { if (b.isOwner) app.api.shared(b.id).then(() => app.refreshMe()).catch(() => {}); };
    $('#cpLink', root).onclick = async () => { toast((await copy(link)) ? 'Link copied.' : 'Select the link and copy it.'); mark(); };
    $$('a.btn', root).forEach((a) => a.addEventListener('click', mark));
    $('#cpBadge', root)?.addEventListener('click', async () => { toast((await copy(badge)) ? 'Badge HTML copied.' : 'Select the code and copy it.'); mark(); });
    $('[data-x]', root).onclick = () => done();
  });
}

// ---------- Checkout ----------
export async function checkout(app, skuId, target, extra = {}) {
  let c;
  try { c = await app.api.checkout(skuId, target, extra); } catch (e) { err(e); return null; }
  const s = c.sku;
  const ok = await modal(`
    <h2>${h(s.label)}</h2>
    <div class="offer"><div><b class="big">${inr(s.price)}</b><span>${h(s.note)}</span></div></div>
    <ul class="ticks">
      ${s.kind === 'floors' ? `<li>Build up to ${s.n} more floor${s.n > 1 ? 's' : ''} for ${s.days} days</li><li>Each new floor is a showroom for more products</li>` : ''}
      ${s.kind === 'plot' ? `<li>A second building on this plot for ${s.days} days</li><li>Two free floors included</li>` : ''}
      ${s.kind === 'pro' ? '<li>30 days of history instead of 7</li><li>Clicks for each product</li>' : ''}
      ${s.kind === 'featured' ? '<li>A light beam over your HQ, visible across the city</li><li>Top of the Founders Square directory</li>' : ''}
      ${s.kind === 'billboard' ? '<li>Your name and message on a plaza billboard</li><li>Clicking the billboard opens your HQ</li>' : ''}
      ${s.kind === 'screen' ? '<li>Your logo, name and message on every LED screen in the city</li><li>Shown between city announcements, clearly labelled "Ad"</li><li>At most 10 brands at a time, so your ad comes round often</li>' : ''}
      ${s.kind === 'drop' ? '<li>A glowing coin crate at your door every day for 7 days</li><li>Shown as a gold dot on every visitor\'s minimap</li><li>Visitors must walk to your door to collect it: real footfall, counted in Analytics</li>' : ''}
      <li>No auto-renewal. It simply ends when the period is over.</li>
    </ul>
    ${c.demo ? '<p class="note">Demo mode: no money is charged. In the live city this opens a secure Razorpay checkout (UPI, cards, netbanking).</p>' : '<p class="fine">Payments are processed by Razorpay. Prices include GST where applicable.</p>'}
    <div class="row"><button class="btn primary" id="pay">${c.demo ? 'Confirm (demo, free)' : `Pay ${inr(s.price)}`}</button><button class="btn ghost" data-x>Cancel</button></div>`, (root, done) => {
    $('#pay', root).onclick = () => done(true);
    $('[data-x]', root).onclick = () => done(false);
  });
  if (!ok) return null;
  try { const r = await c.confirm(); toast(`${s.label}: done.`, 'good'); await app.reload(); return r || {}; }
  catch (e) { err(e); return null; }
}

// ---------- Editor ----------
const TABS = [['look', 'Look'], ['signs', 'Screen & billboard'], ['board', 'Board & story'], ['products', 'Products'], ['team', 'Team & jobs'], ['perk', 'Perk & deal'], ['grow', 'Grow'], ['stats', 'Analytics']];

export async function showEditor(app, bid, tab = 'look', fresh = false) {
  let b; try { b = await app.api.building(bid); } catch (e) { return err(e); }
  if (!b.isOwner) return showBuildingCard(app, bid);
  const draft = JSON.parse(JSON.stringify({ name: b.name === 'Coming soon' ? '' : b.name, tagline: b.tagline, template: b.template, primary: b.primary, accent: b.accent, floors: b.floors, roof: b.roof, status: b.status, website: b.website, logo: b.logo, story: b.story, board: b.board, products: b.products, team: b.team, jobs: b.jobs, perk: b.perk, deal: b.deal ? { title: b.deal.title, code: b.deal.code, free: b.deal.free, days: b.deal.days || 14 } : null,
    category: b.category, facade: b.facade, windows: b.windows, ground: b.ground, screen: b.screen, sign: b.sign, trim: b.trim || '#2b2b2b', glow: b.glow || '#ffd98a',
    screenMsg: b.screenMsg || { title: '', text: '', bg: b.primary || '#111111', fg: '#ffffff' },
    roofSign: b.roofSign || { on: false, text: '', sub: '', bg: '#111111', fg: '#ffffff', logo: true } }));
  let dirty = false;
  const j = app.me?.journey;
  const journey = j ? `<div class="journey"><div class="jtop"><b>Founder journey</b><span>${j.done} of ${j.total}</span></div><div class="meter"><i style="width:${Math.round((j.done / j.total) * 100)}%"></i></div>
    <p class="fine">${h((j.steps.find((s) => !s.done) || { label: 'All done. Your HQ is complete.' }).label)}</p></div>` : '';

  const render = () => openPanel(draft.name || 'Your new HQ', `
    ${fresh ? '<p class="note good">This plot is yours. Make it look like your company: every change shows live on the street.</p>' : ''}
    ${journey}
    <div class="tabs" role="tablist">${TABS.map(([id, l]) => `<button role="tab" class="tab ${id === tab ? 'on' : ''}" data-tab="${id}" aria-selected="${id === tab}">${l}</button>`).join('')}</div>
    <div id="tabBody">${tabHtml()}</div>
    ${['stats', 'grow'].includes(tab) ? '' : '<div class="savebar"><button class="btn primary" id="save">Save changes</button><button class="btn" id="enterMine">Walk inside</button></div>'}`, mount, { wide: true, onClose: () => { if (dirty) app.preview(bid, null); } });

  function tabHtml() {
    if (tab === 'look') return `
      <div class="form">
        <label>HQ name<input id="f_name" maxlength="${LIMITS.name}" value="${h(draft.name)}" placeholder="e.g. Chai Republic"></label>
        <label>Tagline<input id="f_tagline" maxlength="${LIMITS.tagline}" value="${h(draft.tagline)}" placeholder="What you do, in one line"></label>
        <label>Website<input id="f_website" maxlength="${LIMITS.url}" value="${h(draft.website)}" placeholder="https://yourstartup.com"></label>
      </div>
      <h3>Your business</h3>
      <p class="muted">Pick what you do and we suggest a building that fits it. Then make it yours: every option below changes the HQ live on the street.</p>
      <div class="form"><label>Business type<select id="f_cat">${CATEGORIES.map((c) => `<option value="${c.id}" ${draft.category === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label></div>
      <h3>Architecture</h3>
      <div class="cards">${TEMPLATES.map((t) => `<button class="tcard ${draft.template === t.id ? 'on' : ''}" data-tpl="${t.id}" style="--a:${t.primary};--b:${t.accent}" title="${h(t.blurb)}"><i></i>${t.name}<small>${h(t.blurb)}</small></button>`).join('')}</div>
      <div class="form two">
        <label>Facade material<select id="f_facade">${FACADES.map((x) => `<option value="${x.id}" ${draft.facade === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>
        <label>Windows<select id="f_windows">${WINDOWS.map((x) => `<option value="${x.id}" ${draft.windows === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>
        <label>Ground floor<select id="f_ground">${GROUNDS.map((x) => `<option value="${x.id}" ${draft.ground === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>
        <label>Roof<select id="f_roof">${ROOFS.map((r) => `<option value="${r.id}" ${draft.roof === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}</select></label>
        <label>Name sign<select id="f_sign">${SIGNS.map((x) => `<option value="${x.id}" ${draft.sign === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>
        <label>LED screen<select id="f_screen">${SCREENS.map((x) => `<option value="${x.id}" ${draft.screen === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>
      </div>
      <h3>Colours</h3>
      <div class="form two">
        <label>Main colour<input type="color" id="f_primary" value="${h(draft.primary)}"></label>
        <label>Accent colour<input type="color" id="f_accent" value="${h(draft.accent)}"></label>
        <label>Window frames &amp; trim<input type="color" id="f_trim" value="${h(draft.trim)}"></label>
        <label>Night glow<input type="color" id="f_glow" value="${h(draft.glow)}"></label>
        <label>Status board<select id="f_status">${Object.entries(STATUSES).filter(([k]) => !['dormant', 'forsale'].includes(k)).map(([k, v]) => `<option value="${k}" ${draft.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}${draft.status === 'forsale' ? '<option value="forsale" selected>For sale</option>' : ''}</select></label>
      </div>
      <h3>Floors <span class="muted">${draft.floors} of ${b.allowedFloors} unlocked</span></h3>
      <input type="range" id="f_floors" min="1" max="${MAX_FLOORS}" value="${draft.floors}" aria-label="Floors">
      <p class="fine" id="floorHint">${FREE_FLOORS} floors are free forever. Taller buildings are seen from further away and hold more products.</p>
      <h3>Logo</h3>
      <div class="row"><img class="logo" id="logoPrev" alt="" src="${draft.logo ? h(draft.logo) : app.initialsLogo(draft.name || '?', draft.accent)}"><label class="btn">Upload logo<input type="file" id="f_logo" accept="image/png,image/jpeg,image/webp" hidden></label>${draft.logo ? '<button class="btn ghost" id="rmLogo">Remove</button>' : ''}</div>`;
    if (tab === 'signs') return `
      <h3>LED screen on your HQ</h3>
      <p class="muted">Choose what your building's screen shows. "My own message" keeps your words on it all the time; the other modes mix in the city's ads and announcements.</p>
      <div class="form"><label>Screen shows<select id="s_mode">${SCREENS.map((x) => `<option value="${x.id}" ${draft.screen === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label></div>
      <div class="form two ${draft.screen === 'custom' ? '' : 'dim'}" id="s_custom">
        <label>Headline<input id="s_title" maxlength="${LIMITS.screenTitle}" value="${h(draft.screenMsg.title)}" placeholder="${h(draft.name || 'Your headline')}"></label>
        <label>Message<input id="s_text" maxlength="${LIMITS.screenText}" value="${h(draft.screenMsg.text)}" placeholder="${h(draft.tagline || 'Now open. Walk in and say hi.')}"></label>
        <label>Background<input type="color" id="s_bg" value="${h(draft.screenMsg.bg)}"></label>
        <label>Text colour<input type="color" id="s_fg" value="${h(draft.screenMsg.fg)}"></label>
      </div>
      <div class="signPrev" id="s_prev" style="--bg:${h(draft.screenMsg.bg)};--fg:${h(draft.screenMsg.fg)}"><b>${h(draft.screenMsg.title || draft.name || 'Your headline')}</b><span>${h(draft.screenMsg.text || draft.tagline || '')}</span></div>
      <h3>Rooftop billboard</h3>
      <p class="muted">A lit billboard on your roof, New York style: your logo and name, seen from the street, the jet and across the skyline. Free for every HQ.</p>
      <label class="check"><input type="checkbox" id="r_on" ${draft.roofSign.on ? 'checked' : ''}> Show a billboard on my roof</label>
      <div class="form two ${draft.roofSign.on ? '' : 'dim'}" id="r_form">
        <label>Big text<input id="r_text" maxlength="${LIMITS.roofText}" value="${h(draft.roofSign.text)}" placeholder="${h(draft.name || 'Your name')}"></label>
        <label>Small line<input id="r_sub" maxlength="${LIMITS.roofSub}" value="${h(draft.roofSign.sub)}" placeholder="${h(draft.tagline || 'What you do')}"></label>
        <label>Background<input type="color" id="r_bg" value="${h(draft.roofSign.bg)}"></label>
        <label>Text colour<input type="color" id="r_fg" value="${h(draft.roofSign.fg)}"></label>
        <label class="check"><input type="checkbox" id="r_logo" ${draft.roofSign.logo ? 'checked' : ''}> Show my logo</label>
      </div>
      <div class="signPrev wide" id="r_prev" style="--bg:${h(draft.roofSign.bg)};--fg:${h(draft.roofSign.fg)}">${draft.roofSign.logo ? `<img alt="" src="${draft.logo ? h(draft.logo) : app.initialsLogo(draft.name || '?', draft.accent)}">` : ''}<div><b>${h(draft.roofSign.text || draft.name || 'Your name')}</b><span>${h(draft.roofSign.sub || draft.tagline || '')}</span></div></div>
      <p class="fine">Keep it honest and readable: no claims you cannot back up, nothing offensive. Signs that break the city rules can be switched off.</p>`;
    if (tab === 'board') return `
      <div class="form">
        <label>Board headline<input id="f_bh" maxlength="60" value="${h(draft.board.headline)}"></label>
        <label>Announcement<input id="f_ba" maxlength="140" value="${h(draft.board.announcement)}" placeholder="e.g. Launching v2 this Friday"></label>
      </div>
      <h3>Numbers on your board <span class="muted">Only post numbers you can stand behind.</span></h3>
      <div class="form two">${[0, 1, 2, 3].map((i) => `<label>Label<input data-ml="${i}" maxlength="24" value="${h(draft.board.metrics[i]?.label || '')}" placeholder="e.g. Customers"></label><label>Value<input data-mv="${i}" maxlength="16" value="${h(draft.board.metrics[i]?.value || '')}" placeholder="e.g. 12,000"></label>`).join('')}</div>
      <div class="form"><label>Founder story <span class="muted">(shown on the lobby wall)</span><textarea id="f_story" rows="7" maxlength="${LIMITS.story}" placeholder="Why you started, who you serve, what is next.">${h(draft.story)}</textarea></label></div>`;
    if (tab === 'products') return `
      <p class="muted">Each product stands on a pedestal in your showroom. Visitors click it and go straight to your link.</p>
      <div id="plist">${draft.products.map((p, i) => productRow(p, i)).join('')}</div>
      ${draft.products.length < LIMITS.products ? '<button class="btn" id="addP">Add product</button>' : ''}`;
    if (tab === 'team') return `
      <h3>Team</h3><div id="tlist">${draft.team.map((t, i) => `<div class="form two rowbox"><label>Name<input data-tn="${i}" value="${h(t.name)}" maxlength="40"></label><label>Role<input data-tr="${i}" value="${h(t.role)}" maxlength="40"></label><button class="btn ghost x" data-tdel="${i}" aria-label="Remove">✕</button></div>`).join('')}</div>
      ${draft.team.length < LIMITS.team ? '<button class="btn" id="addT">Add team member</button>' : ''}
      <h3>Open roles</h3><div id="jlist">${draft.jobs.map((jb, i) => `<div class="form three rowbox"><label>Title<input data-jt="${i}" value="${h(jb.title)}" maxlength="60"></label><label>Type<input data-jy="${i}" value="${h(jb.type)}" maxlength="20" placeholder="Full-time"></label><label>Apply link<input data-ju="${i}" value="${h(jb.url)}" maxlength="300"></label><button class="btn ghost x" data-jdel="${i}" aria-label="Remove">✕</button></div>`).join('')}</div>
      ${draft.jobs.length < LIMITS.jobs ? '<button class="btn" id="addJ">Add role</button>' : ''}`;
    if (tab === 'perk') return `
      <p class="muted">Visitors earn coins by exploring the city and spend them on perks like yours. A perk is the most direct way to turn a visitor into a customer.</p>
      <div class="form">
        <label>Perk<input id="f_pt" maxlength="80" value="${h(draft.perk?.text || '')}" placeholder="e.g. 15% off your first order"></label>
        <label>Code visitors receive<input id="f_pc" maxlength="30" value="${h(draft.perk?.code || '')}" placeholder="e.g. CITY15"></label>
        <label>Price in coins<input id="f_pk" type="number" min="10" max="500" value="${draft.perk?.cost || 50}"></label>
      </div>
      ${draft.perk ? '<button class="btn ghost" id="rmPerk">Remove perk</button>' : ''}
      <h3>City Deal</h3>
      <p class="muted">A deal is listed on the city-wide Deals board and its code unlocks only when a visitor walks into your HQ. It brings people to your door. Free offers are shown first, because "free" pulls far more people than a small discount.</p>
      <div class="form">
        <label>Deal<input id="f_dt" maxlength="60" value="${h(draft.deal?.title || '')}" placeholder="e.g. Free sample with your first order"></label>
        <label>Code unlocked inside your HQ<input id="f_dc" maxlength="30" value="${h(draft.deal?.code || '')}" placeholder="e.g. CITYFREE"></label>
        <label>Runs for (days, from when you save)<input id="f_dd" type="number" min="1" max="90" value="${draft.deal?.days || 14}"></label>
        <label class="check"><input id="f_df" type="checkbox" ${draft.deal?.free ? 'checked' : ''}> This deal is free (no purchase needed)</label>
      </div>
      ${draft.deal ? '<button class="btn ghost" id="rmDeal">Remove deal</button>' : ''}
      <p class="fine">Only list a free deal if it really is free. Misleading offers are removed and the HQ can be archived.</p>`;
    if (tab === 'grow') return growHtml(b);
    return '<div id="statsBody"><p class="muted">Loading…</p></div>';
  }

  function productRow(p, i) {
    return `<div class="prow">
      <img class="thumb" alt="" src="${p.image ? h(p.image) : app.initialsLogo(p.name || '?', draft.accent)}">
      <div class="form two">
        <label>Name<input data-pn="${i}" maxlength="50" value="${h(p.name)}"></label>
        <label>Price<input data-pp="${i}" maxlength="20" value="${h(p.price)}" placeholder="₹499"></label>
        <label class="span2">Link<input data-pu="${i}" maxlength="300" value="${h(p.url)}" placeholder="https://…"></label>
        <label class="span2">Short description<input data-pd="${i}" maxlength="240" value="${h(p.desc)}"></label>
        <label>Badge<input data-pb="${i}" maxlength="18" value="${h(p.badge)}" placeholder="New, Bestseller…"></label>
        <label>Floor<select data-pf="${i}">${Array.from({ length: Math.max(draft.floors, 1) }, (_, k) => k + 1).map((f) => `<option value="${f}" ${Number(p.floor) === f ? 'selected' : ''}>Floor ${f}${f === 1 ? ' (lobby)' : ''}</option>`).join('')}</select></label>
      </div>
      <div class="pact"><label class="btn small">Image<input type="file" data-pi="${i}" accept="image/png,image/jpeg,image/webp" hidden></label><button class="btn ghost small" data-pdel="${i}">Remove</button></div>
    </div>`;
  }

  function mount(root) {
    $$('[data-tab]', root).forEach((t) => t.onclick = () => { tab = t.dataset.tab; render(); });
    const live = () => { dirty = true; app.preview(bid, { ...b, ...draft, name: draft.name || 'Your HQ' }); };
    const bind = (sel, fn) => { const el = $(sel, root); if (el) el.addEventListener('input', () => { fn(el.value); live(); }); };
    bind('#f_name', (v) => draft.name = v); bind('#f_tagline', (v) => draft.tagline = v); bind('#f_website', (v) => draft.website = v);
    bind('#f_primary', (v) => draft.primary = v); bind('#f_accent', (v) => draft.accent = v);
    bind('#f_roof', (v) => draft.roof = v); bind('#f_status', (v) => draft.status = v);
    bind('#f_trim', (v) => draft.trim = v); bind('#f_glow', (v) => draft.glow = v);
    for (const k of ['facade', 'windows', 'ground', 'sign', 'screen']) bind('#f_' + k, (v) => draft[k] = v);
    // Screen & billboard
    const signPrev = () => {
      const sp = $('#s_prev', root); if (sp) { sp.style.setProperty('--bg', draft.screenMsg.bg); sp.style.setProperty('--fg', draft.screenMsg.fg); sp.querySelector('b').textContent = draft.screenMsg.title || draft.name || 'Your headline'; sp.querySelector('span').textContent = draft.screenMsg.text || draft.tagline || ''; }
      const rp = $('#r_prev', root); if (rp) { rp.style.setProperty('--bg', draft.roofSign.bg); rp.style.setProperty('--fg', draft.roofSign.fg); rp.querySelector('b').textContent = draft.roofSign.text || draft.name || 'Your name'; rp.querySelector('span').textContent = draft.roofSign.sub || draft.tagline || ''; }
    };
    bind('#s_mode', (v) => { draft.screen = v; $('#s_custom', root)?.classList.toggle('dim', v !== 'custom'); });
    for (const [id, k] of [['#s_title', 'title'], ['#s_text', 'text'], ['#s_bg', 'bg'], ['#s_fg', 'fg']]) bind(id, (v) => { draft.screenMsg[k] = v; signPrev(); });
    for (const [id, k] of [['#r_text', 'text'], ['#r_sub', 'sub'], ['#r_bg', 'bg'], ['#r_fg', 'fg']]) bind(id, (v) => { draft.roofSign[k] = v; signPrev(); });
    $('#r_on', root)?.addEventListener('change', (e) => { draft.roofSign.on = e.target.checked; $('#r_form', root).classList.toggle('dim', !draft.roofSign.on); live(); });
    $('#r_logo', root)?.addEventListener('change', (e) => { draft.roofSign.logo = e.target.checked; live(); render(); });
    // Business type: one click gives a building that fits, which the founder then tweaks (IKEA effect, Norton et al. 2012).
    const cat = $('#f_cat', root);
    if (cat) cat.addEventListener('change', () => {
      const c = CATEGORIES.find((x) => x.id === cat.value); if (!c) return;
      const t = templateById(c.style);
      Object.assign(draft, { category: c.id, template: t.id, primary: c.primary, accent: c.accent, ground: c.ground, roof: c.roof, facade: t.facade, windows: t.windows });
      live(); render();
    });
    const fl = $('#f_floors', root);
    if (fl) fl.addEventListener('input', () => {
      const n = Number(fl.value);
      if (n > b.allowedFloors) {
        fl.value = String(b.allowedFloors); draft.floors = b.allowedFloors; live();
        $('#floorHint', root).innerHTML = `Floor ${n} needs more floors unlocked. <button class="link" id="goGrow">See floor plans</button>`;
        $('#goGrow', root).onclick = () => { tab = 'grow'; render(); };
        return;
      }
      draft.floors = n; $('h3 .muted', root) && ($$('h3 .muted', root)[0].textContent = `${n} of ${b.allowedFloors} unlocked`); live();
    });
    $$('[data-tpl]', root).forEach((c) => c.onclick = () => {
      const t = TEMPLATES.find((x) => x.id === c.dataset.tpl); Object.assign(draft, { template: t.id, primary: t.primary, accent: t.accent, facade: t.facade, windows: t.windows });
      live(); render();
    });
    $('#f_logo', root)?.addEventListener('change', async (e) => { try { draft.logo = await readImage(e.target.files[0], 512); $('#logoPrev', root).src = draft.logo; live(); } catch (x) { err(x); } });
    $('#rmLogo', root)?.addEventListener('click', () => { draft.logo = null; live(); render(); });
    // Board
    bind('#f_bh', (v) => draft.board.headline = v); bind('#f_ba', (v) => draft.board.announcement = v); bind('#f_story', (v) => draft.story = v);
    $$('[data-ml],[data-mv]', root).forEach((el) => el.addEventListener('input', () => {
      draft.board.metrics = [0, 1, 2, 3].map((i) => ({ label: $(`[data-ml="${i}"]`, root).value, value: $(`[data-mv="${i}"]`, root).value })).filter((m) => m.label || m.value); dirty = true;
    }));
    // Products
    const pf = { pn: 'name', pp: 'price', pu: 'url', pd: 'desc', pb: 'badge', pf: 'floor' };
    for (const [a, k] of Object.entries(pf)) $$(`[data-${a}]`, root).forEach((el) => el.addEventListener('input', () => { draft.products[+el.dataset[a]][k] = k === 'floor' ? Number(el.value) : el.value; dirty = true; }));
    $$('[data-pi]', root).forEach((el) => el.addEventListener('change', async () => { try { draft.products[+el.dataset.pi].image = await readImage(el.files[0], 512); dirty = true; render(); } catch (x) { err(x); } }));
    $$('[data-pdel]', root).forEach((el) => el.onclick = () => { draft.products.splice(+el.dataset.pdel, 1); dirty = true; render(); });
    $('#addP', root)?.addEventListener('click', () => { draft.products.push({ name: '', price: '', url: '', desc: '', badge: '', floor: Math.min(2, draft.floors), image: null }); dirty = true; render(); });
    // Team & jobs
    $$('[data-tn]', root).forEach((el) => el.addEventListener('input', () => { draft.team[+el.dataset.tn].name = el.value; dirty = true; }));
    $$('[data-tr]', root).forEach((el) => el.addEventListener('input', () => { draft.team[+el.dataset.tr].role = el.value; dirty = true; }));
    $$('[data-tdel]', root).forEach((el) => el.onclick = () => { draft.team.splice(+el.dataset.tdel, 1); dirty = true; render(); });
    $('#addT', root)?.addEventListener('click', () => { draft.team.push({ name: '', role: '' }); render(); });
    for (const [a, k] of [['jt', 'title'], ['jy', 'type'], ['ju', 'url']]) $$(`[data-${a}]`, root).forEach((el) => el.addEventListener('input', () => { draft.jobs[+el.dataset[a]][k] = el.value; dirty = true; }));
    $$('[data-jdel]', root).forEach((el) => el.onclick = () => { draft.jobs.splice(+el.dataset.jdel, 1); dirty = true; render(); });
    $('#addJ', root)?.addEventListener('click', () => { draft.jobs.push({ title: '', type: '', url: '' }); render(); });
    // Perk
    const syncPerk = () => { const t = $('#f_pt', root).value; draft.perk = t ? { text: t, code: $('#f_pc', root).value, cost: Number($('#f_pk', root).value) } : null; dirty = true; };
    ['#f_pt', '#f_pc', '#f_pk'].forEach((s) => $(s, root)?.addEventListener('input', syncPerk));
    $('#rmPerk', root)?.addEventListener('click', () => { draft.perk = null; dirty = true; render(); });
    const syncDeal = () => { const t = $('#f_dt', root).value; draft.deal = t ? { title: t, code: $('#f_dc', root).value, days: Number($('#f_dd', root).value), free: $('#f_df', root).checked } : null; dirty = true; };
    ['#f_dt', '#f_dc', '#f_dd', '#f_df'].forEach((x) => $(x, root)?.addEventListener('input', syncDeal));
    $('#rmDeal', root)?.addEventListener('click', () => { draft.deal = null; dirty = true; render(); });

    $('#save', root)?.addEventListener('click', async () => {
      if (!draft.name.trim()) { toast('Give your HQ a name first.', 'bad'); tab = 'look'; return render(); }
      const wasOpen = !!b.openedAt;
      try {
        b = await app.api.save(bid, draft); dirty = false; await app.reload();
        if (!wasOpen && b.openedAt) { app.celebrate(bid, true); toast('Grand opening! Your HQ is live on the street.', 'good', 5000); }
        else toast('Saved. Your HQ is updated for every visitor.', 'good');
        fresh = false; render();
      } catch (e) { err(e); }
    });
    $('#enterMine', root)?.addEventListener('click', () => { if (dirty) return toast('Save your changes first.', 'bad'); closePanel(); app.enterBuilding(bid); });
    if (tab === 'grow') mountGrow(app, b, root, () => showEditor(app, bid, 'grow'));
    if (tab === 'stats') mountStats(app, b, root);
  }
  render();
}

function growHtml(b) {
  const packs = ['floors1', 'floors3', 'floors6'].map((k) => SKUS[k]);
  const listing = b.listing;
  return `
    <h3>Build higher</h3>
    <p class="muted">You have ${b.allowedFloors} floors unlocked (${FREE_FLOORS} free). Higher HQs are visible from further away and hold more products.</p>
    <div class="packs">${packs.map((s) => `<div class="pack ${s.badge ? 'best' : ''}">${s.badge ? `<em>${h(s.badge)}</em>` : ''}<b>${h(s.label)}</b><span class="big">${inr(s.price)}</span><span class="fine">${inr(Math.round(s.price / s.n))} per floor · ${s.days} days</span><button class="btn ${s.badge ? 'primary' : ''}" data-buy="${s.id}">Choose</button></div>`).join('')}</div>
    <h3>Get seen</h3>
    <div class="packs">
      ${['screenAd', 'drop', 'featured', 'billboard', 'pro'].map((k) => SKUS[k]).map((s) => `<div class="pack"><b>${h(s.label)}</b><span class="big">${inr(s.price)}</span><span class="fine">${h(s.note)}</span><button class="btn" data-buy="${s.id}">Choose</button></div>`).join('')}
    </div>
    <h3>Pitch Battle</h3>
    <p class="muted">Pitch on the stadium screen this week. Visitors vote, and the winner is announced in the City Ledger.</p>
    <div class="row"><input id="pitchTitle" maxlength="90" placeholder="Your one-line pitch" value="${h(b.tagline)}" aria-label="Pitch line"><button class="btn" id="pitchGo">Enter this week</button></div>
    <h3>Verified badge</h3>
    ${b.verified ? '<p class="note good">✓ Your domain is verified.</p>' : `<p class="muted">Prove you own your website: add this DNS TXT record to your domain, then press Verify.</p>
      <pre>business-city-verify=${h(b.verifyToken || '')}</pre><button class="btn" id="verifyGo">Verify my domain</button>`}
    <h3>Sell your startup</h3>
    ${listing ? `<p class="note">Listed for ${inrShort(listing.asking)} · ${listing.inquiries} buyer request${listing.inquiries === 1 ? '' : 's'}.</p><button class="btn" id="unlist">Take listing down</button>` : `
      <p class="muted">Put up a For Sale board and open a data room. Buyers request access; you decide who sees what. A ${MARKETPLACE_FEE_PCT}% success fee applies only if a sale closes.</p>
      <form class="form two" id="listForm">
        <label>Asking price (₹)<input name="asking" type="number" min="1" required></label>
        <label>Monthly revenue (₹)<input name="mrr" type="number" min="0"></label>
        <label>Age (months)<input name="ageMonths" type="number" min="0"></label>
        <label class="span2">Why you are selling<input name="reason" maxlength="300"></label>
        <label class="span2">What is included<input name="includes" maxlength="300" placeholder="Code, domain, customers, brand"></label>
        <button class="btn" type="submit">Put up the For Sale board</button>
      </form>`}
    <h3>Grow by inviting</h3>
    <p class="muted">Every ${REFERRALS_FOR_BONUS_FLOOR} founders who join with your code and claim a plot unlock one bonus floor for you, free.</p>`;
}

function mountGrow(app, b, root, again) {
  $$('[data-buy]', root).forEach((el) => el.onclick = async () => {
    const sku = el.dataset.buy;
    let extra = {};
    if (sku === 'screenAd') { const t = await modal(`<h2>Your screen ad</h2><p class="muted">Plays on every LED screen in the city for 7 days, between the city's own announcements. It is always labelled "Ad".</p><label class="form">Message (up to 70 characters)<input id="saText" maxlength="70" value="${h(b.tagline)}"></label><div class="row"><button class="btn primary" id="saOk">Continue</button><button class="btn ghost" data-x>Cancel</button></div>`, (r, done) => { $('#saOk', r).onclick = () => done($('#saText', r).value); $('[data-x]', r).onclick = () => done(null); }); if (t === null) return; extra = { text: t }; }
    if (sku === 'billboard') { const t = await modal(`<h2>Billboard message</h2><label class="form">Up to 60 characters<input id="bbText" maxlength="60" value="${h(b.tagline)}"></label><div class="row"><button class="btn primary" id="bbOk">Continue</button><button class="btn ghost" data-x>Cancel</button></div>`, (r, done) => { $('#bbOk', r).onclick = () => done($('#bbText', r).value); $('[data-x]', r).onclick = () => done(null); }); if (t === null) return; extra = { text: t }; }
    const r = await checkout(app, sku, b.id, extra);
    if (r) again();
  });
  $('#pitchGo', root)?.addEventListener('click', async () => { try { await app.api.applyPitch(b.id, { title: $('#pitchTitle', root).value }); toast('You are in this week\'s Pitch Battle. Share your HQ link to get votes.', 'good'); } catch (e) { err(e); } });
  $('#verifyGo', root)?.addEventListener('click', async () => { try { await app.api.verify(b.id); toast('Verified! The check mark is now on your HQ.', 'good'); await app.reload(); again(); } catch (e) { err(e); } });
  $('#unlist', root)?.addEventListener('click', async () => { try { await app.api.closeListing(b.id); await app.reload(); again(); } catch (e) { err(e); } });
  $('#listForm', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await app.api.createListing(b.id, Object.fromEntries(new FormData(e.target))); toast('Listed. Your For Sale board is up and buyers can request the data room.', 'good'); await app.reload(); again(); }
    catch (x) { err(x); }
  });
}

async function mountStats(app, b, root) {
  let a; try { a = await app.api.analytics(b.id); } catch (e) { return err(e); }
  $('#statsBody', root).innerHTML = `
    <div class="kpis">
      <div><b>${a.totals.uniques}</b><span>Unique visitors · ${a.days} days</span></div>
      <div><b>${a.totals.clicks}</b><span>Product and website clicks</span></div>
      <div><b>${a.ctr}%</b><span>Click-through rate</span></div>
      <div><b>${a.rank ? '#' + a.rank : '—'}</b><span>Skyline rank</span></div>
    </div>
    <h3>Visitors per day</h3>${bars(a.series, 'uniques', 'Unique visitors per day')}
    <h3>Clicks per day</h3>${bars(a.series, 'clicks', 'Clicks per day')}
    <ul class="facts"><li><span>Rating</span><b>${a.reviews ? `${a.rating} from ${a.reviews} reviews` : 'No reviews yet'}</b></li><li><span>Perks redeemed</span><b>${a.perksRedeemed}</b></li>
      <li><span>Deals unlocked</span><b>${a.dealsClaimed}</b></li><li><span>Coin crates collected at your door</span><b>${a.drops}</b></li>
      <li><span>People who arrived through your link (this week)</span><b>${a.crowd.arrivals} visits · ${a.crowd.signups} sign-ups</b></li></ul>
    ${a.pro ? `<h3>Clicks by product</h3><ul class="facts">${a.products.map((p) => `<li><span>${h(p.name)}</span><b>${p.clicks}</b></li>`).join('')}</ul>` :
      `<div class="locked"><b>Analytics Pro</b><p>See 30 days of history and which product gets the clicks. ${inr(SKUS.pro.price)} for 30 days.</p><button class="btn" id="getPro">Unlock Pro</button></div>`}
    ${a.inquiries.length ? `<h3>Buyer requests</h3>${a.inquiries.map((q) => `<div class="review"><b>${h(q.name)}</b> <span class="fine">${ago(q.at)}</span><p>${h(q.message)}</p></div>`).join('')}` : ''}`;
  $('#getPro', root)?.addEventListener('click', async () => { if (await checkout(app, 'pro', b.id)) showEditor(app, b.id, 'stats'); });
}

// ---------- Inside a building ----------
export function showProduct(app, b, pid) {
  const p = b.products.find((x) => x.id === pid);
  if (!p) return;
  openPanel(p.name, `
    ${p.image ? `<img class="pimg" alt="${h(p.name)}" src="${h(p.image)}">` : ''}
    <div class="chips">${p.badge ? `<span class="chip" style="--c:#111">${h(p.badge)}</span>` : ''}${sampleChip(b)}</div>
    <p class="big">${h(p.price)}</p>
    <p>${h(p.desc)}</p>
    ${p.url ? `<a class="btn primary" id="go" href="${h(p.url)}" target="_blank" rel="noopener nofollow">Get it on ${h(new URL(p.url).hostname)} ↗</a>` : '<p class="muted">No link yet.</p>'}
    <p class="fine">Sold by ${h(b.name)}. You are leaving Business City for the founder's own site.</p>`, (root) => {
    $('#go', root)?.addEventListener('click', () => app.api.click(b.id, p.id).then((r) => app.questDone(r)).catch(() => {}));
  });
}

export function showWebsite(app, b) {
  if (!b.website) return toast('This HQ has not added a website yet.');
  openPanel(b.name, `<p>${h(b.tagline || '')}</p><a class="btn primary" id="go" href="${h(b.website)}" target="_blank" rel="noopener nofollow">Open ${h(new URL(b.website).hostname)} ↗</a><p class="fine">You are leaving Business City for the founder's own site.</p>`, (root) => {
    $('#go', root).addEventListener('click', () => app.api.click(b.id, 'website').then((r) => app.questDone(r)).catch(() => {}));
  });
}

export function showElevator(app, b, current, go) {
  const n = b.products.reduce((m, p) => { const f = Math.min(p.floor || 2, b.floors); m[f] = (m[f] || 0) + 1; return m; }, {});
  openPanel(`Elevator · ${b.name}`, `
    <div class="lift">${Array.from({ length: b.floors }, (_, k) => b.floors - k).map((f) => `
      <button class="liftBtn ${f === current ? 'on' : ''}" data-f="${f}" ${f === current ? 'aria-current="true"' : ''}>
        <b>${f}</b><span>${f === 1 ? 'Lobby · reception, board, careers' : n[f] ? `Showroom · ${n[f]} product${n[f] > 1 ? 's' : ''}` : 'Studio floor'}</span></button>`).join('')}
    </div>
    <p class="fine">Floors 1 and 2 are free for every HQ. Founders can add more floors in Edit HQ.</p>`, (root) => {
    $$('[data-f]', root).forEach((x) => x.addEventListener('click', () => go(+x.dataset.f)));
  });
}

export function showText(title, body) { openPanel(title, `<p class="prewrap">${h(body)}</p>`); }

export function showJobs(app, b) {
  openPanel(`Careers at ${b.name}`, b.jobs.length ? b.jobs.map((j) => `<div class="review"><b>${h(j.title)}</b> <span class="fine">${h(j.type)}</span>${j.url ? `<p><a href="${h(j.url)}" target="_blank" rel="noopener nofollow">Apply ↗</a></p>` : ''}</div>`).join('') : '<p class="muted">No open roles right now.</p>');
}

export function showGuestbook(app, b, again) {
  openPanel(`Guestbook · ${b.name}`, `
    <p>${b.reviewCount ? `${stars(b.rating)} <b>${b.rating}</b> from ${b.reviewCount} review${b.reviewCount > 1 ? 's' : ''}` : 'No reviews yet. Be the first.'}</p>
    ${b.isOwner ? '' : `<form id="rv" class="form">
      <fieldset class="starsIn" aria-label="Rating">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rating" id="st${n}" value="${n}" ${n === 5 ? 'checked' : ''}><label for="st${n}" title="${n} stars">★</label>`).join('')}</fieldset>
      <label>Your honest review<textarea name="text" rows="3" maxlength="${LIMITS.review}" minlength="10" required placeholder="What did you like? What could be better?"></textarea></label>
      <button class="btn primary" type="submit">Post review</button></form>`}
    ${b.reviews.map((r) => `<div class="review"><b>${h(r.name)}</b> <span class="stars">${stars(r.rating)}</span> <span class="fine">${ago(r.at)}</span><p>${h(r.text)}</p></div>`).join('')}`, (root) => {
    $('#rv', root)?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!(await needUser(app, 'Sign in to post a review'))) return;
      const d = Object.fromEntries(new FormData(e.target));
      try { const r = await app.api.review(b.id, d); app.questDone(r); toast('Thanks! Your review is live.', 'good'); again(); } catch (x) { err(x); }
    });
  });
}

export function showPerk(app, b, again) {
  const p = b.perk;
  openPanel('Visitor perk', `
    <div class="offer"><div><b class="big">${h(p.text)}</b><span>Costs ${p.cost} coins. You have ${app.me ? app.me.user.coins : 0}.</span></div></div>
    ${p.code ? `<p>Your code:</p><p class="code">${h(p.code)}</p><button class="btn" id="cp">Copy code</button>` : `<button class="btn primary" id="rd">Redeem for ${p.cost} coins</button>`}
    <p class="fine">Coins have no cash value. You earn them by exploring, reviewing and voting. Each perk can be redeemed once per visitor.</p>`, (root) => {
    $('#cp', root)?.addEventListener('click', async () => toast((await copy(p.code)) ? 'Code copied.' : 'Select the code to copy it.'));
    $('#rd', root)?.addEventListener('click', async () => {
      if (!(await needUser(app, 'Sign in to use your coins'))) return;
      try { await app.api.redeem(b.id); await app.refreshMe(); toast('Perk unlocked!', 'good'); again(); } catch (e) { err(e); }
    });
  });
}

export function showDataRoom(app, b) {
  const l = b.listing;
  openPanel(`Data room · ${b.name}`, `
    <div class="offer"><div><b class="big">${inrShort(l.asking)}</b><span>Asking price</span></div></div>
    <ul class="facts">
      <li><span>Monthly revenue</span><b>${l.mrr ? inrShort(l.mrr) : 'Not shared'}</b></li>
      <li><span>Multiple</span><b>${l.mrr ? (l.asking / (l.mrr * 12)).toFixed(1) + '× annual revenue' : '—'}</b></li>
      <li><span>Age</span><b>${l.ageMonths ? l.ageMonths + ' months' : '—'}</b></li>
      <li><span>Includes</span><b>${h(l.includes || '—')}</b></li>
      <li><span>Reason</span><b>${h(l.reason || '—')}</b></li>
      <li><span>Seller verified</span><b>${l.verified ? 'Yes, domain verified' : 'Not yet'}</b></li>
    </ul>
    ${b.isOwner ? '<p class="note">This is your listing. Buyer requests appear in Analytics.</p>' : `
    <form id="inq" class="form">
      <label>Introduce yourself to the founder<textarea name="message" rows="4" minlength="20" maxlength="500" required placeholder="Who you are, what you would do with it, and your budget range."></textarea></label>
      <label class="check"><input type="checkbox" required> I will keep anything shared in the data room confidential.</label>
      <button class="btn primary" type="submit">Request data room access</button>
    </form>`}
    <p class="fine">Business City introduces buyers and sellers. Do your own due diligence; use escrow for payment. A ${l.feePct}% success fee applies to the seller only on a completed sale.</p>`, (root) => {
    $('#inq', root)?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!(await needUser(app, 'Sign in to contact the seller'))) return;
      try { await app.api.inquire(l.id, new FormData(e.target).get('message')); toast('Request sent. The founder will reply by email.', 'good'); closePanel(); } catch (x) { err(x); }
    });
  });
}

// ---------- City-wide panels ----------
export async function showDirectory(app, q = '', dist = '', filter = '') {
  const list = app.city.buildings.filter((b) => b.name !== 'Coming soon');
  const run = () => {
    const qq = q.trim().toLowerCase();
    const rows = list.filter((b) => (!qq || (b.name + ' ' + (b.tagline || '')).toLowerCase().includes(qq)) && (!dist || b.district === dist)
      && (!filter || (filter === 'hiring' ? b.hiring || b.status === 'hiring' : filter === 'perk' ? false : b.status === filter)))
      .sort((a, b) => (b.featured - a.featured) || b.score - a.score);
    return rows.length ? rows.map((b) => `<button class="lrow" data-go="${h(b.id)}"><img alt="" src="${b.logo ? h(b.logo) : app.initialsLogo(b.name, b.accent)}"><span><b>${h(b.name)}${b.verified ? ' ✓' : ''}</b><small>${h(b.tagline || '')}</small></span><span class="chips">${b.featured ? '<span class="chip" style="--c:#111">Featured</span>' : ''}${statusChip(b.status)}${sampleChip(b)}</span></button>`).join('') : '<p class="muted">No HQs match. Try another search.</p>';
  };
  openPanel('Directory', `
    <input id="dq" type="search" placeholder="Search startups and brands" value="${h(q)}" aria-label="Search">
    <div class="chips wrap">${['', ...Object.keys(DISTRICTS)].map((d) => `<button class="chip btnchip ${d === dist ? 'on' : ''}" data-d="${d}" style="--c:${d ? DISTRICTS[d].color : '#111'}">${d ? h(DISTRICTS[d].name) : 'All districts'}</button>`).join('')}</div>
    <div class="chips wrap">${[['', 'Everything'], ['hiring', 'Hiring'], ['raising', 'Raising'], ['forsale', 'For sale'], ['acquiring', 'Acquiring']].map(([k, l]) => `<button class="chip btnchip ${k === filter ? 'on' : ''}" data-f="${k}" style="--c:#555">${l}</button>`).join('')}</div>
    <div id="dres">${run()}</div>`, (root) => {
    const bindRows = () => $$('[data-go]', root).forEach((r) => r.onclick = () => { app.goTo(r.dataset.go); });
    $('#dq', root).addEventListener('input', (e) => { q = e.target.value; $('#dres', root).innerHTML = run(); bindRows(); });
    $$('[data-d]', root).forEach((c) => c.onclick = () => showDirectory(app, q, c.dataset.d, filter));
    $$('[data-f]', root).forEach((c) => c.onclick = () => showDirectory(app, q, dist, c.dataset.f));
    bindRows();
  }, { noFocus: true });
}

export function showMetro(app) {
  openPanel('Metro', `<p class="muted">Ride to any district in a second.</p>
    <button class="lrow" data-m="P"><span class="dot" style="--c:#111"></span><span><b>Founders Square</b><small>Plaza, stadium, auction house, city hall</small></span></button>
    ${Object.values(DISTRICTS).map((d) => `<button class="lrow" data-m="${d.id}"><span class="dot" style="--c:${d.color}"></span><span><b>${h(d.name)}</b><small>${h(d.blurb)}</small></span><span class="fine">${app.city.buildings.filter((b) => b.district === d.id).length} HQs</span></button>`).join('')}`,
  (root) => $$('[data-m]', root).forEach((r) => r.onclick = () => { closePanel(); app.metro(r.dataset.m); }));
}

export async function showQuests(app) {
  if (!app.me) return signIn(app, 'Sign in to earn coins');
  const qs = await app.api.quests();
  const u = app.me.user;
  const j = app.me.journey;
  openPanel('Quests and coins', `
    <div class="kpis"><div><b>${u.coins}</b><span>Coins</span></div><div><b>${u.streak.count} day${u.streak.count === 1 ? '' : 's'}</b><span>Streak · ${u.streak.freezes} freeze left this week</span></div></div>
    <h3>Today</h3>
    ${qs.map((q) => `<div class="quest ${q.done ? 'done' : ''}"><div class="qtop"><b>${h(q.label)}</b><span>${q.done ? '✓ ' : ''}+${q.coins}</span></div><div class="meter"><i style="width:${Math.round((q.progress / q.target) * 100)}%"></i></div><span class="fine">${q.progress} / ${q.target}${q.period === 'week' ? ' · this week' : ''}</span></div>`).join('')}
    <p class="fine">Coins have no cash value. Spend them on perks that startups offer inside their HQs. Quests reset at 05:30 IST.</p>
    ${j && j.buildingId ? `<h3>Founder journey</h3>${j.steps.map((s) => `<div class="step ${s.done ? 'done' : ''}">${s.done ? '✓' : '○'} ${h(s.label)}</div>`).join('')}<button class="btn" id="myhq">Open my HQ editor</button>` : ''}
    <h3>Invite founders</h3><p class="muted">Your code <b>${h(u.refCode)}</b> · ${u.refQualified} founder${u.refQualified === 1 ? '' : 's'} joined. Every ${REFERRALS_FOR_BONUS_FLOOR} unlock a bonus floor.</p>
    <button class="btn" id="cpRef">Copy invite link</button>`, (root) => {
    $('#myhq', root)?.addEventListener('click', () => showEditor(app, j.buildingId));
    $('#cpRef', root).onclick = async () => toast((await copy(app.inviteUrl())) ? 'Invite link copied.' : app.inviteUrl());
  });
}

export async function showSkyline(app) {
  const lb = await app.api.leaderboard();
  openPanel('The Skyline', `
    <p class="muted">Ranked by real engagement over the last 7 days: unique visitors, clicks, reviews and verification. The top 3 wear a crown on their roof. Money cannot buy a rank.</p>
    <ol class="rank">${lb.map((r, i) => `<li><button class="lrow" data-go="${h(r.id)}"><span class="pos">${i + 1}</span><span><b>${h(r.name)}${r.verified ? ' ✓' : ''}</b><small>${h(DISTRICTS[r.district].name)} · ${r.uniques} visitors · ${r.clicks} clicks${r.reviews ? ` · ${r.rating}★` : ''}</small></span><span class="score">${r.score}</span>${r.demo ? '<span class="chip ghost">Sample</span>' : ''}</button></li>`).join('')}</ol>`,
  (root) => $$('[data-go]', root).forEach((r) => r.onclick = () => app.goTo(r.dataset.go)));
}

export async function showMarket(app) {
  const ls = await app.api.listings();
  const mine = app.myBuildings()[0];
  openPanel('Auction House', `
    <p class="muted">Startups for sale. Every listing has a data room; buyers request access and founders decide who gets in.</p>
    ${ls.length ? ls.map((l) => `<div class="listing"><div class="ltop"><b>${h(l.name)}</b>${distChip(l.district)}${l.verified ? '<span class="chip" style="--c:#111">✓ Verified</span>' : ''}${l.demo ? '<span class="chip ghost">Sample</span>' : ''}</div>
      <div class="kpis small"><div><b>${inrShort(l.asking)}</b><span>Asking</span></div><div><b>${l.mrr ? inrShort(l.mrr) : '—'}</b><span>Monthly revenue</span></div><div><b>${l.ageMonths || '—'}</b><span>Months old</span></div></div>
      <p class="fine">${h(l.reason)}</p><div class="row"><button class="btn primary" data-dr="${h(l.bid)}">Open data room</button><button class="btn" data-go="${h(l.bid)}">Visit HQ</button></div></div>`).join('') : '<p class="muted">Nothing is for sale right now.</p>'}
    <h3>Selling?</h3><p class="muted">List from your HQ editor under Grow. Listing is free; a ${MARKETPLACE_FEE_PCT}% success fee applies only when a sale closes.</p>
    ${mine ? '<button class="btn" id="sell">List my startup</button>' : ''}`, (root) => {
    $$('[data-dr]', root).forEach((x) => x.onclick = async () => { try { showDataRoom(app, await app.api.building(x.dataset.dr)); } catch (e) { err(e); } });
    $$('[data-go]', root).forEach((x) => x.onclick = () => app.goTo(x.dataset.go));
    $('#sell', root)?.addEventListener('click', () => showEditor(app, mine.id, 'grow'));
  });
}

export async function showPitch(app) {
  const p = await app.api.pitches();
  const left = Math.max(0, p.endsAt - Date.now());
  const d = Math.floor(left / 86400000), hr = Math.floor((left % 86400000) / 3600000);
  const mine = app.myBuildings()[0];
  openPanel('Pitch Stadium', `
    <p class="muted">One vote per person per week. Voting closes in ${d} day${d === 1 ? '' : 's'} ${hr} h. The winner is announced in the City Ledger.</p>
    ${p.lastWinner ? `<p class="note">Last week's winner: <b>${h(p.lastWinner.name)}</b> with ${p.lastWinner.votes} votes.</p>` : ''}
    ${p.list.length ? p.list.map((x, i) => `<div class="pitch ${p.myVote === x.id ? 'mine' : ''}"><span class="pos">${i + 1}</span><span><b>${h(x.name)}</b><small>${h(x.title)}</small></span><span class="score">${x.votes}</span>
      <button class="btn small ${p.myVote ? '' : 'primary'}" data-v="${h(x.id)}" ${p.myVote ? 'disabled' : ''}>${p.myVote === x.id ? 'Your vote' : 'Vote'}</button><button class="btn small ghost" data-go="${h(x.bid)}">Visit</button></div>`).join('') : '<p class="muted">No pitches yet this week. Be the first.</p>'}
    ${mine ? '<button class="btn" id="enterP">Enter my startup</button>' : ''}`, (root) => {
    $$('[data-v]', root).forEach((x) => x.onclick = async () => {
      if (!(await needUser(app, 'Sign in to vote'))) return;
      try { const r = await app.api.vote(x.dataset.v); app.questDone(r); toast('Vote counted.', 'good'); showPitch(app); } catch (e) { err(e); }
    });
    $$('[data-go]', root).forEach((x) => x.onclick = () => app.goTo(x.dataset.go));
    $('#enterP', root)?.addEventListener('click', () => showEditor(app, mine.id, 'grow'));
  });
}

export async function showLedger(app) {
  const f = await app.api.feed();
  const c = app.city.counts;
  openPanel('City Ledger', `
    <div class="kpis"><div><b>${c.taken}</b><span>HQs built</span></div><div><b>${c.available}</b><span>Plots open</span></div><div><b>${c.founders}</b><span>Founders</span></div></div>
    <h3>Latest</h3>
    ${f.map((x) => `<button class="lrow" ${x.bid ? `data-go="${h(x.bid)}"` : ''}><span class="dot" style="--c:${x.type === 'opening' ? '#00a37a' : x.type === 'listing' ? '#e5484d' : '#7b61ff'}"></span><span><b>${h(x.text)}</b><small>${ago(x.at)}</small></span></button>`).join('') || '<p class="muted">Quiet day in the city.</p>'}
    <button class="btn" id="sky">See the Skyline ranking</button>`, (root) => {
    $$('[data-go]', root).forEach((x) => x.onclick = () => app.goTo(x.dataset.go));
    $('#sky', root).onclick = () => showSkyline(app);
  });
}

export function showBillboard(app, spot) {
  const bb = app.city.billboards[spot];
  if (bb) return app.goTo(bb.bid);
  const mine = app.myBuildings()[0];
  openPanel('Plaza billboard', `<p>Every visitor passes Founders Square. Put your HQ on this billboard for a week; a click takes people to your door.</p>
    <div class="offer"><div><b class="big">${inr(SKUS.billboard.price)}</b><span>7 days</span></div>${mine ? '<button class="btn primary" id="rent">Rent it</button>' : ''}</div>
    ${mine ? '' : '<p class="muted">Claim a plot and build your HQ first.</p>'}`, (root) => {
    $('#rent', root)?.addEventListener('click', () => showEditor(app, mine.id, 'grow'));
  });
}

export function showAccount(app) {
  if (!app.me) return signIn(app);
  const u = app.me.user;
  openPanel('You', `
    <div class="kpis"><div><b>${u.coins}</b><span>Coins</span></div><div><b>${u.streak.count}</b><span>Day streak</span></div><div><b>${u.plots.length}</b><span>Plots</span></div></div>
    <h3>Your avatar</h3>
    <div class="form two"><label>Outfit<input type="color" id="avB" value="${h(u.avatar.body)}"></label><label>Skin<input type="color" id="avH" value="${h(u.avatar.head)}"></label></div>
    <h3>Your HQs</h3>
    ${app.myBuildings().map((b) => `<button class="lrow" data-ed="${h(b.id)}"><span class="dot" style="--c:${b.accent}"></span><span><b>${h(b.name)}</b><small>${h(DISTRICTS[b.district].name)}</small></span><span class="fine">Edit</span></button>`).join('') || '<p class="muted">No HQ yet. Walk to any "Available plot" sign and claim it free.</p>'}
    <div class="row"><button class="btn" id="out">Sign out</button>${app.api.mode === 'local' ? '<button class="btn ghost" id="reset">Reset demo city</button>' : ''}</div>`, (root) => {
    const save = () => app.api.avatar({ body: $('#avB', root).value, head: $('#avH', root).value }).then(() => app.refreshMe()).catch(err);
    $('#avB', root).addEventListener('input', () => app.setAvatar({ body: $('#avB', root).value })); $('#avB', root).addEventListener('change', save);
    $('#avH', root).addEventListener('input', () => app.setAvatar({ head: $('#avH', root).value })); $('#avH', root).addEventListener('change', save);
    $$('[data-ed]', root).forEach((x) => x.onclick = () => showEditor(app, x.dataset.ed));
    $('#out', root).onclick = async () => { await app.api.signOut(); await app.refreshMe(null); closePanel(); toast('Signed out.'); };
    $('#reset', root)?.addEventListener('click', async () => { await app.api.resetDemo(); location.hash = ''; location.reload(); });
  });
}

// ---------- Visitor traffic engine panels ----------
const mins = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export async function showDeals(app) {
  let list; try { list = await app.api.deals(); } catch (e) { return err(e); }
  const free = list.filter((d) => d.free), rest = list.filter((d) => !d.free);
  const row = (d) => `<div class="deal ${d.free ? 'free' : ''}"><span class="dtag">${d.free ? 'FREE' : 'DEAL'}</span><span><b>${h(d.title)}</b><small>${h(d.name)}${d.verified ? ' ✓' : ''} · ${h(DISTRICTS[d.district]?.name || '')}</small></span>
    <span class="row">${d.claimed ? '<span class="chip" style="--c:#00a37a">Unlocked</span>' : ''}<button class="btn small primary" data-go="${h(d.bid)}">Go there</button></span></div>`;
  openPanel('City Deals', `
    <p class="muted">Every deal unlocks when you walk into the HQ. Walk, ride or fly there, step inside, and the code is yours.</p>
    ${free.length ? `<h3>Free</h3>${free.map(row).join('')}` : ''}
    ${rest.length ? `<h3>Offers</h3>${rest.map(row).join('')}` : ''}
    ${list.length ? '' : '<p class="muted">No deals running right now. Founders can add one in Edit HQ → Perk & deal.</p>'}
    <p class="fine">Deals are set by each startup. Business City does not sell these products; check the terms on the founder's site.</p>`, (root) => {
    $$('[data-go]', root).forEach((x) => x.onclick = () => app.goTo(x.dataset.go));
  });
}

export function showDeal(app, b, again) {
  const d = b.deal;
  openPanel(`${d.free ? 'Free deal' : 'City Deal'} · ${b.name}`, `
    <div class="offer"><div><b class="big">${h(d.title)}</b><span>${d.free ? 'Free · no purchase needed' : 'Offer from ' + h(b.name)}</span></div></div>
    ${d.code ? `<p>Your code:</p><p class="code">${h(d.code)}</p><div class="row"><button class="btn" id="cp">Copy code</button>${b.website ? `<a class="btn primary" id="go" href="${h(b.website)}" target="_blank" rel="noopener nofollow">Use it on ${h(new URL(b.website).hostname)} ↗</a>` : ''}</div>`
      : '<button class="btn primary" id="un">Unlock this deal</button>'}
    <p class="fine">You unlocked this by visiting in person. No coins needed. One code per visitor.</p>`, (root) => {
    $('#cp', root)?.addEventListener('click', async () => toast((await copy(d.code)) ? 'Code copied.' : 'Select the code to copy it.'));
    $('#go', root)?.addEventListener('click', () => app.api.click(b.id, 'website').then((r) => app.questDone(r)).catch(() => {}));
    $('#un', root)?.addEventListener('click', async () => {
      if (!(await needUser(app, 'Sign in to unlock deals'))) return;
      try { const r = await app.api.claimDeal(b.id); app.questDone(r); toast('Deal unlocked!', 'good'); again(); } catch (e) { err(e); }
    });
  });
}

export async function showJobsBoard(app, q = '') {
  let list; try { list = await app.api.jobs(); } catch (e) { return err(e); }
  const run = () => { const qq = q.trim().toLowerCase(); const rows = list.filter((j) => !qq || (j.title + ' ' + j.name + ' ' + j.type).toLowerCase().includes(qq));
    return rows.length ? rows.map((j) => `<div class="deal"><span class="dtag job">JOB</span><span><b>${h(j.title)}</b><small>${h(j.name)}${j.verified ? ' ✓' : ''} · ${h(j.type || 'Role')} · ${h(DISTRICTS[j.district]?.name || '')}</small></span>
      <span class="row">${j.url ? `<a class="btn small" href="${h(j.url)}" target="_blank" rel="noopener nofollow">Apply ↗</a>` : ''}<button class="btn small primary" data-go="${h(j.bid)}">Visit HQ</button></span></div>`).join('') : '<p class="muted">No roles match.</p>'; };
  openPanel('City Jobs', `
    <p class="muted">${list.length} open role${list.length === 1 ? '' : 's'} across the city. Visit the team's HQ before you apply: see what they build and who works there.</p>
    <input id="jq" type="search" placeholder="Search roles, companies, remote…" value="${h(q)}" aria-label="Search jobs">
    <div id="jres">${run()}</div>`, (root) => {
    const bind = () => $$('[data-go]', root).forEach((x) => x.onclick = () => app.goTo(x.dataset.go));
    $('#jq', root).addEventListener('input', (e) => { q = e.target.value; $('#jres', root).innerHTML = run(); bind(); });
    bind();
  }, { noFocus: true });
}

export async function showPassport(app) {
  const [p, race, crowd] = await Promise.all([app.me ? app.api.passport() : null, app.api.raceBoard(), app.api.crowd()]).catch((e) => { err(e); return []; });
  const groups = p ? [...new Set(p.stamps.map((s) => s.group))] : [];
  openPanel('City Passport', `
    ${p ? `<div class="kpis"><div><b>${p.done} / ${p.total}</b><span>Stamps</span></div><div><b>${p.hqs}</b><span>HQs visited</span></div><div><b>${p.citizen ? 'Citizen ✓' : '+' + p.reward}</b><span>${p.citizen ? 'Passport complete' : 'coins when complete'}</span></div></div>
      <div class="meter"><i style="width:${Math.round((p.done / p.total) * 100)}%"></i></div>
      ${groups.map((g) => `<h3>${h(g)}</h3><div class="stamps">${p.stamps.filter((s) => s.group === g).map((s) => `<span class="stamp ${s.done ? 'done' : ''}" style="--c:${s.color || '#111'}" title="${h(s.label)}">${s.done ? '✓' : '○'} ${h(s.label)}</span>`).join('')}</div>`).join('')}
      <p class="fine">Walk into each district, press E at every Founders Square landmark, fly the Sky Rings once and visit 10 HQs to become a Citizen. Stamps never expire.</p>`
      : '<p class="muted">Sign in to collect stamps as you explore. Stamps never expire.</p><button class="btn primary" id="si">Sign in</button>'}
    <h3>Sky Rings · this week</h3>
    ${race.length ? `<ol class="rank">${race.map((r) => `<li class="lrow"><span class="pos">${r.rank}</span><span><b>${h(r.name)}</b></span><span class="score">${mins(r.ms)}</span></li>`).join('')}</ol>` : '<p class="muted">No laps yet this week. Take the jet (press 4) and fly through the glowing rings.</p>'}
    <h3>Crowd Pullers · this week</h3>
    <p class="muted">HQs that bring new people into the city through their own links. ${h(crowd.prize)}.</p>
    ${crowd.top.length ? `<ol class="rank">${crowd.top.map((r, i) => `<li><button class="lrow" data-go="${h(r.bid)}"><span class="pos">${i + 1}</span><span><b>${h(r.name)}</b><small>${r.arrivals} arrivals · ${r.signups} sign-ups</small></span><span class="score">${r.score}</span></button></li>`).join('')}</ol>` : '<p class="muted">Share your HQ link to get on this board.</p>'}`, (root) => {
    $('#si', root)?.addEventListener('click', async () => { if (await signIn(app, 'Sign in to collect stamps')) showPassport(app); });
    $$('[data-go]', root).forEach((x) => x.onclick = () => app.goTo(x.dataset.go));
  });
}

// ---------- Controls and settings (? key, or the Help button) ----------
const CONTROLS = {
  walk: { name: 'Walking', keys: [['W A S D or arrows', 'Walk. Forward is away from the camera.'], ['Shift', 'Run'], ['Click the ground', 'Walk there on your own'], ['E or Enter', 'Go through the door, or use what is in front of you'], ['Drag', 'Look around'], ['Wheel', 'Zoom the camera'], ['Q or R', 'Turn the camera']],
    touch: [['Left joystick', 'Walk'], ['Drag on the right', 'Look around'], ['Tap a building', 'See the HQ card'], ['Enter button', 'Go through the door you are next to']] },
  bike: { name: 'Scooter', keys: [['W or Up', 'Throttle'], ['S or Down', 'Brake, then reverse'], ['A D or Left Right', 'Steer. Let go and it straightens up.'], ['Space', 'Hard brake']],
    touch: [['Joystick up or down', 'Throttle, or brake and reverse'], ['Joystick left or right', 'Steer'], ['Brake button', 'Hard brake']] },
  car: { name: 'Car', keys: [['W or Up', 'Throttle'], ['S or Down', 'Brake, then reverse (R on the dial)'], ['A D or Left Right', 'Steer. Let go and it straightens up.'], ['Space', 'Hard brake']],
    touch: [['Joystick up or down', 'Throttle, or brake and reverse'], ['Joystick left or right', 'Steer'], ['Brake button', 'Hard brake']] },
  jet: { name: 'Jet', keys: [['W or S', 'Faster or slower'], ['A or D', 'Turn'], ['Space', 'Climb'], ['Shift or C', 'Dive'], ['Sky tour button', 'Let the autopilot fly you over the best HQs']],
    touch: [['Joystick left or right', 'Turn'], ['Joystick up or down', 'Dive or climb'], ['Sky tour button', 'Autopilot']] },
};
export function showControls(app, mode = 'walk', touch = false) {
  const order = [mode, ...['walk', 'bike', 'car', 'jet'].filter((m) => m !== mode)];
  const s = app.settings;
  const block = (m) => {
    const c = CONTROLS[m]; const rows = touch ? c.touch : c.keys;
    return `<section class="ctl${m === mode ? ' now' : ''}"><h4>${c.name}${m === mode ? ' <span class="nowTag">you now</span>' : ''}</h4>
      <dl>${rows.map(([k, d]) => `<dt>${k.split(' or ').map((x) => `<kbd>${h(x)}</kbd>`).join(' or ')}</dt><dd>${h(d)}</dd>`).join('')}</dl></section>`;
  };
  openPanel('Controls and settings', `
    <div class="ctlGrid">${order.map(block).join('')}</div>
    <section class="ctl"><h4>Anywhere in the city</h4><dl>
      ${(touch ? [['Map button', 'The full city map. Tap a place to go there.'], ['Mode buttons', 'Walk, Scooter, Car or Jet']]
        : [['M', 'The full city map. Click a place to go there.'], ['1 2 3 4, or V', 'Walk, Scooter, Car, Jet'], ['N', 'Day or night'], ['/', 'Find a startup'], ['Esc', 'Close a panel, or leave a building'], ['? or H', 'This help']])
        .map(([k, d]) => `<dt>${k.split(', or ').map((x) => `<kbd>${h(x)}</kbd>`).join(' or ')}</dt><dd>${h(d)}</dd>`).join('')}
    </dl></section>
    <section class="ctl"><h4>Settings</h4>
      <label class="check"><input type="checkbox" id="setAssist" ${s.assist() ? 'checked' : ''}> Street assist: when you let go of the steering, the car lines itself up with the street</label>
      <label class="check"><input type="checkbox" id="setSound" ${s.sound() ? 'checked' : ''}> Engine sound</label>
      <label class="check"><input type="checkbox" id="setHd" ${s.hd() ? 'checked' : ''}> HD graphics (turn off on a slow device)</label>
      <label class="check"><input type="checkbox" id="setNight" ${s.night() ? 'checked' : ''}> Night</label>
    </section>`, (root) => {
    $('#setAssist', root).onchange = (e) => s.setAssist(e.target.checked);
    $('#setSound', root).onchange = (e) => s.setSound(e.target.checked);
    $('#setHd', root).onchange = (e) => s.setHd(e.target.checked);
    $('#setNight', root).onchange = (e) => s.setNight(e.target.checked);
  });
}

// ---------- Photo mode ----------
// Inside the Claude artifact viewer a plain download link does nothing, so saving goes through
// the viewer's downloads capability (app.downloads, resolved at start-up), and spot links are left
// out because the viewer's address is not one a friend can open. In a normal browser: plain link.
export function showPhoto(app, canvas, link, place) {
  const url = canvas.toDataURL('image/jpeg', 0.92);
  const file = `business-city-${place.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.jpg`;
  const viewer = !!app.inViewer;
  const canSave = !viewer || !!app.downloads;
  openPanel('Your photo', `
    <img class="photoPrev" src="${url}" alt="Photo of ${h(place)}">
    <p class="muted">${h(place)}. ${viewer ? 'Save it to keep or post it. Links to a spot work on the live site.' : 'Save it or share it. The link takes a friend to this exact spot.'}</p>
    <div class="row">
      ${!canSave ? '' : viewer ? '<button class="btn primary" id="phSave">Save photo</button>' : `<a class="btn primary" id="phSave" href="${url}" download="${h(file)}">Save photo</a>`}
      <button class="btn" id="phShare" hidden>Share</button>
      ${viewer ? '' : '<button class="btn" id="phLink">Copy link to this spot</button>'}
    </div>`, (root) => {
    const lk = $('#phLink', root);
    if (lk) lk.onclick = async () => toast((await copy(link)) ? 'Link copied. Anyone who opens it lands right here.' : 'Copy this link: ' + link, '', 6000);
    const sv = $('#phSave', root);
    if (viewer && sv) sv.onclick = () => canvas.toBlob(async (blob) => {
      if (!blob) return;
      try { await app.downloads.save({ filename: file, data: blob }); toast('Photo saved.'); }
      catch (e) {
        const c = e && e.code;
        if (c === 'declined') return;
        if (c === 'rate_limited') toast('One moment, then try again.');
        else { sv.hidden = true; toast(c === 'host_unavailable' ? 'This app cannot save files. Open the city in a browser to save photos.' : 'Saving is not available here.'); }
      }
    }, 'image/jpeg', 0.92);
    const sb = $('#phShare', root);
    if (viewer) return;
    canvas.toBlob((blob) => {
      if (!blob || !navigator.canShare) return;
      const f = new File([blob], file, { type: 'image/jpeg' });
      if (!navigator.canShare({ files: [f] })) return;
      sb.hidden = false;
      sb.onclick = () => navigator.share({ files: [f], title: 'Business City', text: `${place}, in Business City`, url: link }).catch(() => {});
    }, 'image/jpeg', 0.92);
  });
}
