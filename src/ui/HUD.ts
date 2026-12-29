import type { CameraMode, OSMRoad, TimeOfDay, WorldManifest } from '../types';
import { ElevationService } from '../world/ElevationService';
import type { RoadSegment } from '../world/ChunkBuilder';
import type { Vehicle } from '../entities/Vehicle';

export interface HUDUpdateState {
  x: number;
  z: number;
  heading: number;
  inVehicle: boolean;
  inDrone: boolean;
  droneSpeedKmh: number;
  droneAltAgl: number;
  droneSpeedScale: number;
  activeVehicle: Vehicle | null;
  nearbyVehicle: Vehicle | null;
  allVehicles: Vehicle[];
  trafficPositions: { x: number; z: number }[];
  namedSegments: RoadSegment[];
  activeRoads: OSMRoad[];
  isSprinting: boolean;
  isMoving: boolean;
  fps: number;
  loadedChunks: number;
}

/**
 * GTA-inspired HUD controller with pre-rendered 52.1 km² rotating metropolitan radar minimap
 * (Badalona, Santa Coloma, Sant Adrià, Montgat), live street lookup, WGS84 GPS & ICGC 2m LiDAR altitude.
 */
interface NeighborhoodData {
  barrios: { n: string; p: [number, number][] }[];
  municipios: { n: string; p: [number, number][] }[];
  points: { n: string; x: number; z: number; p: string }[];
}

interface MinimapRoad {
  t: string;
  br?: number;
  tu?: number;
  p: number[];
}

interface MinimapRoadsData {
  roads: MinimapRoad[];
}

export class HUD {
  private hudEl = document.getElementById('hud')!;
  private streetEl = document.getElementById('hud-street')!;
  private barrioEl = document.getElementById('hud-barrio')!;
  private gpsEl = document.getElementById('hud-gps')!;
  private elevEl = document.getElementById('hud-elev')!;
  private modeEl = document.getElementById('hud-mode')!;
  private fpsEl = document.getElementById('hud-fps')!;

  private vehicleHudEl = document.getElementById('vehicle-hud')!;
  private footHudEl = document.getElementById('foot-hud')!;
  private droneHudEl = document.getElementById('drone-hud')!;
  private droneSpeedEl = document.getElementById('hud-drone-speed')!;
  private droneAltEl = document.getElementById('hud-drone-alt')!;
  private vehicleSelect = document.getElementById('vehicle-select') as HTMLSelectElement;
  private vehicleHintEl = document.getElementById('hud-vehicle-hint')!;
  private speedEl = document.getElementById('hud-speed')!;
  private speedMobileEl = document.getElementById('hud-speed-m');
  private gearMobileEl = document.getElementById('hud-gear-m');
  private rpmMobileEl = document.getElementById('hud-rpm-m');
  private rpmBarMobileEl = document.getElementById('hud-rpm-bar-m');
  private topRightEl = document.getElementById('hud-top-right');
  private btnMobileMenu = document.getElementById('btn-mobile-menu');
  private rpmNumEl = document.getElementById('hud-rpm-num')!;
  private gearEl = document.getElementById('hud-gear')!;
  private turboPillEl = document.getElementById('hud-turbo-pill')!;
  private driveModeBtnEl = document.getElementById('btn-drive-mode')!;
  private rpmArcEl = document.getElementById('hud-rpm-arc') as unknown as SVGCircleElement;
  private rpmNeedleEl = document.getElementById('hud-rpm-needle') as unknown as SVGGElement;
  private shiftLedEls = Array.from(document.querySelectorAll('#hud-shift-leds .led')) as HTMLElement[];
  private gearStripEls = Array.from(document.querySelectorAll('#hud-gear-strip span')) as HTMLElement[];
  private vehicleNameEl = document.getElementById('hud-vehicle-name')!;
  private footStateEl = document.getElementById('hud-foot-state')!;

  private interactEl = document.getElementById('interact-prompt')!;
  private interactKeyEl = document.querySelector('#interact-prompt .key-cap') as HTMLElement;
  private interactTextEl = document.getElementById('interact-text')!;

  private minimapContainer = document.getElementById('minimap-container')!;
  private minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  private minimapCtx = this.minimapCanvas.getContext('2d')!;
  private northEl = document.getElementById('minimap-north')!;
  private minimapLabelEl = document.getElementById('minimap-label')!;
  private mapExpandedControls = document.getElementById('map-expanded-controls')!;
  private btnMapExpand = document.getElementById('btn-map-expand')!;
  private btnMapZoomIn = document.getElementById('btn-map-zoom-in')!;
  private btnMapZoomOut = document.getElementById('btn-map-zoom-out')!;
  private btnMapCenter = document.getElementById('btn-map-center')!;
  private btnMapClose = document.getElementById('btn-map-close')!;

  private btnTime = document.getElementById('btn-time')!;
  private btnLights = document.getElementById('btn-lights')!;
  private btnCam = document.getElementById('btn-cam')!;
  private btnAudio = document.getElementById('btn-audio')!;
  private audioVolEl = document.getElementById('audio-volume') as HTMLInputElement | null;

