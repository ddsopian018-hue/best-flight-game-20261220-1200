/* Lit instruments: compass ribbon, speed and altitude tapes, attitude
   ball, fuel/hull/throttle gauges, objective banner, score popups,
   and the title / debrief panels. Everything a pilot reads at a glance. */

import { VIEW, PLANE, SORTIES } from './config.js';
import { clamp } from './input.js';
import { headingDeg } from './flight.js';

const FONT = 'system-ui, "Segoe UI", sans-serif';
const INK = '#eaf6ff', DIM = 'rgba(190,220,245,0.75)', GOLD = '#ffd154', TEAL = '#40e0d0';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = 'rgba(6,16,34,0.62)';
  ctx.strokeStyle = 'rgba(110,200,230,0.35)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
function text(ctx, s, x, y, size, col = INK, align = 'left', weight = 700) {
  ctx.fillStyle = col;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

export function drawHud(ctx, st) {
  const { p, sortie } = st;
  drawCompass(ctx, p);
  drawTape(ctx, 26, 'SPEED', Math.round(p.speed), 'KT', 0, 260, p.speed < PLANE.minSpeed + 14);
  drawTape(ctx, VIEW.w - 118, 'ALT', Math.round(p.alt), 'FT', 0, 2600, p.alt < 160);
  drawAttitude(ctx, p);
  drawGauges(ctx, p);
  drawObjective(ctx, st);
  drawScore(ctx, st);
  drawWarnings(ctx, st);
  drawPopups(ctx, st);
  if (st.mode === 'attract') drawTitle(ctx, st);
  if (st.mode === 'debrief') drawDebrief(ctx, st);
  void sortie;
}

function drawCompass(ctx, p) {
  const cx = VIEW.w / 2, w = 430, h = 44, y = 16;
  panel(ctx, cx - w / 2, y, w, h);
  const hdg = headingDeg(p);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - w / 2 + 4, y + 3, w - 8, h - 6, 9); ctx.clip();
  for (let deg = Math.floor((hdg - 70) / 5) * 5; deg <= hdg + 70; deg += 5) {
    const wrapped = ((deg % 360) + 360) % 360;
    const x = cx + (deg - hdg) * 3.1;
    if (wrapped % 45 === 0) text(ctx, names[wrapped], x, y + 17, 17, wrapped === 0 ? GOLD : INK, 'center');
    else if (wrapped % 30 === 0) text(ctx, String(wrapped / 10).padStart(2, '0'), x, y + 17, 13, DIM, 'center', 600);
    ctx.strokeStyle = 'rgba(200,230,255,0.6)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x, y + h - 12); ctx.lineTo(x, y + h - (wrapped % 15 === 0 ? 5 : 8)); ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(cx - 8, y + 2); ctx.lineTo(cx + 8, y + 2); ctx.lineTo(cx, y + 13);
  ctx.closePath(); ctx.fill();
  text(ctx, `${String(hdg).padStart(3, '0')}°`, cx, y + h + 17, 17, GOLD, 'center');
}

function drawTape(ctx, x, label, value, unit, lo, hi, danger) {
  const y = 150, h = 300, w = 92;
  panel(ctx, x, y, w, h);
  text(ctx, label, x + w / 2, y + 20, 14, DIM, 'center');
  const frac = clamp((value - lo) / (hi - lo), 0, 1);
  const step = label === 'ALT' ? 500 : 50;
  for (let v = lo; v <= hi; v += step) {
    const ty = y + h - 34 - (v - lo) / (hi - lo) * (h - 84);
    ctx.strokeStyle = 'rgba(190,220,245,0.45)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 10, ty); ctx.lineTo(x + 26, ty); ctx.stroke();
    text(ctx, String(v), x + w - 10, ty, 12.5, DIM, 'right', 600);
  }
  const vy = y + h - 34 - frac * (h - 84);
  ctx.fillStyle = danger ? '#ff5a5a' : TEAL;
  ctx.beginPath();
  ctx.moveTo(x + 4, vy); ctx.lineTo(x + 20, vy - 8); ctx.lineTo(x + 20, vy + 8);
  ctx.closePath(); ctx.fill();
  panel(ctx, x + 6, y + h - 30, w - 12, 24, 7);
  text(ctx, `${value} ${unit}`, x + w / 2, y + h - 17, 16.5, danger ? '#ff8a8a' : INK, 'center');
}

function drawAttitude(ctx, p) {
  const cx = 150, cy = VIEW.h - 104, r = 62;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-p.bank);
  const pitchPx = p.pitch * 90;
  ctx.fillStyle = '#1d5f9e'; ctx.fillRect(-r - 8, -r - 8 + pitchPx, 2 * r + 16, r + 8);
  ctx.fillStyle = '#6b4a2f'; ctx.fillRect(-r - 8, pitchPx, 2 * r + 16, r + 8);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.6;
  for (const d of [-30, -15, 15, 30]) {
    const w = Math.abs(d) === 15 ? 20 : 30;
    ctx.beginPath(); ctx.moveTo(-w, pitchPx - d * 1.5); ctx.lineTo(w, pitchPx - d * 1.5); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(140,210,240,0.7)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 40, cy); ctx.lineTo(cx - 14, cy); ctx.lineTo(cx - 14, cy + 9);
  ctx.moveTo(cx + 40, cy); ctx.lineTo(cx + 14, cy); ctx.lineTo(cx + 14, cy + 9);
  ctx.stroke();
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, 7); ctx.fill();
  text(ctx, 'ATTITUDE', cx, cy + r + 16, 12.5, DIM, 'center');
}

