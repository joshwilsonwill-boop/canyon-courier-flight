// Deterministic screenshot scenes for ?shot=1..4. Each scene parks the
// plane at a fixed spot with fixed attitude, score and particles, so the
// captured frame is the real game rendering a composed moment:
//   1 cover: banking through the gold gate over the dawn canyon
//   2 low over the river past the village, next gate ahead
//   3 final approach: runway, approach lights and glide slope
//   4 title screen over the scenic canyon with course select

import { riverCentreX } from './world.js';

function seedExhaust(state, count) {
  const { plane } = state;
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: plane.x + (i % 3 - 1) * 2.2,
      y: plane.y - 1.5 - i * 0.24,
      z: plane.z - 8 - i * 7,
      born: state.time - i * 0.045,
      life: 0.85,
      size: 1.5,
      alpha: 0.32,
      colour: 'rgba(240,244,248,ALPHA)',
    });
  }
}

function markGatesBefore(state, index) {
  state.world.rings.forEach((ring, i) => {
    ring.state = i < index ? 'hit' : i === index ? 'next' : 'waiting';
  });
  state.mission.nextRing = index;
  state.mission.ringsHit = index;
}

export function setupShot(state, shotNumber, startCourse, renderFrame) {
  if (shotNumber === 4) {
    // Title over a scenic dawn backdrop, plane cruising toward gate one.
    startCourse(0, 'title');
    const { plane } = state;
    plane.z = 330;
    plane.x = riverCentreX(plane.z) - 30;
    plane.y = 196;
    plane.bank = -0.42;
    plane.pitch = 0.05;
    plane.speed = 54;
    plane.throttle = 0.78;
    state.time = 12.4;
    seedExhaust(state, 12);
    renderFrame();
    window.__shotReady = true;
    return true;
  }

  if (shotNumber === 1) {
    // Cover: hard bank, gold gate dead ahead, river and walls below.
    startCourse(0, 'flying');
    const gate = state.world.rings[2];
    const { plane, mission } = state;
    plane.z = gate.z - 255;
    plane.x = gate.x - 88;
    plane.y = gate.y + 10;
    plane.vx = 21;
    plane.vy = 4;
    plane.bank = 0.54;
    plane.pitch = 0.09;
    plane.heading = 18;
    plane.speed = 61;
    plane.throttle = 0.86;
    plane.fuel = 74;
    plane.hull = 96;
    markGatesBefore(state, 2);
    mission.score = 1450;
    mission.combo = 3;
    mission.bestCombo = 3;
    mission.time = 38;
    mission.message = 'DEAD CENTRE +350';
    mission.messageUntil = 41;
    state.time = 38;
    seedExhaust(state, 16);
    renderFrame();
    window.__shotReady = true;
    return true;
  }

  if (shotNumber === 2) {
    // Low river run past the village at midday, mesas behind, gate ahead.
    startCourse(1, 'flying');
    const { plane, mission, world } = state;
    plane.z = world.villageZ - 560;
    plane.x = riverCentreX(plane.z) + 26;
    plane.y = 92;
    plane.vx = -7;
    plane.vy = -1;
    plane.bank = -0.28;
    plane.pitch = -0.02;
    plane.heading = -6;
    plane.speed = 57;
    plane.throttle = 0.74;
    plane.fuel = 58;
    plane.hull = 88;
    markGatesBefore(state, 3);
    // Nudge the live gate into the composed frame ahead of the village.
    const gate = world.rings[3];
    gate.x = plane.x + 96;
    gate.y = 132;
    gate.z = plane.z + 470;
    // Flown gates belong behind the plane in this composed frame.
    world.rings.forEach((ring, i) => { if (i < 3) ring.z = plane.z - 600 - i * 200; });
    mission.score = 2100;
    mission.combo = 2;
    mission.bestCombo = 4;
    mission.time = 57;
    state.time = 57;
    seedExhaust(state, 14);
    renderFrame();
    window.__shotReady = true;
    return true;
  }

  if (shotNumber === 3) {
    // Final approach at night: lit strip, approach lights, glide diamond.
    startCourse(2, 'flying');
    const { plane, mission, world } = state;
    world.rings.forEach((ring) => { ring.state = 'hit'; });
    mission.nextRing = world.rings.length;
    mission.ringsHit = world.rings.length - 1;
    mission.phase = 'landing';
    mission.score = 3400;
    mission.combo = 0;
    mission.bestCombo = 5;
    mission.time = 131;
    mission.message = 'ALL GATES FLOWN - LAND ON THE STRIP AHEAD';
    mission.messageUntil = 135;
    plane.z = world.runwayZ - 305;
    plane.x = -48;
    plane.y = 43;
    plane.vx = -2;
    plane.vy = -3.4;
    plane.bank = 0.2;
    plane.pitch = -0.07;
    plane.heading = 9;
    plane.speed = 43;
    plane.throttle = 0.38;
    plane.fuel = 31;
    plane.hull = 92;
    state.time = 131;
    seedExhaust(state, 10);
    renderFrame();
    window.__shotReady = true;
    return true;
  }

  return false;
}
