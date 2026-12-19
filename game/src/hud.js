// Instruments and screens: compass tape, speed and altitude tapes, attitude
// ball, throttle / fuel / hull bars, objective guide, warnings, and the
// title, pause and mission-complete overlays. Big numerals, high contrast,
// readable at thumbnail size.

import { COURSES, HUD, KEYS_HELP, VIEW } from './config.js';
import { glideDeviation, objective } from './flight.js';
import { clamp, deg, formatClock, formatHeading } from './random.js';
import { makeCamera, project } from './render.js';

const W = VIEW.width;
const H = VIEW.height;

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = HUD.panel;
  ctx.fill();
  ctx.strokeStyle = HUD.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, colour = HUD.dim, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function drawHud(ctx, state) {
  drawCompassTape(ctx, state);
  drawSpeedTape(ctx, state);
  drawAltitudeTape(ctx, state);
  drawAttitudeBall(ctx, state);
  drawEngineBars(ctx, state);
  drawMissionStrip(ctx, state);
  drawObjectiveGuide(ctx, state);
  drawWarnings(ctx, state);
  if (state.mission.phase === 'landing') drawGlideSlope(ctx, state);
}

function drawCompassTape(ctx, state) {
  const heading = 360 + state.plane.heading; // north is up the canyon
  const cx = W / 2;
  const y = 16;
  panel(ctx, cx - 210, y, 420, 46);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 202, y + 4, 404, 38);
  ctx.clip();
  const pxPerDeg = 4.4;
  for (let d = -70; d <= 70; d += 5) {
    const value = Math.round(heading / 5) * 5 + d;
    const x = cx + (value - heading) * pxPerDeg;
    const wrapped = ((value % 360) + 360) % 360;
    const major = wrapped % 30 === 0;
    ctx.strokeStyle = major ? HUD.ink : HUD.dim;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y + 34);
    ctx.lineTo(x, y + (major ? 22 : 28));
    ctx.stroke();
    if (major) {
      const names = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15', 180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' };
      label(ctx, names[wrapped] ?? '', x, y + 13, 14, wrapped === 0 ? HUD.accent : HUD.ink, 'center', 700);
    }
  }
  ctx.restore();
  // Centre lubber line and digital heading.
  ctx.fillStyle = HUD.accent;
  ctx.beginPath();
  ctx.moveTo(cx - 8, y + 2);
  ctx.lineTo(cx + 8, y + 2);
  ctx.lineTo(cx, y + 14);
  ctx.closePath();
  ctx.fill();
  label(ctx, `HDG ${formatHeading(heading)}`, cx, y + 62, 17, HUD.ink, 'center', 800);
}

// Vertical tape shared by airspeed (knots) and altitude (feet).
function drawTape(ctx, x, title, value, unit, step, colour, dangerBelow = null) {
  const y = 150;
  const h = 300;
  const w = 104;
  panel(ctx, x, y, w, h);
  label(ctx, title, x + w / 2, y + 20, 13, HUD.dim, 'center', 700);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 4, y + 34, w - 8, h - 104);
  ctx.clip();
  const pxPerUnit = (h - 120) / (step * 6);
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const tickValue = base + i * step;
    if (tickValue < 0) continue;
    const ty = y + h / 2 - 16 - (tickValue - value) * pxPerUnit;
    ctx.strokeStyle = dangerBelow !== null && tickValue < dangerBelow ? HUD.bad : HUD.dim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 12, ty);
    ctx.lineTo(x + 30, ty);
    ctx.stroke();
    label(ctx, String(tickValue), x + w - 12, ty, 15, HUD.ink, 'right', 600);
  }
  ctx.restore();
  // Current value box, lit.
  const cy = y + h / 2 - 16;
  ctx.beginPath();
  ctx.roundRect(x + 8, cy - 21, w - 16, 42, 8);
  ctx.fillStyle = 'rgba(8,30,52,0.92)';
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2;
  ctx.stroke();
  label(ctx, String(Math.round(value)), x + w / 2, cy - 2, 30, colour, 'center', 800);
  label(ctx, unit, x + w / 2, y + h - 34, 12, HUD.dim, 'center', 700);
}

function drawSpeedTape(ctx, state) {
  const knots = state.plane.speed * 1.944;
  const colour = state.plane.stalled ? HUD.bad : knots < 68 ? HUD.warn : HUD.cyan;
  drawTape(ctx, 22, 'AIRSPEED', knots, 'KNOTS', 20, colour, 55);
}

