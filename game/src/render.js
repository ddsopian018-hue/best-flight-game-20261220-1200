/* Chase-camera renderer: aurora sky, the projected fjord ribbon,
   rings, lantern runway and the skimmer herself. Canvas 2D pseudo-3D,
   every strip projected far-to-near so the world occludes honestly. */

import { VIEW } from './config.js';
import { clamp, lerp } from './input.js';
import { WATER_HALF, BANK_HALF, SEG, centreX, terrainHeight, stripDecor, seeded } from './world.js';

const THEMES = {
  aurora: { skyTop: '#04102e', skyMid: '#0a2a52', skyLow: '#14586b', fog: [16, 64, 84],
            water: [10, 52, 78], waterHi: [24, 96, 120], bank: [26, 74, 62],
            snow: [196, 222, 238], rock: [52, 74, 102], aurora: ['#37ffb0', '#2fd4ff', '#b06bff'] },
  storm:  { skyTop: '#0a0d24', skyMid: '#232448', skyLow: '#3d3a63', fog: [44, 42, 78],
            water: [16, 30, 58], waterHi: [34, 54, 92], bank: [24, 52, 52],
            snow: [168, 182, 214], rock: [44, 48, 80], aurora: ['#7a5cff', '#37c8ff', '#37ffb0'] },
  dusk:   { skyTop: '#160b33', skyMid: '#3c1c5e', skyLow: '#a04a5e', fog: [86, 52, 84],
            water: [26, 34, 74], waterHi: [72, 62, 110], bank: [34, 58, 58],
            snow: [232, 204, 216], rock: [70, 56, 96], aurora: ['#ffb35c', '#ff6b9d', '#37ffb0'] },
};

function mix(c, fog, t) {
  return `rgb(${Math.round(lerp(c[0], fog[0], t))},${Math.round(lerp(c[1], fog[1], t))},${Math.round(lerp(c[2], fog[2], t))})`;
}
function shade(c, f) { return [c[0] * f, c[1] * f, c[2] * f]; }

export function makeProjector(p) {
  const camX = p.x * 0.86 + centreX(p.z) * 0.14;
  const camAlt = p.alt + 86;
  const horizonY = VIEW.h * VIEW.horizon + p.pitch * 210;
  return (x, y, z) => {
    const dz = Math.max(28, z - p.z + 130);
    const s = VIEW.focal / dz;
    return { x: VIEW.w / 2 + (x - camX) * s, y: horizonY + (camAlt - y) * s, s, dz };
  };
}

