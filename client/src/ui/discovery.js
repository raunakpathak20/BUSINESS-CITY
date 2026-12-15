// Guest discovery is deliberately independent of accounts, coins and payouts.
// Store only local bookmark identifiers and actual HQ visits on today's route.
import { DISTRICTS, STATUSES } from '../../../shared/config.js';
import { searchCity } from '../../../shared/discovery.js';
import { $, $$, h, closePanel, copy, openPanel, toast, modal } from './dom.js';
import { icon } from './icons.js';
import { showService } from './panels.js';

const filters = [['', 'All businesses'], ['deals', 'With deals'], ['hiring', 'Hiring'],
  ['raising', 'Raising'], ['forsale', 'For sale'], ['acquiring', 'Acquiring']];
const options = (choices, value) => choices.map(([id, name]) =>
  `<option value="${h(id)}" ${id === value ? 'selected' : ''}>${h(name)}</option>`).join('');
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; } };
const write = (key, data) => { try { localStorage.setItem(key, JSON.stringify(data)); } catch { toast('Storage unavailable. Changes will last for this visit.'); } };
const itemKey = (bid, pid) => JSON.stringify([bid, pid]);
const sample = b => b.demo ? '<span class="sample">Sample</span>' : '';
const district = b => h(DISTRICTS[b.district]?.name || '');
const floorOf = (b, p) => Math.max(1, Math.min(p.floor || 1, b.floors));
const empty = (title, text, button) => `<div class="emptyState">${icon('compass', 34)}
  <b>${title}</b><p>${text}</p><button class="btn" id="resetSearch">${button}</button></div>`;

