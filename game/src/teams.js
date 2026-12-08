// teams.js -- the two squads. Amber FC (home, attacks right) against Teal
// United (away, attacks left). Five players a side: one keeper, two
// defenders, one midfielder and one forward, each with a shirt number --
// and each with their own traits, so a forward is genuinely quicker and
// a better finisher than a defender, and the two teams stay mirror images
// of each other: same traits, same spots, no built-in edge either way.
import { PITCH } from './pitch.js';

export const HOME = {
  key: 'home',
  name: 'Amber FC',
  short: 'AMB',
  shirt: '#f59e0b',
  shirtDark: '#b45309',
  socks: '#78350f',
};

export const AWAY = {
  key: 'away',
  name: 'Teal United',
  short: 'TEA',
  shirt: '#14b8a6',
  shirtDark: '#0f766e',
  socks: '#134e4a',
};

export const TEAM_BY_KEY = { home: HOME, away: AWAY };

// Traits by role. Pace scales top speed, shooting tightens a shot's
// spread, tackling raises the chance a tackle comes off. The numbers
// are the same for both teams, so the contest is decided by play.
const ROLE_TRAITS = {
  gk: { pace: 0.95, shooting: 0.7, tackling: 0.8 },
  df: { pace: 0.97, shooting: 0.75, tackling: 1.12 },
  mf: { pace: 1.02, shooting: 0.9, tackling: 1.0 },
  fw: { pace: 1.08, shooting: 1.12, tackling: 0.85 },
};

// Where each shirt lines up for a kickoff, home on the left, away mirrored.
const HOME_SPOTS = {
  1: { x: 96, y: 370, role: 'gk' },
  2: { x: 300, y: 228, role: 'df' },
  3: { x: 300, y: 512, role: 'df' },
  4: { x: 472, y: 370, role: 'mf' },
  5: { x: 606, y: 370, role: 'fw' },
};

function mirrorSpot(spot) {
  return { x: PITCH.left + PITCH.right - spot.x, y: spot.y, role: spot.role };
}

export function makePlayer(teamKey, num) {
  const team = TEAM_BY_KEY[teamKey];
  const spot = teamKey === 'home' ? HOME_SPOTS[num] : mirrorSpot(HOME_SPOTS[num]);
  const traits = ROLE_TRAITS[spot.role];
  return {
    id: teamKey + num,
    team: teamKey,
    num,
    role: spot.role,
    teamDef: team,
    // home base, used for off-ball positioning
    baseX: spot.x,
    baseY: spot.y,
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    // direction the player faces; the ball sits just ahead of it
    faceX: teamKey === 'home' ? 1 : -1,
    faceY: 0,
    // per-player traits: pace, finishing and tackling by role
    pace: traits.pace,
    shooting: traits.shooting,
    tackling: traits.tackling,
    // sprint stamina, 0..100; sprinting drains it, resting restores it
    stamina: 100,
    sprinting: false,
    // seconds of change-of-pace burst left after beating a defender
    burstTimer: 0,
    // seconds until this player may try a tackle again
    tackleTimer: 0,
    // seconds this player is staggered after being tackled
    stagger: 0,
    // seconds of invulnerability to a tackle right after receiving a pass
    shieldTimer: 0,
    // AI decision cooldown, so choices are re-made a few times a second
    decideTimer: 0,
    // current steering target while the AI drives this player
    targetX: spot.x,
    targetY: spot.y,
  };
}

export function makeTeams() {
  const players = [];
  for (let num = 1; num <= 5; num += 1) players.push(makePlayer('home', num));
  for (let num = 1; num <= 5; num += 1) players.push(makePlayer('away', num));
  return players;
}

export function keeperOf(players, teamKey) {
  return players.find((p) => p.team === teamKey && p.role === 'gk');
}

export function outfieldersOf(players, teamKey) {
  return players.filter((p) => p.team === teamKey && p.role !== 'gk');
}

export function teammatesOf(players, player) {
  return players.filter((p) => p.team === player.team && p !== player);
}

export function opponentsOf(players, player) {
  return players.filter((p) => p.team !== player.team);
}

// The anchor a player drifts back to when play is elsewhere: its home
// spot, shifted a little towards the ball so the team stays compact.
export function anchorFor(player, ballX, ballY) {
  const pull = 0.22;
  const ax = player.baseX + (ballX - PITCH.cx) * pull;
  const ay = player.baseY + (ballY - PITCH.cy) * pull * 0.5;
  if (player.role === 'gk') return { x: player.baseX, y: player.baseY };
  return { x: ax, y: ay };
}
