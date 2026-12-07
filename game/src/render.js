// render.js — everything the player sees: the sunset sky and the crowd,
// the striped pitch with its markings and goals, the two teams, the ball
// with its trail and shadow, the scoreboard and clock, and the title,
// goal and full-time overlays. Pure drawing over the match state.
import { VIEW, PITCH, PLAYER_RADIUS, BALL_RADIUS, clamp } from './pitch.js';
import { TEAM_BY_KEY } from './teams.js';

const CROWD_COLORS = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}

function drawSky(ctx, state) {
  const sky = ctx.createLinearGradient(0, 0, 0, 96);
  sky.addColorStop(0, '#2b1b4d');
  sky.addColorStop(0.45, '#c2410c');
  sky.addColorStop(1, '#f59e0b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, 96);
  // Low sun over the right touchline.
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(1130, 46, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(253, 230, 138, 0.25)';
  ctx.beginPath();
  ctx.arc(1130, 46, 34, 0, Math.PI * 2);
  ctx.fill();
  // The ground around the pitch stays dark green.
  ctx.fillStyle = '#0b2e1c';
  ctx.fillRect(0, 96, VIEW.width, 4);
  ctx.fillRect(0, PITCH.bottom + 4, VIEW.width, VIEW.height - PITCH.bottom - 4);
  ctx.fillRect(0, 96, PITCH.left - 30, PITCH.bottom - 92);
  ctx.fillRect(PITCH.right + 30, 96, VIEW.width - PITCH.right - 30, PITCH.bottom - 92);
}

function drawCrowd(ctx, state) {
  const bounce = state.crowdExcite > 0 ? 1 : 0;
  const t = state.crowdTime || 0;
  for (let row = 0; row < 2; row += 1) {
    const yBase = row === 0 ? 78 : 668;
    for (let i = 0; i < 64; i += 1) {
      const x = 24 + i * 19.6;
      const color = CROWD_COLORS[(i * 7 + row * 3) % CROWD_COLORS.length];
      const jump = bounce ? Math.abs(Math.sin(t * 9 + i * 0.7)) * 7 * state.crowdExcite : 0;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, yBase - jump, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 10;
  const sw = (PITCH.right - PITCH.left) / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2fae4e' : '#279e44';
    ctx.fillRect(PITCH.left + i * sw, PITCH.top, sw + 1, PITCH.bottom - PITCH.top);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  // Boundary.
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.cx, PITCH.top);
  ctx.lineTo(PITCH.cx, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.left : PITCH.right;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(
      side === 0 ? x0 : x0 - 168,
      PITCH.cy - 158,
      168,
      316,
    );
    ctx.strokeRect(side === 0 ? x0 : x0 - 66, PITCH.cy - 92, 66, 184);
    ctx.beginPath();
    ctx.arc(x0 + dir * 112, PITCH.cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.left, PITCH.top, 0],
    [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI],
    [PITCH.left, PITCH.bottom, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const outer = side === 0 ? PITCH.left - PITCH.goalDepth : PITCH.right;
    const inner = side === 0 ? PITCH.left : PITCH.right;
    const top = PITCH.cy - PITCH.goalHalf;
    const bottom = PITCH.cy + PITCH.goalHalf;
    // Net.
    ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
    ctx.fillRect(Math.min(outer, inner), top, PITCH.goalDepth, bottom - top);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.lineWidth = 1;
    for (let x = Math.min(outer, inner) + 5; x < Math.max(outer, inner); x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.stroke();
    }
    for (let y = top + 8; y < bottom; y += 10) {
      ctx.beginPath();
      ctx.moveTo(Math.min(outer, inner), y);
      ctx.lineTo(Math.max(outer, inner), y);
      ctx.stroke();
    }
    // Frame.
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(outer, top);
    ctx.lineTo(inner, top);
    ctx.lineTo(inner, bottom);
    ctx.lineTo(outer, bottom);
    ctx.stroke();
  }
}

function drawShadow(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 6, r, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, state, player) {
  const team = TEAM_BY_KEY[player.team];
  drawShadow(ctx, player.x, player.y, PLAYER_RADIUS);
  // Controlled-player ring and marker.
  if (state.match.controlled === player) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - PLAYER_RADIUS - 16);
    ctx.lineTo(player.x - 6, player.y - PLAYER_RADIUS - 26);
    ctx.lineTo(player.x + 6, player.y - PLAYER_RADIUS - 26);
    ctx.closePath();
    ctx.fill();
  }
  // Shirt.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Number.
  ctx.fillStyle = player.team === 'home' ? '#451a03' : '#042f2e';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.num), player.x, player.y + 0.5);
  // A tired player shows a small stamina bar.
  if (player.stamina < 45) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(player.x - 12, player.y + PLAYER_RADIUS + 4, 24, 4);
    ctx.fillStyle = player.stamina < 20 ? '#ef4444' : '#f59e0b';
    ctx.fillRect(player.x - 12, player.y + PLAYER_RADIUS + 4, 24 * (player.stamina / 100), 4);
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  // Fading trail while the ball flies fast.
  for (const t of ball.trail) {
    ctx.fillStyle = 'rgba(255,255,255,' + (t.life * 0.35).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_RADIUS * t.life, 0, Math.PI * 2);
    ctx.fill();
  }
  drawShadow(ctx, ball.x, ball.y, BALL_RADIUS);
  const drawY = ball.y - (ball.z || 0);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, drawY, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(ball.x - 2, drawY - 1, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x - 3, c.y - 2, 6, 4);
  }
}

