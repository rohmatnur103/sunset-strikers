// Keyboard + mouse input. Exposes a plain state object the world reads each tick.
export function createInput(canvas) {
  const state = {
    up: false, down: false, left: false, right: false,
    shoot: false, pass: false, switchPlayer: false,
    click: null, // {x, y} in canvas pixels, consumed once
    anyKey: false,
  };

  const keymap = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };

  window.addEventListener('keydown', (e) => {
    if (keymap[e.code] !== undefined) { state[keymap[e.code]] = true; e.preventDefault(); }
    if (e.code === 'Space') { state.shoot = true; e.preventDefault(); }
    if (e.code === 'KeyX') state.pass = true;
    if (e.code === 'KeyQ' || e.code === 'Tab') { state.switchPlayer = true; e.preventDefault(); }
    state.anyKey = true;
  });
  window.addEventListener('keyup', (e) => {
    if (keymap[e.code] !== undefined) state[keymap[e.code]] = false;
    // Space stays latched until the world consumes it (see world.js): a quick
    // tap must not be lost between animation frames.
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    state.click = {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
    state.anyKey = true;
  });
  return state;
}
