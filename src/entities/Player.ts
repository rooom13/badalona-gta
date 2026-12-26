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
   * Anatomically proportioned 1.75m, 65kg lean adult humanoid:
   * - Total height: 1.75m (sole y=0.00 -> hair crown y=1.75)
   * - Shoulder span: ~0.42m, waist ~0.29m, hip pivot y=0.88m
   */
  private buildCharacter() {
    const skinMat = new THREE.MeshStandardMaterial({ color: '#e5b898', roughness: 0.68 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.7 });
    const jeansMat = new THREE.MeshStandardMaterial({ color: '#1e40af', roughness: 0.85 });
    const beltMat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.6 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.55 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.9 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#1f1611', roughness: 0.88 });

    // === ARTICULATED LEGS WITH KNEES (hip y=0.88 -> knee y=0.48 -> ankle y=0.08 -> sneaker sole y=0.00) ===
    const thighGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.40, 10);
    thighGeo.translate(0, -0.20, 0);
    const kneeJointGeo = new THREE.SphereGeometry(0.056, 10, 8);
    const shinGeo = new THREE.CylinderGeometry(0.054, 0.044, 0.40, 10);
    shinGeo.translate(0, -0.20, 0);
    const shoeGeo = new THREE.BoxGeometry(0.092, 0.075, 0.255);
    const soleGeo = new THREE.BoxGeometry(0.096, 0.022, 0.265);

    for (const [legGroup, kneeGroup, sx] of [
      [this.leftLeg, this.leftKnee, -0.092],
      [this.rightLeg, this.rightKnee, 0.092],
    ] as [THREE.Group, THREE.Group, number][]) {
      legGroup.position.set(sx, 0.88, 0);
      const thigh = new THREE.Mesh(thighGeo, jeansMat);
      thigh.castShadow = true;

      kneeGroup.position.set(0, -0.40, 0);
      const kneeCap = new THREE.Mesh(kneeJointGeo, jeansMat);
      const shin = new THREE.Mesh(shinGeo, jeansMat);
      shin.castShadow = true;
      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(0, -0.435, -0.045);
      shoe.castShadow = true;
      const sole = new THREE.Mesh(soleGeo, soleMat);
      sole.position.set(0, -0.469, -0.045);

      kneeGroup.add(kneeCap, shin, shoe, sole);
      legGroup.add(thigh, kneeGroup);
    }

    // === TORSO (lean 65kg build: 0.34m chest -> 0.28m waist, y=0.88..1.44m) ===
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.13, 0.18), jeansMat);
    pelvis.position.set(0, 0.90, 0);
    pelvis.castShadow = true;

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.19), beltMat);
    belt.position.set(0, 0.96, 0);

    // Tapered athletic jacket torso
    const upperTorsoGeo = new THREE.CylinderGeometry(0.175, 0.145, 0.48, 12);
    upperTorsoGeo.scale(1.0, 1.0, 0.62);
    const torso = new THREE.Mesh(upperTorsoGeo, jacketMat);
    torso.position.set(0, 1.20, 0);
    torso.castShadow = true;

    const innerShirt = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.205), shirtMat);
    innerShirt.position.set(0, 1.19, -0.015);

    // Neck (y=1.44..1.52m)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.056, 0.09, 10), skinMat);
    neck.position.set(0, 1.475, 0);

    // Head (ovoid 0.22m tall, eye level ~1.63m, crown + hair = 1.75m exact!)
    const headGeo = new THREE.SphereGeometry(0.105, 14, 12);
    headGeo.scale(0.76, 1.05, 0.90);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.set(0, 1.62, -0.005);
    head.castShadow = true;

    const hairGeo = new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
    hairGeo.scale(0.78, 1.02, 0.93);
    const hair = new THREE.Mesh(hairGeo, hairMat);
    hair.position.set(0, 1.638, 0.005);

    // === ARTICULATED ARMS WITH ELBOWS (shoulder y=1.40 -> elbow y=1.13 -> forearm -> hand) ===
    const upperArmGeo = new THREE.CylinderGeometry(0.048, 0.041, 0.27, 10);
    upperArmGeo.translate(0, -0.135, 0);
    const elbowJointGeo = new THREE.SphereGeometry(0.041, 10, 8);
    const forearmGeo = new THREE.CylinderGeometry(0.039, 0.032, 0.27, 10);
    forearmGeo.translate(0, -0.135, 0);
    const handGeo = new THREE.SphereGeometry(0.038, 8, 8);
    handGeo.scale(0.85, 1.15, 0.7);

    for (const [armGroup, elbowGroup, sx] of [
      [this.leftArm, this.leftElbow, -0.205],
      [this.rightArm, this.rightElbow, 0.205],
    ] as [THREE.Group, THREE.Group, number][]) {
      armGroup.position.set(sx, 1.40, 0);
      const upperArm = new THREE.Mesh(upperArmGeo, jacketMat);
      upperArm.castShadow = true;

      elbowGroup.position.set(0, -0.27, 0);
      const elbowJoint = new THREE.Mesh(elbowJointGeo, jacketMat);
      const forearm = new THREE.Mesh(forearmGeo, jacketMat);
      forearm.castShadow = true;
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.set(0, -0.295, 0);

      elbowGroup.add(elbowJoint, forearm, hand);
      armGroup.add(upperArm, elbowGroup);
    }

    this.torsoGroup.add(pelvis, belt, torso, innerShirt, neck, head, hair, this.leftArm, this.rightArm);
    this.root.add(this.leftLeg, this.rightLeg, this.torsoGroup);
    // Compact visual scale (~1.42m) so the pedestrian looks naturally proportioned next to the GT supercar & storefronts
    this.root.scale.set(0.88, 0.81, 0.88);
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
      this.vy = 5.8;
      this.grounded = false;
    }
    this.vy -= 18.0 * clampedDt;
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
