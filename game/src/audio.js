/* Procedural WebAudio: radial engine, slipstream, ring chimes,
   thunder, boost burner. Starts on first key or click (autoplay law). */

let ctx = null, engineOsc = null, engineGain = null, windGain = null, windFilter = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
  engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
  engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
  const noise = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noise.buffer = buf; noise.loop = true;
  windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 700;
  windGain = ctx.createGain(); windGain.gain.value = 0.0;
  noise.connect(windFilter).connect(windGain).connect(ctx.destination);
  noise.start();
}

export function engineSound(speed, throttle, boost) {
  if (!ctx) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(46 + throttle * 58 + (boost ? 26 : 0), t, 0.08);
  engineGain.gain.setTargetAtTime(0.028 + throttle * 0.05, t, 0.1);
  windFilter.frequency.setTargetAtTime(380 + speed * 5.2, t, 0.1);
  windGain.gain.setTargetAtTime(Math.min(0.11, speed / 2600), t, 0.1);
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
}

export function ringChime(combo) {
  const base = 660 * Math.pow(1.059, Math.min(combo, 12));
  tone(base, 0.32, 'sine', 0.16); tone(base * 1.5, 0.42, 'sine', 0.10);
}
export function nearMissWhoosh() { tone(1180, 0.22, 'triangle', 0.07, 420); }
export function pickupThunk() { tone(180, 0.18, 'square', 0.10, 90); tone(880, 0.2, 'sine', 0.08); }
export function scrapeNoise() { tone(140, 0.3, 'sawtooth', 0.14, 60); }
export function thunderClap() {
  if (!ctx) return;
  const src = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 1.4, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 1.6);
  src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
  const g = ctx.createGain(); g.gain.value = 0.5;
  src.connect(f).connect(g).connect(ctx.destination); src.start();
}
export function touchdownChirp() { tone(2400, 0.09, 'sine', 0.05, 1700); tone(523, 0.5, 'sine', 0.1); tone(784, 0.7, 'sine', 0.1); }
export function crashThud() { tone(90, 0.7, 'sine', 0.3, 34); scrapeNoise(); }
export function stallWarble() { tone(620, 0.16, 'square', 0.045, 540); }
