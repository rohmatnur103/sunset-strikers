// ai.js — the brains of the eleven players nobody controls: the away
// team's attack, the home team's support runs, the pressing defenders,
// the keepers, and the tackle that can knock the ball loose. The human's
// controlled player is steered by input instead, but can still tackle.
import {
  PITCH,
  PLAYER_RADIUS,
  clamp,
  dist,
  distSq,
  unitTo,
  attackedGoal,
  attackedLine,
  defendedLine,
} from './pitch.js';
import { movePlayer, passTo, shootAtGoal } from './physics.js';
import { keeperOf, outfieldersOf, teammatesOf, opponentsOf, anchorFor } from './teams.js';
import { chance, range } from './rng.js';

const SHOOT_RANGE = 400;
const PRESS_RADIUS = 45;
const TACKLE_RADIUS = 27;
const TACKLE_WINDOW = 0.3;

// The player nearest a point, optionally restricted to one team.
export function nearestTo(players, x, y, teamKey) {
  let best = null;
  let bestD2 = Infinity;
  for (const p of players) {
    if (teamKey && p.team !== teamKey) continue;
    const d2 = distSq(p.x, p.y, x, y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = p;
    }
  }
  return best;
}

// A defender close to the carrier tries a tackle. On success the ball
// pops loose and the tackled player may not tackle again for 0.7 s.
// A failed attempt costs a short cooldown so attempts stay discrete.
export function attemptTackle(state, defender, carrier) {
  if (defender.tackleTimer > 0 || defender.stagger > 0) return;
  if (carrier.shieldTimer > 0) return;
  if (dist(defender.x, defender.y, carrier.x, carrier.y) > TACKLE_RADIUS) return;
  defender.tackleTimer = TACKLE_WINDOW;
  if (!chance(state.rng, 0.42)) return;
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
  state.stats.tackles += 1;
  state.stats.tacklesBy[defender.team] += 1;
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

// Pick the pass target: the teammate farthest up the pitch who is also
// free — no opponent within a small bubble of them. Falls back to the
// most advanced teammate when nobody is free.
export function choosePassTarget(state, passer) {
  const mates = teammatesOf(state.players, passer).filter((m) => m.role !== 'gk');
  if (!mates.length) return null;
  const goalX = attackedLine(passer.team);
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
    const score = progress * 1.4 + openness * 160 - dist(passer.x, passer.y, m.x, m.y) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

// Drive the carrier: dribble at the goal, steer around the nearest
// defender, pass when pressed and a freer teammate is ahead, shoot when
// in range. Returns the desired velocity for this tick.
export function carrierDrive(state, carrier) {
  const goal = attackedGoal(carrier.team);
  const goalDist = dist(carrier.x, carrier.y, goal.x, goal.y);
  const foes = opponentsOf(state.players, carrier).filter((p) => p.role !== 'gk');
  let nearestFoe = null;
  let nearestD = Infinity;
  for (const f of foes) {
    const d = dist(f.x, f.y, carrier.x, carrier.y);
    if (d < nearestD) {
      nearestD = d;
      nearestFoe = f;
    }
  }
  carrier.decideTimer -= 1 / 60;
  if (carrier.decideTimer <= 0) {
    carrier.decideTimer = 0.16;
    // Shoot when close, or from farther out only with a real angle at
    // the goal: a wild shot from the wing is a wasted attack, so the
    // carrier holds the ball and looks for a pass instead.
    const offCentre = Math.abs(carrier.y - PITCH.cy);
    const goodAngle = goalDist < 300 || offCentre < 170;
    if (goalDist < SHOOT_RANGE && goodAngle) {
      shootAtGoal(state, carrier, clamp(1 - goalDist / 500, 0.35, 1));
      return { x: 0, y: 0 };
    }
    if (nearestD < PRESS_RADIUS) {
      const target = choosePassTarget(state, carrier);
      if (target) {
        passTo(state, carrier, target);
        return { x: 0, y: 0 };
      }
    }
  }
  // Dribble: head for the goal, veering away from the nearest defender.
  const dir = unitTo(carrier.x, carrier.y, goal.x, goal.y);
  let mx = dir.x;
  let my = dir.y;
  if (nearestFoe && nearestD < 110) {
    const away = unitTo(nearestFoe.x, nearestFoe.y, carrier.x, carrier.y);
    const weight = (110 - nearestD) / 110;
    mx += away.x * weight * 1.15;
    my += away.y * weight * 1.15;
  }
  // Hug the wing when the middle is crowded.
  const len = Math.sqrt(mx * mx + my * my) || 1;
  carrier.sprinting = nearestD > 80 && goalDist > 200;
  return { x: (mx / len) * 178, y: (my / len) * 178 };
}

// The keeper shadows the ball, stays on the line between the ball and
// the goal, rushes out when the ball comes close, parries a fast shot
// aimed at the goal, and catches a slow ball — then passes at once,
// never dribbles.
export function keeperDrive(state, keeper) {
  const ball = state.ball;
  const lineX = defendedLine(keeper.team);
  const out = keeper.team === 'home' ? 1 : -1;
  const ballDist = dist(ball.x, ball.y, keeper.x, keeper.y);
  // Catch a slow ball that reaches the keeper.
  if (!ball.owner && ball.z < 24 && ballDist < 28) {
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (speed < 250) {
      ball.owner = keeper;
      state.carrierTeam = keeper.team;
      const mate = choosePassTarget(state, keeper);
      if (mate) passTo(state, keeper, mate);
      else {
        const goal = attackedGoal(keeper.team);
        passTo(state, keeper, nearestTo(outfieldersOf(state.players, keeper.team), goal.x, PITCH.cy, keeper.team));
      }
      return { x: 0, y: 0 };
    }
  }
  // Parry a fast shot: knock it sideways, away from the goal. One
  // attempt per ball: whether the save comes off or not, the keeper is
  // committed for half a second and cannot re-roll every tick.
  if (!ball.owner && ball.z < 30 && ballDist < 44 && keeper.tackleTimer <= 0) {
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    const towardsGoal = keeper.team === 'home' ? ball.vx < -60 : ball.vx > 60;
    if (speed > 250 && towardsGoal) {
      keeper.tackleTimer = 0.5;
      if (!chance(state.rng, 0.75)) return { x: 0, y: 0 };
      // Clear it, don't just deflect it: push the ball back out of the box
      // at a catchable pace, so the save ends the attack without handing
      // the other team a free counter.
      const side = ball.y < PITCH.cy ? -1 : 1;
      ball.vx = -ball.vx * 0.35;
      ball.vy = side * 150 + range(state.rng, -60, 60);
      ball.vx = clamp(ball.vx, -260, 260);
      ball.vy = clamp(ball.vy, -300, 300);
      ball.vz = 50;
      state.stats.saves += 1;
      state.stats.savesBy[keeper.team] += 1;
      state.sounds.bounce();
      return { x: 0, y: 0 };
    }
  }
  // Positioning: on the goal line, between the ball and the goal mouth,
  // stepping out a little when the ball is close and coming in. The
  // keeper shades towards the ball but never abandons the centre, so a
  // shot to the far corner stays dangerous.
  const guardX = lineX + out * 26;
  const ballClose = dist(ball.x, ball.y, lineX, PITCH.cy) < 300;
  const rush = ballClose ? 52 : 0;
  const targetX = guardX + out * rush * 0.5;
  const targetY = clamp(
    PITCH.cy + (ball.y - PITCH.cy) * 0.62,
    PITCH.cy - PITCH.goalHalf + 12,
    PITCH.cy + PITCH.goalHalf - 12,
  );
  const d = unitTo(keeper.x, keeper.y, targetX, targetY);
  const dd = dist(keeper.x, keeper.y, targetX, targetY);
  keeper.sprinting = false;
  if (dd < 6) return { x: 0, y: 0 };
  return { x: d.x * 165, y: d.y * 165 };
}

// Where a non-carrier should run: press the carrier, chase a loose ball,
// mark an opponent, or hold a supporting spot.
export function supportDrive(state, player) {
  const ball = state.ball;
  const carrier = ball.owner;
  const ballLoose = !carrier;
  if (ballLoose) {
    // The chaser is the nearest teammate who can actually move: when a
    // human is playing, their controlled player is skipped by the AI, so
    // the next-nearest teammate chases instead of nobody chasing.
    const candidates = state.players.filter(
      (p) => p.team === player.team && (state.autoPilot || p !== state.match.controlled),
    );
    const closest = nearestTo(candidates, ball.x, ball.y, player.team);
    if (closest === player) {
      // Chase the ball where it will be, not where it is: a pass travels
      // faster than any player, so running at its current spot never
      // catches it. Lead the ball by a third of a second.
      const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
      const lead = speed > 60 ? Math.min(0.35, dist(player.x, player.y, ball.x, ball.y) / speed) : 0;
      const tx = ball.x + ball.vx * lead;
      const ty = ball.y + ball.vy * lead;
      const d = unitTo(player.x, player.y, tx, ty);
      player.sprinting = dist(player.x, player.y, tx, ty) > 120;
      return { x: d.x * 178, y: d.y * 178 };
    }
  }
  if (carrier && carrier.team !== player.team) {
    // Defending: the nearest outfielder who can move presses the carrier
    // (the human's controlled player is skipped by the AI, so the press
    // falls to the next-nearest teammate instead of nobody pressing).
    const pressCandidates = outfieldersOf(state.players, player.team).filter(
      (p) => state.autoPilot || p !== state.match.controlled,
    );
    const presser = nearestTo(
      pressCandidates,
      carrier.x,
      carrier.y,
      player.team,
    );
    if (presser === player) {
      const ahead = 0.3;
      const tx = carrier.x + carrier.vx * ahead;
      const ty = carrier.y + carrier.vy * ahead;
      const d = unitTo(player.x, player.y, tx, ty);
      // The presser is a step slower than the carrier, so a good dribble
      // can beat the press instead of every attack dying in midfield.
      player.sprinting = dist(player.x, player.y, tx, ty) > 90;
      return { x: d.x * 168, y: d.y * 168 };
    }
    // The rest fall back goal-side of their mark.
    const mark = nearestTo(opponentsOf(state.players, player), player.x, player.y, null);
    if (mark) {
      const goalX = defendedLine(player.team);
      const gx = mark.x + (goalX - mark.x) * 0.18;
      const gy = mark.y + (PITCH.cy - mark.y) * 0.1;
      const d = unitTo(player.x, player.y, gx, gy);
      const dd = dist(player.x, player.y, gx, gy);
      player.sprinting = false;
      if (dd < 8) return { x: 0, y: 0 };
      return { x: d.x * 165, y: d.y * 165 };
    }
  }
  if (carrier && carrier.team === player.team) {
    // Attacking support: spread out ahead of the ball, one making a run.
    const forward = player.team === 'home' ? 1 : -1;
    const anchor = anchorFor(player, ball.x, ball.y);
    let tx = anchor.x + forward * 70;
    let ty = anchor.y;
    if (player.role === 'fw') {
      tx = clamp(ball.x + forward * 190, PITCH.left + 60, PITCH.right - 60);
      // Both forwards make their run on the same side of the pitch, so
      // the two teams stay mirror images of each other.
      ty = PITCH.cy - 90;
    }
    const d = unitTo(player.x, player.y, tx, ty);
    const dd = dist(player.x, player.y, tx, ty);
    player.sprinting = false;
    if (dd < 10) return { x: 0, y: 0 };
    return { x: d.x * 160, y: d.y * 160 };
  }
  // No carrier and not the chaser: drift home to the anchor spot.
  const anchor = anchorFor(player, ball.x, ball.y);
  const d = unitTo(player.x, player.y, anchor.x, anchor.y);
  const dd = dist(player.x, player.y, anchor.x, anchor.y);
  player.sprinting = false;
  if (dd < 10) return { x: 0, y: 0 };
  return { x: d.x * 150, y: d.y * 150 };
}

// One AI tick for every player the human does not control. The away
// carrier attacks; the home carrier in autopilot (headless sims) too.
export function updateAi(state, dt) {
  const controlled = state.match.controlled;
  // Alternate the update order every tick: whoever moves last in a tick
  // reacts to fresher positions, so a fixed order would hand one team a
  // systematic edge. Alternating keeps the contest even.
  state.tickCount = (state.tickCount || 0) + 1;
  const order =
    state.tickCount % 2 === 1 ? [...state.players].reverse() : state.players;
  for (const p of order) {
    if (p.stagger > 0) {
      movePlayer(p, 0, 0, dt);
      continue;
    }
    if (p === controlled && !state.autoPilot) continue;
    let vel;
    if (p.role === 'gk') vel = keeperDrive(state, p);
    else if (state.ball.owner === p) vel = carrierDrive(state, p);
    else vel = supportDrive(state, p);
    movePlayer(p, vel.x, vel.y, dt);
  }
}
