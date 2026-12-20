// world.js — the polar fjord itself: terrain heights, landmarks, scenery.
// Everything is analytic and seeded, so the valley is identical every flight
// and no asset files are needed. Units are metres; +z is north, +y is up.

export const RUNWAY = { x: -680, z: 1500, length: 760, width: 64, heading: 0 };
export const VILLAGE = { x: 560, z: 2750 };
export const BEACON = { x: 820, z: 7950 };
export const CARGO_ZONE = { x: -430, z: 6900, radius: 150 };

function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

export function riverCentreX(z) {
  return 250 * Math.sin(z * 0.00042) + 110 * Math.sin(z * 0.00113 + 1.7);
}

function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Height of the ground at a point. A flat frozen river threads a U-shaped
// valley; ridged noise builds snow peaks on both walls. The ice-lake runway
// and the cargo clearing are levelled into the terrain.
export function terrainHeight(x, z) {
  const dRiver = Math.abs(x - riverCentreX(z));
  const wall = Math.pow(Math.max(0, dRiver - 720) / 1250, 1.5) * 660;
  const ridge = 1 - Math.abs(2 * valueNoise(x, z, 620) - 1);
  const crag = 1 - Math.abs(2 * valueNoise(x + 9000, z - 4000, 260) - 1);
  const wallShare = smoothstep(720, 1900, dRiver);
  let h = wall + (ridge * ridge * 340 + crag * 120) * wallShare;
  h += (valueNoise(x, z, 340) - 0.5) * 26 * smoothstep(150, 520, dRiver);
  h += smoothstep(5200, 9800, Math.abs(x)) * 500;
  h += smoothstep(10200, 13500, z) * 620 + smoothstep(-2600, -5200, z) * 420;
  if (dRiver < 150) h = Math.min(h, 2 + dRiver * 0.02); // frozen river sheet

  // Level the ice lake that carries the runway.
  const lakeD = Math.hypot((x - RUNWAY.x) / 430, (z - RUNWAY.z) / 620);
  h = h * smoothstep(0.55, 1.15, lakeD) + 3 * (1 - smoothstep(0.55, 1.15, lakeD));
  // Level the cargo clearing.
  const clearD = Math.hypot(x - CARGO_ZONE.x, z - CARGO_ZONE.z) / 300;
  const clearH = 26;
  h = h * smoothstep(0.45, 1.1, clearD) + clearH * (1 - smoothstep(0.45, 1.1, clearD));
  return Math.max(1.5, h);
}

export function isFrozenWater(x, z) {
  if (Math.abs(x - riverCentreX(z)) < 138) return true;
  const lakeD = Math.hypot((x - RUNWAY.x) / 400, (z - RUNWAY.z) / 580);
  return lakeD < 0.92;
}

// Deterministic scenery: pine forest on the lower slopes, lit village
// houses on the east bank, and marker poles along the river.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildScenery() {
  const rand = seededRandom(20261220);
  const trees = [];
  for (let i = 0; i < 2600 && trees.length < 1500; i++) {
    const x = -2600 + rand() * 5200;
    const z = -1600 + rand() * 11800;
    const h = terrainHeight(x, z);
    const dRiver = Math.abs(x - riverCentreX(z));
    if (h < 14 || h > 300 || dRiver < 190) continue;
    if (Math.hypot(x - RUNWAY.x, z - RUNWAY.z) < 560) continue;
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 260) continue;
    if (valueNoise(x, z, 480) < 0.42) continue; // forest in stands, not everywhere
    trees.push({ x, z, y: h, size: 13 + rand() * 15, tone: rand() });
  }
  const houses = [];
  for (let i = 0; i < 46; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 40 + rand() * 230;
    const x = VILLAGE.x + Math.cos(angle) * radius;
    const z = VILLAGE.z + Math.sin(angle) * radius * 1.5;
    houses.push({
      x, z, y: terrainHeight(x, z),
      w: 15 + rand() * 13, d: 12 + rand() * 10, h: 8 + rand() * 6,
      roof: rand(), lit: 0.45 + rand() * 0.55,
    });
  }
  const poles = [];
  for (let z = -900; z < 9200; z += 420) {
    poles.push({ x: riverCentreX(z) - 165, z, y: terrainHeight(riverCentreX(z) - 165, z) });
    poles.push({ x: riverCentreX(z + 210) + 165, z: z + 210, y: terrainHeight(riverCentreX(z + 210) + 165, z + 210) });
  }
  return { trees, houses, poles };
}

export const LANDMARK_NAMES = [
  { x: RUNWAY.x, z: RUNWAY.z, label: "ICE LAKE STRIP" },
  { x: VILLAGE.x, z: VILLAGE.z, label: "TALVIK VILLAGE" },
  { x: CARGO_ZONE.x, z: CARGO_ZONE.z, label: "MEDICINE CLEARING" },
  { x: BEACON.x, z: BEACON.z, label: "AURORA BEACON" },
];
