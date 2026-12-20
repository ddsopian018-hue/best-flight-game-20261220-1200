/* Flight model: one stick, a throttle lever and a boost burner.
   Throttle and turn discipline decide the sortie — climb bleeds speed,
   bank bleeds lift, boost drinks fuel, slow flight stalls. */

import { PLANE } from './config.js';
import { clamp, lerp } from './input.js';
import { terrainHeight, centreX } from './world.js';

export function newPlane(sortie) {
  return {
    x: centreX(0), alt: 520, z: 0,
    heading: 0,               /* radians from down-course */
    bank: 0, pitch: 0,
    speed: 122, throttle: 0.62,
    fuel: sortie.def.fuel, hull: 100,
    boost: false, stalled: false, grounded: false,
    vy: 0, gust: 0,
  };
}

/* stick: {x, y} in -1..1. Returns events: 'scrape' | 'splash' | null. */
export function stepFlight(p, stick, ctl, dt, storm, time) {
  if (ctl.throttleUp) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (ctl.throttleDown) p.throttle = clamp(p.throttle - dt * 0.7, 0, 1);
  p.boost = ctl.boost && p.fuel > 0.5;
  const dry = p.fuel <= 0;
  const power = dry ? 0 : p.throttle;

  /* Attitude chases the stick; a stalled wing drops its nose. */
  p.stalled = p.speed < PLANE.minSpeed && !p.grounded;
  const bankTarget = clamp(stick.x, -1, 1) * PLANE.maxBank;
  const pitchTarget = p.stalled ? -0.42 : clamp(stick.y, -1, 1) * PLANE.maxPitch;
  p.bank = lerp(p.bank, bankTarget, 1 - Math.exp(-PLANE.bankRate * dt));
  p.pitch = lerp(p.pitch, pitchTarget, 1 - Math.exp(-PLANE.pitchRate * dt));

  /* Speed: thrust vs drag, gravity along the flight path, brake drag. */
  const thrust = power * 34 + (p.boost ? 30 : 0);
  const drag = 0.0016 * p.speed * p.speed + (ctl.brake ? 26 : 0)
             + Math.abs(p.bank) * 7 + (p.stalled ? 12 : 0);
  const gravity = -Math.sin(p.pitch) * 46;
  p.speed = clamp(p.speed + (thrust - drag + gravity) * dt, 16, PLANE.boostSpeed);

  /* Turn: bank rolls the heading; heading walks the plane sideways. */
  const turnRate = Math.tan(p.bank) * 0.42 * clamp(p.speed / 130, 0.5, 1.5);
  p.heading = clamp(p.heading + turnRate * dt, -0.85, 0.85);
  if (Math.abs(stick.x) < 0.08) p.heading = lerp(p.heading, 0, 1 - Math.exp(-0.7 * dt));

  /* Storm gusts shove the airframe; the pilot feels them as roll + sink. */
  p.gust = storm > 0 ? (Math.sin(time * 1.7) + Math.sin(time * 4.3 + 1.2)) * 0.5 * storm : 0;

  const ftPerSec = p.speed * 1.688;
  p.z += Math.cos(p.heading) * ftPerSec * dt;
  p.x += (Math.sin(p.heading) * ftPerSec + p.gust * 55) * dt;
  const liftLoss = Math.abs(p.bank) * 0.35;
  p.vy = Math.sin(p.pitch - liftLoss * 0.22) * ftPerSec * 0.62
       - (p.stalled ? 260 : 0) - Math.max(0, p.gust) * 60 * storm;
  p.alt += p.vy * dt;
  p.alt = Math.min(p.alt, PLANE.ceiling);

  /* Fuel: idle sips, full throttle drinks, boost gulps. */
  p.fuel = Math.max(0, p.fuel - dt * (0.28 + power * 0.85 + (p.boost ? 2.6 : 0)));

  const ground = terrainHeight(p.x, p.z);
  if (p.alt <= ground + 6) {
    p.alt = ground + 6;
    if (p.vy < -330 || Math.abs(p.bank) > 0.75) return 'crash';
    if (ground > 4) { p.hull = Math.max(0, p.hull - 26 * dt * 8); return 'scrape'; }
    return 'splash';
  }
  return null;
}

/* Autopilot for the attract screen: aim at the next ring, wings honest. */
export function autopilotStick(p, target) {
  if (!target) return { x: Math.sin(p.z * 0.0004) * 0.4, y: 0.05 };
  const dx = target.x - p.x, dz = Math.max(220, target.z - p.z);
  const wantHeading = clamp(Math.atan2(dx, dz), -0.7, 0.7);
  const timeToRing = dz / Math.max(120, p.speed * 1.688);
  const wantVy = (target.alt - p.alt) / Math.max(1.2, timeToRing);
  return {
    x: clamp((wantHeading - p.heading) * 3.4, -1, 1),
    y: clamp(wantVy / 190, -1, 1),
  };
}

export function headingDeg(p) {
  /* 000 = down the fjord toward Lantern Field. */
  return ((Math.round(p.heading * 180 / Math.PI) + 360) % 360);
}
