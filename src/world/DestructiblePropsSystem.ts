import * as THREE from 'three';
import type { ChunkManager } from './ChunkManager';
import type { OSMRoad, WorldChunkData, WorldManifest } from '../types';
import { createRoadDirectionSignTexture } from './Textures';
import type { DynamicContainer, DynamicBusStop } from './ChunkBuilder';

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

      // 2. Integrate weighty 3D ballistic motion, building-wall bounce, tumbling rotation & ground friction
      c.vy -= 22.0 * clampedDt;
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

      // 2. Integrate collapsed steel shelter & totem tumbling physics
      st.vy -= 22.0 * clampedDt;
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
