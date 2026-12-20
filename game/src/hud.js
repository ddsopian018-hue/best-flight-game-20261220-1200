// hud.js — the lit instrument panel: compass strip, airspeed and altitude
// dials, attitude ball, fuel and hull gauges, throttle quadrant, mission
// banner and warnings. Everything a pilot reads, drawn over the view.

import { VIEW_W, VIEW_H } from './render.js';
import { MAX_SPEED, STALL_SPEED } from './flight.js';

const PANEL = 'rgba(16,14,22,0.78)';
const BRASS = '#d8a84e';
const CREAM = '#f5e9c8';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = 'rgba(216,168,78,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill(); ctx.stroke();
}

function label(ctx, text, x, y, size = 11, color = BRASS, align = 'center') {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

// Compass ribbon across the top: heading is always readable at a glance.
function drawCompass(ctx, heading) {
  panel(ctx, VIEW_W / 2 - 190, 12, 380, 40);
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  ctx.save();
  ctx.beginPath(); ctx.rect(VIEW_W / 2 - 182, 14, 364, 36); ctx.clip();
  for (let d = -90; d <= 90; d += 15) {
    const deg = ((Math.round(heading / 15) * 15 + d) % 360 + 360) % 360;
    const x = VIEW_W / 2 + (d - (heading % 15)) * 2.05;
    if (deg % 45 === 0) label(ctx, points[deg / 45], x, 38, 15, CREAM);
    else { ctx.fillStyle = 'rgba(245,233,200,0.6)'; ctx.fillRect(x - 1, 40, 2, 7); }
  }
  ctx.restore();
  ctx.fillStyle = '#ffcf5e';
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 - 7, 14); ctx.lineTo(VIEW_W / 2 + 7, 14); ctx.lineTo(VIEW_W / 2, 24);
  ctx.closePath(); ctx.fill();
  label(ctx, `${String(Math.round(heading)).padStart(3, '0')}°`, VIEW_W / 2, 64, 13, '#ffcf5e');
}

// One round gauge with ticks, a needle and a digital readout under it.
function drawDial(ctx, cx, cy, r, frac, title, readout, dangerBelow = -1) {
  ctx.fillStyle = 'rgba(10,10,16,0.88)';
  ctx.strokeStyle = BRASS; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const danger = dangerBelow >= 0 && i / 10 < dangerBelow;
    ctx.strokeStyle = danger ? '#ff5a4e' : 'rgba(245,233,200,0.75)';
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    ctx.lineTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffcf5e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 11), cy + Math.sin(na) * (r - 11)); ctx.stroke();
  ctx.fillStyle = BRASS;
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  label(ctx, title, cx, cy + r + 15, 10);
  label(ctx, readout, cx, cy + r * 0.62, 14, CREAM);
}

// Attitude ball: sky/ground split that rolls and pitches with the plane.
function drawAttitude(ctx, cx, cy, r, roll, pitch) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(roll); ctx.translate(0, pitch * r * 0.9);
  ctx.fillStyle = '#4e7fa8'; ctx.fillRect(-r * 1.6, -r * 1.8, r * 3.2, r * 1.8);
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(-r * 1.6, 0, r * 3.2, r * 1.8);
  ctx.strokeStyle = CREAM; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, 0); ctx.lineTo(r * 1.6, 0); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = BRASS; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffcf5e'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy);
  ctx.moveTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  label(ctx, 'ATTITUDE', cx, cy + r + 15, 10);
}

// Vertical bar gauge (fuel, hull) with a low-level red zone.
function drawBar(ctx, x, y, w, h, frac, title, readout) {
  panel(ctx, x - 6, y - 22, w + 12, h + 52);
  label(ctx, title, x + w / 2, y - 8, 11);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y, w, h);
  const fh = Math.max(0, Math.min(1, frac)) * h;
  ctx.fillStyle = frac < 0.22 ? '#ff5a4e' : frac < 0.45 ? '#ffb84e' : '#7fd069';
  ctx.fillRect(x, y + h - fh, w, fh);
  ctx.strokeStyle = 'rgba(245,233,200,0.5)'; ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  label(ctx, readout, x + w / 2, y + h + 18, 13, CREAM);
}

