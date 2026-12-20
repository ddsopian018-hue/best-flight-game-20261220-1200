/* Aurora Skimmer — one-stick aurora run. Game flow: attract autopilot
   over the fjord, three sorties (ring run, storm thread, fuel gamble),
   lantern-runway landing, debrief. Wires input, flight, render, HUD. */

import { SORTIES, SCORE } from './config.js';
import { input, attachInput, pollInput, takePress, clamp } from './input.js';
import { buildSortie, centreX, terrainHeight, WATER_HALF } from './world.js';
import { newPlane, stepFlight, autopilotStick } from './flight.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import * as sfx from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');

const st = {
  mode: 'attract', selected: 0, sortie: null, p: null,
  score: 0, combo: 0, bestCombo: 0, nearMisses: 0, skims: 0,
  elapsed: 0, time: 0, flash: 0, nextFlash: 3,
  particles: [], popups: [], result: null, skimTimer: 0, scrapeCooldown: 0,
  get nextRing() {
    const i = this.sortie.rings.findIndex((r) => r.state === 'open');
    return i === -1 ? this.sortie.rings.length : i;
  },
};

function loadSortie(idx, mode) {
  st.selected = idx;
  st.sortie = buildSortie(SORTIES[idx]);
  st.p = newPlane(st.sortie);
  st.score = 0; st.combo = 0; st.bestCombo = 0;
  st.nearMisses = 0; st.skims = 0; st.elapsed = 0;
  st.particles = []; st.popups = []; st.result = null;
  st.mode = mode;
}

function popup(msg, col = '#ffd154', big = false) {
  st.popups.push({ msg, col, big, life: 1.6, dx: (Math.random() - 0.5) * 90 });
}

function burst(x, alt, z, col, n = 26, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    st.particles.push({
      x, alt, z, vx: Math.cos(a) * speed * Math.random(),
      vy: Math.sin(a) * speed * Math.random(), vz: (Math.random() - 0.5) * 60,
      life: 0.9 + Math.random() * 0.5, size: 5 + Math.random() * 7, col,
    });
  }
}

function finish(title, sub, good, landingBonus) {
  const p = st.p;
  if (good) {
    st.score += landingBonus
      + Math.round(p.fuel) * SCORE.fuelPerPoint
      + Math.round(p.hull) * SCORE.hullPerPoint
      + Math.max(0, Math.round((st.sortie.def.par - st.elapsed) * 10));
  }
  st.result = {
    title, sub, good,
    rings: st.sortie.rings.filter((r) => r.state === 'threaded').length,
    bestCombo: st.bestCombo, nearMisses: st.nearMisses, skims: st.skims,
  };
  st.mode = 'debrief';
}

function judgeTouchdown() {
  const p = st.p, rw = st.sortie.runway;
  const onStrip = p.z >= rw.z0 - 60 && p.z <= rw.z1
    && Math.abs(p.x - centreX(p.z)) < rw.half + 26;
  if (onStrip && p.vy > -300 && p.speed < 168 && Math.abs(p.bank) < 0.45) {
    const greaser = p.vy > -115 && p.speed < 132;
    sfx.touchdownChirp();
    burst(p.x, 14, p.z, 'rgba(200,230,255,A)', 30, 90);
    finish(greaser ? 'GREASER LANDING!' : 'LANDED AT LANTERN FIELD',
      greaser ? 'The skis kissed the strip. The aurora applauds.'
              : 'Down safe on the lantern strip, hull and pride intact.',
      true, SCORE.landing + (greaser ? SCORE.greaser : 0));
    return true;
  }
  if (onStrip) {
    sfx.crashThud();
    finish('HARD ARRIVAL', 'Too fast, too steep, or too banked — the strip collects its toll.', false, 0);
    return true;
  }
  return false;
}

