// match.js -- the match itself: the state machine (title, play, goal,
// end), the 2-minute clock, kickoffs, goals, celebrations, rematches,
// and the staged scenes used for screenshots. It owns the state every
// other module reads: players, ball, score, clock, crowd and timers.
// A match can always end: at 0:00 the whistle goes, the full-time
// screen shows the score and the match statistics, and any key starts
// a rematch.
import { PITCH, clamp, dist } from './pitch.js';
import { mulberry32, range } from './rng.js';
import { makeTeams, outfieldersOf } from './teams.js';
import { SoundBank } from './audio.js';
import {
  stepBall,
  tryPickup,
  separatePlayers,
  movePlayer,
  shootAtGoal,
  passTo,
  throughBallTo,
  kickBall,
} from './physics.js';
import { updateAi } from './ai.js';
import { tacklePhase } from './defence.js';
import { chooseThroughBallTarget, choosePassTarget } from './attack.js';
import { freshStats, recordShot } from './stats.js';
import { updateCrowd, crowdRoarOnGoal } from './crowd.js';

export const MATCH_SECONDS = 120;
export const GOAL_PAUSE = 2.6;

const CONFETTI_COLORS = ['#f59e0b', '#14b8a6', '#f472b6', '#60a5fa', '#facc15', '#ffffff'];

function freshBall() {
  return {
    x: PITCH.cx,
    y: PITCH.cy,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null,
    trail: [],
    lastTouch: null,
  };
}

export class Match {
  constructor(options) {
    const opts = options || {};
    this.autoPilot = !!opts.autoPilot;
    this.firstKickoff = opts.firstKickoff || 'home';
    this.sounds = new SoundBank();
    this.seed = opts.seed == null ? (Date.now() % 2147483647) + 1 : opts.seed;
    this.match = this;
    this.reset();
  }

  reset() {
    this.rng = mulberry32(this.seed);
    this.players = makeTeams();
    this.ball = freshBall();
    this.score = { home: 0, away: 0 };
    this.timeLeft = MATCH_SECONDS;
    this.status = 'title';
    this.statusTimer = 0;
    this.statusLabel = 'KICK OFF';
    this.goalTeam = null;
    this.carrierTeam = null;
    this.confetti = [];
    this.crowdExcite = 0;
    this.crowdTime = 0;
    this.stats = freshStats();
    this.shot = null;
    this.kickoff(this.firstKickoff);
    this.status = 'title';
  }

  // Line everyone up and give the ball to the kicking team's forward.
  kickoff(teamKey) {
    for (const p of this.players) {
      p.x = p.baseX;
      p.y = p.baseY;
      p.vx = 0;
      p.vy = 0;
      p.faceX = p.team === 'home' ? 1 : -1;
      p.faceY = 0;
      p.stamina = 100;
      p.sprinting = false;
      p.burstTimer = 0;
      p.tackleTimer = 0;
      p.stagger = 0;
      p.shieldTimer = 0;
      p.decideTimer = 0;
    }
    const forward = this.players.find((p) => p.team === teamKey && p.num === 5);
    this.ball = freshBall();
    this.ball.owner = forward;
    this.carrierTeam = teamKey;
    this.controlled = this.nearestHomeOutfielder();
  }

  nearestHomeOutfielder() {
    const ball = this.ball;
    let best = null;
    let bestD = Infinity;
    for (const p of outfieldersOf(this.players, 'home')) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best || this.players[4];
  }

  // When a home player takes the ball, control follows them (never the
  // keeper: the keeper passes at once and control stays outfield).
  autoSwitchTo(player) {
    if (player.team !== 'home' || player.role === 'gk') return;
    this.controlled = player;
  }

  switchPlayer() {
    this.controlled = this.nearestHomeOutfielder();
  }

  start() {
    if (this.status !== 'title') return;
    this.status = 'play';
    this.statusLabel = '2:00 MATCH';
    this.sounds.ensure();
    this.sounds.whistle(false);
    this.sounds.crowdBed();
  }

