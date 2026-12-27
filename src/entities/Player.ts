import * as THREE from 'three';
import { ElevationService } from '../world/ElevationService';
import { SpatialGrid } from '../world/SpatialGrid';
import type { SurfaceHeightSampler } from './Vehicle';

export interface PlayerInput {
  forward: number; // -1..1
  right: number; // -1..1
  sprint: boolean;
  jump: boolean;
  cameraYaw: number;
  mouseLooking?: boolean;
}

/**
 * GTA-style third-person articulated pedestrian character controller.
 * Walks, sprints, jumps, collides with Badalona buildings, and can enter/exit any car.
 */
export class Player {
  public readonly root = new THREE.Group();
  public position = new THREE.Vector3();
  public heading = 0;
  public vy = 0;
  public grounded = true;
  public isMoving = false;
  public isSprinting = false;

  private leftLeg = new THREE.Group();
  private rightLeg = new THREE.Group();
  private leftKnee = new THREE.Group();
  private rightKnee = new THREE.Group();
  private leftArm = new THREE.Group();
  private rightArm = new THREE.Group();
  private leftElbow = new THREE.Group();
  private rightElbow = new THREE.Group();
  private torsoGroup = new THREE.Group();
  private walkPhase = 0;
  private currentSpeed = 0;
  private turnRate = 0;

  constructor() {
    this.buildCharacter();
    this.root.visible = false;
  }

