// Sunset Strikers — boot, fixed-step loop, and ?shot= staging for screenshots.
import { W, H } from './config.js';
import { createInput } from './input.js';
import { createWorld, update } from './world.js';
import { render } from './render.js';
import { applyShot } from './shots.js';
import { sound } from './sound.js';

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const world = createWorld(seed);
const input = createInput(canvas);

const shot = params.get('shot');
if (shot) applyShot(world, shot, seed);

// Test/play hooks: the world and input are readable from the console and from
// automated play-tests; they change nothing about how the game plays.
window.__world = world;
window.__input = input;

window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
window.addEventListener('keydown', () => sound.unlock(), { once: true });

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let frames = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  while (acc >= STEP) { update(world, input, STEP); acc -= STEP; }
  render(ctx, world);
  frames += 1;
  if (frames === 3) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
