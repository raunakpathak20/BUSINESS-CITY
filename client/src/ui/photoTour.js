// A lightweight, explicitly labelled tour of actual game captures. The
// directory, shortlist and product links still use the current city's data.
import { $, $$, h, closePanel, panelOpen, toast } from './dom.js';
import { icon, decorate, initialsLogo } from './icons.js';
import { createDiscovery } from './discovery.js';
import { createLocalApi } from '../api/local.js';
import { createRemoteApi } from '../api/remote.js';

const scenes = [
  ['Sky', 'Above Business City'], ['Car', 'Investor Row'], ['Plaza', 'Founders Square'],
  ['Shop', 'Chai Republic'], ['Cafe', 'Inside the café'], ['Kit', 'Masala Chai Kit'], ['Night', 'After dark'],
];
const photo = key => key === 'Sky' ? 'var(--arrival)' : `url("${window.BC_PHOTOS?.[key] || '/tour/' + key + '.webp'}")`;

export async function photoTour(screen, requested) {
  const server = document.documentElement.dataset.mode === 'server';
  const api = server ? createRemoteApi() : createLocalApi();
  const title = $('.arrivalTitle', screen), nav = $('nav', screen);
  document.body.classList.add('photos');
  screen.classList.add('photoTour');
  screen.innerHTML = `
    <div class="tourScene"></div>
    <header class="tourHead">
      <div class="tourRight">
        <button class="glass" id="photoSaved" aria-label="Saved products">${icon('saved')}</button>
        <button class="glass" id="try3D" aria-expanded="false">${icon('jet')} 3D mode</button>
      </div>
      <div class="tourHelp glass" hidden>
        <b>Fly your own jet</b>
        <p>${!requested ? 'This browser doesn’t have WebGL 2. Open the city in a browser with hardware acceleration enabled for free flight and walkable showrooms.' : 'Fly freely or choose Sky tour to visit all eight districts. The 3D city requires WebGL 2.'}</p>
        <a class="cta" href="${server ? '/' : h(location.pathname)}">${!requested ? 'Retry 3D' : 'Enter the 3D city'}</a>
      </div>
    </header>
    <footer class="tourFoot">
      <div class="tourTitle" aria-live="polite">
        <small>${icon('photo', 16)} Sample city · Photo tour <span id="step"></span></small>
        <h1></h1>
        <div class="tourActions">
          <button id="tourShop" class="cta" disabled>${icon('bag')} <span>Explore products</span> ${icon('arrow')}</button>
          <button class="glass" id="tourPrev" aria-label="Previous photo">${icon('prev',21)}</button>
          <button class="glass" id="tourNext" aria-label="Next photo">${icon('next',21)}</button>
        </div>
      </div>
      <div class="tourStrip" role="group" aria-label="Tour scenes">
        ${scenes.map(([,label]) => `<button aria-label="${label}" title="${label}"></button>`).join('')}
      </div>
    </footer>`;
  const head = $('.tourHead');
  head.prepend(title);
  if (nav) title.after(nav);
  decorate(screen);
  decorate($('#panel'));
  let current = 0;
  const photos = $$('.tourStrip button');
  const app = { api, photoMode: true, initialsLogo, city: { buildings: [] }, questDone() {},
    async goTo(bid) {
      if (server) { location.href = '/b/' + encodeURIComponent(bid); return; }
      try { discovery.showcase(await api.building(bid)); } catch (e) { toast(e.message, 'bad'); }
    },
  };
  const discovery = createDiscovery(app);
  const cafe = () => app.city.buildings.find(b => b.demo && b.id === 'demop123');
  const view = index => {
    current = (index + scenes.length) % scenes.length;
    const [key, label] = scenes[current];
    $('.tourScene').style.backgroundImage = photo(key);
    $('.tourTitle h1').textContent = label;
    $('#step').textContent = (current + 1) + ' / ' + scenes.length;
    $('#tourShop span').textContent = cafe() && ['Shop','Cafe','Kit'].includes(key) ? 'Shop the café' : 'Explore products';
    photos.forEach((el,i) => el.setAttribute('aria-pressed', String(i === current)));
  };
  photos.forEach((el,i) => {
    el.style.backgroundImage = photo(scenes[i][0]);
    el.onclick = () => view(i);
  });
  view(0);
  $('#tourPrev').onclick = () => view(current - 1);
  $('#tourNext').onclick = () => view(current + 1);
  const help = show => {
    $('.tourHelp').hidden = !show;
    $('#try3D').setAttribute('aria-expanded', String(show));
  };
  $('#try3D').onclick = () => { closePanel(); help($('.tourHelp').hidden); };
  $('#panelClose').onclick = closePanel;
  $('#photoSaved').onclick = () => { help(false); discovery.saved(); };
  $('#tourShop').onclick = () => {
    help(false);
    const b = cafe();
    if (b && ['Shop', 'Cafe', 'Kit'].includes(scenes[current][0])) {
      api.building(b.id).then(full => {
        if (scenes[current][0] === 'Kit') discovery.product(full, 'item1');
        else discovery.showcase(full);
      }).catch(e => toast(e.message, 'bad'));
    } else discovery.browse('', '', '', 'products');
  };
  addEventListener('keydown', e => {
    if (!$('#modal').hidden) return;
    if (e.key === 'Escape') { closePanel(); help(false); return; }
    if (panelOpen()) return;
    if (e.key === 'ArrowLeft') view(current - 1);
    if (e.key === 'ArrowRight') view(current + 1);
  });
  try {
    app.city = await api.city();
    discovery.mini();
    $('#tourShop').disabled = false;
    const route = async () => {
      const parts = location.hash.match(/^#product-([^/]+)\/(.+)$/);
      if (parts) {
        try {
          const b = await api.building(decodeURIComponent(parts[1]));
          const pid = decodeURIComponent(parts[2]);
          if (b.id === cafe()?.id) view(pid === 'item1' ? 5 : 4);
          discovery.product(b, pid);
        } catch { toast('This item is no longer available.'); }
      } else if (location.hash.startsWith('#b-') && !location.hash.startsWith('#b-anchor:')) {
        try {
          const b = await api.building(location.hash.slice(3));
          if (b.id === cafe()?.id) view(4);
          discovery.showcase(b);
        } catch { toast('This business is no longer available.'); }
      }
    };
    addEventListener('hashchange', route);
    await route();
  } catch {
    toast('Could not load products. The photo tour is still available.');
  }
}
