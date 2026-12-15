// The plain HTML product link must also work with scripts blocked. Count the
// same outbound click as the 3D store without delaying the merchant's page.
const seller = document.querySelector('a[data-seller]');
seller?.addEventListener('click', event => {
  if (!event.isTrusted || event.defaultPrevented) return;
  fetch('/api/buildings/' + encodeURIComponent(seller.dataset.seller) + '/click', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: seller.dataset.product }), keepalive: true,
  }).catch(() => {});
});
