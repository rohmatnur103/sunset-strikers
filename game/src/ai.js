// ai.js -- the brains of the players nobody controls: the away team's
// attack, the home team's support runs, the pressing defender and the
// containing one, the keepers, and the tackles that can knock the ball
// loose. The human's controlled player is steered by input instead, but
// can still tackle. Decisions come from attack.js (shoot, pass, thread
// a through ball) and defence.js (press, contain, tackle); this file
// turns those decisions into movement every tick.
import {
  PITCH,
  clamp,
  dist,
  distSq,
  unitTo,
  attackedGoal,
  defendedLine,
} from './pitch.js';
import { movePlayer, passTo, throughBallTo, shootAtGoal } from './physics.js';
import { outfieldersOf, opponentsOf, anchorFor } from './teams.js';
import { chance, range } from './rng.js';
import {
  choosePassTarget,
  chooseThroughBallTarget,
  shouldShootNow,
  forwardRunTarget,
} from './attack.js';
import { choosePresser, chooseContainer, containSpot } from './defence.js';
import { crowdMurmurOnSave } from './crowd.js';
import { recordSave } from './stats.js';
import { startBurst } from './stamina.js';

const PRESS_RADIUS = 45;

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

// Drive the carrier: shoot when the chance is real, thread a through
// ball when a runner is free and the press is on, pass when pressed,
// burst past a defender when the lane ahead is open, and dribble at
// the goal the rest of the time. Returns the desired velocity.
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
    // Shoot when the chance is real: in range, with an angle, and with
    // room to get the shot away.
    const shot = shouldShootNow(state, carrier);
    if (shot.shoot) {
      shootAtGoal(state, carrier, shot.power);
      return { x: 0, y: 0 };
    }
    // Pressed hard and still far from goal: thread a through ball to
    // a runner in space, or pass to the freest teammate when no runner
    // is on. Inside shooting territory the carrier keeps the ball and
    // drives at goal instead of passing the move away.
    if (nearestD < PRESS_RADIUS && goalDist >= 480) {
      const through = chooseThroughBallTarget(state, carrier);
      if (through) {
        throughBallTo(state, carrier, through.mate, through.spaceX, through.spaceY);
        return { x: 0, y: 0 };
      }
      const target = choosePassTarget(state, carrier);
      if (target) {
        passTo(state, carrier, target);
        return { x: 0, y: 0 };
      }
    }
    // A defender close but not yet on the carrier, and open grass
    // ahead: burst past them for a yard of space.
    if (nearestFoe && nearestD < 95 && carrier.stamina > 30) {
      const ahead = unitTo(carrier.x, carrier.y, goal.x, goal.y);
      const laneClear = nearestD > 55;
      if (laneClear) {
        carrier.sprinting = true;
        startBurst(carrier, 0.55);
      }
    }
  }
  // Dribble: head for the goal, sidestepping the nearest defender
  // sideways only -- never drifting backwards away from the goal.
  const dir = unitTo(carrier.x, carrier.y, goal.x, goal.y);
  let mx = dir.x;
  let my = dir.y;
  if (nearestFoe && nearestD < 110) {
    const away = unitTo(nearestFoe.x, nearestFoe.y, carrier.x, carrier.y);
    const weight = (110 - nearestD) / 110;
    my += away.y * weight * 0.6;
  }
  // Hug the wing when the middle is crowded. A burst keeps the sprint
  // on even when the carrier is already close to goal.
  const len = Math.sqrt(mx * mx + my * my) || 1;
  carrier.sprinting = carrier.burstTimer > 0 || (nearestD > 80 && goalDist > 200);
  return { x: (mx / len) * 178, y: (my / len) * 178 };
}

