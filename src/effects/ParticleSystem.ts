import * as THREE from 'three';
import type { ElevationService } from '../world/ElevationService';

/**
 * Pooled GPU-friendly visual effects: drift/impact smoke, ballistic collision sparks (+flash light)
 * and tempered-glass shards from shattered bus shelters.
 */
export class ParticleSystem {
  private smokePool: { mesh: THREE.Mesh; life: number; vx: number; vy: number; vz: number }[] = [];
  private sparkPool: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    life: number;
    maxLife: number;
    vx: number;
    vy: number;
    vz: number;
  }[] = [];
  private glassShardPool: {
    mesh: THREE.Mesh;
    mat: THREE.MeshPhysicalMaterial;
    life: number;
    maxLife: number;
    vx: number;
    vy: number;
    vz: number;
    rvx: number;
    rvy: number;
    rvz: number;
  }[] = [];
  private sparkFlashLight!: THREE.PointLight;
  private sparkFlashLife = 0;

  constructor(private scene: THREE.Scene) {
    this.setupSmokePool();
    this.setupSparkPool();
    this.setupGlassShardPool();
  }

  private setupSmokePool() {
    const geo = new THREE.SphereGeometry(0.45, 6, 6);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#e2e8f0',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.smokePool.push({ mesh, life: 0, vx: 0, vy: 0, vz: 0 });
    }
  }

  public spawnSmoke(x: number, y: number, z: number) {
    const p = this.smokePool.find((s) => s.life <= 0);
    if (!p) return;
    p.life = 0.65;
    p.mesh.visible = true;
    p.mesh.position.set(x, y + 0.2, z);
    p.mesh.scale.setScalar(0.6);
    p.vx = (Math.random() - 0.5) * 1.2;
    p.vy = 1.2 + Math.random() * 0.9;
    p.vz = (Math.random() - 0.5) * 1.2;
  }

  private setupSparkPool() {
    const geo = new THREE.BoxGeometry(0.035, 0.035, 0.34);
    for (let i = 0; i < 96; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparkPool.push({ mesh, mat, life: 0, maxLife: 0.4, vx: 0, vy: 0, vz: 0 });
    }
    this.sparkFlashLight = new THREE.PointLight('#ffaa33', 0, 12, 1.8);
    this.scene.add(this.sparkFlashLight);
  }

  public spawnCollisionSparks(
    point: THREE.Vector3,
    normal: THREE.Vector3,
    intensity: number,
    countOverride?: number,
    trailVelX = 0,
    trailVelZ = 0
  ) {
    const count = countOverride ?? Math.round(10 + intensity * 18);
    this.sparkFlashLight.position.copy(point);
    this.sparkFlashLight.intensity = 14 * intensity;
    this.sparkFlashLife = 0.14;

    let spawned = 0;
    for (const s of this.sparkPool) {
      if (s.life > 0) continue;
      const maxLife = 0.22 + Math.random() * 0.32;
      s.life = maxLife;
      s.maxLife = maxLife;
      s.mesh.visible = true;
      s.mesh.position.set(
        point.x + (Math.random() - 0.5) * 0.24,
        point.y + (Math.random() - 0.5) * 0.22,
        point.z + (Math.random() - 0.5) * 0.24
      );
      const speed = (5.0 + Math.random() * 8.5) * (0.6 + intensity * 0.7);
      s.vx = (normal.x + (Math.random() - 0.5) * 1.1) * speed - trailVelX * 0.45;
      s.vy = (0.35 + Math.random() * 0.95) * speed * 0.6;
      s.vz = (normal.z + (Math.random() - 0.5) * 1.1) * speed - trailVelZ * 0.45;
      s.mat.color.setHex(Math.random() > 0.35 ? 0xfef08a : 0xff7b00);
      s.mat.opacity = 1;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private setupGlassShardPool() {
    // Crisp flat triangular tempered-glass shard geometry
    const geo = new THREE.ConeGeometry(0.11, 0.018, 3);
    for (let i = 0; i < 140; i++) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: i % 3 === 0 ? '#ffffff' : '#c8eeff',
        emissive: new THREE.Color('#bae6fd'),
        emissiveIntensity: 0.28,
        transparent: true,
        opacity: 0.82,
        roughness: 0.05,
        metalness: 0.15,
        clearcoat: 1.0,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.glassShardPool.push({
        mesh,
        mat,
        life: 0,
        maxLife: 2.2,
        vx: 0,
        vy: 0,
        vz: 0,
        rvx: 0,
        rvy: 0,
        rvz: 0,
      });
    }
  }

  public spawnGlassShards(
    stopPos: THREE.Vector3,
    stopRotY: number,
    carVelX: number,
    carVelZ: number,
    intensity: number
  ) {
    const cosR = Math.cos(stopRotY);
    const sinR = Math.sin(stopRotY);
    const targetCount = Math.min(95, Math.round(52 + intensity * 34));
    let spawned = 0;

    for (const sh of this.glassShardPool) {
      if (sh.life > 0) continue;
      const maxLife = 1.6 + Math.random() * 1.1;
      sh.life = maxLife;
      sh.maxLife = maxLife;
      sh.mesh.visible = true;

      // Distribute shards across the 3 rear glass panes (lz = -0.62) and 2 side windscreens (lx = +-1.60)
      let lx: number;
      let lz: number;
      if (Math.random() < 0.64) {
        lx = (Math.random() - 0.5) * 3.1;
        lz = -0.62 + (Math.random() - 0.5) * 0.08;
      } else {
        lx = Math.random() < 0.5 ? -1.60 : 1.60;
        lz = -0.58 + Math.random() * 1.0;
      }
      const ly = 0.22 + Math.random() * 2.18;

      const wx = stopPos.x + lx * cosR + lz * sinR;
      const wz = stopPos.z - lx * sinR + lz * cosR;
      sh.mesh.position.set(wx, stopPos.y + ly, wz);
      sh.mesh.rotation.set(
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2
      );
      const sc = 0.55 + Math.random() * 1.35;
      sh.mesh.scale.set(sc, 1, sc * (0.65 + Math.random() * 0.8));

      const burst = (1.8 + Math.random() * 4.8) * (0.65 + intensity * 0.45);
      const ang = Math.random() * Math.PI * 2;
      sh.vx = carVelX * (0.35 + Math.random() * 0.35) + Math.cos(ang) * burst;
      sh.vy = 0.8 + Math.random() * 3.6;
      sh.vz = carVelZ * (0.35 + Math.random() * 0.35) + Math.sin(ang) * burst;

      sh.rvx = (Math.random() - 0.5) * 22;
      sh.rvy = (Math.random() - 0.5) * 22;
      sh.rvz = (Math.random() - 0.5) * 22;
      sh.mat.opacity = 0.86;

      spawned++;
      if (spawned >= targetCount) break;
    }
  }

  public update(dt: number, elevation: ElevationService) {
    for (const p of this.smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.addScalar(dt * 1.8);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (p.life / 0.65) * 0.42;
    }

    // Update glowing 3D collision sparks (ballistic arcs + ground bounce + orange fade!)
    if (this.sparkFlashLife > 0) {
      this.sparkFlashLife = Math.max(0, this.sparkFlashLife - dt);
      this.sparkFlashLight.intensity = (this.sparkFlashLife / 0.14) * 14;
    }
    for (const s of this.sparkPool) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      s.vy -= 18.0 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      const groundY = elevation.getHeight(s.mesh.position.x, s.mesh.position.z) + 0.52;
      if (s.mesh.position.y < groundY) {
        s.mesh.position.y = groundY;
        s.vy = Math.abs(s.vy) * 0.42;
        s.vx *= 0.72;
        s.vz *= 0.72;
      }
      // Orient spark streak along its travel vector
      s.mesh.lookAt(
        s.mesh.position.x + s.vx,
        s.mesh.position.y + s.vy,
        s.mesh.position.z + s.vz
      );
      const frac = s.life / s.maxLife;
      s.mat.opacity = frac;
      s.mesh.scale.set(1, 1, 0.5 + frac * 0.9);
    }

    // Update glittering 3D shattered glass shards from broken bus shelters
    for (const sh of this.glassShardPool) {
      if (sh.life <= 0) continue;
      sh.life -= dt;
      if (sh.life <= 0) {
        sh.mesh.visible = false;
        continue;
      }
      sh.vy -= 19.5 * dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y += sh.vy * dt;
      sh.mesh.position.z += sh.vz * dt;
      sh.mesh.rotation.x += sh.rvx * dt;
      sh.mesh.rotation.y += sh.rvy * dt;
      sh.mesh.rotation.z += sh.rvz * dt;

      const groundY = elevation.getHeight(sh.mesh.position.x, sh.mesh.position.z) + 0.54;
      if (sh.mesh.position.y <= groundY) {
        sh.mesh.position.y = groundY;
        if (sh.vy < -1.1) {
          sh.vy = -sh.vy * 0.34;
        } else {
          sh.vy = 0;
          sh.mesh.rotation.x = THREE.MathUtils.lerp(sh.mesh.rotation.x, 0, Math.min(1, dt * 10));
          sh.mesh.rotation.z = THREE.MathUtils.lerp(sh.mesh.rotation.z, 0, Math.min(1, dt * 10));
        }
        const damp = Math.exp(-8.5 * dt);
        sh.vx *= damp;
        sh.vz *= damp;
        sh.rvx *= damp;
        sh.rvy *= damp;
        sh.rvz *= damp;
      }
      if (sh.life < 0.45) {
        sh.mat.opacity = (sh.life / 0.45) * 0.85;
      }
    }
  }
}