function drawAltitudeTape(ctx, state) {
  const feet = state.plane.y * 3.281;
  drawTape(ctx, W - 126, 'ALTITUDE', feet, 'FEET', 100, HUD.good);
  const vs = Math.round(state.plane.vy * 3.281 * 60);
  label(ctx, `VS ${vs > 0 ? '+' : ''}${vs}`, W - 74, 486, 16, vs < -700 ? HUD.warn : HUD.ink, 'center', 700);
  label(ctx, 'FT/MIN', W - 74, 506, 11, HUD.dim, 'center', 600);
}

// Artificial horizon with pitch ladder and bank pointer.
function drawAttitudeBall(ctx, state) {
  const cx = 196;
  const cy = H - 122;
  const r = 74;
  panel(ctx, cx - r - 14, cy - r - 14, (r + 14) * 2, (r + 14) * 2, 16);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.plane.bank);
  const pitchPx = deg(state.plane.pitch) * 2.6;
  ctx.fillStyle = '#2f7fc4';
  ctx.fillRect(-r - 30, -r - 60 + pitchPx, (r + 30) * 2, r + 60);
  ctx.fillStyle = '#8a5a34';
  ctx.fillRect(-r - 30, pitchPx, (r + 30) * 2, r + 60);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-r - 30, pitchPx);
  ctx.lineTo(r + 30, pitchPx);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.6;
  for (const ladder of [-20, -10, 10, 20]) {
    const ly = pitchPx - ladder * 2.6;
    const half = Math.abs(ladder) === 10 ? 20 : 13;
    ctx.beginPath();
    ctx.moveTo(-half, ly);
    ctx.lineTo(half, ly);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol and bank scale.
  ctx.strokeStyle = HUD.accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 38, cy);
  ctx.lineTo(cx - 12, cy);
  ctx.lineTo(cx, cy + 8);
  ctx.lineTo(cx + 12, cy);
  ctx.lineTo(cx + 38, cy);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = HUD.accent;
  ctx.fill();
  for (const mark of [-45, -30, -15, 0, 15, 30, 45]) {
    const a = (mark * Math.PI) / 180 - Math.PI / 2;
    ctx.strokeStyle = HUD.dim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
    ctx.lineTo(cx + Math.cos(a) * (r - (mark === 0 ? 13 : 8)), cy + Math.sin(a) * (r - (mark === 0 ? 13 : 8)));
    ctx.stroke();
  }
  label(ctx, 'ATTITUDE', cx, cy + r + 26, 11, HUD.dim, 'center', 700);
}

// Throttle, fuel and hull as lit bars bottom right.
function drawEngineBars(ctx, state) {
  const x = W - 316;
  const y = H - 168;
  panel(ctx, x, y, 294, 146);
  const rows = [
    { name: 'THROTTLE', value: state.plane.throttle, text: `${Math.round(state.plane.throttle * 100)}%`, colour: HUD.cyan },
    { name: 'FUEL', value: state.plane.fuel / 100, text: `${Math.round(state.plane.fuel)}`, colour: state.plane.fuel < 22 ? HUD.bad : HUD.accent },
    { name: 'HULL', value: state.plane.hull / 100, text: `${Math.round(state.plane.hull)}`, colour: state.plane.hull < 35 ? HUD.bad : HUD.good },
  ];
  rows.forEach((row, i) => {
    const ry = y + 30 + i * 42;
    label(ctx, row.name, x + 16, ry, 13, HUD.dim, 'left', 700);
    label(ctx, row.text, x + 278, ry, 17, row.colour, 'right', 800);
    ctx.beginPath();
    ctx.roundRect(x + 16, ry + 11, 262, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + 16, ry + 11, Math.max(8, 262 * clamp(row.value, 0, 1)), 12, 6);
    ctx.fillStyle = row.colour;
    ctx.fill();
  });
}

// Score, gates, combo and clock across the top left.
function drawMissionStrip(ctx, state) {
  const { mission, world } = state;
  panel(ctx, 22, 16, 330, 92);
  label(ctx, 'SCORE', 40, 38, 12, HUD.dim, 'left', 700);
  label(ctx, String(mission.score), 40, 68, 34, HUD.ink, 'left', 800);
  label(ctx, 'GATES', 176, 38, 12, HUD.dim, 'left', 700);
  label(ctx, `${mission.ringsHit}/${world.rings.length}`, 176, 68, 30, HUD.accent, 'left', 800);
  label(ctx, 'TIME', 262, 38, 12, HUD.dim, 'left', 700);
  label(ctx, formatClock(mission.time), 262, 68, 30, HUD.ink, 'left', 800);
  if (mission.combo >= 2) {
    label(ctx, `COMBO x${mission.combo}`, 40, 126, 19, HUD.good, 'left', 800);
  }
  label(ctx, state.course.name, W - 22, 34, 15, HUD.dim, 'right', 700);
  label(ctx, mission.phase === 'landing' ? 'LANDING' : 'DELIVERY RUN', W - 22, 58, 15, HUD.accent, 'right', 800);
}

