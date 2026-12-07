// physics.js — how the ball and the players move: friction, bouncing,
// carrying, passing, shooting, picking up a loose ball, and spotting a
// goal. Pure functions over the match state; no drawing, no input.
import {
  PITCH,
  PLAYER_RADIUS,
  BALL_RADIUS,
  clamp,
  dist,
  distSq,
  unitTo,
  attackedGoal,
  insideMouth,
} from './pitch.js';
import { range } from './rng.js';

export const BALL_MAX_SPEED = 640;
export const PLAYER_BASE_SPEED = 178;
export const SPRINT_MULTIPLIER = 1.34;
export const PICKUP_RADIUS = 26;
export const PICKUP_MAX_SPEED = 330;

// Top speed of a player, scaled by stamina: a tired player runs slower.
export function playerTopSpeed(player) {
  const staminaFactor = 0.72 + 0.28 * (player.stamina / 100);
  const sprint = player.sprinting ? SPRINT_MULTIPLIER : 1;
  const keeperFactor = player.role === 'gk' ? 1.05 : 1;
  return PLAYER_BASE_SPEED * staminaFactor * sprint * keeperFactor;
}

// Steer a player towards a desired velocity, with quick acceleration so
// the game feels responsive, then clamp the player inside the pitch.
export function movePlayer(player, wantVx, wantVy, dt) {
  const accel = 1400;
  const top = playerTopSpeed(player);
  const wantLen = Math.sqrt(wantVx * wantVx + wantVy * wantVy);
  let tx = wantVx;
  let ty = wantVy;
  if (wantLen > top) {
    tx = (wantVx / wantLen) * top;
    ty = (wantVy / wantLen) * top;
  }
  player.vx += clamp(tx - player.vx, -accel * dt, accel * dt);
  player.vy += clamp(ty - player.vy, -accel * dt, accel * dt);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, PITCH.left + 12, PITCH.right - 12);
  player.y = clamp(player.y, PITCH.top + 12, PITCH.bottom - 12);
  const speed = Math.sqrt(player.vx * player.vx + player.vy * player.vy);
  if (speed > 12) {
    player.faceX = player.vx / speed;
    player.faceY = player.vy / speed;
  }
  // Stamina: sprinting drains it, everything else restores it.
  if (player.sprinting && speed > 60) {
    player.stamina = Math.max(0, player.stamina - 20 * dt);
    if (player.stamina <= 0) player.sprinting = false;
  } else {
    player.stamina = Math.min(100, player.stamina + 11 * dt);
  }
}

