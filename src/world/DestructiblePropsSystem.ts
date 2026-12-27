import * as THREE from 'three';
import type { ChunkManager } from './ChunkManager';
import type { OSMRoad, WorldChunkData, WorldManifest } from '../types';
import { createRoadDirectionSignTexture } from './Textures';
import type {
  DynamicBench,
  DynamicBusStop,
  DynamicContainer,
  DynamicPole,
  DynamicTree,
} from './ChunkBuilder';

/**
 * Simulates dynamic 3D rigid-body knock-over physics for all Badalona recycling containers:
 * - Car impacts launch, spin & tumble containers onto their side with domino chain reactions!
 * - Only updates GPU instance matrices for awake/hit containers (zero idle overhead).
 */
export function updateDynamicContainers(
  this: ChunkManager,
  dt: number,
  carPos: THREE.Vector3,
  carVelX: number,
  carVelZ: number,
  onCarHit: (impactStrength: number, hitPos: THREE.Vector3, hitNormal: THREE.Vector3) => void,
  onWallBounce?: (strength: number, hitPos: THREE.Vector3) => void
) {
  const clampedDt = Math.min(dt, 0.05);
  const dirtyMeshes = new Set<THREE.InstancedMesh>();
  const awakeList: DynamicContainer[] = [];

  const processList = (list: DynamicContainer[]) => {
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.hitCooldown > 0) c.hitCooldown -= clampedDt;

      // 1. Check collision with player's vehicle
      const dx = c.x - carPos.x;
      const dz = c.z - carPos.z;
      if (Math.abs(dx) < 2.4 && Math.abs(dz) < 2.4) {
        const distSq = dx * dx + dz * dz;
        const hitRadius = 1.65;
        if (distSq < hitRadius * hitRadius && c.hitCooldown <= 0) {
          const dist = Math.max(0.15, Math.sqrt(distSq));
          const nx = dx / dist;
          const nz = dz / dist;
          const carSpeed = Math.hypot(carVelX, carVelZ);
          // Kinetic impact scales strongly with speed: gentle nudge when slow, massive accident when fast!
          const strength = Math.min(1.5, Math.pow(carSpeed / 26, 1.45));

          // Heavy realistic recycling container mass (~250 kg): tips over & slides realistically instead of flying too far!
          c.vx = carVelX * (0.38 + Math.min(0.24, strength * 0.16)) + nx * (0.85 + carSpeed * 0.16);
          c.vz = carVelZ * (0.38 + Math.min(0.24, strength * 0.16)) + nz * (0.85 + carSpeed * 0.16);
          c.vy = Math.min(5.0, 0.35 + carSpeed * 0.13);

          // Weighty tumble perpendicular to travel direction
          const spinMag = Math.min(9.5, 1.3 + carSpeed * 0.24);
          c.angX = nz * spinMag;
          c.angZ = -nx * spinMag;
          c.angY = (Math.random() - 0.5) * Math.min(7.5, 0.8 + carSpeed * 0.18);

          // Push slightly outside overlap immediately
          c.x += nx * (hitRadius - dist + 0.15);
          c.z += nz * (hitRadius - dist + 0.15);
          c.awake = true;
          c.hitCooldown = 0.18;

          onCarHit(
            strength,
            new THREE.Vector3(c.x, c.y, c.z),
            new THREE.Vector3(-nx, 0.35, -nz).normalize()
          );
        }
      }

      if (!c.awake) continue;
      awakeList.push(c);

      // 2. Integrate weighty 3D ballistic motion under true 9.81 m/s² Earth gravity
      c.vy -= 9.81 * clampedDt;
      c.x += c.vx * clampedDt;
      c.y += c.vy * clampedDt;
      c.z += c.vz * clampedDt;
      c.rotX += c.angX * clampedDt;
      c.rotY += c.angY * clampedDt;
      c.rotZ += c.angZ * clampedDt;

      // Bounce cleanly off Badalona building facades & walls (heavy damped bounce, never clips through!)
      const wallCol = this.collider.resolveCircle(c.x, c.z, 0.68);
      if (wallCol.hit) {
        c.x = wallCol.x;
        c.z = wallCol.z;
        const vn = c.vx * wallCol.nx + c.vz * wallCol.nz;
        if (vn < 0) {
          const impactSpd = -vn;
          c.vx -= 1.35 * vn * wallCol.nx;
          c.vz -= 1.35 * vn * wallCol.nz;
          c.vx *= 0.52;
          c.vz *= 0.52;
          c.vy = Math.max(c.vy, Math.min(1.6, impactSpd * 0.1));
          c.angY += (Math.random() - 0.5) * Math.min(6, impactSpd * 0.5);
          c.angX = wallCol.nz * Math.min(6, impactSpd * 0.38);
          c.angZ = -wallCol.nx * Math.min(6, impactSpd * 0.38);
          if (onWallBounce && impactSpd > 2.2) {
            onWallBounce(
              Math.min(0.85, impactSpd / 18),
              new THREE.Vector3(c.x, c.y, c.z)
            );
          }
        }
      }

      // Effective half-height depends on whether the container is upright (0.725m) or tipped on its side (~0.56m)
      const tiltSin = Math.min(1, Math.hypot(Math.sin(c.rotX), Math.sin(c.rotZ)));
      const halfH = 0.725 - tiltSin * 0.165;
      const floorY = this.elevation.getHeight(c.x, c.z) + 0.48 + halfH;

      if (c.y <= floorY) {
        c.y = floorY;
        if (c.vy < -1.5) {
          c.vy = -c.vy * 0.18;
        } else {
          c.vy = 0;
        }
        // Heavy ground sliding friction & settle cleanly onto its side (90 deg) or upright (0 deg)
        const damp = Math.exp(-6.8 * clampedDt);
        c.vx *= damp;
        c.vz *= damp;
        c.angX *= Math.exp(-5.4 * clampedDt);
        c.angY *= Math.exp(-5.4 * clampedDt);
        c.angZ *= Math.exp(-5.4 * clampedDt);

        // Gently pull tipped container flat onto 90 deg side once slow
        if (Math.abs(c.angX) < 1.2 && Math.abs(c.angZ) < 1.2) {
          const snapX = Math.round(c.rotX / (Math.PI * 0.5)) * (Math.PI * 0.5);
          const snapZ = Math.round(c.rotZ / (Math.PI * 0.5)) * (Math.PI * 0.5);
          c.rotX = THREE.MathUtils.lerp(c.rotX, snapX, Math.min(1, clampedDt * 7));
          c.rotZ = THREE.MathUtils.lerp(c.rotZ, snapZ, Math.min(1, clampedDt * 7));
        }
      }

      // Write updated transform back to the InstancedMesh
      this.containerDummy.position.set(c.x, c.y, c.z);
      this.containerDummy.rotation.set(c.rotX, c.rotY, c.rotZ);
      this.containerDummy.scale.set(1, 1, 1);
      this.containerDummy.updateMatrix();
      c.mesh.setMatrixAt(c.index, this.containerDummy.matrix);
      dirtyMeshes.add(c.mesh);

      // Sleep once settled
      const linSpd = Math.hypot(c.vx, c.vy, c.vz);
      const angSpd = Math.hypot(c.angX, c.angY, c.angZ);
      if (c.y <= floorY + 0.02 && linSpd < 0.08 && angSpd < 0.08) {
        c.vx = c.vy = c.vz = 0;
        c.angX = c.angY = c.angZ = 0;
        c.awake = false;
      }
    }
  };

  processList(this.globalContainers);
  for (const ch of this.loaded.values()) {
    if (ch.dynamicContainers.length > 0) processList(ch.dynamicContainers);
  }

  // 3. Domino chain reaction: flying containers knock over neighboring containers in the same island!
  if (awakeList.length > 0) {
    const checkDomino = (list: DynamicContainer[]) => {
      for (let a = 0; a < awakeList.length; a++) {
        const src = awakeList[a];
        const srcSpd = Math.hypot(src.vx, src.vz);
        if (srcSpd < 1.6) continue;
        for (let i = 0; i < list.length; i++) {
          const dst = list[i];
          if (dst === src || dst.hitCooldown > 0) continue;
          const dx = dst.x - src.x;
          const dz = dst.z - src.z;
          if (Math.abs(dx) > 1.35 || Math.abs(dz) > 1.35) continue;
          const dSq = dx * dx + dz * dz;
          if (dSq < 1.15 * 1.15 && dSq > 0.001) {
            const d = Math.sqrt(dSq);
            const nx = dx / d, nz = dz / d;
            dst.vx = src.vx * 0.72 + nx * 1.8;
            dst.vz = src.vz * 0.72 + nz * 1.8;
            dst.vy = Math.max(dst.vy, 1.5);
            dst.angX = nz * 4.5;
            dst.angZ = -nx * 4.5;
            dst.awake = true;
            dst.hitCooldown = 0.22;
            src.vx *= 0.65;
            src.vz *= 0.65;
          }
        }
      }
    };
    checkDomino(this.globalContainers);
    for (const ch of this.loaded.values()) {
      if (ch.dynamicContainers.length > 0) checkDomino(ch.dynamicContainers);
    }
  }

  for (const m of dirtyMeshes) {
    m.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Destructible Glass Bus Shelters (marquesinas de cristal de Badalona):
 * - Any vehicle collision shatters all 5 tempered-glass panels into flying 3D shards + triggers glass-break audio!
 * - Low-speed taps shatter the glass and dent the standing frame; medium/high-speed crashes rip the steel
 *   shelter & yellow TUSGSAL totem off the sidewalk with 3D tumbling rigid-body physics!
 */
export function updateDynamicBusStops(
  this: ChunkManager,
  dt: number,
  carPos: THREE.Vector3,
  carHeading: number,
  carVelX: number,
  carVelZ: number,
  onGlassShatter: (
    intensity: number,
    stopPos: THREE.Vector3,
    stopRotY: number,
    hitPoint: THREE.Vector3
  ) => void,
  onFrameImpact: (
    strength: number,
    hitPoint: THREE.Vector3,
    hitNormal: THREE.Vector3
  ) => void
) {
  const clampedDt = Math.min(dt, 0.05);
  const carSpeed = Math.hypot(carVelX, carVelZ);
  const sinH = Math.sin(carHeading);
  const cosH = Math.cos(carHeading);
  const chassisOffsets = [-1.62, 0, 1.62];
  const carRadius = 0.96;

  const dirtyMeshes = new Set<THREE.InstancedMesh>();

  for (const ch of this.loaded.values()) {
    const list = ch.dynamicBusStops;
    if (list.length === 0) continue;

    for (let i = 0; i < list.length; i++) {
      const st = list[i];
      if (st.hitCooldown > 0) st.hitCooldown -= clampedDt;

      // 1. Check oriented bounding-box collision with the vehicle chassis
      if (
        st.hitCooldown <= 0 &&
        carSpeed > 0.35 &&
        Math.abs(carPos.x - st.x) < 5.2 &&
        Math.abs(carPos.z - st.z) < 5.2 &&
        Math.abs(carPos.y - st.y) < 2.6
      ) {
        const cosR = Math.cos(st.rotY);
        const sinR = Math.sin(st.rotY);
        const maxLx = st.collapsed ? 1.75 : 2.15;

        let hit = false;
        let hitWorldX = st.x;
        let hitWorldZ = st.z;
        let pushNx = 0;
        let pushNz = 1;

        for (let c = 0; c < chassisOffsets.length; c++) {
          const off = chassisOffsets[c];
          const px = carPos.x + sinH * off;
          const pz = carPos.z + cosH * off;
          const dx = px - st.x;
          const dz = pz - st.z;
          const lx = dx * cosR - dz * sinR;
          const lz = dx * sinR + dz * cosR;

          const clx = THREE.MathUtils.clamp(lx, -1.68, maxLx);
          const clz = THREE.MathUtils.clamp(lz, -0.70, 0.56);
          const dlx = lx - clx;
          const dlz = lz - clz;
          const dSq = dlx * dlx + dlz * dlz;
          if (dSq < carRadius * carRadius) {
            hit = true;
            hitWorldX = st.x + clx * cosR + clz * sinR;
            hitWorldZ = st.z - clx * sinR + clz * cosR;
            const d = Math.sqrt(dSq);
            if (d > 0.02) {
              // Normal pointing from car sphere into shelter
              const nlx = -dlx / d;
              const nlz = -dlz / d;
              pushNx = nlx * cosR + nlz * sinR;
              pushNz = -nlx * sinR + nlz * cosR;
            } else {
              const vNorm = Math.max(0.1, carSpeed);
              pushNx = carVelX / vNorm;
              pushNz = carVelZ / vNorm;
            }
            break;
          }
        }

        if (hit) {
          st.hitCooldown = 0.28;
          const hitPoint = new THREE.Vector3(hitWorldX, st.y + 1.1, hitWorldZ);

          // Shatter all 5 tempered glass panels immediately on first contact!
          if (!st.glassBroken) {
            st.glassBroken = true;
            this.containerDummy.position.set(st.x, st.y, st.z);
            this.containerDummy.rotation.set(0, st.rotY, 0);
            this.containerDummy.scale.set(0, 0, 0);
            this.containerDummy.updateMatrix();
            st.glassMesh.setMatrixAt(st.index, this.containerDummy.matrix);
            dirtyMeshes.add(st.glassMesh);

            const glassIntensity = THREE.MathUtils.clamp(0.55 + carSpeed / 18, 0.55, 1.35);
            onGlassShatter(
              glassIntensity,
              new THREE.Vector3(st.x, st.y, st.z),
              st.baseRotY,
              hitPoint
            );
          }

          const strength = Math.min(1.45, Math.pow(carSpeed / 25, 1.35));

          if (carSpeed >= 4.2 || st.collapsed) {
            // Moderate/high speed: rip the steel shelter frame & yellow TUSGSAL totem loose!
            st.collapsed = true;
            st.awake = true;
            st.vx = carVelX * 0.42 + pushNx * (1.1 + carSpeed * 0.18);
            st.vz = carVelZ * 0.42 + pushNz * (1.1 + carSpeed * 0.18);
            st.vy = Math.min(4.6, 0.55 + carSpeed * 0.12);

            const spin = Math.min(7.5, 1.4 + carSpeed * 0.20);
            st.angX = pushNz * spin;
            st.angZ = -pushNx * spin;
            st.angY = (Math.random() - 0.5) * Math.min(5.5, 0.8 + carSpeed * 0.15);

            onFrameImpact(
              Math.max(0.22, strength),
              hitPoint,
              new THREE.Vector3(-pushNx, 0.35, -pushNz).normalize()
            );
          } else {
            // Low-speed nudge: glass shatters completely while steel frame tilts slightly in place!
            st.rotX += pushNz * 0.11;
            st.rotZ += -pushNx * 0.11;
            this.containerDummy.position.set(st.x, st.y, st.z);
            this.containerDummy.rotation.set(st.rotX, st.rotY, st.rotZ);
            this.containerDummy.scale.set(1, 1, 1);
            this.containerDummy.updateMatrix();
            st.frameMesh.setMatrixAt(st.index, this.containerDummy.matrix);
            st.totemMesh.setMatrixAt(st.index, this.containerDummy.matrix);
            dirtyMeshes.add(st.frameMesh);
            dirtyMeshes.add(st.totemMesh);

            onFrameImpact(
              0.12,
              hitPoint,
              new THREE.Vector3(-pushNx, 0.35, -pushNz).normalize()
            );
          }
        }
      }

      if (!st.awake) continue;

      // 2. Integrate collapsed steel shelter & totem tumbling physics (true 9.81 m/s² gravity)
      st.vy -= 9.81 * clampedDt;
      st.x += st.vx * clampedDt;
      st.y += st.vy * clampedDt;
      st.z += st.vz * clampedDt;
      st.rotX += st.angX * clampedDt;
      st.rotY += st.angY * clampedDt;
      st.rotZ += st.angZ * clampedDt;

      const wallCol = this.collider.resolveCircle(st.x, st.z, 1.05);
      if (wallCol.hit) {
        st.x = wallCol.x;
        st.z = wallCol.z;
        const vn = st.vx * wallCol.nx + st.vz * wallCol.nz;
        if (vn < 0) {
          st.vx -= 1.28 * vn * wallCol.nx;
          st.vz -= 1.28 * vn * wallCol.nz;
          st.vx *= 0.48;
          st.vz *= 0.48;
        }
      }

      const tiltSin = Math.min(1, Math.hypot(Math.sin(st.rotX), Math.sin(st.rotZ)));
      const floorY = this.elevation.getHeight(st.x, st.z) + 0.64 - tiltSin * 0.42;
      if (st.y <= floorY) {
        st.y = floorY;
        st.vy = st.vy < -1.6 ? -st.vy * 0.16 : 0;
        const damp = Math.exp(-7.2 * clampedDt);
        st.vx *= damp;
        st.vz *= damp;
        st.angX *= Math.exp(-5.8 * clampedDt);
        st.angY *= Math.exp(-5.8 * clampedDt);
        st.angZ *= Math.exp(-5.8 * clampedDt);

        if (Math.abs(st.angX) < 1.3 && Math.abs(st.angZ) < 1.3) {
          const snapX = Math.round(st.rotX / (Math.PI * 0.5)) * (Math.PI * 0.5);
          const snapZ = Math.round(st.rotZ / (Math.PI * 0.5)) * (Math.PI * 0.5);
          st.rotX = THREE.MathUtils.lerp(st.rotX, snapX, Math.min(1, clampedDt * 6.5));
          st.rotZ = THREE.MathUtils.lerp(st.rotZ, snapZ, Math.min(1, clampedDt * 6.5));
        }
      }

      this.containerDummy.position.set(st.x, st.y, st.z);
      this.containerDummy.rotation.set(st.rotX, st.rotY, st.rotZ);
      this.containerDummy.scale.set(1, 1, 1);
      this.containerDummy.updateMatrix();
      st.frameMesh.setMatrixAt(st.index, this.containerDummy.matrix);
      st.totemMesh.setMatrixAt(st.index, this.containerDummy.matrix);
      dirtyMeshes.add(st.frameMesh);
      dirtyMeshes.add(st.totemMesh);

      const linSpd = Math.hypot(st.vx, st.vy, st.vz);
      const angSpd = Math.hypot(st.angX, st.angY, st.angZ);
      if (st.y <= floorY + 0.02 && linSpd < 0.08 && angSpd < 0.08) {
        st.vx = st.vy = st.vz = 0;
        st.angX = st.angY = st.angZ = 0;
        st.awake = false;
      }
    }
  }

  for (const m of dirtyMeshes) {
    m.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Solid tree trunk impact shake + falling leaves trigger:
 * - Vehicle collision against any tree shakes its trunk & canopy via a damped spring
 * - Emits falling leaves and woody thud + foliage rustle
 */
export function updateDynamicTrees(
  this: ChunkManager,
  dt: number,
  carPos: THREE.Vector3,
  carHeading: number,
  carVelX: number,
  carVelZ: number,
  isMoto: boolean,
  onTreeHit: (strength: number, canopyPos: THREE.Vector3, isPalm: boolean) => void
) {
  const clampedDt = Math.min(dt, 0.05);
  const carSpeed = Math.hypot(carVelX, carVelZ);
  const sinH = Math.sin(carHeading);
  const cosH = Math.cos(carHeading);
  const offsets = isMoto ? [0] : [-1.45, 0, 1.45];
  const carR = isMoto ? 0.56 : 1.08;
  const dirtyMeshes = new Set<THREE.InstancedMesh>();

  for (const ch of this.loaded.values()) {
    const list: DynamicTree[] = ch.dynamicTrees;
    if (list.length === 0) continue;

    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.hitCooldown > 0) t.hitCooldown -= clampedDt;

      if (
        t.hitCooldown <= 0 &&
        carSpeed > 0.65 &&
        Math.abs(carPos.x - t.x) < 3.6 &&
        Math.abs(carPos.z - t.z) < 3.6 &&
        Math.abs(carPos.y - t.y) < 4.5
      ) {
        const hitR = carR + t.radius + 0.16;
        let hit = false;
        let pushX = 0;
        let pushZ = 0;

        for (let c = 0; c < offsets.length; c++) {
          const px = carPos.x + sinH * offsets[c];
          const pz = carPos.z + cosH * offsets[c];
          const dx = t.x - px;
          const dz = t.z - pz;
          const dSq = dx * dx + dz * dz;
          if (dSq < hitR * hitR) {
            hit = true;
            const d = Math.sqrt(dSq) || 0.1;
            pushX = dx / d;
            pushZ = dz / d;
            break;
          }
        }

        if (hit) {
          t.hitCooldown = 0.28;
          const strength = Math.min(1.35, Math.max(0.2, carSpeed / 22));
          // Impulse tilts tree away from impact + triggers damped sway
          const impulse = (0.75 + strength * 1.45) * (t.isPalm ? 1.25 : 1.0);
          t.velX += pushX * impulse;
          t.velZ += pushZ * impulse;
          t.awake = true;

          const canopyY = t.y + (t.isPalm ? 6.2 : 4.5) * t.scale;
          onTreeHit(strength, new THREE.Vector3(t.x, canopyY, t.z), t.isPalm);
        }
      }

      if (!t.awake) continue;

      // Damped harmonic spring for natural trunk & canopy shake
      const springK = t.isPalm ? 62 : 92;
      const damp = t.isPalm ? 4.8 : 6.2;
      t.velX += (-springK * t.shakeX - damp * t.velX) * clampedDt;
      t.velZ += (-springK * t.shakeZ - damp * t.velZ) * clampedDt;
      t.shakeX += t.velX * clampedDt;
      t.shakeZ += t.velZ * clampedDt;

      this.containerDummy.position.set(t.x, t.y, t.z);
      this.containerDummy.scale.set(t.scale, t.scale, t.scale);

      if (t.isPalm) {
        // pTrunks + 6 radiating frondMeshes
        this.containerDummy.rotation.set(t.shakeZ, t.baseRotY, -t.shakeX);
        this.containerDummy.updateMatrix();
        t.meshes[0].setMatrixAt(t.index, this.containerDummy.matrix);
        dirtyMeshes.add(t.meshes[0]);

        for (let f = 1; f < t.meshes.length; f++) {
          this.containerDummy.rotation.set(
            t.shakeZ,
            t.baseRotY + ((f - 1) * Math.PI) / 3,
            -t.shakeX
          );
          this.containerDummy.updateMatrix();
          t.meshes[f].setMatrixAt(t.index, this.containerDummy.matrix);
          dirtyMeshes.add(t.meshes[f]);
        }
      } else {
        this.containerDummy.rotation.set(t.shakeZ, t.baseRotY, -t.shakeX);
        this.containerDummy.updateMatrix();
        for (let m = 0; m < t.meshes.length; m++) {
          t.meshes[m].setMatrixAt(t.index, this.containerDummy.matrix);
          dirtyMeshes.add(t.meshes[m]);
        }
      }

      if (
        Math.abs(t.shakeX) < 0.002 &&
        Math.abs(t.shakeZ) < 0.002 &&
        Math.abs(t.velX) < 0.01 &&
        Math.abs(t.velZ) < 0.01
      ) {
        t.shakeX = t.shakeZ = t.velX = t.velZ = 0;
        t.awake = false;
      }
    }
  }

  for (const m of dirtyMeshes) {
    m.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Destructible Badalona wooden benches:
 * - Vehicle impact shatters the bench (hides intact instance, spawns flying wood planks & iron legs,
 *   plays wood-breaking crack/splinter audio, and slightly slows the vehicle).
 */
export function updateDynamicBenches(
  this: ChunkManager,
  carPos: THREE.Vector3,
  carHeading: number,
  carVelX: number,
  carVelZ: number,
  isMoto: boolean,
  onBenchBreak: (strength: number, benchPos: THREE.Vector3, benchRotY: number) => void
) {
  const carSpeed = Math.hypot(carVelX, carVelZ);
  if (carSpeed < 0.35) return;

  const sinH = Math.sin(carHeading);
  const cosH = Math.cos(carHeading);
  const offsets = isMoto ? [0] : [-1.45, 0, 1.45];
  const carR = isMoto ? 0.56 : 1.02;
  const benchR = 0.85;
  const hitR = carR + benchR;
  const hitRSq = hitR * hitR;
  const dirtyMeshes = new Set<THREE.InstancedMesh>();

  const processBenches = (list: DynamicBench[]) => {
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.broken) continue;
      if (
        Math.abs(carPos.x - b.x) > 3.4 ||
        Math.abs(carPos.z - b.z) > 3.4 ||
        Math.abs(carPos.y - b.y) > 2.2
      ) {
        continue;
      }

      let hit = false;
      for (let c = 0; c < offsets.length; c++) {
        const px = carPos.x + sinH * offsets[c];
        const pz = carPos.z + cosH * offsets[c];
        const dx = b.x - px;
        const dz = b.z - pz;
        if (dx * dx + dz * dz < hitRSq) {
          hit = true;
          break;
        }
      }
      if (!hit) continue;

      b.broken = true;
      this.containerDummy.position.set(b.x, b.y, b.z);
      this.containerDummy.rotation.set(0, b.baseRotY, 0);
      this.containerDummy.scale.set(0, 0, 0);
      this.containerDummy.updateMatrix();

      b.seats.setMatrixAt(b.index, this.containerDummy.matrix);
      b.backs.setMatrixAt(b.index, this.containerDummy.matrix);
      dirtyMeshes.add(b.seats);
      dirtyMeshes.add(b.backs);
      if (b.legs) {
        b.legs.setMatrixAt(b.index, this.containerDummy.matrix);
        dirtyMeshes.add(b.legs);
      }

      const strength = Math.min(1.4, Math.max(0.35, carSpeed / 18));
      onBenchBreak(strength, new THREE.Vector3(b.x, b.y + 0.45, b.z), b.baseRotY);
    }
  };

  processBenches(this.globalBenches);
  for (const ch of this.loaded.values()) {
    if (ch.dynamicBenches.length > 0) processBenches(ch.dynamicBenches);
  }

  for (const m of dirtyMeshes) {
    m.instanceMatrix.needsUpdate = true;
  }
}

const _poleFallAxis = new THREE.Vector3();
const _poleYAxis = new THREE.Vector3(0, 1, 0);
const _poleQFall = new THREE.Quaternion();
const _poleQYaw = new THREE.Quaternion();

/**
 * Knockable metal traffic signs, traffic lights, streetlamps, bollards & trash bins:
 * - Solid collision against vehicle chassis
 * - Snaps and topples directly in the impact direction with gravity & asphalt bounce
 * - Plays metallic clang + sparks
 */
export function updateDynamicPoles(
  this: ChunkManager,
  dt: number,
  carPos: THREE.Vector3,
  carHeading: number,
  carVelX: number,
  carVelZ: number,
  isMoto: boolean,
  onPoleHit: (
    strength: number,
    hitPos: THREE.Vector3,
    hitNormal: THREE.Vector3,
    massFactor: number
  ) => void
) {
  const clampedDt = Math.min(dt, 0.05);
  const carSpeed = Math.hypot(carVelX, carVelZ);
  const sinH = Math.sin(carHeading);
  const cosH = Math.cos(carHeading);
  const offsets = isMoto ? [0] : [-1.48, 0, 1.48];
  const carR = isMoto ? 0.54 : 1.00;
  const dirtyMeshes = new Set<THREE.InstancedMesh>();

  const processPoles = (list: DynamicPole[]) => {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];

      if (
        !p.knocked &&
        carSpeed > 0.35 &&
        Math.abs(carPos.x - p.x) < 3.2 &&
        Math.abs(carPos.z - p.z) < 3.2 &&
        Math.abs(carPos.y - p.y) < 3.2
      ) {
        const hitR = carR + p.radius;
        const hitRSq = hitR * hitR;
        let hit = false;
        let pushX = carVelX;
        let pushZ = carVelZ;

        for (let c = 0; c < offsets.length; c++) {
          const px = carPos.x + sinH * offsets[c];
          const pz = carPos.z + cosH * offsets[c];
          const dx = p.x - px;
          const dz = p.z - pz;
          if (dx * dx + dz * dz < hitRSq) {
            hit = true;
            if (carSpeed < 1.2) {
              pushX = dx;
              pushZ = dz;
            }
            break;
          }
        }

        if (hit) {
          const d = Math.hypot(pushX, pushZ) || 1;
          p.fallDirX = pushX / d;
          p.fallDirZ = pushZ / d;
          p.knocked = true;
          p.awake = true;
          p.fallAngle = 0.08;
          p.fallVel = Math.min(11.5, 2.4 + carSpeed * 0.34);

          const strength = Math.min(1.4, Math.max(0.22, carSpeed / 22));
          onPoleHit(
            strength,
            new THREE.Vector3(p.x, p.y + 0.85, p.z),
            new THREE.Vector3(-p.fallDirX, 0.35, -p.fallDirZ).normalize(),
            p.massFactor
          );
        }
      }

      if (!p.awake) continue;

      // Rotate around horizontal axis perpendicular to impact direction: axis = up x fallDir = (fallDirZ, 0, -fallDirX)
      p.fallVel += Math.sin(Math.max(0.22, p.fallAngle)) * 27.0 * clampedDt;
      p.fallAngle += p.fallVel * clampedDt;

      const maxAngle = 1.49; // ~85.4 deg resting on the pavement
      if (p.fallAngle >= maxAngle) {
        p.fallAngle = maxAngle;
        if (p.bounces < 1 && p.fallVel > 2.4) {
          p.fallVel = -p.fallVel * 0.24;
          p.bounces++;
        } else {
          p.fallVel = 0;
          p.awake = false;
        }
      }

      _poleFallAxis.set(p.fallDirZ, 0, -p.fallDirX).normalize();
      _poleQFall.setFromAxisAngle(_poleFallAxis, p.fallAngle);
      _poleQYaw.setFromAxisAngle(_poleYAxis, p.baseRotY);
      _poleQFall.multiply(_poleQYaw);

      if (p.group) {
        p.group.quaternion.copy(_poleQFall);
      } else if (p.meshes && p.index !== undefined) {
        this.containerDummy.position.set(p.x, p.y, p.z);
        this.containerDummy.quaternion.copy(_poleQFall);
        this.containerDummy.scale.set(1, 1, 1);
        this.containerDummy.updateMatrix();
        for (let m = 0; m < p.meshes.length; m++) {
          p.meshes[m].setMatrixAt(p.index, this.containerDummy.matrix);
          dirtyMeshes.add(p.meshes[m]);
        }
      }
    }
  };

  processPoles(this.globalPoles);
  for (const ch of this.loaded.values()) {
    if (ch.dynamicPoles.length > 0) processPoles(ch.dynamicPoles);
  }

  for (const m of dirtyMeshes) {
    m.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Heavy rigid-body collision physics (~1,250 kg — 5x heavier than recycling containers!) for parked cars:
 * - Oriented bounding-box collision against player car/moto front & rear bumper spheres
 * - Pushes & spins parked cars realistically with heavy tire-on-asphalt friction & building wall bounce
 * - Only updates GPU instance matrices while awake (zero idle cost)
 */
export function updateParkedCarHits(
  this: ChunkManager,
  dt: number,
  carPos: THREE.Vector3,
  carHeading: number,
  carVelX: number,
  carVelZ: number,
  isMoto: boolean,
  onParkedCarHit: (
    strength: number,
    hitPos: THREE.Vector3,
    hitNormal: THREE.Vector3,
    colorHex: string,
    pushOutX: number,
    pushOutZ: number
  ) => void
) {
  const clampedDt = Math.min(dt, 0.05);
  const carSpeed = Math.hypot(carVelX, carVelZ);
  const sinH = Math.sin(carHeading);
  const cosH = Math.cos(carHeading);
  const offsets = isMoto ? [-0.55, 0.55] : [-0.95, 0.95];
  const carR = isMoto ? 0.42 : 0.84;
  const dirtyMeshes = new Set<THREE.InstancedMesh>();

  for (const ch of this.loaded.values()) {
    const list = ch.staticParkedCars;
    for (let i = 0; i < list.length; i++) {
      const pc = list[i];
      if (pc.hitCooldown > 0) pc.hitCooldown -= clampedDt;

      // 1. Oriented collision check against player vehicle front & rear spheres
      if (
        pc.hitCooldown <= 0 &&
        Math.abs(pc.x - carPos.x) < 4.5 &&
        Math.abs(pc.z - carPos.z) < 4.5 &&
        Math.abs(pc.y - carPos.y) < 2.2
      ) {
        const cosP = Math.cos(pc.heading);
        const sinP = Math.sin(pc.heading);
        let hit = false;
        let hitWorldX = pc.x;
        let hitWorldZ = pc.z;
        let pushNx = 0;
        let pushNz = 1;
        let overlapDepth = 0;

        for (let c = 0; c < offsets.length; c++) {
          const sx = carPos.x + sinH * offsets[c];
          const sz = carPos.z + cosH * offsets[c];
          const dx = sx - pc.x;
          const dz = sz - pc.z;
          const lx = dx * cosP - dz * sinP;
          const lz = dx * sinP + dz * cosP;

          const clx = THREE.MathUtils.clamp(lx, -0.70, 0.70);
          const clz = THREE.MathUtils.clamp(lz, -1.78, 1.78);
          const dlx = lx - clx;
          const dlz = lz - clz;
          const dSq = dlx * dlx + dlz * dlz;
          if (dSq < carR * carR) {
            hit = true;
            hitWorldX = pc.x + clx * cosP + clz * sinP;
            hitWorldZ = pc.z - clx * sinP + clz * cosP;
            const d = Math.sqrt(dSq);
            overlapDepth = carR - d;
            if (d > 0.02) {
              const nlx = -dlx / d;
              const nlz = -dlz / d;
              pushNx = nlx * cosP + nlz * sinP;
              pushNz = -nlx * sinP + nlz * cosP;
            } else {
              const vNorm = Math.max(0.1, carSpeed);
              pushNx = carVelX / vNorm;
              pushNz = carVelZ / vNorm;
            }
            break;
          }
        }

        if (hit) {
          pc.hitCooldown = 0.22;
          // Heavy ~1,250 kg car inertia: transfers much less speed than a ~250 kg container!
          const massFactor = isMoto ? 0.14 : 0.44;
          const strength = Math.min(1.45, Math.max(0.15, carSpeed / 22));
          pc.vx += carVelX * massFactor + pushNx * (0.45 + carSpeed * 0.09);
          pc.vz += carVelZ * massFactor + pushNz * (0.45 + carSpeed * 0.09);
          pc.vy = Math.max(pc.vy, Math.min(2.2, carSpeed * 0.05));

          // Off-center bumper hit imparts realistic spin-out yaw torque
          const rx = hitWorldX - pc.x;
          const rz = hitWorldZ - pc.z;
          const torque = (rx * pushNz - rz * pushNx) * (isMoto ? 0.35 : 1.15);
          pc.yawVel += THREE.MathUtils.clamp(torque * (0.4 + strength * 0.8), -3.8, 3.8);

          // Separate overlap cleanly (player gets pushed back more because parked car is heavy!)
          const sep = overlapDepth + 0.06;
          const carPushOutX = -pushNx * sep * (isMoto ? 0.90 : 0.62);
          const carPushOutZ = -pushNz * sep * (isMoto ? 0.90 : 0.62);
          pc.x += pushNx * sep * (isMoto ? 0.10 : 0.38);
          pc.z += pushNz * sep * (isMoto ? 0.10 : 0.38);
          pc.awake = true;

          onParkedCarHit(
            strength,
            new THREE.Vector3(hitWorldX, pc.y + 0.55, hitWorldZ),
            new THREE.Vector3(-pushNx, 0.3, -pushNz).normalize(),
            pc.colorHex,
            carPushOutX,
            carPushOutZ
          );
        }
      }

      if (!pc.awake) continue;

      // 2. Integrate heavy rigid-body skid physics, wall bounce & terrain height (true 9.81 m/s² gravity)
      pc.vy -= 9.81 * clampedDt;
      pc.x += pc.vx * clampedDt;
      pc.y += pc.vy * clampedDt;
      pc.z += pc.vz * clampedDt;
      pc.heading += pc.yawVel * clampedDt;

      const wallCol = this.collider.resolveCircle(pc.x, pc.z, 1.05);
      if (wallCol.hit) {
        pc.x = wallCol.x;
        pc.z = wallCol.z;
        const vn = pc.vx * wallCol.nx + pc.vz * wallCol.nz;
        if (vn < 0) {
          pc.vx -= 1.25 * vn * wallCol.nx;
          pc.vz -= 1.25 * vn * wallCol.nz;
          pc.vx *= 0.45;
          pc.vz *= 0.45;
          pc.yawVel *= 0.5;
        }
      }

      const floorY = this.elevation.getHeight(pc.x, pc.z) + 0.50;
      if (pc.y <= floorY) {
        pc.y = floorY;
        pc.vy = pc.vy < -1.5 ? -pc.vy * 0.14 : 0;
        // Heavy rubber tire sliding friction on asphalt
        const skidDamp = Math.exp(-6.2 * clampedDt);
        pc.vx *= skidDamp;
        pc.vz *= skidDamp;
        pc.yawVel *= Math.exp(-6.8 * clampedDt);
      }

      const fx = -Math.sin(pc.heading);
      const fz = -Math.cos(pc.heading);
      const yA = this.elevation.getHeight(pc.x + fx * 1.7, pc.z + fz * 1.7);
      const yB = this.elevation.getHeight(pc.x - fx * 1.7, pc.z - fz * 1.7);
      pc.pitch = THREE.MathUtils.clamp(Math.atan2(yA - yB, 3.4), -0.35, 0.35);

      this.containerDummy.position.set(pc.x, pc.y, pc.z);
      this.containerDummy.rotation.order = 'YXZ';
      this.containerDummy.rotation.set(pc.pitch, pc.heading, 0);
      this.containerDummy.scale.set(1, 1, 1);
      this.containerDummy.updateMatrix();
      for (let m = 0; m < pc.meshes.length; m++) {
        pc.meshes[m].setMatrixAt(pc.indices[m], this.containerDummy.matrix);
        dirtyMeshes.add(pc.meshes[m]);
      }

      if (pc.y <= floorY + 0.02 && Math.hypot(pc.vx, pc.vz) < 0.08 && Math.abs(pc.yawVel) < 0.05) {
        pc.vx = pc.vy = pc.vz = pc.yawVel = 0;
        pc.awake = false;
      }
    }
  }

  for (const m of dirtyMeshes) {
    m.instanceMatrix.needsUpdate = true;
  }
}
