// Let the browser paint the arrival view and the lightweight directory links
// before building the 3D city. Keep them usable if graphics are unavailable.
async function start() {
  try {
    const city = await import('./main.js');
    await city.ready;
  } catch (error) {
    const screen = document.getElementById('loading');
    if (error.message !== 'WebGL unavailable') console.error(error);
    if (!screen) return;
    screen.classList.add('unavailable');
    document.getElementById('loadState').textContent = error.message === 'WebGL unavailable'
      ? '3D needs WebGL 2. Enable hardware acceleration or try another browser.'
      : 'The city could not load. Check your connection and reload the page.';
  }
}
setTimeout(start, 0);