  private mapBuffer: HTMLCanvasElement;
  private mapMinX = -4000;
  private mapMinZ = -3600;
  private mapSpan = 8000;
  private mapPx = 2048;
  private minimapRoadsBaked = false;

  private elevation!: ElevationService;
  private neighborhoods: NeighborhoodData | null = null;
  private streetTimer = 0;
  private minimapWide = false;
  private smoothPxPerM = 0.68;
  private minimapExpanded = false;
  private mapPanX = 0;
  private mapPanZ = 0;
  private mapExpandedPxPerM = 0.12;
  private lastPlayerX = 0;
  private lastPlayerZ = 0;
  private mapDragging = false;
  private mapDragMoved = false;
  private mapLastPointerX = 0;
  private mapLastPointerY = 0;

  private static readonly MAP_LANDMARKS: { x: number; z: number; tag: string; color: string }[] = [
    { x: 1083, z: -439, tag: 'L2', color: '#a855f7' }, // Metro Pompeu Fabra
    { x: 1318, z: -195, tag: 'R1', color: '#38bdf8' }, // Estació Rodalies Badalona
    { x: 1176, z: -635, tag: 'Vila', color: '#f59e0b' }, // Plaça de la Vila
    { x: 1030, z: 270, tag: 'Pier', color: '#06b6d4' }, // Pont del Petroli
    { x: 688, z: 1100, tag: 'Port', color: '#38bdf8' }, // Port de Badalona
    { x: -114, z: 205, tag: 'Olímp', color: '#f97316' }, // Palau Olímpic
    { x: 20, z: 1840, tag: '3X', color: '#ef4444' }, // Les Tres Xemeneies
    { x: -2107, z: -826, tag: 'SCG', color: '#22c55e' }, // Santa Coloma
    { x: 3222, z: -2085, tag: 'MGT', color: '#eab308' }, // Montgat
    { x: -910, z: 3701, tag: 'Fòrum', color: '#06b6d4' }, // Parc del Fòrum
    { x: -3872, z: 4547, tag: 'Glòries', color: '#a855f7' }, // Plaça de les Glòries
    { x: -4932, z: 4525, tag: 'Sagrada', color: '#f43f5e' }, // Sagrada Família
    { x: -3596, z: 7074, tag: 'BCNeta', color: '#38bdf8' }, // Barceloneta
    { x: -5299, z: 6373, tag: 'Pl.Cat', color: '#f59e0b' }, // Plaça Catalunya
    { x: -5691, z: 8978, tag: 'Montjuïc', color: '#22c55e' }, // Montjuïc
    { x: -9237, z: 7052, tag: 'CampNou', color: '#3b82f6' }, // Camp Nou
    { x: -9588, z: 2421, tag: 'Tibidabo', color: '#ec4899' }, // Tibidabo
    { x: -5466, z: 10715, tag: 'PortBCN', color: '#06b6d4' }, // Port de Barcelona
  ];

