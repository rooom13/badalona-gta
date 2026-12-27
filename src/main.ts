import * as THREE from 'three';
import './style.css';
import type {
  BadalonaElevationData,
  CameraMode,
  TeleportLocation,
  TimeOfDay,
  WorldManifest,
} from './types';
import { ElevationService } from './world/ElevationService';
import { ChunkManager } from './world/ChunkManager';
import { Google3DTilesLayer } from './world/Google3DTilesLayer';
import { Vehicle } from './entities/Vehicle';
import { Player } from './entities/Player';
import { Drone } from './entities/Drone';
import { TrafficSystem } from './entities/TrafficSystem';
import { SoundEngine } from './audio/SoundEngine';
import { HUD } from './ui/HUD';
import { MobileControls } from './ui/MobileControls';

// 10 verified metropolitan landmarks across Badalona, Santa Coloma, Sant Adrià & Montgat
// (Origin: 41.44425, 2.23350 — exact user bbox 41.4139..41.4746, 2.1873..2.2797)
const TELEPORT_SPOTS: Record<string, TeleportLocation> = {
  marti_pujol_dalt: {
    id: 'marti_pujol_dalt',
    label: "Pompeu Fabra · Av. Martí Pujol (hacia el mar)",
    x: 1083.8,
    z: -439.2,
    heading: -2.523,
  },
  badalona_centre: {
    id: 'badalona_centre',
    label: 'Badalona Centre · Plaça de la Vila / Rambla',
    x: 1176.6,
    z: -635.6,
    heading: -0.75,
  },
  pont_petroli: {
    id: 'pont_petroli',
    label: 'Pont del Petroli & Platja (Badalona)',
    x: 1030.0,
    z: 270.0,
    heading: -2.4,
  },
  port_badalona: {
    id: 'port_badalona',
    label: 'Port de Badalona (Marina)',
    x: 687.6,
    z: 1099.8,
    heading: 0.65,
  },
  olimpic_c31: {
    id: 'olimpic_c31',
    label: 'Palau Olímpic / C-31 Gorg',
    x: -113.5,
    z: 204.8,
    heading: -0.6,
  },
  ca_larnus_b20: {
    id: 'ca_larnus_b20',
    label: "Parc de Ca l'Arnús / Dalt la Vila",
    x: 1662.2,
    z: -1354.8,
    heading: 2.5,
  },
  tres_xemeneies: {
    id: 'tres_xemeneies',
    label: 'Les Tres Xemeneies (Sant Adrià)',
    x: 20.0,
    z: 1840.0,
    heading: -1.1,
  },
  sant_adria_besos: {
    id: 'sant_adria_besos',
    label: 'Sant Adrià · Pont del Riu Besòs',
    x: -1268.4,
    z: 1519.5,
    heading: -0.9,
  },
  santa_coloma_centre: {
    id: 'santa_coloma_centre',
    label: 'Santa Coloma de Gramenet · Centre',
    x: -2107.0,
    z: -826.0,
    heading: 1.2,
  },
  can_zam_b20: {
    id: 'can_zam_b20',
    label: 'Parc de Can Zam / B-20 Ronda de Dalt',
    x: -2995.7,
    z: -1308.0,
    heading: -1.4,
  },
  montgat_tunel: {
    id: 'montgat_tunel',
    label: 'Estació & Túnel de Montgat · N-II',
    x: 3221.8,
    z: -2085.0,
    heading: 2.3,
  },
};

class BadalonaGame {
  private canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  private loadingScreen = document.getElementById('loading-screen')!;
  private loadingStatus = document.getElementById('loading-status')!;
  private loadingBar = document.getElementById('loading-bar')!;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;

  private elevation!: ElevationService;
  private chunks!: ChunkManager;
  private google3D!: Google3DTilesLayer;

  private vehicles: Vehicle[] = [];
  private activeVehicle: Vehicle | null = null;
  private primaryCar!: Vehicle;
  private moto!: Vehicle;
  private player = new Player();
  private drone = new Drone();
  private inVehicle = true;
  private inDrone = false;
  private droneYaw = 0;
  private dronePitch = -0.22;
  private traffic!: TrafficSystem;

  private sound = new SoundEngine();
  private hud = new HUD();
  private mobile!: MobileControls;

