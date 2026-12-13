// audio.js — tiny WebAudio beeps, no audio files. All synthesized.
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch (e) {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  beep(freq, dur, type, gainValue) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(gainValue || 0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch (e) {
      // Sound is garnish; a failure must never break the game.
    }
  }

  select() { this.beep(660, 0.07, 'triangle', 0.06); }
  move() { this.beep(440, 0.09, 'sine', 0.06); this.beep(550, 0.07, 'sine', 0.05); }
  hit() { this.beep(220, 0.12, 'square', 0.07); this.beep(160, 0.14, 'square', 0.06); }
  miss() { this.beep(330, 0.16, 'sawtooth', 0.05); this.beep(240, 0.2, 'sawtooth', 0.04); }
  heal() { this.beep(520, 0.12, 'sine', 0.06); this.beep(780, 0.16, 'sine', 0.05); }
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.beep(f, 0.18, 'triangle', 0.07), i * 130)); }
  lose() { [400, 320, 240, 160].forEach((f, i) => setTimeout(() => this.beep(f, 0.2, 'sawtooth', 0.05), i * 150)); }
}
