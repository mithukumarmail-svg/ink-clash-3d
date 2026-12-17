class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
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

  _noise(dur, filterFreq, gainVal = 0.08) {
    if (!this.enabled || !this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime;
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
  }

  shoot() {
    this._tone(480, 170, 0.065, 'triangle', 0.08);
    this._noise(0.04, 1400, 0.05);
  }
  hit() { this._tone(960, 680, 0.055, 'triangle', 0.16); }
  splash() {
    this._tone(210, 85, 0.07, 'sine', 0.05);
    this._noise(0.05, 800, 0.04);
  }
  hurt() { this._tone(180, 95, 0.1, 'sawtooth', 0.09); }
  swim() { this._tone(320, 520, 0.08, 'sine', 0.05); }
  jump() { this._tone(260, 540, 0.12, 'sine', 0.11); }
  bomb() {
    this._tone(150, 40, 0.28, 'sawtooth', 0.2);
    this._noise(0.22, 420, 0.15);
  }
  splat() {
    this._tone(360, 85, 0.22, 'sawtooth', 0.16);
    this._tone(540, 760, 0.12, 'triangle', 0.12, 0.05);
  }
  special() {
    this._tone(440, 880, 0.14, 'triangle', 0.15, 0);
    this._tone(660, 1180, 0.18, 'triangle', 0.15, 0.08);
  }
  win() {
    [523, 659, 784, 1046].forEach((n, i) => this._tone(n, n, 0.16, 'triangle', 0.14, i * 0.09));
  }
}

export const sound = new SoundEngine();
