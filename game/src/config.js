// Canyon Courier: shared constants, course definitions and colour palettes.
// One job: describe the game. No behaviour lives here.

export const VIEW = { width: 1280, height: 720, focal: 780 };

export const FLIGHT = {
  minSpeed: 0,          // metres per second
  maxSpeed: 96,
  stallSpeed: 27,       // below this the wing lets go
  cruiseSpeed: 52,
  maxBank: 1.0,         // radians, about 57 degrees
  maxPitch: 0.44,       // radians, about 25 degrees
  canyonHalfWidth: 540, // lateral limit before the walls push back
  ringRadius: 34,       // metres
  startAltitude: 150,
};

export const COURSES = [
  {
    id: 'dawn-run',
    name: 'DAWN RUN',
    tagline: 'First light, wide rings, a gentle river road home.',
    rings: 8,
    ringSpacing: 720,
    ringSway: 150,
    wind: 0,
    fuel: 100,
    parTime: 165,
    seed: 1907,
    palette: {
      skyTop: '#2b4a7a', skyMid: '#7fa6c9', skyLow: '#f6c177', horizon: '#f9d9a8',
      sun: '#fff3c4', sunGlow: 'rgba(255,196,110,0.55)',
      rockHigh: '#a8583c', rockMid: '#c47a4a', rockLow: '#d9a05f',
      scrub: '#7d8f4e', forest: '#3f6b3a', sand: '#e3c188',
      river: '#3f8fb5', riverLight: '#8fd0e8', haze: '#f2cf9e',
      cloud: 'rgba(255,244,226,0.88)', mesa: '#8a563f', mesaFar: '#b98a68',
      night: false,
    },
  },
  {
    id: 'canyon-sprint',
    name: 'CANYON SPRINT',
    tagline: 'Midday heat, tight gates, crosswind off the mesas.',
    rings: 11,
    ringSpacing: 620,
    ringSway: 230,
    wind: 7,
    fuel: 82,
    parTime: 185,
    seed: 4413,
    palette: {
      skyTop: '#1f6fb8', skyMid: '#5fb2e0', skyLow: '#cfeef7', horizon: '#e8f6ef',
      sun: '#ffffff', sunGlow: 'rgba(255,255,220,0.5)',
      rockHigh: '#9c4a30', rockMid: '#bd6a3e', rockLow: '#d99a58',
      scrub: '#8a9a4c', forest: '#2f6636', sand: '#ecc98f',
      river: '#1f7fae', riverLight: '#7fd4ea', haze: '#cfe8ee',
      cloud: 'rgba(255,255,255,0.92)', mesa: '#7e4a33', mesaFar: '#a87a5c',
      night: false,
    },
  },
  {
    id: 'night-mail',
    name: 'NIGHT MAIL',
    tagline: 'Moonlight run. Lit rings, lit windows, lit instruments.',
    rings: 10,
    ringSpacing: 680,
    ringSway: 200,
    wind: 3,
    fuel: 92,
    parTime: 185,
    seed: 9021,
    palette: {
      skyTop: '#060d24', skyMid: '#12264d', skyLow: '#2c4a73', horizon: '#47648c',
      sun: '#f4f7ff', sunGlow: 'rgba(190,214,255,0.4)',
      rockHigh: '#3c3448', rockMid: '#55445a', rockLow: '#6f5a63',
      scrub: '#2c4438', forest: '#17301f', sand: '#6d6258',
      river: '#1d4e6e', riverLight: '#5f9fc4', haze: '#33496b',
      cloud: 'rgba(160,180,215,0.5)', mesa: '#241f33', mesaFar: '#3a3350',
      night: true,
    },
  },
];

export const HUD = {
  ink: '#eaf6ff',
  dim: 'rgba(190,220,245,0.75)',
  panel: 'rgba(6,18,32,0.78)',
  panelEdge: 'rgba(140,210,255,0.45)',
  accent: '#ffd34d',
  good: '#5df08a',
  warn: '#ffb02e',
  bad: '#ff5a4e',
  cyan: '#54d8ff',
};

export const KEYS_HELP = [
  ['Arrows / WASD', 'pitch and bank'],
  ['Shift / Ctrl', 'throttle up / down'],
  ['Space', 'air brake'],
  ['Mouse hold', 'steer by dragging'],
  ['P', 'pause'],
  ['R', 'restart course'],
  ['M', 'mute sound'],
  ['1 / 2 / 3', 'pick course on title'],
];
