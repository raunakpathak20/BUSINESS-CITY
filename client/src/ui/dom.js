// Small DOM helpers. All user-supplied text goes through h() before it touches innerHTML.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
export const inrShort = (n) => n >= 1e7 ? `₹${(n / 1e7).toFixed(n % 1e7 ? 1 : 0)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(n % 1e5 ? 1 : 0)} L` : inr(n);
export function ago(t) {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000));
  if (s < 60) return 'just now'; const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const hr = Math.round(m / 60); if (hr < 24) return `${hr} h ago`; const d = Math.round(hr / 24); return `${d} day${d > 1 ? 's' : ''} ago`;
}
export const stars = (r) => '★★★★★'.slice(0, Math.round(r)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(r));

let panelClose = null;
export function openPanel(title, html, mount, opts = {}) {
  const p = $('#panel');
  if (panelClose) { const f = panelClose; panelClose = null; f(); }
  p.classList.toggle('wide', !!opts.wide);
  $('#panelTitle').textContent = title;
  $('#panelBody').innerHTML = html;
  p.hidden = false;
  $('#panelBody').scrollTop = 0;
  panelClose = opts.onClose || null;
  mount && mount($('#panelBody'));
  if (!opts.noFocus) setTimeout(() => $('#panelClose').focus({ preventScroll: true }), 0);
}
export function closePanel() {
  $('#panel').hidden = true;
  if (panelClose) { const f = panelClose; panelClose = null; f(); }
}
export const panelOpen = () => !$('#panel').hidden;

export function modal(html, mount) {
  return new Promise((resolve) => {
    const m = $('#modal');
    $('#modalBody').innerHTML = html;
    m.hidden = false;
    const done = (v) => { m.hidden = true; $('#modalBody').innerHTML = ''; document.removeEventListener('keydown', esc); resolve(v); };
    const esc = (e) => { if (e.key === 'Escape') done(null); };
    document.addEventListener('keydown', esc);
    m.onclick = (e) => { if (e.target === m) done(null); };
    mount && mount($('#modalBody'), done);
    const f = $('#modalBody').querySelector('input,textarea,button'); f && f.focus();
  });
}

// action (optional): { label, href } opens a link in a new tab, { label, onClick } runs a function.
export function toast(text, kind = '', ms = 3800, action) {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = text; t.setAttribute('role', 'status');
  if (action) {
    const a = document.createElement(action.href ? 'a' : 'button');
    a.className = 'tAct'; a.textContent = action.label;
    if (action.href) { a.href = action.href; a.target = '_blank'; a.rel = 'noopener'; } else a.onclick = action.onClick;
    t.appendChild(a);
  }
  $('#toasts').appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
}

export function bars(series, key, label) {
  const max = Math.max(1, ...series.map((s) => s[key]));
  return `<div class="bars" aria-label="${h(label)}">${series.map((s) => `<div class="bar" title="${h(s.day)}: ${s[key]}"><i style="height:${Math.round((s[key] / max) * 100)}%"></i></div>`).join('')}</div>`;
}

export function readImage(file, maxSide = 512) {
  return new Promise((ok, no) => {
    if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) return no(new Error('Use a PNG, JPEG or WebP image.'));
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const s = Math.min(1, maxSide / Math.max(im.width, im.height));
        const c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        let q = 0.85, out = c.toDataURL('image/webp', q);
        if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', q);
        while (out.length > 340000 && q > 0.3) { q -= 0.15; out = c.toDataURL(out.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg', q); }
        ok(out);
      };
      im.onerror = () => no(new Error('Could not read that image.'));
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
