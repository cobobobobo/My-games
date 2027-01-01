/**
 * Procedural Web Audio synthesizer for Wayframe.
 * Produces tactile stone-on-brass slides, metallic lock bolts, soft footsteps,
 * spring twangs, relic chimes, and warm harmonic victory chords.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor(muted = false) {
    this.muted = muted;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0
  ) {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noiseBurst(duration: number, filterFreq: number, q: number, gainPeak: number, delay = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  /** Heavy carved stone sliding along brass rails */
  public playSlide() {
    this.noiseBurst(0.14, 380, 1.4, 0.14);
    this.tone(130, 88, 0.11, 'triangle', 0.09);
    this.tone(240, 180, 0.07, 'sine', 0.06, 0.08);
  }

  /** Gentle metallic clink when trying to slide a locked chunk */
  public playLockedRattle() {
    this.tone(290, 210, 0.06, 'square', 0.04);
    this.tone(240, 180, 0.05, 'square', 0.035, 0.055);
  }

  /** Heavy brass bolts locking the puzzle box before play */
  public playLock() {
    this.noiseBurst(0.08, 620, 2.2, 0.09);
    this.tone(180, 95, 0.12, 'triangle', 0.12);
    this.tone(520, 660, 0.16, 'sine', 0.06, 0.05);
    this.tone(780, 780, 0.18, 'sine', 0.045, 0.08);
  }

  /** Unlatching the board to return to planning */
  public playUnlock() {
    this.tone(560, 340, 0.12, 'triangle', 0.08);
    this.tone(330, 260, 0.14, 'sine', 0.05, 0.05);
  }

  public playJump() {
    this.tone(230, 460, 0.12, 'sine', 0.08);
    this.noiseBurst(0.06, 900, 1.2, 0.04);
  }

  public playLand(impact: number) {
    const vol = Math.min(0.11, 0.03 + impact * 0.004);
    this.noiseBurst(0.06, 260, 1.8, vol);
    this.tone(110, 60, 0.06, 'triangle', vol * 0.8);
  }

  public playStep() {
    this.noiseBurst(0.035, 700, 2.0, 0.025);
  }

  public playSpring() {
    this.tone(180, 640, 0.24, 'triangle', 0.11);
    this.tone(270, 820, 0.22, 'sine', 0.06, 0.02);
  }

  public playCollectRelic() {
    this.tone(660, 660, 0.16, 'sine', 0.09);
    this.tone(880, 880, 0.22, 'sine', 0.08, 0.06);
    this.tone(1320, 1320, 0.34, 'triangle', 0.05, 0.12);
  }

  public playCollectKey() {
    this.tone(587.33, 587.33, 0.13, 'triangle', 0.09);
    this.tone(783.99, 783.99, 0.16, 'triangle', 0.09, 0.07);
    this.tone(1174.66, 1174.66, 0.28, 'sine', 0.08, 0.14);
  }

  public playGateOpen() {
    this.noiseBurst(0.18, 480, 1.6, 0.11);
    this.tone(220, 440, 0.25, 'triangle', 0.07);
  }

  public playDeath() {
    this.tone(260, 72, 0.28, 'sawtooth', 0.08);
    this.noiseBurst(0.2, 500, 1.0, 0.11);
  }

  public playRespawn() {
    this.tone(330, 520, 0.15, 'sine', 0.06);
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, n, 0.42, 'triangle', 0.075, idx * 0.085);
      this.tone(n * 0.5, n * 0.5, 0.48, 'sine', 0.04, idx * 0.085);
    });
  }

  /** Crisp brass-cannon shot from sentinel turret */
  public playShoot() {
    this.noiseBurst(0.08, 780, 1.5, 0.09);
    this.tone(360, 110, 0.14, 'sawtooth', 0.075);
    this.tone(190, 90, 0.11, 'triangle', 0.06);
  }

  /** Soft spark burst when a projectile hits stone */
  public playBoltHit() {
    this.noiseBurst(0.05, 1150, 2.2, 0.045);
    this.tone(420, 180, 0.05, 'triangle', 0.03);
  }

  /** Smooth harmonic whoosh when looping across a wrapped edge */
  public playWrap() {
    this.tone(420, 680, 0.14, 'sine', 0.065);
    this.tone(630, 880, 0.12, 'triangle', 0.04, 0.03);
  }
}