export function createDiscovery(app) {
  const savedKey = 'bc.saved.' + app.api.mode;
  const trailKey = 'bc.trail.' + app.api.mode;
  const stored = read(savedKey, []);
  const saves = new Set(Array.isArray(stored) ? stored : []);
  let progress = read(trailKey, {});
  const business = id => app.city.buildings.find(b => b.id === id);
  const catalog = () => app.city.catalog || [];
  const savedProducts = () => catalog().filter(p => saves.has(itemKey(p.bid, p.id)) && business(p.bid)).reverse();
  function mini() {
    const bar = $('#questMini'), t = app.city.trail;
    const button = app.photoMode ? $('#photoSaved') : $('#saved');
    button.classList.toggle('hasSaved', savedProducts().length > 0);
    if (app.photoMode) return;
    bar.hidden = !t?.stops?.length || !!app.inside;
    if (!t?.stops?.length) return;
    if (t.day !== progress.day || !Array.isArray(progress.seen)) progress = { day: t.day, seen: [] };
    const total = t.stops.length, count = t.stops.filter(id => progress.seen.includes(id)).length;
    bar.innerHTML = `<button class="qm glass" title="Visit today's featured stops">
      <i>${icon(count === total ? 'trophy' : 'route', 21)}</i>
      <div><span>${count === total ? 'Trail complete' : 'Daily trail'} <small>${count}/${total}</small></span>
        <div class="segments">${t.stops.map((_, i) => `<i class="${i < count ? 'filled' : ''}"></i>`).join('')}</div>
      </div>${icon('next', 16)}</button>`;
    $('.qm', bar).onclick = trail;
  }
  function next(bid) {
    const stops = app.city.trail?.stops || [];
    return stops.includes(bid) && stops.find(id => !progress.seen.includes(id));
  }
  function visit(bid) {
    const t = app.city.trail;
    if (!t?.stops.includes(bid) || progress.seen.includes(bid)) return;
    progress.seen.push(bid);
    write(trailKey, progress);
    mini();
    if (!next(bid)) toast('Daily trail complete! Explore a new route tomorrow.', 'good');
  }
  function trail() {
    const rows = app.city.trail.stops.map(business).filter(Boolean);
    const done = rows.every(b => progress.seen.includes(b.id));
    openPanel('Daily trail', `
      <div class="feature">${icon(done ? 'trophy' : 'route', 28)}<b>${done ? 'All stops visited' : 'Meet today’s businesses'}</b>
        <span>${done ? 'Your next route arrives tomorrow.' : 'Step inside each HQ in any order. Your progress stays on this device until midnight UTC.'}</span></div>
      ${rows.map((b, i) => {
        const seen = progress.seen.includes(b.id);
        return `<button class="result trailStop" data-stop="${i}">
          <i class="stopNum ${seen ? 'complete' : ''}">${seen ? icon('check') : i + 1}</i>
          <span><small>${district(b)} ${sample(b)}</small><b>${h(b.name)}</b>
          <small>${h(b.deal?.title || b.tagline)}</small></span>${icon('arrow')}</button>`;
      }).join('')}
      <button class="btn wide" id="trailMore">${icon('search')} Explore all businesses</button>`, root => {
      $$('[data-stop]', root).forEach(btn => btn.onclick = () => app.enterBuilding(rows[btn.dataset.stop].id));
      $('#trailMore', root).onclick = () => browse();
    });
  }

  function saveButton(b, p, text = false) {
    const saved = saves.has(itemKey(b.id, p.id));
    const label = saved ? 'Remove ' + p.name + ' from saved' : 'Save ' + p.name;
    return `<button data-save class="${text ? 'btn ' : ''}saveItem" aria-label="${h(label)}" title="${h(label)}" aria-pressed="${saved}">${icon('saved')}${text ? (saved ? 'Saved' : 'Save') : ''}</button>`;
  }
  function toggle(b, p) {
    const k = itemKey(b.id, p.id);
    if (!saves.delete(k)) saves.add(k);
    write(savedKey, [...saves]);
    mini();
  }
  function itemRows(root, items, back, owner = null) {
    root.innerHTML = items.map((p, i) => {
      const b = owner || business(p.bid);
      const photo = p.image || (p.hasImage && app.api.mode === 'server'
        ? `/product/${encodeURIComponent(b.id)}/${encodeURIComponent(p.id)}/photo` : '');
      return `<div class="shopRow" data-item="${i}">
        <button class="result productRow">
          ${photo ? `<img src="${h(photo)}" loading="lazy" alt="">` : `<i class="tile" style="--a:${h(b.accent)}">${icon(b.category || 'bag', 23)}</i>`}
          <span><small>${h(b.name)} ${sample(b)}</small><b>${h(p.name)}</b>
          <strong>${h(p.price || 'View details')}</strong>${p.badge ? `<small> · ${h(p.badge)}</small>` : ''}</span>
        </button>${b.anchor ? '' : saveButton(b, p)}</div>`;
    }).join('');
    $$('[data-item]', root).forEach(row => {
      const p = items[row.dataset.item], b = owner || business(p.bid);
      $('[data-save]', row)?.addEventListener('click', () => {
        toggle(b, p);
        if ($('#savedResults')) saved();
        else itemRows(root, items, back, owner);
      });
      $('.productRow', row).onclick = async () => {
        if (b.anchor) return showService(app, b, p.id);
        try {
          const full = owner || await app.api.building(p.bid);
          if (row.isConnected) product(full, p.id, back);
        } catch (e) { toast(e.message, 'bad'); }
      };
    });
  }
  function browse(query = '', dist = '', filter = '', tab = 'businesses') {
    openPanel('Discover', `
      <div class="browser">
        <label class="lookup">${icon('search', 19)}<input id="dq" type="search" placeholder="Search businesses, products, prices…" value="${h(query)}" aria-label="Search businesses and products"></label>
        <div class="selectors">
          <select id="dd" aria-label="District">${options([['', 'All districts'], ...Object.values(DISTRICTS).map(d => [d.id, d.name])], dist)}</select>
          <select id="df" aria-label="Business filter">${options(filters, filter)}</select>
        </div>
        <div class="tabbar"><button data-type="businesses"></button><button data-type="products"></button></div>
      </div>
      <div id="dres"></div>`, root => {
      const input = $('#dq', root), results = $('#dres', root);
      const redraw = () => {
        const matches = searchCity(app.city, { query, district: dist, filter });
        $$('[data-type]', root).forEach(btn => {
          const type = btn.dataset.type;
          btn.setAttribute('aria-pressed', String(type === tab));
          btn.innerHTML = `${type === 'products' ? 'Products' : 'Businesses'} <small>${matches[type].length}</small>`;
        });
        if (!matches[tab].length && !app.city.buildings.length) {
          // A brand-new city: nothing to find yet, so point founders at a plot.
          results.innerHTML = empty('No HQs yet', `All ${app.city.counts.available} plots are open. Build the first HQ and it shows up here.`, 'Build the first HQ');
          $('#resetSearch', root).onclick = () => { closePanel(); document.getElementById('myHq')?.click(); };
        } else if (!matches[tab].length) {
          results.innerHTML = empty('No matches', 'Try another name, price or district.', 'Clear filters');
          $('#resetSearch', root).onclick = () => browse('', '', '', tab);
        } else if (tab === 'products') {
          itemRows(results, matches.products, () => browse(query, dist, filter, tab));
        } else {
          results.innerHTML = matches.businesses.map((b, i) => `<button class="result" data-company="${i}">
            <img alt="" src="${h(b.logo || app.initialsLogo(b.name, b.accent))}">
            <span><small>${district(b)} ${sample(b)}${b.featured ? ' · Featured' : ''}</small>
            <b>${h(b.name)}${b.verified ? ' ✓' : ''}</b><small>${h(b.tagline)}</small>
            <strong>${[b.deal && 'Deal', b.hiring && 'Hiring', b.status !== 'open' && b.status !== 'hiring' && STATUSES[b.status]?.label,
              b.products && (b.products + (b.products === 1 ? ' product' : ' products'))].filter(Boolean).map(h).join(' · ')}</strong></span>
            ${icon('next', 17)}</button>`).join('');
          $$('[data-company]', root).forEach(btn => btn.onclick = () => app.goTo(matches.businesses[btn.dataset.company].id));
        }
        root.scrollTop = 0;
      };
      input.oninput = () => { query = input.value; redraw(); };
      $('#dd', root).onchange = e => { dist = e.target.value; redraw(); };
      $('#df', root).onchange = e => { filter = e.target.value; redraw(); };
      $$('[data-type]', root).forEach(btn => btn.onclick = () => { tab = btn.dataset.type; redraw(); });
      redraw();
      if (!matchMedia('(pointer: coarse)').matches) input.focus();
    }, { noFocus: true });
  }
  function saved() {
    const items = savedProducts();
    openPanel('Saved products', items.length
      ? '<p class="muted">Your shortlist on this device.</p><div id="savedResults"></div>'
      : empty('Your shortlist is empty', 'Use the bookmark beside a product to find it here later.', 'Browse products'),
    root => {
      if (items.length) itemRows($('#savedResults', root), items, saved);
      else $('#resetSearch', root).onclick = () => browse('', '', '', 'products');
    });
  }
  function showcase(b) {
    openPanel(b.name, `<p class="muted">${b.anchor ? 'Services' : 'Shop'} · ${b.products.length} ${sample(b)}</p>
      ${b.products.length ? '' : '<p>This HQ has no products on display yet.</p>'}
      <div id="stock"></div>`, root => itemRows($('#stock', root), b.products, () => showcase(b), b));
  }
  async function enterFloor(b, p) {
    if (app.inside !== b.id) await app.enterBuilding(b.id, p, b);
    else { closePanel(); app.openFloor(floorOf(b, p), p.id); }
    return app.inside === b.id;
  }
  async function link(bid, pid) {
    try {
      const b = await app.api.building(bid), p = b.products.find(p => p.id === pid);
      if (!p) return toast('This product is no longer available.', 'bad');
      if (await enterFloor(b, p)) product(b, p.id);
    } catch (e) { toast(e.message, 'bad'); }
  }
  function product(b, pid, back = () => showcase(b)) {
    const p = b.products.find(p => p.id === pid);
    if (!p) return toast('This product is no longer available.', 'bad');
    const share = app.api.mode === 'server' ? location.origin + '/product/' : location.href.split('#')[0] + '#product-';
    const itemUrl = share + encodeURIComponent(b.id) + '/' + encodeURIComponent(p.id);
    const host = p.url ? new URL(p.url).hostname : '';
    const buy = b.demo ? `<button class="btn primary" id="demoBuy">${icon('bag')} Try demo checkout</button>`
      : p.url ? `<a class="btn primary" id="go" href="${h(p.url)}" target="_blank" rel="noopener noreferrer nofollow">Continue to ${h(host)} ${icon('external')}</a>`
      : '<p class="muted">This seller has not added a purchase link.</p>';
    openPanel(p.name, `<div class="productDetail">
      <button class="backLink">${icon('prev', 16)} Back to products</button>
      ${p.image ? `<img class="pimg" src="${h(p.image)}" alt="${h(p.name)}">` : `<div class="productArt" style="--a:${h(b.accent)}">${icon(b.category, 57)}<b>${h(b.name)}</b></div>`}
      <div class="itemPrice"><b>${h(p.price || 'Ask seller')}</b> ${sample(b)} <span>${h(p.badge)}</span></div>
      <p>${h(p.desc)}</p>${buy}
      <p class="fine">${b.demo ? 'Fictional product. No payment or personal details are collected.' : p.url ? 'You’ll finish on the seller’s website. Check the price, terms and delivery there.' : ''}</p>
      <div class="row">${saveButton(b, p, true)}<button class="btn" id="shareProduct">${icon('share')} Share</button></div>
      ${app.photoMode ? '' : `<button class="result" id="seeItem">${icon('hq', 25)}<span><small>See in 3D · Floor ${floorOf(b, p)}</small><b>${h(b.name)}</b></span>${icon('arrow')}</button>`}
    </div>`, root => {
      $('.backLink', root).onclick = back;
      if (!app.photoMode) $('#seeItem', root).onclick = () => enterFloor(b, p);
      $('[data-save]', root).onclick = () => { toggle(b, p); product(b, pid, back); };
      $('#shareProduct', root).onclick = async () => {
        if (await copy(itemUrl)) return toast('Product link copied.', 'good');
        modal(`<h2>Share product</h2><input readonly value="${h(itemUrl)}"><button class="btn" id="done">Done</button>`, (m, done) => {
          $('input', m).select();
          $('#done', m).onclick = () => done();
        });
      };
      $('#go', root)?.addEventListener('click', () => app.api.click(b.id, p.id).then(r => app.questDone(r)).catch(() => {}));
      $('#demoBuy', root)?.addEventListener('click', () => demoOrder(b, p, back));
    });
  }
  async function demoOrder(b, p, back) {
    const ok = await modal(`<h2>Review demo order</h2>
      <p>${h(b.name)} · Sample</p><div class="orderSummary"><b>${h(p.name)}</b><b>${h(p.price)}</b></div>
      <p>This is a simulation. No payment will be taken and nothing will be delivered.</p>
      <div class="row"><button class="btn primary" id="confirmDemo">Confirm demo order</button>
      <button id="cancelDemo" class="btn">Cancel</button></div>`, (root, done) => {
      $('#confirmDemo', root).onclick = () => done(true);
      $('#cancelDemo', root).onclick = () => done(false);
    });
    if (ok) openPanel('Demo order complete', `<div class="feature">${icon('check', 30)}
      <b>${h(p.name)}</b><span>${h(b.name)} · ${h(p.price)}</span></div>
      <p>No charge was made. This sample order is only visible here.</p>
      <button class="btn" id="continue">Continue exploring</button>`, root => { $('#continue', root).onclick = back; });
  }
  return { browse, showcase, product, link, saved, trail, visit, mini, next };
}
