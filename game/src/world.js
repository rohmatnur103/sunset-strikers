// Sunset Strikers — match state, physics and AI. No drawing here (see render.js).
import {
  PITCH, GOAL_MOUTH, GOAL_DEPTH, MATCH_SECONDS, TEAMS, FORMATION,
  PLAYER_R, BALL_R, PLAYER_SPEED, GK_SPEED, BALL_FRICTION,
  SHOOT_POWER, PASS_POWER, DRIBBLE_DIST,
} from './config.js';
import { sound } from './sound.js';

const cy = PITCH.y + PITCH.h / 2;
const mouthTop = cy - GOAL_MOUTH / 2;
const mouthBot = cy + GOAL_MOUTH / 2;

function spot(team, i) {
  const f = FORMATION[i];
  const fx = team === 'home' ? f.fx : 1 - f.fx;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + f.fy * PITCH.h, role: f.role };
}

function makePlayer(team, i) {
  const s = spot(team, i);
  return {
    team, num: i + 1, role: s.role,
    x: s.x, y: s.y, homeX: s.x, homeY: s.y,
    vx: 0, vy: 0, controlled: false, hasBall: false,
    // AI carrier decision state (dribble / pass / shoot).
    aiNext: 0, aiPlan: 'dribble', aiTarget: null,
    // Earliest time this player may pick the ball up again (after a tackle).
    regainAt: 0,
  };
}

export function createWorld(seed = 1) {
  const world = {
    seed,
    state: 'title', // title | play | goal | end
    clock: MATCH_SECONDS,
    time: 0, // seconds of play elapsed (tackle grace, etc.)
    score: { home: 0, away: 0 },
    players: [],
    ball: { x: PITCH.x + PITCH.w / 2, y: cy, vx: 0, vy: 0 },
    possession: 'home',
    goalTimer: 0,
    goalScorer: null,
    message: '',
    controlledIndex: 4, // home striker starts on the ball
    kickoffTeam: 'home',
    events: [],
  };
  for (let i = 0; i < 5; i++) world.players.push(makePlayer('home', i));
  for (let i = 0; i < 5; i++) world.players.push(makePlayer('away', i));
  world.players[4].controlled = true;
  world.players[4].hasBall = true;
  return world;
}

export function startMatch(world) {
  world.state = 'play';
  world.clock = MATCH_SECONDS;
  world.score = { home: 0, away: 0 };
  kickoff(world, 'home');
  sound.whistle();
}

export function restart(world) {
  const w = createWorld(world.seed);
  world.state = w.state; world.clock = w.clock; world.score = w.score;
  world.time = 0;
  world.players = w.players; world.ball = w.ball; world.possession = w.possession;
  world.goalTimer = 0; world.goalScorer = null; world.message = '';
  world.controlledIndex = w.controlledIndex; world.kickoffTeam = 'home';
  world.events = [];
}

function kickoff(world, team) {
  for (const p of world.players) { p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0; p.hasBall = false; }
  world.ball.x = PITCH.x + PITCH.w / 2; world.ball.y = cy; world.ball.vx = 0; world.ball.vy = 0;
  world.kickoffTeam = team;
  world.possession = team;
  // The kickoff team's striker takes the ball at the centre spot.
  const striker = world.players.find((p) => p.team === team && p.role === 'ST');
  striker.x = world.ball.x - (team === 'home' ? 26 : -26);
  striker.y = cy;
  striker.hasBall = true;
  striker.gainedAt = world.time ?? 0;
  if (team === 'home') setControlled(world, world.players.indexOf(striker));
  else setControlled(world, 4);
}