// Arrow and distance to the next gate or the runway. The arrow orbits the
// screen centre pointing at the objective, clamped on screen when far off.
function drawObjectiveGuide(ctx, state) {
  const target = objective(state);
  const camera = makeCamera(state);
  const p = project(camera, target.x, target.y, target.z);
  const distance = Math.max(0, Math.round(target.z - state.plane.z));
  const cx = W / 2;
  const cy = H * 0.44;
  let angle;
  let onScreen = false;
  if (p && p.x > 60 && p.x < W - 60 && p.y > 90 && p.y < H - 90) {
    angle = Math.atan2(p.y - cy, p.x - cx);
    onScreen = true;
  } else {
    const dx = target.x - state.plane.x;
    const dy = target.y - state.plane.y;
    angle = Math.atan2(-dy * 0.7, dx);
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) angle = -Math.PI / 2;
  }
  const orbit = 118;
  const ax = cx + Math.cos(angle) * orbit;
  const ay = cy + Math.sin(angle) * orbit * 0.72;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = HUD.accent;
  ctx.shadowColor = 'rgba(255,211,77,0.8)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const textY = H - 36;
  panel(ctx, cx - 118, textY - 19, 236, 38, 19);
  label(ctx, `${target.label}  ${distance} m`, cx, textY, 21, HUD.ink, 'center', 800);
  if (state.mission.message && state.mission.time < state.mission.messageUntil) {
    label(ctx, state.mission.message, cx, 118, 24, HUD.accent, 'center', 800);
  }
}

function drawWarnings(ctx, state) {
  const cx = W / 2;
  const flash = Math.sin(state.time * 9) > -0.2;
  if (state.plane.stalled && flash) {
    panel(ctx, cx - 130, 146, 260, 44);
    label(ctx, 'STALL - NOSE DOWN', cx, 168, 22, HUD.bad, 'center', 800);
  } else if (state.plane.fuel <= 0) {
    label(ctx, 'ENGINE OUT - GLIDING', cx, 168, 20, HUD.warn, 'center', 800);
  } else if (state.plane.fuel < 22 && flash) {
    label(ctx, 'LOW FUEL - FIND A GREEN GATE', cx, 168, 19, HUD.warn, 'center', 800);
  }
  if (state.plane.hull < 35) {
    label(ctx, 'HULL CRITICAL', cx, 196, 18, HUD.bad, 'center', 800);
  }
}

