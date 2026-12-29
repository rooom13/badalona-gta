import * as THREE from 'three';
import { ElevationService } from '../world/ElevationService';

export interface DroneInput {
  forward: number; // -1..1
  right: number; // -1..1
  up: number; // -1..1
  turbo: boolean;
  yaw: number;
  pitch: number;
}

/**
 * Smooth 6-DOF Free-Fly Quadcopter Drone for exploring all 52.1 km² of Badalona,
 * Santa Coloma, Sant Adrià, and Montgat from street level up to 380m altitude.
 */
export class Drone {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly rotors: THREE.Mesh[] = [];

  public position = new THREE.Vector3();
  public velocity = new THREE.Vector3();
  public yaw = 0;
  public pitch = -0.18;
  public speed = 0;
  public accelLoad = 0; // 0..1+ instantaneous motor thrust / acceleration load
  public altitudeAGL = 0;
  public speedScale = 1.0; // Mouse-wheel adjustable drone speed multiplier (0.015x .. 12.0x)

  constructor() {
    this.root.add(this.bodyGroup);
    this.buildMesh();
    this.root.visible = false;
  }

  private buildMesh() {
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.7,
    });
    const rotorMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      transparent: true,
      opacity: 0.65,
      roughness: 0.3,
    });
    const frontLedMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: new THREE.Color('#22c55e'),
      emissiveIntensity: 2.8,
    });
    const rearLedMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: new THREE.Color('#ef4444'),
      emissiveIntensity: 2.8,
    });

    // Central fuselage + camera gimbal
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.56), carbonMat);
    this.bodyGroup.add(core);
    const gimbal = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), carbonMat);
    gimbal.position.set(0, -0.1, -0.22);
    this.bodyGroup.add(gimbal);

    // X-arms + 4 spinning rotors + LED nav lights
    const armCoords: [number, number, boolean][] = [
      [-0.45, -0.45, true],
      [0.45, -0.45, true],
      [-0.45, 0.45, false],
      [0.45, 0.45, false],
    ];
    const rotorGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.02, 10);
    const ledGeo = new THREE.SphereGeometry(0.045, 6, 6);

    for (const [ax, az, isFront] of armCoords) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.68), carbonMat);
      arm.position.set(ax * 0.5, 0, az * 0.5);
      arm.rotation.y = Math.atan2(ax, az);
      this.bodyGroup.add(arm);

      const rotor = new THREE.Mesh(rotorGeo, rotorMat);
      rotor.position.set(ax, 0.07, az);
      this.bodyGroup.add(rotor);
      this.rotors.push(rotor);

      const led = new THREE.Mesh(ledGeo, isFront ? frontLedMat : rearLedMat);
      led.position.set(ax, -0.04, az);
      this.bodyGroup.add(led);
    }
  }

  public launchFrom(x: number, y: number, z: number, heading: number) {
    this.position.set(x, y + 8, z);
    this.velocity.set(0, 0, 0);
    this.yaw = heading;
    this.pitch = -0.22;
    this.root.position.copy(this.position);
    this.root.rotation.set(0, this.yaw, 0);
    this.root.visible = true;
  }

  public adjustSpeedScale(deltaY: number) {
    // Scroll up (deltaY < 0) = faster, scroll down (deltaY > 0) = slower!
    const factor = deltaY < 0 ? 1.22 : 1 / 1.22;
    this.speedScale = THREE.MathUtils.clamp(this.speedScale * factor, 0.015, 12.0);
  }

  public update(dt: number, input: DroneInput, elevation: ElevationService) {
    const clampedDt = Math.min(dt, 0.05);
    this.yaw = input.yaw;
    this.pitch = input.pitch;

    const maxSpeed = (input.turbo ? 555.56 : 555.56) * this.speedScale; // 555.56 m/s = 2000 km/h top speed
    const vertSpeed = (input.turbo ? 120 : 48) * Math.max(0.12, Math.min(5.0, this.speedScale));

    // Deep progressive curve so flying slowly around streets/landmarks is effortless,
    // and full 2000 km/h requires stretching the stick all the way to the limit:
    //   30% -> ~16 km/h | 50% -> ~125 km/h | 70% -> ~480 km/h | 100% -> 2000 km/h
    const curvedFwd = Math.sign(input.forward) * Math.pow(Math.abs(input.forward), 4.0);
    const curvedRight = Math.sign(input.right) * Math.pow(Math.abs(input.right), 3.0);
    const curvedUp = Math.sign(input.up) * Math.pow(Math.abs(input.up), 2.4);

    // Horizontal movement along drone yaw
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);

    const targetVx = (fx * curvedFwd + rx * curvedRight) * maxSpeed;
    const targetVz = (fz * curvedFwd + rz * curvedRight) * maxSpeed;
    const targetVy = curvedUp * vertSpeed;

    const prevVx = this.velocity.x;
    const prevVy = this.velocity.y;
    const prevVz = this.velocity.z;

    const smoothing = Math.min(1, clampedDt * 6.5);
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, smoothing);
    this.velocity.y = THREE.MathUtils.lerp(this.velocity.y, targetVy, smoothing);
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, smoothing);

    // Instantaneous motor acceleration / thrust effort (spikes on punch, climb, braking & turbo)
    const dvx = (this.velocity.x - prevVx) / Math.max(0.001, clampedDt);
    const dvy = (this.velocity.y - prevVy) / Math.max(0.001, clampedDt);
    const dvz = (this.velocity.z - prevVz) / Math.max(0.001, clampedDt);
    const rawAccel = Math.hypot(dvx, dvy * 1.4, dvz);
    const targetAccelLoad = THREE.MathUtils.clamp(rawAccel / 70, 0, 1.2);
    this.accelLoad = THREE.MathUtils.lerp(this.accelLoad, targetAccelLoad, Math.min(1, clampedDt * 12));

    this.position.addScaledVector(this.velocity, clampedDt);

    // Clamp within metropolitan bounds & safe height floor/ceiling
    const bounds = elevation.getBounds();
    this.position.x = THREE.MathUtils.clamp(this.position.x, bounds.minX + 40, bounds.maxX - 40);
    this.position.z = THREE.MathUtils.clamp(this.position.z, bounds.minZ + 40, bounds.maxZ - 40);

    const groundY = elevation.getHeight(this.position.x, this.position.z) + 1.4;
    this.position.y = THREE.MathUtils.clamp(this.position.y, groundY, Math.max(850, groundY + 420));
    this.altitudeAGL = Math.max(0, this.position.y - groundY);
    this.speed = this.velocity.length();

    // Update visual drone pose & tilt into flight direction
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;

    const localFwdV = this.velocity.x * fx + this.velocity.z * fz;
    const localRightV = this.velocity.x * rx + this.velocity.z * rz;
    this.bodyGroup.rotation.x = THREE.MathUtils.clamp(-localFwdV * 0.012, -0.42, 0.42);
    this.bodyGroup.rotation.z = THREE.MathUtils.clamp(-localRightV * 0.012, -0.42, 0.42);

    // Spin rotors fast
    for (let i = 0; i < this.rotors.length; i++) {
      this.rotors[i].rotation.y += clampedDt * (i % 2 === 0 ? 38 : -38);
    }
  }
}
