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
    // One-shot effects, synthesised: 'hit' (a crunch, k = 0..1 strength), 'boom' (the jet),
    // 'chime' (a checkpoint), 'done' (a finish), 'warn' (the PULL UP beep), 'fail'.
    fx(kind, k = 0.5) {
      if (!ctx || !on || document.hidden) return;
      const t = ctx.currentTime;
      const out = ctx.createGain(); out.connect(ctx.destination);
      const tone = (f, at, len, type = 'sine', vol = 0.08, to = 0) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t + at); if (to) o.frequency.exponentialRampToValueAtTime(to, t + at + len);
        g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
        o.connect(g); g.connect(out); o.start(t + at); o.stop(t + at + len + 0.05);
      };
      const noise = (len, cut, vol) => {
        const n = Math.floor(ctx.sampleRate * len), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.2);
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        src.buffer = buf; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = vol;
        src.connect(f); f.connect(g); g.connect(out); src.start(t);
      };
      if (kind === 'hit') { noise(0.18 + k * 0.35, 900 + k * 2200, 0.25 + k * 0.5); tone(90, 0, 0.18, 'triangle', 0.12 * (0.4 + k), 40); }
      else if (kind === 'boom') { noise(1.6, 700, 0.9); tone(60, 0, 1.2, 'sine', 0.35, 24); }
      else if (kind === 'chime') { tone(880, 0, 0.18, 'sine', 0.08); tone(1320, 0.07, 0.22, 'sine', 0.07); }
      else if (kind === 'done') { tone(660, 0, 0.2, 'sine', 0.08); tone(880, 0.12, 0.2, 'sine', 0.08); tone(1320, 0.24, 0.42, 'sine', 0.09); }
      else if (kind === 'warn') { tone(1050, 0, 0.12, 'square', 0.035); tone(1050, 0.16, 0.12, 'square', 0.035); }
      else if (kind === 'fail') { tone(392, 0, 0.25, 'triangle', 0.08); tone(294, 0.2, 0.4, 'triangle', 0.08); }
      setTimeout(() => out.disconnect(), 2500);
    },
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