function stepWorld(dt) {
  const p = st.p, sortie = st.sortie;
  const prevZ = p.z;
  let stick, ctl;
  if (st.mode === 'attract') {
    const target = sortie.rings[st.nextRing] || null;
    stick = autopilotStick(p, target);
    ctl = { throttleUp: p.speed < 150, throttleDown: p.speed > 178, boost: false, brake: false };
    p.throttle = clamp(p.throttle, 0.55, 0.85);
    if (p.z > sortie.def.length - 1600) loadSortie(st.selected, 'attract');
  } else {
    pollInput();
    stick = { x: input.stickX, y: input.stickY };
    ctl = input;
    st.elapsed += dt;
  }
  const event = stepFlight(p, stick, ctl, dt, sortie.def.storm, st.time);
  sfx.engineSound(p.speed, p.throttle, p.boost);

  /* Rings: judged the frame the nose crosses the ring plane. */
  for (const ring of sortie.rings) {
    if (ring.state !== 'open' || prevZ >= ring.z || p.z < ring.z) continue;
    const dist = Math.hypot(p.x - ring.x, p.alt - ring.alt);
    if (dist <= ring.radius) {
      ring.state = 'threaded';
      st.combo += 1; st.bestCombo = Math.max(st.bestCombo, st.combo);
      const centre = dist < ring.radius * 0.42;
      const gained = SCORE.ring + (centre ? SCORE.ringCentre : 0) + (st.combo - 1) * 40;
      if (st.mode === 'flying') {
        st.score += gained;
        popup(centre ? `DEAD CENTRE +${gained}` : `RING +${gained}  ×${st.combo}`,
              centre ? '#51e6a8' : '#ffd154', centre);
        sfx.ringChime(st.combo);
      }
      burst(ring.x, ring.alt, ring.z, 'rgba(255,215,110,A)', 30, 150);
    } else if (dist <= ring.radius * 2.1) {
      ring.state = 'missed';
      if (st.mode === 'flying') {
        st.nearMisses += 1; st.score += SCORE.nearMiss;
        popup(`NEAR MISS +${SCORE.nearMiss}`, '#7ae7ff');
        sfx.nearMissWhoosh();
      }
    } else {
      ring.state = 'missed';
      if (st.mode === 'flying' && st.combo > 1) popup('COMBO LOST', '#ff8a8a');
      st.combo = 0;
    }
  }

  /* Fuel drums floating on the fjord. */
  for (const drum of sortie.drums) {
    if (drum.taken || prevZ >= drum.z || p.z < drum.z) continue;
    if (Math.abs(p.x - drum.x) < 85 && p.alt < 190) {
      drum.taken = true;
      p.fuel = Math.min(100, p.fuel + 34);
      if (st.mode === 'flying') {
        st.score += SCORE.pickup;
        popup(`FUEL +34%  ·  +${SCORE.pickup}`, '#ffb84d', true);
        sfx.pickupThunk();
      }
      burst(drum.x, 60, drum.z, 'rgba(255,170,80,A)', 24, 110);
    }
  }

  /* Water skimming: low, fast, over the fjord — spray and points. */
  const overWater = Math.abs(p.x - centreX(p.z)) < WATER_HALF;
  if (overWater && p.alt < 52 && p.alt > 8 && p.speed > 128) {
    st.skimTimer += dt;
    burst(p.x, 8, p.z - 30, 'rgba(190,235,255,A)', 3, 70);
    if (st.skimTimer > 0.55) {
      st.skimTimer = 0; st.skims += 1;
      if (st.mode === 'flying') { st.score += SCORE.skim; popup(`SKIM +${SCORE.skim}`, '#7ae7ff'); }
    }
  } else st.skimTimer = 0;

  /* Boost exhaust + wingtip vapour in hard turns. */
  if (p.boost) burst(p.x, p.alt - 6, p.z - 60, 'rgba(255,160,70,A)', 2, 40);
  if (Math.abs(p.bank) > 0.72 && p.speed > 150) {
    burst(p.x - 120, p.alt + 14, p.z - 40, 'rgba(230,245,255,A)', 1, 24);
    burst(p.x + 120, p.alt + 14, p.z - 40, 'rgba(230,245,255,A)', 1, 24);
  }

  if (st.mode !== 'flying') return;
  st.scrapeCooldown = Math.max(0, st.scrapeCooldown - dt);
  if (event === 'crash' || p.hull <= 0) {
    sfx.crashThud();
    burst(p.x, p.alt, p.z, 'rgba(255,120,60,A)', 60, 220);
    finish('CRASHED ON THE FJORD', 'The mountains keep the wreck; the aurora keeps the story.', false, 0);
  } else if (event === 'splash' || event === 'scrape') {
    if (!judgeTouchdown()) {
      if (event === 'scrape' && st.scrapeCooldown === 0) {
        st.scrapeCooldown = 0.8; sfx.scrapeNoise();
        popup('HULL SCRAPE!', '#ff8a8a');
        p.alt += 46; p.speed *= 0.86;
      } else if (event === 'splash' && p.speed < 74) {
        finish('DITCHED IN THE FJORD', 'A wet arrival. The cabin lights row out to fetch you.', false, 0);
      } else if (event === 'splash') {
        p.alt += 30; p.vy = Math.abs(p.vy) * 0.3;
      }
    }
  } else if (p.z > sortie.endZ) {
    finish('PAST THE STRIP', 'Lantern Field slides behind you into the dark.', false, 0);
  }
}

