// stats.js -- the match statistics: passes, shots, tackles, saves,
// completions and interceptions, per team. Every pass, shot, tackle
// and save in the game is recorded through here, so the full-time
// screen can show how the match was actually won -- and so a headless
// simulation can tell a goalless stalemate from a lively draw.
// The shape is fixed: the match builds it with freshStats and the
// render reads it with formatMatchStats.
export function freshStats() {
  return {
    passes: 0,
    shots: 0,
    tackles: 0,
    saves: 0,
    shotsBy: { home: 0, away: 0 },
    savesBy: { home: 0, away: 0 },
    tacklesBy: { home: 0, away: 0 },
    passesBy: { home: 0, away: 0 },
    completionsBy: { home: 0, away: 0 },
    interceptionsBy: { home: 0, away: 0 },
  };
}

export function recordPass(stats, teamKey) {
  stats.passes += 1;
  stats.passesBy[teamKey] += 1;
}

export function recordShot(stats, teamKey) {
  stats.shots += 1;
  stats.shotsBy[teamKey] += 1;
}

export function recordTackle(stats, teamKey) {
  stats.tackles += 1;
  stats.tacklesBy[teamKey] += 1;
}

export function recordSave(stats, teamKey) {
  stats.saves += 1;
  stats.savesBy[teamKey] += 1;
}

export function recordCompletion(stats, teamKey) {
  stats.completionsBy[teamKey] += 1;
}

export function recordInterception(stats, teamKey) {
  stats.interceptionsBy[teamKey] += 1;
}

// Pass accuracy for a team, 0..100, or null before any pass is made.
export function passAccuracy(stats, teamKey) {
  const made = stats.passesBy[teamKey];
  if (made <= 0) return null;
  return Math.round((stats.completionsBy[teamKey] / made) * 100);
}

// Short lines for the full-time screen, home first, away second.
export function formatMatchStats(stats) {
  const accHome = passAccuracy(stats, 'home');
  const accAway = passAccuracy(stats, 'away');
  const accLine =
    'Pass accuracy ' +
    (accHome == null ? '-' : accHome + '%') +
    ' - ' +
    (accAway == null ? '-' : accAway + '%');
  return [
    'Shots ' + stats.shotsBy.home + ' - ' + stats.shotsBy.away,
    'Passes ' + stats.passesBy.home + ' - ' + stats.passesBy.away,
    'Tackles ' + stats.tacklesBy.home + ' - ' + stats.tacklesBy.away,
    'Saves ' + stats.savesBy.home + ' - ' + stats.savesBy.away,
    'Interceptions ' + stats.interceptionsBy.home + ' - ' + stats.interceptionsBy.away,
    accLine,
  ];
}

// One line for a headless sim log: the shape of a finished match.
export function matchSummaryLine(state) {
  const s = state.stats;
  return (
    'AMB ' + state.score.home + '-' + state.score.away + ' TEA' +
    ' shots ' + s.shotsBy.home + '-' + s.shotsBy.away +
    ' passes ' + s.passesBy.home + '-' + s.passesBy.away +
    ' tackles ' + s.tacklesBy.home + '-' + s.tacklesBy.away +
    ' saves ' + s.savesBy.home + '-' + s.savesBy.away
  );
}
