import * as THREE from 'three';

export interface MobileControlCallbacks {
  onShiftDown: () => void;
  onShiftUp: () => void;
  onToggleAutoGear: () => void;
  onToggleSport: () => void;
  onToggleEnterExit: () => void;
  onResetUpright: () => void;
  onCycleCamera: () => void;
  onUnlockAudio: () => void;
}

export interface MobileInputState {
  active: boolean;
  steer: number; // -1 (right) .. +1 (left)
  moveY: number; // -1 (back) .. +1 (forward) for foot/drone stick
  droneAlt: number; // -1 (descend) .. +1 (ascend) for right drone joystick
  throttle: number; // 0..1
  brake: number; // 0..1
  handbrake: boolean;
  turbo: boolean;
  tiltActive: boolean;
  tiltRollRad: number; // physical phone tilt angle in radians (+ = tilted left)
}

/**
 * Multi-touch mobile driving & exploration controls:
 * - Interactive analog SVG steering wheel (rotates up to +/-130 deg)
 * - Gas (with double-tap Turbo), Brake/Reverse, and Handbrake/Drift pedals
 * - Quick shift (Q-/E+), Sport toggle (X), Enter/Exit (F), Camera (C), and Flip (R)
 */
export class MobileControls {
  public readonly state: MobileInputState = {
    active: false,
    steer: 0,
    moveY: 0,
    droneAlt: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    turbo: false,
    tiltActive: false,
    tiltRollRad: 0,
  };

  private rootEl = document.getElementById('mobile-controls')!;
  private wheelZone = document.getElementById('touch-wheel-zone')!;
  private wheelSvg = document.getElementById('touch-wheel-svg')!;
  private droneLeftPad = document.getElementById('drone-left-pad')!;
  private droneLeftKnob = document.getElementById('drone-left-knob')!;
  private wheelHintEl = this.wheelZone.querySelector('.touch-wheel-hint') as HTMLElement;
  private btnGas = document.getElementById('touch-gas')!;
  private gasFillEl = document.getElementById('touch-gas-fill')!;
  private gasPctEl = document.getElementById('touch-gas-pct')!;
  private btnBrake = document.getElementById('touch-brake')!;
  private btnDrift = document.getElementById('touch-drift')!;
  private btnGearDown = document.getElementById('touch-gear-down')!;
  private btnGearUp = document.getElementById('touch-gear-up')!;
  private gearsColEl = document.getElementById('touch-gears-col')!;
  private btnAuto = document.getElementById('touch-auto')!;
  private btnAutoLabel = document.getElementById('touch-auto-label')!;
  private btnTilt = document.getElementById('touch-tilt')!;
  private btnSport = document.getElementById('touch-sport')!;
  private btnEnter = document.getElementById('touch-enter')!;
  private btnFlip = document.getElementById('touch-flip')!;
  private btnCam = document.getElementById('touch-cam')!;
  private pedalsRowEl = document.getElementById('touch-pedals-row')!;
  private droneAltZone = document.getElementById('touch-drone-alt')!;
  private droneAltKnob = document.getElementById('touch-drone-alt-knob')!;

  private wheelPointerId: number | null = null;
  private wheelCenterX = 0;
  private wheelCenterY = 0;
  private lastGasTapTime = 0;
  private sportMode = false;
  private inDrone = false;
  private tiltEnabled = false;
  private tiltListenerBound = false;
  private tiltNeutralDeg: number | null = null;
  private tiltTargetSteer = 0;
  private tiltEventReceived = false;
  private callbacks: MobileControlCallbacks;

  constructor(callbacks: MobileControlCallbacks) {
    this.callbacks = callbacks;
    this.detectAndEnable();
    this.bindSteeringWheel();
    this.bindPedals();
    this.bindDroneAltStick();
    this.bindActionButtons();
  }

  private detectAndEnable() {
    const isTouch =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;

    if (isTouch) {
      this.enable();
    } else {
      // Also auto-enable on first touch event (e.g. hybrid tablet / DevTools device emulation)
      window.addEventListener(
        'touchstart',
        () => {
          this.enable();
        },
        { once: true, passive: true }
      );
    }
  }

  public enable() {
    if (this.state.active) return;
    this.state.active = true;
    document.body.classList.add('is-mobile');
    this.rootEl.classList.remove('hidden');
  }

