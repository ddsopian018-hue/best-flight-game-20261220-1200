/* The aurora fjord: one winding water road between snow shoulders.
   Pure geometry and generation — no drawing, no physics. All units feet;
   z runs down-course, x is lateral, altitude is height over the water. */

export const WATER_HALF = 300;     /* half width of the fjord water */
export const BANK_HALF = 620;      /* where the snow shoulders take over */
export const SEG = 160;            /* terrain strip length, feet down-course */

export function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/* Fjord centreline: two slow sine bends so the course always curves away. */
export function centreX(z) {
  return Math.sin(z * 0.00016) * 900 + Math.sin(z * 0.00041 + 1.7) * 420;
}
export function centreSlope(z) {
  return (centreX(z + 60) - centreX(z - 60)) / 120;
}

/* Terrain height at a point: flat water, grassy bank, then steep snow. */
export function terrainHeight(x, z) {
  const d = Math.abs(x - centreX(z));
  if (d < WATER_HALF) return 0;
  if (d < BANK_HALF) {
    const t = (d - WATER_HALF) / (BANK_HALF - WATER_HALF);
    return t * t * 150 + Math.sin(z * 0.004 + d * 0.01) * 14 * t;
  }
  const t = (d - BANK_HALF) / 1400;
  const ridge = 0.72 + 0.28 * Math.sin(z * 0.0011 + (x > centreX(z) ? 2.2 : 5.1));
  return 150 + Math.pow(Math.min(t, 1.6), 1.55) * 1650 * ridge;
}

/* Build one sortie: rings to thread, fuel drums, the lantern runway. */
export function buildSortie(def) {
  const rnd = seeded(9100 + def.id * 733);
  const rings = [];
  for (let i = 0; i < def.rings; i++) {
    const z = 1500 + (def.length - 2600) * (i / (def.rings - 1)) + (rnd() - 0.5) * 260;
    rings.push({
      z,
      x: centreX(z) + (rnd() - 0.5) * 2 * (WATER_HALF - 110),
      alt: 320 + rnd() * 430,
      radius: def.ringRadius,
      state: 'open',            /* open | threaded | missed */
    });
  }
  const drums = [];
  for (let i = 0; i < def.pickups; i++) {
    const z = 2400 + (def.length - 4200) * ((i + 0.5) / def.pickups) + (rnd() - 0.5) * 500;
    drums.push({ z, x: centreX(z) + (rnd() - 0.5) * 320, alt: 70, taken: false });
  }
  const runway = { z0: def.length, z1: def.length + 2100, half: 95 };
  return { def, rings, drums, runway, endZ: runway.z1 + 600 };
}

/* Deterministic decoration per strip: pines, cabin lights, ice floes. */
export function stripDecor(zIndex) {
  const rnd = seeded(zIndex * 2654435761 % 4294967296);
  const items = [];
  const z = zIndex * SEG;
  for (let i = 0; i < 7; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const d = WATER_HALF + 40 + rnd() * 420;
    items.push({ kind: 'pine', x: centreX(z) + side * d, z: z + rnd() * SEG, s: 0.7 + rnd() * 0.9 });
  }
  if (rnd() < 0.30) {
    const side = rnd() < 0.5 ? -1 : 1;
    items.push({ kind: 'cabin', x: centreX(z) + side * (WATER_HALF + 90 + rnd() * 160), z: z + rnd() * SEG, s: 1 });
  }
  for (let i = 0; i < 3; i++) {
    items.push({ kind: 'floe', x: centreX(z) + (rnd() - 0.5) * 2 * (WATER_HALF - 60), z: z + rnd() * SEG, s: 0.6 + rnd() });
  }
  return items;
}