  private keys = new Set<string>();
  private lastWTapTime = 0;
  private carTurboActive = false;
  private cameraMode: CameraMode = 'chase';
  private timeOfDay: TimeOfDay = 'day';
  private orbitYawOffset = 0;
  private orbitPitch = 0.24;
  private orbitDist = 7.4;
  private isDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private currentCamPos = new THREE.Vector3();
  private currentCamLook = new THREE.Vector3();
  private prevCamTarget = new THREE.Vector3();
  private hasPrevCamTarget = false;
  private cameraShake = 0;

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
  private smokeTimer = 0;
  private clock = new THREE.Clock();
  private smoothFps = 60;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.3,
      2800
    );

    this.setupLighting();
    this.setupSmokePool();
    this.setupSparkPool();
    this.setupGlassShardPool();
    this.mobile = new MobileControls({
      onShiftDown: () => {
        if (this.inVehicle && !this.inDrone && this.activeVehicle) this.activeVehicle.shiftDown();
      },
      onShiftUp: () => {
        if (this.inVehicle && !this.inDrone && this.activeVehicle) this.activeVehicle.shiftUp();
      },
      onToggleSport: () => {
        if (this.inVehicle && !this.inDrone && this.activeVehicle) {
          const sport = this.activeVehicle.toggleSportMode();
          if (!sport) this.carTurboActive = false;
        }
      },
      onToggleEnterExit: () => {
        if (!this.inDrone) this.toggleEnterExitVehicle();
      },
      onResetUpright: () => {
        if (this.inVehicle && !this.inDrone && this.activeVehicle) {
          this.activeVehicle.resetUpright(this.elevation);
        }
      },
      onCycleCamera: () => this.cycleCamera(),
      onUnlockAudio: () => this.sound.unlock(),
    });
    this.setupEvents();
    this.bootstrap();
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight('#bfe4ff', '#6b655c', 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff6e5', 2.25);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 120;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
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

  private spawnSmoke(x: number, y: number, z: number) {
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

  private spawnCollisionSparks(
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

  private spawnGlassShards(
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

  private updateProgress(pct: number, text: string) {
    this.loadingBar.style.width = `${pct}%`;
    this.loadingStatus.textContent = text;
  }

  private async bootstrap() {
    try {
      this.updateProgress(18, 'Cargando manifiesto metropolitano (52 km²) y LiDAR 2m ICGC...');
      const base = import.meta.env.BASE_URL;
      const [manRes, elevRes] = await Promise.all([
        fetch(`${base}data/world-manifest.json`),
        fetch(`${base}data/world-elevation.json`),
      ]);
      const [manifest, elevData]: [WorldManifest, BadalonaElevationData] = await Promise.all([
        manRes.json(),
        elevRes.json(),
      ]);

      this.updateProgress(45, 'Inicializando relieve LiDAR 2m ICGC y streaming de chunks...');
      this.elevation = new ElevationService(elevData);
      this.chunks = new ChunkManager(manifest, this.elevation);
      this.scene.add(this.chunks.root);
      this.google3D = new Google3DTilesLayer(manifest.origin);
      this.scene.add(this.google3D.group);

      const spawn = TELEPORT_SPOTS.marti_pujol_dalt;
      this.updateProgress(72, "Cargando Av. d'en Martí Pujol y fachadas 3D...");
      await this.chunks.preloadAround(spawn.x, spawn.z);

      this.updateProgress(90, 'Desplegando vehículos, tráfico y modo GTA...');
      this.spawnEntities();

      this.hud.init(manifest, this.elevation);
      this.applyTimeOfDay('day');

      this.updateProgress(100, '¡Barcelonès Nord & Badalona 3D listos!');
      setTimeout(() => {
        this.loadingScreen.style.opacity = '0';
        setTimeout(() => this.loadingScreen.classList.add('hidden'), 460);
      }, 220);

      this.clock.start();
      this.loop();
    } catch (err) {
      console.error('Failed to bootstrap Badalona 3D:', err);
      this.loadingStatus.textContent = `Error cargando mapa: ${String(err)}`;
    }
  }

  private snapToNearestRoad(x: number, z: number, fallbackHeading: number) {
    const roads = this.chunks.getActiveDrivableRoads();
    let bestX = x, bestZ = z, bestH = fallbackHeading, bestD = 90;
    for (const r of roads) {
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i];
        const [bx, bz] = r.p[i + 1];
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        const d = Math.hypot(mx - x, mz - z);
        if (d < bestD) {
          bestD = d;
          bestX = mx;
          bestZ = mz;
          let segH = Math.atan2(-(bx - ax), -(bz - az));
          // Keep the road direction aligned with the requested heading (never flip 180 deg uphill!)
          let diff = segH - fallbackHeading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) > Math.PI * 0.5) segH += Math.PI;
          bestH = segH;
        }
      }
    }
    return { x: bestX, z: bestZ, heading: bestH };
  }

  private spawnEntities() {
    const startSpot = TELEPORT_SPOTS.marti_pujol_dalt;
    const snapped = this.snapToNearestRoad(startSpot.x, startSpot.z, startSpot.heading);

    const supercar = new Vehicle('supercar', '#dc2626');
    supercar.setOccupied(true);
    supercar.placeAt(snapped.x, snapped.z, snapped.heading, this.elevation);
    this.scene.add(supercar.root);
    this.primaryCar = supercar;

    // Sport Motorcycle parked right beside the Supercar on Av. Martí Pujol (press F or B / click Moto anytime!)
    const moto = new Vehicle('moto', '#0284c7');
    const rightX = Math.cos(snapped.heading) * 2.8;
    const rightZ = -Math.sin(snapped.heading) * 2.8;
    moto.placeAt(snapped.x + rightX, snapped.z + rightZ, snapped.heading, this.elevation);
    this.scene.add(moto.root);
    this.moto = moto;

    const taxi = new Vehicle('taxi');
    taxi.placeAt(snapped.x + 8, snapped.z + 4, snapped.heading, this.elevation);
    this.scene.add(taxi.root);

    const suv = new Vehicle('suv', '#0284c7');
    suv.placeAt(
      TELEPORT_SPOTS.pont_petroli.x,
      TELEPORT_SPOTS.pont_petroli.z,
      TELEPORT_SPOTS.pont_petroli.heading,
      this.elevation
    );
    this.scene.add(suv.root);

    this.vehicles.push(supercar, moto, taxi, suv);
    this.activeVehicle = supercar;
    this.inVehicle = true;

    this.scene.add(this.player.root);
    this.scene.add(this.drone.root);

    this.traffic = new TrafficSystem(this.chunks.getActiveDrivableRoads(), this.elevation, 26);
    this.scene.add(this.traffic.group);

    this.currentCamPos.set(snapped.x, supercar.position.y + 5, snapped.z + 10);
    this.currentCamLook.copy(supercar.position);
  }

  private applyTimeOfDay(mode: TimeOfDay) {
    this.timeOfDay = mode;
    this.hud.setTimeLabel(mode);
    const sunDir = new THREE.Vector3();

    if (mode === 'day') {
      const sky = new THREE.Color('#87c5eb');
      this.scene.background = sky;
      this.scene.fog = new THREE.Fog('#9fd0ec', 820, 1480);
      this.sunLight.color.set('#fff6e3');
      this.sunLight.intensity = 2.35;
      sunDir.set(0.45, 0.78, 0.42).normalize();
      this.hemiLight.color.set('#cce8ff');
      this.hemiLight.groundColor.set('#7a7064');
      this.hemiLight.intensity = 0.88;
      this.renderer.toneMappingExposure = 1.08;
      this.setNightLights(0.03, false);
      this.chunks.seaUniforms.uSkyColor.value.copy(sky);
    } else if (mode === 'sunset') {
      const sky = new THREE.Color('#e08a5b');
      this.scene.background = sky;
      this.scene.fog = new THREE.Fog('#c97a5b', 740, 1420);
      this.sunLight.color.set('#ff9d5c');
      this.sunLight.intensity = 2.0;
      sunDir.set(-0.78, 0.24, 0.56).normalize();
      this.hemiLight.color.set('#f5a676');
      this.hemiLight.groundColor.set('#3d3242');
      this.hemiLight.intensity = 0.65;
      this.renderer.toneMappingExposure = 1.02;
      this.setNightLights(0.55, true);
      this.chunks.seaUniforms.uSkyColor.value.copy(sky);
    } else {
      const sky = new THREE.Color('#091326');
      this.scene.background = sky;
      this.scene.fog = new THREE.Fog('#0c172b', 620, 1320);
      this.sunLight.color.set('#6d92c4');
      this.sunLight.intensity = 0.52;
      sunDir.set(-0.35, 0.65, -0.65).normalize();
      this.hemiLight.color.set('#22395c');
      this.hemiLight.groundColor.set('#111827');
      this.hemiLight.intensity = 0.48;
      this.renderer.toneMappingExposure = 0.96;
      this.setNightLights(1.35, true);
      this.chunks.seaUniforms.uSkyColor.value.copy(sky);
    }

    this.chunks.seaUniforms.uSunDir.value.copy(sunDir);
    (this.sunLight as unknown as { userData: { dir: THREE.Vector3 } }).userData.dir = sunDir;
  }

  private setNightLights(windowGlow: number, headlights: boolean) {
    for (const mat of this.chunks.mats.allEmissiveBuildings) {
      mat.emissiveIntensity = windowGlow;
    }
    this.chunks.mats.lampBulb.emissiveIntensity = headlights ? 2.4 : 0.1;
    for (const v of this.vehicles) {
      v.setHeadlights(headlights);
    }
  }

  private toggleDroneMode() {
    this.inDrone = !this.inDrone;
    this.hud.setDroneActive(this.inDrone);
    if (this.inDrone) {
      const srcPos = this.inVehicle && this.activeVehicle ? this.activeVehicle.position : this.player.position;
      const srcHeading = this.inVehicle && this.activeVehicle ? this.activeVehicle.heading : this.player.heading;
      this.droneYaw = srcHeading;
      this.dronePitch = -0.22;
      this.drone.launchFrom(srcPos.x, srcPos.y, srcPos.z, srcHeading);
      if (this.activeVehicle && this.activeVehicle.crashIntensity > 0) {
        const ci = this.activeVehicle.crashIntensity;
        this.sound.playCrash(ci);
        this.cameraShake = Math.min(1.0, Math.max(this.cameraShake, ci * 0.85));
        this.spawnCollisionSparks(
          this.activeVehicle.crashPoint,
          this.activeVehicle.crashNormal,
          ci
        );
        for (let k = 0; k < 3; k++) {
          this.spawnSmoke(
            this.activeVehicle.crashPoint.x + (Math.random() - 0.5) * 0.8,
            this.activeVehicle.crashPoint.y,
            this.activeVehicle.crashPoint.z + (Math.random() - 0.5) * 0.8
          );
        }
        this.activeVehicle.crashIntensity = 0;
      }

      if (this.activeVehicle && this.activeVehicle.backfireEvent !== 'none') {
        this.sound.playBackfire(
          this.activeVehicle.backfireEvent === 'double',
          this.activeVehicle.isMoto
        );
        this.activeVehicle.backfireEvent = 'none';
      }

      this.sound.updateVehicle(false, 0, 0, false);
    } else {
      this.drone.root.visible = false;
      this.orbitYawOffset = 0;
    }
  }

  private toggleEnterExitVehicle() {
    if (this.inDrone) return;
    if (this.inVehicle && this.activeVehicle) {
      const v = this.activeVehicle;
      v.setOccupied(false);
      v.speed *= 0.2;
      const sideOffset = v.isMoto ? 1.25 : 2.2;
      const sideX = -Math.cos(v.heading) * sideOffset;
      const sideZ = Math.sin(v.heading) * sideOffset;
      const safe = this.chunks.collider.resolveCircle(
        v.position.x + sideX,
        v.position.z + sideZ,
        0.55
      );
      this.player.spawnAt(
        safe.x,
        safe.z,
        v.heading,
        this.elevation,
        (wx, wz, refY) => this.chunks.sampleDriveHeight(wx, wz, refY)
      );
      this.inVehicle = false;
      this.orbitDist = 4.6;
      this.orbitYawOffset = 0;
    } else {
      const nearest = this.findNearbyVehicle();
      if (nearest) {
        for (const v of this.vehicles) v.setOccupied(v === nearest);
        this.activeVehicle = nearest;
        this.inVehicle = true;
        this.player.root.visible = false;
        this.orbitDist = nearest.isMoto ? 5.4 : 7.4;
        this.orbitYawOffset = 0;
      }
    }
  }

  /**
   * Instant switch / summon between the Sport Motorcycle (Badalona Moto 1000RR) and the GT Supercar
   * via the top-right '🏍️ Moto' button or 'B' key!
   */
  private toggleMoto() {
    if (this.inDrone) {
      this.inDrone = false;
      this.drone.root.visible = false;
      this.hud.setDroneActive(false);
    }

    const curPos =
      this.inVehicle && this.activeVehicle
        ? this.activeVehicle.position.clone()
        : this.player.position.clone();
    const curHeading =
      this.inVehicle && this.activeVehicle ? this.activeVehicle.heading : this.player.heading;

    const switchingToCar = Boolean(this.inVehicle && this.activeVehicle?.isMoto);
    const targetVehicle = switchingToCar ? this.primaryCar : this.moto;

    // Park the previous vehicle cleanly 2.6m to the side so they don't overlap!
    if (this.inVehicle && this.activeVehicle && this.activeVehicle !== targetVehicle) {
      const prev = this.activeVehicle;
      prev.setOccupied(false);
      prev.velX = 0;
      prev.velZ = 0;
      prev.speed = 0;
      const parkSide = switchingToCar ? -2.4 : 2.6;
      const px = curPos.x + Math.cos(curHeading) * parkSide;
      const pz = curPos.z - Math.sin(curHeading) * parkSide;
      const safePark = this.chunks.collider.resolveCircle(px, pz, prev.isMoto ? 0.55 : 1.05);
      prev.placeAt(safePark.x, safePark.z, curHeading, this.elevation);
    }

    for (const v of this.vehicles) v.setOccupied(v === targetVehicle);

    // If the target vehicle is farther than 8m away, summon it right under the player facing forward!
    const distSq =
      (targetVehicle.position.x - curPos.x) ** 2 + (targetVehicle.position.z - curPos.z) ** 2;
    if (distSq > 8 * 8 || !this.inVehicle) {
      const safeRide = this.chunks.collider.resolveCircle(
        curPos.x,
        curPos.z,
        targetVehicle.isMoto ? 0.55 : 1.05
      );
      targetVehicle.placeAt(safeRide.x, safeRide.z, curHeading, this.elevation);
    }

    this.activeVehicle = targetVehicle;
    this.inVehicle = true;
    this.player.root.visible = false;
    this.carTurboActive = false;
    this.orbitDist = targetVehicle.isMoto ? 5.4 : 7.4;
    this.orbitYawOffset = 0;
  }

  private findNearbyVehicle(): Vehicle | null {
    if (this.inVehicle) return null;
    let best: Vehicle | null = null;
    let bestDistSq = 5.8 * 5.8;
    for (const v of this.vehicles) {
      const dSq =
        (v.position.x - this.player.position.x) ** 2 +
        (v.position.z - this.player.position.z) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = v;
      }
    }
    return best;
  }

  private async teleportTo(spotId: string) {
    const spot = TELEPORT_SPOTS[spotId];
    if (!spot) return;

    await this.chunks.preloadAround(spot.x, spot.z);
    const snapped = this.snapToNearestRoad(spot.x, spot.z, spot.heading);

    if (this.inDrone) {
      const y = this.elevation.getHeight(snapped.x, snapped.z);
      this.drone.launchFrom(snapped.x, y + 18, snapped.z, snapped.heading);
      this.droneYaw = snapped.heading;
      this.currentCamPos.set(snapped.x, y + 26, snapped.z + 12);
    } else if (this.inVehicle && this.activeVehicle) {
      this.activeVehicle.placeAt(snapped.x, snapped.z, snapped.heading, this.elevation);
      this.currentCamPos.set(snapped.x, this.activeVehicle.position.y + 6, snapped.z + 10);
    } else {
      this.player.spawnAt(
        snapped.x,
        snapped.z,
        snapped.heading,
        this.elevation,
        (wx, wz, refY) => this.chunks.sampleDriveHeight(wx, wz, refY)
      );
      this.currentCamPos.set(snapped.x, this.player.position.y + 4, snapped.z + 6);
    }
    this.orbitYawOffset = 0;
  }

  private cycleTime() {
    const order: TimeOfDay[] = ['day', 'sunset', 'night'];
    const next = order[(order.indexOf(this.timeOfDay) + 1) % order.length];
    this.applyTimeOfDay(next);
  }

  private cycleCamera() {
    const order: CameraMode[] = ['chase', 'cockpit', 'eagle'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.hud.setCameraLabel(this.cameraMode);
  }

  private setupEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      this.sound.unlock();
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        if (code === 'KeyW' || code === 'ArrowUp') {
          const now = performance.now();
          if (now - this.lastWTapTime < 340) {
            this.carTurboActive = true;
          }
          this.lastWTapTime = now;
        }
        if (code === 'KeyV') this.toggleDroneMode();
        if (code === 'KeyB') this.toggleMoto();
        if (code === 'KeyR' && this.inVehicle && !this.inDrone && this.activeVehicle) {
          this.activeVehicle.resetUpright(this.elevation);
        }
        if (code === 'KeyG' && this.inVehicle && !this.inDrone && this.activeVehicle) {
          this.activeVehicle.setAutoTransmission(!this.activeVehicle.autoTransmission);
        }
        if (code === 'KeyX' && this.inVehicle && !this.inDrone && this.activeVehicle) {
          const sport = this.activeVehicle.toggleSportMode();
          if (!sport) this.carTurboActive = false;
        }
        if (code === 'KeyQ' && this.inVehicle && !this.inDrone && this.activeVehicle) {
          this.activeVehicle.shiftDown();
        }
        if (code === 'KeyE' && this.inVehicle && !this.inDrone && this.activeVehicle) {
          this.activeVehicle.shiftUp();
        }
        if (code === 'KeyF' || (code === 'KeyE' && !this.inVehicle)) {
          if (!this.inDrone) this.toggleEnterExitVehicle();
        }
        if (code === 'KeyC') this.cycleCamera();
        if (code === 'KeyT') this.cycleTime();
        if (code === 'KeyK') this.sound.playHorn(Boolean(this.activeVehicle?.isMoto));
        if (code === 'KeyL' && this.activeVehicle) {
          this.activeVehicle.setHeadlights(!this.activeVehicle.headlightsOn);
        }
        if (code === 'KeyM') {
          this.sound.setMuted(!this.sound.muted);
          this.hud.setAudioMuted(this.sound.muted);
        }
        if (code === 'KeyH') {
          document.getElementById('help-modal')!.classList.toggle('hidden');
        }
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        if (!this.keys.has('KeyW') && !this.keys.has('ArrowUp')) {
          this.carTurboActive = false;
        }
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.sound.unlock();
      this.isDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });
    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      if (this.inDrone) {
        this.droneYaw -= dx * 0.0055;
        this.dronePitch = THREE.MathUtils.clamp(this.dronePitch - dy * 0.0045, -1.35, 0.85);
      } else {
        this.orbitYawOffset -= dx * 0.0055;
        this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.0045, 0.06, 1.15);
      }
    });

    // Touch drag on canvas to rotate camera on mobile
    let camTouchId: number | null = null;
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        this.sound.unlock();
        if (camTouchId === null && e.changedTouches.length > 0) {
          const t = e.changedTouches[0];
          camTouchId = t.identifier;
          this.isDragging = true;
          this.lastMouseX = t.clientX;
          this.lastMouseY = t.clientY;
        }
      },
      { passive: true }
    );
    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (camTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === camTouchId) {
            const dx = t.clientX - this.lastMouseX;
            const dy = t.clientY - this.lastMouseY;
            this.lastMouseX = t.clientX;
            this.lastMouseY = t.clientY;
            if (this.inDrone) {
              this.droneYaw -= dx * 0.006;
              this.dronePitch = THREE.MathUtils.clamp(this.dronePitch - dy * 0.005, -1.35, 0.85);
            } else {
              this.orbitYawOffset -= dx * 0.006;
              this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.005, 0.06, 1.15);
            }
            break;
          }
        }
      },
      { passive: true }
    );
    const endCamTouch = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === camTouchId) {
          camTouchId = null;
          this.isDragging = false;
          break;
        }
      }
    };
    this.canvas.addEventListener('touchend', endCamTouch, { passive: true });
    this.canvas.addEventListener('touchcancel', endCamTouch, { passive: true });
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.inDrone) {
          this.drone.adjustSpeedScale(e.deltaY);
        } else {
          this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.008, 3.5, 48);
        }
      },
      { passive: true }
    );

    const teleportSel = document.getElementById('teleport-select') as HTMLSelectElement;
    teleportSel.addEventListener('change', () => {
      this.teleportTo(teleportSel.value);
      teleportSel.blur();
    });
    document.getElementById('btn-google3d')!.addEventListener('click', () => {
      const btn = document.getElementById('btn-google3d')!;
      if (this.google3D && this.google3D.active) {
        this.google3D.disable();
        this.chunks.setProceduralVisible(true);
        btn.textContent = '🌍 3D Real';
        btn.style.borderColor = '';
        return;
      }
      const envKey = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GOOGLE_MAPS_API_KEY;
      let key = envKey || localStorage.getItem('google_maps_api_key') || '';
      if (!key) {
        key = window.prompt('Introduce tu API Key de Google Maps Platform (Map Tiles API) para cargar Google Photorealistic 3D Tiles:')?.trim() || '';
        if (!key) return;
        localStorage.setItem('google_maps_api_key', key);
      }
      this.google3D.enable(key, this.camera, this.renderer);
      this.chunks.setProceduralVisible(false);
      btn.textContent = '🏙️ 3D Local';
      btn.style.borderColor = 'rgba(34, 197, 94, 0.9)';
    });
    document.getElementById('btn-auto-gear')!.addEventListener('click', () => {
      if (this.activeVehicle) {
        this.activeVehicle.setAutoTransmission(!this.activeVehicle.autoTransmission);
      }
    });
    document.getElementById('btn-drive-mode')!.addEventListener('click', () => {
      if (this.activeVehicle) {
        const sport = this.activeVehicle.toggleSportMode();
        if (!sport) this.carTurboActive = false;
      }
    });
    document.getElementById('btn-moto')!.addEventListener('click', () => this.toggleMoto());
    document.getElementById('btn-drone')!.addEventListener('click', () => this.toggleDroneMode());
    document.getElementById('btn-time')!.addEventListener('click', () => this.cycleTime());
    document.getElementById('btn-cam')!.addEventListener('click', () => this.cycleCamera());
    document.getElementById('btn-audio')!.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.setMuted(!this.sound.muted);
      this.hud.setAudioMuted(this.sound.muted);
    });
    document.getElementById('btn-help')!.addEventListener('click', () => {
      document.getElementById('help-modal')!.classList.remove('hidden');
    });
    document.getElementById('btn-close-help')!.addEventListener('click', () => {
      document.getElementById('help-modal')!.classList.add('hidden');
    });
  }

  private loop = () => {
    requestAnimationFrame(this.loop);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (dt > 0) {
      this.smoothFps = THREE.MathUtils.lerp(this.smoothFps, 1 / dt, 0.08);
    }

    const up = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const space = this.keys.has('Space');
    const shift = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    let focusPos: THREE.Vector3;
    let focusHeading: number;

    const m = this.mobile.state;
    this.mobile.syncMode(
      this.inVehicle,
      this.inDrone,
      Boolean(this.activeVehicle?.sportMode),
      Boolean(this.activeVehicle?.flipped)
    );

    if (this.inDrone) {
      const ascend = space || this.keys.has('KeyE') || m.throttle > 0.5;
      const descend =
        this.keys.has('KeyQ') ||
        this.keys.has('ControlLeft') ||
        this.keys.has('ControlRight') ||
        m.brake > 0.5;
      const droneFwd = THREE.MathUtils.clamp((up ? 1 : 0) - (down ? 1 : 0) + m.moveY, -1, 1);
      const droneRight = THREE.MathUtils.clamp((right ? 1 : 0) - (left ? 1 : 0) - m.steer, -1, 1);
      this.drone.update(
        dt,
        {
          forward: droneFwd,
          right: droneRight,
          up: (ascend ? 1 : 0) - (descend ? 1 : 0),
          turbo: shift || m.handbrake,
          yaw: this.droneYaw,
          pitch: this.dronePitch,
        },
        this.elevation
      );
      if (this.activeVehicle && this.activeVehicle.crashIntensity > 0) {
        const ci = this.activeVehicle.crashIntensity;
        this.sound.playCrash(ci);
        this.cameraShake = Math.min(1.0, Math.max(this.cameraShake, ci * 0.85));
        this.spawnCollisionSparks(
          this.activeVehicle.crashPoint,
          this.activeVehicle.crashNormal,
          ci
        );
        for (let k = 0; k < 3; k++) {
          this.spawnSmoke(
            this.activeVehicle.crashPoint.x + (Math.random() - 0.5) * 0.8,
            this.activeVehicle.crashPoint.y,
            this.activeVehicle.crashPoint.z + (Math.random() - 0.5) * 0.8
          );
        }
        this.activeVehicle.crashIntensity = 0;
      }

      if (this.activeVehicle && this.activeVehicle.backfireEvent !== 'none') {
        this.sound.playBackfire(
          this.activeVehicle.backfireEvent === 'double',
          this.activeVehicle.isMoto
        );
        this.activeVehicle.backfireEvent = 'none';
      }

      this.sound.updateVehicle(false, 0, 0, false);
      focusPos = this.drone.position;
      focusHeading = this.drone.yaw;
    } else if (this.inVehicle && this.activeVehicle) {
      const throttle = Math.max(up ? 1 : 0, m.throttle);
      const brake = Math.max(down ? 1 : 0, m.brake);
      const keySteer = (left ? 1 : 0) - (right ? 1 : 0);
      const steer = keySteer !== 0 ? keySteer : m.steer;

      this.activeVehicle.update(
        dt,
        {
          throttle,
          brake,
          steer,
          handbrake: space || m.handbrake,
          turbo: this.carTurboActive || m.turbo,
          wheelie: shift,
        },
        this.elevation,
        this.chunks.collider,
        (wx, wz, refY) => this.chunks.sampleDriveHeight(wx, wz, refY)
      );

      // Dynamic 3D collision physics for all Badalona recycling containers (knock them over & chain-react!)
      this.chunks.updateDynamicContainers(
        dt,
        this.activeVehicle.position,
        this.activeVehicle.velX,
        this.activeVehicle.velZ,
        (strength, hitPos, hitNormal) => {
          if (!this.activeVehicle) return;
          this.activeVehicle.applyObstacleImpact(strength, hitPos);
          this.sound.playContainerCrash(strength);
          if (strength > 0.55) {
            // High-speed accident: layer full metallic crash crunch & screech on top!
            this.sound.playCrash(Math.min(1, strength));
          }
          // Camera shake scales strongly with speed: tiny tap when slow, violent accident shake when fast!
          const shakeAmt = Math.min(1.4, strength * 0.95);
          this.cameraShake = Math.max(this.cameraShake, shakeAmt);
          const sparkCount = Math.round(3 + strength * 22);
          this.spawnCollisionSparks(hitPos, hitNormal, Math.min(1.2, strength), sparkCount);
          const smokeCount = strength > 0.7 ? 4 : 1;
          for (let k = 0; k < smokeCount; k++) {
            this.spawnSmoke(
              hitPos.x + (Math.random() - 0.5) * 1.1,
              hitPos.y + 0.2,
              hitPos.z + (Math.random() - 0.5) * 1.1
            );
          }
        },
        (wallStrength, wallPos) => {
          this.sound.playContainerCrash(wallStrength * 0.75);
          this.spawnSmoke(wallPos.x, wallPos.y, wallPos.z);
        }
      );

      // Destructible glass bus shelters (marquesinas): shatter into 3D glass shards + glass-break audio!
      this.chunks.updateDynamicBusStops(
        dt,
        this.activeVehicle.position,
        this.activeVehicle.heading,
        this.activeVehicle.velX,
        this.activeVehicle.velZ,
        (glassIntensity, stopPos, stopRotY) => {
          if (!this.activeVehicle) return;
          this.sound.playGlassShatter(glassIntensity);
          this.spawnGlassShards(
            stopPos,
            stopRotY,
            this.activeVehicle.velX,
            this.activeVehicle.velZ,
            glassIntensity
          );
        },
        (strength, hitPos, hitNormal) => {
          if (!this.activeVehicle) return;
          this.activeVehicle.applyObstacleImpact(strength * 0.72, hitPos);
          if (strength > 0.2) {
            this.sound.playCrash(Math.min(0.85, strength * 0.7));
            this.spawnCollisionSparks(
              hitPos,
              hitNormal,
              Math.min(1.0, strength),
              Math.round(4 + strength * 12)
            );
          }
          this.cameraShake = Math.max(this.cameraShake, Math.min(1.15, 0.18 + strength * 0.78));
        }
      );

      if (this.activeVehicle.drifting) {
        this.smokeTimer += dt;
        if (this.smokeTimer > 0.03) {
          this.smokeTimer = 0;
          const v = this.activeVehicle;
          if (v.isMoto) {
            // Single rear tire on the motorcycle -> single centered smoke column!
            const bx = v.position.x + Math.sin(v.heading) * 0.72;
            const bz = v.position.z + Math.cos(v.heading) * 0.72;
            this.spawnSmoke(bx, v.position.y, bz);
          } else {
            const rx = Math.cos(v.heading) * 0.85;
            const rz = -Math.sin(v.heading) * 0.85;
            const bx = v.position.x + Math.sin(v.heading) * 1.45;
            const bz = v.position.z + Math.cos(v.heading) * 1.45;
            // Dual rear tire drift smoke!
            this.spawnSmoke(bx + rx, v.position.y, bz + rz);
            this.spawnSmoke(bx - rx, v.position.y, bz - rz);
          }
        }
      }

      // Subtle speed FOV (62 deg at rest -> 74 deg at 400 km/h) to boost peripheral speed sensation without making the vehicle look far away
      const kmh = Math.abs(this.activeVehicle.speed) * 3.6;
      const maxFovRef = this.activeVehicle.isMoto ? 400 : 300;
      const maxFovAdd = this.activeVehicle.isMoto ? 12 : 10;
      const targetFov = 62 + Math.min(maxFovAdd, (kmh / maxFovRef) * maxFovAdd);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
        this.camera.updateProjectionMatrix();
      }

      if (!this.isDragging && Math.abs(this.activeVehicle.speed) > 2.5) {
        this.orbitYawOffset = THREE.MathUtils.lerp(this.orbitYawOffset, 0, Math.min(1, dt * 2.2));
      }

      if (this.activeVehicle && this.activeVehicle.crashIntensity > 0) {
        const ci = this.activeVehicle.crashIntensity;
        this.sound.playCrash(ci);
        this.cameraShake = Math.min(1.0, Math.max(this.cameraShake, ci * 0.85));
        this.spawnCollisionSparks(
          this.activeVehicle.crashPoint,
          this.activeVehicle.crashNormal,
          ci
        );
        for (let k = 0; k < 3; k++) {
          this.spawnSmoke(
            this.activeVehicle.crashPoint.x + (Math.random() - 0.5) * 0.8,
            this.activeVehicle.crashPoint.y,
            this.activeVehicle.crashPoint.z + (Math.random() - 0.5) * 0.8
          );
        }
        this.activeVehicle.crashIntensity = 0;
      }

      if (this.activeVehicle && this.activeVehicle.backfireEvent !== 'none') {
        this.sound.playBackfire(
          this.activeVehicle.backfireEvent === 'double',
          this.activeVehicle.isMoto
        );
        this.activeVehicle.backfireEvent = 'none';
      }

      // Continuous spark shower trailing backward while scraping/grinding along a wall!
      if (this.activeVehicle && this.activeVehicle.scraping) {
        const si = this.activeVehicle.scrapeIntensity;
        const perFrame = Math.max(2, Math.round(2 + si * 3));
        this.spawnCollisionSparks(
          this.activeVehicle.crashPoint,
          this.activeVehicle.crashNormal,
          si,
          perFrame,
          this.activeVehicle.velX,
          this.activeVehicle.velZ
        );
      }

      this.sound.updateVehicle(
        true,
        this.activeVehicle.rpm,
        throttle,
        this.activeVehicle.drifting,
        this.activeVehicle.turboActive,
        Math.abs(this.activeVehicle.speed) * 3.6,
        this.activeVehicle.scrapeIntensity,
        this.activeVehicle.driftIntensity,
        this.activeVehicle.isMoto
      );
      focusPos = this.activeVehicle.position;
      focusHeading = this.activeVehicle.heading;
    } else {
      const camYaw = this.player.heading + this.orbitYawOffset;
      const footFwd = THREE.MathUtils.clamp((up ? 1 : 0) - (down ? 1 : 0) + m.moveY, -1, 1);
      const footRight = THREE.MathUtils.clamp((right ? 1 : 0) - (left ? 1 : 0) - m.steer, -1, 1);
      this.player.update(
        dt,
        {
          forward: footFwd,
          right: footRight,
          sprint: shift || this.carTurboActive || m.throttle > 0.5,
          jump: space || m.handbrake,
          cameraYaw: camYaw,
          mouseLooking: this.isDragging,
        },
        this.elevation,
        this.chunks.collider,
        (wx, wz, refY) => this.chunks.sampleDriveHeight(wx, wz, refY)
      );
      // Gently recenter camera behind the pedestrian while walking forward if not dragging mouse
      if (!this.isDragging && this.player.isMoving) {
        this.orbitYawOffset = THREE.MathUtils.lerp(this.orbitYawOffset, 0, Math.min(1, dt * 2.8));
      }
      if (this.activeVehicle && this.activeVehicle.crashIntensity > 0) {
        const ci = this.activeVehicle.crashIntensity;
        this.sound.playCrash(ci);
        this.cameraShake = Math.min(1.0, Math.max(this.cameraShake, ci * 0.85));
        this.spawnCollisionSparks(
          this.activeVehicle.crashPoint,
          this.activeVehicle.crashNormal,
          ci
        );
        for (let k = 0; k < 3; k++) {
          this.spawnSmoke(
            this.activeVehicle.crashPoint.x + (Math.random() - 0.5) * 0.8,
            this.activeVehicle.crashPoint.y,
            this.activeVehicle.crashPoint.z + (Math.random() - 0.5) * 0.8
          );
        }
        this.activeVehicle.crashIntensity = 0;
      }

      if (this.activeVehicle && this.activeVehicle.backfireEvent !== 'none') {
        this.sound.playBackfire(
          this.activeVehicle.backfireEvent === 'double',
          this.activeVehicle.isMoto
        );
        this.activeVehicle.backfireEvent = 'none';
      }

      this.sound.updateVehicle(false, 0, 0, false);
      focusPos = this.player.position;
      focusHeading = this.player.heading;
    }

    // Stream 1km x 1km chunks dynamically around player!
    this.chunks.update(dt, focusPos.x, focusPos.z);

    for (const v of this.vehicles) {
      if (v !== this.activeVehicle && Math.abs(v.speed) > 0.05) {
        v.update(
          dt,
          { throttle: 0, brake: 0.4, steer: 0, handbrake: true },
          this.elevation,
          this.chunks.collider
        );
      }
    }

    this.traffic.update(dt, this.elevation, focusPos);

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
      const groundY = this.elevation.getHeight(s.mesh.position.x, s.mesh.position.z) + 0.52;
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

      const groundY = this.elevation.getHeight(sh.mesh.position.x, sh.mesh.position.z) + 0.54;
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

    const sunDir =
      ((this.sunLight as unknown as { userData: { dir?: THREE.Vector3 } }).userData.dir) ||
      new THREE.Vector3(0.45, 0.78, 0.42);
    this.sunLight.position.copy(focusPos).addScaledVector(sunDir, 150);
    this.sunLight.target.position.copy(focusPos);
    this.sunLight.target.updateMatrixWorld();

    this.updateCamera(dt, focusPos, focusHeading);
    if (this.google3D) this.google3D.update(this.camera, this.renderer);

    this.hud.update(dt, {
      x: focusPos.x,
      z: focusPos.z,
      heading: focusHeading,
      inVehicle: this.inVehicle,
      inDrone: this.inDrone,
      droneSpeedKmh: this.drone.speed * 3.6,
      droneAltAgl: this.drone.altitudeAGL,
      droneSpeedScale: this.drone.speedScale,
      activeVehicle: this.activeVehicle,
      nearbyVehicle: this.findNearbyVehicle(),
      allVehicles: this.vehicles,
      trafficPositions: this.traffic.cars.map((c) => ({ x: c.position.x, z: c.position.z })),
      namedSegments: this.chunks.getActiveNamedSegments(),
      activeRoads: this.chunks.getActiveDrivableRoads(),
      isSprinting: this.player.isSprinting,
      isMoving: this.player.isMoving,
      fps: this.smoothFps,
      loadedChunks: this.chunks.getLoadedChunkCount(),
    });

    this.renderer.render(this.scene, this.camera);
  };

  private updateCamera(dt: number, target: THREE.Vector3, heading: number) {
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    const isCarCockpit = !this.inDrone && this.inVehicle && this.activeVehicle && this.cameraMode === 'cockpit';

    for (const v of this.vehicles) {
      v.setCockpitView(Boolean(isCarCockpit && v === this.activeVehicle));
    }

    const desiredNear = isCarCockpit ? 0.1 : 0.3;
    if (Math.abs(this.camera.near - desiredNear) > 0.01) {
      this.camera.near = desiredNear;
      this.camera.updateProjectionMatrix();
    }

    if (this.inDrone) {
      if (this.cameraMode === 'cockpit') {
        // First-person FPV drone camera!
        const fx = -Math.sin(this.droneYaw) * Math.cos(this.dronePitch);
        const fy = Math.sin(this.dronePitch);
        const fz = -Math.cos(this.droneYaw) * Math.cos(this.dronePitch);
        desiredPos.set(target.x, target.y - 0.15, target.z);
        desiredLook.set(target.x + fx * 40, target.y + fy * 40, target.z + fz * 40);
      } else {
        // Smooth chase behind quadcopter drone
        const dist = this.cameraMode === 'eagle' ? 18 : 6.2;
        const fx = -Math.sin(this.droneYaw) * Math.cos(this.dronePitch);
        const fy = Math.sin(this.dronePitch);
        const fz = -Math.cos(this.droneYaw) * Math.cos(this.dronePitch);
        desiredPos.set(
          target.x - fx * dist,
          target.y - fy * dist + 1.4,
          target.z - fz * dist
        );
        desiredLook.set(target.x + fx * 18, target.y + fy * 18, target.z + fz * 18);
      }
      const smooth = Math.min(1, dt * 10);
      this.currentCamPos.lerp(desiredPos, smooth);
      this.currentCamLook.lerp(desiredLook, smooth);
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentCamLook);
      return;
    }

    if (this.cameraMode === 'cockpit') {
      if (this.inVehicle && this.activeVehicle) {
        // True First-Person Driver Seat POV locked to the car's interior & suspension!
        const cockpitQuat = new THREE.Quaternion();
        this.activeVehicle.getCockpitCameraPose(desiredPos, cockpitQuat);

        // Allow looking left/right out the windows with mouse drag (clamped to +/- 105 deg)
        const lookYaw = THREE.MathUtils.clamp(this.orbitYawOffset, -1.85, 1.85);
        const lookPitch = THREE.MathUtils.clamp((0.24 - this.orbitPitch) * 0.75, -0.35, 0.35);
        const headQuat = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(lookPitch, lookYaw, 0, 'YXZ')
        );
        cockpitQuat.multiply(headQuat);

        this.camera.position.copy(desiredPos);
        this.camera.quaternion.copy(cockpitQuat);
        if (this.cameraShake > 0.01) {
          const amp = this.cameraShake * 0.14;
          this.camera.position.x += (Math.random() - 0.5) * amp;
          this.camera.position.y += (Math.random() - 0.5) * amp;
          this.camera.position.z += (Math.random() - 0.5) * amp;
          this.cameraShake *= Math.exp(-8.0 * dt);
          if (this.cameraShake < 0.01) this.cameraShake = 0;
        }
        this.currentCamPos.copy(desiredPos);
        this.prevCamTarget.copy(target);
        this.hasPrevCamTarget = true;
        return;
      }

      // First-person on-foot POV
      const fx = -Math.sin(heading);
      const fz = -Math.cos(heading);
      const eyeH = 1.32;
      desiredPos.set(target.x + fx * 0.22, target.y + eyeH, target.z + fz * 0.22);
      desiredLook.set(target.x + fx * 30, target.y + eyeH - 0.6, target.z + fz * 30);
      this.camera.position.lerp(desiredPos, Math.min(1, dt * 18));
      this.camera.lookAt(desiredLook);
      return;
    }

    if (this.cameraMode === 'eagle') {
      const yaw = heading + this.orbitYawOffset;
      const dist = 85;
      const height = 74;
      desiredPos.set(
        target.x + Math.sin(yaw) * dist,
        target.y + height,
        target.z + Math.cos(yaw) * dist
      );
      desiredLook.set(target.x, target.y + 4, target.z);
    } else {
      const yaw = heading + this.orbitYawOffset;
      const dist = this.orbitDist;
      const horiz = Math.cos(this.orbitPitch) * dist;
      const vert = Math.sin(this.orbitPitch) * dist + (this.inVehicle ? 1.6 : 1.35);

      desiredPos.set(
        target.x + Math.sin(yaw) * horiz,
        target.y + vert,
        target.z + Math.cos(yaw) * horiz
      );

      // Only clamp camera above terrain when on the surface (NOT when driving down inside an underpass!)
      const targetGround = this.elevation.getHeight(target.x, target.z);
      const isUnderground = target.y < targetGround - 0.8;
      const minCamY = isUnderground
        ? target.y + 0.85
        : this.elevation.getHeight(desiredPos.x, desiredPos.z) + 1.1;
      if (desiredPos.y < minCamY) desiredPos.y = minCamY;

      desiredLook.set(
        target.x - Math.sin(heading) * (this.inVehicle ? 3.5 : 1.2),
        target.y + (this.inVehicle ? 1.3 : 1.45),
        target.z - Math.cos(heading) * (this.inVehicle ? 3.5 : 1.2)
      );
    }

    // Carry the camera along with the target's linear displacement so high speeds never create rubber-band lag!
    if (this.hasPrevCamTarget) {
      const dx = target.x - this.prevCamTarget.x;
      const dy = target.y - this.prevCamTarget.y;
      const dz = target.z - this.prevCamTarget.z;
      if (dx * dx + dy * dy + dz * dz < 400) {
        this.currentCamPos.x += dx;
        this.currentCamPos.y += dy;
        this.currentCamPos.z += dz;
        this.currentCamLook.x += dx;
        this.currentCamLook.y += dy;
        this.currentCamLook.z += dz;
      }
    }
    this.prevCamTarget.copy(target);
    this.hasPrevCamTarget = true;

    const smooth = Math.min(1, dt * 9.5);
    this.currentCamPos.lerp(desiredPos, smooth);
    this.currentCamLook.lerp(desiredLook, smooth);
    this.camera.position.copy(this.currentCamPos);
    if (this.cameraShake > 0.01) {
      const amp = this.cameraShake * 0.42;
      this.camera.position.x += (Math.random() - 0.5) * amp;
      this.camera.position.y += (Math.random() - 0.5) * amp * 0.85;
      this.camera.position.z += (Math.random() - 0.5) * amp;
      this.cameraShake *= Math.exp(-7.5 * dt);
      if (this.cameraShake < 0.01) this.cameraShake = 0;
    }
    this.camera.lookAt(this.currentCamLook);
  }
}

new BadalonaGame();
