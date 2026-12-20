// flight.js — the mail plane's flight model: throttle, bank, pitch, stall,
// fuel burn, wall scrapes and touchdown judgement. One job: move the plane
// honestly so throttle and turn discipline decide the sortie.

import { SEG_LEN, CANYON_HALF, floorHeightAt, stripSegment } from './world.js';

export const MAX_SPEED = 11800;      // world units per second at full throttle
export const STALL_SPEED = 3400;
export const CEILING = 5200;

export function newPlane() {
  return {
    z: 0, x: 0, alt: 60,            // position: along-track, lateral, altitude
    speed: 0, throttle: 0,          // airspeed and lever position 0..1
    roll: 0, pitch: 0, vy: 0,       // bank angle, nose angle, vertical speed
    heading: 28,                    // compass degrees, drifts with bank
    fuel: 100, hull: 100,
    airborne: false, stalled: false, scrape: 0,
  };
}

// Advance the plane one tick. `input` is {roll, pitch, throttleDelta} in
// -1..1. Returns a list of event strings ('ring', 'scrape', 'touchdown'…)
// the caller turns into sound, score and banners.
export function stepFlight(plane, track, input, dt, weather) {
  const events = [];
  const leg = track.leg;

  // Throttle lever: W/S (or Shift/Ctrl) walks it, it stays where you leave it.
  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.85, 0, 1);

  // Bank and pitch ease toward the stick, faster with airspeed over the wings.
  const authority = 0.45 + Math.min(1, plane.speed / MAX_SPEED) * 0.75;
  plane.roll += (input.roll * 0.92 - plane.roll) * Math.min(1, dt * 5.2 * authority);
  plane.pitch += (input.pitch * 0.62 - plane.pitch) * Math.min(1, dt * 4.4 * authority);

  // Engine thrust fights drag; climbing bleeds speed, diving buys it back.
  const thrust = plane.throttle * 5200 * (plane.fuel > 0 ? 1 : 0);
  const drag = plane.speed * plane.speed * 0.0000375;
  plane.speed += (thrust - drag - Math.sin(plane.pitch) * 2600) * dt;
  plane.speed = clamp(plane.speed, 0, MAX_SPEED * 1.12);

  // Fuel: full throttle is thirsty, the dusk leg punishes a heavy hand.
  if (plane.fuel > 0) plane.fuel = Math.max(0, plane.fuel - plane.throttle * leg.fuelBurn * dt * 4.2); // dusk leg thirsts

  // Stall: slow + nose-up drops the nose and the plane until speed returns.
  plane.stalled = plane.airborne && plane.speed < STALL_SPEED && plane.pitch > 0.08;
  const lift = plane.airborne ? Math.sin(plane.pitch) * plane.speed * 0.42 : 0;
  plane.vy = lift - (plane.stalled ? 1500 : 0) + (plane.airborne ? 0 : 0);
  if (plane.airborne && plane.speed >= STALL_SPEED) plane.vy += (plane.speed - STALL_SPEED) * 0.012;

  // Storm gusts shove the plane sideways in waves; bank fights back.
  const gust = weather.gust * leg.wind * 900;
  plane.x += (Math.sin(plane.roll) * plane.speed * 0.34 + gust) * dt;
  plane.heading = (plane.heading + Math.sin(plane.roll) * dt * 26 + 360) % 360;
  plane.alt += plane.vy * dt;
  plane.z += plane.speed * dt;

  const floor = floorHeightAt(track, plane.z);
  const segIndex = Math.floor(plane.z / SEG_LEN);
  const onStrip = stripSegment(track, Math.max(0, Math.min(track.segs.length - 1, segIndex)));

  // Liftoff: enough speed on the strip (or anywhere) and the wheels leave.
  if (!plane.airborne && plane.speed > 3900 && plane.pitch > 0.04) {
    plane.airborne = true;
    events.push('liftoff');
  }
  if (!plane.airborne) {
    plane.alt = floor + 60;
    plane.vy = 0;
    if (plane.speed > 1200 && Math.abs(plane.x) > CANYON_HALF * 0.55) {
      plane.hull -= dt * 6; events.push('rough-ground');
    }
  }

  // Canyon walls: stray past the floor edge below the rim and you scrape.
  plane.scrape = Math.max(0, plane.scrape - dt * 2);
  if (plane.airborne && Math.abs(plane.x) > CANYON_HALF && plane.alt < floor + 2300) {
    plane.hull -= dt * 26;
    plane.scrape = 1;
    plane.x += (plane.x > 0 ? -1 : 1) * dt * 2600;
    plane.speed *= (1 - dt * 0.7);
    events.push('scrape');
  }
  plane.x = clamp(plane.x, -CANYON_HALF - 900, CANYON_HALF + 900);
  plane.alt = Math.min(plane.alt, floor + CEILING);

  // Ground contact: a landing on the strip, a crash anywhere else.
  if (plane.airborne && plane.alt <= floor + 60) {
    plane.alt = floor + 60;
    const soft = plane.vy > -620 && plane.speed < 6800 && Math.abs(plane.roll) < 0.34;
    if (onStrip && soft) {
      plane.airborne = false;
      events.push(leg.landing ? 'landed' : 'touchdown');
    } else if (onStrip) {
      plane.hull -= 34; plane.airborne = false;
      events.push('hard-landing');
    } else {
      plane.hull -= plane.vy < -1100 || plane.speed > 8000 ? 100 : 42;
      plane.airborne = plane.hull > 0 && plane.speed > 4200;
      if (plane.airborne) plane.alt = floor + 340;   // bounce clear, one strike
      else plane.speed *= 0.4;
      events.push('ground-strike');
    }
  }

  // Mail rings: crossing a ring's segment inside its hoop scores the gate.
  for (const ring of track.rings) {
    if (ring.taken || ring.missed) continue;
    const ringZ = ring.seg * SEG_LEN;
    if (plane.z >= ringZ) {
      const dx = plane.x - ring.x, dy = plane.alt - (floorHeightAt(track, ringZ) + ring.alt);
      if (dx * dx + dy * dy < 780 * 780) { ring.taken = true; events.push('ring'); }
      else { ring.missed = true; events.push('ring-missed'); }
    }
  }
  return events;
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
