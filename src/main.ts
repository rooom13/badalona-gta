import * as THREE from 'three';
import './style.css';
import type {
  CameraMode,
  TeleportLocation,
  TimeOfDay,
  WorldManifest,
} from './types';
import { ElevationService } from './world/ElevationService';
import { ChunkManager } from './world/ChunkManager';
import { SkyDome } from './world/SkyDome';
import { Vehicle, type HeadlightMode } from './entities/Vehicle';
import { Player } from './entities/Player';
import { Drone } from './entities/Drone';
import { TrafficSystem } from './entities/TrafficSystem';
import { SoundEngine } from './audio/SoundEngine';
import { HUD } from './ui/HUD';
import { TimeArcSlider } from './ui/TimeArcSlider';
import { MobileControls } from './ui/MobileControls';
import { ParticleSystem } from './effects/ParticleSystem';
import { TELEPORT_SPOTS } from './data/TeleportSpots';
import {
  getPresetSettings,
  loadGraphicsSettings,
  saveGraphicsSettings,
  type GraphicsSettings,
  type ShadowQuality,
} from './settings/GraphicsSettings';


class BadalonaGame {
  private canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  private loadingScreen = document.getElementById('loading-screen')!;
  private loadingStatus = document.getElementById('loading-status')!;
  private loadingBar = document.getElementById('loading-bar')!;
  private loadingPct = document.getElementById('loading-pct');
  private loadingStepEls = Array.from(document.querySelectorAll('#loading-steps li')) as HTMLElement[];
  private loadingTipEl = document.getElementById('loading-tip');

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;

  private elevation!: ElevationService;
  private chunks!: ChunkManager;
  private skyDome!: SkyDome;

  private vehicles: Vehicle[] = [];
  private activeVehicle: Vehicle | null = null;
  private primaryCar!: Vehicle;
  private electricCar!: Vehicle;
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
  private timeArc!: TimeArcSlider;
  private mobile!: MobileControls;

  private keys = new Set<string>();
  private lastWTapTime = 0;
  private carTurboActive = false;
  private cameraMode: CameraMode = 'chase';
  private timeOfDay: TimeOfDay = 'day';
  private timeMinutes = 13 * 60;
  private orbitYawOffset = 0;
  private smoothTiltRoll = 0;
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

