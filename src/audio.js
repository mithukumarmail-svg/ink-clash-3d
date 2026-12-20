class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.musicTimer = null;
    this.musicPlaying = false;
    this.musicStep = 0;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.stopMusic();
    } else if (this.musicPlaying) {
      this._scheduleMusicLoop();
    }
    return this.enabled;
  }

  _tone(f1, f2, dur, type = 'sine', gainVal = 0.1, delay = 0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + dur);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  _noise(dur, filterFreq, gainVal = 0.08, delay = 0) {
    if (!this.enabled || !this.ctx) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime + delay;
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
  }

  // Background Music Sequencer (upbeat 132 BPM arcade synth groove)
  startMusic() {
    this.musicPlaying = true;
    this.musicStep = 0;
    this._scheduleMusicLoop();
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  pauseMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  resumeMusic() {
    if (this.musicPlaying && this.enabled && !this.musicTimer) {
      this._scheduleMusicLoop();
    }
  }

  _scheduleMusicLoop() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    if (!this.enabled || !this.musicPlaying) return;

    const bassNotes = [130.81, 130.81, 164.81, 196.0, 146.83, 146.83, 174.61, 196.0];
    const leadNotes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 783.99];

    this.musicTimer = setInterval(() => {
      if (!this.enabled || !this.musicPlaying || !this.ctx || this.ctx.state !== 'running') return;
      const step = this.musicStep % 16;
      const bNote = bassNotes[Math.floor(step / 2) % bassNotes.length];
      if (step % 2 === 0) {
        this._tone(bNote, bNote * 0.98, 0.14, 'triangle', 0.042);
      }
      if (step % 4 === 0) {
        this._tone(110, 42, 0.09, 'sine', 0.055);
      }
      if (step % 4 === 2) {
        this._noise(0.04, 3200, 0.018);
      }
      if (step % 2 === 1) {
        const lNote = leadNotes[step % leadNotes.length];
        this._tone(lNote, lNote, 0.09, 'sine', 0.024);
      }
      this.musicStep++;
    }, 115);
  }

  uiClick() {
    this._tone(640, 820, 0.045, 'sine', 0.06);
  }

  shoot(weaponId = 'blaster') {
    const pv = 0.88 + Math.random() * 0.26; // Natural pitch variation per shot!
    if (weaponId === 'jet') {
      this._tone(420 * pv, 740 * pv, 0.06, 'sine', 0.08);
      this._tone(680 * pv, 260 * pv, 0.08, 'triangle', 0.07, 0.015);
      this._noise(0.045, 2000 * pv, 0.04);
    } else if (weaponId === 'spreader') {
      this._tone(210 * pv, 460 * pv, 0.07, 'sine', 0.1);
      this._tone(340 * pv, 120 * pv, 0.085, 'triangle', 0.08, 0.02);
      this._noise(0.055, 880 * pv, 0.06);
    } else {
      // Bubbly bloop + liquid pop
      this._tone(310 * pv, 590 * pv, 0.05, 'sine', 0.085);
      this._tone(480 * pv, 190 * pv, 0.055, 'triangle', 0.06, 0.015);
      this._noise(0.035, 1400 * pv, 0.04);
    }
  }

  hit() {
    const pv = 0.94 + Math.random() * 0.12;
    this._tone(1020 * pv, 760 * pv, 0.05, 'triangle', 0.16);
    this._tone(1420 * pv, 1680 * pv, 0.045, 'sine', 0.1, 0.02);
  }

  splash() {
    const pv = 0.85 + Math.random() * 0.3;
    this._tone(175 * pv, 340 * pv, 0.045, 'sine', 0.045);
    this._tone(240 * pv, 95 * pv, 0.06, 'sine', 0.04, 0.015);
    this._noise(0.045, 760 * pv, 0.035);
  }

  hurt() {
    this._tone(190, 90, 0.11, 'sawtooth', 0.09);
  }

  transform(toSwim = true) {
    if (toSwim) {
      this._tone(280, 620, 0.1, 'sine', 0.1);
      this._noise(0.07, 1100, 0.05, 0.02);
    } else {
      this._tone(560, 320, 0.09, 'triangle', 0.09);
    }
  }

  swim() {
    this._tone(320, 520, 0.07, 'sine', 0.045);
  }

  jump() {
    this._tone(260, 560, 0.12, 'sine', 0.11);
  }

  jumpPad() {
    this._tone(240, 920, 0.22, 'triangle', 0.14);
    this._tone(480, 1180, 0.16, 'sine', 0.09, 0.05);
  }

  bombThrow() {
    this._tone(320, 480, 0.09, 'sine', 0.08);
  }

  bomb() {
    this._tone(160, 38, 0.3, 'sawtooth', 0.2);
    this._noise(0.24, 420, 0.16);
  }

  splat() {
    const pv = 0.92 + Math.random() * 0.16;
    this._tone(340 * pv, 110 * pv, 0.18, 'triangle', 0.14);
    this._tone(587 * pv, 880 * pv, 0.12, 'sine', 0.13, 0.04);
    this._tone(880 * pv, 1175 * pv, 0.14, 'triangle', 0.11, 0.09);
    this._noise(0.12, 1100, 0.07);
  }

  playerOut() {
    [440, 349, 261, 174].forEach((n, i) => this._tone(n, n * 0.9, 0.14, 'sawtooth', 0.12, i * 0.08));
  }

  respawn() {
    [392, 523, 659, 784].forEach((n, i) => this._tone(n, n * 1.02, 0.11, 'triangle', 0.11, i * 0.06));
  }

  special() {
    this._tone(440, 880, 0.14, 'triangle', 0.15, 0);
    this._tone(660, 1180, 0.18, 'triangle', 0.15, 0.08);
  }

  specialReady() {
    this._tone(587, 880, 0.1, 'triangle', 0.13, 0);
    this._tone(880, 1175, 0.14, 'sine', 0.14, 0.07);
  }

  countdown(isGo = false) {
    if (isGo) {
      this._tone(523, 1046, 0.18, 'triangle', 0.16, 0);
      this._tone(784, 1318, 0.2, 'sine', 0.12, 0.05);
    } else {
      this._tone(440, 440, 0.11, 'triangle', 0.12, 0);
    }
  }

  corePickup() {
    this._tone(440, 880, 0.12, 'triangle', 0.15, 0);
    this._tone(659, 1175, 0.14, 'sine', 0.12, 0.06);
  }

  coreDrop() {
    this._tone(480, 210, 0.18, 'sawtooth', 0.13, 0);
  }

  coreThrow() {
    this._tone(380, 740, 0.12, 'triangle', 0.12, 0);
  }

  coreCapture() {
    [523, 659, 784, 1046, 1318].forEach((n, i) => this._tone(n, n * 1.03, 0.15, 'triangle', 0.15, i * 0.06));
  }

  coreGolden() {
    [587, 740, 880, 1175].forEach((n, i) => this._tone(n, n * 1.04, 0.18, 'sine', 0.14, i * 0.07));
  }

  wave() {
    this._tone(523, 784, 0.14, 'triangle', 0.12, 0);
    this._tone(659, 987, 0.18, 'triangle', 0.12, 0.12);
  }

  win(isVictory = true) {
    if (isVictory) {
      [523, 659, 784, 1046].forEach((n, i) => this._tone(n, n, 0.18, 'triangle', 0.14, i * 0.09));
    } else {
      [392, 349, 311, 261].forEach((n, i) => this._tone(n, n * 0.95, 0.2, 'sawtooth', 0.11, i * 0.12));
    }
  }

  portalCharge() {
    this._tone(240, 620, 0.38, 'sine', 0.08);
    this._noise(0.32, 1600, 0.035, 0.04);
  }

  portalWarp() {
    this._tone(780, 320, 0.22, 'triangle', 0.11);
    this._tone(520, 1040, 0.18, 'sine', 0.08, 0.05);
  }
}

export const sound = new SoundEngine();