export function setControlled(world, idx) {
  for (const p of world.players) p.controlled = false;
  world.players[idx].controlled = true;
  world.controlledIndex = idx;
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function nearestTeammate(world, p) {
  let best = null; let bd = Infinity;
  for (const q of world.players) {
    if (q.team !== p.team || q === p) continue;
    const d = dist(p, q);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

function nearestOpponentToBall(world) {
  let best = null; let bd = Infinity;
  for (const q of world.players) {
    if (q.team === world.possession) continue;
    const d = dist(q, world.ball);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

function shootAt(world, p, tx, ty, power) {
  const dx = tx - world.ball.x; const dy = ty - world.ball.y;
  const len = Math.hypot(dx, dy) || 1;
  world.ball.vx = (dx / len) * power;
  world.ball.vy = (dy / len) * power;
  p.hasBall = false;
  world.possession = 'none';
  sound.kick();
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x; const dy = ty - p.y;
  const len = Math.hypot(dx, dy);
  if (len < 4) { p.vx = 0; p.vy = 0; return; }
  p.vx = (dx / len) * speed;
  p.vy = (dy / len) * speed;
  p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER_R, PITCH.x + PITCH.w - PLAYER_R);
  p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER_R, PITCH.y + PITCH.h - PLAYER_R);
}

// --- Attacking AI: a non-controlled carrier dribbles at the goal, passes to a
// better-placed teammate when pressed, and shoots at the far corner in range.
function attackGoalX(team) { return team === 'home' ? PITCH.x + PITCH.w : PITCH.x; }

function nearestOpponent(world, p) {
  let best = null; let bd = Infinity;
  for (const q of world.players) {
    if (q.team === p.team) continue;
    const d = dist(p, q);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

function bestPassTarget(world, p) {
  const gx = attackGoalX(p.team);
  const dGoal = Math.hypot(gx - p.x, cy - p.y);
  let best = null; let bestScore = -Infinity;
  for (const q of world.players) {
    if (q.team !== p.team || q === p || q.role === 'GK') continue;
    const qGoal = Math.hypot(gx - q.x, cy - q.y);
    let nearestOpp = Infinity;
    for (const o of world.players) {
      if (o.team === p.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(o, q));
    }
    // Prefer a teammate who is further upfield and has space around them.
    const score = (dGoal - qGoal) + nearestOpp * 0.8;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  return { target: best, score: bestScore };
}

// A pass aimed where the receiver will be when the ball arrives, so a pass to
// a moving teammate connects instead of rolling past them.
function passTo(world, p, mate) {
  const flight = dist(p, mate) / PASS_POWER;
  shootAt(world, p, mate.x + mate.vx * flight, mate.y + mate.vy * flight, PASS_POWER);
  sound.pass();
}

function carrierAI(world, p, dt) {
  // A goalkeeper who smothers the ball distributes it — never dribbles out.
  if (p.role === 'GK') {
    const { target } = bestPassTarget(world, p);
    const mate = target ?? nearestTeammate(world, p);
    if (mate) passTo(world, p, mate);
    p.aiNext = world.time + 0.6;
    return;
  }
  const gx = attackGoalX(p.team);
  const dGoal = Math.hypot(gx - p.x, cy - p.y);
  if (world.time >= (p.aiNext ?? 0)) {
    p.aiNext = world.time + 0.35 + Math.random() * 0.25;
    const opp = nearestOpponent(world, p);
    const oppDist = opp ? dist(opp, p) : Infinity;
    if (dGoal < 300) {
      p.aiPlan = 'shoot';
    } else {
      const { target, score } = bestPassTarget(world, p);
      // Pass when pressed, or when a teammate is clearly better placed.
      if (target && (oppDist < 85 || score > 120) && Math.random() < 0.6) {
        p.aiPlan = 'pass'; p.aiTarget = target;
      } else {
        p.aiPlan = 'dribble';
      }
    }
  }
  if (p.aiPlan === 'shoot') {
    const gk = world.players.find((q) => q.team !== p.team && q.role === 'GK');
    const aimY = gk && gk.y > cy ? mouthTop + 18 : mouthBot - 18; // far corner
    shootAt(world, p, gx + (p.team === 'home' ? GOAL_DEPTH : -GOAL_DEPTH), aimY, SHOOT_POWER);
    p.aiPlan = 'dribble'; p.aiNext = world.time + 0.6;
    return;
  }
  if (p.aiPlan === 'pass' && p.aiTarget) {
    passTo(world, p, p.aiTarget);
    p.aiPlan = 'dribble'; p.aiNext = world.time + 0.6;
    return;
  }
  // Dribble at the goal, sidestepping the nearest defender.
  const opp = nearestOpponent(world, p);
  let ty = cy + clamp(p.y - cy, -70, 70) * 0.5;
  if (opp && dist(opp, p) < 120) ty += p.y >= opp.y ? 80 : -80;
  moveToward(p, gx, clamp(ty, PITCH.y + 30, PITCH.y + PITCH.h - 30), PLAYER_SPEED * 0.92, dt);
}

export function update(world, input, dt) {
  if (world.state === 'title') {
    if (input.anyKey) { startMatch(world); input.anyKey = false; }
    return;
  }
  if (world.state === 'end') {
    if (input.anyKey) { input.anyKey = false; restart(world); startMatch(world); }
    return;
  }
  if (world.state === 'goal') {
    world.goalTimer -= dt;
    // Ball rests in the net; players jog back.
    if (world.goalTimer <= 0) {
      kickoff(world, world.goalScorer === 'home' ? 'away' : 'home');
      world.state = 'play';
      world.goalScorer = null;
    }
    return;
  }

  // --- play ---
  world.clock -= dt;
  world.time = (world.time ?? 0) + dt;
  // anyKey only starts the match / rematch; inside play it is consumed so a
  // stale keypress can never skip the full-time screen.
  input.anyKey = false;
  if (world.clock <= 0) {
    world.clock = 0;
    world.state = 'end';
    world.message = world.score.home === world.score.away
      ? 'FULL TIME — IT\'S A DRAW'
      : `FULL TIME — ${world.score.home > world.score.away ? TEAMS.home.name : TEAMS.away.name} WIN`;
    sound.whistle(true);
    return;
  }

  const me = world.players[world.controlledIndex];

  // Switch controlled player.
  if (input.switchPlayer) {
    input.switchPlayer = false;
    const candidates = world.players
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.team === 'home' && p.role !== 'GK');
    candidates.sort((a, b) => dist(a.p, world.ball) - dist(b.p, world.ball));
    setControlled(world, candidates[0].i);
  }

  // Controlled player movement (keyboard).
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const mlen = Math.hypot(mx, my) || 1;
  me.vx = (mx / mlen) * PLAYER_SPEED * (mx || my ? 1 : 0);
  me.vy = (my / mlen) * PLAYER_SPEED * (mx || my ? 1 : 0);
  me.x = clamp(me.x + me.vx * dt, PITCH.x + PLAYER_R, PITCH.x + PITCH.w - PLAYER_R);
  me.y = clamp(me.y + me.vy * dt, PITCH.y + PLAYER_R, PITCH.y + PITCH.h - PLAYER_R);

  // Mouse click: shoot toward the clicked point if we have the ball.
  if (input.click) {
    const c = input.click; input.click = null;
    if (me.hasBall) shootAt(world, me, c.x, c.y, SHOOT_POWER);
  }
  // Space: shoot at the opponent goal. X: pass to the nearest teammate.
  // Both are latched presses: consume them whether or not the shot/pass
  // fires, so a stale press never fires later.
  if (input.shoot) {
    input.shoot = false;
    if (me.hasBall) {
      const gy = cy + (me.y > cy ? -30 : 30);
      shootAt(world, me, PITCH.x + PITCH.w + GOAL_DEPTH, gy, SHOOT_POWER);
    }
  }
  if (input.pass) {
    input.pass = false;
    if (me.hasBall) {
      const mate = nearestTeammate(world, me);
      if (mate) { shootAt(world, me, mate.x, mate.y, PASS_POWER); sound.pass(); }
    }
  }

  // Dribble: the ball follows its carrier.
  const carrier = world.players.find((p) => p.hasBall);
  if (carrier) {
    world.ball.x = carrier.x + (carrier.team === 'home' ? 20 : -20);
    world.ball.y = carrier.y + 6;
    world.ball.vx = 0; world.ball.vy = 0;
    world.possession = carrier.team;
  } else {
    // Loose ball physics.
    world.ball.x += world.ball.vx * dt;
    world.ball.y += world.ball.vy * dt;
    world.ball.vx *= BALL_FRICTION;
    world.ball.vy *= BALL_FRICTION;
    if (Math.hypot(world.ball.vx, world.ball.vy) < 8) { world.ball.vx = 0; world.ball.vy = 0; }
    // Top/bottom walls bounce.
    if (world.ball.y < PITCH.y + BALL_R) { world.ball.y = PITCH.y + BALL_R; world.ball.vy = Math.abs(world.ball.vy); sound.bounce(); }
    if (world.ball.y > PITCH.y + PITCH.h - BALL_R) { world.ball.y = PITCH.y + PITCH.h - BALL_R; world.ball.vy = -Math.abs(world.ball.vy); sound.bounce(); }
    // Goal posts: bounce off the goal-line wall outside the mouth.
    const leftLine = PITCH.x - BALL_R;
    const rightLine = PITCH.x + PITCH.w + BALL_R;
    if (world.ball.x < PITCH.x && (world.ball.y < mouthTop || world.ball.y > mouthBot)) {
      world.ball.x = PITCH.x + BALL_R; world.ball.vx = Math.abs(world.ball.vx); sound.bounce();
    }
    if (world.ball.x > PITCH.x + PITCH.w && (world.ball.y < mouthTop || world.ball.y > mouthBot)) {
      world.ball.x = PITCH.x + PITCH.w - BALL_R; world.ball.vx = -Math.abs(world.ball.vx); sound.bounce();
    }
    // Goal!
    if (world.ball.x < leftLine && world.ball.y > mouthTop && world.ball.y < mouthBot) onGoal(world, 'away');
    else if (world.ball.x > rightLine && world.ball.y > mouthTop && world.ball.y < mouthBot) onGoal(world, 'home');
    // A player who reaches a loose ball takes it — unless they were just
    // tackled off it, so a tackle can actually change possession.
    if (world.state === 'play') {
      for (const p of world.players) {
        if (dist(p, world.ball) < DRIBBLE_DIST && Math.hypot(world.ball.vx, world.ball.vy) < 420
          && world.time >= (p.regainAt ?? 0)) {
          p.hasBall = true;
          p.gainedAt = world.time;
          world.possession = p.team;
          if (p.team === 'home') setControlled(world, world.players.indexOf(p));
          break;
        }
      }
    }
  }

  // --- AI ---
  for (const p of world.players) {
    if (p.controlled) continue; // keyboard moves this player; tackling is below
    if (p.hasBall) { carrierAI(world, p, dt); continue; } // attack: dribble / pass / shoot
    if (p.role === 'GK') {
      // Cut the angle: stand on the bisector between the ball and the goal
      // centre, stepping off the line as the ball closes in.
      const goalX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
      const dir = p.team === 'home' ? 1 : -1;
      const ballDist = Math.abs(world.ball.x - goalX);
      const t = clamp(1 - ballDist / 700, 0.3, 0.92);
      const ty = clamp(cy + (world.ball.y - cy) * t, mouthTop + 8, mouthBot - 8);
      const offLine = clamp((260 - ballDist) / 260, 0, 1) * 70;
      const tx = goalX + dir * (18 + offLine);
      // A struck ball takes time to read: the keeper reacts at half speed to a
      // fast ball, so a placed shot at the far corner beats him while a
      // central one does not. A slow loose ball is smothered at full speed.
      const ballSpeed = Math.hypot(world.ball.vx, world.ball.vy);
      const reactSpeed = world.possession === 'none' && ballSpeed > 400
        ? GK_SPEED * 0.45
        : GK_SPEED;
      moveToward(p, tx, ty, reactSpeed, dt);
      // Save: parry a fast ball flying at this goal when it comes within reach.
      // Central shots get stopped; placed shots at the far corner beat the keeper.
      // The parry clears hard and sideways, so the shooter cannot pick the
      // rebound straight back up and machine-gun the same shot.
      if (world.possession === 'none'
        && world.ball.vx * dir < -250
        && dist(p, world.ball) < PLAYER_R + BALL_R + 4) {
        world.ball.vx = -world.ball.vx * 0.7;
        world.ball.vy = (Math.random() < 0.5 ? -1 : 1) * 260 + (world.ball.y - p.y) * 4;
        world.ball.x = p.x + dir * (PLAYER_R + BALL_R + 14);
        sound.bounce();
      }
      continue;
    }
    if (world.possession === p.team) {
      // Attacking support: drift toward a spot ahead of the ball, spread out.
      const dir = p.team === 'home' ? 1 : -1;
      const tx = clamp(p.homeX + dir * 130 + (world.ball.x - (PITCH.x + PITCH.w / 2)) * 0.25, PITCH.x + 30, PITCH.x + PITCH.w - 30);
      const ty = clamp(p.homeY + (world.ball.y - cy) * 0.3, PITCH.y + 30, PITCH.y + PITCH.h - 30);
      moveToward(p, tx, ty, PLAYER_SPEED * 0.62, dt);
    } else if (world.possession === 'none') {
      // Loose ball: the closest outfielder chases it.
      const chaser = nearestOpponentToBall(world);
      if (chaser === p) moveToward(p, world.ball.x, world.ball.y, PLAYER_SPEED * 0.92, dt);
      else moveToward(p, p.homeX, p.homeY, PLAYER_SPEED * 0.5, dt);
    } else {
      // Defending: the closest outfielder presses the carrier, the rest hold shape.
      const carrier2 = world.players.find((q) => q.hasBall);
      const presser = carrier2
        ? world.players.filter((q) => q.team === p.team && q.role !== 'GK')
          .sort((a, b) => dist(a, carrier2) - dist(b, carrier2))[0]
        : null;
      if (presser === p && carrier2) moveToward(p, carrier2.x, carrier2.y, PLAYER_SPEED * 0.95, dt);
      else {
        const tx = clamp(p.homeX + (world.ball.x - (PITCH.x + PITCH.w / 2)) * 0.2, PITCH.x + 30, PITCH.x + PITCH.w - 30);
        moveToward(p, tx, p.homeY, PLAYER_SPEED * 0.55, dt);
      }
    }
  }

  // Tackle: any outfield defender touching the carrier knocks the ball loose —
  // but not in the first second after the carrier gained it, so kickoff is
  // playable. This runs for every defender, including the human-controlled
  // player, and re-reads the carrier each tick so a shot taken this tick is
  // never cancelled by a stale tackle.
  const liveCarrier = world.players.find((q) => q.hasBall);
  if (liveCarrier) {
    for (const p of world.players) {
      if (p.team === liveCarrier.team || p.role === 'GK') continue;
      if (dist(p, liveCarrier) < PLAYER_R + 12
        && (world.time - (liveCarrier.gainedAt ?? -10)) > 1.0) {
        liveCarrier.hasBall = false;
        liveCarrier.regainAt = world.time + 0.7;
        world.ball.vx = (liveCarrier.team === 'home' ? -1 : 1) * 260;
        world.ball.vy = (p.y > liveCarrier.y ? -1 : 1) * 160;
        world.possession = 'none';
        sound.kick();
        break;
      }
    }
  }
}

function onGoal(world, team) {
  world.score[team] += 1;
  world.goalScorer = team;
  world.state = 'goal';
  world.goalTimer = 2.6;
  world.message = `GOAL! ${TEAMS[team].name} ${world.score.home} – ${world.score.away}`;
  for (const p of world.players) p.hasBall = false;
  sound.goal();
  sound.whistle();
}

export function clockText(world) {
  const s = Math.max(0, Math.ceil(world.clock));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
