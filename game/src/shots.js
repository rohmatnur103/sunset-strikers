// Deterministic staged scenes for screenshots (?shot=start|play|goal|end, ?seed=N).
// Each scene sets the world to a fixed, recognisable moment and the main loop then
// renders it; window.__shotReady is set once the first frame of the scene is drawn.
import { PITCH, MATCH_SECONDS } from './config.js';
import { setControlled } from './world.js';

export function applyShot(world, name, seed) {
  const cy = PITCH.y + PITCH.h / 2;
  const mid = PITCH.x + PITCH.w / 2;
  if (name === 'play') {
    world.state = 'play';
    world.clock = 67;
    world.score = { home: 1, away: 1 };
    // Amber striker on the ball at the edge of the Teal box, a defender closing in.
    const st = world.players[4];
    st.x = PITCH.x + PITCH.w - 240; st.y = cy - 40; st.hasBall = true;
    setControlled(world, 4);
    world.ball.x = st.x + 20; world.ball.y = st.y + 6;
    world.possession = 'home';
    const df = world.players[6];
    df.x = st.x + 90; df.y = st.y + 50;
    const gk = world.players[5];
    gk.x = PITCH.x + PITCH.w - 18; gk.y = cy + 20;
  } else if (name === 'goal') {
    world.state = 'goal';
    world.goalTimer = 2.4;
    world.goalScorer = 'home';
    world.clock = 54; // mid-match goal, 00:54 left
    world.score = { home: 2, away: 1 };
    world.message = 'GOAL! AMBER FC 2 – 1';
    world.ball.x = PITCH.x + PITCH.w + 18; world.ball.y = cy - 10;
    world.players[4].x = PITCH.x + PITCH.w - 260; world.players[4].y = cy - 60;
    for (const p of world.players) p.hasBall = false;
  } else if (name === 'end') {
    world.state = 'end';
    world.clock = 0;
    world.score = { home: 3, away: 2 };
    world.message = 'FULL TIME — AMBER FC WIN';
    world.ball.x = mid; world.ball.y = cy;
  } else {
    // 'start': title screen, teams in formation, ball on the centre spot.
    world.state = 'title';
    world.clock = MATCH_SECONDS;
    world.score = { home: 0, away: 0 };
  }
  void seed;
}
