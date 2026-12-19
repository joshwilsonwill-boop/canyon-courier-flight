// The canyon world: river, terrain height, delivery rings, village and the
// home runway. Everything is a pure function of position plus the course
// seed, so the renderer, the flight model and collisions all agree.

import { FLIGHT } from './config.js';
import { clamp, hash2, lerp, makeRng, smoothstep } from './random.js';

export const RUNWAY = { halfWidth: 26, length: 760, elevation: 22 };

// The river meanders down the middle of the canyon.
export function riverCentreX(z) {
  return 95 * Math.sin(z * 0.00155) + 42 * Math.sin(z * 0.00062 + 1.7);
}

// Terrain height in metres at a world position. A flat river floor, sandy
// banks, scrub benches, then steep red walls. The runway plateau is carved
// flat near the end of the course.
export function terrainHeightAt(world, x, z) {
  const riverX = riverCentreX(z);
  const fromRiver = Math.abs(x - riverX);
  const wall = Math.pow(clamp((fromRiver - 78) / 300, 0, 1.35), 1.7) * 265;
  const bench = 26 * smoothstep(90, 230, fromRiver);
  const rolling =
    13 * Math.sin(x * 0.011 + z * 0.004) +
    9 * Math.sin(x * 0.023 - z * 0.009 + 2.1) +
    6 * Math.sin(z * 0.021 + x * 0.006);
  let height = 5 + bench + wall + rolling * smoothstep(40, 180, fromRiver);

  // Flatten a shelf for the village on the east bank.
  const villageBlend =
    smoothstep(520, 180, Math.abs(z - world.villageZ)) *
    smoothstep(340, 150, Math.abs(x - (riverCentreX(world.villageZ) + 215)));
  height = lerp(height, 46, villageBlend * 0.85);

  // Carve the runway plateau and its approach funnel.
  if (world.runwayZ > 0) {
    const along = z - (world.runwayZ - 420);
    const across = Math.abs(x);
    const runwayBlend =
      smoothstep(-260, 60, along) *
      smoothstep(RUNWAY.length + 780, RUNWAY.length + 470, along) *
      smoothstep(190, 60, across);
    height = lerp(height, RUNWAY.elevation, runwayBlend);
  }
  return height;
}

export function isOverRunway(world, x, z) {
  return (
    Math.abs(x) <= RUNWAY.halfWidth + 6 &&
    z >= world.runwayZ - 10 &&
    z <= world.runwayZ + RUNWAY.length
  );
}

// Build one course: a chain of numbered rings that follows the river with
// sway, every fourth ring a fuel ring, then the runway past the last gate.
export function buildWorld(course) {
  const rng = makeRng(course.seed);
  const rings = [];
  for (let i = 0; i < course.rings; i++) {
    const z = 950 + i * course.ringSpacing;
    const sway = Math.sin(i * 1.35 + course.seed) * course.ringSway;
    const x = clamp(riverCentreX(z) + sway + (rng() - 0.5) * 70, -330, 330);
    const y = 118 + Math.sin(i * 0.9 + 0.6) * 46 + rng() * 34;
    rings.push({
      index: i,
      x,
      y,
      z,
      radius: FLIGHT.ringRadius,
      kind: i % 4 === 3 ? 'fuel' : 'mail',
      state: 'waiting', // waiting | next | hit | missed
    });
  }
  const lastRingZ = rings[rings.length - 1].z;
  const world = {
    course,
    rings,
    villageZ: 950 + course.ringSpacing * 2.2,
    runwayZ: lastRingZ + 1850,
    startZ: 0,
  };
  world.courseLength = world.runwayZ + RUNWAY.length;
  // No gate may hide inside a wall: lift each one clear of its terrain.
  for (const ring of rings) {
    ring.y = Math.max(ring.y, terrainHeightAt(world, ring.x, ring.z) + 78);
  }
  return world;
}

// Deterministic scatter: is there a pine at this grid cell, and how tall?
export function pineAtCell(world, cellX, cellZ) {
  const roll = hash2(cellX, cellZ, world.course.seed);
  if (roll > 0.42) return null;
  const x = cellX * 46 + (hash2(cellX, cellZ, 7) - 0.5) * 30;
  const z = cellZ * 46 + (hash2(cellX, cellZ, 11) - 0.5) * 30;
  const height = terrainHeightAt(world, x, z);
  const fromRiver = Math.abs(x - riverCentreX(z));
  if (height < 24 || height > 165 || fromRiver < 95) return null;
  if (isOverRunway(world, x, z)) return null;
  return { x, z, groundY: height, size: 13 + hash2(cellX, cellZ, 13) * 12, tint: roll };
}

// Village houses on the east bench: fixed offsets so the village reads the
// same from every approach.
export function villageHouses(world) {
  const houses = [];
  const baseX = riverCentreX(world.villageZ) + 205;
  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const x = baseX + (col - 1.5) * 52 + (hash2(i, 3, world.course.seed) - 0.5) * 16;
    const z = world.villageZ + (row - 1.5) * 86 + (hash2(i, 5, world.course.seed) - 0.5) * 22;
    houses.push({
      x,
      z,
      groundY: terrainHeightAt(world, x, z),
      width: 22 + hash2(i, 7, world.course.seed) * 10,
      height: 13 + hash2(i, 9, world.course.seed) * 8,
      roof: hash2(i, 11, world.course.seed),
    });
  }
  return houses;
}

// Clouds drift slowly; positions wrap along the course so the sky is never
// empty ahead of the plane.
export function cloudAt(world, slot, planeZ, time) {
  const span = 4200;
  const seedZ = hash2(slot, 21, world.course.seed) * span;
  let z = planeZ - 300 + ((seedZ + time * 4) % span);
  if (z < planeZ - 300) z += span;
  return {
    x: (hash2(slot, 23, world.course.seed) - 0.5) * 1250,
    y: 255 + hash2(slot, 27, world.course.seed) * 150,
    z,
    size: 90 + hash2(slot, 29, world.course.seed) * 150,
  };
}

// A small flock that crosses the canyon on a slow loop.
export function birdFlock(time) {
  const birds = [];
  const cycle = (time * 14) % 2400;
  for (let i = 0; i < 7; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const rank = Math.ceil(i / 2);
    birds.push({
      x: -560 + cycle + side * rank * 16,
      y: 205 + Math.sin(time * 2 + i) * 4 - rank * 3,
      z: 1500 + rank * 22,
      flap: Math.sin(time * 9 + i * 1.3),
    });
  }
  return birds;
}
