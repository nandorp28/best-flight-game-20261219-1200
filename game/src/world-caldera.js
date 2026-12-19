"use strict";
/* EMBERBASIN world: a terraced volcanic caldera with a crater lake, salt-pan
   home field, steam vents, villages and three strips. Everything here is a
   pure function of position, so the terrain is identical on every load. */

const WORLD = {
  lakeCentre: { x: 1500, z: 5400 }, lakeRadiusX: 1900, lakeRadiusZ: 1350, lakeLevel: 54,
  calderaCentre: { x: 500, z: 6900 }, calderaRadius: 4300,
  saltpanCentre: { x: -300, z: -900 },
};

const AIRFIELDS = [
  { id: "saltpan", name: "Saltpan Field", x: 0, z: 0, headingDeg: 0, length: 980, width: 46, surface: "salt" },
  { id: "vent", name: "Vent Strip", x: 2450, z: 2500, headingDeg: 90, length: 760, width: 38, surface: "gravel" },
  { id: "lake", name: "Lake Camp Strip", x: 350, z: 4550, headingDeg: 0, length: 820, width: 40, surface: "grass" },
];

const VILLAGES = [
  { name: "Ember Village", x: -1750, z: 3350, radius: 620, houses: 26 },
  { name: "Vent Town", x: 2250, z: 2050, radius: 560, houses: 22 },
  { name: "Lake Camp", x: 250, z: 5050, radius: 480, houses: 16 },
  { name: "Terrace Hamlet", x: -950, z: 1500, radius: 430, houses: 14 },
  { name: "Ridge Observatory", x: -2650, z: 7150, radius: 300, houses: 5 },
];

const VENT_FIELDS = [
  { x: 2900, z: 3300, radius: 700 }, { x: -2300, z: 4700, radius: 620 },
  { x: 800, z: 7600, radius: 800 }, { x: 3300, z: 1200, radius: 500 },
];

function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0; n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function smoothNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
function fbmNoise(x, z) {
  return smoothNoise(x, z) * 0.55 + smoothNoise(x * 2.13 + 7.3, z * 2.13 + 3.1) * 0.3
       + smoothNoise(x * 4.7 + 13.7, z * 4.7 + 9.2) * 0.15;
}
function clampNumber(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerpNumber(a, b, t) { return a + (b - a) * t; }
function distance2d(ax, az, bx, bz) { const dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); }
function angleWrapDeg(deg) { let d = deg % 360; if (d < 0) d += 360; return d; }
function angleDiffDeg(a, b) { let d = angleWrapDeg(a - b); if (d > 180) d -= 360; return d; }

function runwayFrame(field) {
  const h = field.headingDeg * Math.PI / 180;
  return { fx: Math.sin(h), fz: Math.cos(h), rx: Math.cos(h), rz: -Math.sin(h) };
}
function distanceToRunwayCentreline(field, x, z) {
  const f = runwayFrame(field), dx = x - field.x, dz = z - field.z;
  const along = dx * f.fx + dz * f.fz, across = dx * f.rx + dz * f.rz;
  const clampedAlong = clampNumber(along, -field.length / 2, field.length / 2);
  return { along, across, nearestAlong: clampedAlong,
           distance: Math.sqrt((along - clampedAlong) ** 2 + across * across) };
}

