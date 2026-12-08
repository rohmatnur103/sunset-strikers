// defence.js -- how a team wins the ball back: one player presses the
// carrier, a second contains -- holding goal-side and cutting the
// passing lane -- and a tackle is a discrete attempt, not a magnet.
// Pressing is a team shape, not a swarm: if everybody chases, one
// through ball beats the whole team, so the presser hunts and the
// container guards the space behind them.
import {
  PITCH,
  PLAYER_RADIUS,
  clamp,
  dist,
  distSq,
  unitTo,
  defendedLine,
} from './pitch.js';
import { outfieldersOf } from './teams.js';
import { chance, range } from './rng.js';
import { recordTackle } from './stats.js';

const PRESS_RADIUS = 45;
const TACKLE_RADIUS = 34;
const TACKLE_WINDOW = 0.3;

// The presser: the nearest outfielder who can move. One presser only --
// the rest of the team holds its shape instead of joining the chase.
export function choosePresser(state, carrier) {
  const candidates = outfieldersOf(state.players, carrier.team === 'home' ? 'away' : 'home').filter(
    (p) => state.autoPilot || p !== state.match.controlled,
  );
  let best = null;
  let bestD2 = Infinity;
  for (const p of candidates) {
    const d2 = distSq(p.x, p.y, carrier.x, carrier.y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = p;
    }
  }
  return best;
}

// The container: the second-nearest outfielder, who does not chase the
// ball but holds goal-side of the carrier, shading the lane to the
// most dangerous attacker -- the one the carrier would most like to
// pass to.
export function chooseContainer(state, carrier, presser) {
  const teamKey = carrier.team === 'home' ? 'away' : 'home';
  const candidates = outfieldersOf(state.players, teamKey).filter(
    (p) => p !== presser && (state.autoPilot || p !== state.match.controlled),
  );
  let best = null;
  let bestD2 = Infinity;
  for (const p of candidates) {
    const d2 = distSq(p.x, p.y, carrier.x, carrier.y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = p;
    }
  }
  return best;
}

// Where the container should stand: goal-side of the carrier, on the
// line between the carrier and the most advanced opponent, so the
// through ball has a body in its way.
export function containSpot(state, container, carrier) {
  const goalX = defendedLine(container.team);
  // Goal-side of the carrier, a step towards the carrier's own goal.
  const gx = carrier.x + (goalX - carrier.x) * 0.22;
  const gy = carrier.y + (PITCH.cy - carrier.y) * 0.12;
  return {
    x: clamp(gx, PITCH.left + 20, PITCH.right - 20),
    y: clamp(gy, PITCH.top + 20, PITCH.bottom - 20),
  };
}

// A defender close to the carrier tries a tackle. On success the ball
// pops loose and the tackled player is staggered. A failed attempt
// costs a short cooldown so attempts stay discrete, and a better
// tackler (a defender by trade) comes off more often than a forward
// lunging in. The carrier's first touch after a pass is protected.
export function attemptTackle(state, defender, carrier) {
  if (defender.tackleTimer > 0 || defender.stagger > 0) return;
  if (carrier.shieldTimer > 0) return;
  if (dist(defender.x, defender.y, carrier.x, carrier.y) > TACKLE_RADIUS) return;
  defender.tackleTimer = TACKLE_WINDOW;
  const successChance = clamp(0.42 * defender.tackling, 0.2, 0.6);
  if (!chance(state.rng, successChance)) return;
  const ball = state.ball;
  const dir = unitTo(defender.x, defender.y, carrier.x, carrier.y);
  const spray = range(state.rng, -0.6, 0.6);
  const cos = Math.cos(spray);
  const sin = Math.sin(spray);
  const vx = (dir.x * cos - dir.y * sin) * 265;
  const vy = (dir.x * sin + dir.y * cos) * 265;
  ball.owner = null;
  ball.x = carrier.x + dir.x * (PLAYER_RADIUS + 10);
  ball.y = carrier.y + dir.y * (PLAYER_RADIUS + 10);
  ball.vx = vx + carrier.vx * 0.4;
  ball.vy = vy + carrier.vy * 0.4;
  ball.vz = 0;
  ball.z = 0;
  carrier.stagger = 0.45;
  carrier.tackleTimer = 0.7;
  state.carrierTeam = null;
  recordTackle(state.stats, defender.team);
  state.sounds.kick(0.4);
}

// Every defender near the carrier gets a tackle attempt, including the
// human-controlled player: pressing into the carrier is how you win it.
export function tacklePhase(state) {
  const carrier = state.ball.owner;
  if (!carrier) return;
  for (const p of state.players) {
    if (p.team === carrier.team || p.role === 'gk') continue;
    attemptTackle(state, p, carrier);
    if (!state.ball.owner) return;
  }
}
