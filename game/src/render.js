// render.js — the chase-camera view: dawn sky, layered mesas, the canyon
// ribbon with its river and strata walls, mail rings, weather and the plane
// herself. Canvas 2D pseudo-3D: every segment is projected, far to near.

import { SEG_LEN, CANYON_HALF, stripSegment, seededRandom } from './world.js';

export const VIEW_W = 960, VIEW_H = 600;
const FOCAL = 640;                 // projection focal length in pixels
const DRAW_SEGS = 95;              // segments of canyon drawn ahead
const CAM_BACK = 1500;             // camera distance behind the plane

// Project one world point. Returns screen x/y and the scale at that depth.
function project(cam, wx, wy, wz) {
  const dz = Math.max(60, wz - cam.z);
  const s = FOCAL / dz;
  return { x: VIEW_W / 2 + (wx - cam.x) * s, y: cam.horizon + (cam.y - wy) * s, s, dz };
}

function quad(ctx, a, b, c, d, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath(); ctx.fill();
}

export function renderScene(ctx, state) {
  const { track, plane, time, weather } = state;
  const leg = track.leg;
  const baseSeg = Math.max(0, Math.floor(plane.z / SEG_LEN));
  const base = track.segs[Math.min(track.segs.length - 1, baseSeg)];
  const cam = {
    z: plane.z - CAM_BACK,
    x: base.centreX + plane.x * 0.58,
    y: plane.alt + 560,
    horizon: 252 + plane.pitch * 130 + Math.sin(time * 0.7) * 2,
  };
  if (plane.scrape > 0) { cam.x += (Math.random() - 0.5) * 90 * plane.scrape; cam.horizon += (Math.random() - 0.5) * 14 * plane.scrape; }

  drawSky(ctx, leg, plane, time);
  ctx.fillStyle = leg.floor[1];               // desert apron under the canyon
  ctx.fillRect(0, cam.horizon + 26, VIEW_W, VIEW_H - cam.horizon);
  drawMesas(ctx, leg, plane);
  drawClouds(ctx, leg, plane, time);

  // Canyon ribbon, far to near, with a max-y clip so hills hide what is
  // behind them instead of painting over the sky.
  let maxY = VIEW_H;
  const first = Math.max(0, baseSeg - 2);
  const last = Math.min(track.segs.length - 2, baseSeg + DRAW_SEGS);
  for (let i = first; i <= last; i++) {
    const a = track.segs[i], b = track.segs[i + 1];
    const pa = project(cam, a.centreX, a.y, i * SEG_LEN);
    const pb = project(cam, b.centreX, b.y, (i + 1) * SEG_LEN);
    if (pa.y >= maxY) continue;               // hidden behind a nearer rise
    drawSegment(ctx, cam, track, i, a, b, pa, pb, time);
    maxY = Math.min(maxY, pa.y);
  }

  drawRings(ctx, cam, track, plane, time);
  drawPlaneShadow(ctx, cam, track, plane);
  drawMailPlane(ctx, plane, time, leg);
  if (leg.rain) drawRain(ctx, plane, time, weather);
  if (weather.lightning > 0) {
    ctx.fillStyle = `rgba(220,228,255,${0.34 * weather.lightning})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  const vig = ctx.createRadialGradient(480, 300, 340, 480, 300, 720);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(8,4,14,${0.32 + leg.dark * 0.25})`);
  ctx.fillStyle = vig; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawSky(ctx, leg, plane, time) {
  const g = ctx.createLinearGradient(0, 0, 0, 330);
  g.addColorStop(0, leg.sky[0]); g.addColorStop(0.45, leg.sky[1]);
  g.addColorStop(0.78, leg.sky[2]); g.addColorStop(1, leg.sky[3]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (leg.dark > 0.4) {                       // stars on the night leg
    const rnd = seededRandom(99);
    ctx.fillStyle = 'rgba(235,240,255,0.85)';
    for (let i = 0; i < 130; i++) {
      const x = rnd() * VIEW_W, y = rnd() * 250;
      ctx.globalAlpha = 0.35 + rnd() * 0.65;
      ctx.fillRect(x, y, rnd() < 0.12 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  const sx = 700 - plane.heading * 1.1, sy = 250 - leg.sun * 190;
  if (leg.sun >= 0) {                          // sun with a dawn halo
    const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 190);
    halo.addColorStop(0, leg.sunColor); halo.addColorStop(0.25, 'rgba(255,190,110,0.55)');
    halo.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = halo; ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.fillStyle = leg.sunColor;
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
  } else {                                     // crescent moon, night arrival
    ctx.fillStyle = '#e9edff';
    ctx.beginPath(); ctx.arc(748, 92, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = leg.sky[0];
    ctx.beginPath(); ctx.arc(762, 84, 24, 0, Math.PI * 2); ctx.fill();
  }
  void time;
}

// Two parallax mesa layers: flat-topped silhouettes that slide with heading.
function drawMesas(ctx, leg, plane) {
  for (const [seed, baseY, amp, alpha] of [[7, 268, 92, 0.5], [21, 292, 64, 0.78]]) {
    const rnd = seededRandom(seed);
    const peaks = [];
    for (let i = 0; i < 26; i++) peaks.push(0.35 + rnd() * 0.65);
    ctx.fillStyle = leg.wall[2];
    ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.moveTo(-40, baseY);
    const shift = (plane.heading * (seed === 7 ? 2.2 : 4.4)) % 160;
    for (let i = 0; i < peaks.length; i++) {
      const x = i * 80 - shift - 40, y = baseY - peaks[i] * amp;
      ctx.lineTo(x, y); ctx.lineTo(x + 46, y); ctx.lineTo(x + 80, baseY - peaks[i] * amp * 0.35);
    }
    ctx.lineTo(VIEW_W + 40, baseY); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawClouds(ctx, leg, plane, time) {
  const rnd = seededRandom(leg.rain ? 55 : 33);
  for (let i = 0; i < (leg.rain ? 9 : 6); i++) {
    const cx = ((rnd() * 1400 + time * (4 + i)) % 1400) - 220;
    const cy = 26 + rnd() * 96, w = 84 + rnd() * 130;
    ctx.fillStyle = leg.rain ? 'rgba(38,44,58,0.92)' : leg.dark > 0.4 ? 'rgba(30,38,74,0.8)' : 'rgba(255,226,200,0.55)';
    for (const [ox, oy, r] of [[0, 0, 0.32], [-0.3, 0.08, 0.24], [0.3, 0.06, 0.26], [0.05, -0.14, 0.22]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox * w, cy + oy * w, w * r, w * r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void plane;
}

// One canyon slice: floor, river, both strata walls, strip or scrub.
function drawSegment(ctx, cam, track, i, a, b, pa, pb, time) {
  const leg = track.leg;
  const band = i % 2 === 0;
  const floorA = { l: project(cam, a.centreX - CANYON_HALF, a.y, i * SEG_LEN), r: project(cam, a.centreX + CANYON_HALF, a.y, i * SEG_LEN) };
  const floorB = { l: project(cam, b.centreX - CANYON_HALF, b.y, (i + 1) * SEG_LEN), r: project(cam, b.centreX + CANYON_HALF, b.y, (i + 1) * SEG_LEN) };
  // Walls first (they rise behind the floor edge), three strata bands.
  for (const side of [-1, 1]) {
    for (let sIdx = 0; sIdx < 3; sIdx++) {
      const lo = sIdx / 3, hi = (sIdx + 1) / 3;
      const out = 1 + hi * 1.5;
      quad(ctx,
        project(cam, a.centreX + side * CANYON_HALF * (1 + lo * 1.5), a.y + a.wall * lo, i * SEG_LEN),
        project(cam, a.centreX + side * CANYON_HALF * out, a.y + a.wall * hi, i * SEG_LEN),
        project(cam, b.centreX + side * CANYON_HALF * out, b.y + b.wall * hi, (i + 1) * SEG_LEN),
        project(cam, b.centreX + side * CANYON_HALF * (1 + lo * 1.5), b.y + b.wall * lo, (i + 1) * SEG_LEN),
        leg.wall[sIdx]);
    }
    // Rim highlight so the canyon lip reads against the sky.
    const rimA = project(cam, a.centreX + side * CANYON_HALF * 2.5, a.y + a.wall, i * SEG_LEN);
    const rimB = project(cam, b.centreX + side * CANYON_HALF * 2.5, b.y + b.wall, (i + 1) * SEG_LEN);
    ctx.strokeStyle = leg.dark > 0.4 ? 'rgba(150,170,230,0.5)' : 'rgba(255,214,160,0.65)';
    ctx.lineWidth = Math.max(1, pa.s * 26);
    ctx.beginPath(); ctx.moveTo(rimA.x, rimA.y); ctx.lineTo(rimB.x, rimB.y); ctx.stroke();
  }
  quad(ctx, floorA.l, floorA.r, floorB.r, floorB.l, band ? leg.floor[0] : leg.floor[1]);

  if (stripSegment(track, i)) {
    // Airstrip: dark slab, painted centreline dashes, lantern edge lights.
    const sA = { l: project(cam, a.centreX - 430, a.y + 4, i * SEG_LEN), r: project(cam, a.centreX + 430, a.y + 4, i * SEG_LEN) };
    const sB = { l: project(cam, b.centreX - 430, b.y + 4, (i + 1) * SEG_LEN), r: project(cam, b.centreX + 430, b.y + 4, (i + 1) * SEG_LEN) };
    quad(ctx, sA.l, sA.r, sB.r, sB.l, leg.dark > 0.4 ? '#232733' : '#4a423e');
    if (band) {
      const cA = { l: project(cam, a.centreX - 34, a.y + 8, i * SEG_LEN), r: project(cam, a.centreX + 34, a.y + 8, i * SEG_LEN) };
      const cB = { l: project(cam, b.centreX - 34, b.y + 8, (i + 1) * SEG_LEN), r: project(cam, b.centreX + 34, b.y + 8, (i + 1) * SEG_LEN) };
      quad(ctx, cA.l, cA.r, cB.r, cB.l, '#f5e9c8');
    }
    for (const side of [-1, 1]) {
      const lamp = project(cam, a.centreX + side * 520, a.y + 60, i * SEG_LEN);
      const r = Math.max(1.2, lamp.s * 46);
      const glow = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, r * 3.2);
      glow.addColorStop(0, 'rgba(255,196,96,0.95)'); glow.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(lamp.x, lamp.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(lamp.x, lamp.y, r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // River ribbon wandering across the floor, catching the sky colour.
    const offA = Math.sin(i * 0.16) * 620, offB = Math.sin((i + 1) * 0.16) * 620;
    quad(ctx,
      project(cam, a.centreX + offA - 300, a.y + 6, i * SEG_LEN),
      project(cam, a.centreX + offA + 300, a.y + 6, i * SEG_LEN),
      project(cam, b.centreX + offB + 300, b.y + 6, (i + 1) * SEG_LEN),
      project(cam, b.centreX + offB - 300, b.y + 6, (i + 1) * SEG_LEN),
      leg.river);
    // Scrub: cacti and boulders seeded per segment, scaled by depth.
    if (pa.s > 0.02 && a.scrub > 0.35) {
      const side = a.scrub > 0.67 ? 1 : -1;
      const px = project(cam, a.centreX + side * (950 + a.scrub * 420), a.y, i * SEG_LEN);
      const h = pa.s * 340;
      ctx.fillStyle = leg.dark > 0.4 ? '#1e2e26' : '#3d6b3a';
      ctx.fillRect(px.x - h * 0.07, px.y - h, h * 0.14, h);
      ctx.fillRect(px.x - h * 0.3, px.y - h * 0.72, h * 0.23, h * 0.12);
      ctx.fillRect(px.x + h * 0.07, px.y - h * 0.55, h * 0.23, h * 0.12);
    }
  }
  if (a.lantern) {  // lantern line guiding the night approach
    for (const side of [-1, 1]) {
      const lamp = project(cam, a.centreX + side * 700, a.y + 130, i * SEG_LEN);
      const r = Math.max(1.4, lamp.s * 60);
      ctx.fillStyle = 'rgba(255,190,90,0.35)';
      ctx.beginPath(); ctx.arc(lamp.x, lamp.y, r * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffcf7d';
      ctx.beginPath(); ctx.arc(lamp.x, lamp.y, r * 0.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  void pb; void time;
}

// Mail rings: golden hoops; the next one pulses with a guide line.
function drawRings(ctx, cam, track, plane, time) {
  const next = track.rings.find(r => !r.taken && !r.missed);
  const sorted = [...track.rings].sort((p, q) => q.seg - p.seg);
  for (const ring of sorted) {
    if (ring.taken) continue;
    const seg = track.segs[Math.min(track.segs.length - 1, ring.seg)];
    const c = project(cam, seg.centreX + ring.x, seg.y + ring.alt, ring.seg * SEG_LEN);
    if (c.dz < 200 || c.x < -260 || c.x > VIEW_W + 260) continue;
    const rx = 780 * c.s, ry = rx * 0.84;
    const isNext = ring === next;
    const pulse = isNext ? 1 + Math.sin(time * 5) * 0.045 : 1;
    ctx.save();
    ctx.translate(c.x, c.y); ctx.scale(pulse, pulse);
    ctx.strokeStyle = ring.missed ? 'rgba(150,140,140,0.35)' : isNext ? '#ffd24e' : 'rgba(255,190,80,0.75)';
    ctx.lineWidth = Math.max(2, rx * 0.075);
    ctx.shadowColor = isNext ? 'rgba(255,190,60,0.9)' : 'transparent';
    ctx.shadowBlur = isNext ? 22 : 0;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,246,220,0.85)';
    ctx.lineWidth = Math.max(1, rx * 0.02);
    ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.93, ry * 0.93, 0, 0, Math.PI * 2); ctx.stroke();
    // Chevrons on the hoop so it reads as a gate, not a bubble.
    ctx.fillStyle = isNext ? '#ffe9a8' : 'rgba(255,220,150,0.8)';
    for (let k = 0; k < 4; k++) {
      const ang = k * Math.PI / 2 + time * (isNext ? 0.9 : 0.25);
      const px = Math.cos(ang) * rx, py = Math.sin(ang) * ry, s = Math.max(2, rx * 0.07);
      ctx.beginPath();
      ctx.moveTo(px, py - s); ctx.lineTo(px + s * 0.8, py + s * 0.7); ctx.lineTo(px - s * 0.8, py + s * 0.7);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    if (isNext) {
      ctx.strokeStyle = 'rgba(255,220,130,0.4)';
      ctx.setLineDash([7, 9]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(VIEW_W / 2, 452); ctx.lineTo(c.x, c.y); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  void plane;
}

function drawPlaneShadow(ctx, cam, track, plane) {
  const seg = track.segs[Math.min(track.segs.length - 1, Math.max(0, Math.floor(plane.z / SEG_LEN)))];
  const p = project(cam, seg.centreX + plane.x, seg.y + 10, plane.z);
  const hAbove = Math.max(0, plane.alt - seg.y);
  const w = Math.max(18, 190 * p.s * (1 - Math.min(0.6, hAbove / 6000)));
  ctx.fillStyle = `rgba(20,10,8,${0.42 - Math.min(0.3, hAbove / 9000)})`;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, w, w * 0.16, 0, 0, Math.PI * 2); ctx.fill();
}

// The Emberpost mail plane, rear-quarter chase view: cream fuselage, ember
// wings, spinning prop, lit nav lights, smoke when the hull is hurt.
function drawMailPlane(ctx, plane, time, leg) {
  const cx = VIEW_W / 2 + Math.sin(plane.roll) * 26;
  const cy = 452 - plane.pitch * 46 + Math.sin(time * 2.1) * 3;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.82);
  const span = 330;                                   // wingspan in pixels
  const wingY = -6, dihedral = 26;
  // Main wing (behind fuselage), ember red with cream tips.
  for (const side of [-1, 1]) {
    const tipX = side * span / 2, tipY = wingY - dihedral;
    const grad = ctx.createLinearGradient(0, wingY, tipX, tipY);
    grad.addColorStop(0, '#c23b2a'); grad.addColorStop(0.78, '#d94f30'); grad.addColorStop(1, '#f2e3c2');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 26, wingY + 17);
    ctx.lineTo(tipX, tipY + 12);
    ctx.lineTo(tipX - side * 6, tipY - 13);
    ctx.lineTo(side * 30, wingY - 20);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,20,14,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    // Aileron hinge line + roundel
    ctx.strokeStyle = 'rgba(90,26,18,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(side * 70, wingY + 6); ctx.lineTo(tipX - side * 34, tipY + 2); ctx.stroke();
    ctx.fillStyle = '#f7ead0';
    ctx.beginPath(); ctx.arc(side * 118, wingY - 8, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c23b2a';
    ctx.beginPath(); ctx.arc(side * 118, wingY - 8, 9, 0, Math.PI * 2); ctx.fill();
    // Nav light: red left, green right, strobing.
    const blink = Math.sin(time * 6) > 0.55 ? 1 : 0.35;
    ctx.fillStyle = side < 0 ? `rgba(255,70,60,${blink})` : `rgba(70,255,140,${blink})`;
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 14 * blink;
    ctx.beginPath(); ctx.arc(tipX - side * 4, tipY, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Tailplane + fin with the emberpost stripe.
  ctx.fillStyle = '#d94f30';
  ctx.beginPath();
  ctx.moveTo(-72, 44); ctx.lineTo(72, 44); ctx.lineTo(58, 30); ctx.lineTo(-58, 30);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,20,14,0.5)'; ctx.stroke();
  const fin = ctx.createLinearGradient(0, -64, 0, 40);
  fin.addColorStop(0, '#e0583a'); fin.addColorStop(1, '#a52f20');
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-7, 42); ctx.lineTo(-6, -52); ctx.quadraticCurveTo(0, -66, 9, -54);
  ctx.lineTo(13, 42); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f7ead0';
  ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('E', 2, -26);
  // Fuselage: cream body, ember cheatline, mail door.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, '#d9c8a4'); body.addColorStop(0.5, '#f7ead0'); body.addColorStop(1, '#c9b088');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 2, 47, 58, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,30,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#c23b2a';
  ctx.beginPath(); ctx.ellipse(0, 26, 45, 15, 0, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,30,0.4)'; ctx.lineWidth = 1.4;
  ctx.strokeRect(-30, -2, 26, 30);                    // mail hatch
  ctx.fillStyle = '#7a4a22';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.fillText('MAIL', -17, 16);
  // Canopy glass with sky reflection.
  const glass = ctx.createLinearGradient(0, -58, 0, -18);
  glass.addColorStop(0, leg.dark > 0.4 ? '#31456e' : '#bfe0f2');
  glass.addColorStop(1, leg.dark > 0.4 ? '#141f3a' : '#5e93b8');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -38, 27, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(40,30,20,0.7)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-9, -47, 9, 5, -0.5, 0, Math.PI * 2); ctx.fill();
  // Prop disc + spinner, blur strength follows throttle.
  if (plane.throttle > 0.02 || plane.speed > 400) {
    ctx.fillStyle = `rgba(30,24,20,${0.1 + plane.throttle * 0.16})`;
    ctx.beginPath(); ctx.ellipse(0, -52, 74, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(240,230,210,${0.25 + plane.throttle * 0.4})`;
    ctx.lineWidth = 3;
    const a = time * (14 + plane.throttle * 46);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -72, -52 + Math.sin(a) * 13);
    ctx.lineTo(Math.cos(a) * 72, -52 - Math.sin(a) * 13);
    ctx.stroke();
  }
  ctx.fillStyle = '#8a2f1e';
  ctx.beginPath(); ctx.arc(0, -52, 9, 0, Math.PI * 2); ctx.fill();
  // Landing gear legs when slow / on the strip.
  if (plane.speed < 5200) {
    ctx.strokeStyle = '#3a3230'; ctx.lineWidth = 5;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 24, 44); ctx.lineTo(side * 38, 74); ctx.stroke();
      ctx.fillStyle = '#221e1c';
      ctx.beginPath(); ctx.ellipse(side * 40, 80, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Damage smoke trailing from the cowl.
  if (plane.hull < 62) {
    for (let i = 0; i < 7; i++) {
      const t = (time * 1.6 + i / 7) % 1;
      ctx.fillStyle = `rgba(40,36,36,${0.4 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(Math.sin(t * 9 + i) * 16, 40 + t * 90, 7 + t * 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawRain(ctx, plane, time, weather) {
  ctx.strokeStyle = 'rgba(200,216,235,0.5)';
  ctx.lineWidth = 1.4;
  const slant = weather.gust * 26 - plane.roll * 30;
  ctx.beginPath();
  for (let i = 0; i < 150; i++) {
    const x = ((i * 173.3 + time * 900) % (VIEW_W + 160)) - 80;
    const y = ((i * 97.7 + time * 1500) % (VIEW_H + 60)) - 30;
    ctx.moveTo(x, y); ctx.lineTo(x + slant * 0.14, y + 17);
  }
  ctx.stroke();
}
