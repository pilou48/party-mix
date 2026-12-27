/**
 * SBEUL PARTY — Gestionnaire Audio (Boucles MP3 + Synthétiseur Web Audio API)
 */

class AudioManager {
  constructor() {
    this.muted = false;
    this.ctx = null;
    this.currentBgmName = null;
    this.bgmAudio = new Audio();
    this.bgmAudio.loop = true;
    this.bgmAudio.volume = 0.45;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    this.bgmAudio.muted = this.muted;
    return this.muted;
  }

  playBgm(filename, volume = 0.45) {
    if (!filename) return;
    this.bgmAudio.volume = volume;
    if (this.currentBgmName === filename && !this.bgmAudio.paused) return;
    this.currentBgmName = filename;
    this.bgmAudio.src = `assets/audio/${filename}`;
    this.bgmAudio.muted = this.muted;
    this.bgmAudio.play().catch(() => {});
  }

  stopBgm() {
    this.bgmAudio.pause();
    this.currentBgmName = null;
  }

  setBgmVolume(vol) {
    this.bgmAudio.volume = Math.max(0, Math.min(1, vol));
  }

  // --- SYNTHÉTISEUR WEB AUDIO API ---

  tone(freq, dur, type = "triangle", delay = 0, gainVal = 0.18) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playSfx(type) {
    switch (type) {
      case "click":
        this.tone(620, 0.08, "sine", 0, 0.12);
        break;
      case "buzz":
        this.tone(440, 0.12, "square", 0, 0.2);
        this.tone(880, 0.18, "square", 0.08, 0.2);
        break;
      case "flash":
        this.tone(980, 0.15, "sawtooth", 0, 0.22);
        break;
      case "tick":
        this.tone(800, 0.05, "square", 0, 0.1);
        break;
      case "jam":
        this.tone(320 + Math.random() * 600, 0.2, "sawtooth", 0, 0.18);
        break;
      case "win":
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, "triangle", i * 0.09, 0.2));
        break;
      case "fail":
        [330, 293, 246].forEach((f, i) => this.tone(f, 0.22, "sawtooth", i * 0.12, 0.16));
        break;
      case "boom":
        this.tone(120, 0.45, "sawtooth", 0, 0.3);
        this.tone(65, 0.6, "square", 0.05, 0.28);
        break;
    }
  }

  playBetsJingle() {
    const notes = [392, 440, 494, 523, 587, 659, 784, 659, 784, 1046];
    notes.forEach((f, i) => this.tone(f, 0.16, "triangle", i * 0.18, 0.16));
  }

  playScoresJingle() {
    const notes = [523, 659, 784, 659, 784, 1046];
    notes.forEach((f, i) => this.tone(f, 0.22, "triangle", i * 0.14, 0.18));
  }

  playWheelJingle(type) {
    if (type === "bonus") {
      [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.2, "sine", i * 0.1, 0.2));
    } else if (type === "trap") {
      [392, 370, 349, 311, 261].forEach((f, i) => this.tone(f, 0.22, "sawtooth", i * 0.12, 0.18));
    } else {
      [440, 554, 659, 880, 659, 880].forEach((f, i) => this.tone(f, 0.16, "triangle", i * 0.1, 0.18));
    }
  }

  playVictoryJingle() {
    const fanfare = [523, 523, 523, 659, 784, 659, 784, 1046];
    const times = [0, 0.15, 0.3, 0.45, 0.65, 0.9, 1.05, 1.25];
    fanfare.forEach((f, i) => this.tone(f, 0.35, "triangle", times[i], 0.24));
  }
}

export const audio = new AudioManager();
