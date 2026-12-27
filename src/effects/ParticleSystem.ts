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
  private leafPool: {
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    life: number;
    maxLife: number;
    vx: number;
    vy: number;
    vz: number;
    phase: number;
    rvx: number;
    rvy: number;
    rvz: number;
  }[] = [];
  private woodPool: {
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    life: number;
    maxLife: number;
    vx: number;
    vy: number;
    vz: number;
    rvx: number;
    rvy: number;
    rvz: number;
  }[] = [];
  private debrisPool: {
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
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
    this.setupLeafPool();
    this.setupWoodPool();
    this.setupDebrisPool();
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

  private setupLeafPool() {
    const geo = new THREE.PlaneGeometry(0.18, 0.11);
    const leafColors = ['#2e7d32', '#388e3c', '#43a047', '#66bb6a', '#558b2f'];
    for (let i = 0; i < 120; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: leafColors[i % leafColors.length],
        roughness: 0.78,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.leafPool.push({
        mesh,
        mat,
        life: 0,
        maxLife: 2.8,
        vx: 0,
        vy: 0,
        vz: 0,
        phase: Math.random() * Math.PI * 2,
        rvx: 0,
        rvy: 0,
        rvz: 0,
      });
    }
  }

  public spawnLeafBurst(canopyPos: THREE.Vector3, intensity: number, isPalm: boolean) {
    const targetCount = Math.min(44, Math.round(18 + intensity * 22));
    let spawned = 0;
    for (const lf of this.leafPool) {
      if (lf.life > 0) continue;
      const maxLife = 2.0 + Math.random() * 1.4;
      lf.life = maxLife;
      lf.maxLife = maxLife;
      lf.mesh.visible = true;

      const spreadR = isPalm ? 1.8 : 2.1;
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * spreadR;
      lf.mesh.position.set(
        canopyPos.x + Math.cos(ang) * r,
        canopyPos.y + (Math.random() - 0.5) * (isPalm ? 0.9 : 1.7),
        canopyPos.z + Math.sin(ang) * r
      );
      lf.mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      const sc = isPalm ? 1.35 + Math.random() * 0.7 : 0.8 + Math.random() * 0.7;
      lf.mesh.scale.set(sc, sc * (isPalm ? 0.55 : 1.0), 1);

      const burst = 1.2 + Math.random() * 2.6 * Math.min(1.3, intensity);
      lf.vx = Math.cos(ang) * burst;
      lf.vy = -0.3 + Math.random() * 1.6;
      lf.vz = Math.sin(ang) * burst;
      lf.rvx = (Math.random() - 0.5) * 8;
      lf.rvy = (Math.random() - 0.5) * 8;
      lf.rvz = (Math.random() - 0.5) * 8;
      lf.mat.opacity = 0.95;

      spawned++;
      if (spawned >= targetCount) break;
    }
  }

  private setupWoodPool() {
    const geo = new THREE.BoxGeometry(0.46, 0.055, 0.11);
    for (let i = 0; i < 84; i++) {
      const isIron = i % 7 === 0;
      const mat = new THREE.MeshStandardMaterial({
        color: isIron ? '#1e242b' : i % 2 === 0 ? '#8c5832' : '#734525',
        roughness: isIron ? 0.52 : 0.84,
        metalness: isIron ? 0.6 : 0.0,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.woodPool.push({
        mesh,
        mat,
        life: 0,
        maxLife: 2.4,
        vx: 0,
        vy: 0,
        vz: 0,
        rvx: 0,
        rvy: 0,
        rvz: 0,
      });
    }
  }

  public spawnWoodSplinters(
    benchPos: THREE.Vector3,
    rotY: number,
    carVelX: number,
    carVelZ: number,
    intensity: number
  ) {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const targetCount = Math.min(24, Math.round(14 + intensity * 8));
    let spawned = 0;

    for (const w of this.woodPool) {
      if (w.life > 0) continue;
      const maxLife = 1.9 + Math.random() * 0.9;
      w.life = maxLife;
      w.maxLife = maxLife;
      w.mesh.visible = true;

      const lx = (Math.random() - 0.5) * 1.6;
      const lz = (Math.random() - 0.5) * 0.4;
      w.mesh.position.set(
        benchPos.x + lx * cosR + lz * sinR,
        benchPos.y + Math.random() * 0.45,
        benchPos.z - lx * sinR + lz * cosR
      );
      w.mesh.rotation.set(
        Math.random() * Math.PI,
        rotY + (Math.random() - 0.5) * 0.8,
        Math.random() * Math.PI
      );
      w.mesh.scale.set(0.6 + Math.random() * 0.75, 0.8 + Math.random() * 0.4, 0.7 + Math.random() * 0.5);

      const ang = Math.random() * Math.PI * 2;
      const scatter = 1.6 + Math.random() * 4.2 * intensity;
      w.vx = carVelX * 0.42 + Math.cos(ang) * scatter;
      w.vy = 1.6 + Math.random() * 4.4 * Math.min(1.3, intensity);
      w.vz = carVelZ * 0.42 + Math.sin(ang) * scatter;
      w.rvx = (Math.random() - 0.5) * 16;
      w.rvy = (Math.random() - 0.5) * 16;
      w.rvz = (Math.random() - 0.5) * 16;
      w.mat.opacity = 1;

      spawned++;
      if (spawned >= targetCount) break;
    }
  }

  private setupDebrisPool() {
    const geo = new THREE.BoxGeometry(0.24, 0.06, 0.16);
    const colors = ['#1e293b', '#94a3b8', '#475569', '#dc2626', '#1d4ed8', '#e2e8f0'];
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.35,
        metalness: i % 3 === 1 ? 0.8 : 0.45,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.debrisPool.push({
        mesh,
        mat,
        life: 0,
        maxLife: 2.0,
        vx: 0,
        vy: 0,
        vz: 0,
        rvx: 0,
        rvy: 0,
        rvz: 0,
      });
    }
  }

  public spawnCarDebrisAndGlass(
    hitPos: THREE.Vector3,
    carVelX: number,
    carVelZ: number,
    intensity: number,
    carColorHex = '#94a3b8'
  ) {
    // 1. Burst flying car window glass shards from the parked car cabin
    const glassCount = Math.min(48, Math.round(22 + intensity * 24));
    let gSpawned = 0;
    for (const sh of this.glassShardPool) {
      if (sh.life > 0) continue;
      const maxLife = 1.4 + Math.random() * 0.9;
      sh.life = maxLife;
      sh.maxLife = maxLife;
      sh.mesh.visible = true;
      sh.mesh.position.set(
        hitPos.x + (Math.random() - 0.5) * 1.1,
        hitPos.y + 0.55 + Math.random() * 0.55,
        hitPos.z + (Math.random() - 0.5) * 1.1
      );
      sh.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const sc = 0.5 + Math.random() * 1.05;
      sh.mesh.scale.set(sc, 1, sc * 0.8);
      const ang = Math.random() * Math.PI * 2;
      const burst = (1.8 + Math.random() * 4.5) * (0.6 + intensity * 0.5);
      sh.vx = carVelX * 0.35 + Math.cos(ang) * burst;
      sh.vy = 1.2 + Math.random() * 3.8;
      sh.vz = carVelZ * 0.35 + Math.sin(ang) * burst;
      sh.rvx = (Math.random() - 0.5) * 20;
      sh.rvy = (Math.random() - 0.5) * 20;
      sh.rvz = (Math.random() - 0.5) * 20;
      sh.mat.opacity = 0.86;
      gSpawned++;
      if (gSpawned >= glassCount) break;
    }

    // 2. Burst flying body-color panels (matched to the parked car's paint!) + metallic scrap ("ferralla")
    const partCount = Math.min(22, Math.round(9 + intensity * 12));
    let dSpawned = 0;
    for (const d of this.debrisPool) {
      if (d.life > 0) continue;
      const maxLife = 1.6 + Math.random() * 0.8;
      d.life = maxLife;
      d.maxLife = maxLife;
      d.mesh.visible = true;
      const isPaint = dSpawned % 3 !== 0; // ~2/3 painted car body shards, ~1/3 dark/steel ferralla
      d.mat.color.set(isPaint ? carColorHex : dSpawned % 2 === 0 ? '#94a3b8' : '#334155');
      d.mat.metalness = isPaint ? 0.55 : 0.88;
      d.mat.roughness = isPaint ? 0.28 : 0.38;
      d.mesh.position.set(
        hitPos.x + (Math.random() - 0.5) * 1.2,
        hitPos.y + 0.3 + Math.random() * 0.5,
        hitPos.z + (Math.random() - 0.5) * 1.2
      );
      d.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      d.mesh.scale.set(0.6 + Math.random() * 0.9, 0.7 + Math.random() * 0.6, 0.6 + Math.random() * 0.9);
      const ang = Math.random() * Math.PI * 2;
      const scatter = 2.0 + Math.random() * 5.0 * intensity;
      d.vx = carVelX * 0.3 + Math.cos(ang) * scatter;
      d.vy = 1.8 + Math.random() * 4.5 * Math.min(1.3, intensity);
      d.vz = carVelZ * 0.3 + Math.sin(ang) * scatter;
      d.rvx = (Math.random() - 0.5) * 18;
      d.rvy = (Math.random() - 0.5) * 18;
      d.rvz = (Math.random() - 0.5) * 18;
      d.mat.opacity = 1;
      dSpawned++;
      if (dSpawned >= partCount) break;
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

    // Update fluttering falling leaves from shaken trees
    for (const lf of this.leafPool) {
      if (lf.life <= 0) continue;
      lf.life -= dt;
      if (lf.life <= 0) {
        lf.mesh.visible = false;
        continue;
      }
      lf.phase += dt * 5.2;
      // Gentle gravity + high air drag + sinusoidal leaf flutter!
      lf.vy = Math.max(-2.1, lf.vy - 4.2 * dt);
      lf.vx *= Math.exp(-2.4 * dt);
      lf.vz *= Math.exp(-2.4 * dt);
      lf.mesh.position.x += (lf.vx + Math.sin(lf.phase) * 0.85) * dt;
      lf.mesh.position.y += lf.vy * dt;
      lf.mesh.position.z += (lf.vz + Math.cos(lf.phase * 0.8) * 0.85) * dt;
      lf.mesh.rotation.x += lf.rvx * dt;
      lf.mesh.rotation.y += lf.rvy * dt;
      lf.mesh.rotation.z += lf.rvz * dt;

      const groundY = elevation.getHeight(lf.mesh.position.x, lf.mesh.position.z) + 0.52;
      if (lf.mesh.position.y <= groundY) {
        lf.mesh.position.y = groundY;
        lf.vy = 0;
        lf.vx = 0;
        lf.vz = 0;
        lf.rvx = lf.rvy = lf.rvz = 0;
      }
      if (lf.life < 0.55) {
        lf.mat.opacity = (lf.life / 0.55) * 0.95;
      }
    }

    // Update flying wooden planks & iron splinters from broken benches
    for (const w of this.woodPool) {
      if (w.life <= 0) continue;
      w.life -= dt;
      if (w.life <= 0) {
        w.mesh.visible = false;
        continue;
      }
      w.vy -= 20.0 * dt;
      w.mesh.position.x += w.vx * dt;
      w.mesh.position.y += w.vy * dt;
      w.mesh.position.z += w.vz * dt;
      w.mesh.rotation.x += w.rvx * dt;
      w.mesh.rotation.y += w.rvy * dt;
      w.mesh.rotation.z += w.rvz * dt;

      const groundY = elevation.getHeight(w.mesh.position.x, w.mesh.position.z) + 0.52;
      if (w.mesh.position.y <= groundY) {
        w.mesh.position.y = groundY;
        if (w.vy < -1.2) {
          w.vy = -w.vy * 0.28;
        } else {
          w.vy = 0;
          w.mesh.rotation.x = THREE.MathUtils.lerp(w.mesh.rotation.x, 0, Math.min(1, dt * 10));
          w.mesh.rotation.z = THREE.MathUtils.lerp(w.mesh.rotation.z, 0, Math.min(1, dt * 10));
        }
        const damp = Math.exp(-7.5 * dt);
        w.vx *= damp;
        w.vz *= damp;
        w.rvx *= damp;
        w.rvy *= damp;
        w.rvz *= damp;
      }
      if (w.life < 0.45) {
        w.mat.opacity = w.life / 0.45;
      }
    }

    // Update flying car debris pieces from parked car collisions
    for (const d of this.debrisPool) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }
      d.vy -= 21.0 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rvx * dt;
      d.mesh.rotation.y += d.rvy * dt;
      d.mesh.rotation.z += d.rvz * dt;

      const groundY = elevation.getHeight(d.mesh.position.x, d.mesh.position.z) + 0.52;
      if (d.mesh.position.y <= groundY) {
        d.mesh.position.y = groundY;
        if (d.vy < -1.2) {
          d.vy = -d.vy * 0.32;
        } else {
          d.vy = 0;
          d.mesh.rotation.x = THREE.MathUtils.lerp(d.mesh.rotation.x, 0, Math.min(1, dt * 10));
          d.mesh.rotation.z = THREE.MathUtils.lerp(d.mesh.rotation.z, 0, Math.min(1, dt * 10));
        }
        const damp = Math.exp(-7.5 * dt);
        d.vx *= damp;
        d.vz *= damp;
        d.rvx *= damp;
        d.rvy *= damp;
        d.rvz *= damp;
      }
      if (d.life < 0.45) {
        d.mat.opacity = d.life / 0.45;
      }
    }
  }
}
