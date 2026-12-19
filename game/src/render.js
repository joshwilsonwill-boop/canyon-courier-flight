// Chase-view renderer: sky, mesas, canyon terrain strips, river, pines,
// village, clouds, birds, glowing gates, the runway and the courier plane
// itself, all drawn procedurally on a 2D canvas. No images, no libraries.

import { VIEW } from './config.js';
import { clamp, hash2, lerp, mixColour } from './random.js';
import {
  RUNWAY, birdFlock, cloudAt, pineAtCell, riverCentreX, terrainHeightAt, villageHouses,
} from './world.js';

const W = VIEW.width;
const H = VIEW.height;

// Camera sits behind and above the plane; pitch tilts the horizon.
export function makeCamera(state) {
  const { plane } = state;
  return {
    x: plane.x * 0.84,
    y: plane.y + 15,
    z: plane.z - 52,
    horizonY: H * 0.47 - plane.pitch * 300 + plane.shake * Math.sin(state.time * 47) * 3,
  };
}

// Project a world point. Returns null behind the camera.
export function project(camera, x, y, z) {
  const dz = z - camera.z;
  if (dz < 8) return null;
  const scale = VIEW.focal / dz;
  return {
    x: W / 2 + (x - camera.x) * scale,
    y: camera.horizonY - (y - camera.y) * scale,
    scale,
    dz,
  };
}

export function renderScene(ctx, state) {
  const palette = state.course.palette;
  const camera = makeCamera(state);
  drawSky(ctx, state, palette, camera);
  drawMesas(ctx, state, palette, camera);
  drawTerrain(ctx, state, palette, camera);
  drawRunway(ctx, state, palette, camera);
  drawVillage(ctx, state, palette, camera);
  drawPines(ctx, state, palette, camera);
  drawGates(ctx, state, palette, camera);
  drawCloudsAndBirds(ctx, state, palette, camera);
  drawParticles(ctx, state, camera);
  drawPlane(ctx, state, palette);
  if (palette.night) drawVignette(ctx);
}

function drawSky(ctx, state, palette, camera) {
  const sky = ctx.createLinearGradient(0, 0, 0, camera.horizonY + 190);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(0.55, palette.skyMid);
  sky.addColorStop(0.85, palette.skyLow);
  sky.addColorStop(1, palette.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Sun (or moon) with a soft halo, fixed to the north-east sky.
  const sunX = W * 0.74 - state.plane.x * 0.05;
  const sunY = camera.horizonY - (palette.night ? 215 : 150);
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 240);
  glow.addColorStop(0, palette.sunGlow);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 260, sunY - 260, 520, 520);
  ctx.beginPath();
  ctx.arc(sunX, sunY, palette.night ? 30 : 40, 0, Math.PI * 2);
  ctx.fillStyle = palette.sun;
  ctx.fill();
  if (palette.night) {
    ctx.fillStyle = 'rgba(180,196,220,0.55)';
    for (const [mx, my, mr] of [[-11, -6, 6], [9, 8, 8], [13, -13, 4.5], [-4, 15, 5]]) {
      ctx.beginPath();
      ctx.arc(sunX + mx, sunY + my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stars.
    for (let i = 0; i < 130; i++) {
      const sx = hash2(i, 31) * W;
      const sy = hash2(i, 37) * camera.horizonY * 0.92;
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 1.7 + i));
      ctx.fillStyle = `rgba(230,240,255,${0.75 * twinkle})`;
      ctx.fillRect(sx, sy, hash2(i, 41) > 0.9 ? 2.4 : 1.4, 1.4);
    }
  }
}

// Flat-topped mesas on the horizon, two parallax layers.
function drawMesas(ctx, state, palette, camera) {
  const layers = [
    { colour: palette.mesaFar, base: 96, parallax: 0.012, seed: 51 },
    { colour: palette.mesa, base: 62, parallax: 0.03, seed: 53 },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.colour;
    ctx.beginPath();
    ctx.moveTo(-40, camera.horizonY + 6);
    const shift = (state.plane.z * layer.parallax + state.plane.x * 0.22) % 340;
    for (let i = -1; i < 6; i++) {
      const x0 = i * 340 - shift;
      const top = camera.horizonY - layer.base - hash2(i + Math.floor(state.plane.z * layer.parallax / 340), layer.seed) * 58;
      ctx.lineTo(x0 + 26, top + 34);
      ctx.lineTo(x0 + 66, top);
      ctx.lineTo(x0 + 238, top);
      ctx.lineTo(x0 + 282, top + 40);
      ctx.lineTo(x0 + 340, camera.horizonY + 6);
    }
    ctx.lineTo(W + 40, camera.horizonY + 6);
    ctx.closePath();
    ctx.fill();
  }
}

