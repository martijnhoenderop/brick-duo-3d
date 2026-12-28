/**
 * Procedural Web Audio synthesizer for crisp LEGO brick clicks, boings, boosts,
 * stadium horns, fanfare, and optional playful marimba background beat.
 */
class SoundStudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicEnabled = true;
    this._musicTimer = null;
    this._step = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicEnabled && !this._musicTimer) {
      this._startMusicLoop();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    if (!this.musicEnabled && this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    } else if (this.musicEnabled && this.ctx) {
      this._startMusicLoop();
    }
    return this.musicEnabled;
  }

  _tone(freq, dur, type = 'triangle', vol = 0.14, slideTo = null, delay = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  click() {
    this._tone(640, 0.055, 'triangle', 0.12, 920);
  }

  confirm() {
    this._tone(523.25, 0.08, 'triangle', 0.15, null, 0);
    this._tone(783.99, 0.14, 'triangle', 0.16, null, 0.06);
  }

  back() {
    this._tone(440, 0.08, 'triangle', 0.12, 280);
  }

  jump() {
    this._tone(270, 0.17, 'sine', 0.16, 610);
  }

  dash() {
    this._tone(520, 0.14, 'sawtooth', 0.09, 170);
  }

  special() {
    this._tone(340, 0.1, 'square', 0.09, 880, 0);
    this._tone(680, 0.16, 'triangle', 0.14, 1040, 0.06);
  }

  pickup(combo = 0) {
    const base = 587.33 * Math.pow(1.06, Math.min(combo, 10));
    this._tone(base, 0.09, 'triangle', 0.16, base * 1.25, 0);
    this._tone(base * 1.5, 0.12, 'sine', 0.13, null, 0.05);
  }

  bump() {
    this._tone(160, 0.12, 'sawtooth', 0.15, 72);
  }

  tileCrack() {
    this._tone(310, 0.07, 'square', 0.07, 190);
  }

  splash() {
    this._tone(240, 0.28, 'sawtooth', 0.14, 65);
  }

  countdown(num) {
    this._tone(num > 0 ? 440 : 880, num > 0 ? 0.14 : 0.34, 'triangle', 0.18);
  }

  goal() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this._tone(n, 0.18, 'triangle', 0.17, null, i * 0.08));
  }

  coopClear() {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((n, i) => this._tone(n, 0.16, 'sine', 0.15, null, i * 0.07));
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.1, 0.2, 0.32, 0.48, 0.6];
    notes.forEach((n, i) => this._tone(n, 0.22, 'triangle', 0.17, null, times[i]));
  }

  _startMusicLoop() {
    if (this._musicTimer) return;
    // Playful marimba-style LEGO toyroom loop (subtle volume so SFX shine)
    const melody = [
      523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 0,
      659.25, 0, 783.99, 880.0, 783.99, 0, 523.25, 0,
      587.33, 0, 659.25, 783.99, 880.0, 0, 783.99, 659.25,
      587.33, 523.25, 440.0, 493.88, 523.25, 0, 0, 0,
    ];
    const bass = [130.81, 0, 196.0, 0, 146.83, 0, 196.0, 0];

    this._musicTimer = setInterval(() => {
      if (this.muted || !this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const m = melody[this._step % melody.length];
      const b = bass[this._step % bass.length];
      if (m) this._tone(m, 0.15, 'sine', 0.032);
      if (b) this._tone(b, 0.18, 'triangle', 0.038);
      this._step++;
    }, 185);
  }
}

export const sound = new SoundStudio();