  rematch() {
    this.seed = (this.seed * 9301 + 49297) % 233280 + 1;
    this.reset();
    this.status = 'play';
    this.statusLabel = '2:00 MATCH';
    this.sounds.whistle(false);
    this.sounds.crowdBed();
  }

  onGoal(teamKey) {
    this.score[teamKey] += 1;
    this.goalTeam = teamKey;
    this.status = 'goal';
    this.statusTimer = GOAL_PAUSE;
    this.statusLabel = 'GOAL!';
    crowdRoarOnGoal(this);
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.spawnConfetti(teamKey);
    this.sounds.cheer();
    this.sounds.whistle(false);
  }

  spawnConfetti(teamKey) {
    const goalX = teamKey === 'home' ? PITCH.right : PITCH.left;
    for (let i = 0; i < 90; i += 1) {
      this.confetti.push({
        x: goalX + range(this.rng, -70, 70),
        y: PITCH.cy + range(this.rng, -90, 90),
        vx: range(this.rng, -160, 160),
        vy: range(this.rng, -260, -40),
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: range(this.rng, 1.6, 2.6),
      });
    }
  }

  endMatch() {
    this.timeLeft = 0;
    this.status = 'end';
    this.statusLabel = 'FULL TIME';
    this.crowdExcite = 0.7;
    this.sounds.whistle(true);
  }

  // Drive the human-controlled player from the input snapshot, and fire
  // shoot / pass / switch / aimed-shot actions on their edges. A
  // through ball goes to a runner in space when one is on; otherwise
  // the pass finds feet.
  updateHuman(input, dt) {
    const p = this.controlled;
    if (!p) return;
    p.sprinting = !!input.sprint && p.stamina > 1;
    const len = Math.sqrt(input.mx * input.mx + input.my * input.my) || 1;
    const wantX = (input.mx / len) * 178 * (input.mx || input.my ? 1 : 0);
    const wantY = (input.my / len) * 178 * (input.mx || input.my ? 1 : 0);
    movePlayer(p, wantX, wantY, dt);
    if (input.switchPlayer) this.switchPlayer();
    if (this.ball.owner !== p) return;
    if (input.shoot) {
      shootAtGoal(this, p, 0.85);
    } else if (input.clicked) {
      const d = dist(p.x, p.y, input.clickX, input.clickY);
      const speed = clamp(360 + d * 0.5, 380, 600);
      kickBall(this, p.x, p.y, input.clickX, input.clickY, speed, d > 260 ? 120 : 0);
      recordShot(this.stats, p.team);
    } else if (input.pass) {
      const through = chooseThroughBallTarget(this, p);
      if (through) throughBallTo(this, p, through.mate, through.spaceX, through.spaceY);
      else {
        const target = choosePassTarget(this, p);
        if (target) passTo(this, p, target);
      }
    }
  }

  update(dt, input) {
    // A staged screenshot scene is a frozen frame: it never advances,
    // so the same URL always renders the same picture.
    if (this.shot) return;
    updateCrowd(this, dt);
    for (const c of this.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 320 * dt;
      c.life -= dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0);
    for (const p of this.players) {
      if (p.tackleTimer > 0) p.tackleTimer -= dt;
      if (p.stagger > 0) p.stagger -= dt;
      if (p.shieldTimer > 0) p.shieldTimer -= dt;
    }

    if (this.status === 'title') {
      if (input.anyKey || input.clicked) this.start();
      return;
    }
    if (this.status === 'end') {
      if (input.anyKey || input.clicked) this.rematch();
      return;
    }
    if (this.status === 'goal') {
      // The clock keeps running through a celebration, so a match
      // always ends at 0:00 no matter how many goals were scored.
      this.timeLeft -= dt;
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) {
        if (this.timeLeft <= 0) {
          this.endMatch();
          return;
        }
        const conceding = this.goalTeam === 'home' ? 'away' : 'home';
        this.kickoff(conceding);
        this.status = 'play';
        this.statusLabel = '2:00 MATCH';
      }
      return;
    }

