// Flight model and mission rules: pitch, bank, throttle, stall, fuel, hull,
// ring scoring with combos, and the runway landing judgement.

import { FLIGHT } from './config.js';
import { clamp, lerp } from './random.js';
import { RUNWAY, isOverRunway, terrainHeightAt } from './world.js';

export function createPlane(course) {
  return {
    x: 0,
    y: FLIGHT.startAltitude,
    z: 0,
    vx: 0,
    vy: 0,
    speed: FLIGHT.cruiseSpeed,
    throttle: 0.72,
    bank: 0,
    pitch: 0,
    heading: 0, // degrees, 0 = north up the canyon
    fuel: course.fuel,
    hull: 100,
    stalled: false,
    shake: 0,
  };
}

export function createMission(course) {
  return {
    phase: 'rings', // rings | landing | done
    nextRing: 0,
    ringsHit: 0,
    ringsMissed: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    time: 0,
    message: '',
    messageUntil: 0,
    touchdown: '',
    grade: '',
    outcome: '', // '' | landed | crashed | fuel-out | rough
  };
}

function say(mission, text, now, holdSeconds = 2.4) {
  mission.message = text;
  mission.messageUntil = now + holdSeconds;
}

// Advance the plane one step. input = { pitch, roll, throttleDelta, brake }.
// Returns a list of event names the caller turns into sound and particles.
export function stepFlight(state, input, dt) {
  const { plane, world, mission, course } = state;
  const events = [];
  mission.time += dt;
  const prevZ = plane.z;
  const prevY = plane.y;

  // Controls ease toward the pilot's demand so the plane feels weighted.
  const authority = clamp(plane.speed / 46, 0.35, 1.15);
  plane.bank = lerp(plane.bank, input.roll * FLIGHT.maxBank, 1 - Math.exp(-dt * 3.4));
  plane.pitch = lerp(plane.pitch, input.pitch * FLIGHT.maxPitch, 1 - Math.exp(-dt * 2.8));
  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);

  // Fuel: full throttle drinks, idle sips. Empty tanks mean a glider.
  if (plane.fuel > 0) {
    plane.fuel = Math.max(0, plane.fuel - dt * (0.32 + plane.throttle * 1.05));
    if (plane.fuel === 0) {
      say(mission, 'TANKS DRY - GLIDE HER HOME', mission.time, 3.5);
      events.push('fuel-empty');
    }
  }
  const thrust = plane.fuel > 0 ? plane.throttle * 15.5 : 0;

  // Airspeed: thrust against drag, gravity along the flight path, brake.
  const gravityAlongPath = -Math.sin(plane.pitch) * 11;
  const drag = (plane.speed - 40) * 0.075 + (input.brake ? 9 : 0);
  plane.speed = clamp(plane.speed + (thrust + gravityAlongPath - drag) * dt, 0, FLIGHT.maxSpeed);

  // Stall: slow and nose-high, the wing gives up and the nose drops.
  plane.stalled = plane.speed < FLIGHT.stallSpeed;
  if (plane.stalled) {
    plane.pitch = lerp(plane.pitch, -0.3, 1 - Math.exp(-dt * 1.6));
    plane.shake = Math.min(1, plane.shake + dt * 3);
    if (Math.random() < dt * 1.4) events.push('stall-warn');
  } else {
    plane.shake = Math.max(0, plane.shake - dt * 2.5);
  }

  // Bank turns the plane sideways; crosswind shoves it on sprint courses.
  const turnRate = Math.sin(plane.bank) * plane.speed * 0.95 * authority;
  plane.vx = lerp(plane.vx, turnRate + course.wind, 1 - Math.exp(-dt * 1.5));
  plane.heading = clamp(plane.vx * 0.85, -48, 48);

  const liftSink = plane.stalled ? -13 : 0;
  plane.vy = Math.sin(plane.pitch) * plane.speed * 0.66 + liftSink;
  // Ground effect over the strip: lift fades in the last metres so a
  // well-flown approach settles onto the wheels instead of floating past.
  if (mission.phase === 'landing' && isOverRunway(world, plane.x, plane.z)) {
    const aboveStrip = plane.y - terrainHeightAt(world, plane.x, plane.z);
    if (aboveStrip < 20) plane.vy -= (20 - aboveStrip) * 0.34;
  }
  plane.x += plane.vx * dt;
  plane.y += plane.vy * dt;
  plane.z += Math.max(6, plane.speed * Math.cos(plane.pitch)) * dt;

  // Canyon walls: scrape, spark, lose hull, get pushed back to the middle.
  if (Math.abs(plane.x) > FLIGHT.canyonHalfWidth) {
    plane.x = Math.sign(plane.x) * FLIGHT.canyonHalfWidth;
    plane.vx *= -0.35;
    plane.hull = Math.max(0, plane.hull - 9 * dt * 8);
    plane.shake = 1;
    say(mission, 'WALL SCRAPE - HULL DAMAGE', mission.time, 1.6);
    events.push('scrape');
  }
  plane.y = Math.min(plane.y, 430);

  judgeRings(state, prevZ, prevY, events);
  // Overshooting the whole strip ends the sortie: there is no turning
  // back up a one-way canyon, so the mail goes down in the scrub beyond.
  if (!mission.outcome && mission.phase === 'landing' && plane.z > world.runwayZ + RUNWAY.length + 160) {
    mission.outcome = 'rough';
    mission.touchdown = 'OVERSHOT THE STRIP';
    plane.hull = Math.max(5, plane.hull - 28);
    finishMission(state);
    events.push('touchdown');
  }
  judgeGround(state, events);
  if (plane.hull <= 0 && !mission.outcome) {
    mission.outcome = 'crashed';
    mission.touchdown = 'AIRFRAME GAVE UP';
    events.push('crash');
  }
  return events;
}