// Gently push overlapping players apart so they never stand inside one
// another. The carrier keeps its ground; the other player gives way.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = PLAYER_RADIUS * 2 - 2;
      if (d2 > 0.01 && d2 < min * min) {
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// Launch the ball from a player towards a target point. `lift` gives the
// shot height, so a hard shot rises off the grass.
export function kickBall(state, fromX, fromY, targetX, targetY, speed, lift) {
  const dir = unitTo(fromX, fromY, targetX, targetY);
  const ball = state.ball;
  ball.owner = null;
  ball.x = fromX + dir.x * (PLAYER_RADIUS + BALL_RADIUS + 2);
  ball.y = fromY + dir.y * (PLAYER_RADIUS + BALL_RADIUS + 2);
  ball.vx = dir.x * speed;
  ball.vy = dir.y * speed;
  ball.vz = lift || 0;
  ball.z = 0;
  ball.lastTouch = state.carrierTeam;
  state.sounds.kick(speed / BALL_MAX_SPEED);
}

// Pass to a teammate, leading them slightly so the ball meets their run.
export function passTo(state, passer, mate) {
  const lead = 0.22;
  const tx = mate.x + mate.vx * lead;
  const ty = mate.y + mate.vy * lead;
  const d = dist(passer.x, passer.y, tx, ty);
  const speed = clamp(300 + d * 0.55, 320, 470);
  kickBall(state, passer.x, passer.y, tx, ty, speed, 0);
  mate.shieldTimer = 0.35;
  state.stats.passes += 1;
  state.stats.passesBy[passer.team] += 1;
  state.sounds.pass();
}

// Shoot at the goal a team attacks, aiming at the corner farthest from
// the keeper, with a little spread so not every shot is identical.
export function shootAtGoal(state, shooter, power) {
  const goal = attackedGoal(shooter.team);
  const keeper = state.players.find(
    (p) => p.team !== shooter.team && p.role === 'gk',
  );
  const farY =
    keeper && keeper.y < PITCH.cy
      ? PITCH.cy + PITCH.goalHalf - 14
      : PITCH.cy - PITCH.goalHalf + 14;
  const spread = range(state.rng, -16, 16);
  const speed = clamp(440 + power * 160, 440, 600);
  const lift = range(state.rng, 90, 170);
  kickBall(state, shooter.x, shooter.y, goal.x, farY + spread, speed, lift);
  state.stats.shots += 1;
  state.stats.shotsBy[shooter.team] += 1;
}

// Step the ball one tick: friction, gravity for lifted shots, bounces off
// the walls, and the goal check. Returns 'home' or 'away' when a goal is
// scored, otherwise null.
export function stepBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    // The ball rides just ahead of its carrier's feet.
    const o = ball.owner;
    ball.x = o.x + o.faceX * (PLAYER_RADIUS + 2);
    ball.y = o.y + o.faceY * (PLAYER_RADIUS + 2);
    ball.z = 0;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.vz = 0;
    return null;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) {
    ball.vz -= 950 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -160) state.sounds.bounce();
      ball.vz = 0;
    }
  } else {
    ball.z = 0;
    ball.vz = 0;
  }
  const friction = ball.z > 0 ? 0.35 : 1.15;
  const damp = Math.exp(-friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (speed > BALL_MAX_SPEED) {
    ball.vx = (ball.vx / speed) * BALL_MAX_SPEED;
    ball.vy = (ball.vy / speed) * BALL_MAX_SPEED;
  }
  if (speed < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // Leave a fading trail while the ball flies fast.
  if (speed > 380) {
    ball.trail.push({ x: ball.x, y: ball.y, life: 1 });
    if (ball.trail.length > 12) ball.trail.shift();
  }
  for (const t of ball.trail) t.life -= dt * 3.2;
  while (ball.trail.length && ball.trail[0].life <= 0) ball.trail.shift();

  // Goal lines: through the mouth and under the bar is a goal.
  if (ball.x - BALL_RADIUS < PITCH.left) {
    if (insideMouth(ball.y, ball.z)) return 'away';
    ball.x = PITCH.left + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * 0.55;
    state.sounds.bounce();
  } else if (ball.x + BALL_RADIUS > PITCH.right) {
    if (insideMouth(ball.y, ball.z)) return 'home';
    ball.x = PITCH.right - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * 0.55;
    state.sounds.bounce();
  }
  if (ball.y - BALL_RADIUS < PITCH.top) {
    ball.y = PITCH.top + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.55;
    state.sounds.bounce();
  } else if (ball.y + BALL_RADIUS > PITCH.bottom) {
    ball.y = PITCH.bottom - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.55;
    state.sounds.bounce();
  }
  return null;
}

// A loose ball is claimed by the nearest eligible player: close enough,
// ball slow enough and low enough, and not staggered from a tackle.
export function tryPickup(state) {
  const ball = state.ball;
  if (ball.owner || ball.z >= 24) return;
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (speed > PICKUP_MAX_SPEED) return;
  let best = null;
  let bestD2 = PICKUP_RADIUS * PICKUP_RADIUS;
  for (const p of state.players) {
    if (p.stagger > 0) continue;
    const d2 = distSq(p.x, p.y, ball.x, ball.y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = p;
    }
  }
  if (best) {
    ball.owner = best;
    // A loose ball picked up by the team that last touched it completes
    // their pass; picked up by the other team, it is an interception.
    if (ball.lastTouch) {
      if (ball.lastTouch === best.team) state.stats.completionsBy[best.team] += 1;
      else state.stats.interceptionsBy[best.team] += 1;
    }
    state.carrierTeam = best.team;
    if (best.team === 'home') state.match.autoSwitchTo(best);
  }
}