function stepFx(dt) {
  st.time += dt;
  for (const pt of st.particles) {
    pt.x += pt.vx * dt; pt.alt += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= 60 * dt; pt.life -= dt * 0.9;
  }
  st.particles = st.particles.filter((pt) => pt.life > 0);
  for (const pop of st.popups) pop.life -= dt;
  st.popups = st.popups.filter((pop) => pop.life > 0);
  /* Lightning over the storm sortie. */
  if (st.sortie.def.storm > 0.5) {
    st.nextFlash -= dt;
    if (st.nextFlash <= 0) {
      st.flash = 1; st.nextFlash = 2.4 + Math.random() * 3.6;
      if (st.mode === 'flying') sfx.thunderClap();
    }
  }
  st.flash = Math.max(0, st.flash - dt * 3.4);
}

function handleKeys() {
  if (takePress('Digit1')) loadSortie(0, st.mode === 'attract' ? 'attract' : 'flying');
  if (takePress('Digit2')) loadSortie(1, st.mode === 'attract' ? 'attract' : 'flying');
  if (takePress('Digit3')) loadSortie(2, st.mode === 'attract' ? 'attract' : 'flying');
  if (takePress('KeyM')) loadSortie(st.selected, 'attract');
  if (takePress('KeyR') && st.mode !== 'attract') loadSortie(st.selected, 'flying');
  if (takePress('Enter') || takePress('MouseDown')) {
    sfx.ensureAudio();
    if (st.mode === 'attract' || st.mode === 'debrief') loadSortie(st.selected, 'flying');
  }
  if (input.pressed.size) { sfx.ensureAudio(); input.pressed.clear(); }
}

/* Screenshot staging: #shot1..4 parks the game in a composed scene so
   the dossier frames are real renders of this exact code. */
function stageShot(n) {
  const scenes = [
    () => { loadSortie(0, 'flying'); const r = st.sortie.rings[3];
      st.sortie.rings.slice(0, 3).forEach((x) => { x.state = 'threaded'; });
      Object.assign(st.p, { z: r.z - 540, x: r.x - 80, alt: r.alt - 20, speed: 172, throttle: 0.82, bank: 0.34, heading: 0.1, fuel: 78 });
      st.score = 2140; st.combo = 3; st.bestCombo = 3; st.elapsed = 31;
      popup('RING +380  ×3', '#ffd154', true); },
    () => { loadSortie(1, 'flying'); const r = st.sortie.rings[5];
      st.sortie.rings.slice(0, 5).forEach((x) => { x.state = 'threaded'; });
      st.sortie.rings[2].state = 'missed';
      Object.assign(st.p, { z: r.z - 880, x: r.x + 90, alt: r.alt + 60, speed: 158, throttle: 0.9, bank: -0.52, heading: -0.14, fuel: 54, hull: 82 });
      st.score = 2980; st.combo = 2; st.bestCombo = 4; st.elapsed = 44; st.flash = 0.38;
      popup('NEAR MISS +120', '#7ae7ff'); },
    () => { loadSortie(2, 'flying');
      st.sortie.rings.forEach((x, i) => { x.state = i < 10 ? 'threaded' : 'missed'; });
      const rw = st.sortie.runway;
      Object.assign(st.p, { z: rw.z0 - 1180, x: centreX(rw.z0 - 1180) + 40, alt: 205, speed: 121, throttle: 0.34, pitch: -0.14, bank: 0.08, fuel: 11 });
      st.score = 5120; st.combo = 0; st.bestCombo = 7; st.elapsed = 68;
      popup('LANTERN FIELD AHEAD', '#51e6a8', true); },
    () => { loadSortie(0, 'flying');
      st.sortie.rings.forEach((x, i) => { x.state = i === 7 ? 'missed' : 'threaded'; });
      const rw = st.sortie.runway;
      Object.assign(st.p, { z: rw.z0 + 980, x: centreX(rw.z0 + 980), alt: 26, speed: 84, throttle: 0.08, fuel: 41, hull: 96 });
      st.score = 5480; st.bestCombo = 8; st.nearMisses = 2; st.skims = 6; st.elapsed = 71.4;
      st.result = { title: 'GREASER LANDING!', good: true,
        sub: 'The skis kissed the strip. The aurora applauds.',
        rings: 11, bestCombo: 8, nearMisses: 2, skims: 6 };
      st.mode = 'debrief'; },
  ];
  scenes[n - 1]();
  st.time = 12.6;
  return true;
}

attachInput(canvas);
const shot = /shot([1-4])/.exec(location.hash);
if (shot) stageShot(Number(shot[1])); else loadSortie(0, 'attract');

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0.001, 0.05);
  last = now;
  if (!shot) {
    handleKeys();
    if (st.mode !== 'debrief') stepWorld(dt);
    stepFx(dt);
  }
  drawScene(ctx, st);
  drawHud(ctx, st);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