// The keeper shadows the ball, stays on the line between the ball and
// the goal, rushes out when the ball comes close, parries a fast shot
// aimed at the goal, and catches a slow ball -- then starts the next
// attack at once, with a through ball when a runner is free, never
// by dribbling out of the box.
export function keeperDrive(state, keeper) {
  const ball = state.ball;
  const lineX = defendedLine(keeper.team);
  const out = keeper.team === 'home' ? 1 : -1;
  const ballDist = dist(ball.x, ball.y, keeper.x, keeper.y);
  // The keeper has the ball -- from a pickup as well as a catch:
  // start the next attack at once, never dribble out of the box.
  if (ball.owner === keeper) {
    const through = chooseThroughBallTarget(state, keeper);
    if (through) {
      throughBallTo(state, keeper, through.mate, through.spaceX, through.spaceY);
    } else {
      const mate = choosePassTarget(state, keeper);
      if (mate) passTo(state, keeper, mate);
      else {
        const goal = attackedGoal(keeper.team);
        passTo(state, keeper, nearestTo(outfieldersOf(state.players, keeper.team), goal.x, PITCH.cy, keeper.team));
      }
    }
    return { x: 0, y: 0 };
  }
  // Catch a slow ball that reaches the keeper.
  if (!ball.owner && ball.z < 24 && ballDist < 28) {
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (speed < 250) {
      ball.owner = keeper;
      state.carrierTeam = keeper.team;
      const through = chooseThroughBallTarget(state, keeper);
      if (through) {
        throughBallTo(state, keeper, through.mate, through.spaceX, through.spaceY);
      } else {
        const mate = choosePassTarget(state, keeper);
        if (mate) passTo(state, keeper, mate);
        else {
          const goal = attackedGoal(keeper.team);
          passTo(state, keeper, nearestTo(outfieldersOf(state.players, keeper.team), goal.x, PITCH.cy, keeper.team));
        }
      }
      return { x: 0, y: 0 };
    }
  }
  // Parry a fast shot: knock it sideways, away from the goal. One
  // attempt per ball: whether the save comes off or not, the keeper is
  // committed for half a second and cannot re-roll every tick. The
  // crowd groans when the save is made.
  if (!ball.owner && ball.z < 30 && ballDist < 36 && keeper.tackleTimer <= 0) {
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    const towardsGoal = keeper.team === 'home' ? ball.vx < -60 : ball.vx > 60;
    if (speed > 250 && towardsGoal) {
      keeper.tackleTimer = 0.5;
      if (!chance(state.rng, 0.45)) return { x: 0, y: 0 };
      // Clear it, don't just deflect it: push the ball back out of the box
      // at a catchable pace, so the save ends the attack without handing
      // the other team a free counter.
      const side = ball.y < PITCH.cy ? -1 : 1;
      ball.vx = -ball.vx * 0.35;
      ball.vy = side * 150 + range(state.rng, -60, 60);
      ball.vx = clamp(ball.vx, -260, 260);
      ball.vy = clamp(ball.vy, -300, 300);
      ball.vz = 50;
      recordSave(state.stats, keeper.team);
      crowdMurmurOnSave(state);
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

// Where a non-carrier should run: press the carrier, contain the space
// behind the press, chase a loose ball, mark an opponent, or hold a
// supporting spot -- one job each, so the team keeps its shape.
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
    // Defending: one presser hunts the carrier, one container holds
    // goal-side and cuts the lane. The rest fall back goal-side of
    // their mark.
    const presser = choosePresser(state, carrier);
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
    const container = chooseContainer(state, carrier, presser);
    if (container === player) {
      const spot = containSpot(state, player, carrier);
      const d = unitTo(player.x, player.y, spot.x, spot.y);
      const dd = dist(player.x, player.y, spot.x, spot.y);
      player.sprinting = false;
      if (dd < 8) return { x: 0, y: 0 };
      return { x: d.x * 165, y: d.y * 165 };
    }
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
    // Attacking support: the runners split the pitch -- forward near
    // side, midfielder far side -- so the attack stretches the defence
    // instead of stacking on one wing.
    const run = forwardRunTarget(state, player);
    const d = unitTo(player.x, player.y, run.x, run.y);
    const dd = dist(player.x, player.y, run.x, run.y);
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
