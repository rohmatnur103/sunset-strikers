// stamina.js -- sprint stamina: the resource that makes pressing and
// chasing a decision instead of a default. Sprinting drains it fast,
// jogging and standing restore it slowly, and a tired player runs
// noticeably slower, so a team that sprints everywhere fades late in
// the match and a fresh substitute run -- a burst past a defender --
// matters. The match clock is two minutes, so stamina shapes the
// whole second half, not just one chase.
export const SPRINT_DRAIN_PER_SECOND = 20;
export const STAMINA_RECOVER_PER_SECOND = 11;
export const EXHAUSTED_BELOW = 1;
export const WINDED_BELOW = 35;

// Top-speed factor from stamina: a fresh player runs at full pace, an
// empty one at 72%. Sprinting on empty is impossible.
export function staminaSpeedFactor(player) {
  return 0.72 + 0.28 * (player.stamina / 100);
}

// Spend stamina for one tick of sprinting. Returns true while the
// player can keep sprinting; false the moment the tank hits empty.
export function spendSprintStamina(player, dt, moving) {
  if (!moving) return true;
  player.stamina = Math.max(0, player.stamina - SPRINT_DRAIN_PER_SECOND * dt);
  if (player.stamina <= 0) {
    player.sprinting = false;
    return false;
  }
  return true;
}

// Rest restores stamina: walking, standing and jogging all recover.
export function recoverStamina(player, dt) {
  player.stamina = Math.min(100, player.stamina + STAMINA_RECOVER_PER_SECOND * dt);
}

// True when the player has nothing left to sprint with.
export function isExhausted(player) {
  return player.stamina <= EXHAUSTED_BELOW;
}

// True when the player is visibly winded: the render shows their bar.
export function isWinded(player) {
  return player.stamina < WINDED_BELOW;
}

// A short burst of extra pace after beating a defender: the reward for
// a good dribble is a yard of space, not just keeping the ball.
export function startBurst(player, seconds) {
  player.burstTimer = Math.max(player.burstTimer, seconds);
}

export function burstSpeedFactor(player) {
  return player.burstTimer > 0 ? 1.12 : 1;
}

export function tickBurst(player, dt) {
  if (player.burstTimer > 0) player.burstTimer = Math.max(0, player.burstTimer - dt);
}
