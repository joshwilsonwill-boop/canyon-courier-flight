// Keyboard and mouse input. Arrows or WASD pitch and bank, Shift and Ctrl
// work the throttle, Space is the air brake, holding the mouse steers.
// Discrete actions (pause, restart, mute, course pick, start) go to a
// callback so the state machine stays in main.js.

export function createInput(canvas, onAction) {
  const keys = new Set();
  const mouse = { held: false, startX: 0, startY: 0, dx: 0, dy: 0 };

  const GAME_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
  ]);

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Enter') onAction('start');
    else if (event.code === 'KeyP' || event.code === 'Escape') onAction('pause');
    else if (event.code === 'KeyR') onAction('restart');
    else if (event.code === 'KeyM') onAction('mute');
    else if (event.code === 'Digit1') onAction('course-0');
    else if (event.code === 'Digit2') onAction('course-1');
    else if (event.code === 'Digit3') onAction('course-2');
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    mouse.held = true;
    mouse.startX = event.clientX;
    mouse.startY = event.clientY;
    mouse.dx = 0;
    mouse.dy = 0;
    onAction('pointer');
  });
  window.addEventListener('pointermove', (event) => {
    if (!mouse.held) return;
    mouse.dx = event.clientX - mouse.startX;
    mouse.dy = event.clientY - mouse.startY;
  });
  window.addEventListener('pointerup', () => {
    mouse.held = false;
    mouse.dx = 0;
    mouse.dy = 0;
  });

  // Touch buttons are the canvas thirds: left and right bank, top climbs.
  canvas.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });

  function readControls() {
    let pitch = 0;
    let roll = 0;
    if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (mouse.held) {
      roll += Math.max(-1, Math.min(1, mouse.dx / 170));
      pitch += Math.max(-1, Math.min(1, -mouse.dy / 150));
    }
    let throttleDelta = 0;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight')) throttleDelta += 1;
    if (keys.has('ControlLeft') || keys.has('ControlRight')) throttleDelta -= 1;
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      throttleDelta,
      brake: keys.has('Space'),
    };
  }

  return { readControls };
}
