// Engine sound, synthesised with WebAudio (no audio files): two detuned oscillators through a
// low-pass filter. Pitch follows speed, loudness follows the throttle. It starts on a user gesture
// (switching to a vehicle), stays quiet while walking, and can be muted; the choice is remembered.
const KEY = 'bc.sound';
const VOICE = {
  car: { base: 42, perMs: 2.1, type: 'sawtooth', cut: 380, cutPer: 18, vol: 0.05 },
  bike: { base: 78, perMs: 4.2, type: 'sawtooth', cut: 600, cutPer: 30, vol: 0.035 },
  jet: { base: 110, perMs: 0.55, type: 'triangle', cut: 900, cutPer: 6, vol: 0.05 },
};

export function createEngineSound() {
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
  let ctx = null, o1, o2, filt, gain;
  function start() {
    if (ctx || !on) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      ctx = new AC();
      o1 = ctx.createOscillator(); o2 = ctx.createOscillator(); filt = ctx.createBiquadFilter(); gain = ctx.createGain();
      filt.type = 'lowpass'; filt.Q.value = 2; gain.gain.value = 0;
      o1.connect(filt); o2.connect(filt); filt.connect(gain); gain.connect(ctx.destination);
      o1.start(); o2.start();
    } catch { ctx = null; }
  }
  return {
    get on() { return on; },
    toggle() {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {}
      if (!on && gain) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      if (on) start();
      return on;
    },
    // Call on a user gesture (a click or key press that changes the vehicle).
    wake() { start(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    update(mode, speed, throttle) {
      if (!ctx) return;
      const v = VOICE[mode];
      const t = ctx.currentTime;
      if (!on || !v || document.hidden) { gain.gain.setTargetAtTime(0, t, 0.08); return; }
      const s = Math.abs(speed);
      // a simple gearbox for the car: the pitch drops at each change
      const gear = mode === 'car' ? Math.min(4, Math.floor(s / 9)) : 0;
      const f = v.base + (s - gear * 9 * 0.75) * v.perMs;
      if (o1.type !== v.type) { o1.type = v.type; o2.type = 'square'; }
      o1.frequency.setTargetAtTime(f, t, 0.06); o2.frequency.setTargetAtTime(f * 0.501, t, 0.06);
      filt.frequency.setTargetAtTime(v.cut + s * v.cutPer + Math.abs(throttle) * 300, t, 0.08);
      gain.gain.setTargetAtTime(v.vol * (0.55 + 0.45 * Math.abs(throttle)) * (mode === 'jet' ? 1 : Math.min(1, 0.6 + s / 30)), t, 0.1);
    },
  };
}