  private smokeTimer = 0;
  private stateSaveTimer = 0;
  private savedState: {
    x: number;
    z: number;
    y?: number;
    h: number;
    p?: number;
    v?: string;
    m?: 'veh' | 'foot' | 'drone';
    t?: number;
    sp?: boolean;
    au?: boolean;
    cam?: CameraMode;
    hl?: HeadlightMode;
    ds?: number;
  } | null = null;
  private particles!: ParticleSystem;
  private gfxSettings: GraphicsSettings = loadGraphicsSettings();
  private perfTimer = 0;
  private perfBoxEl = document.getElementById('perf-metrics-box');
  private pmFpsEl = document.getElementById('pm-fps');
  private pmMsEl = document.getElementById('pm-ms');
  private pmCallsEl = document.getElementById('pm-calls');
  private pmTrisEl = document.getElementById('pm-tris');
  private pmChunksEl = document.getElementById('pm-chunks');
  private pmMemEl = document.getElementById('pm-mem');
  private clock = new THREE.Clock();
  private smoothFps = 60;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });

    // Optional remote client logs to dev server (disabled by default; enable with ?logs=1)
    const clientLogsEnabled =
      import.meta.env.DEV &&
      (new URLSearchParams(window.location.search).get('logs') === '1' ||
        window.localStorage.getItem('badalona_client_logs') === '1');
    if (clientLogsEnabled) {
      const reportClientLog = (tag: string, detail: unknown) => {
        try {
          const msg = JSON.stringify({ tag, detail, ua: navigator.userAgent.slice(0, 80) });
          if (navigator.sendBeacon) {
            navigator.sendBeacon('/api/client-log', msg);
          } else {
            fetch('/api/client-log', { method: 'POST', body: msg, keepalive: true }).catch(() => {});
          }
        } catch {
          // ignore
        }
      };
      for (const level of ['log', 'warn', 'error'] as const) {
        const orig = console[level].bind(console);
        console[level] = (...args: unknown[]) => {
          orig(...args);
          const text = args
            .map((a) => {
              if (typeof a === 'string') return a;
              try {
                return JSON.stringify(a);
              } catch {
                return String(a);
              }
            })
            .join(' ');
          reportClientLog(`console.${level}`, text.slice(0, 600));
        };
      }
      window.addEventListener('error', (ev) => {
        reportClientLog('window.error', `${ev.message} (${ev.filename}:${ev.lineno})`);
      });
      window.addEventListener('unhandledrejection', (ev) => {
        reportClientLog('unhandledrejection', String(ev.reason));
      });
      this.canvas.addEventListener('webglcontextlost', () => {
        reportClientLog('webglcontextlost', {
          chunks: this.chunks?.getLoadedChunkCount?.() ?? -1,
          dpr: this.gfxSettings.pixelRatio,
        });
      });
    }

    this.renderer.setPixelRatio(this.gfxSettings.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = this.gfxSettings.shadowQuality !== 'off';
    this.renderer.shadowMap.type =
      this.gfxSettings.shadowQuality === 'low'
        ? THREE.BasicShadowMap
        : this.gfxSettings.shadowQuality === 'medium'
          ? THREE.PCFShadowMap
          : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.3,
      this.gfxSettings.drawDistance
    );

    this.setupLighting();
    this.skyDome = new SkyDome();
    this.scene.add(this.skyDome.mesh);
    this.initLoadingPresets();
    this.particles = new ParticleSystem(this.scene);
    this.mobile = new MobileControls({
      onShiftDown: () => {
        if (this.inVehicle && !this.inDrone && this.activeVehicle) this.activeVehicle.shiftDown();
      },
      onShiftUp: () => {
        if (this.inVehicle && !this.inDrone && this.activeVehicle) this.activeVehicle.shiftUp();
      },
      onToggleAutoGear: () => {
        if (this.inVehicle && !this.inDrone && this.activeVehicle) {
          this.activeVehicle.setAutoTransmission(!this.activeVehicle.autoTransmission);
        }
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

  private initLoadingPresets() {
    const btns = Array.from(document.querySelectorAll('.loading-preset-btn')) as HTMLButtonElement[];
    if (btns.length === 0) return;

    const currentPreset = (s: GraphicsSettings) =>
      s.pixelRatio <= 0.85
        ? 'chusta'
        : s.drawDistance <= 1400
          ? 'mobile'
          : s.drawDistance <= 2300
            ? 'balanced'
            : 'ultra';

    const syncActive = (preset: string) => {
      for (const b of btns) {
        b.classList.toggle('active', b.getAttribute('data-preset') === preset);
      }
    };
    syncActive(currentPreset(this.gfxSettings));

    for (const btn of btns) {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-preset') as 'chusta' | 'mobile' | 'balanced' | 'ultra';
        const next = getPresetSettings(preset);
        syncActive(preset);
        if (this.chunks) {
          this.applyGraphicsSettings(next);
        } else {
          this.gfxSettings = next;
          saveGraphicsSettings(next);
          this.renderer.setPixelRatio(next.pixelRatio);
          this.camera.far = next.drawDistance;
          this.camera.updateProjectionMatrix();
        }
      });
    }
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

  private updateProgress(pct: number, text: string, activeStep = 0) {
    this.loadingBar.style.width = `${pct}%`;
    this.loadingStatus.textContent = text;
    if (this.loadingPct) this.loadingPct.textContent = `${Math.round(pct)}%`;
    for (let i = 0; i < this.loadingStepEls.length; i++) {
      const el = this.loadingStepEls[i];
      const icon = el.querySelector('.step-icon');
      const isDone = pct >= 100 || i < activeStep;
      const isActive = pct < 100 && i === activeStep;
      el.classList.toggle('done', isDone);
      el.classList.toggle('active', isActive);
      if (icon) icon.textContent = isDone ? '✅' : isActive ? '⚡' : '⏳';
    }
  }

  private async bootstrap() {
    const tips = [
      '🏖️ El Pont del Petroli se adentra 250 m en el mar frente a la playa de Badalona.',
      '🏍️ Puedes cambiar al instante entre Coche GT, Moto 1000RR y Dron en el menú.',
      '🔥 Activa el modo <b>SPORT</b> para desbloquear el Turbo Nitro y máxima potencia.',
      '🌅 Usa el selector de hora del día para ver el amanecer o atardecer mediterráneo.',
      '🗺️ Toca <b>⤢</b> en el minimapa para explorar desde Sagrada Família hasta Montgat.',
      '✨ Puedes romper las paradas de cristal y tumbar señales o papeleras al chocar.',
    ];
    let tipIdx = 0;
    const tipTimer = window.setInterval(() => {
      if (!this.loadingTipEl) return;
      tipIdx = (tipIdx + 1) % tips.length;
      this.loadingTipEl.innerHTML = tips[tipIdx];
    }, 2400);

    // Smooth micro-progress ticker so the user always sees live entertaining progress while assets load
    let currentPct = 8;
    let targetMaxPct = 36;
    let activeStepIdx = 0;
    let stepFlavorMsgs = [
      'Abriendo las calles de la ciudad...',
      'Midiendo cuestas, playas y paseos marítimos...',
      'Ubicando los barrios de Badalona, Barcelona y Montgat...',
    ];
    let flavorIdx = 0;
    const progressTicker = window.setInterval(() => {
      if (currentPct < targetMaxPct) {
        currentPct = Math.min(targetMaxPct, currentPct + 2);
      }
      flavorIdx = (flavorIdx + 1) % stepFlavorMsgs.length;
      this.updateProgress(currentPct, stepFlavorMsgs[flavorIdx], activeStepIdx);
    }, 750);

    const setPhase = (pct: number, maxPct: number, step: number, msgs: string[]) => {
      currentPct = Math.max(currentPct, pct);
      targetMaxPct = maxPct;
      activeStepIdx = step;
      stepFlavorMsgs = msgs;
      flavorIdx = 0;
      this.updateProgress(currentPct, msgs[0], step);
    };

    try {
      setPhase(10, 36, 0, [
        'Abriendo las calles de la ciudad...',
        'Midiendo cuestas, playas y paseos marítimos...',
        'Ubicando los barrios de Badalona, Barcelona y Montgat...',
      ]);
      const base = import.meta.env.BASE_URL;
      const [manRes, elevation] = await Promise.all([
        fetch(`${base}data/world-manifest.json`),
        ElevationService.load(base),
      ]);
      if (!manRes.ok) {
        throw new Error(`HTTP ${manRes.status} cargando mapa`);
      }
      const manifest: WorldManifest = await manRes.json();

      setPhase(40, 72, 1, [
        'Limpiando las calles y barriendo las aceras...',
        'Pintando pasos de cebra y carriles bici...',
        'Levantando edificios y colocando palmeras...',
        'Aparcando coches en la Zona Blava...',
      ]);
      await new Promise((r) => requestAnimationFrame(r));
      this.elevation = elevation;
      this.chunks = new ChunkManager(manifest, this.elevation);
      this.chunks.applyGraphicsOptions({
        loadRadius: this.gfxSettings.loadRadius,
        terrainSegments: this.gfxSettings.terrainSegments,
        distantChunkShadows: this.gfxSettings.distantChunkShadows,
      });
      this.applyGraphicsSettings(this.gfxSettings, false);
      this.scene.add(this.chunks.root);

      const spawn = TELEPORT_SPOTS.marti_pujol_dalt;
      this.savedState = this.loadStateFromUrl();
      if (this.savedState && typeof this.savedState.t === 'number') {
        this.timeMinutes = this.savedState.t;
      }
      const preloadX = this.savedState ? this.savedState.x : spawn.x;
      const preloadZ = this.savedState ? this.savedState.z : spawn.z;
      await this.chunks.preloadAround(preloadX, preloadZ);

      setPhase(76, 89, 2, [
        'Sacando el GT Supercar y la Moto del garaje...',
        'Encendiendo semáforos y arrancando el tráfico...',
      ]);
      await new Promise((r) => requestAnimationFrame(r));
      this.spawnEntities();

      setPhase(92, 99, 3, [
        'Llenando el mar Mediterráneo y encendiendo el sol...',
        '¡Últimos retoques en la Rambla!',
      ]);
      await new Promise((r) => requestAnimationFrame(r));
      this.hud.init(manifest, this.elevation);
      this.timeArc = new TimeArcSlider(document.querySelector('.hud-top-right')!, (mins) =>
        this.applyTimeMinutes(mins)
      );
      this.timeArc.setMinutes(this.timeMinutes, false);
      this.applyTimeMinutes(this.timeMinutes);

      window.clearInterval(progressTicker);
      this.updateProgress(100, '¡Todo listo para arrancar!', 4);
      window.clearInterval(tipTimer);
      setTimeout(() => {
        this.loadingScreen.style.opacity = '0';
        setTimeout(() => this.loadingScreen.classList.add('hidden'), 460);
      }, 280);

      this.clock.start();
      this.loop();
    } catch (err) {
      window.clearInterval(tipTimer);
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
    supercar.root.scale.setScalar(0.84);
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

    const electricCar = new Vehicle('electric', '#06b6d4');
    electricCar.root.scale.setScalar(0.84);
    electricCar.placeAt(snapped.x - rightX, snapped.z - rightZ, snapped.heading, this.elevation);
    this.scene.add(electricCar.root);
    this.electricCar = electricCar;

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

    this.vehicles.push(supercar, moto, electricCar, taxi, suv);
    this.activeVehicle = supercar;
    this.inVehicle = true;

    this.scene.add(this.player.root);
    this.scene.add(this.drone.root);

    this.traffic = new TrafficSystem(this.chunks.getActiveDrivableRoads(), this.elevation, 26);
    this.scene.add(this.traffic.group);

    this.currentCamPos.set(snapped.x, supercar.position.y + 5, snapped.z + 10);
    this.currentCamLook.copy(supercar.position);

    if (this.savedState) {
      this.restoreSavedState(this.savedState);
    }
  }

  private loadStateFromUrl() {
    try {
      const raw = new URLSearchParams(window.location.search).get('s');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.x !== 'number' || typeof parsed.z !== 'number') return null;
      const bounds = this.elevation.getBounds();
      return {
        x: THREE.MathUtils.clamp(parsed.x, bounds.minX + 40, bounds.maxX - 40),
        z: THREE.MathUtils.clamp(parsed.z, bounds.minZ + 40, bounds.maxZ - 40),
        y: typeof parsed.y === 'number' ? parsed.y : undefined,
        h: typeof parsed.h === 'number' ? parsed.h : 0,
        p: typeof parsed.p === 'number' ? parsed.p : -0.22,
        v: typeof parsed.v === 'string' ? parsed.v : 'supercar',
        m: parsed.m === 'foot' || parsed.m === 'drone' ? parsed.m : ('veh' as const),
        t: typeof parsed.t === 'number' ? THREE.MathUtils.clamp(parsed.t, 0, 1430) : undefined,
        sp: Boolean(parsed.sp),
        au: typeof parsed.au === 'boolean' ? parsed.au : true,
        cam:
          parsed.cam === 'cockpit' || parsed.cam === 'eagle' ? parsed.cam : ('chase' as CameraMode),
        hl: (parsed.hl === 1 || parsed.hl === 2 ? parsed.hl : 0) as HeadlightMode,
        ds: typeof parsed.ds === 'number' ? THREE.MathUtils.clamp(parsed.ds, 0.015, 12.0) : undefined,
      };
    } catch {
      return null;
    }
  }

  private restoreSavedState(st: NonNullable<BadalonaGame['savedState']>) {
    const targetVeh = this.vehicles.find((v) => v.preset === st.v) ?? this.primaryCar;
    for (const v of this.vehicles) v.setOccupied(false);

    this.activeVehicle = targetVeh;
    targetVeh.placeAt(st.x, st.z, st.h, this.elevation);
    targetVeh.sportMode = Boolean(st.sp);
    if (typeof st.au === 'boolean') targetVeh.setAutoTransmission(st.au);
    if (typeof st.hl === 'number') targetVeh.setHeadlights(st.hl);

    if (st.cam) {
      this.cameraMode = st.cam;
      this.hud.setCameraLabel(st.cam);
    }
    if (typeof st.ds === 'number') {
      this.drone.speedScale = st.ds;
    }

    if (st.m === 'drone') {
      this.inVehicle = false;
      this.inDrone = true;
      this.droneYaw = st.h;
      this.dronePitch = st.p ?? -0.22;
      const baseY = st.y !== undefined ? st.y - 8 : this.elevation.getHeight(st.x, st.z) + 10;
      this.drone.launchFrom(st.x, baseY, st.z, st.h);
      if (st.y !== undefined) {
        this.drone.position.y = THREE.MathUtils.clamp(st.y, 1.5, 420);
      }
      this.currentCamPos.set(st.x, this.drone.position.y + 4, st.z + 8);
      this.currentCamLook.copy(this.drone.position);
    } else if (st.m === 'foot') {
      this.inVehicle = false;
      this.inDrone = false;
      this.player.spawnAt(
        st.x,
        st.z,
        st.h,
        this.elevation,
        (wx, wz, refY) => this.chunks.sampleDriveHeight(wx, wz, refY)
      );
      this.orbitDist = 4.6;
      this.currentCamPos.set(st.x, this.player.position.y + 4, st.z + 6);
      this.currentCamLook.copy(this.player.position);
    } else {
      targetVeh.setOccupied(true);
      this.inVehicle = true;
      this.inDrone = false;
      this.orbitDist = targetVeh.isMoto ? 5.4 : 7.4;
      this.currentCamPos.set(st.x, targetVeh.position.y + 5, st.z + 10);
      this.currentCamLook.copy(targetVeh.position);
    }
  }

  private saveStateToUrl() {
    const pos = this.inDrone
      ? this.drone.position
      : this.inVehicle && this.activeVehicle
        ? this.activeVehicle.position
        : this.player.position;
    const h = this.inDrone
      ? this.drone.yaw
      : this.inVehicle && this.activeVehicle
        ? this.activeVehicle.heading
        : this.player.heading;

    const payload: Record<string, unknown> = {
      x: Math.round(pos.x * 10) / 10,
      z: Math.round(pos.z * 10) / 10,
      h: Math.round(h * 1000) / 1000,
      m: this.inDrone ? 'drone' : this.inVehicle ? 'veh' : 'foot',
      v: this.activeVehicle?.preset ?? 'supercar',
      t: Math.round(this.timeMinutes),
      sp: Boolean(this.activeVehicle?.sportMode),
      au: Boolean(this.activeVehicle?.autoTransmission ?? true),
      cam: this.cameraMode,
      hl: this.activeVehicle?.headlightMode ?? 0,
      ds: Math.round(this.drone.speedScale * 1000) / 1000,
    };
    if (this.inDrone) {
      payload.y = Math.round(this.drone.position.y * 10) / 10;
      payload.p = Math.round(this.dronePitch * 1000) / 1000;
    }

    const url = new URL(window.location.href);
    url.searchParams.set('s', JSON.stringify(payload));
    window.history.replaceState(null, '', url.toString());
  }

  private applyTimeMinutes(minutes: number) {
    this.timeMinutes = ((minutes % 1440) + 1440) % 1440;
    this.hud.setTimeClock(this.timeMinutes);

    const hour = this.timeMinutes / 60;
    const mode: TimeOfDay =
      hour >= 8.0 && hour < 17.5 ? 'day' : hour >= 5.8 && hour < 20.5 ? 'sunset' : 'night';
    this.timeOfDay = mode;

    // Astronomical sun position for Badalona (41.44425° N, 2.23350° E, CET UTC+1)
    // World axes: +X = East (Mediterranean Sea), +Y = Up, +Z = South (-Z = North)
    const latRad = THREE.MathUtils.degToRad(41.44425);
    const declRad = THREE.MathUtils.degToRad(10.0); // Mediterranean spring/summer declination
    const solarHour = hour - (15.0 - 2.2335) / 15.0; // Local solar time (~12:51 CET solar noon)
    const hourAngle = ((solarHour - 12.0) * Math.PI) / 12.0;

    const sunX = -Math.cos(declRad) * Math.sin(hourAngle); // +East at sunrise, -West at sunset
    const sunElev =
      Math.sin(latRad) * Math.sin(declRad) +
      Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngle);
    const sunZ =
      Math.sin(latRad) * Math.cos(declRad) * Math.cos(hourAngle) -
      Math.cos(latRad) * Math.sin(declRad); // +South at solar noon

    const dayAmount = THREE.MathUtils.smoothstep(sunElev, -0.12, 0.32);
    const goldenBand = Math.exp(-Math.pow((sunElev - 0.06) / 0.16, 2));

    const nightZenith = new THREE.Color('#040914');
    const twilightZenith = new THREE.Color('#1e2952');
    const dayZenith = new THREE.Color('#2b88f0');
    const zenithCol = nightZenith
      .clone()
      .lerp(dayZenith, dayAmount)
      .lerp(twilightZenith, goldenBand * 0.78);

    const nightHorizon = new THREE.Color('#0c172b');
    const sunsetHorizon = new THREE.Color('#d9683b');
    const dayHorizon = new THREE.Color('#bfe9ff');
    const horizonCol = nightHorizon
      .clone()
      .lerp(dayHorizon, dayAmount)
      .lerp(sunsetHorizon, goldenBand * 0.78);

    this.scene.background = horizonCol;
    this.scene.fog = new THREE.Fog(
      horizonCol,
      THREE.MathUtils.lerp(640, 880, dayAmount),
      THREE.MathUtils.lerp(1360, 1620, dayAmount)
    );

    const trueSunDir = new THREE.Vector3(sunX, sunElev, sunZ).normalize();
    this.skyDome.update(trueSunDir, sunElev, dayAmount, goldenBand, zenithCol, horizonCol);

    // Keep shadow-casting directional light above horizon at night (moonlight) while preserving true East->South->West arc by day
    const sunDir =
      sunElev > 0.06
        ? trueSunDir
        : new THREE.Vector3(sunX * 0.6, 0.42, sunZ * 0.6).normalize();

    const nightSun = new THREE.Color('#6d92c4');
    const sunsetSun = new THREE.Color('#ff8442');
    const daySun = new THREE.Color('#fff9eb');
    this.sunLight.color.copy(nightSun).lerp(daySun, dayAmount).lerp(sunsetSun, goldenBand * 0.82);
    this.sunLight.intensity = THREE.MathUtils.lerp(0.55, 2.85, dayAmount);

    const nightHemi = new THREE.Color('#22395c');
    const sunsetHemi = new THREE.Color('#f7a272');
    const dayHemi = new THREE.Color('#e2f3ff');
    this.hemiLight.color.copy(nightHemi).lerp(dayHemi, dayAmount).lerp(sunsetHemi, goldenBand * 0.65);

    const nightGround = new THREE.Color('#131b2b');
    const dayGround = new THREE.Color('#cbb8a2');
    this.hemiLight.groundColor.copy(nightGround).lerp(dayGround, dayAmount);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.52, 1.62, dayAmount);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.98, 1.24, dayAmount);

    const windowGlow = THREE.MathUtils.lerp(1.35, 0.03, dayAmount);
    const lightsOn = dayAmount < 0.62;
    this.setNightLights(windowGlow, lightsOn);

    this.chunks.seaUniforms.uSkyColor.value.copy(horizonCol);
    this.chunks.seaUniforms.uSunDir.value.copy(trueSunDir);
    (this.sunLight as unknown as { userData: { dir: THREE.Vector3 } }).userData.dir = sunDir;
  }

  private applyTimeOfDay(mode: TimeOfDay) {
    const mins = mode === 'day' ? 13 * 60 : mode === 'sunset' ? 18 * 60 + 30 : 0;
    if (this.timeArc) this.timeArc.setMinutes(mins, false);
    this.applyTimeMinutes(mins);
  }

  private setNightLights(windowGlow: number, headlights: boolean) {
    this.nightHeadlightsWanted = headlights;
    for (const mat of this.chunks.mats.allEmissiveBuildings) {
      mat.emissiveIntensity = windowGlow;
    }
    this.chunks.mats.lampBulb.emissiveIntensity = headlights ? 2.4 : 0.1;
    for (const v of this.vehicles) {
      if (!v.occupied) {
        if (v.headlightMode !== 0) v.setHeadlights(0);
        continue;
      }
      if (headlights) {
        if (v.headlightMode === 0) v.setHeadlights(1);
      } else {
        v.setHeadlights(0);
      }
    }
  }

  private nightHeadlightsWanted = false;

  private syncVehicleSelect() {
    const vehicleSel = document.getElementById('vehicle-select') as HTMLSelectElement | null;
    if (!vehicleSel) return;
    const targetVal = this.inDrone
      ? 'drone'
      : !this.inVehicle
        ? 'foot'
        : this.activeVehicle?.isMoto
          ? 'moto'
          : this.activeVehicle?.isElectric
            ? 'electric'
            : 'car';
    if (vehicleSel.value !== targetVal) vehicleSel.value = targetVal;
  }

  private toggleDroneMode() {
    this.inDrone = !this.inDrone;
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
        this.particles.spawnCollisionSparks(
          this.activeVehicle.crashPoint,
          this.activeVehicle.crashNormal,
          ci
        );
        for (let k = 0; k < 3; k++) {
          this.particles.spawnSmoke(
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
      const dx = this.drone.position.x;
      const dz = this.drone.position.z;
      if (this.inVehicle && this.activeVehicle) {
        const v = this.activeVehicle;
        const safe = this.chunks.collider.resolveCircle(dx, dz, v.isMoto ? 0.55 : 1.05);
        v.placeAt(safe.x, safe.z, this.droneYaw, this.elevation);
        const surfY = this.chunks.sampleDriveHeight(safe.x, safe.z, this.drone.position.y);
        if (surfY > v.position.y) {
          v.position.y = surfY + 0.05;
          v.prevGroundY = surfY;
          v.root.position.copy(v.position);
        }
      } else {
        const safe = this.chunks.collider.resolveCircle(dx, dz, 0.55);
        this.player.spawnAt(
          safe.x,
          safe.z,
          this.droneYaw,
          this.elevation,
          (wx, wz, refY) => this.chunks.sampleDriveHeight(wx, wz, refY)
        );
      }
      this.hasPrevCamTarget = false;
    }
    this.syncVehicleSelect();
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
        if (this.nightHeadlightsWanted) nearest.setHeadlights(1);
        this.activeVehicle = nearest;
        this.inVehicle = true;
        this.player.root.visible = false;
        this.orbitDist = nearest.isMoto ? 5.4 : 7.4;
        this.orbitYawOffset = 0;
      }
    }
    this.syncVehicleSelect();
  }

  /**
   * Instant switch / summon between the Sport Motorcycle (Badalona Moto 1000RR) and the GT Supercar
   * via the top-right '🏍️ Moto' button or 'B' key!
   */
  private toggleMoto() {
    const switchingToCar = Boolean(!this.inDrone && this.inVehicle && this.activeVehicle?.isMoto);
    this.switchToVehicle(switchingToCar ? this.primaryCar : this.moto);
  }

  private switchToVehicle(targetVehicle: Vehicle) {
    const wasInDrone = this.inDrone;
    if (this.inDrone) {
      this.inDrone = false;
      this.drone.root.visible = false;
    }

    const curPos = wasInDrone
      ? this.drone.position.clone()
      : this.inVehicle && this.activeVehicle
        ? this.activeVehicle.position.clone()
        : this.player.position.clone();
    const curHeading = wasInDrone
      ? this.droneYaw
      : this.inVehicle && this.activeVehicle
        ? this.activeVehicle.heading
        : this.player.heading;

    // Park the previous vehicle cleanly to the side when swapping directly between vehicles
    if (!wasInDrone && this.inVehicle && this.activeVehicle && this.activeVehicle !== targetVehicle) {
      const prev = this.activeVehicle;
      prev.setOccupied(false);
      prev.velX = 0;
      prev.velZ = 0;
      prev.speed = 0;
      const parkSide = targetVehicle.isMoto ? 2.6 : -2.4;
      const px = curPos.x + Math.cos(curHeading) * parkSide;
      const pz = curPos.z - Math.sin(curHeading) * parkSide;
      const safePark = this.chunks.collider.resolveCircle(px, pz, prev.isMoto ? 0.55 : 1.05);
      prev.placeAt(safePark.x, safePark.z, curHeading, this.elevation);
    }

    for (const v of this.vehicles) v.setOccupied(v === targetVehicle);
    if (this.nightHeadlightsWanted) targetVehicle.setHeadlights(1);

    // Always place the target vehicle right where the drone / current vehicle / player is!
    const safeRide = this.chunks.collider.resolveCircle(
      curPos.x,
      curPos.z,
      targetVehicle.isMoto ? 0.55 : 1.05
    );
    targetVehicle.placeAt(safeRide.x, safeRide.z, curHeading, this.elevation);
    const surfY = this.chunks.sampleDriveHeight(safeRide.x, safeRide.z, curPos.y);
    if (surfY > targetVehicle.position.y) {
      targetVehicle.position.y = surfY + 0.05;
      targetVehicle.prevGroundY = surfY;
      targetVehicle.root.position.copy(targetVehicle.position);
    }

    this.activeVehicle = targetVehicle;
    this.inVehicle = true;
    this.player.root.visible = false;
    this.carTurboActive = false;
    this.orbitDist = targetVehicle.isMoto ? 5.4 : 7.4;
    this.orbitYawOffset = 0;
    if (wasInDrone) this.hasPrevCamTarget = false;
    this.syncVehicleSelect();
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

  private initTeleportSearch() {
    const btn = document.getElementById('btn-teleport');
    const panel = document.getElementById('teleport-panel');
    const searchEl = document.getElementById('teleport-search') as HTMLInputElement | null;
    const listEl = document.getElementById('teleport-list');
    if (!btn || !panel || !searchEl || !listEl) return;

    const norm = (s: string) =>
      s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    const items: { id: string; btn: HTMLButtonElement; haystack: string }[] = [];
    for (const spot of Object.values(TELEPORT_SPOTS)) {
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'teleport-item';
      itemBtn.textContent = spot.label;
      itemBtn.addEventListener('click', () => {
        this.teleportTo(spot.id);
        panel.classList.add('hidden');
        searchEl.blur();
      });
      listEl.appendChild(itemBtn);
      items.push({ id: spot.id, btn: itemBtn, haystack: norm(`${spot.label} ${spot.id}`) });
    }

    const emptyEl = document.createElement('div');
    emptyEl.className = 'teleport-empty';
    emptyEl.textContent = 'Sin resultados';
    emptyEl.style.display = 'none';
    listEl.appendChild(emptyEl);

    const filter = () => {
      const q = norm(searchEl.value.trim());
      let visible = 0;
      for (const it of items) {
        const match = !q || it.haystack.includes(q);
        it.btn.style.display = match ? '' : 'none';
        if (match) visible++;
      }
      emptyEl.style.display = visible === 0 ? '' : 'none';
    };

    const closePanel = () => panel.classList.add('hidden');

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = panel.classList.contains('hidden');
      document.getElementById('time-arc-panel')?.classList.add('hidden');
      panel.classList.toggle('hidden', !willOpen);
      if (willOpen) {
        searchEl.value = '';
        filter();
        requestAnimationFrame(() => searchEl.focus());
      }
    });

    searchEl.addEventListener('input', filter);
    searchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const q = norm(searchEl.value.trim());
        const first = items.find((it) => !q || it.haystack.includes(q));
        if (first) {
          this.teleportTo(first.id);
          closePanel();
          searchEl.blur();
        }
      } else if (e.key === 'Escape') {
        closePanel();
        searchEl.blur();
      }
    });

    document.addEventListener('pointerdown', (e) => {
      const t = e.target as Node | null;
      if (!panel.classList.contains('hidden') && t && !panel.contains(t) && t !== btn) {
        closePanel();
      }
    });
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
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.code === 'Escape') target.blur();
        return;
      }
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
        if (code === 'KeyL' && this.inVehicle && !this.inDrone && this.activeVehicle) {
          const mode = this.activeVehicle.cycleHeadlights();
          this.hud.setLightsLabel(mode);
        }
        if (code === 'KeyM') {
          this.sound.setMuted(!this.sound.muted);
          this.hud.setAudioMuted(this.sound.muted, this.sound.volume);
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
          this.saveStateToUrl();
        } else {
          this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.008, 3.5, 48);
        }
      },
      { passive: true }
    );

    this.initTeleportSearch();
    const vehicleSel = document.getElementById('vehicle-select') as HTMLSelectElement;
    this.syncVehicleSelect();
    vehicleSel.addEventListener('change', () => {
      const val = vehicleSel.value;
      if (val === 'drone') {
        if (!this.inDrone) this.toggleDroneMode();
      } else if (val === 'foot') {
        if (this.inDrone) {
          this.inVehicle = false;
          this.toggleDroneMode();
        } else if (this.inVehicle) {
          this.toggleEnterExitVehicle();
        }
      } else {
        const targetVeh =
          val === 'moto' ? this.moto : val === 'electric' ? this.electricCar : this.primaryCar;
        if (this.inDrone || !this.inVehicle || this.activeVehicle !== targetVeh) {
          this.switchToVehicle(targetVeh);
        }
      }
      this.syncVehicleSelect();
      vehicleSel.blur();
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
    document.getElementById('btn-time')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.timeArc.toggle();
    });
    document.getElementById('btn-lights')!.addEventListener('click', () => {
      if (this.inVehicle && !this.inDrone && this.activeVehicle) {
        const mode = this.activeVehicle.cycleHeadlights();
        this.hud.setLightsLabel(mode);
      }
    });
    document.getElementById('btn-cam')!.addEventListener('click', () => this.cycleCamera());
    const audioVol = document.getElementById('audio-volume') as HTMLInputElement;
    document.getElementById('btn-audio')!.addEventListener('click', () => {
      this.sound.unlock();
      if (this.sound.muted && this.sound.volume <= 0.01) {
        this.sound.setVolume(0.7);
      } else {
        this.sound.setMuted(!this.sound.muted);
      }
      this.hud.setAudioMuted(this.sound.muted, this.sound.volume);
    });
    audioVol.addEventListener('input', () => {
      this.sound.unlock();
      this.sound.setVolume(Number(audioVol.value) / 100);
      this.hud.setAudioMuted(this.sound.muted);
    });
    document.getElementById('btn-help')!.addEventListener('click', () => {
      document.getElementById('help-modal')!.classList.remove('hidden');
    });
    document.getElementById('btn-close-help')!.addEventListener('click', () => {
      document.getElementById('help-modal')!.classList.add('hidden');
    });

    this.setupSettingsModal();
    this.setupFullscreenButtons();
  }

  private setupFullscreenButtons() {
    const btnDesk = document.getElementById('btn-fullscreen');
    const btnMob = document.getElementById('btn-mobile-fs');

    const toggleFullscreen = async () => {
      const doc = document as Document & { webkitExitFullscreen?: () => Promise<void>; webkitFullscreenElement?: Element };
      const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
      const isFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);

      try {
        if (!isFs) {
          if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
          else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
          // Best-effort landscape lock on mobile when entering fullscreen
          const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
          orient?.lock?.('landscape').catch(() => {});
        } else {
          if (doc.exitFullscreen) await doc.exitFullscreen();
          else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
        }
      } catch {
        // Ignore if browser denies fullscreen/orientation lock
      }
    };

    const syncFsState = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      const active = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      for (const b of [btnDesk, btnMob]) {
        if (!b) continue;
        b.classList.toggle('active', active);
        b.textContent = active ? '⛶ Salir' : '⛶';
      }
    };

    btnDesk?.addEventListener('click', () => void toggleFullscreen());
    btnMob?.addEventListener('click', () => void toggleFullscreen());
    document.addEventListener('fullscreenchange', syncFsState);
    document.addEventListener('webkitfullscreenchange', syncFsState);
  }

  private applyGraphicsSettings(s: GraphicsSettings, persist = true) {
    this.gfxSettings = s;
    if (persist) saveGraphicsSettings(s);

    this.renderer.setPixelRatio(s.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    const shadowsOn = s.shadowQuality !== 'off';
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;
    if (shadowsOn) {
      this.renderer.shadowMap.type =
        s.shadowQuality === 'low'
          ? THREE.BasicShadowMap
          : s.shadowQuality === 'medium'
            ? THREE.PCFShadowMap
            : THREE.PCFSoftShadowMap;
      const mapSz = s.shadowQuality === 'low' ? 512 : s.shadowQuality === 'medium' ? 1024 : 2048;
      const d = s.shadowQuality === 'low' ? 55 : s.shadowQuality === 'medium' ? 75 : 120;
      if (this.sunLight.shadow.mapSize.x !== mapSz) {
        this.sunLight.shadow.mapSize.set(mapSz, mapSz);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }

    this.camera.far = s.drawDistance;
    this.camera.updateProjectionMatrix();
    if (this.skyDome) {
      const skyScale = Math.min(1, (s.drawDistance * 0.85) / 2400);
      this.skyDome.mesh.scale.setScalar(skyScale);
    }

    if (this.chunks) {
      this.chunks.applyGraphicsOptions({
        loadRadius: s.loadRadius,
        terrainSegments: s.terrainSegments,
        distantChunkShadows: s.distantChunkShadows,
      });
    }
    if (this.perfBoxEl) {
      this.perfBoxEl.classList.toggle('hidden', !s.showMetrics);
    }
  }

  private setupSettingsModal() {
    const modal = document.getElementById('settings-modal')!;
    const selPr = document.getElementById('set-pixel-ratio') as HTMLSelectElement;
    const selSegs = document.getElementById('set-terrain-segs') as HTMLSelectElement;
    const selShadow = document.getElementById('set-shadow-quality') as HTMLSelectElement;
    const rngLoad = document.getElementById('set-load-radius') as HTMLInputElement;
    const valLoad = document.getElementById('val-load-radius')!;
    const rngDraw = document.getElementById('set-draw-dist') as HTMLInputElement;
    const valDraw = document.getElementById('val-draw-dist')!;
    const chkDistShadow = document.getElementById('set-distant-shadows') as HTMLInputElement;
    const chkShowMetrics = document.getElementById('set-show-metrics') as HTMLInputElement;

    const syncUi = (s: GraphicsSettings) => {
      selPr.value = String(s.pixelRatio);
      selSegs.value = String(s.terrainSegments);
      selShadow.value = s.shadowQuality;
      rngLoad.value = String(s.loadRadius);
      valLoad.textContent = `${s.loadRadius} m`;
      rngDraw.value = String(s.drawDistance);
      valDraw.textContent = `${s.drawDistance} m`;
      chkDistShadow.checked = s.distantChunkShadows;
      chkShowMetrics.checked = s.showMetrics;
    };

    const readAndApply = () => {
      const next: GraphicsSettings = {
        pixelRatio: Number(selPr.value),
        terrainSegments: Number(selSegs.value),
        shadowQuality: selShadow.value as ShadowQuality,
        loadRadius: Number(rngLoad.value),
        drawDistance: Number(rngDraw.value),
        distantChunkShadows: chkDistShadow.checked,
        showMetrics: chkShowMetrics.checked,
      };
      valLoad.textContent = `${next.loadRadius} m`;
      valDraw.textContent = `${next.drawDistance} m`;
      this.applyGraphicsSettings(next);
    };

    document.getElementById('btn-settings')!.addEventListener('click', () => {
      syncUi(this.gfxSettings);
      modal.classList.remove('hidden');
    });
    document.getElementById('btn-close-settings')!.addEventListener('click', () => {
      modal.classList.add('hidden');
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });

    for (const el of [selPr, selSegs, selShadow, rngLoad, rngDraw, chkDistShadow, chkShowMetrics]) {
      el.addEventListener('change', readAndApply);
    }
    rngLoad.addEventListener('input', () => {
      valLoad.textContent = `${rngLoad.value} m`;
    });
    rngDraw.addEventListener('input', () => {
      valDraw.textContent = `${rngDraw.value} m`;
    });

    modal.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-preset') as 'chusta' | 'mobile' | 'balanced' | 'ultra';
        const next = getPresetSettings(preset);
        syncUi(next);
        this.applyGraphicsSettings(next);
      });
    });

    syncUi(this.gfxSettings);
  }

  private loop = () => {
    requestAnimationFrame(this.loop);

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    if (rawDt > 0) {
      this.smoothFps = THREE.MathUtils.lerp(this.smoothFps, 1 / rawDt, 0.08);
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
      Boolean(this.activeVehicle?.flipped),
      Boolean(this.activeVehicle?.autoTransmission ?? true)
    );

    if (this.inDrone) {
      const keyUp = (space || this.keys.has('KeyE') ? 1 : 0) -
        (this.keys.has('KeyQ') || this.keys.has('ControlLeft') || this.keys.has('ControlRight') ? 1 : 0);
      const droneUp = THREE.MathUtils.clamp(keyUp + m.droneAlt, -1, 1);
      const droneFwd = THREE.MathUtils.clamp((up ? 1 : 0) - (down ? 1 : 0) + m.moveY, -1, 1);
      const droneRight = THREE.MathUtils.clamp((right ? 1 : 0) - (left ? 1 : 0) - m.steer, -1, 1);
      // On mobile (or when actively flying with stick and not dragging mouse), gently steer droneYaw
      // so the chase camera always swings behind the direction the drone is moving!
      if (m.active && !this.isDragging && Math.abs(droneRight) > 0.12) {
        this.droneYaw -= droneRight * dt * 1.9;
      }
      this.drone.update(
        dt,
        {
          forward: m.active ? droneFwd : droneFwd,
          right: m.active ? droneRight * 0.25 : droneRight,
          up: droneUp,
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
        this.particles.spawnCollisionSparks(
          this.activeVehicle.crashPoint,
          this.activeVehicle.crashNormal,
          ci
        );
        for (let k = 0; k < 3; k++) {
          this.particles.spawnSmoke(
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
      this.sound.updateDrone(
        true,
        this.drone.speed,
        this.drone.accelLoad,
        droneUp,
        shift || m.handbrake
      );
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
        (wx, wz, refY) => this.chunks.sampleDriveHeight(wx, wz, refY),
        this.chunks.lastDriveSurface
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
          this.particles.spawnCollisionSparks(hitPos, hitNormal, Math.min(1.2, strength), sparkCount);
          const smokeCount = strength > 0.7 ? 4 : 1;
          for (let k = 0; k < smokeCount; k++) {
            this.particles.spawnSmoke(
              hitPos.x + (Math.random() - 0.5) * 1.1,
              hitPos.y + 0.2,
              hitPos.z + (Math.random() - 0.5) * 1.1
            );
          }
        },
        (wallStrength, wallPos) => {
          this.sound.playContainerCrash(wallStrength * 0.75);
          this.particles.spawnSmoke(wallPos.x, wallPos.y, wallPos.z);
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
          this.particles.spawnGlassShards(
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
            this.particles.spawnCollisionSparks(
              hitPos,
              hitNormal,
              Math.min(1.0, strength),
              Math.round(4 + strength * 12)
            );
          }
          this.cameraShake = Math.max(this.cameraShake, Math.min(1.15, 0.18 + strength * 0.78));
        }
      );

      // Solid tree trunk collisions: shake trunk/canopy, shower falling leaves & play wood/foliage hit!
      this.chunks.updateDynamicTrees(
        dt,
        this.activeVehicle.position,
        this.activeVehicle.heading,
        this.activeVehicle.velX,
        this.activeVehicle.velZ,
        this.activeVehicle.isMoto,
        (strength, canopyPos, isPalm) => {
          this.sound.playTreeHit(strength);
          this.particles.spawnLeafBurst(canopyPos, strength, isPalm);
          this.cameraShake = Math.max(this.cameraShake, Math.min(0.85, strength * 0.55));
        }
      );

      // Destructible wooden benches: smash into flying wood planks & iron legs with wood-breaking sound!
      this.chunks.updateDynamicBenches(
        this.activeVehicle.position,
        this.activeVehicle.heading,
        this.activeVehicle.velX,
        this.activeVehicle.velZ,
        this.activeVehicle.isMoto,
        (strength, benchPos, benchRotY) => {
          if (!this.activeVehicle) return;
          this.activeVehicle.applyObstacleImpact(strength * 0.42, benchPos);
          this.sound.playWoodBreak(strength);
          this.particles.spawnWoodSplinters(
            benchPos,
            benchRotY,
            this.activeVehicle.velX,
            this.activeVehicle.velZ,
            strength
          );
          this.cameraShake = Math.max(this.cameraShake, Math.min(0.75, 0.15 + strength * 0.42));
        }
      );

      // Knockable metal traffic signs, traffic lights, streetlamps, bollards & trash bins!
      this.chunks.updateDynamicPoles(
        dt,
        this.activeVehicle.position,
        this.activeVehicle.heading,
        this.activeVehicle.velX,
        this.activeVehicle.velZ,
        this.activeVehicle.isMoto,
        (strength, hitPos, hitNormal, massFactor) => {
          if (!this.activeVehicle) return;
          this.activeVehicle.applyObstacleImpact(strength * massFactor, hitPos);
          this.sound.playMetalPoleHit(strength);
          this.particles.spawnCollisionSparks(
            hitPos,
            hitNormal,
            Math.min(0.95, strength),
            Math.round(5 + strength * 10)
          );
          this.cameraShake = Math.max(
            this.cameraShake,
            Math.min(0.8, 0.12 + strength * massFactor * 0.6)
          );
        }
      );

      // Dynamic heavy (~1,250 kg) parked cars: real collision physics, slowdown, car-color debris, ferralla, sparks & glass!
      this.chunks.updateParkedCarHits(
        dt,
        this.activeVehicle.position,
        this.activeVehicle.heading,
        this.activeVehicle.velX,
        this.activeVehicle.velZ,
        this.activeVehicle.isMoto,
        (strength, hitPos, hitNormal, colorHex, pushOutX, pushOutZ) => {
          if (!this.activeVehicle) return;
          this.activeVehicle.position.x += pushOutX;
          this.activeVehicle.position.z += pushOutZ;
          this.activeVehicle.applyObstacleImpact(Math.min(1.45, strength * 1.15), hitPos);
          this.sound.playCrash(Math.min(1.0, strength));
          if (strength > 0.32) {
            this.sound.playGlassShatter(Math.min(1.05, 0.35 + strength * 0.55));
          }
          this.particles.spawnCollisionSparks(
            hitPos,
            hitNormal,
            Math.min(1.1, strength),
            Math.round(8 + strength * 16)
          );
          this.particles.spawnCarDebrisAndGlass(
            hitPos,
            this.activeVehicle.velX,
            this.activeVehicle.velZ,
            strength,
            colorHex
          );
          this.cameraShake = Math.max(this.cameraShake, Math.min(1.25, 0.16 + strength * 0.72));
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
            this.particles.spawnSmoke(bx, v.position.y, bz);
          } else {
            const rx = Math.cos(v.heading) * 0.85;
            const rz = -Math.sin(v.heading) * 0.85;
            const bx = v.position.x + Math.sin(v.heading) * 1.45;
            const bz = v.position.z + Math.cos(v.heading) * 1.45;
            // Dual rear tire drift smoke!
            this.particles.spawnSmoke(bx + rx, v.position.y, bz + rz);
            this.particles.spawnSmoke(bx - rx, v.position.y, bz - rz);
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
        this.particles.spawnCollisionSparks(
          this.activeVehicle.crashPoint,
          this.activeVehicle.crashNormal,
          ci
        );
        for (let k = 0; k < 3; k++) {
          this.particles.spawnSmoke(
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
        this.particles.spawnCollisionSparks(
          this.activeVehicle.crashPoint,
          this.activeVehicle.crashNormal,
          si,
          perFrame,
          this.activeVehicle.velX,
          this.activeVehicle.velZ
        );
      }

      this.sound.updateDrone(false, 0, 0, 0, false);
      if (this.activeVehicle && this.activeVehicle.stallEvent !== 'none') {
        if (this.activeVehicle.stallEvent === 'stall') {
          this.sound.playEngineStall();
          this.cameraShake = Math.max(this.cameraShake, 0.28);
        } else {
          this.sound.playEngineStart(this.activeVehicle.isMoto);
        }
        this.activeVehicle.stallEvent = 'none';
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
        this.activeVehicle.isMoto,
        this.activeVehicle.stalled,
        this.activeVehicle.luggingIntensity,
        this.chunks.lastDriveSurface,
        this.activeVehicle.airborne,
        this.activeVehicle.isElectric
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
        this.particles.spawnCollisionSparks(
          this.activeVehicle.crashPoint,
          this.activeVehicle.crashNormal,
          ci
        );
        for (let k = 0; k < 3; k++) {
          this.particles.spawnSmoke(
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

      this.sound.updateDrone(false, 0, 0, 0, false);
      this.sound.updateVehicle(false, 0, 0, false);
      focusPos = this.player.position;
      focusHeading = this.player.heading;
    }

    // Stream 1km x 1km chunks dynamically around player!
    this.chunks.update(dt, focusPos.x, focusPos.z);

    // Persist simulation state JSON in the URL every 5 seconds (replaceState, zero page reload)
    this.stateSaveTimer += dt;
    if (this.stateSaveTimer >= 5.0) {
      this.stateSaveTimer = 0;
      this.saveStateToUrl();
    }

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

    this.particles.update(dt, this.elevation);

    const sunDir =
      ((this.sunLight as unknown as { userData: { dir?: THREE.Vector3 } }).userData.dir) ||
      new THREE.Vector3(0.45, 0.78, 0.42);
    this.sunLight.position.copy(focusPos).addScaledVector(sunDir, 150);
    this.sunLight.target.position.copy(focusPos);
    this.sunLight.target.updateMatrixWorld();

    this.updateCamera(dt, focusPos, focusHeading);
    this.skyDome.mesh.position.copy(this.camera.position);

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

    if (this.gfxSettings.showMetrics && this.perfBoxEl) {
      this.perfTimer += dt;
      if (this.perfTimer >= 0.35) {
        this.perfTimer = 0;
        const info = this.renderer.info;
        const fps = Math.round(this.smoothFps);
        const ms = (1000 / Math.max(1, this.smoothFps)).toFixed(1);
        const trisK = Math.round(info.render.triangles / 1000);
        if (this.pmFpsEl) this.pmFpsEl.textContent = `${fps} FPS`;
        if (this.pmMsEl) this.pmMsEl.textContent = `${ms} ms/frame`;
        if (this.pmCallsEl) this.pmCallsEl.textContent = `${info.render.calls} draws`;
        if (this.pmTrisEl) this.pmTrisEl.textContent = `${trisK}k tris`;
        if (this.pmChunksEl) this.pmChunksEl.textContent = `${this.chunks.getLoadedChunkCount()} chunks`;
        if (this.pmMemEl) {
          const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
          this.pmMemEl.textContent = mem ? `${Math.round(mem.usedJSHeapSize / 1048576)} MB RAM` : '';
        }
      }
    }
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
        // Smooth chase behind quadcopter drone aligned with its travel direction
        const hSpeed = Math.hypot(this.drone.velocity.x, this.drone.velocity.z);
        if (!this.isDragging && hSpeed > 1.5) {
          const velYaw = Math.atan2(-this.drone.velocity.x, -this.drone.velocity.z);
          let diff = velYaw - this.droneYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          // Only smoothly swing behind forward/sideways motion (don't flip violently when reversing straight back)
          if (Math.abs(diff) < Math.PI * 0.65) {
            this.droneYaw += diff * Math.min(1, dt * 2.4);
          }
        }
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

    // Horizon-locked camera alignment when mobile tilt steering is active
    const targetTiltRoll =
      !this.inDrone && this.inVehicle && this.mobile.state.tiltActive
        ? this.mobile.state.tiltRollRad
        : 0;
    this.smoothTiltRoll = THREE.MathUtils.lerp(this.smoothTiltRoll, targetTiltRoll, Math.min(1, dt * 10));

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
        if (Math.abs(this.smoothTiltRoll) > 0.002) {
          this.camera.rotateZ(this.smoothTiltRoll);
        }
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
      // Gently lead camera yaw into turns when mobile tilt steering is active so cornering perspective stays centered
      const tiltLeadYaw =
        this.mobile.state.tiltActive && this.inVehicle ? -this.mobile.state.steer * 0.14 : 0;
      const yaw = heading + this.orbitYawOffset + tiltLeadYaw;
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
    if (this.cameraMode === 'chase' && Math.abs(this.smoothTiltRoll) > 0.002) {
      this.camera.rotateZ(this.smoothTiltRoll);
    }
  }
}

new BadalonaGame();
