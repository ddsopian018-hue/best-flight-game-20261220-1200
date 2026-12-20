// world.js — the five mail legs of the Emberpost route and the canyon terrain
// each leg flies over. Pure data + generation: no drawing, no physics here.

export const SEG_LEN = 200;          // world units per terrain segment
export const CANYON_HALF = 1500;     // half width of the flyable canyon floor
export const WALL_RISE = 2600;       // how high the canyon walls climb

// Each leg is one sortie of the dawn mail run: its own sky, weather, ring
// pattern and decision (throttle discipline, storm gusts, a fuel gamble,
// a night landing). `rings` counts the mail gates to thread on that leg.
export const LEGS = [
  {
    name: 'LEG 1 · FIRST LIGHT DEPARTURE',
    brief: 'Roll off Ember Strip, climb out and thread the dawn gates.',
    segments: 240, rings: 4, wind: 0, rain: 0, fuelBurn: 0.55,
    sky: ['#2e2a5e', '#7a4a7e', '#e8836b', '#f7c873'], sun: 0.16, sunColor: '#ffd98a',
    floor: ['#8a5a3c', '#7c4f34'], wall: ['#a05a3a', '#7e4530', '#5e3226'],
    river: '#3f7f8c', haze: 'rgba(247,180,110,0.20)', dark: 0,
  },
  {
    name: 'LEG 2 · SERPENT CANYON SLALOM',
    brief: 'The canyon narrows. Bank with the bends, mind the walls.',
    segments: 275, rings: 6, wind: 0.25, rain: 0, fuelBurn: 0.62,
    sky: ['#3a6ea8', '#7fb2d9', '#cfe3ee', '#f2e3c2'], sun: 0.55, sunColor: '#fff3cf',
    floor: ['#9c6b42', '#8a5c38'], wall: ['#b06a40', '#8a4f30', '#663a24'],
    river: '#2e7f96', haze: 'rgba(220,235,245,0.14)', dark: 0,
  },
  {
    name: 'LEG 3 · STORM CELL CROSSING',
    brief: 'A thunderhead sits on the route. Gusts shove you sideways.',
    segments: 255, rings: 5, wind: 1.6, rain: 1, fuelBurn: 0.72,
    sky: ['#232838', '#3c4457', '#5d6577', '#8b8fa0'], sun: 0.4, sunColor: '#cfd6e4',
    floor: ['#5e4632', '#503a2a'], wall: ['#6e4530', '#54331f', '#3c2415'],
    river: '#33565e', haze: 'rgba(160,170,190,0.30)', dark: 0.35,
  },
  {
    name: 'LEG 4 · DUSK FUEL GAMBLE',
    brief: 'Tank is low. Ease the throttle, glide the gates, save fuel.',
    segments: 275, rings: 6, wind: 0.4, rain: 0, fuelBurn: 0.95,
    sky: ['#241a4e', '#5e2f63', '#c65a4e', '#f49a52'], sun: 0.1, sunColor: '#ff9a4e',
    floor: ['#7a4c30', '#6b4028'], wall: ['#8f4c30', '#6e3822', '#4c2616'],
    river: '#4e6e8c', haze: 'rgba(244,140,80,0.22)', dark: 0.15,
  },
  {
    name: 'LEG 5 · NIGHT ARRIVAL AT LANTERN FIELD',
    brief: 'Follow the lantern line home. Touch down soft and slow.',
    segments: 245, rings: 3, wind: 0.2, rain: 0, fuelBurn: 0.6, landing: true,
    sky: ['#060a1e', '#101a3e', '#24305e', '#3a4470'], sun: -1, sunColor: '#e8ecff',
    floor: ['#3c2e26', '#33261e'], wall: ['#4c3423', '#38241a', '#261710'],
    river: '#1d3550', haze: 'rgba(90,110,180,0.18)', dark: 0.55,
  },
];

// Small deterministic RNG so every pilot flies the same canyon.
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Build one leg's terrain: a ribbon of segments, each with a curve value,
// a floor height and a wall height, plus its mail rings and decorations.
export function buildLeg(legIndex) {
  const leg = LEGS[legIndex];
  const rnd = seededRandom(1234 + legIndex * 777);
  const segs = [];
  let curve = 0, height = 0, curveTarget = 0, heightTarget = 0;
  let wallH = WALL_RISE, wallTarget = WALL_RISE;
  for (let i = 0; i < leg.segments; i++) {
    if (i % 18 === 0) {
      const bend = legIndex === 1 ? 3.4 : 2.2;         // leg 2 slaloms hardest
      curveTarget = (rnd() * 2 - 1) * bend;
      heightTarget = (rnd() * 2 - 1) * 900;
      wallTarget = WALL_RISE * (0.74 + rnd() * 0.5) * (legIndex === 1 ? 1.18 : 1);
    }
    curve += (curveTarget - curve) * 0.045;
    height += (heightTarget - height) * 0.05;
    wallH += (wallTarget - wallH) * 0.06;              // smooth rim, no spikes
    const ease = Math.min(1, i / 12, (leg.segments - i) / 12); // flat at both ends
    segs.push({
      index: i,
      curve: curve * ease,
      y: height * ease,
      wall: wallH,
      scrub: rnd(),          // cactus / boulder placement seed
      lantern: legIndex === 4 && i % 6 === 0,
    });
  }
  // Mail rings: spread along the leg, alternating lateral offset and height
  // so the pilot must bank and climb/dive between gates, not just hold level.
  // Centreline of the canyon: heading turns with each segment's curve, so
  // bends are real places the pilot must bank through, not just decoration.
  let headingAngle = 0, centreX = 0;
  for (const seg of segs) {
    headingAngle += seg.curve * 0.0016;
    centreX += Math.sin(headingAngle) * SEG_LEN;
    seg.centreX = centreX;
    seg.headingAngle = headingAngle;
  }
  const rings = [];
  for (let r = 0; r < leg.rings; r++) {
    const at = Math.floor(leg.segments * (0.18 + 0.72 * (r / Math.max(1, leg.rings - 1 || 1))));
    rings.push({
      seg: Math.min(leg.segments - 14, at),
      x: (r % 2 === 0 ? -1 : 1) * (420 + rnd() * 520),
      alt: 950 + rnd() * 1250,
      taken: false, missed: false,
    });
  }
  return { leg, segs, rings, length: leg.segments * SEG_LEN };
}

// Floor height under a world z, interpolated between segments.
export function floorHeightAt(track, z) {
  const f = Math.max(0, Math.min(track.segs.length - 1.001, z / SEG_LEN));
  const a = track.segs[Math.floor(f)], b = track.segs[Math.min(track.segs.length - 1, Math.floor(f) + 1)];
  return a.y + (b.y - a.y) * (f - Math.floor(f));
}

// The airstrip lives on the first segments of leg 1 (takeoff) and the last
// segments of leg 5 (landing); both are flat, centred and lantern-lit.
export function stripSegment(track, i) {
  if (track.leg.landing) return i >= track.segs.length - 42;
  return i < 22;
}
