/* One-stick input: mouse position is the stick, arrows mirror it,
   W/S work the throttle lever, Space is the boost burner. */

export const input = {
  stickX: 0, stickY: 0,
  throttleUp: false, throttleDown: false,
  boost: false, brake: false,
  pressed: new Set(),
  usingMouse: false,
};

const held = new Set();

export function attachInput(canvas) {
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.code);
    held.add(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.stickX = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1) * 1.25;
    input.stickY = clamp(1 - ((e.clientY - r.top) / r.height) * 2, -1, 1) * 1.15;
    input.usingMouse = true;
  });
  canvas.addEventListener('mousedown', () => { input.pressed.add('MouseDown'); });
  canvas.addEventListener('mouseleave', () => { input.usingMouse = false; });
}

export function pollInput() {
  const keyX = (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0)
             - (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0);
  const keyY = (held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0);
  if (keyX !== 0 || keyY !== 0) {
    input.stickX = keyX; input.stickY = keyY; input.usingMouse = false;
  } else if (!input.usingMouse) {
    input.stickX *= 0.8; input.stickY *= 0.8;
  }
  input.throttleUp = held.has('KeyW');
  input.throttleDown = held.has('KeyS');
  input.boost = held.has('Space') || held.has('ShiftLeft');
  input.brake = held.has('ControlLeft') || held.has('KeyB');
}

export function takePress(code) {
  if (!input.pressed.has(code)) return false;
  input.pressed.delete(code);
  return true;
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