// Terrain as projected quads, far strips first so near ground overdraws.
// Colour comes from height and distance to the river, hazed with distance.
function drawTerrain(ctx, state, palette, camera) {
  const { world } = state;
  const stripDepth = 36;
  const firstStrip = Math.floor((camera.z + 24) / stripDepth);
  const stripCount = 68;
  const halfSpan = 760;
  const stepX = 42;
  const gridX = Math.floor(camera.x / stepX) * stepX;

  for (let s = stripCount - 1; s >= 0; s--) {
    const z0 = (firstStrip + s) * stripDepth;
    const z1 = z0 + stripDepth;
    const hazeT = clamp((z0 - camera.z) / 2500, 0, 0.82);
    for (let gx = -halfSpan; gx < halfSpan; gx += stepX) {
      const x0 = gridX + gx;
      const x1 = x0 + stepX;
      const corners = [
        project(camera, x0, terrainHeightAt(world, x0, z0), z0),
        project(camera, x1, terrainHeightAt(world, x1, z0), z0),
        project(camera, x1, terrainHeightAt(world, x1, z1), z1),
        project(camera, x0, terrainHeightAt(world, x0, z1), z1),
      ];
      if (corners.some((c) => !c)) continue;
      if (corners.every((c) => c.x < -80 || c.x > W + 80)) continue;
      const midX = x0 + stepX / 2;
      const midZ = z0 + stripDepth / 2;
      const height = terrainHeightAt(world, midX, midZ);
      const fromRiver = Math.abs(midX - riverCentreX(midZ));
      let colour;
      const onPlateau = world.runwayZ > 0 && Math.abs(midX) < 95 &&
        midZ > world.runwayZ - 520 && midZ < world.runwayZ + RUNWAY.length + 340;
      if (onPlateau) colour = palette.scrub;
      else if (fromRiver < 40 && height < 26) {
        // River surface with a moving sparkle band.
        const sparkle = hash2(Math.round(midX / stepX), Math.round(midZ / stripDepth), 61);
        colour = sparkle > 0.72 ? palette.riverLight : palette.river;
      } else if (fromRiver < 86 && height < 34) colour = palette.sand;
      else if (height < 62) colour = palette.scrub;
      else if (height < 118) colour = palette.forest;
      else if (height < 185) colour = palette.rockLow;
      else if (height < 248) colour = palette.rockMid;
      else colour = palette.rockHigh;
      // Checker variation so the ground has texture at speed.
      const checker = (Math.round(x0 / stepX) + Math.round(z0 / stripDepth)) % 2 === 0;
      ctx.fillStyle = mixColour(colour, palette.haze, hazeT + (checker ? 0.05 : 0));
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawRunway(ctx, state, palette, camera) {
  const { world } = state;
  const zNear = world.runwayZ;
  const zFar = world.runwayZ + RUNWAY.length;
  if (zFar < camera.z || zNear - camera.z > 3200) return;
  const y = RUNWAY.elevation + 0.6;
  const quad = (x0, x1, za, zb, fill) => {
    const pts = [
      project(camera, x0, y, za), project(camera, x1, y, za),
      project(camera, x1, y, zb), project(camera, x0, y, zb),
    ];
    if (pts.some((p) => !p)) return;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
  };
  quad(-RUNWAY.halfWidth - 9, RUNWAY.halfWidth + 9, zNear - 26, zFar + 26, palette.night ? '#2c3547' : '#4a4f55');
  quad(-RUNWAY.halfWidth - 4, RUNWAY.halfWidth + 4, zNear, zFar, palette.night ? '#4a5a75' : '#5d646c');
  // Threshold piano keys and centreline dashes.
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    quad(i * 6.4 - 1.7, i * 6.4 + 1.7, zNear + 8, zNear + 62, '#f4f7f2');
  }
  for (let z = zNear + 110; z < zFar - 60; z += 92) {
    quad(-1.1, 1.1, z, z + 46, '#f4f7f2');
  }
  quad(-RUNWAY.halfWidth, -RUNWAY.halfWidth + 1.6, zNear, zFar, '#f4f7f2');
  quad(RUNWAY.halfWidth - 1.6, RUNWAY.halfWidth, zNear, zFar, '#f4f7f2');
  const numberAt = project(camera, 0, y, zNear + 150);
  if (numberAt) {
    ctx.save();
    ctx.translate(numberAt.x, numberAt.y);
    ctx.scale(1, 0.42);
    ctx.font = `800 ${clamp(30 * numberAt.scale, 10, 64)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(244,247,242,0.92)';
    ctx.fillText('09', 0, 0);
    ctx.restore();
  }
  // Edge lights and the approach light trail leading to the threshold.
  const light = (x, ly, z, colour, radius) => {
    const p = project(camera, x, ly, z);
    if (!p) return;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(radius * p.scale, 1.2, 7), 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  };
  for (let z = zNear; z <= zFar; z += 76) {
    light(-RUNWAY.halfWidth - 4, y + 1.4, z, '#ffe9a8', 2.3);
    light(RUNWAY.halfWidth + 4, y + 1.4, z, '#ffe9a8', 2.3);
  }
  for (let i = 1; i <= 9; i++) {
    const z = zNear - i * 62;
    const pulse = 0.55 + 0.45 * Math.sin(state.time * 6 - i * 0.9);
    light(0, RUNWAY.elevation + 2.6, z, `rgba(255,240,190,${pulse})`, 3.0);
    if (i % 3 === 0) {
      light(-13, RUNWAY.elevation + 2.2, z, `rgba(255,240,190,${pulse})`, 1.6);
      light(13, RUNWAY.elevation + 2.2, z, `rgba(255,240,190,${pulse})`, 1.6);
    }
  }
  for (let i = -4; i <= 4; i++) {
    light(i * 6.5, y + 1.6, zNear + 2, '#5df08a', 2.4);
  }
  // PAPI boxes beside the touchdown zone: white when high, red when low.
  const dev = state.glideDev ?? 0;
  for (let i = 0; i < 4; i++) {
    const white = dev > (i - 1.5) * 9;
    light(-RUNWAY.halfWidth - 13 - i * 4.5, y + 2, zNear + 150, white ? '#ffffff' : '#ff4a3d', 1.9);
  }
}

function drawVillage(ctx, state, palette, camera) {
  const houses = villageHouses(state.world)
    .map((house) => ({ house, p: project(camera, house.x, house.groundY, house.z) }))
    .filter((entry) => entry.p && entry.p.dz < 2400)
    .sort((a, b) => b.p.dz - a.p.dz);
  for (const { house, p } of houses) {
    const w = house.width * p.scale;
    const h = house.height * p.scale;
    if (w < 3) continue;
    // Walls, then a pitched roof, then lit windows.
    ctx.fillStyle = palette.night ? '#3a3348' : '#e8dcc4';
    ctx.fillRect(p.x - w / 2, p.y - h, w, h);
    ctx.fillStyle = palette.night ? '#241e30' : '#9c4a34';
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.62, p.y - h);
    ctx.lineTo(p.x, p.y - h - h * 0.55);
    ctx.lineTo(p.x + w * 0.62, p.y - h);
    ctx.closePath();
    ctx.fill();
    const lit = palette.night ? '#ffd98a' : '#7a5a38';
    ctx.fillStyle = lit;
    const cols = Math.max(1, Math.floor(w / 14));
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < 2; r++) {
        if (hash2(c * 7 + r, Math.round(house.x), 71) > 0.45) {
          ctx.fillRect(p.x - w / 2 + 4 + c * (w / cols), p.y - h + 4 + r * h * 0.42, Math.max(1.6, w * 0.11), Math.max(1.6, h * 0.2));
        }
      }
    }
  }
  // Church spire as the village landmark.
  const base = project(camera, villageHouses(state.world)[5].x + 44, 46, state.world.villageZ + 30);
  if (base && base.dz < 2400) {
    const w = 15 * base.scale;
    const h = 44 * base.scale;
    ctx.fillStyle = palette.night ? '#463d58' : '#f2ead6';
    ctx.fillRect(base.x - w / 2, base.y - h, w, h);
    ctx.fillStyle = palette.night ? '#2c2540' : '#6e4a3a';
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.7, base.y - h);
    ctx.lineTo(base.x, base.y - h * 1.55);
    ctx.lineTo(base.x + w * 0.7, base.y - h);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPines(ctx, state, palette, camera) {
  const cell = 46;
  const zStart = Math.floor((camera.z + 60) / cell);
  const rows = 42;
  for (let r = rows - 1; r >= 0; r--) {
    const cellZ = zStart + r;
    for (let cellX = -16; cellX <= 16; cellX++) {
      const pine = pineAtCell(state.world, cellX + Math.round(camera.x / cell), cellZ);
      if (!pine) continue;
      const p = project(camera, pine.x, pine.groundY, pine.z);
      if (!p || p.x < -60 || p.x > W + 60) continue;
      const h = pine.size * p.scale;
      if (h < 3) continue;
      const w = h * 0.42;
      ctx.fillStyle = mixColour(palette.forest, palette.haze, clamp(p.dz / 2600, 0, 0.7));
      for (let tier = 0; tier < 3; tier++) {
        const ty = p.y - h * (0.32 + tier * 0.3);
        const tw = w * (1 - tier * 0.26);
        ctx.beginPath();
        ctx.moveTo(p.x - tw / 2, ty);
        ctx.lineTo(p.x, ty - h * 0.42);
        ctx.lineTo(p.x + tw / 2, ty);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(p.x - Math.max(1, w * 0.05), p.y - h * 0.34, Math.max(2, w * 0.1), h * 0.34);
    }
  }
}

// Delivery gates: the next one burns gold with chevrons and its number,
// later gates are cool cyan, flown gates fade to green or grey.
function drawGates(ctx, state, palette, camera) {
  const rings = [...state.world.rings].sort((a, b) => b.z - a.z);
  for (const ring of rings) {
    const p = project(camera, ring.x, ring.y, ring.z);
    if (!p || p.dz > 3400) continue;
    const radius = ring.radius * p.scale;
    if (radius < 4) continue;
    const isNext = ring.state === 'next';
    const colour =
      ring.state === 'hit' ? 'rgba(93,240,138,0.5)'
      : ring.state === 'missed' ? 'rgba(150,150,160,0.35)'
      : isNext ? (ring.kind === 'fuel' ? '#5df08a' : '#ffd34d')
      : 'rgba(84,216,255,0.75)';
    ctx.save();
    if (isNext) {
      ctx.shadowColor = colour;
      ctx.shadowBlur = 26;
    }
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp(radius * 0.085, 2.5, 15);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = clamp(radius * 0.028, 1, 4);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * 0.93, 0, Math.PI * 2);
    ctx.stroke();
    // Rotating chevrons on the live gate point the way through.
    if (isNext && radius > 26) {
      ctx.fillStyle = colour;
      for (let i = 0; i < 4; i++) {
        const angle = state.time * 1.4 + (i * Math.PI) / 2;
        const cx = p.x + Math.cos(angle) * radius;
        const cy = p.y + Math.sin(angle) * radius;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle + Math.PI / 2);
        const s = clamp(radius * 0.13, 5, 17);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.7, s * 0.6);
        ctx.lineTo(-s * 0.7, s * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.font = `700 ${clamp(radius * 0.34, 13, 44)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(ring.kind === 'fuel' ? 'FUEL' : String(ring.index + 1), p.x, p.y - radius - clamp(radius * 0.22, 10, 30));
    }
    ctx.restore();
  }
}

function drawCloudsAndBirds(ctx, state, palette, camera) {
  for (let slot = 0; slot < 14; slot++) {
    const cloud = cloudAt(state.world, slot, state.plane.z, state.time);
    const p = project(camera, cloud.x, cloud.y, cloud.z);
    if (!p || p.dz < 340) continue;
    const w = cloud.size * p.scale;
    if (w < 24) continue;
    ctx.fillStyle = palette.cloud;
    for (let puff = 0; puff < 5; puff++) {
      const px = p.x + (puff - 2) * w * 0.24;
      const py = p.y + Math.sin(puff * 1.7 + slot) * w * 0.045;
      const pr = w * (0.2 - Math.abs(puff - 2) * 0.028);
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Birds only make sense against a day sky.
  if (!palette.night) {
    ctx.strokeStyle = 'rgba(40,50,70,0.8)';
    ctx.lineWidth = 2;
    for (const bird of birdFlock(state.time)) {
      const p = project(camera, bird.x, bird.y, bird.z + state.plane.z * 0.92);
      if (!p || p.dz > 1600) continue;
      const s = clamp(2.6 * p.scale, 2, 11);
      const lift = bird.flap * s * 0.55;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y + lift);
      ctx.quadraticCurveTo(p.x - s * 0.3, p.y - s * 0.3, p.x, p.y);
      ctx.quadraticCurveTo(p.x + s * 0.3, p.y - s * 0.3, p.x + s, p.y + lift);
      ctx.stroke();
    }
  }
}

// Exhaust puffs, gate burst sparks and touchdown dust share one pool.
function drawParticles(ctx, state, camera) {
  for (const particle of state.particles) {
    const p = project(camera, particle.x, particle.y, particle.z);
    if (!p) continue;
    const age = state.time - particle.born;
    const lifeT = clamp(age / particle.life, 0, 1);
    const radius = clamp(particle.size * (0.5 + lifeT) * p.scale, 0.6, 26);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = particle.colour.replace('ALPHA', String((1 - lifeT) * particle.alpha));
    ctx.fill();
  }
}

// The courier plane from behind and above: broad striped wings with flex,
// fuselage, glass canopy, tail feathers, spinning prop disc, nav lights.
function drawPlane(ctx, state, palette) {
  const { plane } = state;
  const cx = W / 2 + plane.vx * 1.1;
  const cy = H * 0.69 - plane.pitch * 130 + Math.sin(state.time * 2.2) * 2.5;
  const scale = 0.87 - plane.pitch * 0.09;
  const flex = Math.abs(plane.bank) * 16 + Math.sin(state.time * 7) * 1.6;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.92);
  ctx.scale(scale, scale);

  // Soft shadow blob is skipped in the air; the plane carries its own shade.
  const wingY = -6;
  const span = 252;
  const wing = (side) => {
    const tipX = side * span;
    const tipY = wingY - 26 - flex;
    const grad = ctx.createLinearGradient(0, wingY, tipX, tipY);
    grad.addColorStop(0, palette.night ? '#8a93a8' : '#e8edf2');
    grad.addColorStop(1, palette.night ? '#5d657c' : '#c3ccd6');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 26, wingY - 34);
    ctx.quadraticCurveTo(side * 150, wingY - 40 - flex * 0.6, tipX, tipY - 12);
    ctx.quadraticCurveTo(tipX + side * 8, tipY + 8, tipX - side * 16, tipY + 20);
    ctx.quadraticCurveTo(side * 140, wingY + 26, side * 30, wingY + 30);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,44,64,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Courier stripes near each tip.
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.moveTo(side * (span - 58), tipY - 8);
    ctx.lineTo(side * (span - 26), tipY - 11);
    ctx.lineTo(side * (span - 30), tipY + 17);
    ctx.lineTo(side * (span - 60), tipY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath();
    ctx.moveTo(side * (span - 92), tipY - 4);
    ctx.lineTo(side * (span - 68), tipY - 7);
    ctx.lineTo(side * (span - 70), tipY + 15);
    ctx.lineTo(side * (span - 92), tipY + 12);
    ctx.closePath();
    ctx.fill();
    // Aileron hinge line.
    ctx.strokeStyle = 'rgba(30,44,64,0.28)';
    ctx.beginPath();
    ctx.moveTo(side * 90, wingY + 18);
    ctx.quadraticCurveTo(side * 170, wingY + 8 - flex * 0.5, side * (span - 24), tipY + 16);
    ctx.stroke();
  };
  wing(-1);
  wing(1);

  // Fuselage: nose far ahead (small), tail close to camera (broad).
  const bodyGrad = ctx.createLinearGradient(-44, 0, 44, 0);
  bodyGrad.addColorStop(0, palette.night ? '#6d7690' : '#aeb9c6');
  bodyGrad.addColorStop(0.5, palette.night ? '#a7b0c4' : '#f4f7fa');
  bodyGrad.addColorStop(1, palette.night ? '#626b82' : '#9fb0c0');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -196);
  ctx.quadraticCurveTo(30, -150, 36, -70);
  ctx.quadraticCurveTo(42, 10, 34, 92);
  ctx.quadraticCurveTo(26, 138, 0, 146);
  ctx.quadraticCurveTo(-26, 138, -34, 92);
  ctx.quadraticCurveTo(-42, 10, -36, -70);
  ctx.quadraticCurveTo(-30, -150, 0, -196);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,44,64,0.4)';
  ctx.stroke();

  // Orange cheatline down the spine.
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(-7, -188);
  ctx.quadraticCurveTo(0, -196, 7, -188);
  ctx.lineTo(9, 118);
  ctx.quadraticCurveTo(0, 128, -9, 118);
  ctx.closePath();
  ctx.fill();

  // Canopy glass with a dawn reflection streak.
  const glass = ctx.createLinearGradient(0, -132, 0, -38);
  glass.addColorStop(0, palette.night ? '#9fd4ff' : '#bfe6ff');
  glass.addColorStop(0.5, palette.night ? '#2c5a86' : '#4d8fb8');
  glass.addColorStop(1, '#1d3d5c');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -138);
  ctx.quadraticCurveTo(24, -118, 25, -72);
  ctx.quadraticCurveTo(24, -42, 0, -34);
  ctx.quadraticCurveTo(-24, -42, -25, -72);
  ctx.quadraticCurveTo(-24, -118, 0, -138);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,34,52,0.6)';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-13, -122);
  ctx.quadraticCurveTo(-17, -84, -10, -52);
  ctx.stroke();

  // Mail sacks strapped behind the canopy: this is a courier, after all.
  ctx.fillStyle = palette.night ? '#7a6a4a' : '#c9a45c';
  ctx.beginPath();
  ctx.ellipse(-17, 34, 15, 24, 0.24, 0, Math.PI * 2);
  ctx.ellipse(17, 34, 15, 24, -0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,64,30,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Tailplane and fin, close to the camera.
  ctx.fillStyle = palette.night ? '#7c869e' : '#d7dee7';
  ctx.beginPath();
  ctx.moveTo(-104, 128);
  ctx.quadraticCurveTo(0, 108, 104, 128);
  ctx.lineTo(96, 152);
  ctx.quadraticCurveTo(0, 136, -96, 152);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,44,64,0.35)';
  ctx.stroke();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(0, 58);
  ctx.quadraticCurveTo(10, 96, 8, 146);
  ctx.lineTo(-8, 146);
  ctx.quadraticCurveTo(-10, 96, 0, 58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CC-7', 0, 128);

  // Propeller disc at the nose, blurred by throttle.
  const propAlpha = 0.1 + plane.throttle * 0.22;
  ctx.beginPath();
  ctx.ellipse(0, -198, 74, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(30,36,48,${propAlpha})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(240,246,255,${0.25 + plane.throttle * 0.3})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -198, 74, 15, 0, 0, Math.PI * 2);
  ctx.stroke();
  const bladeAngle = state.time * (6 + plane.throttle * 42);
  ctx.strokeStyle = 'rgba(24,30,42,0.65)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 2; i++) {
    const a = bladeAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -66, -198 + Math.sin(a) * -12);
    ctx.lineTo(Math.cos(a) * 66, -198 + Math.sin(a) * 12);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, -198, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#e4572e';
  ctx.fill();

  // Navigation lights: red port, green starboard, white strobe on the tail.
  const blink = Math.sin(state.time * 5.2) > 0.55;
  const navLight = (x, y, colour, on) => {
    if (!on) return;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fillStyle = colour.replace('1)', '0.22)');
    ctx.fill();
  };
  navLight(-span + 4, wingY - 22 - flex, 'rgba(255,70,60,1)', true);
  navLight(span - 4, wingY - 22 - flex, 'rgba(80,255,140,1)', true);
  navLight(0, 150, 'rgba(255,255,255,1)', blink);

  ctx.restore();
}

function drawVignette(ctx) {
  const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  grad.addColorStop(0, 'rgba(0,0,10,0)');
  grad.addColorStop(1, 'rgba(0,0,14,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}