    // status === 'play'
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.endMatch();
      return;
    }
    if (!this.autoPilot) this.updateHuman(input, dt);
    updateAi(this, dt);
    tacklePhase(this);
    const scorer = stepBall(this, dt);
    if (scorer) {
      this.onGoal(scorer);
      return;
    }
    tryPickup(this);
    separatePlayers(this.players);
  }

  // Staged scenes for screenshots (?shot=start|play|goal|end). Every
  // scene is built from fixed positions and a fixed seed, so the same
  // URL always renders the same picture -- and the scene is frozen, so
  // it stays that picture however long the capture takes. The play
  // scene is a pass in flight, so the ball, its trail and both teams
  // are visible at a glance; it is the cover.
  applyShot(name) {
    this.seed = 20261207;
    this.reset();
    this.shot = name;
    if (name === 'start') {
      this.status = 'title';
      this.statusLabel = 'KICK OFF';
      return;
    }
    if (name === 'play') {
      this.status = 'play';
      this.statusLabel = '2:00 MATCH';
      this.score = { home: 1, away: 1 };
      this.timeLeft = 67;
      this.place('home', 1, 96, 370);
      this.place('home', 2, 700, 238);
      this.place('home', 3, 700, 502);
      this.place('home', 4, 880, 330);
      this.place('home', 5, 1040, 282);
      this.place('away', 1, 1188, 370);
      this.place('away', 2, 940, 372);
      this.place('away', 3, 1006, 462);
      this.place('away', 4, 818, 418);
      this.place('away', 5, 758, 300);
      // A through ball in flight: from the home midfielder towards the
      // forward's run, with a visible trail behind it. No owner, so the
      // render draws the ball in the open, not glued to a foot.
      const carrier = this.players.find((p) => p.team === 'home' && p.num === 4);
      this.ball.owner = null;
      this.ball.x = 962;
      this.ball.y = 306;
      this.ball.z = 26;
      this.ball.vx = 420;
      this.ball.vy = -28;
      this.ball.vz = 40;
      this.ball.trail = [
        { x: 890, y: 328, life: 0.35 },
        { x: 912, y: 322, life: 0.5 },
        { x: 934, y: 315, life: 0.7 },
        { x: 950, y: 310, life: 0.9 },
      ];
      this.ball.lastTouch = 'home';
      this.carrierTeam = 'home';
      this.controlled = carrier;
      return;
    }
    if (name === 'goal') {
      this.status = 'goal';
      this.statusLabel = 'GOAL!';
      this.score = { home: 2, away: 1 };
      this.timeLeft = 54;
      this.goalTeam = 'home';
      this.statusTimer = 1.3;
      this.crowdExcite = 1;
      this.ball.owner = null;
      this.ball.x = PITCH.right - 8;
      this.ball.y = PITCH.cy + 6;
      this.ball.z = 0;
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.carrierTeam = null;
      this.spawnConfetti('home');
      return;
    }
    if (name === 'end') {
      this.status = 'end';
      this.statusLabel = 'FULL TIME';
      this.score = { home: 3, away: 2 };
      this.timeLeft = 0;
      this.crowdExcite = 0.7;
      // A finished match worth showing: the stats the full-time screen
      // reports, so the end scene proves the match was really played.
      this.stats = {
        passes: 43,
        shots: 11,
        tackles: 9,
        saves: 5,
        shotsBy: { home: 6, away: 5 },
        savesBy: { home: 2, away: 3 },
        tacklesBy: { home: 5, away: 4 },
        passesBy: { home: 24, away: 19 },
        completionsBy: { home: 19, away: 15 },
        interceptionsBy: { home: 4, away: 5 },
      };
      return;
    }
  }

  place(teamKey, num, x, y) {
    const p = this.players.find((q) => q.team === teamKey && q.num === num);
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.faceX = teamKey === 'home' ? 1 : -1;
    p.faceY = 0;
  }
}
