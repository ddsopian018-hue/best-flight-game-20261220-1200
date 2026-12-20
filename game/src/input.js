// input.js — keyboard and mouse stick. Arrows / WASD fly, W-S walk the
// throttle lever, mouse position banks and pitches, Space is the brake.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false };
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('pointerleave', () => { mouse.active = false; });

  const held = (...codes) => codes.some(c => keys.has(c));

  return {
    // One frame of pilot intent: roll/pitch in -1..1, throttleDelta, brake.
    read() {
      let roll = (held('ArrowRight', 'KeyD') ? 1 : 0) - (held('ArrowLeft', 'KeyA') ? 1 : 0);
      let pitch = (held('ArrowUp') ? 1 : 0) - (held('ArrowDown') ? 1 : 0);
      if (mouse.active && roll === 0) roll = Math.max(-1, Math.min(1, mouse.x * 1.5));
      if (mouse.active && pitch === 0) pitch = Math.max(-1, Math.min(1, -mouse.y * 1.35));
      const throttleDelta =
        (held('KeyW', 'ShiftLeft', 'ShiftRight') ? 1 : 0) -
        (held('KeyS', 'ControlLeft', 'ControlRight') ? 1 : 0);
      return { roll, pitch, throttleDelta, brake: held('Space') };
    },
    pressed(code) { return keys.has(code); },
    anyStart() { return held('Enter', 'Space', 'KeyW'); },
  };
}