  constructor() {
    this.mapBuffer = document.createElement('canvas');
    this.mapBuffer.width = this.mapPx;
    this.mapBuffer.height = this.mapPx;
    this.buildRaceGaugeTicks();
    this.minimapCanvas.style.pointerEvents = 'auto';
    this.minimapCanvas.style.cursor = 'pointer';
    this.minimapCanvas.title = 'Clic para cambiar zoom del minimapa';
    this.minimapCanvas.addEventListener('click', () => {
      if (this.mapDragMoved) {
        this.mapDragMoved = false;
        return;
      }
      if (!this.minimapExpanded) {
        this.minimapWide = !this.minimapWide;
      }
    });

    this.btnMapExpand.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleMinimapExpanded();
    });
    this.btnMapClose.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleMinimapExpanded(false);
    });
    this.btnMapZoomIn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.mapExpandedPxPerM = Math.min(1.15, this.mapExpandedPxPerM * 1.4);
    });
    this.btnMapZoomOut.addEventListener('click', (e) => {
      e.stopPropagation();
      this.mapExpandedPxPerM = Math.max(0.032, this.mapExpandedPxPerM / 1.4);
    });
    this.btnMapCenter.addEventListener('click', (e) => {
      e.stopPropagation();
      this.mapPanX = this.lastPlayerX;
      this.mapPanZ = this.lastPlayerZ;
    });

    this.minimapCanvas.addEventListener('pointerdown', (e) => {
      if (!this.minimapExpanded) return;
      this.mapDragging = true;
      this.mapDragMoved = false;
      this.mapLastPointerX = e.clientX;
      this.mapLastPointerY = e.clientY;
      this.minimapCanvas.setPointerCapture(e.pointerId);
    });
    this.minimapCanvas.addEventListener('pointermove', (e) => {
      if (!this.minimapExpanded || !this.mapDragging) return;
      const dx = e.clientX - this.mapLastPointerX;
      const dy = e.clientY - this.mapLastPointerY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this.mapDragMoved = true;
      this.mapLastPointerX = e.clientX;
      this.mapLastPointerY = e.clientY;
      const rect = this.minimapCanvas.getBoundingClientRect();
      const canvasScale = this.minimapCanvas.width / Math.max(1, rect.width);
      this.mapPanX = Math.max(
        this.mapMinX,
        Math.min(this.mapMinX + this.mapSpan, this.mapPanX - (dx * canvasScale) / this.mapExpandedPxPerM)
      );
      this.mapPanZ = Math.max(
        this.mapMinZ,
        Math.min(this.mapMinZ + this.mapSpan, this.mapPanZ - (dy * canvasScale) / this.mapExpandedPxPerM)
      );
    });
    const endMapDrag = () => {
      this.mapDragging = false;
    };
    this.minimapCanvas.addEventListener('pointerup', endMapDrag);
    this.minimapCanvas.addEventListener('pointercancel', endMapDrag);

    this.minimapCanvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.minimapExpanded) return;
        e.preventDefault();
        e.stopPropagation();
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        this.mapExpandedPxPerM = Math.max(0.032, Math.min(1.15, this.mapExpandedPxPerM * factor));
      },
      { passive: false }
    );

    this.minimapContainer.addEventListener('click', (e) => {
      if (this.minimapExpanded && e.target === this.minimapContainer) {
        this.toggleMinimapExpanded(false);
      }
    });

    this.btnMobileMenu?.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = this.topRightEl?.classList.toggle('menu-open') ?? false;
      if (this.btnMobileMenu) {
        this.btnMobileMenu.textContent = open ? '✕ Cerrar' : '☰ Opciones';
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        this.toggleMinimapExpanded();
      } else if (e.key === 'Escape' && this.minimapExpanded) {
        this.toggleMinimapExpanded(false);
      }
    });
  }

  private toggleMinimapExpanded(force?: boolean) {
    this.minimapExpanded = force !== undefined ? force : !this.minimapExpanded;
    this.minimapContainer.classList.toggle('expanded', this.minimapExpanded);
    this.mapExpandedControls.classList.toggle('hidden', !this.minimapExpanded);
    this.mapExpandedControls.style.display = this.minimapExpanded ? 'flex' : 'none';
    const size = this.minimapExpanded ? 720 : 210;
    this.minimapCanvas.width = size;
    this.minimapCanvas.height = size;
    if (this.minimapExpanded) {
      this.mapPanX = this.lastPlayerX;
      this.mapPanZ = this.lastPlayerZ;
      this.minimapLabelEl.textContent = 'BADALONA · ARRASTRA / RUEDA';
      this.btnMapExpand.textContent = '✕';
      this.btnMapExpand.title = 'Cerrar mapa (Tab / Esc)';
      this.minimapCanvas.title = 'Arrastra para mover y usa la rueda para zoom';
    } else {
      this.minimapLabelEl.textContent = 'BADALONA · 1:1';
      this.btnMapExpand.textContent = '⤢';
      this.btnMapExpand.title = 'Expandir mapa completo (Tab)';
      this.minimapCanvas.title = 'Clic para cambiar zoom del minimapa';
    }
  }

  /**
   * Populates crisp SVG major/minor tachometer ticks and 0..8 (x1000 RPM) labels
   * around the 270-degree motorsport dial (-135 deg to +135 deg).
   */
  private buildRaceGaugeTicks() {
    const group = document.getElementById('hud-gauge-ticks');
    if (!group) return;
    const ns = 'http://www.w3.org/2000/svg';
    const cx = 110;
    const cy = 110;
    const maxK = 8.5;

    for (let step = 0; step <= 17; step++) {
      const k = step * 0.5; // 0, 0.5, 1, ..., 8.5
      const frac = k / maxK;
      const angleDeg = -135 + frac * 270;
      const rad = ((angleDeg - 90) * Math.PI) / 180;
      const isMajor = step % 2 === 0;
      const isRed = k >= 7.0;

      const rOuter = 94;
      const rInner = isMajor ? 83 : 88;
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', String((cx + Math.cos(rad) * rInner).toFixed(1)));
      line.setAttribute('y1', String((cy + Math.sin(rad) * rInner).toFixed(1)));
      line.setAttribute('x2', String((cx + Math.cos(rad) * rOuter).toFixed(1)));
      line.setAttribute('y2', String((cy + Math.sin(rad) * rOuter).toFixed(1)));
      line.setAttribute('stroke', isRed ? '#ef4444' : isMajor ? '#e2e8f0' : 'rgba(148,163,184,0.45)');
      line.setAttribute('stroke-width', isMajor ? '2' : '1.2');
      group.appendChild(line);

      if (isMajor && k <= 8) {
        const rLabel = 70;
        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', String((cx + Math.cos(rad) * rLabel).toFixed(1)));
        text.setAttribute('y', String((cy + Math.sin(rad) * rLabel).toFixed(1)));
        if (isRed) text.setAttribute('class', 'red');
        text.textContent = String(k);
        group.appendChild(text);
      }
    }
  }

  public init(manifest: WorldManifest, elevation: ElevationService) {
    this.elevation = elevation;
    const bounds = elevation.getBounds();
    this.mapMinX = bounds.minX;
    this.mapMinZ = bounds.minZ;
    this.mapSpan = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);

    this.bakeMetropolitanMinimap(manifest, elevation);
    this.hudEl.classList.remove('hidden');

    fetch(`${import.meta.env.BASE_URL}data/neighborhoods.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: NeighborhoodData | null) => {
        if (data) this.neighborhoods = data;
      })
      .catch(() => {});

    fetch(`${import.meta.env.BASE_URL}data/minimap-roads.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: MinimapRoadsData | null) => {
        if (data?.roads?.length) {
          this.bakeAllMinimapRoads(data.roads);
          this.minimapRoadsBaked = true;
        }
      })
      .catch(() => {});
  }

  private worldToBuf(x: number, z: number): [number, number] {
    const u = (x - this.mapMinX) / this.mapSpan;
    const v = (z - this.mapMinZ) / this.mapSpan;
    return [u * this.mapPx, v * this.mapPx];
  }

  private bakeMetropolitanMinimap(manifest: WorldManifest, elevation: ElevationService) {
    const ctx = this.mapBuffer.getContext('2d')!;
    const size = this.mapPx;

    ctx.fillStyle = '#0e2840';
    ctx.fillRect(0, 0, size, size);

    // Topographic shading from real ICGC 2m LiDAR elevation!
    const step = 6;
    for (let py = 0; py < size; py += step) {
      for (let px = 0; px < size; px += step) {
        const wx = this.mapMinX + (px / size) * this.mapSpan;
        const wz = this.mapMinZ + (py / size) * this.mapSpan;
        const h = elevation.getRealAltitudeMeters(wx, wz);
        if (h > 0.2) {
          const shade = Math.min(58, Math.floor(h * 0.35));
          const isHill = h > 75;
          ctx.fillStyle = isHill
            ? `rgb(${26 + Math.floor(shade * 0.4)}, ${46 + Math.floor(shade * 0.6)}, ${34 + Math.floor(shade * 0.3)})`
            : `rgb(${26 + shade}, ${34 + shade}, ${48 + shade})`;
          ctx.fillRect(px, py, step, step);
        }
      }
    }

    // Riu Besòs & waterways
    ctx.strokeStyle = '#1d7a99';
    ctx.fillStyle = '#1d7a99';
    ctx.lineWidth = 4;
    for (const ww of manifest.waterways || []) {
      if (ww.p.length < 2) continue;
      ctx.beginPath();
      const [x0, y0] = this.worldToBuf(ww.p[0][0], ww.p[0][1]);
      ctx.moveTo(x0, y0);
      for (let i = 1; i < ww.p.length; i++) {
        const [x, y] = this.worldToBuf(ww.p[i][0], ww.p[i][1]);
        ctx.lineTo(x, y);
      }
      if (ww.a) {
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.stroke();
      }
    }

    // Metropolitan highway backbone (C-31, B-20, N-II, primary & secondary avenues)
    for (const r of manifest.highways || []) {
      if (r.p.length < 2) continue;
      if (r.br) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.95)';
        ctx.lineWidth = 2.6;
      } else if (r.tu) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 2.2;
      } else if (r.t === 'motorway' || r.t === 'trunk') {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
        ctx.lineWidth = 2.4;
      } else {
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
        ctx.lineWidth = 1.6;
      }
      ctx.beginPath();
      const [x0, y0] = this.worldToBuf(r.p[0][0], r.p[0][1]);
      ctx.moveTo(x0, y0);
      for (let i = 1; i < r.p.length; i++) {
        const [x, y] = this.worldToBuf(r.p[i][0], r.p[i][1]);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  /**
   * Paints the full pre-baked metropolitan road network onto this.mapBuffer
   * using the same 4-tier GTA styling as drawMinimap().
   */
  private bakeAllMinimapRoads(roads: MinimapRoad[]) {
    const ctx = this.mapBuffer.getContext('2d')!;
    const scale = this.mapPx / this.mapSpan;
    const minX = this.mapMinX;
    const minZ = this.mapMinZ;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawBakedLayer = (
      filter: (t: string) => boolean,
      stroke: string,
      widthPx: number,
      casingStroke: string
    ) => {
      ctx.beginPath();
      for (let i = 0; i < roads.length; i++) {
        const r = roads[i];
        if (!filter(r.t) || r.p.length < 4) continue;
        ctx.moveTo((r.p[0] - minX) * scale, (r.p[1] - minZ) * scale);
        for (let j = 2; j < r.p.length; j += 2) {
          ctx.lineTo((r.p[j] - minX) * scale, (r.p[j + 1] - minZ) * scale);
        }
      }
      ctx.strokeStyle = casingStroke;
      ctx.lineWidth = widthPx + 1.0;
      ctx.stroke();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = widthPx;
      ctx.stroke();
    };

    drawBakedLayer(
      (t) => t === 'residential' || t === 'unclassified' || t === 'living_street' || t === 'service',
      '#7b8ca3',
      1.2,
      'rgba(10, 18, 30, 0.7)'
    );
    drawBakedLayer(
      (t) => t === 'tertiary' || t === 'secondary',
      '#cbd5e1',
      1.7,
      'rgba(10, 18, 30, 0.85)'
    );
    drawBakedLayer(
      (t) => t === 'primary',
      '#f8fafc',
      2.1,
      '#0f172a'
    );
    drawBakedLayer(
      (t) => t === 'motorway' || t === 'trunk' || t === 'motorway_link',
      '#f59e0b',
      2.4,
      '#451a03'
    );

    ctx.restore();
  }

  public setTimeLabel(mode: TimeOfDay) {
    this.btnTime.textContent =
      mode === 'day' ? '☀️ Día' : mode === 'sunset' ? '🌅 Tarde' : '🌙 Noche';
  }

  public setTimeClock(minutes: number) {
    const h = Math.floor(minutes / 60) % 24;
    const m = Math.floor(minutes % 60);
    const clock = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const hour = minutes / 60;
    const icon = hour >= 7.5 && hour < 17.5 ? '☀️' : hour >= 5.5 && hour < 20.5 ? '🌅' : '🌙';
    this.btnTime.textContent = `${icon} ${clock}`;
  }

  public setLightsLabel(mode: 0 | 1 | 2) {
    this.btnLights.textContent =
      mode === 0 ? '💡 Off' : mode === 1 ? '💡 Cortas' : '🔵 Largas';
    this.btnLights.style.borderColor =
      mode === 2 ? 'rgba(56, 189, 248, 0.9)' : mode === 1 ? 'rgba(250, 204, 21, 0.75)' : '';
  }

  public setCameraLabel(mode: CameraMode) {
    this.btnCam.textContent =
      mode === 'chase' ? '🎥 3ª Pers.' : mode === 'cockpit' ? '🏎️ Interior' : '🦅 Águila';
  }

  public setAudioMuted(muted: boolean, volume?: number) {
    this.btnAudio.textContent = muted ? '🔇' : '🔊';
    if (this.audioVolEl && typeof volume === 'number') {
      this.audioVolEl.value = String(muted ? 0 : Math.round(volume * 100));
    }
  }

  public update(dt: number, state: HUDUpdateState) {
    const ll = this.elevation.xzToLatLon(state.x, state.z);
    const altM = Math.max(0, Math.round(this.elevation.getRealAltitudeMeters(state.x, state.z)));
    this.gpsEl.textContent = `${ll.lat.toFixed(4)}° N, ${ll.lon.toFixed(4)}° E`;
    this.elevEl.textContent = `ICGC LiDAR 2m: ${altM} m`;
    this.fpsEl.textContent = `${Math.round(state.fps)} FPS · ${state.loadedChunks} chunks`;

    this.streetTimer += dt;
    if (this.streetTimer >= 0.35) {
      this.streetTimer = 0;
      this.streetEl.textContent = this.findNearestStreet(state.x, state.z, state.namedSegments);
      this.barrioEl.textContent = this.findBarrioAndCity(state.x, state.z);
    }

    const ridingMoto = Boolean(!state.inDrone && state.inVehicle && state.activeVehicle?.isMoto);
    const targetMode = state.inDrone ? 'drone' : ridingMoto ? 'moto' : 'car';
    if (this.vehicleSelect && this.vehicleSelect.value !== targetMode) {
      this.vehicleSelect.value = targetMode;
    }

    if (state.inDrone) {
      this.vehicleHudEl.classList.add('hidden');
      this.footHudEl.classList.add('hidden');
      this.droneHudEl.classList.remove('hidden');
      this.interactEl.classList.add('hidden');
      const scaleFmt = state.droneSpeedScale < 0.1
        ? state.droneSpeedScale.toFixed(2)
        : state.droneSpeedScale.toFixed(1);
      this.modeEl.textContent = `🚁 DRON LIBRE · Vel ×${scaleFmt}`;
      this.droneSpeedEl.textContent = String(Math.round(state.droneSpeedKmh));
      this.droneAltEl.textContent = `${Math.round(state.droneAltAgl)}m`;
    } else if (state.inVehicle && state.activeVehicle) {
      const v = state.activeVehicle;
      this.setLightsLabel(v.headlightMode);
      this.vehicleHudEl.classList.remove('hidden');
      this.footHudEl.classList.add('hidden');
      this.droneHudEl.classList.add('hidden');
      const vIcon = v.isMoto ? '🏍️' : v.sportMode ? '🏎️' : '🚗';
      this.modeEl.textContent = v.stalled
        ? `⚠️ MOTOR CALADO · ${v.name}`
        : v.turboActive
          ? `🔥 TURBO NITRO · ${v.name}`
          : v.wheelieActive
            ? `🔥 CABALLITO · ${v.name}`
            : v.sportMode
              ? `${vIcon} SPORT · ${v.name}`
              : `${vIcon} NORMAL · ${v.name}`;
      this.driveModeBtnEl.textContent = 'SPORT';
      this.driveModeBtnEl.classList.toggle('sport', v.sportMode);
      this.driveModeBtnEl.setAttribute('aria-pressed', String(v.sportMode));
      this.vehicleHintEl.textContent = v.isMoto
        ? '[X] Normal/Sport · [Espacio] Derrape · [Shift+W] Caballito · [Q/E] Marchas · [B] Coche'
        : '[X] Normal/Sport · [Q/E] Marchas · [B] Moto · [F] Bajar · [Espacio] Derrape';

      const kmh = Math.round(Math.abs(v.speed) * 3.6);
      this.speedEl.textContent = String(kmh);
      this.rpmNumEl.textContent = `${v.rpmValue.toLocaleString('es-ES')} RPM`;
      this.gearEl.textContent = v.gear;

      const atRedline = v.rpm > 0.91 && v.gearNum >= 1;
      this.gearEl.style.background = atRedline
        ? 'rgba(239, 68, 68, 0.35)'
        : v.turboActive
          ? 'rgba(56, 189, 248, 0.28)'
          : '';
      this.gearEl.style.borderColor = atRedline ? '#ef4444' : v.turboActive ? '#38bdf8' : '';
      this.gearEl.style.color = atRedline ? '#fca5a5' : v.turboActive ? '#7dd3fc' : '';

      // Update 270-degree Tachometer Arc, Needle & F1 Shift LEDs (8.5k car redline / 13.8k sportbike redline!)
      const maxRpmDial = v.isMoto ? 13800 : 8500;
      const rpmFrac = Math.min(1, Math.max(0, v.rpmValue / maxRpmDial));
      const arcSpan = 395.84;
      this.rpmArcEl.setAttribute('stroke-dashoffset', (arcSpan * (1 - rpmFrac)).toFixed(1));
      this.rpmArcEl.setAttribute('stroke', v.turboActive ? 'url(#rpm-turbo-grad)' : 'url(#rpm-arc-grad)');
      const needleAngle = -135 + rpmFrac * 270;
      this.rpmNeedleEl.setAttribute('transform', `rotate(${needleAngle.toFixed(1)} 110 110)`);

      if (this.speedMobileEl) this.speedMobileEl.textContent = String(kmh);
      if (this.gearMobileEl) this.gearMobileEl.textContent = v.gear;
      if (this.rpmMobileEl) this.rpmMobileEl.textContent = `${v.rpmValue.toLocaleString('es-ES')} RPM`;
      if (this.rpmBarMobileEl) {
        this.rpmBarMobileEl.style.width = `${(rpmFrac * 100).toFixed(1)}%`;
        this.rpmBarMobileEl.classList.toggle('turbo', v.turboActive);
        this.rpmBarMobileEl.classList.toggle('redline', atRedline && !v.turboActive);
      }

      this.turboPillEl.classList.toggle('hidden', !v.turboActive);
      this.vehicleHudEl.classList.toggle('turbo-mode', v.turboActive);
      this.vehicleHudEl.classList.toggle('redline-mode', atRedline && !v.turboActive);

      // F1-style shift LEDs illuminate progressively from 55% to 95% RPM
      for (let i = 0; i < this.shiftLedEls.length; i++) {
        const threshold = 0.52 + (i / (this.shiftLedEls.length - 1)) * 0.41;
        this.shiftLedEls[i].classList.toggle('on', rpmFrac >= threshold);
      }

      for (const el of this.gearStripEls) {
        const raw = el.dataset.g;
        if (raw === 'auto') {
          el.classList.toggle('auto-on', v.autoTransmission);
          continue;
        }
        const g = Number(raw);
        const isActive = g === v.gearNum;
        el.classList.toggle('active', isActive);
        el.classList.toggle('redline', isActive && atRedline);
        el.classList.toggle('turbo', isActive && !atRedline && v.turboActive);
      }
      this.vehicleNameEl.textContent = v.name;
      if (v.flipped) {
        this.interactEl.classList.remove('hidden');
        this.interactKeyEl.textContent = 'R';
        this.interactTextEl.textContent = v.isMoto ? 'Levantar moto' : 'Enderezar coche';
      } else if (v.stalled) {
        this.interactEl.classList.remove('hidden');
        this.interactKeyEl.textContent = 'Q';
        this.interactTextEl.textContent = 'Motor calado · Baja a 1ª o pulsa [G] Auto';
      } else {
        this.interactEl.classList.add('hidden');
      }
    } else {
      this.vehicleHudEl.classList.add('hidden');
      this.footHudEl.classList.remove('hidden');
      this.droneHudEl.classList.add('hidden');
      this.modeEl.textContent = '🚶 A PIE · Modo GTA';
      this.footStateEl.textContent = state.isSprinting
        ? 'Esprintando'
        : state.isMoving
          ? 'Caminando'
          : 'En reposo';

      if (state.nearbyVehicle) {
        this.interactEl.classList.remove('hidden');
        this.interactKeyEl.textContent = 'F';
        this.interactTextEl.textContent = `Entrar en ${state.nearbyVehicle.name}`;
      } else {
        this.interactEl.classList.add('hidden');
      }
    }

    this.drawMinimap(state);
  }

  private pointInPoly(x: number, z: number, pts: [number, number][]): boolean {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, zi] = pts[i];
      const [xj, zj] = pts[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }

  private findBarrioAndCity(x: number, z: number): string {
    if (!this.neighborhoods) return 'Badalona · Barcelonès Nord';

    let municipio = '';
    for (const m of this.neighborhoods.municipios) {
      if (this.pointInPoly(x, z, m.p)) {
        municipio = m.n;
        break;
      }
    }

    let barrio = '';
    for (const b of this.neighborhoods.barrios) {
      if (this.pointInPoly(x, z, b.p)) {
        barrio = b.n;
        break;
      }
    }

    // Fallback to nearest official OSM neighborhood node (covers all Badalona & Santa Coloma barrios!)
    if (!barrio) {
      let bestDistSq = 1200 * 1200;
      for (const pt of this.neighborhoods.points) {
        const dSq = (x - pt.x) ** 2 + (z - pt.z) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          barrio = pt.n;
        }
      }
    }

    if (barrio && municipio && barrio.toLowerCase() !== municipio.toLowerCase()) {
      return `${barrio} · ${municipio}`;
    }
    return barrio || municipio || 'Badalona · Barcelonès Nord';
  }

  private findNearestStreet(x: number, z: number, namedSegments: RoadSegment[]): string {
    if (Math.hypot(x - 1083.1, z - 320.6) < 95) {
      return 'Pont del Petroli · Platja de Badalona';
    }
    if (Math.hypot(x - 108.5, z - 1809.0) < 160) {
      return 'Les Tres Xemeneies · Sant Adrià de Besòs';
    }

    let bestDistSq = 55 * 55;
    let bestName = 'Badalona · Barcelonès Nord';

    for (const seg of namedSegments) {
      const abx = seg.bx - seg.ax;
      const abz = seg.bz - seg.az;
      const lenSq = abx * abx + abz * abz;
      let t = 0;
      if (lenSq > 1e-4) {
        t = ((x - seg.ax) * abx + (z - seg.az) * abz) / lenSq;
        t = Math.max(0, Math.min(1, t));
      }
      const px = seg.ax + t * abx;
      const pz = seg.az + t * abz;
      const dSq = (x - px) ** 2 + (z - pz) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestName = seg.name;
      }
    }
    return bestName;
  }

  private drawMinimap(state: HUDUpdateState) {
    this.lastPlayerX = state.x;
    this.lastPlayerZ = state.z;
    if (this.minimapContainer) return;

    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const halfW = w * 0.5;
    const halfH = h * 0.5;

    // Speed-adaptive GPS zoom in compact mode, or free pan/zoom in expanded mode
    const speedKmh = state.inVehicle && state.activeVehicle ? Math.abs(state.activeVehicle.speed) * 3.6 : 0;
    const basePxPerM = this.minimapWide ? 0.28 : 0.72 - Math.min(0.34, (speedKmh / 240) * 0.34);
    this.smoothPxPerM += (basePxPerM - this.smoothPxPerM) * 0.12;
    const pxPerM = this.minimapExpanded ? this.mapExpandedPxPerM : this.smoothPxPerM;
    const centerX = this.minimapExpanded ? this.mapPanX : state.x;
    const centerZ = this.minimapExpanded ? this.mapPanZ : state.z;
    const rotAngle = this.minimapExpanded ? 0 : state.heading;
    const viewRadius = (Math.hypot(halfW, halfH) / pxPerM) + 45;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a2540';
    ctx.fillRect(0, 0, w, h);

    // 1. Pre-baked topographic & coastline background aligned cleanly to pxPerM
    const [bufPx, bufPy] = this.worldToBuf(centerX, centerZ);
    const bufScale = (this.mapSpan / this.mapPx) * pxPerM;

    ctx.save();
    ctx.translate(halfW, halfH);
    ctx.rotate(rotAngle);

    ctx.save();
    ctx.scale(bufScale, bufScale);
    ctx.drawImage(this.mapBuffer, -bufPx, -bufPy);
    ctx.restore();

    // 2. Crisp LIVE GTA-style vector street network (skipped when pre-baked unless zoomed close)
    if (!this.minimapRoadsBaked || pxPerM > 0.45) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const drawRoadLayer = (
        filter: (t: string) => boolean,
        stroke: string,
        widthPx: number,
        casingStroke?: string
      ) => {
        ctx.beginPath();
        for (let i = 0; i < state.activeRoads.length; i++) {
          const r = state.activeRoads[i];
          if (!filter(r.t) || r.p.length < 2) continue;
          // Quick reject by first/last point distance
          const p0 = r.p[0];
          const pLast = r.p[r.p.length - 1];
          if (
            Math.abs(p0[0] - centerX) > viewRadius &&
            Math.abs(pLast[0] - centerX) > viewRadius
          ) {
            continue;
          }
          if (
            Math.abs(p0[1] - centerZ) > viewRadius &&
            Math.abs(pLast[1] - centerZ) > viewRadius
          ) {
            continue;
          }
          ctx.moveTo((p0[0] - centerX) * pxPerM, (p0[1] - centerZ) * pxPerM);
          for (let j = 1; j < r.p.length; j++) {
            ctx.lineTo((r.p[j][0] - centerX) * pxPerM, (r.p[j][1] - centerZ) * pxPerM);
          }
        }
        if (casingStroke) {
          ctx.strokeStyle = casingStroke;
          ctx.lineWidth = widthPx + 2.2;
          ctx.stroke();
        }
        ctx.strokeStyle = stroke;
        ctx.lineWidth = widthPx;
        ctx.stroke();
      };

      // Local residential / living / service streets (previously completely invisible!)
      drawRoadLayer(
        (t) => t === 'residential' || t === 'unclassified' || t === 'living_street' || t === 'service',
        '#7b8ca3',
        Math.max(2.0, 4.6 * pxPerM),
        'rgba(10, 18, 30, 0.7)'
      );
      // Tertiary & Secondary avenues
      drawRoadLayer(
        (t) => t === 'tertiary' || t === 'secondary',
        '#cbd5e1',
        Math.max(2.8, 6.8 * pxPerM),
        'rgba(10, 18, 30, 0.85)'
      );
      // Primary arteries
      drawRoadLayer(
        (t) => t === 'primary',
        '#f8fafc',
        Math.max(3.6, 8.2 * pxPerM),
        '#0f172a'
      );
      // C-31 / B-20 Motorways & Trunks
      drawRoadLayer(
        (t) => t === 'motorway' || t === 'trunk' || t === 'motorway_link',
        '#f59e0b',
        Math.max(4.2, 9.5 * pxPerM),
        '#451a03'
      );
    }

    // 3. Landmark GPS pins (R1, L2 Pompeu Fabra, Port, Pier, Olímpic, 3X...)
    for (const lm of HUD.MAP_LANDMARKS) {
      const lx = (lm.x - centerX) * pxPerM;
      const lz = (lm.z - centerZ) * pxPerM;
      if (!this.minimapExpanded && Math.hypot(lx, lz) > halfW - 6) continue;
      if (this.minimapExpanded && (Math.abs(lx) > halfW - 10 || Math.abs(lz) > halfH - 10)) continue;
      ctx.save();
      ctx.translate(lx, lz);
      ctx.rotate(-rotAngle); // Keep landmark tags upright!
      ctx.fillStyle = lm.color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, this.minimapExpanded ? 5.2 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = this.minimapExpanded ? '800 11px Inter, sans-serif' : '800 8.5px Inter, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(lm.tag, 0, this.minimapExpanded ? -8 : -6.5);
      ctx.restore();
    }

    // 4. AI Traffic blips
    ctx.fillStyle = 'rgba(248, 250, 252, 0.82)';
    for (const tc of state.trafficPositions) {
      const tx = (tc.x - centerX) * pxPerM;
      const tz = (tc.z - centerZ) * pxPerM;
      if (Math.abs(tx) > halfW || Math.abs(tz) > halfH) continue;
      ctx.beginPath();
      ctx.arc(tx, tz, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Player-drivable parked vehicles (Taxi yellow, SUV/Supercar cyan)
    for (const v of state.allVehicles) {
      if (state.inVehicle && v === state.activeVehicle) continue;
      const vx = (v.position.x - centerX) * pxPerM;
      const vz = (v.position.z - centerZ) * pxPerM;
      if (Math.abs(vx) > halfW || Math.abs(vz) > halfH) continue;
      ctx.fillStyle = v.preset === 'taxi' ? '#facc15' : '#38bdf8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(vx, vz, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 6. Subtle forward vision cone + Player GPS chevron
    ctx.save();
    if (this.minimapExpanded) {
      ctx.translate(halfW + (state.x - centerX) * pxPerM, halfH + (state.z - centerZ) * pxPerM);
      ctx.rotate(-state.heading);
    } else {
      ctx.translate(halfW, halfH);
    }
    const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, -24, 34);
    coneGrad.addColorStop(0, 'rgba(245, 158, 11, 0.32)');
    coneGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 34, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Subtle radar ring border & zoom hint
    if (!this.minimapExpanded) {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(halfW, halfH, 46, 0, Math.PI * 2);
      ctx.stroke();
    }

    this.northEl.style.transform = `rotate(${((rotAngle * 180) / Math.PI).toFixed(0)}deg)`;
  }
}
