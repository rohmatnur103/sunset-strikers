// Tiny synthesized sounds: no audio files, everything is a WebAudio oscillator.
// All calls are guarded so a browser without audio (headless screenshots) never throws.
let ctx = null;

function audio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function blip(freq, dur, type, vol, when = 0) {
  const ac = audio();
  if (!ac) return;
  try {
    const t = ac.currentTime + when;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t + dur);
  } catch { /* sound is decoration, never fatal */ }
}

export const sound = {
  unlock() { audio(); },
  kick() { blip(140, 0.09, 'sine', 0.25); blip(70, 0.12, 'triangle', 0.2, 0.01); },
  pass() { blip(220, 0.06, 'sine', 0.15); },
  bounce() { blip(180, 0.05, 'sine', 0.1); },
  whistle(long = false) {
    blip(2350, long ? 0.7 : 0.25, 'square', 0.08);
    blip(2350, long ? 0.7 : 0.25, 'square', 0.08, long ? 0.8 : 0.3);
    if (long) blip(2350, 0.9, 'square', 0.08, 1.6);
  },
  goal() {
    // rising three-note cheer
    blip(523, 0.16, 'triangle', 0.22);
    blip(659, 0.16, 'triangle', 0.22, 0.15);
    blip(784, 0.35, 'triangle', 0.25, 0.3);
  },
};