  private bindSteeringWheel() {
    const updateFromPoint = (clientX: number, clientY: number) => {
      // Longer throw (96px) in drone mode so the thumb has to stretch further for max 2000 km/h speed
      const maxRadius = this.inDrone ? 96 : 62;
      const dx = clientX - this.wheelCenterX;
      const dy = clientY - this.wheelCenterY;
      // Vehicle steer: +1 = left, -1 = right
      const steer = Math.max(-1, Math.min(1, -dx / maxRadius));
      const moveY = Math.max(-1, Math.min(1, -dy / maxRadius));
      this.state.steer = Math.abs(steer) < 0.06 ? 0 : steer;
      this.state.moveY = Math.abs(moveY) < 0.08 ? 0 : moveY;
      this.wheelSvg.style.transform = `rotate(${(-this.state.steer * 130).toFixed(1)}deg)`;

      // Move 2D gamepad thumbstick knob inside circular well (clamped to max visual radius 32px)
      const dist = Math.hypot(dx, dy);
      const maxKnob = 32;
      const scale = dist > maxKnob ? maxKnob / dist : 1;
      this.droneLeftKnob.style.transform = `translate(${(dx * scale).toFixed(1)}px, ${(dy * scale).toFixed(1)}px)`;
    };

    const releaseWheel = () => {
      this.wheelPointerId = null;
      this.state.moveY = 0;
      this.wheelZone.classList.remove('grabbing');
      this.droneLeftKnob.style.transform = 'translate(0px, 0px)';
      if (!this.tiltEnabled) {
        this.state.steer = 0;
        this.wheelSvg.style.transform = 'rotate(0deg)';
      }
    };

    this.wheelZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onUnlockAudio();
      if (this.wheelPointerId !== null) return;
      this.wheelPointerId = e.pointerId;
      this.wheelZone.setPointerCapture(e.pointerId);
      const rect = this.wheelZone.getBoundingClientRect();
      this.wheelCenterX = rect.left + rect.width * 0.5;
      this.wheelCenterY = rect.top + rect.height * 0.5;
      this.wheelZone.classList.add('grabbing');
      updateFromPoint(e.clientX, e.clientY);
    });

    this.wheelZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.wheelPointerId) return;
      e.preventDefault();
      updateFromPoint(e.clientX, e.clientY);
    });

    this.wheelZone.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.wheelPointerId) return;
      releaseWheel();
    });
    this.wheelZone.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== this.wheelPointerId) return;
      releaseWheel();
    });
  }

  private bindHoldButton(
    el: HTMLElement,
    onChange: (pressed: boolean) => void
  ) {
    let activeId: number | null = null;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onUnlockAudio();
      if (activeId !== null) return;
      activeId = e.pointerId;
      el.setPointerCapture(e.pointerId);
      el.classList.add('pressed');
      onChange(true);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      el.classList.remove('pressed');
      onChange(false);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  private bindPedals() {
    // Analog slide-up accelerator:
    // - Bottom 1/3 of pedal = gentle constant low-speed cruise (14% throttle)
    // - Upper 2/3 (1/3 -> top) = gradual acceleration from 14% -> 100%
    // - Nitro (blue bar) ONLY activates when Sport mode is ON!
    let gasPointerId: number | null = null;
    const updateGasFromY = (clientY: number) => {
      const rect = this.btnGas.getBoundingClientRect();
      const rawFrac = Math.max(0, (rect.bottom - clientY) / Math.max(1, rect.height));
      // Taller pedal low-speed precision curve:
      // - Bottom 45%: smooth 4% -> 25% throttle for easy low-speed control
      // - Upper 55%: progressive 25% -> 100% power curve
      const throttle =
        rawFrac <= 0.45
          ? 0.04 + (rawFrac / 0.45) * 0.21
          : Math.min(1.0, 0.25 + Math.pow((rawFrac - 0.45) / 0.55, 1.45) * 0.75);

      this.state.throttle = throttle;
      if (!this.sportMode) {
        this.state.turbo = false;
      } else if (rawFrac > 1.05) {
        this.state.turbo = true;
      }
      const fillPct = Math.round(Math.max(0.05, Math.min(1.0, rawFrac)) * 100);
      this.gasFillEl.style.height = `${fillPct}%`;
      const nitroActive = this.sportMode && this.state.turbo;
      this.gasPctEl.textContent = nitroActive ? 'NITRO' : `${Math.round(throttle * 100)}%`;
      this.btnGas.classList.toggle('turbo-on', nitroActive);
    };

    const releaseGas = () => {
      gasPointerId = null;
      this.state.throttle = 0;
      this.state.turbo = false;
      this.btnGas.classList.remove('pressed', 'turbo-on');
      this.gasFillEl.style.height = '0%';
      this.gasPctEl.textContent = '0%';
    };

    this.btnGas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onUnlockAudio();
      if (gasPointerId !== null) return;
      gasPointerId = e.pointerId;
      this.btnGas.setPointerCapture(e.pointerId);
      this.btnGas.classList.add('pressed');
      const now = performance.now();
      if (this.sportMode && now - this.lastGasTapTime < 360) {
        this.state.turbo = true;
      } else if (!this.sportMode) {
        this.state.turbo = false;
      }
      this.lastGasTapTime = now;
      updateGasFromY(e.clientY);
    });

    this.btnGas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== gasPointerId) return;
      e.preventDefault();
      updateGasFromY(e.clientY);
    });

    this.btnGas.addEventListener('pointerup', (e) => {
      if (e.pointerId !== gasPointerId) return;
      releaseGas();
    });
    this.btnGas.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== gasPointerId) return;
      releaseGas();
    });

    this.bindHoldButton(this.btnBrake, (pressed) => {
      this.state.brake = pressed ? 1 : 0;
    });

    this.bindHoldButton(this.btnDrift, (pressed) => {
      this.state.handbrake = pressed;
    });
  }

  private bindDroneAltStick() {
    let altPointerId: number | null = null;
    let centerY = 0;
    const maxTravel = 32;

    const updateFromY = (clientY: number) => {
      const dy = Math.max(-maxTravel, Math.min(maxTravel, clientY - centerY));
      const val = -dy / maxTravel; // drag UP => +1 (ascend), drag DOWN => -1 (descend)
      this.state.droneAlt = Math.abs(val) < 0.1 ? 0 : val;
      this.droneAltKnob.style.transform = `translateY(${dy.toFixed(1)}px)`;
    };

    const release = () => {
      altPointerId = null;
      this.state.droneAlt = 0;
      this.droneAltZone.classList.remove('grabbing');
      this.droneAltKnob.style.transform = 'translateY(0px)';
    };

    this.droneAltZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onUnlockAudio();
      if (altPointerId !== null) return;
      altPointerId = e.pointerId;
      this.droneAltZone.setPointerCapture(e.pointerId);
      const rect = this.droneAltZone.querySelector('.gamepad-stick-base')!.getBoundingClientRect();
      centerY = rect.top + rect.height * 0.5;
      this.droneAltZone.classList.add('grabbing');
      updateFromY(e.clientY);
    });

    this.droneAltZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== altPointerId) return;
      e.preventDefault();
      updateFromY(e.clientY);
    });

    this.droneAltZone.addEventListener('pointerup', (e) => {
      if (e.pointerId !== altPointerId) return;
      release();
    });
    this.droneAltZone.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== altPointerId) return;
      release();
    });
  }

  private bindActionButtons() {
    const bindTap = (el: HTMLElement, fn: () => void) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.callbacks.onUnlockAudio();
        el.classList.add('pressed');
        fn();
      });
      const up = () => el.classList.remove('pressed');
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    };

    bindTap(this.btnGearDown, () => this.callbacks.onShiftDown());
    bindTap(this.btnGearUp, () => this.callbacks.onShiftUp());
    bindTap(this.btnAuto, () => this.callbacks.onToggleAutoGear());
    bindTap(this.btnSport, () => this.callbacks.onToggleSport());
    bindTap(this.btnEnter, () => this.callbacks.onToggleEnterExit());
    bindTap(this.btnFlip, () => this.callbacks.onResetUpright());
    bindTap(this.btnCam, () => this.callbacks.onCycleCamera());

    // Bind 'click' directly so iOS 13+ Safari grants DeviceOrientationEvent.requestPermission()!
    this.btnTilt.addEventListener('click', (e) => {
      e.preventDefault();
      this.callbacks.onUnlockAudio();
      void this.toggleTiltSteering();
    });
  }

  /**
   * Computes screen-orientation-corrected horizontal steering angle (in degrees, + = steer LEFT, - = steer RIGHT)
   * across Portrait (0°), Landscape-Left (90°), Landscape-Right (270°/-90°), and Upside-Down (180°).
   */
  private extractScreenTiltDeg(beta: number, gamma: number): number {
    const scrAngle =
      typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.angle === 'number'
        ? screen.orientation.angle
        : typeof (window as unknown as { orientation?: number }).orientation === 'number'
          ? ((window as unknown as { orientation: number }).orientation + 360) % 360
          : window.innerWidth > window.innerHeight
            ? 90
            : 0;

    if (scrAngle === 90) {
      // Landscape-Primary (top of phone in LEFT hand): lowering left hand => beta < 0 => steer LEFT (+)
      return -beta;
    }
    if (scrAngle === 270 || scrAngle === -90) {
      // Landscape-Secondary (top of phone in RIGHT hand): raising right hand => beta > 0 => steer LEFT (+)
      return beta;
    }
    if (scrAngle === 180) {
      return gamma;
    }
    // Portrait (0°): tilting left => gamma < 0 => steer LEFT (+)
    return -gamma;
  }

  private handleDeviceOrientation = (e: DeviceOrientationEvent) => {
    if (!this.tiltEnabled || e.beta === null || e.gamma === null) return;
    this.tiltEventReceived = true;

    const rawDeg = this.extractScreenTiltDeg(e.beta, e.gamma);
    if (this.tiltNeutralDeg === null) {
      // Auto-calibrate neutral holding angle on activation (clamped to +/-12 deg so extreme tilt doesn't skew center)
      this.tiltNeutralDeg = Math.max(-12, Math.min(12, rawDeg));
    }

    const deltaDeg = rawDeg - this.tiltNeutralDeg;
    const deadzone = 3.5;
    const maxTiltDeg = 42.0;

    // Smooth physical tilt angle (radians) so the 3D camera can stay horizon-locked with the phone
    const clampedRad = THREE.MathUtils.degToRad(Math.max(-32, Math.min(32, deltaDeg)));
    this.state.tiltRollRad = this.state.tiltRollRad + (clampedRad - this.state.tiltRollRad) * 0.24;

    if (Math.abs(deltaDeg) <= deadzone) {
      this.tiltTargetSteer = 0;
    } else {
      const sign = Math.sign(deltaDeg);
      const norm = Math.min(1, (Math.abs(deltaDeg) - deadzone) / (maxTiltDeg - deadzone));
      // Gentler progressive curve (1.65) + wider max tilt (42°) for calmer mobile tilt steering
      this.tiltTargetSteer = sign * Math.pow(norm, 1.65);
    }

    // If user isn't overriding with thumb on the virtual wheel, smoothly filter gyroscope steering
    if (this.wheelPointerId === null) {
      this.state.steer = this.state.steer + (this.tiltTargetSteer - this.state.steer) * 0.24;
      if (Math.abs(this.state.steer) < 0.015) this.state.steer = 0;
      this.wheelSvg.style.transform = `rotate(${(-this.state.steer * 130).toFixed(1)}deg)`;
    }
  };

  private async toggleTiltSteering() {
    if (this.tiltEnabled) {
      this.disableTiltSteering('◀ VOLANTE ▶');
      return;
    }

    if (typeof window.DeviceOrientationEvent === 'undefined') {
      if (this.wheelHintEl) this.wheelHintEl.textContent = '⚠️ SIN GIROSCOPIO';
      return;
    }

    // iOS 13+ requires explicit permission call inside user click handler
    const DevOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof DevOrient.requestPermission === 'function') {
      try {
        const perm = await DevOrient.requestPermission();
        if (perm !== 'granted') {
          if (this.wheelHintEl) this.wheelHintEl.textContent = '⚠️ PERMISO DENEGADO';
          return;
        }
      } catch {
        if (this.wheelHintEl) this.wheelHintEl.textContent = '⚠️ REQUIERE HTTPS';
        return;
      }
    }

    this.tiltEnabled = true;
    this.state.tiltActive = true;
    this.tiltNeutralDeg = null;
    this.tiltTargetSteer = 0;
    this.tiltEventReceived = false;
    this.btnTilt.classList.add('tilt-on');
    this.btnTilt.textContent = '📱 GIRO ON';
    this.wheelZone.classList.add('tilt-mode');
    if (this.wheelHintEl) this.wheelHintEl.textContent = '📱 INCLINA EL MÓVIL';

    if (!this.tiltListenerBound) {
      window.addEventListener('deviceorientation', this.handleDeviceOrientation, true);
      window.addEventListener('orientationchange', () => {
        this.tiltNeutralDeg = null; // Re-zero neutral steering angle on portrait/landscape flip
      });
      this.tiltListenerBound = true;
    }

    // Detect if mobile browser blocked sensor events (e.g. plain HTTP LAN instead of HTTPS)
    window.setTimeout(() => {
      if (this.tiltEnabled && !this.tiltEventReceived) {
        const msg = !window.isSecureContext ? '⚠️ GIRO PIDE HTTPS' : '⚠️ SIN SENSOR GIRO';
        this.disableTiltSteering(msg);
      }
    }, 900);
  }

  private disableTiltSteering(hintText: string) {
    this.tiltEnabled = false;
    this.state.tiltActive = false;
    this.state.tiltRollRad = 0;
    this.tiltNeutralDeg = null;
    this.tiltTargetSteer = 0;
    this.btnTilt.classList.remove('tilt-on');
    this.btnTilt.textContent = '📱 GIRO';
    this.wheelZone.classList.remove('tilt-mode');
    if (this.wheelHintEl) this.wheelHintEl.textContent = hintText;
    if (this.wheelPointerId === null) {
      this.state.steer = 0;
      this.wheelSvg.style.transform = 'rotate(0deg)';
    }
  }

  public syncMode(
    inVehicle: boolean,
    inDrone: boolean,
    sportMode: boolean,
    flipped: boolean,
    autoTransmission = true
  ) {
    if (!this.state.active) return;
    this.sportMode = sportMode;
    this.inDrone = inDrone;
    if (!sportMode && this.state.turbo) {
      this.state.turbo = false;
      this.btnGas.classList.remove('turbo-on');
      this.gasPctEl.textContent = `${Math.round(this.state.throttle * 100)}%`;
    }

    this.gearsColEl.classList.toggle('hidden', !inVehicle || inDrone || autoTransmission);
    this.btnAuto.classList.toggle('hidden', !inVehicle || inDrone);
    this.btnSport.classList.toggle('hidden', !inVehicle || inDrone);
    this.btnFlip.classList.toggle('hidden', !inVehicle || inDrone || !flipped);
    this.btnEnter.classList.toggle('hidden', inDrone);

    this.btnAuto.classList.toggle('auto-on', autoTransmission);
    this.btnAutoLabel.textContent = autoTransmission ? 'AUTO' : 'MAN';
    this.btnAuto.setAttribute('aria-pressed', String(autoTransmission));

    this.btnSport.classList.toggle('sport-on', sportMode);
    this.btnSport.textContent = 'SPORT';
    this.btnSport.setAttribute('aria-pressed', String(sportMode));

    this.pedalsRowEl.classList.toggle('hidden', inDrone);
    this.droneAltZone.classList.toggle('hidden', !inDrone);
    this.wheelSvg.classList.toggle('hidden', inDrone);
    this.droneLeftPad.classList.toggle('hidden', !inDrone);
    this.wheelZone.classList.toggle('drone-stick-mode', inDrone);

    if (inDrone) {
      if (this.wheelHintEl && !this.tiltEnabled) this.wheelHintEl.textContent = 'MOVER DRON';
    } else if (inVehicle) {
      if (this.wheelHintEl && !this.tiltEnabled) this.wheelHintEl.textContent = '◀ VOLANTE ▶';
      this.btnGas.querySelector('.pedal-label')!.textContent = 'ACEL';
      this.btnBrake.classList.remove('hidden');
      this.btnBrake.querySelector('.pedal-label')!.textContent = 'FRENO';
      this.btnDrift.querySelector('.pedal-label')!.textContent = 'DRIFT';
      this.btnEnter.textContent = 'BAJAR';
    } else {
      if (this.wheelHintEl && !this.tiltEnabled) this.wheelHintEl.textContent = '◀ MOVER ▶';
      this.btnGas.querySelector('.pedal-label')!.textContent = 'CORRER';
      this.btnBrake.classList.add('hidden');
      this.btnDrift.querySelector('.pedal-label')!.textContent = 'SALTAR';
      this.btnEnter.textContent = 'COCHE';
    }
  }
}
