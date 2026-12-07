// Sunset Strikers — tuning, palette and layout. All numbers in canvas pixels (1280x720).
export const W = 1280;
export const H = 720;

// Pitch rectangle (the scoreboard bar sits above it).
export const PITCH = { x: 60, y: 96, w: 1160, h: 564 };
export const GOAL_MOUTH = 150; // goal mouth height, centred on the pitch middle
export const GOAL_DEPTH = 34;

export const MATCH_SECONDS = 120; // a 2:00 match

export const TEAMS = {
  home: { name: 'AMBER FC', short: 'AMB', shirt: '#f5a623', trim: '#7a4a00', shorts: '#3b2f2f' },
  away: { name: 'TEAL UTD', short: 'TEA', shirt: '#14b8a6', trim: '#065f46', shorts: '#134e4a' },
};

export const PALETTE = {
  grassA: '#3f9e4d',
  grassB: '#379144',
  line: 'rgba(255,255,255,0.9)',
  board: '#10231a',
  boardText: '#f8fafc',
  banner: '#f5a623',
};

// Formation spots (fractions of pitch width/height), home attacks right, away attacks left.
// Order: goalkeeper, defender, defender, midfielder, striker.
export const FORMATION = [
  { fx: 0.05, fy: 0.50, role: 'GK' },
  { fx: 0.24, fy: 0.25, role: 'DF' },
  { fx: 0.24, fy: 0.75, role: 'DF' },
  { fx: 0.46, fy: 0.50, role: 'MF' },
  { fx: 0.66, fy: 0.50, role: 'ST' },
];

export const PLAYER_R = 15;
export const BALL_R = 9;
export const PLAYER_SPEED = 265;
export const GK_SPEED = 300;
export const BALL_FRICTION = 0.985; // per tick at 60Hz
export const SHOOT_POWER = 780;
export const PASS_POWER = 520;
export const DRIBBLE_DIST = 24;