function bar(ctx, x, y, w, label, frac, col, valueText) {
  text(ctx, label, x, y - 11, 13, DIM, 'left');
  text(ctx, valueText, x + w, y - 11, 13.5, INK, 'right');
  ctx.fillStyle = 'rgba(20,40,70,0.85)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = col;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x, y, Math.max(10, w * clamp(frac, 0, 1)), 13, 6); ctx.fill(); }
}

function drawGauges(ctx, p) {
  const x = 248, w = 212, y0 = VIEW.h - 118;
  panel(ctx, x - 14, y0 - 34, w + 28, 118);
  bar(ctx, x, y0, w, 'FUEL', p.fuel / 100, p.fuel < 18 ? '#ff5a5a' : '#ffb84d', `${Math.round(p.fuel)}%`);
  bar(ctx, x, y0 + 40, w, 'HULL', p.hull / 100, p.hull < 35 ? '#ff5a5a' : '#51e6a8', `${Math.round(p.hull)}%`);
  /* Throttle quadrant with boost gate. */
  const tx = VIEW.w - 330, ty = VIEW.h - 118;
  panel(ctx, tx - 14, ty - 34, 240, 118);
  bar(ctx, tx, ty, 212, 'THROTTLE  W/S', p.throttle, TEAL, `${Math.round(p.throttle * 100)}%`);
  bar(ctx, tx, ty + 40, 212, p.boost ? 'BOOST BURNING!' : 'BOOST  SPACE',
      p.boost ? 1 : 0.35, p.boost ? '#ff9a3d' : 'rgba(120,160,200,0.7)', p.boost ? 'ON' : 'ready');
}

function drawObjective(ctx, st) {
  const def = st.sortie.def;
  const threaded = st.sortie.rings.filter((r) => r.state === 'threaded').length;
  panel(ctx, 26, 16, 372, 76);
  text(ctx, def.name, 42, 38, 17.5, GOLD);
  const next = st.sortie.rings[st.nextRing];
  const obj = next && next.state === 'open'
    ? `Ring ${threaded + st.sortie.rings.filter((r) => r.state === 'missed').length + 1}/${def.rings} · ${threaded} threaded`
    : 'All rings done — land on the lantern runway!';
  text(ctx, obj, 42, 64, 15.5, INK, 'left', 600);
  /* Course progress ribbon. */
  const px = 42, pw = 340, py = 80;
  ctx.fillStyle = 'rgba(20,40,70,0.9)';
  ctx.beginPath(); ctx.roundRect(px, py, pw, 6, 3); ctx.fill();
  ctx.fillStyle = TEAL;
  ctx.beginPath(); ctx.roundRect(px, py, pw * clamp(st.p.z / st.sortie.runway.z0, 0, 1), 6, 3); ctx.fill();
  for (const r of st.sortie.rings) {
    const rx = px + pw * clamp(r.z / st.sortie.runway.z0, 0, 1);
    ctx.fillStyle = r.state === 'threaded' ? '#51e6a8' : r.state === 'missed' ? '#ff5a5a' : GOLD;
    ctx.beginPath(); ctx.arc(rx, py + 3, 3.4, 0, 7); ctx.fill();
  }
}