function judgeRings(state, prevZ, prevY, events) {
  const { plane, world, mission } = state;
  const ring = world.rings[mission.nextRing];
  if (!ring) {
    if (mission.phase === 'rings') {
      mission.phase = 'landing';
      say(mission, 'ALL GATES FLOWN - LAND ON THE STRIP AHEAD', mission.time, 4);
      events.push('landing-phase');
    }
    return;
  }
  ring.state = 'next';
  if (prevZ < ring.z && plane.z >= ring.z) {
    // Where the flight path crossed the ring plane.
    const t = (ring.z - prevZ) / Math.max(1, plane.z - prevZ);
    const crossX = plane.x; // lateral drift within one step is tiny
    const crossY = prevY + (plane.y - prevY) * t;
    const offset = Math.hypot(crossX - ring.x, crossY - ring.y);
    if (offset <= ring.radius) {
      ring.state = 'hit';
      mission.ringsHit += 1;
      mission.combo += 1;
      mission.bestCombo = Math.max(mission.bestCombo, mission.combo);
      const centred = offset <= ring.radius * 0.36;
      const points = (centred ? 300 : 150) + (mission.combo - 1) * 50;
      mission.score += points;
      if (ring.kind === 'fuel') {
        plane.fuel = Math.min(100, plane.fuel + 46);
        say(mission, `FUEL GATE +${points} - TANKS TOPPED UP`, mission.time);
        events.push('fuel-ring');
      } else {
        say(mission, centred ? `DEAD CENTRE +${points}` : `GATE ${ring.index + 1} CLEAN +${points}`, mission.time);
        events.push(centred ? 'ring-centre' : 'ring');
      }
      state.burst = { x: ring.x, y: ring.y, z: ring.z, at: mission.time };
    } else {
      ring.state = 'missed';
      mission.ringsMissed += 1;
      mission.combo = 0;
      say(mission, `GATE ${ring.index + 1} MISSED - COMBO LOST`, mission.time);
      events.push('ring-miss');
    }
    mission.nextRing += 1;
  }
}

