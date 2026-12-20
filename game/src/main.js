// main.js — Emberpost: Dawn Canyon Mail Run. Game flow over five legs:
// title, takeoff, ring gates, storm, dusk fuel gamble, night landing,
// results. Wires input, flight model, renderer, HUD and audio together.

import { LEGS, SEG_LEN, buildLeg, floorHeightAt } from './world.js';
import { newPlane, stepFlight, clamp, MAX_SPEED } from './flight.js';
import { renderScene, VIEW_W, VIEW_H } from './render.js';
import { drawHud, drawTitleCard, formatClock } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
addEventListener('pointerdown', () => audio.unlock());
addEventListener('keydown', () => audio.unlock());

const state = {
  mode: 'title',               // title | flying | results
  legIndex: 0,
  track: buildLeg(0),
  plane: newPlane(),
  score: 0, elapsed: 0, time: 0,
  banner: null, warning: '',
  weather: { gust: 0, lightning: 0, nextBolt: 3 },
  result: null, scene: null,
};

function banner(title, sub, dur = 3.4) {
  state.banner = { title, sub, t: 0, dur };
}

function startSortie() {
  state.mode = 'flying';
  state.legIndex = 0;
  state.track = buildLeg(0);
  state.plane = newPlane();
  state.score = 0; state.elapsed = 0; state.result = null;
  banner('EMBERPOST · FIRST LIGHT DEPARTURE', 'W — throttle up · ↑ climb · thread the golden mail gates');
}

function nextLeg() {
  state.legIndex++;
  if (state.legIndex >= LEGS.length) return finishSortie(true, 'MAIL DELIVERED');
  state.track = buildLeg(state.legIndex);
  const p = state.plane;
  p.z = 0; p.x = 0; p.alt = floorHeightAt(state.track, 0) + 1900;
  p.airborne = true; p.speed = Math.max(p.speed, 7600);
  state.score += 400;
  banner(state.track.leg.name, state.track.leg.brief);
}

function finishSortie(won, headline) {
  state.mode = 'results';
  const p = state.plane;
  if (won) state.score += Math.round(p.fuel * 4 + p.hull * 6);
  const gates = state.gatesHit ?? 0;
  state.result = {
    won, headline,
    lines: [
      `Mail gates threaded: ${gates} of ${LEGS.reduce((n, l) => n + l.rings, 0)}`,
      `Fuel remaining: ${Math.round(p.fuel)}% · Hull: ${Math.round(p.hull)}%`,
      `Sortie time: ${formatClock(state.elapsed)} · Final score: ${state.score}`,
      won ? 'Lantern Field stamps the sack. The canyon mail got through.'
          : 'The mail sack is recovered from the canyon floor. Fly again.',
    ],
  };
  if (won) audio.fanfare();
}

// Weather: gust waves on windy legs, lightning flashes inside the storm.
function stepWeather(dt) {
  const leg = state.track.leg, w = state.weather;
  w.gust = Math.sin(state.time * 0.9) * 0.6 + Math.sin(state.time * 2.7) * 0.4;
  w.lightning = Math.max(0, w.lightning - dt * 3.2);
  if (leg.rain) {
    w.nextBolt -= dt;
    if (w.nextBolt <= 0) {
      w.lightning = 1;
      w.nextBolt = 2.4 + Math.random() * 3.6;
      audio.thunder();
    }
  }
}

function handleEvents(events) {
  const p = state.plane;
  for (const e of events) {
    if (e === 'ring') {
      state.score += 250;
      state.gatesHit = (state.gatesHit ?? 0) + 1;
      audio.ring();
      banner('MAIL GATE THREADED  +250', `${state.track.rings.filter(r => r.taken).length} of ${state.track.leg.rings} on this leg`, 1.6);
    } else if (e === 'ring-missed') { audio.missed(); banner('GATE MISSED', 'The next hoop is already ahead — bank for it', 1.6); }
    else if (e === 'liftoff') banner('AIRBORNE', 'Climb out of the canyon shadow, chase the first gate', 2.2);
    else if (e === 'scrape') { if (Math.random() < 0.3) audio.scrape(); }
    else if (e === 'hard-landing') { audio.thump(); banner('HARD ARRIVAL', 'Hull took the hit — softer and slower next time', 2.4); }
    else if (e === 'ground-strike') { audio.thump(); banner('GROUND STRIKE', 'Canyon floor is not a runway', 2.2); }
    else if (e === 'landed') { audio.thump(); finishSortie(true, 'TOUCHDOWN AT LANTERN FIELD'); }
    else if (e === 'touchdown') banner('TOUCH AND GO', 'Wheels kissed the strip — climb away', 2);
  }
  if (p.hull <= 0 && state.mode === 'flying') finishSortie(false, 'AIRFRAME LOST');
  if (p.fuel <= 0 && !p.airborne && p.speed < 900 && state.mode === 'flying') {
    finishSortie(false, 'TANKS DRY IN THE CANYON');
  }
}

