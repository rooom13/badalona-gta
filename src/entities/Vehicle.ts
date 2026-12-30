import * as THREE from 'three';
import { ElevationService } from '../world/ElevationService';
import { SpatialGrid } from '../world/SpatialGrid';
import type { SurfaceType } from '../world/builders/RoadBuilder';
import { buildCarMesh } from './vehicles/CarMeshBuilder';
import { buildMotoMesh } from './vehicles/MotoMeshBuilder';

export type VehiclePreset = 'supercar' | 'moto' | 'taxi' | 'suv' | 'electric';
export type HeadlightMode = 0 | 1 | 2; // 0 = Off, 1 = Low beam (Normales), 2 = Low + High beam (Largas)

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1 (left = +1, right = -1)
  handbrake: boolean;
  turbo?: boolean;
  wheelie?: boolean;
}

export type SurfaceHeightSampler = (x: number, z: number, refY: number) => number;

export class Vehicle {
  public readonly name: string;
  public readonly preset: VehiclePreset;
  public readonly isMoto: boolean;
  public readonly isElectric: boolean;
  public readonly root = new THREE.Group();
  readonly bodyTiltGroup = new THREE.Group();
  public occupied = false;
  public wheelieActive = false;

  // Spatial & true 2D world velocity state (enables authentic slip-angle drifting!)
  public position = new THREE.Vector3();
  public heading = 0; // radians; 0 faces -Z (North)
  public velX = 0;
  public velZ = 0;
  public speed = 0; // signed forward speed (m/s)
  public lateralSpeed = 0; // signed lateral slide speed (m/s)
  public yawRate = 0;
  public steerAngle = 0;
  public rpm = 0.11; // normalized 0..1 (850..8200 RPM)
  public rpmValue = 850;
  public stalled = false;
  public luggingIntensity = 0; // 0..1 mechanical engine lugging/shudder intensity
  public stallEvent: 'none' | 'stall' | 'start' = 'none';
  private stallTimer = 0;
  private lugSoundCooldown = 0;
  public autoTransmission = true;
  preFlipAutoMode: boolean | null = null;
  public gearNum = 1; // -1 = R, 0 = N, 1..6 = realistic 6-speed manual / auto
  public gear: string = '1';
  public drifting = false;
  public driftIntensity = 0; // 0..1 tire slip intensity for realistic tire screech
  public sportMode = false; // Default: Normal mode (X toggles Sport mode)
  public turboActive = false;
  public airborne = false;
  public flipped = false;
  public tumbling = false;
  public crashIntensity = 0; // consumed each frame by main.ts for crash audio & sparks
  public scraping = false;
  public scrapeIntensity = 0; // 0..1 continuous wall-grinding spark & screech intensity
  public crashPoint = new THREE.Vector3();
  public crashNormal = new THREE.Vector3();
  public headlightsOn = false;
  public headlightMode: HeadlightMode = 0;
  public backfireEvent: 'none' | 'single' | 'double' = 'none';
  shiftCutTimer = 0;
  backfireTimer = 0;
  limiterPopCooldown = 0;
  overrunCooldown = 0;
  wasThrottling = false;
  crashCooldown = 0;
  brakeRamp = 0;

  // Realistic European street-car 6-speed gear limits (m/s at redline):
  // 1st: 34 km/h, 2nd: 68 km/h, 3rd: 112 km/h, 4th: 160 km/h, 5th: 220 km/h, 6th: 305 km/h
  private static readonly GEAR_MAX_MS = [0, 9.4, 18.9, 31.1, 44.4, 61.1, 84.7];
  private static readonly GEAR_TORQUE = [0, 1.55, 1.28, 1.08, 0.92, 0.80, 0.72];

  // Realistic 400 km/h Hypersport Motorcycle 6-speed sequential gearbox (m/s at 13,500 RPM redline):
  // 1st: 18 km/h (ultra-short launch gear — chokes immediately if held!),
  // 2nd: 52 km/h, 3rd: 108 km/h, 4th: 185 km/h, 5th: 285 km/h, 6th: 400 km/h!
  private static readonly MOTO_GEAR_MAX_MS = [0, 5.0, 14.44, 30.0, 51.39, 79.17, 111.15];
  private static readonly MOTO_GEAR_TORQUE = [0, 1.48, 1.32, 1.15, 1.02, 0.91, 0.82];

  // 4-wheel spring-damper suspension + true ballistic jump/gravity state
  heaveOffset = 0;
  heaveVel = 0;
  prevGroundY = 0;
  prevWheelHeights: [number, number, number, number] = [0, 0, 0, 0];
  pitchAngle = 0;
  pitchVel = 0;
  rollAngle = 0;
  rollVel = 0;
  wheelBaseY: number[] = [];
  wheelLocalCoords: [number, number][] = [];
  wheelPivots: THREE.Group[] = [];
  frontWheelPivots: THREE.Group[] = [];
  wheelMeshes: THREE.Object3D[] = [];
  wheelRadius = 0.35;

  // Performance specs
  maxSpeed: number;
  accel: number;
  brakeForce: number;
  baseGrip: number;
  rollStiffness: number;

  // Visual components
  brakeLightMat!: THREE.MeshStandardMaterial;
  reverseLightMat!: THREE.MeshStandardMaterial;
  headlightMat!: THREE.MeshStandardMaterial;
  spotLights: THREE.SpotLight[] = [];
  tailLights: THREE.SpotLight[] = [];
  nitroFlames: THREE.Mesh[] = [];
  backfireFlames: THREE.Mesh[] = [];
  backfireLight!: THREE.PointLight;
  exteriorCabinMeshes: THREE.Object3D[] = [];
  cockpitGroup = new THREE.Group();
  steeringWheelSpin = new THREE.Group();
  cockpitEyeAnchor = new THREE.Object3D();
  cockpitRpmBar!: THREE.Mesh;
  cockpitRpmMat!: THREE.MeshBasicMaterial;
  cockpitViewActive = false;
  motoHandlebarGroup: THREE.Group | null = null;
  motoRiderGroup: THREE.Group | null = null;
  motoLeftLeg: THREE.Group | null = null;
  motoRightLeg: THREE.Group | null = null;
  motoKickstand: THREE.Object3D | null = null;

  // Reusable math vectors
  tmpNormal = new THREE.Vector3();
  tmpForward = new THREE.Vector3();
  tmpRight = new THREE.Vector3();
  tmpUp = new THREE.Vector3();
  tmpMat = new THREE.Matrix4();
  targetQuat = new THREE.Quaternion();

  constructor(preset: VehiclePreset, colorHex?: string) {
    this.preset = preset;
    this.isMoto = preset === 'moto';
    this.isElectric = preset === 'electric';
    if (preset === 'moto') {
      this.name = 'Badalona Moto 1000RR';
      this.maxSpeed = 111.15; // 400 km/h top speed in 6th gear!
      this.accel = 35.0;
      this.brakeForce = 15.8;
      this.baseGrip = 22.0;
      this.rollStiffness = 62;
    } else if (preset === 'electric') {
      this.name = 'Badalona EV Sport';
      this.maxSpeed = 55.56; // 200 km/h max in Sport!
      this.accel = 42.0; // Instant high electric torque
      this.brakeForce = 14.2;
      this.baseGrip = 19.0;
      this.rollStiffness = 46;
    } else if (preset === 'supercar') {
      this.name = 'Badalona GT Supercar';
      this.maxSpeed = 62.0; // ~223 km/h top speed!
      this.accel = 25.5;
      this.brakeForce = 14.5; // Realistic ~1.45G carbon-ceramic braking (~27m from 100 km/h in Sport, ~35m in Normal)
      this.baseGrip = 18.5; // Razor-sharp planted cornering grip!
      this.rollStiffness = 42;
    } else if (preset === 'taxi') {
      this.name = 'Taxi Badalona (AMB)';
      this.maxSpeed = 46.5; // ~167 km/h
      this.accel = 16.5;
      this.brakeForce = 10.5;
      this.baseGrip = 14.5;
      this.rollStiffness = 30;
    } else {
      this.name = 'SUV Mediterrani 4x4';
      this.maxSpeed = 43.5; // ~156 km/h
      this.accel = 15.0;
      this.brakeForce = 9.8;
      this.baseGrip = 13.5;
      this.rollStiffness = 24;
    }

    this.root.add(this.bodyTiltGroup);
    if (this.isMoto) {
      buildMotoMesh.call(this, colorHex);
    } else {
      buildCarMesh.call(this, preset, colorHex);
    }
  }

