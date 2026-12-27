/**
 * Pure Web Audio API procedural sound synthesizer:
 * - RPM-modulated car engine (dual detuned oscillators + lowpass filter)
 * - Drift tire screech
 * - Car horn (dual-tone European horn)
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechOsc1: OscillatorNode | null = null;
  private screechOsc2: OscillatorNode | null = null;
  private screechToneGain: GainNode | null = null;
  // Continuous metal-on-wall scraping screech layer ("chirrido continuo al rallar")
  private scrapeGain: GainNode | null = null;
  private scrapeFilter: BiquadFilterNode | null = null;
  private scrapeOsc: OscillatorNode | null = null;
  private scrapeOscGain: GainNode | null = null;
  // Rocket afterburner synth nodes (deep combustion roar + flutter crackle, NO vacuum whistle!)
  private rocketNoiseGain: GainNode | null = null;
  private rocketFilter: BiquadFilterNode | null = null;
  private rocketRumbleGain: GainNode | null = null;
  private rocketSubOsc: OscillatorNode | null = null;
  private rocketSubGain: GainNode | null = null;
  private wasTurbo = false;
  public muted = false;
  private initialized = false;

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.35;
    this.masterGain.connect(this.ctx.destination);

    // Engine synth
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 55;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 110;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // Tire drift noise
    const bufSize = this.ctx.sampleRate * 1.5;
    const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    // Realistic Tire Drift Screech: filtered rubber-scrub noise + dual resonant stick-slip squeal oscillators!
    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1650;
    this.screechFilter.Q.value = 3.2;

    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0;

    noiseSrc.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.masterGain);

    // Tonal rubber stick-slip resonance (what actually makes tires SQUEAL on asphalt!)
    this.screechOsc1 = this.ctx.createOscillator();
    this.screechOsc1.type = 'triangle';
    this.screechOsc1.frequency.value = 980;
    this.screechOsc2 = this.ctx.createOscillator();
    this.screechOsc2.type = 'sawtooth';
    this.screechOsc2.frequency.value = 1520;
    const squealBp = this.ctx.createBiquadFilter();
    squealBp.type = 'bandpass';
    squealBp.frequency.value = 1350;
    squealBp.Q.value = 3.5;
    this.screechToneGain = this.ctx.createGain();
    this.screechToneGain.gain.value = 0;
    this.screechOsc1.connect(squealBp);
    this.screechOsc2.connect(squealBp);
    squealBp.connect(this.screechToneGain);
    this.screechToneGain.connect(this.masterGain);
    this.screechOsc1.start();
    this.screechOsc2.start();

    // Continuous metallic wall-scrape screech ("chirrido metálico continuo")
    this.scrapeFilter = this.ctx.createBiquadFilter();
    this.scrapeFilter.type = 'bandpass';
    this.scrapeFilter.frequency.value = 3100;
    this.scrapeFilter.Q.value = 9.5;
    this.scrapeGain = this.ctx.createGain();
    this.scrapeGain.gain.value = 0;
    noiseSrc.connect(this.scrapeFilter);
    this.scrapeFilter.connect(this.scrapeGain);
    this.scrapeGain.connect(this.masterGain);

    this.scrapeOsc = this.ctx.createOscillator();
    this.scrapeOsc.type = 'sawtooth';
    this.scrapeOsc.frequency.value = 2250;
    const scrapeOscBp = this.ctx.createBiquadFilter();
    scrapeOscBp.type = 'bandpass';
    scrapeOscBp.frequency.value = 2600;
    scrapeOscBp.Q.value = 5.5;
    this.scrapeOscGain = this.ctx.createGain();
    this.scrapeOscGain.gain.value = 0;
    this.scrapeOsc.connect(scrapeOscBp);
    scrapeOscBp.connect(this.scrapeOscGain);
    this.scrapeOscGain.connect(this.masterGain);
    this.scrapeOsc.start();

    // === REAL ROCKET AFTERBURNER LAYER (Deep Sub-Bass Roar + Combustion Crackle, Zero Vacuum Whine!) ===
    // Generate brown/red noise buffer for deep, thunderous rocket exhaust roar
    const brownBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const bData = brownBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      bData[i] = Math.max(-1, Math.min(1, lastOut * 3.8));
    }
    const brownSrc = this.ctx.createBufferSource();
    brownSrc.buffer = brownBuf;
    brownSrc.loop = true;

    // 1. Mid-low rocket exhaust crackle (modulated by 26Hz combustion LFO!)
    this.rocketFilter = this.ctx.createBiquadFilter();
    this.rocketFilter.type = 'lowpass';
    this.rocketFilter.frequency.value = 340;
    this.rocketFilter.Q.value = 1.6;

    const crackleLfo = this.ctx.createOscillator();
    crackleLfo.type = 'sawtooth';
    crackleLfo.frequency.value = 26;
    const crackleDepth = this.ctx.createGain();
    crackleDepth.gain.value = 0.14;
    const crackleModGain = this.ctx.createGain();
    crackleModGain.gain.value = 0.85;
    crackleLfo.connect(crackleDepth);
    crackleDepth.connect(crackleModGain.gain);
    crackleLfo.start();

    this.rocketNoiseGain = this.ctx.createGain();
    this.rocketNoiseGain.gain.value = 0;
    brownSrc.connect(this.rocketFilter);
    this.rocketFilter.connect(crackleModGain);
    crackleModGain.connect(this.rocketNoiseGain);
    this.rocketNoiseGain.connect(this.masterGain);

    // 2. Massive sub-bass rocket thrust rumble (<115 Hz)
    const rumbleFilter = this.ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 115;
    this.rocketRumbleGain = this.ctx.createGain();
    this.rocketRumbleGain.gain.value = 0;
    brownSrc.connect(rumbleFilter);
    rumbleFilter.connect(this.rocketRumbleGain);
    this.rocketRumbleGain.connect(this.masterGain);

    // 3. Deep rocket thruster harmonic growl (42..85 Hz — chest-thumping power, NO high whine!)
    this.rocketSubOsc = this.ctx.createOscillator();
    this.rocketSubOsc.type = 'sawtooth';
    this.rocketSubOsc.frequency.value = 48;
    const subLp = this.ctx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.value = 160;
    this.rocketSubGain = this.ctx.createGain();
    this.rocketSubGain.gain.value = 0;
    this.rocketSubOsc.connect(subLp);
    subLp.connect(this.rocketSubGain);
    this.rocketSubGain.connect(this.masterGain);
    this.rocketSubOsc.start();

    brownSrc.start();
    noiseSrc.start();

    this.initialized = true;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.35, this.ctx.currentTime, 0.05);
    }
  }

  public updateVehicle(
    inVehicle: boolean,
    rpm: number,
    throttle: number,
    drifting: boolean,
    turbo = false,
    speedKmh = 0,
    scrapeIntensity = 0,
    driftIntensity = 0
  ) {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineGain ||
      !this.engineFilter ||
      !this.screechGain ||
      !this.screechFilter ||
      !this.screechOsc1 ||
      !this.screechOsc2 ||
      !this.screechToneGain ||
      !this.scrapeGain ||
      !this.scrapeFilter ||
      !this.scrapeOsc ||
      !this.scrapeOscGain ||
      !this.rocketNoiseGain ||
      !this.rocketFilter ||
      !this.rocketRumbleGain ||
      !this.rocketSubOsc ||
      !this.rocketSubGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!inVehicle) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.06);
      this.screechToneGain.gain.setTargetAtTime(0, now, 0.06);
      this.scrapeGain.gain.setTargetAtTime(0, now, 0.04);
      this.scrapeOscGain.gain.setTargetAtTime(0, now, 0.04);
      this.rocketNoiseGain.gain.setTargetAtTime(0, now, 0.08);
      this.rocketRumbleGain.gain.setTargetAtTime(0, now, 0.08);
      this.rocketSubGain.gain.setTargetAtTime(0, now, 0.08);
      this.wasTurbo = false;
      return;
    }

    const baseFreq = 46 + rpm * 138;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(210 + rpm * 950 + throttle * 350, now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.11 + throttle * 0.09 + rpm * 0.05, now, 0.05);

    // Audible, realistic rubber tire screech modulated by slip intensity & speed!
    const slip = drifting ? Math.max(0.35, driftIntensity) : 0;
    if (slip > 0.02) {
      const pitchMod = 1.0 + Math.min(0.45, speedKmh / 160) + (Math.random() - 0.5) * 0.06;
      this.screechFilter.frequency.setTargetAtTime(1450 * pitchMod, now, 0.03);
      this.screechGain.gain.setTargetAtTime(0.28 + slip * 0.34, now, 0.03);
      this.screechOsc1.frequency.setTargetAtTime(860 * pitchMod, now, 0.03);
      this.screechOsc2.frequency.setTargetAtTime(1340 * pitchMod, now, 0.03);
      this.screechToneGain.gain.setTargetAtTime(0.08 + slip * 0.14, now, 0.03);
    } else {
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      this.screechToneGain.gain.setTargetAtTime(0, now, 0.05);
    }

    // Continuous metallic wall-grinding screech while scraping along a wall!
    if (scrapeIntensity > 0.02) {
      const jitter = (Math.random() - 0.5) * 420;
      this.scrapeFilter.frequency.setTargetAtTime(2500 + scrapeIntensity * 1650 + jitter, now, 0.025);
      this.scrapeGain.gain.setTargetAtTime(0.16 + scrapeIntensity * 0.28, now, 0.025);
      this.scrapeOsc.frequency.setTargetAtTime(1950 + scrapeIntensity * 950 + jitter * 0.5, now, 0.03);
      this.scrapeOscGain.gain.setTargetAtTime(0.03 + scrapeIntensity * 0.065, now, 0.025);
    } else {
      this.scrapeGain.gain.setTargetAtTime(0, now, 0.04);
      this.scrapeOscGain.gain.setTargetAtTime(0, now, 0.04);
    }

    if (turbo && !this.wasTurbo) {
      this.playRocketIgnition();
    }
    this.wasTurbo = turbo;

    // Deep thunderous Rocket Booster Roar (NO vacuum whine!)
    const speedFrac = Math.min(1, speedKmh / 300);
    if (turbo) {
      this.rocketFilter.frequency.setTargetAtTime(240 + speedFrac * 420 + rpm * 120, now, 0.06);
      this.rocketNoiseGain.gain.setTargetAtTime(0.45 + speedFrac * 0.25, now, 0.06);
      this.rocketRumbleGain.gain.setTargetAtTime(0.58 + speedFrac * 0.2, now, 0.06);
      this.rocketSubOsc.frequency.setTargetAtTime(44 + speedFrac * 38 + rpm * 16, now, 0.06);
      this.rocketSubGain.gain.setTargetAtTime(0.24 + speedFrac * 0.1, now, 0.06);
    } else {
      this.rocketNoiseGain.gain.setTargetAtTime(0, now, 0.14);
      this.rocketRumbleGain.gain.setTargetAtTime(0, now, 0.14);
      this.rocketSubGain.gain.setTargetAtTime(0, now, 0.12);
    }
  }

  /**
   * Crisp anti-lag / rev-limiter exhaust backfire pop & crackle ("petardeo") on gear shifts!
   */
  public playBackfire(doublePop = false) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const triggerPop = (delaySec: number, gainPeak: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = this.ctx.currentTime + delaySec;

      // Sharp noise crack
      const len = Math.floor(this.ctx.sampleRate * 0.085);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 520 + Math.random() * 260;
      bp.Q.value = 0.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainPeak, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.085);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t0);

      // Punchy exhaust thump
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, t0);
      osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.075);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(gainPeak * 0.85, t0);
      og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.08);
      osc.connect(og);
      og.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.085);
    };

    triggerPop(0, 0.48);
    if (doublePop) {
      triggerPop(0.09, 0.36);
    }
  }

  /**
   * Metallic crash thud + sharp high-pitched metallic screeching scrape ("chirrido metálico")
   * scaled by collision intensity (0..1).
   */
  public playCrash(intensity: number) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const clamped = Math.min(1, Math.max(0.2, intensity));
    const now = this.ctx.currentTime;

    // 1. Low metallic body impact thump
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115 + clamped * 55, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.38 * clamped, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);

    // 2. Metallic crunch noise burst
    const dur = 0.34 + clamped * 0.18;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.36));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900 + clamped * 600;
    bp.Q.value = 0.8;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.42 * clamped, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);

    // 3. Sharp metallic screech / scrape ("sonido chirriante"): resonant sweeping bandpass + dissonant metal harmonics!
    const screechSrc = this.ctx.createBufferSource();
    screechSrc.buffer = buf;
    const screechBp = this.ctx.createBiquadFilter();
    screechBp.type = 'bandpass';
    screechBp.Q.value = 11.5;
    screechBp.frequency.setValueAtTime(2600 + Math.random() * 700, now);
    screechBp.frequency.exponentialRampToValueAtTime(4200 + clamped * 800, now + 0.08);
    screechBp.frequency.exponentialRampToValueAtTime(1650, now + dur);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.55 * clamped, now + 0.015);
    sg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    screechSrc.connect(screechBp);
    screechBp.connect(sg);
    sg.connect(this.masterGain);
    screechSrc.start(now);

    // Dissonant metal-on-concrete screech partials (FM-like harsh metallic ring)
    for (const [fStart, fEnd, vol] of [
      [2180 + Math.random() * 280, 1420, 0.14],
      [3190 + Math.random() * 340, 2380, 0.10],
    ] as [number, number, number][]) {
      const mOsc = this.ctx.createOscillator();
      mOsc.type = 'sawtooth';
      mOsc.frequency.setValueAtTime(fStart, now);
      mOsc.frequency.exponentialRampToValueAtTime(fEnd, now + dur * 0.9);
      const mFilter = this.ctx.createBiquadFilter();
      mFilter.type = 'bandpass';
      mFilter.frequency.value = fStart;
      mFilter.Q.value = 6.0;
      const mg = this.ctx.createGain();
      mg.gain.setValueAtTime(vol * clamped, now);
      mg.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.9);
      mOsc.connect(mFilter);
      mFilter.connect(mg);
      mg.connect(this.masterGain);
      mOsc.start(now);
      mOsc.stop(now + dur);
    }
  }

  /**
   * Punchy hollow container bash + tumbling clatter ("golpe de contenedor") clearly audible over the engine!
   */
  public playContainerCrash(intensity: number) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const clamped = Math.min(1.35, Math.max(0.12, intensity));
    const now = this.ctx.currentTime;

    // 1. Heavy hollow plastic/metal BOOM
    const thump = this.ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(165 + clamped * 60, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.85 * clamped, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.26);

    // 2. Loud hollow shell slap + metallic rattle clatter
    const hitBang = (delay: number, gain: number, freq: number, dur: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = now + delay;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      bp.Q.value = 1.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain * clamped, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t0);
    };

    hitBang(0, 0.9, 520, 0.24);
    hitBang(0.02, 0.65, 1650, 0.18);
    // Secondary clatter as the container bounces/tumbles on the asphalt
    hitBang(0.14, 0.42, 780, 0.16);
  }

  private playRocketIgnition() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.32);
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playHorn() {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const freq of [392, 494]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }
}
