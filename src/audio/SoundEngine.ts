import type { SurfaceType } from '../world/builders/RoadBuilder';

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

  // Dedicated 1000cc Crossplane / MotoGP Superbike Exhaust & Ram-Air Intake Synth
  private motoOsc1: OscillatorNode | null = null;
  private motoOsc2: OscillatorNode | null = null;
  private motoSubOsc: OscillatorNode | null = null;
  private motoSubGain: GainNode | null = null;
  private motoIntakeOsc: OscillatorNode | null = null;
  private motoIntakeFilter: BiquadFilterNode | null = null;
  private motoIntakeGain: GainNode | null = null;
  private motoGasFilter: BiquadFilterNode | null = null;
  private motoGasGain: GainNode | null = null;
  private motoPreDrive: GainNode | null = null;
  private motoMidEq: BiquadFilterNode | null = null;
  private motoLpFilter: BiquadFilterNode | null = null;
  private motoMasterGain: GainNode | null = null;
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
  // Quadcopter drone rotor hum + prop wash
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneRotorFilter: BiquadFilterNode | null = null;
  private droneAirFilter: BiquadFilterNode | null = null;
  private droneAirGain: GainNode | null = null;
  private droneMasterGain: GainNode | null = null;
  // Electric motor / inverter whine synth (smooth sine + filtered harmonic whine, zero combustion)
  private evOsc1: OscillatorNode | null = null;
  private evOsc2: OscillatorNode | null = null;
  private evFilter: BiquadFilterNode | null = null;
  private evGain: GainNode | null = null;
  // Road surface rolling sound (asphalt / cobble / wood / gravel)
  private surfaceFilter: BiquadFilterNode | null = null;
  private surfaceNoiseGain: GainNode | null = null;
  private surfacePulseFilter: BiquadFilterNode | null = null;
  private surfacePulseGain: GainNode | null = null;
  private surfacePulseModGain: GainNode | null = null;
  private surfacePulseLfo: OscillatorNode | null = null;
  private nextLooseTileTime = 0;
  private wasTurbo = false;
  public muted = false;
  public volume = 0.7;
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
    this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.5;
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

    // === ROAD PAVEMENT ROLLING SYNTH (asphalt / cobble / wood / gravel) ===
    this.surfaceFilter = this.ctx.createBiquadFilter();
    this.surfaceFilter.type = 'bandpass';
    this.surfaceFilter.frequency.value = 850;
    this.surfaceFilter.Q.value = 0.8;
    this.surfaceNoiseGain = this.ctx.createGain();
    this.surfaceNoiseGain.gain.value = 0;
    noiseSrc.connect(this.surfaceFilter);
    this.surfaceFilter.connect(this.surfaceNoiseGain);
    this.surfaceNoiseGain.connect(this.masterGain);

    // Rhythmic texture layer for cobblestones, wooden planks, and gravel crunch
    this.surfacePulseFilter = this.ctx.createBiquadFilter();
    this.surfacePulseFilter.type = 'bandpass';
    this.surfacePulseFilter.frequency.value = 340;
    this.surfacePulseFilter.Q.value = 1.8;

    this.surfacePulseLfo = this.ctx.createOscillator();
    this.surfacePulseLfo.type = 'triangle';
    this.surfacePulseLfo.frequency.value = 14;
    const pulseDepth = this.ctx.createGain();
    pulseDepth.gain.value = 0.48;
    this.surfacePulseModGain = this.ctx.createGain();
    this.surfacePulseModGain.gain.value = 0.52;
    this.surfacePulseLfo.connect(pulseDepth);
    pulseDepth.connect(this.surfacePulseModGain.gain);
    this.surfacePulseLfo.start();

    this.surfacePulseGain = this.ctx.createGain();
    this.surfacePulseGain.gain.value = 0;
    noiseSrc.connect(this.surfacePulseFilter);
    this.surfacePulseFilter.connect(this.surfacePulseModGain);
    this.surfacePulseModGain.connect(this.surfacePulseGain);
    this.surfacePulseGain.connect(this.masterGain);

    // === ELECTRIC CAR MOTOR / INVERTER WHINE ===
    this.evOsc1 = this.ctx.createOscillator();
    this.evOsc1.type = 'sine';
    this.evOsc1.frequency.value = 110;
    this.evOsc2 = this.ctx.createOscillator();
    this.evOsc2.type = 'triangle';
    this.evOsc2.frequency.value = 330;
    this.evFilter = this.ctx.createBiquadFilter();
    this.evFilter.type = 'bandpass';
    this.evFilter.frequency.value = 420;
    this.evFilter.Q.value = 1.4;
    this.evGain = this.ctx.createGain();
    this.evGain.gain.value = 0;

    const evSubGain = this.ctx.createGain();
    evSubGain.gain.value = 0.55;
    this.evOsc1.connect(evSubGain);
    evSubGain.connect(this.evGain);
    this.evOsc2.connect(this.evFilter);
    this.evFilter.connect(this.evGain);
    this.evGain.connect(this.masterGain);
    this.evOsc1.start();
    this.evOsc2.start();
    noiseSrc.start();

    // === DEDICATED 1000CC CROSSPLANE / SUPERBIKE EXHAUST & RAM-AIR INTAKE SYNTH ===
    // 1. 64-harmonic Fourier PeriodicWave of 4 real uneven combustion blowdown spikes
    //    (Yamaha R1M Crossplane 270°-180°-90°-180° firing intervals over 720° 4-stroke cycle!)
    const numHarm = 64;
    const cpReal = new Float32Array(numHarm + 1);
    const cpImag = new Float32Array(numHarm + 1);
    const firingPhases = [0, 0.75 * Math.PI, 1.25 * Math.PI, 1.5 * Math.PI];
    const cylWeights = [1.0, 0.91, 1.05, 0.94];
    for (let n = 1; n <= numHarm; n++) {
      // Warm bass-heavy harmonic rolloff (strong fundamental & low-mid growl, no high-end buzz)
      const env = Math.pow(n, -0.35) * Math.exp(-0.085 * n);
      let re = 0;
      let im = 0;
      for (let k = 0; k < 4; k++) {
        const ang = n * firingPhases[k];
        re += cylWeights[k] * Math.cos(ang);
        im += cylWeights[k] * Math.sin(ang);
      }
      cpReal[n] = re * env;
      cpImag[n] = im * env;
    }
    const crossplaneWave = this.ctx.createPeriodicWave(cpReal, cpImag, {
      disableNormalization: false,
    });

    // 2. Mellow Ram-Air Intake PeriodicWave (warm induction pulse without vacuum-cleaner whine)
    const inReal = new Float32Array(49);
    const inImag = new Float32Array(49);
    for (let m = 1; m <= 12; m++) {
      const n = m * 4; // 4 induction strokes per 720° cycle
      const env = Math.exp(-0.36 * m);
      inImag[n] = env;
    }
    const intakeWave = this.ctx.createPeriodicWave(inReal, inImag, {
      disableNormalization: false,
    });

    this.motoPreDrive = this.ctx.createGain();
    this.motoPreDrive.gain.value = 1.0;

    this.motoOsc1 = this.ctx.createOscillator();
    this.motoOsc1.setPeriodicWave(crossplaneWave);
    this.motoOsc1.frequency.value = 11.5; // 720° cycle rate (~46 Hz firing pulse at 1,380 RPM idle)

    this.motoOsc2 = this.ctx.createOscillator();
    this.motoOsc2.setPeriodicWave(crossplaneWave);
    this.motoOsc2.frequency.value = 11.55; // Slight dual-header detune for thick physical growl

    const osc1Mix = this.ctx.createGain();
    osc1Mix.gain.value = 0.72;
    const osc2Mix = this.ctx.createGain();
    osc2Mix.gain.value = 0.54;
    this.motoOsc1.connect(osc1Mix);
    this.motoOsc2.connect(osc2Mix);
    osc1Mix.connect(this.motoPreDrive);
    osc2Mix.connect(this.motoPreDrive);

    // Turbulent exhaust gas blast fed INTO the non-linear waveshaper so it pulses with every cylinder stroke!
    this.motoGasFilter = this.ctx.createBiquadFilter();
    this.motoGasFilter.type = 'bandpass';
    this.motoGasFilter.frequency.value = 210;
    this.motoGasFilter.Q.value = 0.9;
    this.motoGasGain = this.ctx.createGain();
    this.motoGasGain.gain.value = 0.08;
    noiseSrc.connect(this.motoGasFilter);
    this.motoGasFilter.connect(this.motoGasGain);
    this.motoGasGain.connect(this.motoPreDrive);

    // Asymmetric combustion shockwave distortion (2x oversampled for zero high-RPM digital aliasing)
    const shaper = this.ctx.createWaveShaper();
    const curveLen = 2048;
    const curve = new Float32Array(curveLen);
    for (let i = 0; i < curveLen; i++) {
      const x = (i / (curveLen - 1)) * 2 - 1;
      curve[i] = x >= 0 ? Math.tanh(x * 3.45) : Math.tanh(x * 2.05) * 0.86;
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    this.motoPreDrive.connect(shaper);

    // Physical 1.1m Titanium Akrapovic Exhaust Pipe Waveguide Reflection (2.2ms damped comb resonator)
    const pipeSum = this.ctx.createGain();
    pipeSum.gain.value = 0.78;
    shaper.connect(pipeSum);

    const pipeDelay = this.ctx.createDelay(0.02);
    pipeDelay.delayTime.value = 0.0022;
    const pipeDamp = this.ctx.createBiquadFilter();
    pipeDamp.type = 'lowpass';
    pipeDamp.frequency.value = 1150;
    const pipeFb = this.ctx.createGain();
    pipeFb.gain.value = 0.24;
    const pipeWet = this.ctx.createGain();
    pipeWet.gain.value = 0.32;
    shaper.connect(pipeDelay);
    pipeDelay.connect(pipeDamp);
    pipeDamp.connect(pipeFb);
    pipeFb.connect(pipeDelay);
    pipeDamp.connect(pipeWet);
    pipeWet.connect(pipeSum);

    // 3-Stage Deep Superbike Exhaust Formant EQ:
    // A) Sub-bass shelf + deep chest-thumping exhaust resonance (85..150 Hz)
    const subShelfEq = this.ctx.createBiquadFilter();
    subShelfEq.type = 'lowshelf';
    subShelfEq.frequency.value = 110;
    subShelfEq.gain.value = 6.5;

    const bassEq = this.ctx.createBiquadFilter();
    bassEq.type = 'peaking';
    bassEq.frequency.value = 135;
    bassEq.Q.value = 1.0;
    bassEq.gain.value = 7.0;

    // B) Warm low-mid exhaust body (320..460 Hz, tamed so it never sounds nasal)
    this.motoMidEq = this.ctx.createBiquadFilter();
    this.motoMidEq.type = 'peaking';
    this.motoMidEq.frequency.value = 340;
    this.motoMidEq.Q.value = 1.0;
    this.motoMidEq.gain.value = 1.2;

    // C) Dynamic throttle-sensitive exhaust lowpass (warm rolloff, zero resonant fizz)
    this.motoLpFilter = this.ctx.createBiquadFilter();
    this.motoLpFilter.type = 'lowpass';
    this.motoLpFilter.frequency.value = 520;
    this.motoLpFilter.Q.value = 0.85;

    this.motoMasterGain = this.ctx.createGain();
    this.motoMasterGain.gain.value = 0;

    pipeSum.connect(subShelfEq);
    subShelfEq.connect(bassEq);
    bassEq.connect(this.motoMidEq);
    this.motoMidEq.connect(this.motoLpFilter);
    this.motoLpFilter.connect(this.motoMasterGain);

    // Deep Sub-Bass Exhaust Thump Oscillator (clean triangle sub-rumble bypassing waveshaper)
    this.motoSubOsc = this.ctx.createOscillator();
    this.motoSubOsc.type = 'triangle';
    this.motoSubOsc.frequency.value = 23;
    const motoSubLp = this.ctx.createBiquadFilter();
    motoSubLp.type = 'lowpass';
    motoSubLp.frequency.value = 165;
    motoSubLp.Q.value = 0.9;
    this.motoSubGain = this.ctx.createGain();
    this.motoSubGain.gain.value = 0.52;
    this.motoSubOsc.connect(motoSubLp);
    motoSubLp.connect(this.motoSubGain);
    this.motoSubGain.connect(this.motoMasterGain);

    // Subtle Warm Airbox Induction Pulse (kept low & smooth so it never whines like a vacuum)
    this.motoIntakeOsc = this.ctx.createOscillator();
    this.motoIntakeOsc.setPeriodicWave(intakeWave);
    this.motoIntakeOsc.frequency.value = 11.5;
    this.motoIntakeFilter = this.ctx.createBiquadFilter();
    this.motoIntakeFilter.type = 'bandpass';
    this.motoIntakeFilter.frequency.value = 480;
    this.motoIntakeFilter.Q.value = 1.1;
    this.motoIntakeGain = this.ctx.createGain();
    this.motoIntakeGain.gain.value = 0;
    this.motoIntakeOsc.connect(this.motoIntakeFilter);
    this.motoIntakeFilter.connect(this.motoIntakeGain);
    this.motoIntakeGain.connect(this.motoMasterGain);

    this.motoMasterGain.connect(this.masterGain);
    this.motoOsc1.start();
    this.motoOsc2.start();
    this.motoSubOsc.start();
    this.motoIntakeOsc.start();

    // === QUADCOPTER DRONE SYNTH (4-rotor phasing hum + gentle prop air wash) ===
    this.droneMasterGain = this.ctx.createGain();
    this.droneMasterGain.gain.value = 0;

    this.droneRotorFilter = this.ctx.createBiquadFilter();
    this.droneRotorFilter.type = 'lowpass';
    this.droneRotorFilter.frequency.value = 520;
    this.droneRotorFilter.Q.value = 2.2;

    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sawtooth';
    this.droneOsc1.frequency.value = 158;

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.value = 163;

    const droneOscGain1 = this.ctx.createGain();
    droneOscGain1.gain.value = 0.45;
    const droneOscGain2 = this.ctx.createGain();
    droneOscGain2.gain.value = 0.55;

    this.droneOsc1.connect(droneOscGain1);
    this.droneOsc2.connect(droneOscGain2);
    droneOscGain1.connect(this.droneRotorFilter);
    droneOscGain2.connect(this.droneRotorFilter);
    this.droneRotorFilter.connect(this.droneMasterGain);

    this.droneAirFilter = this.ctx.createBiquadFilter();
    this.droneAirFilter.type = 'bandpass';
    this.droneAirFilter.frequency.value = 1150;
    this.droneAirFilter.Q.value = 1.4;
    this.droneAirGain = this.ctx.createGain();
    this.droneAirGain.gain.value = 0.25;
    noiseSrc.connect(this.droneAirFilter);
    this.droneAirFilter.connect(this.droneAirGain);
    this.droneAirGain.connect(this.droneMasterGain);

    this.droneMasterGain.connect(this.masterGain);
    this.droneOsc1.start();
    this.droneOsc2.start();

    this.initialized = true;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume * 0.5, this.ctx.currentTime, 0.05);
    }
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    this.muted = this.volume <= 0.001;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.5, this.ctx.currentTime, 0.04);
    }
  }

  public updateDrone(
    active: boolean,
    speedMs: number,
    accelLoad: number,
    verticalCmd: number,
    turbo: boolean
  ) {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.droneOsc1 ||
      !this.droneOsc2 ||
      !this.droneRotorFilter ||
      !this.droneAirFilter ||
      !this.droneAirGain ||
      !this.droneMasterGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.droneMasterGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const speedNorm = Math.min(1.2, speedMs / 85);
    const accelNorm = Math.max(0, Math.min(1.2, accelLoad));
    const climbMod = verticalCmd > 0 ? 0.22 : verticalCmd < 0 ? -0.10 : 0;
    const turboMod = turbo ? 0.28 : 0;

    // Combine real speed + motor acceleration surge so punching throttle or climbing spikes rotor RPM immediately
    const totalLoad = Math.max(0, Math.min(1.5, speedNorm * 0.65 + accelNorm * 0.55 + climbMod + turboMod));
    const baseHz = 142 + totalLoad * 155;

    this.droneOsc1.frequency.setTargetAtTime(baseHz, now, 0.04);
    this.droneOsc2.frequency.setTargetAtTime(baseHz * (1.028 + accelNorm * 0.018), now, 0.04);
    this.droneRotorFilter.frequency.setTargetAtTime(440 + totalLoad * 820, now, 0.045);
    this.droneAirFilter.frequency.setTargetAtTime(980 + totalLoad * 1350, now, 0.05);
    this.droneAirGain.gain.setTargetAtTime(0.16 + totalLoad * 0.26, now, 0.045);
    this.droneMasterGain.gain.setTargetAtTime(0.048 + totalLoad * 0.058, now, 0.05);
  }

  public updateVehicle(
    inVehicle: boolean,
    rpm: number,
    throttle: number,
    drifting: boolean,
    turbo = false,
    speedKmh = 0,
    scrapeIntensity = 0,
    driftIntensity = 0,
    isMoto = false,
    stalled = false,
    luggingIntensity = 0,
    surface: SurfaceType = 'asphalt',
    airborne = false,
    isElectric = false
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
    if (!inVehicle || stalled) {
      this.engineGain.gain.setTargetAtTime(0, now, stalled ? 0.045 : 0.08);
      if (this.motoMasterGain) this.motoMasterGain.gain.setTargetAtTime(0, now, stalled ? 0.045 : 0.08);
      if (this.evGain) this.evGain.gain.setTargetAtTime(0, now, 0.05);
      if (!inVehicle) {
        this.screechGain.gain.setTargetAtTime(0, now, 0.06);
        this.screechToneGain.gain.setTargetAtTime(0, now, 0.06);
        this.scrapeGain.gain.setTargetAtTime(0, now, 0.04);
        this.scrapeOscGain.gain.setTargetAtTime(0, now, 0.04);
        if (this.surfaceNoiseGain) this.surfaceNoiseGain.gain.setTargetAtTime(0, now, 0.06);
        if (this.surfacePulseGain) this.surfacePulseGain.gain.setTargetAtTime(0, now, 0.06);
      }
      this.rocketNoiseGain.gain.setTargetAtTime(0, now, 0.08);
      this.rocketRumbleGain.gain.setTargetAtTime(0, now, 0.08);
      this.rocketSubGain.gain.setTargetAtTime(0, now, 0.08);
      this.wasTurbo = false;
      return;
    }

    if (this.droneMasterGain) {
      this.droneMasterGain.gain.setTargetAtTime(0, now, 0.08);
    }

    if (
      isMoto &&
      this.motoOsc1 &&
      this.motoOsc2 &&
      this.motoIntakeOsc &&
      this.motoIntakeFilter &&
      this.motoIntakeGain &&
      this.motoGasFilter &&
      this.motoGasGain &&
      this.motoPreDrive &&
      this.motoMidEq &&
      this.motoLpFilter &&
      this.motoMasterGain
    ) {
      // Mute 4-wheel car synth cleanly
      this.engineGain.gain.setTargetAtTime(0, now, 0.04);

      // True 1,350..13,500 RPM -> 720° 4-stroke cycle frequency (11.25 Hz idle -> 112.5 Hz redline!)
      const normRpm = Math.max(0, Math.min(1, (rpm - 0.11) / 0.89));
      const realRpm = 1350 + normRpm * 12150;
      // Subtle combustion cycle-to-cycle micro-instability (lumpy race-cam chop at idle!)
      const idleChop =
        (1 - Math.min(1, normRpm * 4.5)) *
        (1 - throttle * 0.7) *
        (Math.sin(now * 47.0) * 0.42 + (Math.random() - 0.5) * 0.55);
      const fCycle = Math.max(9.5, realRpm / 120 + idleChop);

      this.motoOsc1.frequency.setTargetAtTime(fCycle, now, 0.022);
      this.motoOsc2.frequency.setTargetAtTime(fCycle * 1.0045, now, 0.024);
      if (this.motoSubOsc) {
        this.motoSubOsc.frequency.setTargetAtTime(fCycle * 2.0, now, 0.022);
      }
      if (this.motoSubGain) {
        this.motoSubGain.gain.setTargetAtTime(0.46 + throttle * 0.24 + (1 - normRpm) * 0.14, now, 0.03);
      }
      this.motoIntakeOsc.frequency.setTargetAtTime(fCycle, now, 0.022);

      // Non-linear waveshaper drive slams harder when cracking the throttle open!
      const drive = 0.78 + throttle * 0.95 + normRpm * 0.38;
      this.motoPreDrive.gain.setTargetAtTime(drive, now, 0.025);

      // Pulsed combustion gas blast kept low & throaty (plus subtle overrun burble off-throttle)
      const overrunRasp = throttle < 0.05 && normRpm > 0.25 ? 0.09 : 0;
      this.motoGasFilter.frequency.setTargetAtTime(180 + normRpm * 520 + throttle * 180, now, 0.03);
      this.motoGasGain.gain.setTargetAtTime(0.06 + throttle * 0.08 + normRpm * 0.05 + overrunRasp, now, 0.03);

      // Warm low-mid exhaust body & controlled lowpass sweep (deep rumble without high-end buzz)
      this.motoMidEq.frequency.setTargetAtTime(320 + normRpm * 140, now, 0.04);
      const lpCutoff = 340 + Math.pow(normRpm, 1.1) * 1450 + throttle * (420 + normRpm * 350);
      this.motoLpFilter.frequency.setTargetAtTime(lpCutoff, now, 0.03);

      // Tamed Ram-Air induction pulse (low-mid warmth, no vacuum-cleaner hiss)
      this.motoIntakeFilter.frequency.setTargetAtTime(420 + normRpm * 680, now, 0.03);
      const intakeVol = Math.pow(throttle, 1.1) * (0.015 + normRpm * 0.045);
      this.motoIntakeGain.gain.setTargetAtTime(intakeVol, now, 0.025);

      // Heavy fuel-starvation / choke ("se ahoga al corte") when pinned at gear ceiling without upshifting!
      const atLimiter = normRpm > 0.945 && throttle > 0.25;
      const chokeWave = Math.sin(now * 98) + 0.5 * Math.sin(now * 163);
      const limiterChop = atLimiter ? (chokeWave < 0.05 ? 0.14 : 0.92) : 1.0;
      if (atLimiter) {
        // Drop filter cutoff during choke cycles so the engine audibly bogs/suffocates until upshift!
        this.motoLpFilter.frequency.setTargetAtTime(
          chokeWave < 0.05 ? 380 : lpCutoff * 0.85,
          now,
          0.008
        );
      }
      const targetOut = (0.24 + throttle * 0.16 + normRpm * 0.08) * limiterChop;
      this.motoMasterGain.gain.setTargetAtTime(targetOut, now, atLimiter ? 0.006 : 0.035);
      if (this.evGain) this.evGain.gain.setTargetAtTime(0, now, 0.04);
    } else if (isElectric && this.evOsc1 && this.evOsc2 && this.evFilter && this.evGain) {
      // Mute combustion car & moto engines cleanly
      this.engineGain.gain.setTargetAtTime(0, now, 0.03);
      if (this.motoMasterGain) this.motoMasterGain.gain.setTargetAtTime(0, now, 0.03);
      // Futuristic smooth electric motor hum + inverter harmonic whine proportional to speed & load
      const evFrac = Math.min(1, speedKmh / 200);
      const baseHz = 85 + evFrac * 410 + throttle * 24;
      this.evOsc1.frequency.setTargetAtTime(baseHz, now, 0.03);
      this.evOsc2.frequency.setTargetAtTime(baseHz * 3.04, now, 0.03);
      this.evFilter.frequency.setTargetAtTime(320 + evFrac * 1450 + throttle * 260, now, 0.04);
      const activeLoad = speedKmh > 1.2 || throttle > 0.05 ? 1 : 0;
      const evVol = activeLoad * (0.018 + evFrac * 0.055 + throttle * 0.045);
      this.evGain.gain.setTargetAtTime(evVol, now, 0.04);
    } else {
      if (this.motoMasterGain) this.motoMasterGain.gain.setTargetAtTime(0, now, 0.04);
      if (this.evGain) this.evGain.gain.setTargetAtTime(0, now, 0.04);
      // When lugging in too high a gear, engine chugs/sputters unevenly at low RPM ("traqueteo mecánico")
      const lugChop =
        luggingIntensity > 0.05 ? 0.52 + 0.48 * Math.sin(now * 44) : 1.0;
      const baseFreq = Math.max(24, (46 + rpm * 138) * (1 - luggingIntensity * 0.32));
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.035);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.035);
      this.engineFilter.frequency.setTargetAtTime(
        (210 + rpm * 950 + throttle * 350) * (1 - luggingIntensity * 0.35),
        now,
        0.045
      );
      this.engineGain.gain.setTargetAtTime(
        (0.11 + throttle * 0.09 + rpm * 0.05) * lugChop,
        now,
        0.025
      );
    }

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

    // === ROAD SURFACE ROLLING SOUND ===
    if (
      this.surfaceFilter &&
      this.surfaceNoiseGain &&
      this.surfacePulseFilter &&
      this.surfacePulseGain &&
      this.surfacePulseLfo
    ) {
      const rollFactor = airborne || speedKmh < 1.5 ? 0 : Math.min(1, speedKmh / 95);
      if (rollFactor <= 0.005) {
        this.surfaceNoiseGain.gain.setTargetAtTime(0, now, 0.05);
        this.surfacePulseGain.gain.setTargetAtTime(0, now, 0.05);
      } else {
        const speedMs = speedKmh / 3.6;
        if (surface === 'asphalt') {
          // Smooth, subtle high-mid tire whoosh on paved road
          this.surfaceFilter.frequency.setTargetAtTime(680 + rollFactor * 520, now, 0.06);
          this.surfaceFilter.Q.setTargetAtTime(0.7, now, 0.06);
          this.surfaceNoiseGain.gain.setTargetAtTime(0.012 + rollFactor * 0.036, now, 0.06);
          this.surfacePulseGain.gain.setTargetAtTime(0, now, 0.06);
        } else if (surface === 'cobble') {
          // Rhythmic stone-paver / cobblestone clatter on pedestrian streets
          this.surfaceFilter.frequency.setTargetAtTime(340 + rollFactor * 160, now, 0.05);
          this.surfaceFilter.Q.setTargetAtTime(1.1, now, 0.05);
          this.surfaceNoiseGain.gain.setTargetAtTime(0.025 + rollFactor * 0.045, now, 0.05);
          this.surfacePulseFilter.frequency.setTargetAtTime(290 + rollFactor * 180, now, 0.05);
          this.surfacePulseFilter.Q.setTargetAtTime(1.7, now, 0.05);
          this.surfacePulseLfo.frequency.setTargetAtTime(Math.max(5, Math.min(46, speedMs * 2.2)), now, 0.04);
          this.surfacePulseGain.gain.setTargetAtTime(0.04 + rollFactor * 0.095, now, 0.05);
          // Loose stone/panot tile "clon-clon" double-thud (front + rear axle)
          if (speedKmh >= 3.5 && now >= this.nextLooseTileTime) {
            const axleDelay = Math.max(0.045, Math.min(0.28, 2.6 / Math.max(1.2, speedMs)));
            const clackIntensity = Math.min(1, 0.35 + rollFactor * 0.65);
            this.playLooseTileClack(clackIntensity, axleDelay);
            const interval = Math.max(0.24, Math.min(1.1, (4.5 / Math.max(1.5, speedMs)) * (0.65 + Math.random() * 0.85)));
            this.nextLooseTileTime = now + interval;
          }
        } else if (surface === 'wood') {
          // Warm, hollow wooden plank resonance (e.g. Pont del Petroli / boardwalks)
          this.surfaceFilter.frequency.setTargetAtTime(220 + rollFactor * 90, now, 0.05);
          this.surfaceFilter.Q.setTargetAtTime(2.6, now, 0.05);
          this.surfaceNoiseGain.gain.setTargetAtTime(0.022 + rollFactor * 0.04, now, 0.05);
          this.surfacePulseFilter.frequency.setTargetAtTime(195 + rollFactor * 85, now, 0.05);
          this.surfacePulseFilter.Q.setTargetAtTime(3.4, now, 0.05);
          this.surfacePulseLfo.frequency.setTargetAtTime(Math.max(4, Math.min(34, speedMs * 1.15)), now, 0.04);
          this.surfacePulseGain.gain.setTargetAtTime(0.045 + rollFactor * 0.105, now, 0.05);
        } else {
          // Default gravel / dirt / off-road crunch
          this.surfaceFilter.frequency.setTargetAtTime(1350 + rollFactor * 750, now, 0.05);
          this.surfaceFilter.Q.setTargetAtTime(0.95, now, 0.05);
          this.surfaceNoiseGain.gain.setTargetAtTime(0.032 + rollFactor * 0.072, now, 0.05);
          this.surfacePulseFilter.frequency.setTargetAtTime(1650 + rollFactor * 600, now, 0.05);
          this.surfacePulseFilter.Q.setTargetAtTime(1.4, now, 0.05);
          this.surfacePulseLfo.frequency.setTargetAtTime(Math.max(8, Math.min(54, speedMs * 3.6)), now, 0.04);
          this.surfacePulseGain.gain.setTargetAtTime(0.03 + rollFactor * 0.07, now, 0.05);
        }
      }
    }
  }

  /**
   * Hollow double "clon-clon" thud of loose cobblestones/panot tiles under front & rear wheels.
   */
  private playLooseTileClack(intensity: number, rearDelaySec: number) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const triggerTap = (delay: number, gainScale: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = this.ctx.currentTime + delay;
      const baseFreq = (155 + Math.random() * 45) * gainScale;
      const peakGain = (0.055 + intensity * 0.075) * gainScale;

      // Hollow stone-slab body ("clon")
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(64 + Math.random() * 14, t0 + 0.062);

      // Subtle ceramic/stone knock overtone
      const tapOsc = this.ctx.createOscillator();
      tapOsc.type = 'sine';
      tapOsc.frequency.setValueAtTime(baseFreq * 1.85, t0);
      tapOsc.frequency.exponentialRampToValueAtTime(110, t0 + 0.032);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(peakGain, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.075);

      const tapG = this.ctx.createGain();
      tapG.gain.setValueAtTime(0.001, t0);
      tapG.gain.linearRampToValueAtTime(peakGain * 0.45, t0 + 0.003);
      tapG.gain.exponentialRampToValueAtTime(0.001, t0 + 0.036);

      osc.connect(g);
      tapOsc.connect(tapG);
      g.connect(this.masterGain);
      tapG.connect(this.masterGain);

      osc.start(t0);
      osc.stop(t0 + 0.08);
      tapOsc.start(t0);
      tapOsc.stop(t0 + 0.04);
    };

    // Front wheel hits loose tile, then rear wheel hits it right after ("clon-clon")
    triggerTap(0, 1.0);
    triggerTap(rearDelaySec, 0.85);
  }

  /**
   * Crisp anti-lag / quickshifter exhaust backfire pop & crackle ("petardeo") on gear shifts!
   */
  public playBackfire(doublePop = false, isMoto = false) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const triggerPop = (delaySec: number, gainPeak: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = this.ctx.currentTime + delaySec;

      // Sharp noise crack (snappier & higher titanium resonance on Moto Akrapovic quickshifter!)
      const dur = isMoto ? 0.068 : 0.085;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * (isMoto ? 0.18 : 0.22)));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (isMoto ? 820 : 520) + Math.random() * (isMoto ? 420 : 260);
      bp.Q.value = isMoto ? 1.35 : 0.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainPeak * (isMoto ? 1.15 : 1.0), t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t0);

      // Punchy exhaust thump
      const osc = this.ctx.createOscillator();
      osc.type = isMoto ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(isMoto ? 245 : 195, t0);
      osc.frequency.exponentialRampToValueAtTime(isMoto ? 56 : 48, t0 + (isMoto ? 0.06 : 0.075));
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(gainPeak * 0.88, t0);
      og.gain.exponentialRampToValueAtTime(0.001, t0 + (isMoto ? 0.065 : 0.08));
      osc.connect(og);
      og.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + (isMoto ? 0.07 : 0.085));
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

  /**
   * Crisp wooden bench breaking sound: dry timber snap + layered splintering cracks + hollow wood thud.
   */
  public playWoodBreak(intensity = 1.0) {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const clamped = Math.min(1.3, Math.max(0.4, intensity));
    const now = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;

    // 1. Hollow wooden frame impact thump
    const thump = this.ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(190, now);
    thump.frequency.exponentialRampToValueAtTime(54, now + 0.12);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.65 * clamped, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.14);

    // 2. Staggered dry wood-plank snaps ("crack-crack-crunch!")
    const crackAt = (delay: number, freq: number, q: number, dur: number, gain: number) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = now + delay;
      const len = Math.floor(sr * dur);
      const buf = this.ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.exp(-i / (len * 0.22));
        const r = Math.random() * 2 - 1;
        d[i] = r * Math.abs(r) * env;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      bp.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain * clamped, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t0);
    };

    crackAt(0.0, 980, 2.4, 0.11, 0.95);
    crackAt(0.018, 1750, 2.8, 0.09, 0.78);
    crackAt(0.045, 740, 2.1, 0.13, 0.65);
    crackAt(0.085, 1420, 3.0, 0.08, 0.45);
  }

  /**
   * Solid tree trunk thud + rustling canopy leaves when hitting a street tree.
   */
  public playTreeHit(intensity = 0.8) {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const clamped = Math.min(1.2, Math.max(0.3, intensity));
    const now = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;

    // 1. Heavy solid wood trunk thud
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.62 * clamped, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);

    // 2. Crisp leafy canopy rustle ("shhh-shhh")
    const dur = 0.42;
    const len = Math.floor(sr * dur);
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI) * Math.exp(-i / (len * 0.55));
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3400;
    bp.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.34 * clamped, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /**
   * Crisp hollow metallic pole/sign clang + resonant steel ring when knocking over traffic signs,
   * traffic lights, streetlamps, bollards, or metal trash bins.
   */
  public playMetalPoleHit(intensity = 0.8) {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const clamped = Math.min(1.3, Math.max(0.3, intensity));
    const now = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;

    // 1. Sharp metallic impact transient
    const len = Math.floor(sr * 0.14);
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.24));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 2.0;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.55 * clamped, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);

    // 2. Hollow galvanized steel tube resonant ring partials ("CLANG-tinggg!")
    const modes: [number, number, number][] = [
      [580 + Math.random() * 80, 0.34, 0.28],
      [1340 + Math.random() * 140, 0.24, 0.36],
      [2460 + Math.random() * 220, 0.16, 0.32],
      [3680 + Math.random() * 280, 0.09, 0.24],
    ];
    for (const [freq, amp, dur] of modes) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(amp * clamped, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    }

    // 3. Secondary hollow metallic clatter when the sign hits the asphalt ~0.26s later
    const t2 = now + 0.26;
    const clatter = this.ctx.createOscillator();
    clatter.type = 'triangle';
    clatter.frequency.setValueAtTime(920, t2);
    clatter.frequency.exponentialRampToValueAtTime(640, t2 + 0.14);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.18 * clamped, t2);
    cg.gain.exponentialRampToValueAtTime(0.001, t2 + 0.15);
    clatter.connect(cg);
    cg.connect(this.masterGain);
    clatter.start(t2);
    clatter.stop(t2 + 0.16);
  }

  /**
   * Realistic shattering tempered glass ("sonido de cristales rotos") when smashing a glass bus shelter:
   * 1. Sharp brittle glass-pane crack snap
   * 2. Wide high-frequency crystalline fracture burst
   * 3. Inharmonic high glass bell modes (2.7 kHz - 9.4 kHz)
   * 4. Cascading shower of broken glass shards tinkling across the pavement
   */
  public playGlassShatter(intensity = 1.0) {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const clamped = Math.min(1.35, Math.max(0.45, intensity));
    const now = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;

    // 1. Initial tempered-glass pane tension snap + frame thud
    const snap = this.ctx.createOscillator();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(1080, now);
    snap.frequency.exponentialRampToValueAtTime(210, now + 0.055);
    const snapGain = this.ctx.createGain();
    snapGain.gain.setValueAtTime(0.55 * clamped, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    snap.connect(snapGain);
    snapGain.connect(this.masterGain);
    snap.start(now);
    snap.stop(now + 0.065);

    // 2. Main crystalline fracture burst (spiky modulated high-frequency crackle)
    const burstDur = 0.34;
    const burstLen = Math.floor(sr * burstDur);
    const burstBuf = this.ctx.createBuffer(1, burstLen, sr);
    const bd = burstBuf.getChannelData(0);
    for (let i = 0; i < burstLen; i++) {
      const env = Math.exp(-i / (burstLen * 0.24));
      // Spiky cubic random distribution gives crisp brittle crackle rather than soft hiss
      const r = Math.random() * 2 - 1;
      const spike = Math.random() < 0.14 ? 2.1 : 0.75;
      bd[i] = r * Math.abs(r) * env * spike;
    }
    const burstSrc = this.ctx.createBufferSource();
    burstSrc.buffer = burstBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2400;
    hp.Q.value = 0.9;
    const peak = this.ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.value = 5400;
    peak.Q.value = 1.4;
    peak.gain.value = 7.5;
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.88 * clamped, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + burstDur);
    burstSrc.connect(hp);
    hp.connect(peak);
    peak.connect(bg);
    bg.connect(this.masterGain);
    burstSrc.start(now);

    // 3. Primary inharmonic glass-pane resonant ring modes right at fracture
    const primaryModes = [2780, 3640, 4890, 6150, 7480, 8820];
    for (let i = 0; i < primaryModes.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      const f = primaryModes[i] * (0.95 + Math.random() * 0.1);
      const t0 = now + i * 0.004;
      const d = 0.075 + Math.random() * 0.095;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, t0 + d);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime((0.18 - i * 0.018) * clamped, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + d);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + d + 0.01);
    }

    // 4. Cascading shower of tempered glass cubes tinkling & bouncing on the sidewalk (22 micro-shards)
    const shardCount = 22;
    for (let s = 0; s < shardCount; s++) {
      const delay = 0.035 + Math.pow(Math.random(), 1.55) * 0.68;
      const t0 = now + delay;
      const shardDur = 0.024 + Math.random() * 0.045;
      const freqA = 3300 + Math.random() * 6200;
      const freqB = freqA * (1.31 + Math.random() * 0.24);
      const amp = (0.06 + Math.random() * 0.11) * clamped * (1 - delay * 0.72);

      for (const f of [freqA, freqB]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t0);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(Math.max(0.002, amp), t0);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + shardDur);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t0);
        osc.stop(t0 + shardDur + 0.005);
      }
    }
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

  /**
   * Mechanical engine stall clunk, transmission judder & dying sputter ("motor calado").
   */
  public playEngineStall() {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;

    // 1. Heavy drivetrain/gearbox mechanical clunk ("CLONK!")
    const clunk = this.ctx.createOscillator();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(145, now);
    clunk.frequency.exponentialRampToValueAtTime(28, now + 0.16);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.68, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    clunk.connect(cg);
    cg.connect(this.masterGain);
    clunk.start(now);
    clunk.stop(now + 0.19);

    // 2. Stuttered cylinder knock-cough-die ("tuf-tuf...")
    for (const [delay, freq, amp] of [
      [0.0, 68, 0.28],
      [0.075, 52, 0.22],
      [0.15, 38, 0.14],
    ] as [number, number, number][]) {
      const t0 = now + delay;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(22, t0 + 0.065);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 280;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(amp, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.075);
    }

    // 3. Metallic clutch-spring rattle
    const len = Math.floor(sr * 0.14);
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1180;
    bp.Q.value = 3.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
  }

  /**
   * Electric starter motor crank + engine catch ("ñi-ñi-ñi-BRUM") when restarting after a stall.
   */
  public playEngineStart(isMoto = false) {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    for (let i = 0; i < 3; i++) {
      const t0 = now + i * 0.095;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(isMoto ? 340 : 210, t0);
      osc.frequency.linearRampToValueAtTime(isMoto ? 420 : 255, t0 + 0.075);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isMoto ? 820 : 520;
      bp.Q.value = 2.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.01, t0 + 0.085);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.09);
    }

    // Combustion catch flare
    const catchT = now + 0.27;
    const catchOsc = this.ctx.createOscillator();
    catchOsc.type = 'sawtooth';
    catchOsc.frequency.setValueAtTime(isMoto ? 140 : 95, catchT);
    catchOsc.frequency.exponentialRampToValueAtTime(isMoto ? 80 : 52, catchT + 0.22);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isMoto ? 900 : 480;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.28, catchT);
    cg.gain.exponentialRampToValueAtTime(0.001, catchT + 0.24);
    catchOsc.connect(lp);
    lp.connect(cg);
    cg.connect(this.masterGain);
    catchOsc.start(catchT);
    catchOsc.stop(catchT + 0.25);
  }

  public playHorn(isMoto = false) {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Progressive angelic Maj9 arpeggiated chord (warm sine + soft triangle through lowpass)
    const chord = isMoto
      ? [329.63, 493.88, 622.25, 739.99, 830.61] // E4 - B4 - D#5 - F#5 - G#5
      : [261.63, 392.0, 493.88, 587.33, 659.25]; // C4 - G4 - B4 - D5 - E5

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, now);
    lp.frequency.exponentialRampToValueAtTime(2600, now + 0.35);
    lp.Q.value = 0.7;
    lp.connect(this.masterGain);

    chord.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t0 = now + idx * 0.055;
      const dur = 0.72 + idx * 0.06;

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = freq;

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = freq * 1.003; // gentle shimmer detune

      const g = this.ctx.createGain();
      const peak = 0.065 - idx * 0.005;
      g.gain.setValueAtTime(0.0008, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.065);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);

      const g2 = this.ctx.createGain();
      g2.gain.value = 0.35;

      osc1.connect(g);
      osc2.connect(g2);
      g2.connect(g);
      g.connect(lp);

      osc1.start(t0);
      osc2.start(t0);
      osc1.stop(t0 + dur + 0.02);
      osc2.stop(t0 + dur + 0.02);
    });
  }
}