  public setOccupied(occupied: boolean) {
    this.occupied = occupied;
    if (this.motoRiderGroup) {
      this.motoRiderGroup.visible = occupied && !this.cockpitViewActive;
    }
    if (this.motoKickstand) {
      this.motoKickstand.visible = !occupied;
    }
    if (!occupied) {
      this.setHeadlights(0);
      if (this.brakeLightMat) this.brakeLightMat.emissiveIntensity = 0.08;
      if (this.reverseLightMat) this.reverseLightMat.emissiveIntensity = 0.05;
      for (const tl of this.tailLights) tl.intensity = 0;
    }
  }

  public setCockpitView(active: boolean) {
    if (this.cockpitViewActive === active) return;
    this.cockpitViewActive = active;
    if (this.isMoto) {
      if (this.motoRiderGroup) {
        this.motoRiderGroup.visible = this.occupied && !active;
      }
      return;
    }
    this.cockpitGroup.visible = active;
    for (const m of this.exteriorCabinMeshes) {
      m.visible = !active;
    }
  }

  public getCockpitCameraPose(outPos: THREE.Vector3, outQuat: THREE.Quaternion) {
    this.root.updateMatrixWorld(true);
    this.cockpitEyeAnchor.getWorldPosition(outPos);
    this.cockpitEyeAnchor.getWorldQuaternion(outQuat);
  }

  public setHeadlights(mode: HeadlightMode | boolean) {
    const raw: HeadlightMode = typeof mode === 'boolean' ? (mode ? 1 : 0) : mode;
    const m: HeadlightMode = this.occupied ? raw : 0;
    this.headlightMode = m;
    this.headlightsOn = m > 0;
    this.headlightMat.emissiveIntensity = m === 0 ? 0.25 : m === 1 ? 2.4 : 4.2;
    for (const spot of this.spotLights) {
      if (m === 0) {
        spot.intensity = 0;
      } else if (m === 1) {
        spot.intensity = 75;
        spot.distance = 68;
        spot.angle = Math.PI * 0.25;
        spot.penumbra = 0.55;
        spot.decay = 1.35;
        spot.target.position.y = 0.05;
      } else {
        // High beams (normales + largas): bright, long-range throw for dark avenues & highways
        spot.intensity = 195;
        spot.distance = 175;
        spot.angle = Math.PI * 0.30;
        spot.penumbra = 0.45;
        spot.decay = 1.05;
        spot.target.position.y = 1.35;
      }
      spot.target.updateMatrixWorld();
    }
    for (const tl of this.tailLights) {
      tl.color.set('#ff1e1e');
      tl.intensity = m > 0 ? 5.5 : 0;
      tl.distance = 10;
    }
  }

  public cycleHeadlights(): HeadlightMode {
    const next = ((this.headlightMode + 1) % 3) as HeadlightMode;
    this.setHeadlights(next);
    return next;
  }

  private triggerBackfire(doublePop = false) {
    if (this.isElectric) return;
    this.backfireTimer = doublePop ? 0.2 : 0.14;
    this.backfireEvent = doublePop ? 'double' : 'single';
  }

  public shiftUp() {
    this.autoTransmission = false;
    if (this.gearNum < 6) {
      this.gearNum++;
      this.shiftCutTimer = this.isMoto ? 0.068 : 0.16;
      if (this.speed > 2.5) {
        this.pitchVel -= this.isMoto ? 0.45 : 0.78;
        this.triggerBackfire(false); // Quickshifter / anti-lag exhaust bark & pop on upshift!
      }
    }
  }

  public shiftDown() {
    if (this.autoTransmission) return;
    if (this.gearNum === -1) {
      // One step left past R enters 'A' (Automatic), matching the visual strip: A R N 1 2 3 4 5 6!
      this.setAutoTransmission(true);
      return;
    }
    if (this.gearNum > -1) {
      this.gearNum--;
      this.shiftCutTimer = 0.11;
      if (this.stalled && (this.gearNum === 1 || this.gearNum === 0 || this.gearNum === -1)) {
        this.stalled = false;
        this.stallTimer = 0;
        this.rpm = 0.11;
        this.stallEvent = 'start';
      }
      if (this.speed > 2.8 && this.gearNum >= 1 && !this.stalled) {
        this.pitchVel -= 0.65;
        this.rpm = Math.min(0.98, this.rpm + 0.16);
        this.triggerBackfire(true);
      }
    }
  }

  public setAutoTransmission(enabled: boolean) {
    this.autoTransmission = enabled;
    if (enabled) {
      if (this.gearNum === 0) this.gearNum = 1;
      if (this.stalled) {
        this.stalled = false;
        this.stallTimer = 0;
        this.rpm = 0.11;
        this.stallEvent = 'start';
      }
    }
  }

  public toggleSportMode(): boolean {
    this.sportMode = !this.sportMode;
    return this.sportMode;
  }

  /**
   * Speed-proportional obstacle impact:
   * - Slow speed (strength < 0.2): gentle bump & minor slowdown (~8-15%)
   * - High speed (strength >= 0.8..1.5): violent accident! Heavy slowdown (45-65%),
   *   hard nose-dive, off-center spin-out kick & chassis roll destabilization.
   */
  public applyObstacleImpact(strength: number, hitPos: THREE.Vector3) {
    const s = Math.min(1.5, Math.max(0.05, strength));
    // Slow = ~0.90 retained speed; fast accident = ~0.38..0.55 retained speed!
    const slowFactor = THREE.MathUtils.clamp(0.92 - s * 0.38, 0.36, 0.92);
    this.velX *= slowFactor;
    this.velZ *= slowFactor;
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);
    this.speed = this.velX * fx + this.velZ * fz;
    this.lateralSpeed = this.velX * rx + this.velZ * rz;

    // Suspension nose-dive & chassis jolt proportional to crash energy
    this.pitchVel -= Math.min(3.4, 0.2 + s * 2.1);