// Glide slope diamond for the final approach.
function drawGlideSlope(ctx, state) {
  const dev = clamp(glideDeviation(state), -70, 70);
  const x = W / 2 + 252;
  const y = H * 0.44;
  panel(ctx, x - 34, y - 108, 68, 216);
  label(ctx, 'GLIDE', x, y - 88, 12, HUD.dim, 'center', 700);
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(x, y + i * 36, 4, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? HUD.good : HUD.dim;
    ctx.fill();
  }
  const dy = clamp(-dev * 1.15, -84, 84);
  ctx.save();
  ctx.translate(x, y + dy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = Math.abs(dev) < 12 ? HUD.good : HUD.accent;
  ctx.fillRect(-10, -10, 20, 20);
  ctx.restore();
  label(ctx, dev > 12 ? 'HIGH' : dev < -12 ? 'LOW' : 'ON SLOPE', x, y + 88, 13, Math.abs(dev) < 12 ? HUD.good : HUD.warn, 'center', 800);
}

export function drawTitleScreen(ctx, state) {
  // The scenic world is already rendered behind this overlay.
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(4,14,28,0.42)');
  shade.addColorStop(0.55, 'rgba(4,14,28,0.08)');
  shade.addColorStop(1, 'rgba(4,14,28,0.66)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  label(ctx, 'CANYON COURIER', W / 2, 96, 76, '#ffffff', 'center', 900);
  label(ctx, 'Fly the mail through the gates. Land it on the strip.', W / 2, 146, 23, HUD.accent, 'center', 700);

  // Course cards.
  COURSES.forEach((course, i) => {
    const x = 150 + i * 340;
    const y = 196;
    const selected = state.courseIndex === i;
    ctx.beginPath();
    ctx.roundRect(x, y, 300, 148, 16);
    ctx.fillStyle = selected ? 'rgba(10,38,64,0.88)' : 'rgba(6,18,32,0.66)';
    ctx.fill();
    ctx.strokeStyle = selected ? HUD.accent : HUD.panelEdge;
    ctx.lineWidth = selected ? 3.4 : 1.6;
    ctx.stroke();
    label(ctx, `${i + 1}  ${course.name}`, x + 150, y + 34, 24, selected ? HUD.accent : HUD.ink, 'center', 800);
    wrapLabel(ctx, course.tagline, x + 150, y + 70, 256, 16, HUD.dim);
    label(ctx, `${course.rings} gates - par ${formatClock(course.parTime)}${course.wind ? ' - crosswind' : ''}`, x + 150, y + 122, 15, HUD.cyan, 'center', 700);
  });

  // Controls panel and the start prompt.
  ctx.beginPath();
  ctx.roundRect(330, 386, 620, 196, 16);
  ctx.fillStyle = 'rgba(6,18,32,0.86)';
  ctx.fill();
  ctx.strokeStyle = HUD.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  label(ctx, 'CONTROLS', W / 2, 414, 17, HUD.accent, 'center', 800);
  KEYS_HELP.forEach(([key, action], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 360 + col * 292;
    const y = 448 + row * 32;
    label(ctx, key, x, y, 16, HUD.ink, 'left', 700);
    label(ctx, action, x + 132, y, 15, HUD.dim, 'left', 600);
  });
  const pulse = 0.72 + 0.28 * Math.sin(state.time * 4);
  ctx.globalAlpha = pulse;
  label(ctx, 'PRESS ENTER OR CLICK TO FLY', W / 2, 634, 27, '#ffffff', 'center', 900);
  ctx.globalAlpha = 1;
  label(ctx, 'Green gates refill fuel. Centre hits and combos pay more. Slow and steep stalls.', W / 2, 672, 16, HUD.dim, 'center', 600);
}

function wrapLabel(ctx, text, cx, y, maxWidth, size, colour) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  lines.forEach((entry, i) => label(ctx, entry, cx, y + i * (size + 5), size, colour, 'center', 600));
}

export function drawPauseScreen(ctx, state) {
  ctx.fillStyle = 'rgba(4,12,24,0.58)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 240, 236, 480, 220, 18);
  label(ctx, 'PAUSED', W / 2, 292, 44, '#ffffff', 'center', 900);
  label(ctx, 'P to resume - R to restart - M to mute', W / 2, 348, 19, HUD.dim, 'center', 600);
  label(ctx, `${state.course.name} - score ${state.mission.score}`, W / 2, 392, 19, HUD.accent, 'center', 700);
}

export function drawEndScreen(ctx, state) {
  const { mission, world, plane } = state;
  ctx.fillStyle = 'rgba(4,12,24,0.5)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 330, 118, 660, 470, 20);
  const won = mission.outcome === 'landed';
  label(ctx, won ? 'MAIL DELIVERED' : mission.outcome === 'rough' ? 'DOWN IN ONE PIECE' : 'SORTIE LOST', W / 2, 172, 46, won ? HUD.good : HUD.bad, 'center', 900);
  label(ctx, mission.touchdown, W / 2, 218, 23, HUD.accent, 'center', 800);

  // Grade badge.
  ctx.beginPath();
  ctx.arc(W / 2, 302, 52, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,211,77,0.14)';
  ctx.fill();
  ctx.strokeStyle = HUD.accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  label(ctx, mission.grade || '-', W / 2, 304, 58, HUD.accent, 'center', 900);

  const rows = [
    ['Score', String(mission.score)],
    ['Gates flown', `${mission.ringsHit} of ${world.rings.length}`],
    ['Best combo', `x${Math.max(1, mission.bestCombo)}`],
    ['Time', `${formatClock(mission.time)}  (par ${formatClock(state.course.parTime)})`],
    ['Hull left', `${Math.round(plane.hull)}%`],
    ['Fuel left', `${Math.round(plane.fuel)}%`],
  ];
  rows.forEach(([name, value], i) => {
    const y = 392 + i * 30;
    label(ctx, name, W / 2 - 220, y, 18, HUD.dim, 'left', 600);
    label(ctx, value, W / 2 + 220, y, 19, HUD.ink, 'right', 800);
  });
  label(ctx, 'ENTER or R to fly again - 1 / 2 / 3 picks a course', W / 2, 612, 19, '#ffffff', 'center', 700);
}