// Throttle quadrant: a lever track the pilot reads against the fuel gauge.
function drawThrottle(ctx, x, y, h, throttle) {
  panel(ctx, x - 8, y - 22, 46, h + 52);
  label(ctx, 'THR', x + 15, y - 8, 11);
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 11, y, 8, h);
  ctx.fillStyle = '#ffcf5e';
  const ly = y + h - throttle * h;
  ctx.fillRect(x + 11, ly, 8, y + h - ly);
  ctx.fillStyle = '#c23b2a';
  ctx.beginPath(); ctx.roundRect(x + 2, ly - 7, 26, 14, 5); ctx.fill();
  ctx.strokeStyle = CREAM; ctx.lineWidth = 1.4; ctx.stroke();
  label(ctx, `${Math.round(throttle * 100)}%`, x + 15, y + h + 18, 13, CREAM);
}

export function drawHud(ctx, state) {
  const { plane, track, legIndex, score, ringsHit, ringsTotal, banner, warning, time } = state;
  drawCompass(ctx, plane.heading);

  // Mission card, top-left: leg name, objective, gates threaded.
  panel(ctx, 14, 12, 300, 76);
  label(ctx, track.leg.name, 28, 36, 14, CREAM, 'left');
  label(ctx, track.leg.brief, 28, 56, 10.5, 'rgba(245,233,200,0.82)', 'left');
  label(ctx, `MAIL GATES  ${ringsHit} / ${ringsTotal}    SCORE  ${score}`, 28, 76, 12, '#ffcf5e', 'left');

  // Sortie clock + leg pips, top-right.
  panel(ctx, VIEW_W - 196, 12, 182, 52);
  label(ctx, `SORTIE  ${formatClock(state.elapsed)}`, VIEW_W - 105, 36, 14, CREAM);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < legIndex ? '#7fd069' : i === legIndex ? '#ffcf5e' : 'rgba(245,233,200,0.3)';
    ctx.beginPath(); ctx.arc(VIEW_W - 158 + i * 27, 53, 6, 0, Math.PI * 2); ctx.fill();
  }

  // Instrument cluster, bottom-left: speed, attitude, altitude.
  panel(ctx, 12, VIEW_H - 148, 308, 136);
  const knots = Math.round(plane.speed / MAX_SPEED * 168);
  drawDial(ctx, 72, VIEW_H - 92, 42, plane.speed / MAX_SPEED, 'AIRSPEED KT', `${knots}`, STALL_SPEED / MAX_SPEED);
  drawAttitude(ctx, 166, VIEW_H - 92, 40, plane.roll, plane.pitch);
  const feet = Math.max(0, Math.round(plane.alt * 0.62 / 10) * 10);
  drawDial(ctx, 262, VIEW_H - 92, 42, plane.alt / 5600, 'ALTITUDE FT', `${feet.toLocaleString('en-US')}`);

  // Fuel, hull and throttle, bottom-right — the sortie's decisions.
  drawBar(ctx, VIEW_W - 196, VIEW_H - 128, 34, 96, plane.fuel / 100, 'FUEL', `${Math.round(plane.fuel)}`);
  drawBar(ctx, VIEW_W - 138, VIEW_H - 128, 34, 96, plane.hull / 100, 'HULL', `${Math.round(plane.hull)}`);
  drawThrottle(ctx, VIEW_W - 74, VIEW_H - 128, 96, plane.throttle);

  if (warning && Math.sin(time * 7) > -0.25) {
    label(ctx, warning, VIEW_W / 2, 118, 21, '#ff6a5e');
  }
  if (banner) {
    const a = Math.min(1, banner.t * 2, Math.max(0, (banner.dur - banner.t) * 1.4));
    ctx.globalAlpha = a;
    panel(ctx, VIEW_W / 2 - 290, 138, 580, 74);
    label(ctx, banner.title, VIEW_W / 2, 170, 24, CREAM);
    label(ctx, banner.sub, VIEW_W / 2, 196, 13, '#ffcf5e');
    ctx.globalAlpha = 1;
  }
}

export function formatClock(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Title / results card drawn over a live scene, never a blank menu.
export function drawTitleCard(ctx, title, lines, footer) {
  ctx.fillStyle = 'rgba(10,6,16,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 120, 660, 330);
  label(ctx, title, VIEW_W / 2, 196, 44, CREAM);
  label(ctx, 'DAWN CANYON MAIL RUN · 5 LEGS · 3 STORM CELLS · FUEL-AND-DAMAGE SORTIES', VIEW_W / 2, 226, 12.5, '#ffcf5e');
  lines.forEach((line, i) => label(ctx, line, VIEW_W / 2, 268 + i * 30, 16, 'rgba(245,233,200,0.92)'));
  label(ctx, footer, VIEW_W / 2, 428, 15, '#ffcf5e');
}
