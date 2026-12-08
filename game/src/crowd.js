// crowd.js -- the crowd that reacts to the ball crossing the line.
// The stands hold two rows of fans top and bottom of the screen. Most
// of the match they murmur: a gentle sway. A shot on goal lifts them
// to buzzing, a save drops them to a groan, and a goal sends them
// roaring -- jumping in a wave, scarves up, confetti in the air --
// for a couple of seconds before they settle again. The render reads
// the mood and the wave from here; the match drives it from events.
export const CROWD_MOODS = ['calm', 'buzzing', 'roaring'];

// One tick of crowd: excitement fades, the wave keeps travelling.
export function updateCrowd(state, dt) {
  state.crowdTime += dt;
  if (state.crowdExcite > 0) {
    state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.35);
  }
}

// A goal: the whole stand erupts. Called by the match on every goal.
export function crowdRoarOnGoal(state) {
  state.crowdExcite = 1;
}

// A big save: half a roar -- the crowd gasps, then settles.
export function crowdMurmurOnSave(state) {
  state.crowdExcite = Math.max(state.crowdExcite, 0.55);
}

// A shot fizzing at goal: the crowd rises, waiting to see it land.
export function crowdBuzzOnShot(state) {
  state.crowdExcite = Math.max(state.crowdExcite, 0.4);
}

// The crowd's mood right now, for the render and the sounds.
export function crowdExcitementLevel(state) {
  if (state.crowdExcite >= 0.75) return 'roaring';
  if (state.crowdExcite >= 0.3) return 'buzzing';
  return 'calm';
}

// How high fan i jumps this frame: a travelling wave while roaring,
// a small bounce while buzzing, still while calm.
export function crowdJumpHeight(state, i) {
  if (state.crowdExcite <= 0) return 0;
  const t = state.crowdTime || 0;
  const wave = Math.abs(Math.sin(t * 9 + i * 0.7));
  return wave * 7 * state.crowdExcite;
}

// Side-to-side sway of fan i: the stand ripples even between goals.
export function crowdWaveOffset(state, i) {
  const t = state.crowdTime || 0;
  return Math.sin(t * 1.6 + i * 0.35) * 2.5;
}

// True while the crowd is loud enough to lift the home side: a roaring
// stand is worth a little extra legs for the team that just scored.
// (Cosmetic in the render; the match never lets it change the score.)
export function crowdIsRoaring(state) {
  return crowdExcitementLevel(state) === 'roaring';
}