function drawScore(ctx, st) {
  panel(ctx, VIEW.w - 268, 16, 242, 76);
  text(ctx, 'SCORE', VIEW.w - 248, 36, 13.5, DIM);
  text(ctx, st.score.toLocaleString('en-US'), VIEW.w - 248, 64, 30, INK);
  if (st.combo > 1) {
    text(ctx, `COMBO ×${st.combo}`, VIEW.w - 44, 64, 20, GOLD, 'right');
  }
  const t = Math.floor(st.elapsed);
  text(ctx, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} / par ${st.sortie.def.par}s`,
       VIEW.w - 44, 36, 14.5, DIM, 'right', 600);
}

function drawWarnings(ctx, st) {
  const p = st.p;
  const warns = [];
  if (p.stalled) warns.push(['STALL — NOSE DOWN, ADD POWER', '#ff5a5a']);
  else if (p.alt < 130 && p.vy < -160) warns.push(['PULL UP', '#ff5a5a']);
  if (p.fuel <= 0) warns.push(['TANK DRY — GLIDE FOR THE RUNWAY', '#ff5a5a']);
  else if (p.fuel < 16) warns.push(['LOW FUEL', '#ffb84d']);
  if (p.hull < 35) warns.push(['HULL CRITICAL', '#ff5a5a']);
  warns.slice(0, 2).forEach(([msg, col], i) => {
    if (Math.floor(st.time * 2.4) % 2 === 0 || i > 0) {
      text(ctx, msg, VIEW.w / 2, 118 + i * 30, 21, col, 'center', 800);
    }
  });
}

function drawPopups(ctx, st) {
  for (const pop of st.popups) {
    const a = clamp(pop.life, 0, 1);
    ctx.globalAlpha = a;
    text(ctx, pop.msg, VIEW.w / 2 + pop.dx, VIEW.h * 0.34 - (1.6 - pop.life) * 44,
         pop.big ? 34 : 24, pop.col, 'center', 800);
    ctx.globalAlpha = 1;
  }
}

function drawTitle(ctx, st) {
  ctx.fillStyle = 'rgba(4,10,26,0.34)';
  ctx.fillRect(0, VIEW.h - 252, VIEW.w, 252);
  text(ctx, 'AURORA SKIMMER', VIEW.w / 2, VIEW.h - 208, 58, INK, 'center', 900);
  text(ctx, 'One stick. Twelve rings. A fjord lit by the aurora — thread them all and grease the lantern runway.',
       VIEW.w / 2, VIEW.h - 164, 18.5, '#cfe9ff', 'center', 600);
  SORTIES.forEach((s, i) => {
    const x = VIEW.w / 2 + (i - 1) * 372, y = VIEW.h - 108;
    const sel = st.selected === i;
    panel(ctx, x - 172, y - 34, 344, 78, 14);
    if (sel) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(x - 172, y - 34, 344, 78, 14); ctx.stroke(); }
    text(ctx, `${s.id} · ${s.short.toUpperCase()}`, x, y - 12, 18, sel ? GOLD : INK, 'center', 800);
    text(ctx, s.brief, x, y + 16, 13.5, DIM, 'center', 600);
  });
  text(ctx, 'ENTER / CLICK — take off      MOUSE or ←→↑↓ — steer      W/S — throttle      SPACE — boost      B — brake',
       VIEW.w / 2, VIEW.h - 26, 16.5, GOLD, 'center', 700);
}

function drawDebrief(ctx, st) {
  const r = st.result;
  ctx.fillStyle = 'rgba(4,10,26,0.45)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 620, h = 470, x = (VIEW.w - w) / 2, y = (VIEW.h - h) / 2;
  panel(ctx, x, y, w, h, 20);
  text(ctx, r.title, VIEW.w / 2, y + 52, 40, r.good ? '#51e6a8' : '#ff8a8a', 'center', 900);
  text(ctx, r.sub, VIEW.w / 2, y + 94, 17.5, '#cfe9ff', 'center', 600);
  const rows = [
    ['Rings threaded', `${r.rings} / ${st.sortie.def.rings}`],
    ['Best combo', `×${r.bestCombo}`],
    ['Near misses', String(r.nearMisses)],
    ['Water skims', String(r.skims)],
    ['Fuel left', `${Math.round(st.p.fuel)}%`],
    ['Hull left', `${Math.round(st.p.hull)}%`],
    ['Time', `${st.elapsed.toFixed(1)}s (par ${st.sortie.def.par}s)`],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 142 + i * 34;
    text(ctx, k, x + 64, ry, 18, DIM, 'left', 600);
    text(ctx, v, x + w - 64, ry, 18, INK, 'right');
  });
  text(ctx, 'FINAL SCORE', VIEW.w / 2, y + h - 86, 15, DIM, 'center');
  text(ctx, st.score.toLocaleString('en-US'), VIEW.w / 2, y + h - 48, 44, GOLD, 'center', 900);
  text(ctx, 'ENTER — fly again · 1/2/3 — pick sortie · M — mission board',
       VIEW.w / 2, y + h + 34, 17, INK, 'center', 700);
}
