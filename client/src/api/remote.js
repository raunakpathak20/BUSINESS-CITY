// Live backend client: talks to server/index.js. Same interface as local.js.
class ApiError extends Error { constructor(code, message, status) { super(message); this.code = code; this.status = status; } }

async function call(method, path, body) {
  const write = method !== 'GET';
  const res = await fetch('/api' + path, {
    method, credentials: 'same-origin',
    headers: write ? { 'Content-Type': 'application/json' } : {},
    body: write ? JSON.stringify(body || {}) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) throw new ApiError(data?.code || 'error', data?.message || `Request failed (${res.status})`, res.status);
  return data;
}

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = ok; s.onerror = () => no(new ApiError('pay', 'Could not load the payment window. Check your connection.'));
    document.head.appendChild(s);
  });
}

export function createRemoteApi() {
  const get = (p) => call('GET', p), post = (p, b) => call('POST', p, b || {});
  return {
    mode: 'server',
    me: () => get('/me').then((r) => r.user ? r : null),
    signUp: (d) => post('/auth/signup', d),
    signIn: (d) => post('/auth/login', d),
    signOut: () => post('/auth/logout'),
    city: () => get('/city'),
    building: (id) => get('/buildings/' + encodeURIComponent(id)),
    claim: (plotId) => post('/plots/' + encodeURIComponent(plotId) + '/claim').then((r) => r.buildingId),
    save: (bid, patch) => call('PATCH', '/buildings/' + encodeURIComponent(bid), patch),
    visit: (bid) => post('/buildings/' + encodeURIComponent(bid) + '/visit'),
    district: (d) => post('/district', { district: d }),
    click: (bid, pid) => post('/buildings/' + encodeURIComponent(bid) + '/click', { productId: pid }),
    review: (bid, r) => post('/buildings/' + encodeURIComponent(bid) + '/reviews', r),
    redeem: (bid) => post('/buildings/' + encodeURIComponent(bid) + '/redeem'),
    quests: () => get('/quests'),
    leaderboard: () => get('/leaderboard'),
    analytics: (bid) => get('/buildings/' + encodeURIComponent(bid) + '/analytics'),
    listings: () => get('/listings'),
    createListing: (bid, d) => post('/buildings/' + encodeURIComponent(bid) + '/listing', d),
    closeListing: (bid) => call('DELETE', '/buildings/' + encodeURIComponent(bid) + '/listing'),
    inquire: (lid, msg) => post('/listings/' + encodeURIComponent(lid) + '/inquire', { message: msg }),
    pitches: () => get('/pitches'),
    applyPitch: (bid, d) => post('/buildings/' + encodeURIComponent(bid) + '/pitch', d),
    vote: (pid) => post('/pitches/' + encodeURIComponent(pid) + '/vote'),
    feed: () => get('/feed'),
    shared: (bid) => post('/buildings/' + encodeURIComponent(bid) + '/shared'),
    avatar: (c) => post('/me/avatar', c),
    report: (bid, reason) => post('/buildings/' + encodeURIComponent(bid) + '/report', { reason }),
    deals: () => get('/deals'),
    claimDeal: (bid) => post('/buildings/' + encodeURIComponent(bid) + '/deal'),
    collectDrop: (bid) => post('/buildings/' + encodeURIComponent(bid) + '/drop'),
    passport: () => get('/passport').then((r) => r.passport),
    landmark: (id) => post('/landmark', { id }),
    arrival: (bid) => post('/buildings/' + encodeURIComponent(bid) + '/arrival'),
    crowd: () => get('/crowd'),
    jobs: () => get('/jobs'),
    race: (ms, course) => post('/race', { ms, course }),
    raceBoard: (course) => get('/race' + (course ? '?course=' + encodeURIComponent(course) : '')),
    joinWaitlist: (d) => post('/waitlist', d),
    leaveWaitlist: () => call('DELETE', '/waitlist'),
    unlockCosmetic: (id) => post('/cosmetics/' + encodeURIComponent(id) + '/unlock'),
    equipCosmetic: (id) => post('/cosmetics/' + encodeURIComponent(id) + '/equip'),
    readNote: (id) => post('/notes/' + encodeURIComponent(id) + '/read'),
    importSite: (url) => post('/import-site', { url }),
    verify: (bid) => post('/buildings/' + encodeURIComponent(bid) + '/verify'),
    async checkout(sku, target, extra = {}) {
      const order = await post('/checkout', { sku, target, ...extra });
      if (order.mock) return { demo: true, sku: order.product, confirm: () => post('/checkout/mock-confirm', { orderId: order.orderId }) };
      await loadRazorpay();
      return {
        demo: false, sku: order.product,
        confirm: () => new Promise((ok, no) => {
          const rz = new window.Razorpay({
            key: order.keyId, order_id: order.orderId, amount: order.amount, currency: 'INR',
            name: 'Business City', description: order.product.label,
            handler: (resp) => post('/checkout/verify', resp).then(ok, no),
            modal: { ondismiss: () => no(new ApiError('cancelled', 'Payment cancelled. You were not charged.')) },
            theme: { color: '#111111' },
          });
          rz.open();
        }),
      };
    },
  };
}