function stepFlying(dt) {
  const p = state.plane;
  let controls = input.read();
  if (state.scene) controls = autopilot(controls);
  if (controls.brake) { p.throttle = Math.max(0, p.throttle - dt * 1.6); p.speed *= (1 - dt * 0.55); }
  stepWeather(dt);
  const events = stepFlight(p, state.track, controls, dt, state.weather);
  // The canyon bends away under you: an unbanked plane drifts to the wall.
  const seg = state.track.segs[Math.min(state.track.segs.length - 1, Math.max(0, Math.floor(p.z / SEG_LEN)))];
  if (p.airborne) p.x -= seg.curve * p.speed * dt * 0.016;
  handleEvents(events);
  state.elapsed += dt;

  state.warning =
    p.stalled ? '⚠ STALL — NOSE DOWN, ADD POWER' :
    p.fuel <= 0 ? '⚠ TANKS DRY — GLIDE FOR THE STRIP' :
    p.fuel < 18 ? '⚠ LOW FUEL — EASE THE THROTTLE' :
    p.hull < 30 ? '⚠ HULL FAILING — AVOID THE WALLS' :
    state.track.leg.rain && Math.abs(state.weather.gust) > 0.82 ? '⚠ GUST FRONT — BANK INTO IT' : '';

  if (p.z >= state.track.length - SEG_LEN * 4) {
    if (state.track.leg.landing) {
      // Overshot Lantern Field: circle back for another approach.
      p.z = state.track.length * 0.45; p.x = 0;
      p.alt = floorHeightAt(state.track, p.z) + 1500;
      banner('OVERSHOT — GO AROUND', 'Lanterns again: slower, lower, softer', 2.6);
    } else nextLeg();
  }
  audio.bed(p.throttle, p.speed / MAX_SPEED, p.stalled);
}

// Deterministic demo pilot for ?scene= screenshots: steers for the next
// gate (or the strip) with the same controls a human pilot has.
function autopilot() {
  const p = state.plane, track = state.track;
  const ring = track.rings.find(r => !r.taken && !r.missed);
  const targetX = ring ? ring.x : 0;
  const targetAlt = ring
    ? floorHeightAt(track, ring.seg * SEG_LEN) + ring.alt
    : floorHeightAt(track, p.z) + (track.leg.landing ? 620 : 1700);
  return {
    roll: clamp((targetX - p.x) / 900, -1, 1),
    pitch: clamp((targetAlt - p.alt) / 1100, -0.8, 0.8),
    throttleDelta: p.throttle < state.scene.throttle ? 1 : -1,
    brake: false,
  };
}

// Scene presets place the plane in a photogenic, honest game state.
function setupScene(name) {
  const scenes = {
    cover:   { leg: 0, zFrac: 0.34, alt: 1750, speed: 9200, throttle: 0.82, x: -260 },
    takeoff: { leg: 0, zFrac: 0.045, alt: 60, speed: 4600, throttle: 1, x: 0, ground: true },
    storm:   { leg: 2, zFrac: 0.4, alt: 1900, speed: 8600, throttle: 0.9, x: 320 },
    landing: { leg: 4, zFrac: 0.72, alt: 780, speed: 5600, throttle: 0.42, x: 60 },
  };
  const s = scenes[name];
  if (!s) return;
  state.scene = s;
  state.mode = 'flying';
  state.legIndex = s.leg;
  state.track = buildLeg(s.leg);
  state.plane = newPlane();
  const p = state.plane;
  p.z = state.track.length * s.zFrac;
  p.x = s.x;
  p.alt = floorHeightAt(state.track, p.z) + s.alt;
  p.speed = s.speed; p.throttle = s.throttle;
  p.airborne = !s.ground;
  p.fuel = s.leg === 4 ? 34 : 78;
  p.hull = s.leg === 2 ? 84 : 100;
  state.gatesHit = state.track.rings.filter(r => r.seg * SEG_LEN < p.z).length;
  for (const r of state.track.rings) if (r.seg * SEG_LEN < p.z) r.taken = true;
  if (name === 'storm') state.weather.lightning = 0.85;
  banner(state.track.leg.name, state.track.leg.brief, 30);
  state.banner.t = 0.8;   // fully faded in from the first frame
}

const sceneParam = new URLSearchParams(location.search).get('scene');
if (sceneParam) setupScene(sceneParam);
else {
  // Title sits over a live dawn departure, plane already rolling.
  state.plane.throttle = 0.85;
  state.plane.speed = 5200;
  state.plane.airborne = true;
  state.plane.z = state.track.length * 0.3;
  state.plane.alt = floorHeightAt(state.track, state.plane.z) + 1700;
  state.scene = { throttle: 0.85 };
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (state.banner) {
    state.banner.t += dt;
    if (state.banner.t > state.banner.dur) state.banner = null;
  }
  if (state.mode === 'title') {
    stepFlying(dt);
    if (input.anyStart() && !sceneParam) { state.scene = null; state.gatesHit = 0; startSortie(); }
  } else if (state.mode === 'flying') {
    stepFlying(dt);
  } else if (state.mode === 'results' && input.pressed('Enter')) {
    state.scene = null; state.gatesHit = 0; startSortie();
  }
  renderScene(ctx, state);
  drawHud(ctx, {
    ...state,
    ringsHit: state.track.rings.filter(r => r.taken).length,
    ringsTotal: state.track.leg.rings,
  });
  if (state.mode === 'title') {
    drawTitleCard(ctx, 'EMBERPOST', [
      'Fly the dawn mail through Serpent Canyon: five legs,',
      'golden gates, a storm cell, a dusk fuel gamble and a',
      'lantern-lit night landing. Hull and tank decide it.',
      'W/S throttle · ↑↓ pitch · ←→ or mouse bank · Space brake',
    ], 'PRESS ENTER OR W TO ROLL');
  } else if (state.mode === 'results' && state.result) {
    drawTitleCard(ctx, state.result.headline, state.result.lines, 'PRESS ENTER TO FLY THE ROUTE AGAIN');
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

export { state, VIEW_W, VIEW_H };
