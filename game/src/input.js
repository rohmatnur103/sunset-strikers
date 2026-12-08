// input.js -- keyboard and mouse, turned into one small snapshot the match
// reads every tick. Movement keys are held; shoot, pass, switch and click
// are edges, consumed by the match and cleared at the end of each tick.
// Holding Shift sprints, which drains stamina, so sprinting is a choice
// the player makes, not the default way to move.
export function createInput() {
  return {
    // movement vector, each component -1..1
    mx: 0,
    my: 0,
    sprint: false,
    // one-tick action edges
    shoot: false,
    pass: false,
    switchPlayer: false,
    clicked: false,
    clickX: 0,
    clickY: 0,
    // any key or click, used to start the match and to rematch
    anyKey: false,
    _keys: new Set(),
  };
}

const MOVE_KEYS = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};

function recomputeMove(input) {
  let mx = 0;
  let my = 0;
  for (const code of input._keys) {
    const dir = MOVE_KEYS[code];
    if (dir) {
      mx += dir[0];
      my += dir[1];
    }
  }
  input.mx = Math.max(-1, Math.min(1, mx));
  input.my = Math.max(-1, Math.min(1, my));
  input.sprint = input._keys.has('ShiftLeft') || input._keys.has('ShiftRight');
}

// Wire the canvas and the window to an input snapshot. Returns a detach
// function. Safe to call in a headless environment: missing listeners
// simply never fire.
export function attachInput(canvas, input) {
  if (typeof window === 'undefined' || !window.addEventListener) return () => {};
  const onKeyDown = (event) => {
    input.anyKey = true;
    if (MOVE_KEYS[event.code]) {
      input._keys.add(event.code);
      recomputeMove(input);
      event.preventDefault();
    } else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      input._keys.add(event.code);
      recomputeMove(input);
    } else if (event.code === 'Space') {
      input.shoot = true;
      event.preventDefault();
    } else if (event.code === 'KeyX') {
      input.pass = true;
    } else if (event.code === 'KeyQ') {
      input.switchPlayer = true;
    }
  };
  const onKeyUp = (event) => {
    input._keys.delete(event.code);
    recomputeMove(input);
  };
  const onClick = (event) => {
    input.anyKey = true;
    if (!canvas || !canvas.getBoundingClientRect) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    input.clickX = (event.clientX - rect.left) * scaleX;
    input.clickY = (event.clientY - rect.top) * scaleY;
    input.clicked = true;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  if (canvas && canvas.addEventListener) canvas.addEventListener('mousedown', onClick);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    if (canvas && canvas.removeEventListener) canvas.removeEventListener('mousedown', onClick);
  };
}

// Clear the one-tick edges after the match has read them.
export function clearActionEdges(input) {
  input.shoot = false;
  input.pass = false;
  input.switchPlayer = false;
  input.clicked = false;
  input.anyKey = false;
}

// A blank input snapshot for headless simulations: no keys, no clicks.
export function idleInput() {
  const input = createInput();
  return input;
}