    // Off-center bumper hit imparts spin-out yaw & at high speed even a body roll jolt!
    const relX = hitPos.x - this.position.x;
    const relZ = hitPos.z - this.position.z;
    const side = relX * rx + relZ * rz;
    const sideSign = side >= 0 ? 1 : -1;
    this.yawRate -= sideSign * Math.min(3.6, s * 1.9);
    if (s > 0.75) {
      this.rollVel += sideSign * Math.min(4.2, (s - 0.65) * 3.4);
    }
  }

  /**
   * GTA-style car recovery (R key): flips an overturned/rolled car back onto all 4 wheels,
   * preserving the exact transmission mode (Automatic or Manual) the player was using!
   */
  public resetUpright(elevation: ElevationService) {
    const restoreAuto = this.preFlipAutoMode !== null ? this.preFlipAutoMode : this.autoTransmission;
    this.preFlipAutoMode = null;
    const groundY = elevation.getHeight(this.position.x, this.position.z) + 0.55;
    this.position.y = Math.max(this.position.y + 0.6, groundY + 0.35);
    this.prevGroundY = this.position.y;
    this.prevWheelHeights.fill(this.position.y);
    this.flipped = false;
    this.tumbling = false;
    this.airborne = false;
    this.rollAngle = 0;
    this.rollVel = 0;
    this.pitchAngle = 0;
    this.pitchVel = 0;
    this.heaveVel = 0;
    this.heaveOffset = 0;
    this.velX = 0;
    this.velZ = 0;
    this.speed = 0;
    this.lateralSpeed = 0;
    this.yawRate = 0;
    this.autoTransmission = restoreAuto;
    this.stalled = false;
    this.stallTimer = 0;
    this.luggingIntensity = 0;
    if (restoreAuto || this.isMoto) {
      this.gearNum = 1;
      this.gear = '1';
    }
  }

  public placeAt(x: number, z: number, heading: number, elevation: ElevationService) {
    const startY = elevation.getHeight(x, z) + 0.50;
    this.position.set(x, startY, z);
    this.prevGroundY = startY;
    this.prevWheelHeights.fill(startY);
    this.heading = heading;
    this.velX = 0;
    this.velZ = 0;
    this.speed = 0;
    this.lateralSpeed = 0;
    this.yawRate = 0;
    this.gearNum = 1;
    this.gear = '1';
    this.heaveOffset = 0;
    this.heaveVel = 0;
    this.airborne = false;
    this.flipped = false;
    this.tumbling = false;
    this.crashIntensity = 0;
    this.pitchAngle = 0;
    this.pitchVel = 0;
    this.rollAngle = this.isMoto && !this.occupied ? 0.11 : 0;
    this.rollVel = 0;
    this.syncTransform(elevation, 0, this.rollAngle, 1);
  }

  public update(
    dt: number,
    input: VehicleInput,
    elevation: ElevationService,
    collider: SpatialGrid,
    surfaceSampler?: SurfaceHeightSampler,
    surface: SurfaceType = 'asphalt'
  ) {
    const clampedDt = Math.min(dt, 0.05);

    // Surface-dependent tire grip, traction, braking, and rolling resistance
    const surfGripMult =
      surface === 'asphalt'
        ? 1.0
        : surface === 'cobble'
          ? 0.84
          : surface === 'wood'
            ? 0.76
            : this.preset === 'suv'
              ? 0.80
              : 0.58; // gravel / dirt
    const surfAccelMult =
      surface === 'asphalt'
        ? 1.0
        : surface === 'cobble'
          ? 0.90
          : surface === 'wood'
            ? 0.84
            : this.preset === 'suv'
              ? 0.88
              : 0.76;
    const surfBrakeMult =
      surface === 'asphalt'
        ? 1.0
        : surface === 'cobble'
          ? 0.88
          : surface === 'wood'
            ? 0.82
            : this.preset === 'suv'
              ? 0.84
              : 0.72;
    const surfRollExtra =
      surface === 'asphalt'
        ? 0.0
        : surface === 'cobble'
          ? 0.03
          : surface === 'wood'
            ? 0.02
            : this.preset === 'suv'
              ? 0.08
              : 0.14;

    // Local forward (-Z) and right (+X) unit vectors in world XZ
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);

    // Decompose true 2D world velocity into car-local forward & lateral components!
    let vForward = this.velX * fx + this.velZ * fz;
    let vLateral = this.velX * rx + this.velZ * rz;

    const motoWheelieCmd = Boolean(
      this.isMoto && input.wheelie && input.throttle > 0.25 && vForward > 1.8 && !input.handbrake && !this.airborne && !this.flipped
    );
    const effHandbrake = Boolean(input.handbrake);

    const turboOn = Boolean(this.sportMode && input.turbo && input.throttle > 0.1 && !effHandbrake);
    this.turboActive = turboOn;
    const modeAccelMult = this.sportMode ? 1.0 : this.isMoto ? 0.68 : 0.48;
    const modeMaxSpeed = this.isMoto
      ? this.maxSpeed // 6th gear reaches 400 km/h (111.15 m/s); Sport & Turbo reach it much faster!
      : this.sportMode
        ? this.maxSpeed
        : Math.min(this.maxSpeed, 44.5);
    const effMaxSpeed = turboOn
      ? this.preset === 'moto'
        ? 111.2 // 400 km/h hypersport ceiling in 6th gear!
        : this.preset === 'electric'
          ? 55.56 // Capped at 200 km/h even with turbo in Sport!
          : this.preset === 'supercar'
            ? 84.2 // ~303 km/h double-W Turbo in Sport!
            : this.maxSpeed * 1.35
      : modeMaxSpeed;

    // Speed-sensitive steering angle (responsive at low speed, rock-solid planted at 400 km/h)
    const speedRatio = Math.min(1, Math.abs(vForward) / effMaxSpeed);
    const maxSteer = THREE.MathUtils.lerp(
      this.isMoto ? 0.52 : 0.68,
      this.isMoto ? 0.085 : 0.16,
      Math.pow(speedRatio, this.isMoto ? 0.50 : 0.66)
    );
    const targetSteer = input.steer * maxSteer;
    this.steerAngle = THREE.MathUtils.lerp(
      this.steerAngle,
      targetSteer,
      Math.min(1, clampedDt * (effHandbrake ? 12.5 : this.isMoto ? 8.5 : 11.5))
    );

    // Manual gearbox longitudinal acceleration, 2-phase shift nose-dive -> squat re-engagement!
    if (this.crashCooldown > 0) this.crashCooldown -= clampedDt;
    const prevShiftTimer = this.shiftCutTimer;
    if (this.shiftCutTimer > 0) this.shiftCutTimer = Math.max(0, this.shiftCutTimer - clampedDt);
    // Phase 2: the instant clutch re-engages while on throttle, rear squats and nose lifts back up!
    if (prevShiftTimer > 0 && this.shiftCutTimer === 0 && input.throttle > 0.2 && this.gearNum >= 1) {
      this.pitchVel += 0.42;
    }

    let longAccel = 0;
    const groundedFactor = this.airborne || this.flipped || this.tumbling ? 0.0 : 1.0;
    const clutchFactor = this.shiftCutTimer > 0 ? 0.0 : 1.0;
    const gearTable = this.isMoto ? Vehicle.MOTO_GEAR_MAX_MS : Vehicle.GEAR_MAX_MS;
    const torqueTable = this.isMoto ? Vehicle.MOTO_GEAR_TORQUE : Vehicle.GEAR_TORQUE;
    const gearScale =
      this.preset === 'moto'
        ? 1.0
        : this.preset === 'supercar'
          ? 1.0
          : this.preset === 'taxi'
            ? 0.76
            : 0.72;

    // Automatic transmission: W = forward (1..6), S = brake when moving forward / reverse (R) when stopped or reversing!
    // Electric vehicle uses single-speed direct drive (no gear shifts).
    if (this.isElectric) {
      if (input.brake > 0.1 && vForward <= 0.6 && input.throttle < 0.1) {
        this.gearNum = -1;
      } else if (input.throttle > 0.1 && vForward >= -0.6) {
        this.gearNum = 1;
      }
    } else if (this.autoTransmission) {
      if (input.brake > 0.1 && vForward <= 0.6 && input.throttle < 0.1) {
        this.gearNum = -1;
      } else if (input.throttle > 0.1 && vForward >= -0.6) {
        if (this.gearNum <= 0) this.gearNum = 1;
        const upRatio = this.isMoto ? 0.94 : this.sportMode ? 0.90 : 0.74;
        const upSpeed = gearTable[this.gearNum] * gearScale * upRatio;
        if (this.gearNum < 6 && vForward >= upSpeed) {
          this.gearNum++;
          this.shiftCutTimer = this.isMoto ? 0.065 : 0.14;
          this.pitchVel -= this.sportMode ? 0.62 : 0.36;
          if (this.sportMode || this.isMoto) {
            this.triggerBackfire(false); // Quickshifter bark on Moto & anti-lag pop in Sport!
          }
        }
      }
      if (this.gearNum > 1) {
        const downRatio = this.isMoto ? 0.76 : this.sportMode ? 0.72 : 0.62;
        const downSpeed = gearTable[this.gearNum - 1] * gearScale * downRatio;
        if (vForward < downSpeed) {
          this.gearNum--;
          // Auto-downshift rev-match blip + double-pop exhaust flames ("petardeo al reducir") in Sport!
          if (vForward > 4.5 && (this.sportMode || this.isMoto)) {
            this.pitchVel -= 0.45;
            this.rpm = Math.min(0.96, this.rpm + 0.15);
            this.triggerBackfire(true);
          }
        }
      }
    }

    // Overrun / lift-off deceleration burbles ("petardeo en retención" when releasing throttle at high RPM!)
    if (this.overrunCooldown > 0) this.overrunCooldown -= clampedDt;
    if (!this.airborne && this.gearNum >= 1 && this.rpm > 0.48 && vForward > 9) {
      if (this.wasThrottling && input.throttle === 0 && this.overrunCooldown <= 0) {
        // Immediate crackle on sudden throttle lift-off!
        this.triggerBackfire(true);
        this.overrunCooldown = 0.42;
      } else if (input.throttle === 0 && this.overrunCooldown <= 0 && Math.random() < clampedDt * 2.2) {
        // Occasional overrun exhaust pop while decelerating/braking in gear
        this.triggerBackfire(false);
        this.overrunCooldown = 0.48 + Math.random() * 0.35;
      }
    }
    this.wasThrottling = input.throttle > 0.2;

    const currentGearMax = this.isElectric
      ? this.gearNum >= 1
        ? effMaxSpeed
        : 0
      : this.gearNum >= 1
        ? Math.min(
            effMaxSpeed,
            gearTable[this.gearNum] * gearScale * (turboOn && !this.isMoto ? 1.05 : 1.0)
          )
        : 0;

    // === MANUAL TRANSMISSION LUGGING & ENGINE STALLING ("SE CALA EL MOTOR") ===
    // In manual mode, gears >= 2 require sufficient wheel speed / RPM to sustain combustion under load.
    // Launching from standstill or braking to a stop in a high gear chugs/judders mechanically and stalls the engine!
    this.luggingIntensity = 0;
    if (this.lugSoundCooldown > 0) this.lugSoundCooldown -= clampedDt;
    const minGearRollSpeed =
      this.gearNum <= 1
        ? -99
        : this.gearNum === 2
          ? this.isMoto
            ? 2.2
            : 3.0
          : gearTable[this.gearNum] * gearScale * 0.16;

    if (this.autoTransmission || this.isElectric) {
      if (this.stalled) {
        this.stalled = false;
        this.stallTimer = 0;
      }
    } else if (this.stalled) {
      // Pressing throttle while in 1st/N/R restarts the stalled engine; pressing throttle in gear >= 2 below min speed fails to catch & clunks!
      if (input.throttle > 0.25 && !this.wasThrottling) {
        if (this.gearNum <= 1 || vForward >= minGearRollSpeed) {
          this.stalled = false;
          this.stallTimer = 0;
          this.rpm = 0.11;
          this.stallEvent = 'start';
        } else {
          // Starter tries to turn over in high gear -> mechanical lurch + stall clunk!
          this.pitchVel += (Math.random() - 0.5) * 1.4;
          this.stallEvent = 'stall';
        }
      }
      // Rolling jump-start (bump start) if coasting downhill fast enough in gear!
      if (this.gearNum >= 1 && vForward > Math.max(4.5, minGearRollSpeed * 1.35)) {
        this.stalled = false;
        this.stallTimer = 0;
        this.stallEvent = 'start';
      }
    } else if (!this.airborne && this.gearNum >= 2 && vForward < minGearRollSpeed) {
      const deficit = Math.min(1, (minGearRollSpeed - Math.max(0, vForward)) / Math.max(1, minGearRollSpeed));
      const underLoad = input.throttle > 0.15 || vForward < minGearRollSpeed * 0.35;
      if (underLoad) {
        this.luggingIntensity = Math.max(0.25, deficit);
        // Mechanical engine bucking & chassis judder ("traqueteo")
        const chugPhase = performance.now() * 0.042;
        if (input.throttle > 0.1) {
          this.pitchVel += Math.sin(chugPhase) * 1.65 * this.luggingIntensity;
          this.heaveVel += Math.cos(chugPhase * 1.3) * 0.45 * this.luggingIntensity;
        }
        const stallRate = input.throttle > 0.1 ? 1.85 + deficit * 1.4 : vForward < 0.8 ? 1.45 : 0.65;
        this.stallTimer += clampedDt * stallRate;
        if (this.stallTimer >= 0.62) {
          this.stalled = true;
          this.stallTimer = 0;
          this.luggingIntensity = 0;
          this.pitchVel -= 1.8;
          this.stallEvent = 'stall';
        }
      } else {
        this.stallTimer = Math.max(0, this.stallTimer - clampedDt * 1.5);
      }
    } else {
      this.stallTimer = Math.max(0, this.stallTimer - clampedDt * 2.5);
    }

    const engineRunningFactor = this.stalled ? 0.0 : 1.0;

    if (input.throttle > 0) {
      if (this.autoTransmission && vForward < -0.6) {
        // In Auto mode, pressing W while reversing brakes smoothly back to a stop
        longAccel += input.throttle * this.brakeForce * groundedFactor;
      } else if (this.gearNum === -1 && !this.autoTransmission) {
        if (vForward > -16) {
          longAccel -= input.throttle * this.accel * 0.65 * groundedFactor * clutchFactor * engineRunningFactor;
        }
      } else if (this.gearNum >= 1) {
        if (vForward < currentGearMax) {
          const gearSpeedFrac = Math.max(0, vForward) / Math.max(1, currentGearMax);
          // When engine is lugging below minGearRollSpeed in manual mode, torque collapses to near zero (car cannot accelerate!)
          let lugPenalty = 1.0;
          if (!this.autoTransmission && this.gearNum >= 2 && vForward < minGearRollSpeed) {
            lugPenalty = 0.04;
          } else {
            const lugThreshold = this.isMoto ? 0.34 : 0.25;
            lugPenalty =
              this.gearNum >= 3 && gearSpeedFrac < lugThreshold
                ? (this.isMoto ? 0.18 : 0.28) + (this.isMoto ? 0.82 : 0.72) * (gearSpeedFrac / lugThreshold)
                : this.gearNum === 2 && gearSpeedFrac < 0.22
                  ? 0.45 + 0.55 * (gearSpeedFrac / 0.22)
                  : 1.0;
          }
          // On Moto, power chokes off sharply right at the top 7% of the gear ("se ahoga al llegar al corte")!
          const topChoke =
            this.isMoto && gearSpeedFrac > 0.93
              ? Math.max(0, (1.0 - gearSpeedFrac) / 0.07)
              : 1.0;
          const gearTorque = this.isElectric
            ? 1.18 - 0.28 * gearSpeedFrac
            : torqueTable[this.gearNum];
          // Natural power curve fade at high road speeds so flat-ground top speed comes from aero/power equilibrium
          // and climbing hills noticeably slows high-speed acceleration instead of hitting a flat 200 km/h wall!
          const highSpeedFade = this.isMoto
            ? 1.0
            : Math.max(0.32, 1.0 - Math.max(0, vForward - 22) * 0.0095);
          const turboMult = turboOn ? (this.isMoto ? 1.45 : 1.58) : 1.0;
          longAccel +=
            input.throttle *
            this.accel *
            modeAccelMult *
            surfAccelMult *
            gearTorque *
            highSpeedFade *
            lugPenalty *
            topChoke *
            turboMult *
            groundedFactor *
            clutchFactor *
            engineRunningFactor;
        } else {
          // Hard fuel-cut choke at gear redline: ZERO speed gain until the rider upshifts!
          longAccel -= (this.isMoto ? 14.0 : 5.5) * groundedFactor;
          if (this.isMoto && !this.airborne) {
            // Subtle fuel-starvation bogging judder felt in the forks
            this.pitchVel += Math.sin(performance.now() * 0.055) * 0.22;
          }
          if (this.limiterPopCooldown <= 0) {
            this.triggerBackfire(false);
            this.limiterPopCooldown = this.isMoto ? 0.28 : 0.22;
          }
        }
      }
    }

    // Engine braking if speed exceeds current gear's mechanical redline (e.g. downshift or steep downhill in 1st gear)
    const overRevMargin = this.isMoto ? 0.05 : 1.5;
    if (!this.airborne && this.gearNum >= 1 && vForward > currentGearMax + overRevMargin) {
      longAccel -= Math.min(this.isMoto ? 28 : 14, (vForward - currentGearMax) * (this.isMoto ? 6.5 : 1.4));
    }

    // Progressive brake pedal modulation (0..1 over ~0.18s) so braking feels smooth & realistic instead of abrupt!
    const effBrakeForce = (this.sportMode ? this.brakeForce : Math.min(this.brakeForce, 11.0)) * surfBrakeMult;
    if (input.brake > 0) {
      this.brakeRamp = Math.min(1, this.brakeRamp + clampedDt * 5.5);
      const progBrake = input.brake * (0.35 + 0.65 * this.brakeRamp);
      if (this.autoTransmission) {
        if (vForward > 0.6) {
          longAccel -= progBrake * effBrakeForce * groundedFactor;
        } else if (vForward > -16) {
          // In Auto mode, holding S cleanly accelerates backwards in Reverse!
          longAccel -= input.brake * (this.accel * modeAccelMult * 0.68) * groundedFactor;
        }
      } else if (vForward > 1.0) {
        longAccel -= progBrake * effBrakeForce * groundedFactor;
      } else if (vForward < -1.0) {
        longAccel += progBrake * effBrakeForce * groundedFactor;
      } else {
        longAccel -= input.brake * (this.accel * modeAccelMult * 0.48) * groundedFactor;
      }
    } else {
      this.brakeRamp = 0;
    }

    // True Earth gravity along actual road/underpass surface slope: a_slope = -g * sin(theta)
    const hAhead = surfaceSampler
      ? surfaceSampler(this.position.x + fx * 2.4, this.position.z + fz * 2.4, this.position.y)
      : elevation.getHeight(this.position.x + fx * 2.4, this.position.z + fz * 2.4);
    const hBehind = surfaceSampler
      ? surfaceSampler(this.position.x - fx * 2.4, this.position.z - fz * 2.4, this.position.y)
      : elevation.getHeight(this.position.x - fx * 2.4, this.position.z - fz * 2.4);
    const dh = hAhead - hBehind;
    const slope = dh / 4.8;
    const sinSlope = dh / Math.hypot(4.8, dh);
    if (!this.airborne) {
      longAccel -= 9.81 * sinSlope;
    }

    // Handbrake (Space) rear brake drag + drift initiation (on Moto, Space+W pulls a Wheelie instead!)
    if (effHandbrake && !this.airborne) {
      longAccel -= Math.sign(vForward) * Math.min(Math.abs(vForward) * 4.5, 11.5);
    }

    // Rolling resistance + quadratic aerodynamic drag (calibrated so top speed is aero/grade-limited, not a hard wall)
    const dragCoeff = this.isMoto
      ? turboOn
        ? 0.00062
        : 0.00086
      : turboOn
        ? 0.0016
        : 0.0029;
    const rollDrag = (this.airborne ? 0.03 : this.isMoto ? 0.042 : 0.13) + (this.airborne ? 0 : surfRollExtra);
    const aeroDrag = vForward * rollDrag + vForward * Math.abs(vForward) * dragCoeff;
    vForward += (longAccel - aeroDrag) * clampedDt;
    const minRevSpeed = this.isMoto && this.gearNum >= 1 ? -4.5 : -16;
    const hardCap = this.isMoto ? effMaxSpeed : effMaxSpeed * 1.18;
    vForward = THREE.MathUtils.clamp(vForward, minRevSpeed, hardCap);

    // Hard mechanical gear ceiling on the motorcycle: holding W in 1st (18 km/h) or any gear NEVER creeps faster unless you upshift!
    if (this.isMoto && !this.airborne && this.gearNum >= 1 && input.throttle > 0.05 && vForward > currentGearMax) {
      vForward = currentGearMax;
    }

    if (
      !this.airborne &&
      input.throttle === 0 &&
      input.brake === 0 &&
      Math.abs(vForward) < 0.15 &&
      Math.abs(slope) < 0.025
    ) {
      vForward = 0;
    }

    // Yaw dynamics + Handbrake Drift (no tire turning while airborne — preserves mid-air trajectory!)
    const turnSign = vForward >= -0.05 ? 1 : -1;
    const turnAuthority = Math.min(1, Math.abs(vForward) / 3.5) * (this.airborne ? 0.08 : 1.0);
    const handbrakeYawBoost = effHandbrake ? (this.isMoto ? 1.38 : 1.72) : 1.0;
    const yawGain = this.isMoto ? 2.25 : 2.75;
    const targetYawRate = this.steerAngle * yawGain * turnAuthority * handbrakeYawBoost * turnSign;
    this.yawRate = THREE.MathUtils.lerp(
      this.yawRate,
      targetYawRate,
      Math.min(1, clampedDt * (this.airborne ? 2.0 : effHandbrake ? 7.5 : 14.0))
    );
    this.heading += this.yawRate * clampedDt;

    const nfx = -Math.sin(this.heading);
    const nfz = -Math.cos(this.heading);
    const nrx = Math.cos(this.heading);
    const nrz = -Math.sin(this.heading);

    const preVelX = fx * vForward + rx * vLateral;
    const preVelZ = fz * vForward + rz * vLateral;
    let newForward = preVelX * nfx + preVelZ * nfz;
    let newLateral = preVelX * nrx + preVelZ * nrz;

    // Velocity-dependent aerodynamic downforce keeps supercars & superbikes planted at 180-400 km/h
    const aeroDownforceG = Math.min(
      5.2,
      newForward * newForward * (this.isMoto ? 0.00045 : this.sportMode ? 0.00088 : 0.00044)
    );

    // High lateral tire grip on asphalt enhanced by aerodynamic downforce (still drops sharply with Space handbrake!)
    const latGrip = this.airborne
      ? 0.2
      : effHandbrake
        ? 1.55 * surfGripMult
        : this.baseGrip * surfGripMult * (1.0 - speedRatio * 0.12) * (1.0 + aeroDownforceG / 14.0);
    newLateral *= Math.exp(-latGrip * clampedDt);

    if (!this.airborne && effHandbrake && Math.abs(newForward) > 6 && Math.abs(input.steer) > 0.1) {
      newLateral -= input.steer * Math.abs(newForward) * 0.35 * clampedDt;
    }

    this.speed = newForward;
    this.lateralSpeed = newLateral;
    this.velX = nfx * newForward + nrx * newLateral;
    this.velZ = nfz * newForward + nrz * newLateral;
    const absLat = Math.abs(this.lateralSpeed);
    const absSpd = Math.abs(this.speed);
    this.drifting =
      !this.airborne &&
      ((absLat > 1.7 && absSpd > 5.0) ||
        (effHandbrake && absSpd > 4.2));
    this.driftIntensity = this.drifting
      ? Math.min(1, Math.max(absLat / 7.5, effHandbrake ? absSpd / 18 : 0))
      : 0;

    // Integrate world XZ position
    const nextX = this.position.x + this.velX * clampedDt;
    const nextZ = this.position.z + this.velZ * clampedDt;

    const bounds = elevation.getBounds();
    let clampedX = THREE.MathUtils.clamp(nextX, bounds.minX + 35, bounds.maxX - 35);
    let clampedZ = THREE.MathUtils.clamp(nextZ, bounds.minZ + 35, bounds.maxZ - 35);

    const nextH = elevation.getHeight(clampedX, clampedZ);
    if (nextH < 0.06) {
      clampedX = this.position.x;
      clampedZ = this.position.z;
      this.velX *= -0.25;
      this.velZ *= -0.25;
    }

    // Dual front+rear bumper spheres so the car's nose & tail collide accurately without penetrating walls/parked cars!
    const colScale = this.root.scale.x;
    const colRadius = (this.isMoto ? 0.42 : 0.84) * colScale;
    const colOffset = (this.isMoto ? 0.55 : 0.95) * colScale;
    let resX = clampedX;
    let resZ = clampedZ;
    let hit = false;
    let hitNx = 0;
    let hitNz = 0;
    let contactX = resX;
    let contactZ = resZ;

    for (const dirSign of [1, -1]) {
      const sx = resX + nfx * colOffset * dirSign;
      const sz = resZ + nfz * colOffset * dirSign;
      const c = collider.resolveCircle(sx, sz, colRadius);
      if (c.hit) {
        resX += c.x - sx;
        resZ += c.z - sz;
        hit = true;
        hitNx = c.nx;
        hitNz = c.nz;
        contactX = c.x - c.nx * colRadius;
        contactZ = c.z - c.nz * colRadius;
      }
    }

    const col = { x: resX, z: resZ, hit, nx: hitNx, nz: hitNz };
    this.position.x = col.x;
    this.position.z = col.z;
    this.scraping = false;
    this.scrapeIntensity = 0;

    if (col.hit) {
      const vn = this.velX * col.nx + this.velZ * col.nz;
      const impactSpeed = vn < 0 ? -vn : 0;

      // Exact contact point on the wall/obstacle for continuous sparks & flash!
      const contactY = this.position.y + 0.52;
      this.crashPoint.set(contactX, contactY, contactZ);
      this.crashNormal.set(col.nx, 0.22, col.nz).normalize();

      if (vn < 0) {
        // Realistic angled collision spin-out torque (tangent cross normal)
        const tangentDot = nfx * -col.nz + nfz * col.nx;
        this.yawRate += tangentDot * impactSpeed * 0.16;

        // Shallow angle graze slides smoothly along the wall (grinding sparks!); hard head-on bounces!
        const bounce = impactSpeed > 4.5 ? 1.28 : 1.02;
        this.velX -= bounce * vn * col.nx;
        this.velZ -= bounce * vn * col.nz;
        const wallDrag = impactSpeed > 4.5 ? 0.72 : 0.94;
        this.velX *= wallDrag;
        this.velZ *= wallDrag;

        if (impactSpeed > 5.5) {
          this.pitchVel -= Math.min(2.4, impactSpeed * 0.09);

          // High-speed motorcycle wall slam causes a lowside wipeout (recoverable with R!)
          const sideImpact = nrx * col.nx + nrz * col.nz;
          if (this.isMoto && impactSpeed > 15.0) {
            if (this.preFlipAutoMode === null) this.preFlipAutoMode = this.autoTransmission;
            this.tumbling = true;
            this.rollVel += (sideImpact >= 0 ? -1 : 1) * 5.8;
          } else if (!this.isMoto && impactSpeed > 12 && Math.abs(sideImpact) > 0.25) {
            const rollDir = sideImpact >= 0 ? -1 : 1;
            this.rollVel += rollDir * Math.min(4.8, (impactSpeed - 10) * 0.14 * Math.abs(sideImpact));
          }
        }
      }

      // Continuous wall-scraping sparks & metallic screech for as long as the car stays in contact!
      const slideSpeed = Math.hypot(this.velX, this.velZ);
      if (slideSpeed > 0.8 || impactSpeed > 1.2) {
        this.scraping = true;
        this.scrapeIntensity = Math.min(1, Math.max(0.28, Math.max(slideSpeed, impactSpeed) / 20));
      }

      // One-shot impact thud + big burst on initial slam
      if (impactSpeed > 2.2 && this.crashCooldown <= 0) {
        this.crashIntensity = Math.min(1, Math.max(0.25, impactSpeed / 26));
        this.crashCooldown = 0.24;
      }

      this.speed = this.velX * nfx + this.velZ * nfz;
    }

    // === 4-WHEEL SPRING-DAMPER SUSPENSION + 3D BRIDGES, UNDERGROUND TUNNELS & CURB PHYSICS ===
    const wheelHeights: number[] = [0, 0, 0, 0];
    const wheelRiseVel: number[] = [0, 0, 0, 0];
    let avgWheelGround = 0;
    for (let i = 0; i < 4; i++) {
      const [lx, lz] = this.wheelLocalCoords[i];
      const wx = this.position.x + nrx * lx - nfx * lz;
      const wz = this.position.z + nrz * lx - nfz * lz;
      const gh = surfaceSampler
        ? surfaceSampler(wx, wz, this.position.y)
        : elevation.getHeight(wx, wz) + 0.50;
      wheelHeights[i] = gh;
      const rawRise = clampedDt > 1e-4 ? (gh - this.prevWheelHeights[i]) / clampedDt : 0;
      wheelRiseVel[i] = THREE.MathUtils.clamp(rawRise, -6, 6);
      this.prevWheelHeights[i] = gh;
      avgWheelGround += gh;
    }
    avgWheelGround *= 0.25;

    // === TRUE BALLISTIC GRAVITY, CREST JUMPS & LANDING SHOCK COMPRESSION ===
    const targetY = avgWheelGround;
    const groundRiseVel = clampedDt > 1e-4 ? (targetY - this.prevGroundY) / clampedDt : 0;
    this.prevGroundY = targetY;

    // True Earth gravity (9.81 m/s²) for parabolic free-fall + aerodynamic downforce when cresting hills
    const GRAVITY = 9.81;

    if (this.airborne) {
      // Pure parabolic free-fall under true 1g Earth gravity
      this.heaveVel -= GRAVITY * clampedDt;
      this.position.y += this.heaveVel * clampedDt;

      // Touchdown check!
      if (this.position.y <= targetY) {
        const impactSpeed = -this.heaveVel;
        this.position.y = targetY;
        this.airborne = false;

        // Realistic landing suspension compression & damped shock rebound
        if (impactSpeed > 1.4) {
          this.heaveOffset = -Math.min(0.26, impactSpeed * 0.036);
          if (!this.isMoto) {
            const normPitchLand =
              (((this.pitchAngle + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
            this.pitchAngle = normPitchLand;
            this.pitchVel -= Math.min(1.4, impactSpeed * 0.14);
          } else {
            this.pitchVel -= Math.min(1.4, impactSpeed * 0.14);
          }
          this.heaveVel = Math.min(1.8, impactSpeed * 0.16);
        } else {
          this.heaveVel = 0;
        }
      }
    } else {
      // Grounded: check if speed over a steep hill crest overcomes gravity + aero downforce
      const holdG = GRAVITY + aeroDownforceG;
      const predictedY = this.position.y + this.heaveVel * clampedDt - 0.5 * holdG * clampedDt * clampedDt;
      const clearance = predictedY - targetY;

      if (clearance > 0.14 && (this.heaveVel > 0.9 || Math.abs(this.speed) > 18)) {
        // LAUNCH! Vehicle leaves the ground preserving its real upward ramp velocity & asymmetric wheel torque!
        this.airborne = true;
        if (!this.isMoto) {
          const leftAvg = (wheelHeights[0] + wheelHeights[2]) * 0.5;
          const rightAvg = (wheelHeights[1] + wheelHeights[3]) * 0.5;
          const frontAvg = (wheelHeights[0] + wheelHeights[1]) * 0.5;
          const rearAvg = (wheelHeights[2] + wheelHeights[3]) * 0.5;
          const leftRise = (wheelRiseVel[0] + wheelRiseVel[2]) * 0.5;
          const rightRise = (wheelRiseVel[1] + wheelRiseVel[3]) * 0.5;
          const frontRise = (wheelRiseVel[0] + wheelRiseVel[1]) * 0.5;
          const rearRise = (wheelRiseVel[2] + wheelRiseVel[3]) * 0.5;

          const sideDelta = rightAvg - leftAvg;
          const effSideDelta = Math.abs(sideDelta) > 0.14 ? sideDelta - Math.sign(sideDelta) * 0.14 : 0;
          const sideRiseDelta = rightRise - leftRise;
          const effSideRise = Math.abs(sideRiseDelta) > 0.8 ? sideRiseDelta - Math.sign(sideRiseDelta) * 0.8 : 0;
          this.rollVel += THREE.MathUtils.clamp(effSideDelta * 1.35 + effSideRise * 0.14, -2.6, 2.6);

          const frontRearDelta = frontAvg - rearAvg;
          const effFrontRearDelta =
            Math.abs(frontRearDelta) > 0.18 ? frontRearDelta - Math.sign(frontRearDelta) * 0.18 : 0;
          const frontRearRiseDelta = frontRise - rearRise;
          const effFrontRearRise =
            Math.abs(frontRearRiseDelta) > 0.8 ? frontRearRiseDelta - Math.sign(frontRearRiseDelta) * 0.8 : 0;
          this.pitchVel += THREE.MathUtils.clamp(effFrontRearDelta * 1.1 + effFrontRearRise * 0.11, -2.2, 2.2);

          const diagYaw = ((wheelRiseVel[0] - wheelRiseVel[1]) - (wheelRiseVel[2] - wheelRiseVel[3])) * 0.03;
          this.yawRate += THREE.MathUtils.clamp(diagYaw, -0.75, 0.75);
        }
        this.heaveVel -= GRAVITY * clampedDt;
        this.position.y += this.heaveVel * clampedDt;
      } else {
        // Stay glued to slope, inheriting real terrain rise velocity so hitting a crest at 200 km/h launches upward!
        this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, clampedDt * 22));
        this.heaveVel = THREE.MathUtils.lerp(
          this.heaveVel,
          THREE.MathUtils.clamp(groundRiseVel, -12, 16),
          Math.min(1, clampedDt * 18)
        );
        // Smoothly recover any landing shock compression
        this.heaveOffset = THREE.MathUtils.lerp(this.heaveOffset, 0, Math.min(1, clampedDt * 11));
      }
    }

    // Move each of the 4 wheels independently: full droop (-0.14m) when airborne, hug curbs/bumps when grounded!
    for (let i = 0; i < 4; i++) {
      const wheelDelta = this.airborne
        ? -0.14
        : THREE.MathUtils.clamp(wheelHeights[i] - this.position.y, -0.16, 0.22);
      this.wheelPivots[i].position.y = THREE.MathUtils.lerp(
        this.wheelPivots[i].position.y,
        this.wheelBaseY[i] + wheelDelta,
        Math.min(1, clampedDt * 22)
      );
    }

    // Curb-induced differential roll & pitch (zeroed smoothly into aerodynamic nose-dip when airborne!)
    const curbRollTarget = this.airborne
      ? 0
      : ((wheelHeights[1] + wheelHeights[3]) - (wheelHeights[0] + wheelHeights[2])) * 0.18;
    const curbPitchTarget = this.airborne
      ? THREE.MathUtils.clamp(this.heaveVel * 0.028, -0.22, 0.24)
      : ((wheelHeights[0] + wheelHeights[1]) - (wheelHeights[2] + wheelHeights[3])) * 0.11;

    // === MOTORCYCLE CORNERING LEAN ("TUMBADA EN CURVAS") vs CAR ROLLOVER PHYSICS ===
    const lateralG = this.airborne || this.flipped ? 0 : this.speed * this.yawRate;
    let normRoll =
      (((this.rollAngle + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    const absRoll = Math.abs(normRoll);

    if (this.isMoto) {
      if (!this.tumbling && !this.flipped) {
        let targetLean = 0;
        if (!this.occupied && Math.abs(this.speed) < 0.25) {
          // Rests naturally at ~6.3 deg on its left kickstand when parked unoccupied!
          targetLean = 0.11;
        } else if (!this.airborne) {
          // Smooth MotoGP centripetal lean INWARD into the turn without over-leaning
          const physLean = Math.atan2(lateralG, 17.5);
          const speedBlend = Math.min(1, Math.abs(this.speed) / 6.5);
          const fwdSign = this.speed >= -0.1 ? 1 : -1;
          const steerLean = this.steerAngle * speedBlend * 0.24 * fwdSign;
          const maxLean = this.sportMode ? 0.64 : 0.52; // ~36.7 deg in Sport, ~29.8 deg in Normal
          targetLean = THREE.MathUtils.clamp(physLean * 0.95 + steerLean, -maxLean, maxLean);
        } else {
          // Gently level out slightly while flying through a jump
          targetLean = normRoll * 0.92;
        }
        const rollAccel = (targetLean - normRoll) * this.rollStiffness - this.rollVel * 12.2;
        this.rollVel += rollAccel * clampedDt;
        this.rollAngle += this.rollVel * clampedDt;

        // Animate rider leaning into the apex & flaring inside knee MotoGP-style!
        if (this.motoRiderGroup) {
          this.motoRiderGroup.position.x = -Math.sin(this.rollAngle) * 0.11;
          this.motoRiderGroup.rotation.z = this.rollAngle * 0.20;
          const leftKneeOut = Math.max(0, (this.rollAngle - 0.12) * 0.55);
          const rightKneeOut = Math.max(0, (-this.rollAngle - 0.12) * 0.55);
          if (this.motoLeftLeg) this.motoLeftLeg.rotation.z = -leftKneeOut;
          if (this.motoRightLeg) this.motoRightLeg.rotation.z = rightKneeOut;
        }
      } else {
        // Wiped out after a high-speed wall slam: slide onto side (~80 deg) until player presses R
        const sign = Math.sign(normRoll) || 1;
        const settleTarget = sign * 1.40;
        this.rollVel += (settleTarget - normRoll) * 16.0 * clampedDt;
        this.rollVel *= Math.exp(-4.2 * clampedDt);
        this.rollAngle += this.rollVel * clampedDt;
        if (!this.airborne) {
          this.velX *= Math.exp(-2.6 * clampedDt);
          this.velZ *= Math.exp(-2.6 * clampedDt);
          this.speed = this.velX * nfx + this.velZ * nfz;
          if (Math.abs(this.rollVel) < 0.35 && Math.abs(this.rollAngle) > 0.95) {
            this.flipped = true;
          }
        }
      }
    } else if (this.airborne && !this.flipped) {
      // Mid-air conservation of angular momentum with weighted aerodynamic damping
      this.rollVel *= Math.exp(-1.05 * clampedDt);
      this.rollAngle =
        (((this.rollAngle + this.rollVel * clampedDt + Math.PI) % (Math.PI * 2)) + Math.PI * 2) %
          (Math.PI * 2) -
        Math.PI;
    } else {
      const tippingAngle = this.preset === 'suv' ? 0.56 : 0.68; // ~32 deg (SUV) / ~39 deg (Supercar)
      if (absRoll < tippingAngle && !this.flipped) {
        // Below tipping point: proportional lean from lateral G + curb tilt; gravity restores back to 4 wheels!
        this.tumbling = absRoll > 0.42;
        const rawLean = -lateralG * (this.preset === 'suv' ? 0.0155 : 0.0115) + curbRollTarget * 1.35;
        const restoringFactor = Math.max(0.22, 1.0 - (absRoll / tippingAngle) * 0.72);
        const rollAccel = (rawLean - normRoll) * (this.rollStiffness * restoringFactor) - this.rollVel * 6.4;
        this.rollVel += rollAccel * clampedDt;
        this.rollAngle += this.rollVel * clampedDt;
      } else {
        if (!this.tumbling && !this.flipped && this.preFlipAutoMode === null) {
          this.preFlipAutoMode = this.autoTransmission;
        }
        this.tumbling = true;
        const sign = Math.sign(normRoll) || 1;
        const settleTarget = absRoll > 2.05 ? sign * Math.PI : sign * (Math.PI * 0.52);
        const gravPull = (settleTarget - normRoll) * 14.0;
        this.rollVel += gravPull * clampedDt;
        this.rollVel *= Math.exp((this.airborne ? -0.6 : -3.4) * clampedDt);
        this.rollAngle += this.rollVel * clampedDt;

        if (!this.airborne) {
          this.velX *= Math.exp(-2.2 * clampedDt);
          this.velZ *= Math.exp(-2.2 * clampedDt);
          this.speed = this.velX * nfx + this.velZ * nfz;

          if (Math.abs(this.rollVel) < 0.35 && absRoll > 1.1) {
            this.flipped = true;
          }
        }
      }
    }

    // Pitch spring-damper + Motorcycle Power Wheelie ("Caballito" with W+Space or full-throttle Sport launch!)
    let targetPitch = 0;
    this.wheelieActive = false;
    if (!this.flipped) {
      if (this.isMoto) {
        let wheelieBoost = 0;
        if (motoWheelieCmd && Math.abs(this.rollAngle) < 0.55) {
          // Intentional Space+W clutch-up Wheelie (~29 deg)!
          const speedFade = THREE.MathUtils.clamp(1.18 - this.speed / 65, 0.35, 1.0);
          wheelieBoost = 0.51 * input.throttle * speedFade;
        } else if (
          this.sportMode &&
          !this.airborne &&
          input.throttle > 0.78 &&
          (this.gearNum === 1 || this.gearNum === 2 || turboOn) &&
          Math.abs(this.rollAngle) < 0.35
        ) {
          // Natural torque front-wheel lift in 1st/2nd gear Sport acceleration!
          wheelieBoost = turboOn ? 0.26 : this.gearNum === 1 ? 0.22 : 0.12;
        }
        targetPitch = THREE.MathUtils.clamp(
          longAccel * 0.0052 + curbPitchTarget + wheelieBoost,
          -0.24,
          0.56
        );
        this.wheelieActive = this.pitchAngle > 0.16 && !this.airborne;
      } else {
        targetPitch = THREE.MathUtils.clamp(longAccel * 0.0038 + curbPitchTarget, -0.24, 0.24);
      }
    }
    if (this.airborne && !this.isMoto && !this.flipped) {
      // Mid-air conservation of angular momentum for pitch with weighted aerodynamic damping
      this.pitchVel *= Math.exp(-1.15 * clampedDt);
      this.pitchAngle =
        (((this.pitchAngle + this.pitchVel * clampedDt + Math.PI) % (Math.PI * 2)) + Math.PI * 2) %
          (Math.PI * 2) -
        Math.PI;
    } else {
      const pitchStiff = this.isMoto ? 34 : 42;
      const pitchForce = (targetPitch - this.pitchAngle) * pitchStiff - this.pitchVel * 7.6;
      this.pitchVel += pitchForce * clampedDt;
      this.pitchAngle += this.pitchVel * clampedDt;
    }

    // Realistic 850..8200 RPM calculation per engaged manual gear (drops to 0 when stalled!)
    if (this.isElectric) {
      this.gear = this.gearNum === -1 ? 'R' : this.gearNum === 0 ? 'N' : 'D';
      const evFrac = THREE.MathUtils.clamp(Math.abs(this.speed) / Math.max(1, effMaxSpeed), 0, 1);
      const targetRpm = this.gearNum === 0 ? 0.04 : 0.06 + evFrac * 0.92;
      this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, Math.min(1, clampedDt * 18));
      this.rpmValue = Math.round(evFrac * 16000);
    } else if (this.stalled) {
      this.gear = this.gearNum === -1 ? 'R' : this.gearNum === 0 ? 'N' : String(this.gearNum);
      this.rpm = THREE.MathUtils.lerp(this.rpm, 0, Math.min(1, clampedDt * 14));
      this.rpmValue = this.rpm < 0.02 ? 0 : Math.round(this.rpm * (this.isMoto ? 6000 : 4000));
    } else if (this.gearNum === -1) {
      this.gear = 'R';
      this.rpm = THREE.MathUtils.clamp(0.11 + (Math.abs(this.speed) / 16) * 0.85, 0.11, 0.98);
      this.rpmValue = this.isMoto
        ? Math.round(1300 + (this.rpm - 0.11) * (12200 / 0.89))
        : Math.round(850 + (this.rpm - 0.11) * (7350 / 0.89));
    } else if (this.gearNum === 0) {
      this.gear = 'N';
      const targetRpm = input.throttle > 0 ? 0.92 : 0.11;
      this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, Math.min(1, clampedDt * 9));
      this.rpmValue = this.isMoto
        ? Math.round(1300 + (this.rpm - 0.11) * (12200 / 0.89))
        : Math.round(850 + (this.rpm - 0.11) * (7350 / 0.89));
    } else {
      this.gear = String(this.gearNum);
      const frac = Math.max(0, this.speed) / Math.max(1, currentGearMax);
      let baseRpm = 0.11 + frac * 0.89;
      if (this.luggingIntensity > 0.05) {
        // Engine bogging down below idle (~350-650 RPM) with rhythmic chugging fluctuation
        baseRpm = Math.max(0.035, 0.095 - this.luggingIntensity * 0.055 + Math.sin(performance.now() * 0.05) * 0.015);
      } else if (this.isMoto && input.throttle > 0.05) {
        // Wet multi-plate motorcycle clutch slip on launch + free-rev surge during wheelies/jumps!
        const clutchSlipFloor = this.gearNum === 1 ? 0.11 + input.throttle * 0.28 : 0.11 + input.throttle * 0.14;
        const wheelieFreeRev = (this.wheelieActive || this.airborne) ? input.throttle * 0.18 : 0;
        baseRpm = Math.max(baseRpm, clutchSlipFloor) + wheelieFreeRev;
      }
      const targetRpm = this.shiftCutTimer > 0 ? Math.max(0.18, baseRpm * 0.84) : baseRpm;
      const rpmResponse = this.isMoto ? 26 : 18;
      this.rpm = THREE.MathUtils.lerp(
        this.rpm,
        THREE.MathUtils.clamp(targetRpm, 0.03, 1.0),
        Math.min(1, clampedDt * rpmResponse)
      );
      this.rpmValue = this.isMoto
        ? Math.round(Math.max(0, 1300 + (this.rpm - 0.11) * (12200 / 0.89)))
        : Math.round(Math.max(0, 850 + (this.rpm - 0.11) * (7350 / 0.89)));
    }

    // Flickering blue nitro exhaust flames during double-W turbo (none on EV!)
    for (const flame of this.nitroFlames) {
      flame.visible = turboOn && !this.isElectric;
      if (flame.visible) {
        const flicker = 0.8 + Math.random() * 0.55;
        flame.scale.set(1, 1, flicker);
      }
    }

    // Fiery orange-yellow anti-lag / shift backfire flames + rear ground flash!
    if (this.limiterPopCooldown > 0) this.limiterPopCooldown -= clampedDt;
    if (this.backfireTimer > 0) {
      this.backfireTimer = Math.max(0, this.backfireTimer - clampedDt);
      const intensity = this.backfireTimer / 0.16;
      const flicker = 0.75 + Math.random() * 0.75;
      for (const bf of this.backfireFlames) {
        bf.visible = true;
        bf.scale.set(0.9 + Math.random() * 0.35, 0.9 + Math.random() * 0.35, flicker * Math.max(0.4, intensity));
      }
      this.backfireLight.intensity = 18 * intensity;
    } else {
      for (const bf of this.backfireFlames) bf.visible = false;
      this.backfireLight.intensity = 0;
    }

    const braking = this.occupied && (input.brake > 0.1 || effHandbrake);
    const reversing = this.occupied && (this.gearNum === -1 || this.speed < -0.35);
    this.brakeLightMat.emissiveIntensity = braking ? 4.2 : this.headlightsOn ? 1.5 : 0.08;
    if (this.reverseLightMat) {
      this.reverseLightMat.emissiveIntensity = reversing ? 3.8 : 0.05;
    }
    for (const tl of this.tailLights) {
      if (reversing) {
        tl.color.set('#f8fafc');
        tl.intensity = 14;
        tl.distance = 14;
      } else {
        tl.color.set('#ff1e1e');
        tl.intensity = braking ? 18 : this.headlightsOn ? 5.5 : 0;
        tl.distance = braking ? 15 : 10;
      }
    }

    // Spin front wheels always; lock rear wheels visually when pulling handbrake!
    const wheelSpin = (this.speed * clampedDt) / this.wheelRadius;
    if (this.isMoto) {
      this.wheelMeshes[0].rotation.x -= wheelSpin;
      if (!effHandbrake) {
        this.wheelMeshes[2].rotation.x -= wheelSpin;
      }
      for (const p of this.frontWheelPivots) {
        p.rotation.y = this.steerAngle * 0.78;
      }
      if (this.motoHandlebarGroup) {
        this.motoHandlebarGroup.rotation.y = this.steerAngle * 0.72;
      }
      // Update live TFT RPM bar on the motorcycle triple clamp (visible in both 3rd & 1st person!)
      const rpmFrac = THREE.MathUtils.clamp((this.rpm - 0.11) / 0.89, 0.05, 1.0);
      this.cockpitRpmBar.scale.x = rpmFrac;
      if (this.turboActive) {
        this.cockpitRpmMat.color.set('#38bdf8');
      } else if (rpmFrac > 0.84) {
        this.cockpitRpmMat.color.set('#ef4444');
      } else if (rpmFrac > 0.62) {
        this.cockpitRpmMat.color.set('#f59e0b');
      } else {
        this.cockpitRpmMat.color.set('#22c55e');
      }
    } else {
      this.wheelMeshes[0].rotation.x -= wheelSpin;
      this.wheelMeshes[1].rotation.x -= wheelSpin;
      if (!effHandbrake) {
        this.wheelMeshes[2].rotation.x -= wheelSpin;
        this.wheelMeshes[3].rotation.x -= wheelSpin;
      }
      for (const p of this.frontWheelPivots) {
        p.rotation.y = this.steerAngle;
      }
      if (this.cockpitViewActive) {
        this.steeringWheelSpin.rotation.z = this.steerAngle * 2.8;
        const rpmFrac = THREE.MathUtils.clamp((this.rpm - 0.11) / 0.89, 0.05, 1.0);
        this.cockpitRpmBar.scale.x = rpmFrac;
        if (this.turboActive) {
          this.cockpitRpmMat.color.set('#38bdf8');
        } else if (rpmFrac > 0.84) {
          this.cockpitRpmMat.color.set('#ef4444');
        } else if (rpmFrac > 0.62) {
          this.cockpitRpmMat.color.set('#f59e0b');
        } else {
          this.cockpitRpmMat.color.set('#22c55e');
        }
      }
    }

    this.syncTransform(elevation, this.pitchAngle, this.rollAngle, clampedDt);
  }

  private syncTransform(
    elevation: ElevationService,
    pitch: number,
    roll: number,
    dt: number
  ) {
    this.root.position.copy(this.position);

    if (this.airborne) {
      this.tmpUp.set(0, 1, 0);
    } else {
      elevation.getNormal(this.position.x, this.position.z, this.tmpUp);
    }
    this.tmpForward.set(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    this.tmpRight.crossVectors(this.tmpForward, this.tmpUp).normalize();
    this.tmpForward.crossVectors(this.tmpUp, this.tmpRight).normalize();

    this.tmpMat.makeBasis(
      this.tmpRight,
      this.tmpUp,
      this.tmpNormal.copy(this.tmpForward).negate()
    );
    this.targetQuat.setFromRotationMatrix(this.tmpMat);
    this.root.quaternion.slerp(this.targetQuat, Math.min(1, dt * (this.airborne ? 4 : 14)));

    if (this.isMoto) {
      // Motorcycle leans cleanly around its rounded single-track tire crown; during a wheelie (pitch > 0)
      // it pivots around the REAR contact patch (z = +0.70) so the rear tire stays planted on the asphalt!
      const wipeoutLift = Math.abs(roll) > 1.0 ? (Math.abs(roll) - 1.0) * 0.36 : 0;
      const tireCrownLift = (1 - Math.cos(Math.min(1.0, Math.abs(roll)))) * 0.07;
      const wheelieY = pitch > 0.03 ? 0.70 * Math.sin(pitch) : 0;
      const wheelieZ = pitch > 0.03 ? 0.70 * (1 - Math.cos(pitch)) : 0;
      this.bodyTiltGroup.position.set(0, this.heaveOffset + tireCrownLift + wipeoutLift + wheelieY, wheelieZ);
      this.bodyTiltGroup.rotation.order = 'ZXY';
      this.bodyTiltGroup.rotation.x = pitch;
      this.bodyTiltGroup.rotation.z = roll;
    } else {
      // Lift body proportionally to |sin(roll)| when grounded so 4-wheel car pivots around outer tires/roof; in mid-air rotate around COM!
      const pivotLift = this.airborne
        ? 0
        : Math.abs(Math.sin(roll)) * 0.42 + (Math.cos(roll) < 0 ? (1 - Math.cos(roll)) * 0.28 : 0);
      this.bodyTiltGroup.position.y = this.heaveOffset + pivotLift;
      this.bodyTiltGroup.rotation.x = pitch;
      this.bodyTiltGroup.rotation.z = roll;
    }
  }
}
