// rng.js — a tiny seeded random generator so every match and every
// staged screenshot scene plays back the same way twice.
// mulberry32: small, fast, and deterministic for a fixed seed.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Random float in [min, max).
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// True with probability p (0..1).
export function chance(rng, p) {
  return rng() < p;
}

// Pick one element of an array at random.
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length) % items.length];
}
