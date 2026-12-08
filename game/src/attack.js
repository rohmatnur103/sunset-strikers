// attack.js -- how a team builds a move: picking a pass, threading a
// through ball into space, and deciding when to shoot. The carrier
// never just chases the goal: a pass rewards shaping the move, a
// through ball rewards a runner, and a shot is taken only when the
// angle and the distance give it a real chance -- so goals come from
// moves, not from hopeful punts.
import {
  PITCH,
  clamp,
  dist,
  distanceToGoal,
} from './pitch.js';
import { teammatesOf, opponentsOf } from './teams.js';
import { chance } from './rng.js';

const SHOOT_RANGE = 520;

// Pick the pass target: the teammate farthest up the pitch who is also
// free -- no opponent within a small bubble of them -- and whose
// receiving lane is not cut by a defender standing between passer
// and target. Falls back to the most advanced teammate when nobody
// is free.
export function choosePassTarget(state, passer) {
  const mates = teammatesOf(state.players, passer).filter((m) => m.role !== 'gk');
  if (!mates.length) return null;
  const forward = passer.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const progress = (m.x - passer.x) * forward;
    let nearestOpp = Infinity;
    for (const o of opponentsOf(state.players, m)) {
      nearestOpp = Math.min(nearestOpp, dist(o.x, o.y, m.x, m.y));
    }
    const openness = clamp((nearestOpp - 40) / 90, 0, 1);
    // A defender sitting on the passing lane discounts the target:
    // the lane is the segment passer -> mate, and a close opponent
    // near its middle means the ball may never arrive.
    let laneBlocked = 0;
    for (const o of opponentsOf(state.players, passer)) {
      const midX = (passer.x + m.x) / 2;
      const midY = (passer.y + m.y) / 2;
      if (dist(o.x, o.y, midX, midY) < 46) laneBlocked = 1;
    }
    const score =
      progress * 1.4 + openness * 160 - dist(passer.x, passer.y, m.x, m.y) * 0.25 - laneBlocked * 120;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

// Pick a through ball: a teammate sprinting into space ahead of the
// ball, with green grass in front of them and no defender goal-side
// of the space. Returns the mate and the patch of grass to play the
// ball into, so the pass leads the run instead of finding feet.
export function chooseThroughBallTarget(state, passer) {
  const forward = passer.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const m of teammatesOf(state.players, passer)) {
    if (m.role === 'gk') continue;
    // The runner must be ahead of the passer and moving up the pitch.
    const ahead = (m.x - passer.x) * forward;
    if (ahead < 40) continue;
    // The space: a step beyond the runner, towards the goal.
    const spaceX = clamp(m.x + forward * 95, PITCH.left + 40, PITCH.right - 40);
    const spaceY = clamp(m.y + m.vy * 0.3, PITCH.top + 30, PITCH.bottom - 30);
    // Space is only space when no opponent owns it.
    let nearestOpp = Infinity;
    for (const o of opponentsOf(state.players, m)) {
      nearestOpp = Math.min(nearestOpp, dist(o.x, o.y, spaceX, spaceY));
    }
    if (nearestOpp < 55) continue;
    // And the runner must not be offside of the last defender: the
    // pass is only on when the runner is still goal-side of the press.
    const score = ahead * 1.2 + nearestOpp * 0.9 - dist(passer.x, passer.y, spaceX, spaceY) * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = { mate: m, spaceX, spaceY };
    }
  }
  return best;
}

// Should the carrier shoot now? In range, with a real angle at the
// goal, and not so tightly pressed that the shot is blocked before it
// leaves the foot. Returns { shoot, power }: power 0..1, higher the
// closer and freer the shot.
export function shouldShootNow(state, carrier) {
  const goalDist = distanceToGoal(carrier.x, carrier.y, carrier.team);
  const offCentre = Math.abs(carrier.y - PITCH.cy);
  const goodAngle = goalDist < 380 || offCentre < 220;
  if (goalDist >= SHOOT_RANGE || !goodAngle) return { shoot: false, power: 0 };
  // A defender on the carrier's toes blocks the shot: hold the ball
  // and look for a pass instead.
  const foes = opponentsOf(state.players, carrier).filter((p) => p.role !== 'gk');
  let nearestD = Infinity;
  for (const f of foes) nearestD = Math.min(nearestD, dist(f.x, f.y, carrier.x, carrier.y));
  if (nearestD < 20) return { shoot: false, power: 0 };
  const power = clamp(1 - goalDist / 520, 0.35, 1);
  return { shoot: true, power };
}

// Pick the corner to aim at: the one farthest from the keeper, with a
// small chance of going near post instead, so the keeper can never
// just camp one side. Returns the y of the target inside the mouth.
export function pickShotCorner(state, shooter) {
  const keeper = state.players.find((p) => p.team !== shooter.team && p.role === 'gk');
  const farY =
    keeper && keeper.y < PITCH.cy
      ? PITCH.cy + PITCH.goalHalf - 14
      : PITCH.cy - PITCH.goalHalf + 14;
  const nearY =
    keeper && keeper.y < PITCH.cy
      ? PITCH.cy - PITCH.goalHalf + 14
      : PITCH.cy + PITCH.goalHalf - 14;
  // One shot in five goes near post: a keeper who always shades far
  // post gets punished for it.
  if (chance(state.rng, 0.2)) return nearY;
  return farY;
}

// Where a forward or midfielder should run when their team has the
// ball: the two runners split the pitch -- forward near side, the
// other runner far side -- so the attack stretches the defence
// instead of stacking both runners on the same wing.
export function forwardRunTarget(state, player) {
  const forward = player.team === 'home' ? 1 : -1;
  const ball = state.ball;
  if (player.role === 'fw') {
    return {
      x: clamp(ball.x + forward * 190, PITCH.left + 60, PITCH.right - 60),
      y: PITCH.cy - 95,
    };
  }
  if (player.role === 'mf') {
    return {
      x: clamp(ball.x + forward * 130, PITCH.left + 60, PITCH.right - 60),
      y: PITCH.cy + 95,
    };
  }
  const anchorX = player.baseX + (ball.x - PITCH.cx) * 0.22;
  const anchorY = player.baseY + (ball.y - PITCH.cy) * 0.11;
  return { x: anchorX, y: anchorY };
}