  /**
   * 60-year-old Badalona "boomer" pedestrian:
   * - Wider build with classic dad belly ("barriga")
   * - White button-down shirt with collar, buttons & chest pocket
   * - Classic blue jeans (vaqueros), brown belt & brown leather shoes
   * - Salt-and-pepper side/back hair fringe with prominent bald crown ("coronilla")!
   */
  private buildCharacter() {
    const skinMat = new THREE.MeshStandardMaterial({ color: '#e5b898', roughness: 0.62 });
    const shinySkinMat = new THREE.MeshStandardMaterial({ color: '#e8bc9c', roughness: 0.34, metalness: 0.05 });
    const whiteShirtMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.72 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
    const jeansMat = new THREE.MeshStandardMaterial({ color: '#244c8a', roughness: 0.86 });
    const beltMat = new THREE.MeshStandardMaterial({ color: '#4a2810', roughness: 0.55 });
    const buckleMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.25, metalness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#6b3a1e', roughness: 0.42, metalness: 0.08 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#2b1608', roughness: 0.88 });
    const grayHairMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.85 });
    const buttonMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5 });

    // === ARTICULATED STOCKY LEGS WITH KNEES (shorter & thicker for a 60yo rechoncho build!) ===
    // Hip y=0.72 -> knee y=0.39 -> ankle y=0.08 -> brown shoe sole y=0.00
    const thighGeo = new THREE.CylinderGeometry(0.094, 0.078, 0.33, 12);
    thighGeo.translate(0, -0.165, 0);
    const kneeJointGeo = new THREE.SphereGeometry(0.077, 10, 8);
    const shinGeo = new THREE.CylinderGeometry(0.075, 0.064, 0.31, 12);
    shinGeo.translate(0, -0.155, 0);
    const shoeGeo = new THREE.BoxGeometry(0.112, 0.076, 0.26);
    const soleGeo = new THREE.BoxGeometry(0.118, 0.022, 0.27);

    for (const [legGroup, kneeGroup, sx] of [
      [this.leftLeg, this.leftKnee, -0.116],
      [this.rightLeg, this.rightKnee, 0.116],
    ] as [THREE.Group, THREE.Group, number][]) {
      legGroup.position.set(sx, 0.72, 0);
      const thigh = new THREE.Mesh(thighGeo, jeansMat);
      thigh.castShadow = true;

      kneeGroup.position.set(0, -0.33, 0);
      const kneeCap = new THREE.Mesh(kneeJointGeo, jeansMat);
      const shin = new THREE.Mesh(shinGeo, jeansMat);
      shin.castShadow = true;
      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(0, -0.352, -0.045);
      shoe.castShadow = true;
      const sole = new THREE.Mesh(soleGeo, soleMat);
      sole.position.set(0, -0.386, -0.045);

      kneeGroup.add(kneeCap, shin, shoe, sole);
      legGroup.add(thigh, kneeGroup);
    }

    // === STOCKY ("RECHONCHO") TORSO WITH REAL ROUNDED SHOULDERS + INTEGRATED BELLY ===
    // Wider blue-jean hips/pelvis sitting solidly over shorter legs (y=0.68..0.85)
    const pelvisGeo = new THREE.CylinderGeometry(0.22, 0.20, 0.17, 14);
    pelvisGeo.scale(1.06, 1.0, 0.78);
    const pelvis = new THREE.Mesh(pelvisGeo, jeansMat);
    pelvis.position.set(0, 0.76, 0);
    pelvis.castShadow = true;

    // Brown leather belt & brass buckle wrapping cleanly around the waist
    const beltGeo = new THREE.CylinderGeometry(0.232, 0.228, 0.046, 16);
    beltGeo.scale(1.06, 1.0, 0.82);
    const belt = new THREE.Mesh(beltGeo, beltMat);
    belt.position.set(0, 0.845, -0.012);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.052, 0.028), buckleMat);
    buckle.position.set(0, 0.845, -0.20);

    // Fuller, cohesive barrel torso in crisp white shirt (y=0.85..1.39)
    const upperTorsoGeo = new THREE.CylinderGeometry(0.225, 0.232, 0.50, 16);
    upperTorsoGeo.scale(1.08, 1.0, 0.78);
    const torso = new THREE.Mesh(upperTorsoGeo, whiteShirtMat);
    torso.position.set(0, 1.11, 0);
    torso.castShadow = true;

    // Smooth rounded chest/shoulder yoke (eliminates flat cylinder top and gives real broad shoulders!)
    const shoulderYokeGeo = new THREE.SphereGeometry(0.235, 16, 12);
    shoulderYokeGeo.scale(1.16, 0.52, 0.78);
    const shoulderYoke = new THREE.Mesh(shoulderYokeGeo, whiteShirtMat);
    shoulderYoke.position.set(0, 1.33, 0);
    shoulderYoke.castShadow = true;

    // Smoothly integrated dad belly ("barriga") curving over the belt
    const bellyGeo = new THREE.SphereGeometry(0.215, 16, 12);
    bellyGeo.scale(1.08, 0.82, 0.84);
    const belly = new THREE.Mesh(bellyGeo, whiteShirtMat);
    belly.position.set(0, 0.99, -0.078);
    belly.castShadow = true;

    // Classic shirt collar, front button placket & left chest pocket
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.118, 0.065, 12), collarMat);
    collar.position.set(0, 1.43, 0);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.084, 0.016), collarMat);
    pocket.position.set(-0.098, 1.24, -0.175);
    const buttonsGroup = new THREE.Group();
    for (let bi = 0; bi < 4; bi++) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 6), buttonMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, 1.34 - bi * 0.095, -0.18 - (bi >= 2 ? 0.045 : 0));
      buttonsGroup.add(btn);
    }

    // Stocky neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.09, 10), skinMat);
    neck.position.set(0, 1.47, 0);

    // Head + PROMINENT BALD CROWN ("coronilla") with salt-and-pepper side/back hair fringe!
    const headGeo = new THREE.SphereGeometry(0.118, 16, 14);
    headGeo.scale(0.88, 1.02, 0.96);
    const head = new THREE.Mesh(headGeo, shinySkinMat);
    head.position.set(0, 1.605, -0.005);
    head.castShadow = true;

    // Horseshoe gray hair ring wrapping around the sides & back, leaving the top-back CROWN visibly bald!
    const hairFringeGroup = new THREE.Group();
    hairFringeGroup.position.set(0, 1.605, -0.005);
    const sideFringeGeo = new THREE.TorusGeometry(0.098, 0.027, 8, 18, Math.PI * 1.32);
    const sideFringe = new THREE.Mesh(sideFringeGeo, grayHairMat);
    sideFringe.rotation.x = Math.PI / 2;
    sideFringe.rotation.z = -Math.PI * 0.16;
    sideFringe.position.set(0, 0.005, 0.008);
    hairFringeGroup.add(sideFringe);

    const backHairGeo = new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.34);
    backHairGeo.scale(0.88, 0.96, 0.96);
    const backHair = new THREE.Mesh(backHairGeo, grayHairMat);
    backHair.position.set(0, -0.008, 0.012);
    hairFringeGroup.add(backHair);

    const frontTuft = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.022, 0.032), grayHairMat);
    frontTuft.position.set(0, 0.086, -0.075);

    // Expressive 60-year-old gentleman face (-Z front): eyes, bushy gray brows, glasses, nose, ears & mustache!
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const pupilMat = new THREE.MeshBasicMaterial({ color: '#1e293b' });
    const glassesFrameMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3, metalness: 0.8 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#9a5b4a', roughness: 0.7 });

    for (const sx of [-0.036, 0.036]) {
      // Eyes
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), eyeWhiteMat);
      sclera.position.set(sx, 0.016, -0.102);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), pupilMat);
      pupil.position.set(sx, 0.016, -0.112);
      // Bushy gray eyebrows
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.011, 0.014), grayHairMat);
      brow.position.set(sx, 0.036, -0.104);
      brow.rotation.z = sx < 0 ? 0.08 : -0.08;
      // Classic metallic rimmed glasses
      const lensRim = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0032, 6, 14), glassesFrameMat);
      lensRim.position.set(sx, 0.014, -0.114);
      hairFringeGroup.add(sclera, pupil, brow, lensRim);
    }
    // Glasses nose bridge
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.005), glassesFrameMat);
    bridge.position.set(0, 0.017, -0.115);
    // 3D Nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), skinMat);
    nose.scale.set(0.85, 1.1, 1.2);
    nose.position.set(0, -0.006, -0.112);
    // Ears
    for (const sx of [-0.102, 0.102]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), skinMat);
      ear.scale.set(0.55, 1.15, 0.85);
      ear.position.set(sx, 0.004, -0.004);
      hairFringeGroup.add(ear);
    }
    // Gray mustache + subtle mouth underneath
    const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.017, 0.018), grayHairMat);
    mustache.position.set(0, -0.034, -0.108);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.007, 0.01), mouthMat);
    mouth.position.set(0, -0.052, -0.102);
    hairFringeGroup.add(frontTuft, bridge, nose, mustache, mouth);

    // === ARTICULATED ARMS WITH REAL ROUNDED SHOULDERS & ELBOWS ===
    const shoulderCapGeo = new THREE.SphereGeometry(0.076, 12, 10);
    const upperArmGeo = new THREE.CylinderGeometry(0.064, 0.056, 0.25, 10);
    upperArmGeo.translate(0, -0.125, 0);
    const elbowJointGeo = new THREE.SphereGeometry(0.054, 10, 8);
    const forearmGeo = new THREE.CylinderGeometry(0.052, 0.042, 0.24, 10);
    forearmGeo.translate(0, -0.12, 0);
    const handGeo = new THREE.SphereGeometry(0.044, 8, 8);
    handGeo.scale(0.85, 1.15, 0.7);

    for (const [armGroup, elbowGroup, sx] of [
      [this.leftArm, this.leftElbow, -0.268],
      [this.rightArm, this.rightElbow, 0.268],
    ] as [THREE.Group, THREE.Group, number][]) {
      armGroup.position.set(sx, 1.33, 0);
      const shoulderCap = new THREE.Mesh(shoulderCapGeo, whiteShirtMat);
      shoulderCap.castShadow = true;
      const upperArm = new THREE.Mesh(upperArmGeo, whiteShirtMat);
      upperArm.castShadow = true;

      elbowGroup.position.set(0, -0.25, 0);
      const elbowJoint = new THREE.Mesh(elbowJointGeo, whiteShirtMat);
      const forearm = new THREE.Mesh(forearmGeo, whiteShirtMat);
      forearm.castShadow = true;
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.set(0, -0.265, 0);

      elbowGroup.add(elbowJoint, forearm, hand);
      armGroup.add(shoulderCap, upperArm, elbowGroup);
    }

    this.torsoGroup.add(
      pelvis,
      belt,
      buckle,
      torso,
      shoulderYoke,
      belly,
      collar,
      pocket,
      buttonsGroup,
      neck,
      head,
      hairFringeGroup,
      this.leftArm,
      this.rightArm
    );
    this.root.add(this.leftLeg, this.rightLeg, this.torsoGroup);
    // Naturally proportioned 60yo build (slimmer width, stocky shorter legs, real shoulders & coronilla)
    this.root.scale.set(0.75, 0.80, 0.77);
  }

  public spawnAt(
    x: number,
    z: number,
    heading: number,
    elevation: ElevationService,
    surfaceSampler?: SurfaceHeightSampler
  ) {
    const y = surfaceSampler ? surfaceSampler(x, z, elevation.getHeight(x, z) + 0.5) : elevation.getHeight(x, z) + 0.48;
    this.position.set(x, y, z);
    this.heading = heading;
    this.vy = 0;
    this.currentSpeed = 0;
    this.turnRate = 0;
    this.grounded = true;
    this.root.position.copy(this.position);
    this.root.rotation.y = heading;
    this.root.visible = true;
  }

  public update(
    dt: number,
    input: PlayerInput,
    elevation: ElevationService,
    collider: SpatialGrid,
    surfaceSampler?: SurfaceHeightSampler
  ) {
    const clampedDt = Math.min(dt, 0.05);

    // Smooth, controllable turning: A/D smoothly steers heading with gentle angular damping (no twitchy snapping!)
    const targetTurnRate = -input.right * (input.sprint ? 2.15 : 1.95);
    this.turnRate = THREE.MathUtils.lerp(this.turnRate, targetTurnRate, Math.min(1, clampedDt * 8.5));
    this.heading += this.turnRate * clampedDt;

    // When dragging mouse to look around while walking forward, smoothly steer toward where the camera is looking
    if (input.mouseLooking && input.forward > 0.1 && Math.abs(input.right) < 0.1) {
      let diff = input.cameraYaw - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += diff * Math.min(1, clampedDt * 5.0);
    }

    // Smooth forward/backward acceleration so walking feels natural and weighty
    const hasForwardInput = Math.abs(input.forward) > 0.05;
    const maxSpeed = input.sprint && input.forward > 0 ? 7.4 : input.forward < 0 ? 2.6 : 3.6;
    const targetSpeed = hasForwardInput ? input.forward * maxSpeed : 0;
    this.currentSpeed = THREE.MathUtils.lerp(
      this.currentSpeed,
      targetSpeed,
      Math.min(1, clampedDt * (hasForwardInput ? 9.0 : 12.0))
    );

    this.isMoving = Math.abs(this.currentSpeed) > 0.15;
    this.isSprinting = this.isMoving && input.sprint && this.currentSpeed > 4.2;

    if (this.isMoving) {
      const fx = -Math.sin(this.heading);
      const fz = -Math.cos(this.heading);

      const bounds = elevation.getBounds();
      let nx = THREE.MathUtils.clamp(
        this.position.x + fx * this.currentSpeed * clampedDt,
        bounds.minX + 20,
        bounds.maxX - 20
      );
      let nz = THREE.MathUtils.clamp(
        this.position.z + fz * this.currentSpeed * clampedDt,
        bounds.minZ + 20,
        bounds.maxZ - 20
      );

      // Keep pedestrian from walking into deep sea (still allows beach & Pont del Petroli)
      const h = elevation.getHeight(nx, nz);
      const nearPier = nx > 960 && nx < 1200 && nz > 180 && nz < 450;
      if (h < 0.03 && !nearPier) {
        nx = this.position.x;
        nz = this.position.z;
      }

      const col = collider.resolveCircle(nx, nz, 0.30);
      this.position.x = col.x;
      this.position.z = col.z;
    }

    // Gravity & jumping — snaps sneakers flush onto exact sidewalks/roads/plazas via surfaceSampler!
    const groundY = surfaceSampler
      ? surfaceSampler(this.position.x, this.position.z, this.position.y)
      : elevation.getHeight(this.position.x, this.position.z) + 0.45;
    const floorY = groundY;

    if (input.jump && this.grounded) {
      this.vy = 4.65; // ~1.10m athletic jump under true 9.81 m/s² Earth gravity
      this.grounded = false;
    }
    this.vy -= 9.81 * clampedDt;
    this.position.y += this.vy * clampedDt;

    if (this.position.y <= floorY) {
      this.position.y = floorY;
      this.vy = 0;
      this.grounded = true;
    }

    // Articulated GTA walk / sprint animation with realistic knee & elbow flexion!
    if (this.isMoving && this.grounded) {
      const dirSign = this.currentSpeed >= 0 ? 1 : -1;
      const speedFrac = Math.min(1, Math.abs(this.currentSpeed) / 3.6);
      this.walkPhase += clampedDt * (this.isSprinting ? 14.0 : 8.8) * dirSign;

      const phaseL = this.walkPhase;
      const phaseR = this.walkPhase + Math.PI;
      const hipAmp = this.isSprinting ? 0.88 : 0.48 * speedFrac;
      const armAmp = this.isSprinting ? 0.85 : 0.42 * speedFrac;

      // Hip swing (+X = forward swing)
      this.leftLeg.rotation.x = Math.sin(phaseL) * hipAmp;
      this.rightLeg.rotation.x = Math.sin(phaseR) * hipAmp;

      // Knee bends backward (-X) during leg lift/recovery phase (cos > 0 as leg swings forward)
      const leftKneeBend = Math.max(0, Math.cos(phaseL) * 0.7 + 0.3) * (this.isSprinting ? 1.18 : 0.52 * speedFrac);
      const rightKneeBend = Math.max(0, Math.cos(phaseR) * 0.7 + 0.3) * (this.isSprinting ? 1.18 : 0.52 * speedFrac);
      this.leftKnee.rotation.x = -leftKneeBend;
      this.rightKnee.rotation.x = -rightKneeBend;

      // Opposite arm swing + natural elbow flexion (+X bends forearm forward!)
      this.leftArm.rotation.x = Math.sin(phaseR) * armAmp;
      this.rightArm.rotation.x = Math.sin(phaseL) * armAmp;
      const baseElbow = this.isSprinting ? 1.12 : 0.24 * speedFrac;
      const elbowPump = this.isSprinting ? 0.35 : 0.16 * speedFrac;
      this.leftElbow.rotation.x = baseElbow + Math.max(0, Math.sin(phaseR)) * elbowPump;
      this.rightElbow.rotation.x = baseElbow + Math.max(0, Math.sin(phaseL)) * elbowPump;

      // Athletic forward torso lean & subtle vertical stride bounce
      this.torsoGroup.position.y = Math.abs(Math.cos(this.walkPhase)) * (this.isSprinting ? 0.055 : 0.028 * speedFrac);
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(
        this.torsoGroup.rotation.x,
        this.isSprinting ? -0.15 : -0.04 * speedFrac * dirSign,
        Math.min(1, clampedDt * 10)
      );
      this.torsoGroup.rotation.y = Math.sin(this.walkPhase) * (this.isSprinting ? 0.1 : 0.045 * speedFrac);
    } else {
      const k = Math.min(1, clampedDt * 12);
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, k);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, k);
      this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, this.grounded ? 0 : -0.45, k);
      this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, this.grounded ? 0 : -0.25, k);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, k);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0, k);
      this.leftElbow.rotation.x = THREE.MathUtils.lerp(this.leftElbow.rotation.x, 0.12, k);
      this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, 0.12, k);
      this.torsoGroup.position.y = THREE.MathUtils.lerp(this.torsoGroup.position.y, 0, k);
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0, k);
      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, 0, k);
    }

    this.root.position.copy(this.position);
    this.root.rotation.y = this.heading;
  }
}
