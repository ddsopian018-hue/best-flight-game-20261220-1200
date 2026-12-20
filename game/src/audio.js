// audio.js — procedural WebAudio: radial engine putter, slipstream wind,
// ring chime, scrape grind, thunder and the landing thump. No audio files.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(lp).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    // Wind: looped filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(bp).connect(windGain).connect(ctx.destination);
    src.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }

  return {
    unlock() { ensure(); },
    // Continuous engine + wind bed, updated every frame.
    bed(throttle, speedFrac, stalled) {
      if (!ctx) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(46 + throttle * 74 + (stalled ? -9 : 0), t, 0.08);
      engineGain.gain.setTargetAtTime(0.015 + throttle * 0.075, t, 0.1);
      windGain.gain.setTargetAtTime(speedFrac * speedFrac * 0.11, t, 0.15);
    },
    ring() { tone(880, 0.32, 'sine', 0.18); tone(1318, 0.42, 'sine', 0.14); },
    missed() { tone(220, 0.3, 'triangle', 0.12, 160); },
    scrape() { tone(140, 0.22, 'sawtooth', 0.1, 70); },
    thunder() { tone(58, 1.1, 'triangle', 0.3, 34); },
    thump() { tone(84, 0.34, 'sine', 0.32, 40); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.18), i * 150)); },
  };
}
