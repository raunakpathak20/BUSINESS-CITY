// Let the browser paint the arrival view and the lightweight directory links
// before building the 3D city. Keep them usable if graphics are unavailable.
async function start() {
  const screen = document.getElementById('loading');
  const requested = new URLSearchParams(location.search).get('tour') === 'photos';
  const photos = async () => (await import('./ui/photoTour.js')).photoTour(screen, requested);
  try {
    if (requested) return await photos();
    const city = await import('./main.js');
    await city.ready;
  } catch (error) {
    if (error.message === 'WebGL unavailable') {
      screen.classList.add('unavailable');
      return photos();
    }
    console.error(error);
    if (!screen) return;
    screen.classList.add('unavailable');
    document.getElementById('loadState').textContent = 'The city could not load. Check your connection and reload the page.';
  }
}
setTimeout(start, 0);