function judgeGround(state, events) {
  const { plane, world, mission } = state;
  if (mission.outcome) return;
  const ground = terrainHeightAt(world, plane.x, plane.z);
  if (plane.y > ground + 3.2) return;
  plane.y = ground + 3.2;

  const onStrip = isOverRunway(world, plane.x, plane.z);
  const sink = -plane.vy;
  const gentle = sink < 5.5 && Math.abs(plane.bank) < 0.38;

  if (onStrip && mission.phase === 'landing' && gentle && plane.speed < 62) {
    mission.outcome = 'landed';
    if (sink < 1.8 && plane.speed < 46) {
      mission.touchdown = 'SMOOTH TOUCHDOWN';
      mission.score += 600;
    } else if (sink < 3.6) {
      mission.touchdown = 'FIRM TOUCHDOWN';
      mission.score += 350;
    } else {
      mission.touchdown = 'HARD ARRIVAL - GEAR BENT';
      mission.score += 150;
      plane.hull = Math.max(5, plane.hull - 24);
    }
    finishMission(state);
    events.push('touchdown');
    return;
  }
  if (onStrip && plane.speed >= 62) {
    // Too hot to stop: bounce, bleed speed, hull complains, go around.
    plane.y = ground + 16;
    plane.pitch = 0.16;
    plane.speed *= 0.82;
    plane.hull = Math.max(0, plane.hull - 14);
    say(mission, 'TOO FAST - BOUNCED, GO AROUND', mission.time, 2.6);
    events.push('bounce');
    return;
  }
  if (!onStrip && gentle && plane.speed < 38 && ground < 60) {
    mission.outcome = 'rough';
    mission.touchdown = 'ROUGH FIELD LANDING';
    plane.hull = Math.max(5, plane.hull - 32);
    finishMission(state);
    events.push('touchdown');
    return;
  }
  mission.outcome = plane.fuel <= 0 ? 'fuel-out' : 'crashed';
  mission.touchdown = onStrip ? 'CRASHED ON THE STRIP' : 'CRASHED IN THE CANYON';
  plane.hull = 0;
  finishMission(state);
  events.push('crash');
}

// Grade the sortie once it ends: rings, combo, time against par, hull left.
export function finishMission(state) {
  const { plane, mission, course, world } = state;
  if (mission.phase === 'done') return;
  mission.phase = 'done';
  const timeBonus = Math.max(0, Math.round((course.parTime - mission.time) * 6));
  if (mission.outcome === 'landed') mission.score += timeBonus + Math.round(plane.hull * 3);
  const total = world.rings.length;
  const ringShare = mission.ringsHit / total;
  if (mission.outcome !== 'landed') mission.grade = mission.outcome === 'rough' ? 'D' : 'F';
  else if (ringShare === 1 && mission.time <= course.parTime) mission.grade = 'S';
  else if (ringShare >= 0.8) mission.grade = 'A';
  else if (ringShare >= 0.55) mission.grade = 'B';
  else mission.grade = 'C';
}

// Glide-slope deviation for the landing HUD: positive means too high.
export function glideDeviation(state) {
  const { plane, world } = state;
  const distance = Math.max(0, world.runwayZ - plane.z);
  const idealAltitude = RUNWAY.elevation + distance * 0.062;
  return plane.y - idealAltitude;
}

// Distance and bearing to the current objective, for the guide arrow.
export function objective(state) {
  const { plane, world, mission } = state;
  if (mission.phase === 'landing') {
    return { x: 0, y: RUNWAY.elevation + 24, z: world.runwayZ, label: 'RUNWAY' };
  }
  const ring = world.rings[mission.nextRing];
  if (!ring) return { x: 0, y: RUNWAY.elevation + 24, z: world.runwayZ, label: 'RUNWAY' };
  return { x: ring.x, y: ring.y, z: ring.z, label: ring.kind === 'fuel' ? 'FUEL GATE' : `GATE ${ring.index + 1}` };
}
