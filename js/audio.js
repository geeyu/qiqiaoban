// Rich Procedural Game Audio Engine for 3D Tangram
// Synthesizes resonant hardwood blocks (marimba/clack + filtered transient noise),
// ascending pentatonic combo chimes, UI clicks, 3D flip whooshes, star pops,
// victory fanfare, and optional serene Chinese pentatonic Zen BGM.

const PENTATONIC = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
];

// Serene traditional pentatonic melody phrase (frequencies in Hz, 0 = rest)
const BGM_MELODY = [
  392.0, 0, 440.0, 523.25, 0, 659.25, 587.33, 0,
  523.25, 0, 440.0, 392.0, 0, 329.63, 392.0, 0,
  523.25, 0, 587.33, 659.25, 0, 783.99, 659.25, 0,
  587.33, 523.25, 440.0, 392.0, 0, 0, 329.63, 0,
];

const BGM_BASS = [
  196.0, 0, 0, 0, 261.63, 0, 0, 0,
  220.0, 0, 0, 0, 164.81, 0, 0, 0,
  261.63, 0, 0, 0, 196.0, 0, 0, 0,
  220.0, 0, 196.0, 0, 130.81, 0, 0, 0,
];

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.noiseBuffer = null;

    this.sfxEnabled = true;
    this.bgmEnabled = true;
    this.bgmTimer = null;
    this.bgmStep = 0;

    try {
      const sfx = localStorage.getItem('qiqiaoban_sound');
      if (sfx !== null) this.sfxEnabled = sfx === '1';
      const bgm = localStorage.getItem('qiqiaoban_bgm');
      if (bgm !== null) this.bgmEnabled = bgm === '1';
    } catch {
      // ignore
    }
  }

  get enabled() {
    return this.sfxEnabled;
  }

  _ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Master dynamics compressor so layered SFX & BGM always sound full, warm, and never clip
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.92;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmEnabled ? 0.16 : 0.0001;
      this.bgmGain.connect(this.master);

      // Pre-generate short white noise buffer for realistic wood impact transients & whooshes
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Unlock audio & start gentle BGM on first user gesture */
  unlock() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    if (this.bgmEnabled && !this.bgmTimer) {
      this._startBgmLoop();
    }
  }

  setEnabled(on) {
    this.sfxEnabled = Boolean(on);
    try {
      localStorage.setItem('qiqiaoban_sound', this.sfxEnabled ? '1' : '0');
    } catch {
      // ignore
    }
  }

  setBgmEnabled(on) {
    this.bgmEnabled = Boolean(on);
    try {
      localStorage.setItem('qiqiaoban_bgm', this.bgmEnabled ? '1' : '0');
    } catch {
      // ignore
    }
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setTargetAtTime(this.bgmEnabled ? 0.16 : 0.0001, now, 0.12);
    if (this.bgmEnabled && !this.bgmTimer) {
      this._startBgmLoop();
    } else if (!this.bgmEnabled && this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  _startBgmLoop() {
    if (this.bgmTimer) return;
    // Play a gentle guzheng pluck every 420ms (~142 eighth-notes/min calm pace)
    this.bgmTimer = setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.bgmStep % BGM_MELODY.length;
      const mel = BGM_MELODY[idx];
      const bass = BGM_BASS[idx];
      const now = this.ctx.currentTime;
      if (mel > 0) this._pluckGuzheng(mel, now, 0.22, 1.35, this.bgmGain);
      if (bass > 0) this._pluckGuzheng(bass, now, 0.18, 1.85, this.bgmGain);
      this.bgmStep++;
    }, 440);
  }

  /** Plucked guzheng / wooden harp string synthesis */
  _pluckGuzheng(freq, startTime, volume, duration, dest) {
    const ctx = this.ctx;
    if (!ctx) return;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 5.2, startTime);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.4, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    const g2 = ctx.createGain();
    g2.gain.value = 0.28;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(dest || this.master);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
  }

  /** Filtered short noise burst for physical wood impact texture */
  _woodNoise(startTime, freq, q, vol, dur) {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, startTime);
    bp.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.master);

    src.start(startTime);
    src.stop(startTime + dur + 0.02);
  }

  /** Crisp hardwood UI button click */
  playUiClick() {
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._woodNoise(now, 1600, 3.0, 0.22, 0.028);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.035);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  /** Hollow resonant hardwood pickup pop */
  playPickup() {
    this.unlock();
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    this._woodNoise(now, 1250, 2.5, 0.25, 0.03);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.055);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  /** Solid wooden tabletop landing thud */
  playDrop() {
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Low wooden desk resonance
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(195, now);
    sub.frequency.exponentialRampToValueAtTime(88, now + 0.09);
    subGain.gain.setValueAtTime(0.42, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    sub.connect(subGain);
    subGain.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.12);

    // Hardwood surface clack
    this._woodNoise(now, 920, 2.2, 0.34, 0.042);
  }

  /** Satisfying magnetic wood CLACK + optional ascending pentatonic sparkle */
  playSnap(combo = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Crisp wooden impact
    this._woodNoise(now, 1850, 2.6, 0.44, 0.036);

    const wood = ctx.createOscillator();
    const woodGain = ctx.createGain();
    wood.type = 'triangle';
    wood.frequency.setValueAtTime(680, now);
    wood.frequency.exponentialRampToValueAtTime(310, now + 0.065);
    woodGain.gain.setValueAtTime(0.36, now);
    woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    wood.connect(woodGain);
    woodGain.connect(this.master);
    wood.start(now);
    wood.stop(now + 0.085);

    // 2. Bright ascending marimba/guzheng confirmation note
    const freq = PENTATONIC[Math.min(combo, PENTATONIC.length - 1)];
    this._pluckGuzheng(freq, now + 0.015, 0.28, 0.42, this.master);
  }

  /** Piece locked accurately into target silhouette: extra rewarding harmonic chime! */
  playLockIn(combo = 1) {
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playSnap(combo);
    const freq = PENTATONIC[Math.min(combo + 2, PENTATONIC.length - 1)];
    this._pluckGuzheng(freq, now + 0.065, 0.32, 0.55, this.master);
  }

  /** Tactile wooden dial rotation click */
  playRotate() {
    this.unlock();
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    this._woodNoise(now, 2300, 3.8, 0.28, 0.024);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.04);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** 3D flip airy whoosh + double wood flip-clack */
  playFlip() {
    this.unlock();
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Airy swipe noise
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(600, now);
      bp.frequency.exponentialRampToValueAtTime(2200, now + 0.09);
      bp.frequency.exponentialRampToValueAtTime(900, now + 0.17);
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.26, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      src.start(now);
      src.stop(now + 0.2);
    }

    // Double wood clack
    this._woodNoise(now + 0.01, 1400, 2.5, 0.22, 0.028);
    this._woodNoise(now + 0.13, 1750, 2.8, 0.32, 0.032);
  }

  /** Subtle dull wooden knock when pieces overlap */
  playOverlap() {
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(98, now + 0.12);
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Crystalline shimmer chime for hint reveal */
  playHint() {
    this.unlock();
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this._pluckGuzheng(freq, now + idx * 0.065, 0.28, 0.55, this.master);
    });
  }

  /** Rhythmic soft wood deal tap when blocks cascade onto board */
  playDealTap(idx = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const baseFreq = 280 + idx * 36;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.045);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Warm uplifting level start pluck */
  playLevelStart() {
    this.unlock();
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392.0, 523.25, 659.25].forEach((f, i) => {
      this._pluckGuzheng(f, now + i * 0.075, 0.26, 0.65, this.master);
    });
  }

  /** Crisp bell pop for each victory star appearing */
  playStarPop(starIndex = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [783.99, 987.77, 1318.51];
    this._pluckGuzheng(freqs[starIndex % 3], now, 0.34, 0.65, this.master);
  }

  /** Grand Chinese pentatonic victory fanfare */
  playVictory() {
    this.unlock();
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const arpeggio = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1318.51];
    arpeggio.forEach((freq, i) => {
      this._pluckGuzheng(freq, now + i * 0.078, 0.34, 0.95, this.master);
    });

    // Final triumphant warm C-major pentatonic chord
    const chordTime = now + arpeggio.length * 0.078 + 0.04;
    [261.63, 523.25, 659.25, 783.99, 1046.5].forEach((freq) => {
      this._pluckGuzheng(freq, chordTime, 0.22, 1.6, this.master);
    });
  }
}

export const sound = new SoundEngine();