function drawScoreboard(ctx, state) {
  ctx.fillStyle = 'rgba(2, 20, 12, 0.72)';
  roundRect(ctx, 440, 10, 400, 62, 12);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px system-ui, sans-serif';
  ctx.fillText(
    'AMB ' + state.score.home + ' – ' + state.score.away + ' TEA',
    640,
    30,
  );
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(formatClock(state.timeLeft), 640, 58);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#a7f3d0';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('SUNSET STRIKERS · 5-a-side', 24, 30);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(state.statusLabel, 1256, 30);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(
    'WASD move · Space shoot · X pass · Click aim · Q switch · R rematch after full time',
    640,
    706,
  );
}

function drawOverlay(ctx, title, subtitle, hint) {
  ctx.fillStyle = 'rgba(2, 20, 12, 0.62)';
  ctx.fillRect(PITCH.left, 268, PITCH.right - PITCH.left, 204);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(title, 640, 316);
  ctx.fillStyle = '#ffffff';
  ctx.font = '26px system-ui, sans-serif';
  ctx.fillText(subtitle, 640, 372);
  if (hint) {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(hint, 640, 414);
  }
}

function drawOverlays(ctx, state) {
  if (state.status === 'title') {
    drawOverlay(
      ctx,
      'SUNSET STRIKERS',
      'Amber FC vs Teal United — press any key or click to kick off',
      'WASD / arrows move · Space shoot · X pass · Click aim a shot · Q switch player',
    );
  } else if (state.status === 'goal') {
    const scorer = state.goalTeam === 'home' ? 'AMBER FC' : 'TEAL UNITED';
    drawOverlay(
      ctx,
      'GOAL!',
      'GOAL! ' + scorer + ' ' + state.score.home + ' – ' + state.score.away + ' — kickoff to follow',
      null,
    );
  } else if (state.status === 'end') {
    const winner =
      state.score.home > state.score.away
        ? 'AMBER FC WIN'
        : state.score.away > state.score.home
          ? 'TEAL UNITED WIN'
          : 'DRAW';
    drawOverlay(
      ctx,
      'FULL TIME — ' + winner,
      'Final score AMB ' + state.score.home + ' – ' + state.score.away + ' TEA · press any key for a rematch',
      null,
    );
  }
}

export function drawScene(ctx, state) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawSky(ctx, state);
  drawPitch(ctx);
  drawGoals(ctx);
  drawCrowd(ctx, state);
  for (const p of state.players) drawPlayer(ctx, state, p);
  drawBall(ctx, state);
  drawConfetti(ctx, state);
  drawScoreboard(ctx, state);
  drawOverlays(ctx, state);
}

export { formatClock };
