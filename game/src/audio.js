// audio.js -- every sound in the game is synthesised with WebAudio, so the
// game ships no audio files and never needs the network. Every public
// method is wrapped so a browser without audio (or with it blocked) can
// never throw: silence is always an acceptable fallback. The crowd bed
// is a low looped murmur under the match that swells when the crowd
// roars, so a goal sounds as big as it looks.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.crowdBedGain = null;
    this.crowdBedSrc = null;
  }

  // Create the audio context on first use (called from a user gesture).
  // Returns false when audio is unavailable; never throws.
  ensure() {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
      return true;
    } catch (err) {
      this.enabled = false;
      return false;
    }
  }

  // A short sine thump, lower and louder for a hard kick.
  kick(power) {
    this.tone(95 + power * 40, 0.12, 0.9, 'sine', 140);
  }

  // A light blip for a pass.
  pass() {
    this.tone(520, 0.07, 0.35, 'triangle', 700);
  }

  // A soft click when the ball hits a wall or a post.
  bounce() {
    this.tone(220, 0.05, 0.25, 'square', 300);
  }

  // The crowd murmur under the match: looped filtered noise at a low
  // level, started on kickoff. Never throws, never starts twice.
  crowdBed() {
    try {
      if (!this.ensure()) return;
      if (this.crowdBedSrc) return;
      const buffer = this.noiseBuffer(2);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 500;
      filter.Q.value = 0.4;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.05;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start();
      this.crowdBedSrc = src;
      this.crowdBedGain = gain;
    } catch (err) {
      /* stay silent */
    }
  }

  // Lift or settle the crowd bed: 0 is the murmur, 1 is a roar.
  setCrowdBed(level) {
    try {
      if (!this.crowdBedGain || !this.ctx) return;
      const target = 0.05 + level * 0.16;
      this.crowdBedGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
    } catch (err) {
      /* stay silent */
    }
  }

  // A referee whistle: one short blast, or a long blast at full time.
  whistle(long) {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      this.whistleBlast(now, long ? 0.7 : 0.18);
      if (!long) this.whistleBlast(now + 0.24, 0.18);
    } catch (err) {
      /* stay silent */
    }
  }

  // The crowd roars after a goal: filtered noise that swells and fades.
  cheer() {
    try {
      if (!this.ensure()) return;
      const dur = 1.6;
      const buffer = this.noiseBuffer(dur);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.8, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(now);
      src.stop(now + dur);
    } catch (err) {
      /* stay silent */
    }
  }

  // One whistle blast starting at `when`, lasting `dur` seconds.
  whistleBlast(when, dur) {
    try {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2350, when);
      osc.frequency.setValueAtTime(2150, when + dur / 2);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(0.22, when + 0.02);
      gain.gain.setValueAtTime(0.22, when + dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(when);
      osc.stop(when + dur + 0.02);
    } catch (err) {
      /* stay silent */
    }
  }

  // A tone that slides from `fromHz` to `toHz` over `dur` seconds.
  tone(fromHz, dur, volume, type, toHz) {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(fromHz, now);
      if (toHz) osc.frequency.exponentialRampToValueAtTime(toHz, now + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (err) {
      /* stay silent */
    }
  }

  noiseBuffer(dur) {
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }
}
