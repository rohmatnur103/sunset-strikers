// Sunset Strikers — all canvas painting. Reads world state, draws nothing else.
import { W, H, PITCH, GOAL_MOUTH, GOAL_DEPTH, TEAMS, PALETTE, PLAYER_R, BALL_R } from './config.js';
import { clockText } from './world.js';

const cy = PITCH.y + PITCH.h / 2;
const mouthTop = cy - GOAL_MOUTH / 2;
const mouthBot = cy + GOAL_MOUTH / 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  // Mown stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? PALETTE.grassA : PALETTE.grassB;
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - 190;
    ctx.strokeRect(bx, cy - 130, 190, 260);
    const sx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - 80;
    ctx.strokeRect(sx, cy - 70, 80, 140);
    ctx.beginPath();
    ctx.arc(side === 0 ? PITCH.x + 130 : PITCH.x + PITCH.w - 130, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Goals: white frame + net hatch outside each end.
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, mouthTop, GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(gx, mouthTop, GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (i * GOAL_DEPTH) / 4, mouthTop);
      ctx.lineTo(gx + (i * GOAL_DEPTH) / 4, mouthBot);
      ctx.stroke();
    }
  }
}

function drawPlayer(ctx, p) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + PLAYER_R - 2, PLAYER_R, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (p.controlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 16);
    ctx.lineTo(p.x - 7, p.y - PLAYER_R - 26);
    ctx.lineTo(p.x + 7, p.y - PLAYER_R - 26);
    ctx.closePath();
    ctx.fill();
  }
  // Shirt.
  ctx.fillStyle = team.shirt;
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Number.
  ctx.fillStyle = p.team === 'home' ? '#3b2f2f' : '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // GK gloves dot.
  if (p.role === 'GK') {
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(p.x - PLAYER_R - 2, p.y - 6, 3, 0, Math.PI * 2);
    ctx.arc(p.x + PLAYER_R + 2, p.y - 6, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(ctx, ball) {
  // Motion trail so a fast shot reads at speed.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 300) {
    const nx = ball.vx / speed; const ny = ball.vy / speed;
    for (let i = 1; i <= 3; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.30 - i * 0.08})`;
      ctx.beginPath();
      ctx.arc(ball.x - nx * i * 15, ball.y - ny * i * 15, BALL_R - i * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 3, ball.y + BALL_R - 1, BALL_R, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, world) {
  ctx.fillStyle = PALETTE.board;
  roundRect(ctx, W / 2 - 330, 14, 660, 62, 12);
  ctx.fill();
  ctx.fillStyle = PALETTE.boardText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${TEAMS.home.short}  ${world.score.home} – ${world.score.away}  ${TEAMS.away.short}`, W / 2, 38);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(clockText(world), W / 2, 62);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#a7f3d0';
  ctx.textAlign = 'left';
  ctx.fillText('SUNSET STRIKERS · 5-a-side', 24, 45);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fde68a';
  const sideLabel = { title: 'KICK OFF', play: '2:00 match', goal: 'GOAL', end: 'FULL TIME' }[world.state] ?? '';
  ctx.fillText(sideLabel, W - 24, 45);
}

function banner(ctx, title, sub) {
  ctx.fillStyle = 'rgba(10,20,14,0.72)';
  ctx.fillRect(0, H / 2 - 84, W, 168);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, W / 2, H / 2 - 28);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText(sub, W / 2, H / 2 + 32);
}

export function render(ctx, world) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0d1f14';
  ctx.fillRect(0, 0, W, H);
  drawPitch(ctx);
  for (const p of world.players) drawPlayer(ctx, p);
  drawBall(ctx, world.ball);
  drawScoreboard(ctx, world);

  if (world.state === 'title') {
    banner(ctx, 'SUNSET STRIKERS', 'Amber FC vs Teal United — press any key or click to kick off');
    ctx.fillStyle = '#d1fae5';
    ctx.font = '19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD / arrows move · Space shoot · X pass · Click aim a shot · Q switch player', W / 2, H / 2 + 72);
  } else if (world.state === 'goal') {
    banner(ctx, 'GOAL!', `${world.message} — kickoff to follow`);
  } else if (world.state === 'end') {
    banner(ctx, world.message, `Final score ${TEAMS.home.short} ${world.score.home} – ${world.score.away} ${TEAMS.away.short} · press any key for a rematch`);
  }

  // Controls hint, bottom edge.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD move · Space shoot · X pass · Click aim · Q switch · R rematch after full time', W / 2, H - 12);

  const status = document.getElementById('status');
  if (status) {
    status.textContent = world.state === 'play'
      ? `${TEAMS.home.short} ${world.score.home}, ${TEAMS.away.short} ${world.score.away}, ${clockText(world)} remaining`
      : world.message || 'Sunset Strikers';
  }
}