export function drawScene(ctx, st) {
  const { p, sortie, time } = st;
  const th = THEMES[sortie.def.sky];
  drawSky(ctx, th, p, time, st.flash);
  const proj = makeProjector(p);
  ctx.save();
  ctx.translate(VIEW.w / 2, VIEW.h * 0.55);
  ctx.rotate(-p.bank * 0.42);
  ctx.translate(-VIEW.w / 2, -VIEW.h * 0.55);
  drawFjord(ctx, th, p, proj, time);
  drawRunway(ctx, sortie, p, proj, time);
  drawDrums(ctx, sortie, p, proj, time);
  drawRings(ctx, sortie, p, proj, time, st.nextRing);
  drawParticles(ctx, st.particles, proj);
  ctx.restore();
  if (sortie.def.storm > 0.5) drawRain(ctx, time, p.speed);
  drawPlane(ctx, p, time, st);
  if (p.boost) drawSpeedLines(ctx, time);
  if (st.flash > 0.02) {
    ctx.fillStyle = `rgba(210,225,255,${st.flash * 0.55})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  const vg = ctx.createRadialGradient(640, 360, 420, 640, 360, 860);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(2,6,18,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

function drawSky(ctx, th, p, time, flash) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h * 0.62);
  g.addColorStop(0, th.skyTop); g.addColorStop(0.55, th.skyMid); g.addColorStop(1, th.skyLow);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const rnd = seeded(4242);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 190; i++) {
    const sx = rnd() * VIEW.w, sy = rnd() * VIEW.h * 0.46, r = rnd() * 1.5 + 0.4;
    ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i * 1.7));
    ctx.beginPath(); ctx.arc(sx - p.heading * 60, sy, r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  /* Moon with halo, fixed over the fjord mouth. */
  const mx = VIEW.w * 0.79 - p.heading * 90, my = 96;
  const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 120);
  halo.addColorStop(0, 'rgba(240,248,255,0.5)'); halo.addColorStop(1, 'rgba(240,248,255,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, 120, 0, 7); ctx.fill();
  ctx.fillStyle = '#eef4ff'; ctx.beginPath(); ctx.arc(mx, my, 27, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(180,198,226,0.55)';
  ctx.beginPath(); ctx.arc(mx - 9, my - 5, 6, 0, 7); ctx.arc(mx + 11, my + 9, 4.5, 0, 7); ctx.fill();
  drawAurora(ctx, th, time, p.heading);
  /* Distant peak silhouette, parallax against heading. */
  ctx.fillStyle = 'rgba(10,24,48,0.85)';
  ctx.beginPath(); ctx.moveTo(-80, VIEW.h * 0.44);
  for (let i = 0; i <= 16; i++) {
    const x = -80 + i * 92 - p.heading * 140;
    const y = VIEW.h * 0.44 - (46 + 74 * Math.abs(Math.sin(i * 2.39)));
    ctx.lineTo(x + 46, y); ctx.lineTo(x + 92, VIEW.h * 0.44);
  }
  ctx.lineTo(VIEW.w + 80, VIEW.h * 0.44); ctx.closePath(); ctx.fill();
  if (flash > 0.25) drawBolt(ctx, time);
}

function drawAurora(ctx, th, time, heading) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let band = 0; band < 3; band++) {
    const baseY = 58 + band * 52;
    const grad = ctx.createLinearGradient(0, baseY - 30, 0, baseY + 150);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.35, th.aurora[band] + '55');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    for (let x = -60; x <= VIEW.w + 60; x += 30) {
      const y = baseY + Math.sin(x * 0.004 + time * 0.35 + band * 2.1) * 34
              + Math.sin(x * 0.011 - time * 0.6) * 12 - heading * 70;
      x === -60 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    for (let x = VIEW.w + 60; x >= -60; x -= 30) {
      const y = baseY + 118 + band * 22 + Math.sin(x * 0.004 + time * 0.35 + band * 2.1) * 40 - heading * 70;
      ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    /* Curtain rays. */
    ctx.strokeStyle = th.aurora[band] + '1c'; ctx.lineWidth = 9;
    for (let x = 0; x < VIEW.w; x += 74) {
      const sway = Math.sin(x * 0.01 + time * 1.3 + band) * 16;
      ctx.beginPath();
      ctx.moveTo(x + sway, baseY + Math.sin(x * 0.004 + time * 0.35 + band * 2.1) * 34);
      ctx.lineTo(x + sway * 1.8, baseY + 110 + band * 20);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBolt(ctx, time) {
  const rnd = seeded(Math.floor(time * 9) * 977 + 13);
  let x = 240 + rnd() * 800, y = 40;
  ctx.strokeStyle = 'rgba(225,238,255,0.95)'; ctx.lineWidth = 3;
  ctx.shadowColor = '#9fd0ff'; ctx.shadowBlur = 18;
  ctx.beginPath(); ctx.moveTo(x, y);
  while (y < 330) { x += (rnd() - 0.5) * 90; y += 34 + rnd() * 40; ctx.lineTo(x, y); }
  ctx.stroke(); ctx.shadowBlur = 0;
}

function stripPoly(ctx, proj, x0, x1, z0, z1, yFn) {
  const a = proj(x0, yFn(x0, z0), z0), b = proj(x1, yFn(x1, z0), z0);
  const c = proj(x1, yFn(x1, z1), z1), d = proj(x0, yFn(x0, z1), z1);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath(); ctx.fill();
}

function drawFjord(ctx, th, p, proj, time) {
  const startIdx = Math.floor((p.z - 240) / SEG);
  const endIdx = startIdx + 58;
  for (let i = endIdx; i >= startIdx; i--) {
    const z0 = i * SEG, z1 = z0 + SEG;
    const dz = Math.max(0, z0 - p.z);
    const fog = clamp(dz / 9500, 0, 0.92);
    const c0 = centreX(z0), c1 = centreX(z1);
    const alt = (x, z) => terrainHeight(x, z);
    /* Mountains in three shoulder bands, banks, then water on top. */
    const bands = [[BANK_HALF, 1050, 0.78], [1050, 1650, 0.94], [1650, 2800, 1.1]];
    for (const [inner, outer, f] of bands) {
      ctx.fillStyle = mix(shade(th.rock, f * (i % 2 ? 1 : 0.93)), th.fog, fog);
      stripPoly(ctx, proj, c0 - outer, c0 - inner, z0, z1, alt);
      stripPoly(ctx, proj, c0 + inner, c0 + outer, z0, z1, alt);
    }
    ctx.fillStyle = mix(shade(th.snow, i % 2 ? 0.97 : 0.88), th.fog, fog);
    stripPoly(ctx, proj, c0 - 2800, c0 - 1850, z0, z1, (x, z) => terrainHeight(x, z) + 20);
    stripPoly(ctx, proj, c0 + 1850, c0 + 2800, z0, z1, (x, z) => terrainHeight(x, z) + 20);
    ctx.fillStyle = mix(shade(th.bank, i % 2 ? 1.12 : 0.88), th.fog, fog);
    stripPoly(ctx, proj, c0 - BANK_HALF, c0 - WATER_HALF, z0, z1, alt);
    stripPoly(ctx, proj, c0 + WATER_HALF, c0 + BANK_HALF, z0, z1, alt);
    /* Water with aurora shimmer bands. */
    ctx.fillStyle = mix(i % 2 ? th.waterHi : th.water, th.fog, fog);
    stripPoly(ctx, proj, c0 - WATER_HALF, c0 + WATER_HALF, z0, z1, () => 0);
    if (dz < 5200) {
      ctx.fillStyle = `rgba(90,255,196,${0.10 * (1 - fog) * (0.6 + 0.4 * Math.sin(time * 2 + i))})`;
      const shimX = c0 + Math.sin(i * 2.7) * 150;
      stripPoly(ctx, proj, shimX - 46, shimX + 46, z0, z1, () => 1);
      ctx.fillStyle = `rgba(255,244,214,${0.13 * (1 - fog)})`;
      stripPoly(ctx, proj, c0 + 150, c0 + 196, z0, z1, () => 1);
    }
    if (dz < 4200) drawDecor(ctx, i, proj, fog, time);
    void c1;
  }
}

function drawDecor(ctx, idx, proj, fog, time) {
  for (const it of stripDecor(idx)) {
    const y = terrainHeight(it.x, it.z);
    const q = proj(it.x, y, it.z);
    if (q.x < -90 || q.x > VIEW.w + 90 || q.y > VIEW.h + 60) continue;
    const s = q.s * it.s;
    if (it.kind === 'pine') {
      const hgt = 86 * s;
      ctx.fillStyle = mix([14, 52, 44], [16, 64, 84], fog);
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - hgt); ctx.lineTo(q.x - 20 * s, q.y); ctx.lineTo(q.x + 20 * s, q.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(230,244,255,${0.75 * (1 - fog)})`;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - hgt); ctx.lineTo(q.x - 8 * s, q.y - hgt * 0.62); ctx.lineTo(q.x + 8 * s, q.y - hgt * 0.62);
      ctx.closePath(); ctx.fill();
    } else if (it.kind === 'cabin') {
      const w = 64 * s, h = 34 * s;
      ctx.fillStyle = mix([74, 48, 34], [16, 64, 84], fog);
      ctx.fillRect(q.x - w / 2, q.y - h, w, h);
      ctx.fillStyle = mix([238, 246, 255], [16, 64, 84], fog);
      ctx.beginPath();
      ctx.moveTo(q.x - w * 0.62, q.y - h); ctx.lineTo(q.x, q.y - h * 1.75); ctx.lineTo(q.x + w * 0.62, q.y - h);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,196,92,${0.95 - fog * 0.6})`;
      ctx.fillRect(q.x - w * 0.28, q.y - h * 0.68, w * 0.2, h * 0.34);
      ctx.fillRect(q.x + w * 0.1, q.y - h * 0.68, w * 0.2, h * 0.34);
    } else {
      ctx.fillStyle = `rgba(214,236,250,${0.55 * (1 - fog)})`;
      ctx.beginPath(); ctx.ellipse(q.x, q.y, 34 * s, 6 * s, 0, 0, 7); ctx.fill();
    }
  }
  void time;
}

function drawRunway(ctx, sortie, p, proj, time) {
  const rw = sortie.runway;
  if (rw.z1 < p.z - 200 || rw.z0 > p.z + 9800) return;
  const steps = 14;
  for (let i = steps - 1; i >= 0; i--) {
    const z0 = rw.z0 + (rw.z1 - rw.z0) * i / steps;
    const z1 = rw.z0 + (rw.z1 - rw.z0) * (i + 1) / steps;
    const c = centreX(z0);
    ctx.fillStyle = i % 2 ? '#232b3d' : '#1b2233';
    stripPoly(ctx, proj, c - rw.half, c + rw.half, z0, z1, () => 2);
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(240,248,255,0.9)';
      stripPoly(ctx, proj, c - 4, c + 4, z0 + 30, z0 + 105, () => 3);
    }
    /* Lantern edge lights, chasing toward the threshold. */
    const lit = 0.55 + 0.45 * Math.sin(time * 5 - i * 0.9);
    for (const side of [-1, 1]) {
      const q = proj(c + side * (rw.half + 14), 8, z0);
      ctx.fillStyle = `rgba(255,190,84,${lit})`;
      ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1.6, 7 * q.s), 0, 7); ctx.fill();
    }
  }
  /* Threshold bars + PAPI. */
  const c = centreX(rw.z0);
  ctx.fillStyle = '#f4f9ff';
  for (let k = -3; k <= 3; k++) {
    stripPoly(ctx, proj, c + k * 24 - 6, c + k * 24 + 6, rw.z0 + 26, rw.z0 + 150, () => 3);
  }
  for (let k = 0; k < 4; k++) {
    const q = proj(c - rw.half - 60 - k * 26, 10, rw.z0 + 120);
    ctx.fillStyle = k < 2 ? '#ff5a5a' : '#ffffff';
    ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(2, 8 * q.s), 0, 7); ctx.fill();
  }
  void p;
}

function drawDrums(ctx, sortie, p, proj, time) {
  for (const d of sortie.drums) {
    if (d.taken || d.z < p.z - 60 || d.z > p.z + 7000) continue;
    const q = proj(d.x, d.alt, d.z);
    const r = Math.max(3, 30 * q.s);
    const beam = ctx.createLinearGradient(0, q.y - r * 7, 0, q.y);
    beam.addColorStop(0, 'rgba(255,170,60,0)'); beam.addColorStop(1, 'rgba(255,170,60,0.4)');
    ctx.fillStyle = beam;
    ctx.fillRect(q.x - r * 0.35, q.y - r * 7, r * 0.7, r * 7);
    ctx.fillStyle = '#e8873a';
    ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.78, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.font = `bold ${Math.max(9, r * 0.9)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText('FUEL', q.x, q.y + r * 0.32);
    const pulse = 0.6 + 0.4 * Math.sin(time * 6);
    ctx.strokeStyle = `rgba(255,190,84,${pulse})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 1.5, r * 0.5, 0, 0, 7); ctx.stroke();
  }
}

function drawRings(ctx, sortie, p, proj, time, nextIdx) {
  const order = sortie.rings.map((r, i) => [r, i]).sort((a, b) => b[0].z - a[0].z);
  for (const [ring, i] of order) {
    if (ring.z < p.z + 60 || ring.z > p.z + 9200) continue;
    const q = proj(ring.x, ring.alt, ring.z);
    const r = Math.max(4, ring.radius * q.s);
    const isNext = i === nextIdx && ring.state === 'open';
    const col = ring.state === 'threaded' ? '110,255,170'
      : ring.state === 'missed' ? '255,96,96'
      : isNext ? '255,205,84' : '64,224,208';
    ctx.save();
    ctx.shadowColor = `rgba(${col},0.95)`;
    ctx.shadowBlur = isNext ? 30 : 15;
    ctx.strokeStyle = `rgba(${col},${ring.state === 'open' ? 0.96 : 0.4})`;
    ctx.lineWidth = Math.max(2.4, r * 0.14);
    ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.94, 0, 0, 7); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${isNext ? 0.9 : 0.45})`;
    ctx.lineWidth = Math.max(1.2, r * 0.045);
    ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 0.9, r * 0.85, 0, 0, 7); ctx.stroke();
    ctx.restore();
    /* Orbiting sparks + chevrons on the live ring. */
    if (isNext) {
      for (let k = 0; k < 8; k++) {
        const a = time * 2.4 + k * Math.PI / 4;
        ctx.fillStyle = 'rgba(255,230,160,0.95)';
        ctx.beginPath();
        ctx.arc(q.x + Math.cos(a) * r, q.y + Math.sin(a) * r * 0.94, Math.max(1.6, r * 0.05), 0, 7);
        ctx.fill();
      }
      const dist = Math.max(0, Math.round(ring.z - p.z));
      ctx.fillStyle = 'rgba(255,230,160,0.95)';
      ctx.font = `bold ${clamp(r * 0.34, 13, 30)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`${dist} FT`, q.x, q.y - r - 14);
    }
  }
}

function drawParticles(ctx, particles, proj) {
  for (const pt of particles) {
    const q = proj(pt.x, pt.alt, pt.z);
    if (q.dz < 40) continue;
    ctx.fillStyle = pt.col.replace('A', String(clamp(pt.life, 0, 1) * 0.8));
    ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1, pt.size * q.s), 0, 7); ctx.fill();
  }
}

function drawRain(ctx, time, speed) {
  ctx.strokeStyle = 'rgba(180,205,255,0.34)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  const rnd = seeded(Math.floor(time * 24) * 31 + 7);
  for (let i = 0; i < 130; i++) {
    const x = rnd() * VIEW.w, y = rnd() * VIEW.h, len = 14 + speed * 0.09;
    ctx.moveTo(x, y); ctx.lineTo(x - len * 0.28, y + len);
  }
  ctx.stroke();
}

function drawSpeedLines(ctx, time) {
  ctx.strokeStyle = 'rgba(200,240,255,0.4)'; ctx.lineWidth = 2.4;
  const rnd = seeded(Math.floor(time * 18) * 17 + 3);
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, r0 = 330 + rnd() * 220;
    const x = 640 + Math.cos(a) * r0, y = 360 + Math.sin(a) * r0 * 0.62;
    ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 66, y + Math.sin(a) * 40);
  }
  ctx.stroke();
}

/* The skimmer: high wing, glass canopy, ski-pontoons, lit nav lights.
   Drawn from behind-above, banking and pitching with the flight model. */
function drawPlane(ctx, p, time, st) {
  const cx = VIEW.w / 2 + p.heading * 130;
  const cy = VIEW.h * 0.735 - p.pitch * 46 + Math.sin(time * 2.1) * 2.2;
  /* Shadow racing over the water. */
  const groundY = VIEW.h * 0.735 + clamp(p.alt, 0, 1500) * 0.13;
  ctx.fillStyle = `rgba(2,10,22,${clamp(0.42 - p.alt / 4200, 0.05, 0.42)})`;
  ctx.beginPath();
  ctx.ellipse(cx - p.bank * 60, Math.min(groundY, VIEW.h - 26), 190, 17, 0, 0, 7);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.bank * 0.92);
  const squash = 1 - Math.abs(p.pitch) * 0.16;
  ctx.scale(1, squash);
  if (p.boost) {
    const fl = 90 + Math.sin(time * 46) * 26;
    const fg = ctx.createLinearGradient(0, 52, 0, 52 + fl);
    fg.addColorStop(0, 'rgba(255,240,190,0.95)');
    fg.addColorStop(0.4, 'rgba(255,150,60,0.8)');
    fg.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-17, 50); ctx.lineTo(17, 50); ctx.lineTo(0, 52 + fl);
    ctx.closePath(); ctx.fill();
  }
  /* Ski-pontoons. */
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#8a4b2a';
    ctx.beginPath();
    ctx.ellipse(side * 74, 66, 15, 58, side * 0.1, 0, 7); ctx.fill();
    ctx.fillStyle = '#c97b45';
    ctx.beginPath();
    ctx.ellipse(side * 74, 60, 10, 48, side * 0.1, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2c3448'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(side * 30, 22); ctx.lineTo(side * 70, 52); ctx.stroke();
  }
  /* Tailplane + fin (nearest the camera). */
  ctx.fillStyle = '#d8452e';
  ctx.beginPath();
  ctx.moveTo(-118, 96); ctx.lineTo(118, 96); ctx.lineTo(88, 122); ctx.lineTo(-88, 122);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2e7d3';
  ctx.beginPath();
  ctx.moveTo(-118, 96); ctx.lineTo(-70, 96); ctx.lineTo(-56, 122); ctx.lineTo(-88, 122);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(118, 96); ctx.lineTo(70, 96); ctx.lineTo(56, 122); ctx.lineTo(88, 122);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b93320';
  ctx.beginPath();
  ctx.moveTo(-9, 118); ctx.lineTo(9, 118); ctx.lineTo(5, 44); ctx.lineTo(-5, 44);
  ctx.closePath(); ctx.fill();
  /* Fuselage. */
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, '#c9b896'); body.addColorStop(0.5, '#f6ecd6'); body.addColorStop(1, '#b7a37e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(40, -96, 48, -30, 40, 44);
  ctx.bezierCurveTo(34, 96, 16, 122, 0, 124);
  ctx.bezierCurveTo(-16, 122, -34, 96, -40, 44);
  ctx.bezierCurveTo(-48, -30, -40, -96, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d8452e';
  ctx.beginPath();
  ctx.moveTo(-41, 6); ctx.lineTo(41, 6); ctx.lineTo(39, 34); ctx.lineTo(-39, 34);
  ctx.closePath(); ctx.fill();
  /* Glass canopy with aurora reflection. */
  const glass = ctx.createLinearGradient(0, -92, 0, -18);
  glass.addColorStop(0, '#bfe9ff'); glass.addColorStop(0.55, '#2e6ea8'); glass.addColorStop(1, '#123a63');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -94);
  ctx.bezierCurveTo(27, -82, 31, -44, 24, -16);
  ctx.lineTo(-24, -16);
  ctx.bezierCurveTo(-31, -44, -27, -82, 0, -94);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(120,255,205,0.5)';
  ctx.beginPath(); ctx.ellipse(-9, -62, 6, 24, 0.35, 0, 7); ctx.fill();
  /* High wing with dihedral, cream over ember tips. */
  for (const side of [-1, 1]) {
    const tipY = -58 - Math.abs(p.bank) * 8;
    ctx.fillStyle = '#f2e7d3';
    ctx.beginPath();
    ctx.moveTo(side * 18, -34);
    ctx.lineTo(side * 262, tipY);
    ctx.lineTo(side * 262, tipY + 30);
    ctx.lineTo(side * 22, 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d8452e';
    ctx.beginPath();
    ctx.moveTo(side * 196, tipY + 4);
    ctx.lineTo(side * 262, tipY);
    ctx.lineTo(side * 262, tipY + 30);
    ctx.lineTo(side * 196, tipY + 26);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(44,52,72,0.85)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(side * 34, 26); ctx.lineTo(side * 150, tipY + 22); ctx.stroke();
    /* Aileron hinge line. */
    ctx.strokeStyle = 'rgba(120,96,64,0.6)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(side * 70, -6); ctx.lineTo(side * 250, tipY + 24); ctx.stroke();
  }
  /* Prop blur at the nose. */
  ctx.fillStyle = 'rgba(220,235,255,0.20)';
  ctx.beginPath(); ctx.ellipse(0, -122, 96, 13, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#39415a';
  ctx.beginPath(); ctx.ellipse(0, -120, 15, 9, 0, 0, 7); ctx.fill();
  /* Nav lights: red port, green starboard, white strobe. */
  const blink = (time * 1.4) % 1 < 0.12;
  ctx.fillStyle = '#ff4a4a'; ctx.shadowColor = '#ff4a4a'; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.arc(-262, -44, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#3dff7a'; ctx.shadowColor = '#3dff7a';
  ctx.beginPath(); ctx.arc(262, -44, 6, 0, 7); ctx.fill();
  if (blink) {
    ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 26;
    ctx.beginPath(); ctx.arc(0, 120, 6, 0, 7); ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.restore();
  void st;
}