/* Height of the caldera floor, terraces, rim and lake bed, in metres. */
function terrainHeightAt(x, z) {
  const rolling = fbmNoise(x / 1500, z / 1500);
  const detail = fbmNoise(x / 340 + 40, z / 340 + 40);
  let h = 46 + rolling * 150 + detail * 46;

  const calderaDist = distance2d(x, z, WORLD.calderaCentre.x, WORLD.calderaCentre.z);
  const rimBand = Math.exp(-Math.pow((calderaDist - WORLD.calderaRadius) / 1150, 2));
  /* The rim breaks open to the south, where the salt pan and home field sit. */
  const southness = clampNumber((WORLD.calderaCentre.z - z) / Math.max(1, calderaDist), 0, 1);
  const rimScale = 1 - southness * southness * 0.78;
  h += rimBand * (430 + fbmNoise(x / 700 + 90, z / 700 + 90) * 330) * rimScale;
  const outerRise = clampNumber((calderaDist - WORLD.calderaRadius - 1600) / 5200, 0, 1);
  h += outerRise * outerRise * 340 * rimScale;

  const lakeDx = (x - WORLD.lakeCentre.x) / WORLD.lakeRadiusX;
  const lakeDz = (z - WORLD.lakeCentre.z) / WORLD.lakeRadiusZ;
  const lakeD = Math.sqrt(lakeDx * lakeDx + lakeDz * lakeDz);
  if (lakeD < 1.35) {
    const sink = clampNumber((1.35 - lakeD) / 0.75, 0, 1);
    h = lerpNumber(h, WORLD.lakeLevel - 16 + lakeD * 10, sink * sink);
  }

  const saltDist = distance2d(x, z, WORLD.saltpanCentre.x, WORLD.saltpanCentre.z);
  if (saltDist < 2100) {
    const flat = clampNumber((2100 - saltDist) / 1100, 0, 1);
    h = lerpNumber(h, 58 + detail * 4, flat * flat * 0.96);
  }

  /* Terraced fields on the inner caldera slopes: quantise part of the height. */
  const terraceZone = clampNumber((h - 130) / 160, 0, 1) * clampNumber((760 - h) / 260, 0, 1);
  if (terraceZone > 0) {
    const step = 26, terraced = Math.floor(h / step) * step + step * 0.5;
    h = lerpNumber(h, terraced, terraceZone * 0.62);
  }

  for (const field of AIRFIELDS) {
    const info = distanceToRunwayCentreline(field, x, z);
    if (info.distance < 620) {
      const flat = clampNumber((620 - info.distance) / 380, 0, 1);
      h = lerpNumber(h, fieldElevation(field), flat * flat);
    }
    /* Carve a shallow approach valley behind each threshold so a normal
       glidepath never has to fly through a hillside. */
    const behind = -info.along - field.length / 2;
    if (behind > 0 && behind < 2600 && Math.abs(info.across) < 340) {
      const corridorCeiling = fieldElevation(field) + behind * 0.045;
      const blend = clampNumber((340 - Math.abs(info.across)) / 220, 0, 1)
        * clampNumber((2600 - behind) / 700, 0, 1);
      if (h > corridorCeiling) h = lerpNumber(h, corridorCeiling, blend * blend);
    }
  }
  return h;
}
const fieldElevationCache = {};
function fieldElevation(field) {
  if (fieldElevationCache[field.id] !== undefined) return fieldElevationCache[field.id];
  /* Fixed surveyed elevations, chosen to sit naturally in each basin. */
  const surveyed = { saltpan: 60, vent: 118, lake: 74 };
  fieldElevationCache[field.id] = surveyed[field.id];
  return surveyed[field.id];
}
function isOverLakeWater(x, z) {
  const dx = (x - WORLD.lakeCentre.x) / WORLD.lakeRadiusX;
  const dz = (z - WORLD.lakeCentre.z) / WORLD.lakeRadiusZ;
  return dx * dx + dz * dz < 0.92;
}

/* One coherent palette: ochre terraces, pine ridges, basalt rim, teal lake. */
function terrainColourAt(x, z, h, slope, weather) {
  const patch = hash2(Math.floor(x / 300), Math.floor(z / 300));
  const grain = fbmNoise(x / 190 + 70, z / 190 + 70);
  let r, g, b;
  if (isOverLakeWater(x, z) && h < WORLD.lakeLevel + 3) {
    const sparkle = grain > 0.72 ? 26 : 0;
    r = 28 + sparkle; g = 112 + sparkle; b = 128 + sparkle;
  } else if (h < 66 && distance2d(x, z, WORLD.saltpanCentre.x, WORLD.saltpanCentre.z) < 1900) {
    /* Salt pan and its patchwork approach fields. */
    if (patch < 0.34) { r = 226; g = 214; b = 188; }
    else if (patch < 0.55) { r = 148; g = 166; b = 84; }
    else if (patch < 0.76) { r = 196; g = 152; b = 82; }
    else { r = 112; g = 148; b = 76; }
  } else if (slope > 0.55 || h > 720) {
    const shade = clampNumber(1 - slope * 0.45, 0.45, 1);
    r = 96 * shade; g = 82 * shade; b = 78 * shade;         /* basalt */
    if (h > 880) { r = 232; g = 236; b = 240; }              /* snow cap */
  } else if (h > 330) {
    r = 52 + grain * 30; g = 96 + grain * 34; b = 54;        /* pine ridge */
  } else if (h > 150) {
    /* Terraced bands alternate crop colours by bench height. */
    const bench = Math.floor(h / 26) % 4;
    if (bench === 0) { r = 172; g = 132; b = 62; }
    else if (bench === 1) { r = 116; g = 152; b = 66; }
    else if (bench === 2) { r = 198; g = 164; b = 84; }
    else { r = 92; g = 138; b = 72; }
  } else {
    r = 128 + grain * 44; g = 148 + grain * 30; b = 78;      /* caldera floor grass */
    if (patch > 0.82) { r = 186; g = 150; b = 88; }          /* dry field */
  }
  const light = weather ? weather.groundLight : 1;
  const tint = weather ? weather.groundTint : [1, 1, 1];
  return [clampNumber(r * light * tint[0], 0, 255) | 0,
          clampNumber(g * light * tint[1], 0, 255) | 0,
          clampNumber(b * light * tint[2], 0, 255) | 0];
}

