// Canyon Courier entry point: game state, the frame loop, particles and
// the state machine (title, flying, paused, ended). Rendering lives in
// render.js and hud.js, rules in flight.js, the world in world.js.

import { COURSES, VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createMission, createPlane, glideDeviation, stepFlight } from './flight.js';
import { drawEndScreen, drawHud, drawPauseScreen, drawTitleScreen } from './hud.js';
import { createInput } from './input.js';
import { renderScene } from './render.js';
import { setupShot } from './shots.js';
import { buildWorld } from './world.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const audio = createAudio();

const state = {
  mode: 'title', // title | flying | paused | ended
  courseIndex: 0,
  course: COURSES[0],
  world: null,
  plane: null,
  mission: null,
  particles: [],
  burst: null,
  time: 0,
  glideDev: 0,
  endTimer: 0,
};

function startCourse(index, mode = 'flying') {
  state.courseIndex = index;
  state.course = COURSES[index];
  state.world = buildWorld(state.course);
  state.plane = createPlane(state.course);
  state.mission = createMission(state.course);
  state.particles = [];
  state.burst = null;
  state.time = 0;
  state.endTimer = 0;
  state.mode = mode;
  if (state.world.rings[0]) state.world.rings[0].state = 'next';
}

function spawnParticle(particle) {
  state.particles.push(particle);
  if (state.particles.length > 340) state.particles.splice(0, state.particles.length - 340);
}

function emitExhaust(dt) {
  const { plane } = state;
  if (plane.fuel <= 0) return;
  const rate = 26 + plane.throttle * 40;
  if (Math.random() < rate * dt) {
    spawnParticle({
      x: plane.x + (Math.random() - 0.5) * 3,
      y: plane.y - 1.6,
      z: plane.z - 9,
      born: state.time,
      life: 0.8,
      size: 1.4,
      alpha: 0.3,
      colour: 'rgba(240,244,248,ALPHA)',
    });
  }
}

function emitGateBurst() {
  if (!state.burst) return;
  const { x, y, z } = state.burst;
  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2;
    spawnParticle({
      x: x + Math.cos(angle) * 30,
      y: y + Math.sin(angle) * 30,
      z: z + (Math.random() - 0.5) * 8,
      born: state.time,
      life: 0.9,
      size: 2.1,
      alpha: 0.85,
      colour: 'rgba(255,211,77,ALPHA)',
    });
  }
  state.burst = null;
}

function emitDust() {
  const { plane } = state;
  for (let i = 0; i < 30; i++) {
    spawnParticle({
      x: plane.x + (Math.random() - 0.5) * 26,
      y: plane.y - 2 + Math.random() * 4,
      z: plane.z + (Math.random() - 0.5) * 30,
      born: state.time,
      life: 1.3,
      size: 3.2,
      alpha: 0.4,
      colour: 'rgba(216,190,150,ALPHA)',
    });
  }
}

function handleEvents(events) {
  for (const event of events) {
    if (event === 'ring') { audio.ring(false); emitGateBurst(); }
    else if (event === 'ring-centre') { audio.ring(true); emitGateBurst(); }
    else if (event === 'fuel-ring') { audio.fuelRing(); emitGateBurst(); }
    else if (event === 'ring-miss') audio.miss();
    else if (event === 'stall-warn') audio.stallWarn();
    else if (event === 'scrape') audio.scrape();
    else if (event === 'bounce') { audio.bounce(); emitDust(); }
    else if (event === 'touchdown') { audio.touchdown(); emitDust(); }
    else if (event === 'crash') { audio.crash(); emitDust(); }
  }
}

function renderFrame() {
  state.glideDev = state.mission && state.mission.phase === 'landing' ? glideDeviation(state) : 0;
  renderScene(ctx, state);
  if (state.mode === 'title') drawTitleScreen(ctx, state);
  else {
    drawHud(ctx, state);
    if (state.mode === 'paused') drawPauseScreen(ctx, state);
    if (state.mode === 'ended') drawEndScreen(ctx, state);
  }
}

const input = createInput(canvas, (action) => {
  audio.ensureStarted();
  if (action === 'start') {
    if (state.mode === 'title' || state.mode === 'ended') {
      startCourse(state.courseIndex, 'flying');
      audio.click();
    }
  } else if (action === 'pointer') {
    if (state.mode === 'title') {
      startCourse(state.courseIndex, 'flying');
      audio.click();
    }
  } else if (action === 'pause') {
    if (state.mode === 'flying') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'flying';
  } else if (action === 'restart') {
    startCourse(state.courseIndex, 'flying');
    audio.click();
  } else if (action === 'mute') {
    audio.toggleMute();
  } else if (action.startsWith('course-')) {
    const index = Number(action.slice(-1));
    if (state.mode === 'title' || state.mode === 'ended') {
      startCourse(index, state.mode === 'ended' ? 'title' : 'title');
      audio.click();
    }
  }
});

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, Math.max(0.001, (timestamp - lastTimestamp) / 1000));
  lastTimestamp = timestamp;

  if (state.mode === 'flying') {
    state.time += dt;
    const events = stepFlight(state, input.readControls(), dt);
    handleEvents(events);
    emitExhaust(dt);
    if (state.mission.outcome) {
      state.endTimer += dt;
      // Let the touchdown or crash read for a beat before the report card.
      if (state.endTimer > 1.15) state.mode = 'ended';
    }
  } else if (state.mode === 'title') {
    // Attract mode: drift down the canyon behind the title.
    state.time += dt;
    state.plane.z += 34 * dt;
    state.plane.bank = Math.sin(state.time * 0.4) * 0.3;
    if (state.plane.z > state.world.rings[1].z) startCourse(state.courseIndex, 'title');
    emitExhaust(dt);
  } else {
    state.time += dt * 0.25;
  }

  state.particles = state.particles.filter((p) => state.time - p.born < p.life);
  audio.update(state.plane, state.mode === 'flying');
  renderFrame();
  requestAnimationFrame(frame);
}

// Boot: title course loaded, or a staged screenshot scene rendered once,
// synchronously, with no animation-frame dependence.
const shotParam = new URLSearchParams(window.location.search).get('shot');
startCourse(0, 'title');
if (shotParam && setupShot(state, Number(shotParam), startCourse, renderFrame)) {
  // Screenshot mode: one deterministic frame, already painted.
} else {
  renderFrame();
  requestAnimationFrame(frame);
}
