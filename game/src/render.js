// render.js -- everything the player sees: the sunset sky and the crowd,
// the striped pitch with its markings and goals, the two teams, the ball
// with its trail and shadow, the scoreboard and clock, and the title,
// goal and full-time overlays. Pure drawing over the match state.
// The frame is built to read at a glance when shrunk: a big ball with
// a hard outline, numbered shirts, a scoreboard that always shows the
// score and the clock, and overlays that sit in a panel instead of
// hiding the pitch.
import { VIEW, PITCH, PLAYER_RADIUS, BALL_RADIUS } from './pitch.js';
import { TEAM_BY_KEY } from './teams.js';
import { crowdJumpHeight, crowdWaveOffset, crowdExcitementLevel } from './crowd.js';
import { formatMatchStats } from './stats.js';
import { isWinded } from './stamina.js';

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

// The crowd reacts to the game: calm fans sway, buzzing fans bounce,
// and a roaring stand jumps in a wave with scarves in the air.
function drawCrowd(ctx, state) {
  const mood = crowdExcitementLevel(state);
  for (let row = 0; row < 2; row += 1) {
    const yBase = row === 0 ? 78 : 668;
    for (let i = 0; i < 64; i += 1) {
      const x = 24 + i * 19.6 + crowdWaveOffset(state, i);
      const color = CROWD_COLORS[(i * 7 + row * 3) % CROWD_COLORS.length];
      const jump = crowdJumpHeight(state, i);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, yBase - jump, 5, 0, Math.PI * 2);
      ctx.fill();
      // A roaring fan throws their arms up.
      if (mood === 'roaring' && (i * 7 + row * 3) % 5 === 0) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 4, yBase - jump - 3);
        ctx.lineTo(x - 7, yBase - jump - 11);
        ctx.moveTo(x + 4, yBase - jump - 3);
        ctx.lineTo(x + 7, yBase - jump - 11);
        ctx.stroke();
      }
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
  // Penalty boxes, six-yard boxes and the penalty arc, both ends.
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
    // The D: an arc outside the box, centred on the penalty spot.
    ctx.beginPath();
    ctx.arc(x0 + dir * 112, PITCH.cy, 58, dir > 0 ? -Math.PI / 3 : Math.PI * 2 / 3, dir > 0 ? Math.PI / 3 : Math.PI * 4 / 3);
    ctx.stroke();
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
    // Frame, with a bright crossbar.
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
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
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - PLAYER_RADIUS - 17);
    ctx.lineTo(player.x - 6, player.y - PLAYER_RADIUS - 27);
    ctx.lineTo(player.x + 6, player.y - PLAYER_RADIUS - 27);
    ctx.closePath();
    ctx.fill();
  }
  // Shirt with a darker trim ring.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 3;
  ctx.stroke();
  // A small facing tick, so a dribbling player reads as moving.
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(player.x + player.faceX * (PLAYER_RADIUS - 4), player.y + player.faceY * (PLAYER_RADIUS - 4));
  ctx.lineTo(player.x + player.faceX * (PLAYER_RADIUS + 4), player.y + player.faceY * (PLAYER_RADIUS + 4));
  ctx.stroke();
  // Number.
  ctx.fillStyle = player.team === 'home' ? '#451a03' : '#042f2e';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.num), player.x, player.y + 0.5);
  // A winded player shows a stamina bar: the controlled player and the
  // carrier always, anyone else once they are running on empty.
  const showBar = isWinded(player) && (state.match.controlled === player || state.ball.owner === player);
  if (showBar) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(player.x - 14, player.y + PLAYER_RADIUS + 5, 28, 5);
    ctx.fillStyle = player.stamina < 20 ? '#ef4444' : '#f59e0b';
    ctx.fillRect(player.x - 14, player.y + PLAYER_RADIUS + 5, 28 * (player.stamina / 100), 5);
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  // Fading trail while the ball flies fast, brighter than before so a
  // shot reads as a shot even in a small screenshot.
  for (const t of ball.trail) {
    ctx.fillStyle = 'rgba(255,255,255,' + (t.life * 0.5).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_RADIUS * t.life, 0, Math.PI * 2);
    ctx.fill();
  }
  drawShadow(ctx, ball.x, ball.y, BALL_RADIUS);
  const drawY = ball.y - (ball.z || 0);
  // A fast ball gets a glow ring, so it reads at speed.
  if (speed > 380) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ball.x, drawY, BALL_RADIUS + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, drawY, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(ball.x - 2, drawY - 1, 3, 0, Math.PI * 2);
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
  // Team colour chips beside the score, so the kits read at a glance.
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(468, 30, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14b8a6';
  ctx.beginPath();
  ctx.arc(812, 30, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px system-ui, sans-serif';
  ctx.fillText(
    'AMB ' + state.score.home + ' - ' + state.score.away + ' TEA',
    640,
    30,
  );
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(formatClock(state.timeLeft), 640, 58);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#a7f3d0';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('SUNSET STRIKERS - 5-a-side', 24, 30);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(state.statusLabel, 1256, 30);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(
    'WASD move - Space shoot - X pass - Click aim - Q switch - R rematch after full time',
    640,
    706,
  );
}

// Overlays sit in a centred panel now, not a band across the whole
// pitch, so the game stays visible around the message.
function drawOverlay(ctx, title, subtitle, hint, extraLines) {
  const panelW = 780;
  const panelH = extraLines && extraLines.length ? 236 : 204;
  const panelX = (VIEW.width - panelW) / 2;
  const panelY = 258;
  ctx.fillStyle = 'rgba(2, 20, 12, 0.68)';
  roundRect(ctx, panelX, panelY, panelW, panelH, 16);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(title, 640, panelY + 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = '26px system-ui, sans-serif';
  ctx.fillText(subtitle, 640, panelY + 114);
  let y = panelY + 156;
  if (hint) {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(hint, 640, y);
    y += 34;
  }
  if (extraLines) {
    ctx.fillStyle = '#a7f3d0';
    ctx.font = '17px system-ui, sans-serif';
    for (const line of extraLines) {
      ctx.fillText(line, 640, y);
      y += 26;
    }
  }
}

function drawOverlays(ctx, state) {
  if (state.status === 'title') {
    drawOverlay(
      ctx,
      'SUNSET STRIKERS',
      'Amber FC vs Teal United - press any key or click to kick off',
      'WASD / arrows move - Space shoot - X pass - Click aim a shot - Q switch player',
      null,
    );
  } else if (state.status === 'goal') {
    const scorer = state.goalTeam === 'home' ? 'AMBER FC' : 'TEAL UNITED';
    drawOverlay(
      ctx,
      'GOAL!',
      scorer + ' ' + state.score.home + ' - ' + state.score.away + ' - kickoff to follow',
      null,
      null,
    );
  } else if (state.status === 'end') {
    const winner =
      state.score.home > state.score.away
        ? 'AMBER FC WIN'
        : state.score.away > state.score.home
          ? 'TEAL UNITED WIN'
          : 'DRAW';
    const statsLines = formatMatchStats(state.stats);
    drawOverlay(
      ctx,
      'FULL TIME - ' + winner,
      'Final score AMB ' + state.score.home + ' - ' + state.score.away + ' TEA - press any key for a rematch',
      null,
      [statsLines[0] + '  -  ' + statsLines[1], statsLines[2] + '  -  ' + statsLines[3] + '  -  ' + statsLines[5]],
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