/* Deterministic scatter: what stands in one 110 m cell of the world. */
function scatterObjectInCell(cellX, cellZ) {
  const x = cellX * 110 + hash2(cellX, cellZ * 3 + 1) * 90;
  const z = cellZ * 110 + hash2(cellX * 5 + 2, cellZ) * 90;
  const roll = hash2(cellX * 7 + 11, cellZ * 7 + 5);
  const h = terrainHeightAt(x, z);
  for (const field of AIRFIELDS) {
    if (distanceToRunwayCentreline(field, x, z).distance < 150) return null;
  }
  if (isOverLakeWater(x, z)) {
    return roll < 0.04 ? { kind: "boat", x, z, y: WORLD.lakeLevel, size: 14 + roll * 60, seed: roll } : null;
  }
  for (const village of VILLAGES) {
    if (distance2d(x, z, village.x, village.z) < village.radius) {
      if (roll < 0.52) return { kind: "house", x, z, y: h, size: 15 + hash2(cellX, cellZ) * 13, seed: roll, village: village.name };
      if (roll < 0.72) return { kind: "pine", x, z, y: h, size: 17 + roll * 16, seed: roll };
      return null;
    }
  }
  for (const vent of VENT_FIELDS) {
    if (distance2d(x, z, vent.x, vent.z) < vent.radius && roll < 0.17) {
      return { kind: "vent", x, z, y: h, size: 26 + roll * 60, seed: roll };
    }
  }
  if (h > 560 && roll < 0.07) return { kind: "turbine", x, z, y: h, size: 62, seed: roll };
  if (h > 640 && roll < 0.10) return { kind: "tower", x, z, y: h, size: 54, seed: roll };
  if (h > 120 && roll < 0.46) return { kind: "pine", x, z, y: h, size: 16 + roll * 26, seed: roll };
  if (h <= 120 && roll < 0.20) return { kind: "pine", x, z, y: h, size: 14 + roll * 30, seed: roll };
  if (roll > 0.965) return { kind: "barn", x, z, y: h, size: 24, seed: roll };
  return null;
}

const FIXED_LANDMARKS = [
  { kind: "hangar", x: 150, z: -260, y: 60, size: 46, seed: 0.21 },
  { kind: "hangar", x: 175, z: -90, y: 60, size: 38, seed: 0.47 },
  { kind: "hangar", x: -165, z: 210, y: 60, size: 42, seed: 0.63 },
  { kind: "tower", x: 130, z: 330, y: 60, size: 44, seed: 0.31 },
  { kind: "windsock", x: 62, z: -430, y: 60, size: 15, seed: 0.5 },
  { kind: "parked", x: -120, z: -330, y: 60, size: 17, seed: 0.72 },
  { kind: "parked", x: 118, z: 120, y: 60, size: 17, seed: 0.18 },
  { kind: "observatory", x: -2650, z: 7150, y: 0, size: 34, seed: 0.4 },
  { kind: "lighthouse", x: -350, z: 4750, y: 66, size: 40, seed: 0.6 },
  { kind: "lighthouse", x: 3350, z: 5850, y: 70, size: 40, seed: 0.8 },
];
for (const mark of FIXED_LANDMARKS) {
  if (mark.kind === "observatory") mark.y = terrainHeightAt(mark.x, mark.z);
}
