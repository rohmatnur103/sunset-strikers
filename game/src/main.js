// main.js -- the entry point: builds a Match, wires input and the canvas,
// and runs the fixed-step loop. In a browser it boots itself; in Node it
// exports createGame so a headless harness can step matches directly
// with no canvas at all. Staged scenes: open index.html?shot=start|
// play|goal|end for the frozen frames the screenshots are taken from.
import { VIEW } from './pitch.js';
import { Match } from './match.js';
import { drawScene } from './render.js';
import { createInput, attachInput, clearActionEdges } from './input.js';

const STEP = 1 / 60;

export function createGame(canvas, options) {
  const opts = options || {};
  const match = new Match({ seed: opts.seed, autoPilot: !!opts.autoPilot, firstKickoff: opts.firstKickoff });
  const input = createInput();
  const detach = attachInput(canvas, input);
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;

  const shot = readShot(opts.shot);
  if (shot) match.applyShot(shot);

  function step(dt) {
    match.update(dt, input);
    clearActionEdges(input);
    if (ctx) drawScene(ctx, match);
  }

  return { match, input, step, destroy: detach };
}

// The ?shot= query parameter, from the page URL in a browser or from an
// explicit option in a headless run. Unknown values mean "no staging".
export function readShot(explicit) {
  if (explicit) return ['start', 'play', 'goal', 'end'].includes(explicit) ? explicit : null;
  try {
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const shot = params.get('shot');
      return ['start', 'play', 'goal', 'end'].includes(shot) ? shot : null;
    }
  } catch (err) {
    /* no URL available: play normally */
  }
  return null;
}

// Run one whole headless match: autopilot both teams for a fixed number
// of seconds and hand back the finished match, for simulations that
// check balance, goals and crashes without a browser.
export function simulateMatch(seed, seconds) {
  const game = createGame(null, { seed, autoPilot: true });
  game.match.start();
  const steps = Math.floor(seconds * 60);
  for (let i = 0; i < steps; i += 1) game.step(STEP);
  return game.match;
}

function boot() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  const canvas = document.getElementById('game');
  if (!canvas) return;
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const game = createGame(canvas, {});
  let last = 0;
  let acc = 0;
  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    acc += elapsed;
    while (acc >= STEP) {
      game.step(STEP);
      acc -= STEP;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame((now) => {
    last = now;
    requestAnimationFrame(frame);
  });
}

if (typeof document !== 'undefined' && document.readyState !== 'loading') {
  boot();
} else if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', boot);
}
