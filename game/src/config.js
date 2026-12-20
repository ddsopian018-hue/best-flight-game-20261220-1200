/* Aurora Skimmer tuning: three sorties over one aurora fjord. */

export const VIEW = { w: 1280, h: 720, horizon: 0.40, focal: 620 };

export const PLANE = {
  minSpeed: 38,        /* knots: below this the wing stalls */
  cruiseSpeed: 118,
  maxSpeed: 196,
  boostSpeed: 248,
  bankRate: 2.6,       /* rad/s toward stick target */
  pitchRate: 1.9,
  maxBank: 1.05,
  maxPitch: 0.62,
  ceiling: 2600,       /* feet; rings top out near 750, runway at 0 */
};

export const SORTIES = [
  {
    id: 1, name: 'SORTIE 1 · AURORA RING RUN', short: 'Ring Run',
    brief: '12 rings down the fjord, then the lantern strip.',
    rings: 12, length: 12500, fuel: 100, storm: 0, ringRadius: 62,
    pickups: 0, par: 78, sky: 'aurora',
  },
  {
    id: 2, name: 'SORTIE 2 · STORM THREAD', short: 'Storm Thread',
    brief: '12 tight rings, gust fronts, lightning.',
    rings: 12, length: 12500, fuel: 92, storm: 1, ringRadius: 48,
    pickups: 2, par: 82, sky: 'storm',
  },
  {
    id: 3, name: 'SORTIE 3 · THE FUEL GAMBLE', short: 'Fuel Gamble',
    brief: 'Half a tank, fuel drums, boost is a loan shark.',
    rings: 12, length: 12500, fuel: 56, storm: 0.35, ringRadius: 54,
    pickups: 6, par: 74, sky: 'dusk',
  },
];

export const SCORE = {
  ring: 300, ringCentre: 150, nearMiss: 120, skim: 25,
  pickup: 200, landing: 600, greaser: 400, fuelPerPoint: 4, hullPerPoint: 3,
};
