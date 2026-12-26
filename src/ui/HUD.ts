import type { CameraMode, TimeOfDay, WorldManifest } from '../types';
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
  activeVehicle: Vehicle | null;
  nearbyVehicle: Vehicle | null;
  allVehicles: Vehicle[];
  trafficPositions: { x: number; z: number }[];
  namedSegments: RoadSegment[];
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
  private btnDrone = document.getElementById('btn-drone')!;
  private speedEl = document.getElementById('hud-speed')!;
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

  private minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  private minimapCtx = this.minimapCanvas.getContext('2d')!;
  private northEl = document.getElementById('minimap-north')!;

  private btnTime = document.getElementById('btn-time')!;
  private btnCam = document.getElementById('btn-cam')!;
  private btnAudio = document.getElementById('btn-audio')!;

  private mapBuffer: HTMLCanvasElement;
  private mapMinX = -4000;
  private mapMinZ = -3600;
  private mapSpan = 8000;
  private mapPx = 1024;

  private elevation!: ElevationService;
  private neighborhoods: NeighborhoodData | null = null;
  private streetTimer = 0;

  constructor() {
    this.mapBuffer = document.createElement('canvas');
    this.mapBuffer.width = this.mapPx;
    this.mapBuffer.height = this.mapPx;
    this.buildRaceGaugeTicks();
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

  public setTimeLabel(mode: TimeOfDay) {
    this.btnTime.textContent =
      mode === 'day' ? '☀️ Día' : mode === 'sunset' ? '🌅 Tarde' : '🌙 Noche';
  }

  public setCameraLabel(mode: CameraMode) {
    this.btnCam.textContent =
      mode === 'chase' ? '🎥 3ª Pers.' : mode === 'cockpit' ? '🏎️ Interior' : '🦅 Águila';
  }

  public setAudioMuted(muted: boolean) {
    this.btnAudio.textContent = muted ? '🔇' : '🔊';
  }

  public setDroneActive(active: boolean) {
    this.btnDrone.textContent = active ? '🚗 Salir Dron' : '🚁 Dron';
    this.btnDrone.style.borderColor = active ? 'rgba(56, 189, 248, 0.9)' : '';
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

    if (state.inDrone) {
      this.vehicleHudEl.classList.add('hidden');
      this.footHudEl.classList.add('hidden');
      this.droneHudEl.classList.remove('hidden');
      this.interactEl.classList.add('hidden');
      this.modeEl.textContent = '🚁 DRON LIBRE · Vuelo 360°';
      this.droneSpeedEl.textContent = String(Math.round(state.droneSpeedKmh));
      this.droneAltEl.textContent = `${Math.round(state.droneAltAgl)}m`;
    } else if (state.inVehicle && state.activeVehicle) {
      const v = state.activeVehicle;
      this.vehicleHudEl.classList.remove('hidden');
      this.footHudEl.classList.add('hidden');
      this.droneHudEl.classList.add('hidden');
      this.modeEl.textContent = v.turboActive
        ? `🔥 TURBO NITRO · ${v.name}`
        : v.sportMode
          ? `🏎️ SPORT · ${v.name}`
          : `🚗 NORMAL · ${v.name}`;
      this.driveModeBtnEl.textContent = v.sportMode ? 'SPORT' : 'NORMAL';
      this.driveModeBtnEl.classList.toggle('sport', v.sportMode);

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

      // Update 270-degree Race Car Tachometer Arc, Needle & F1 Shift LEDs
      const rpmFrac = Math.min(1, Math.max(0, v.rpmValue / 8500));
      const arcSpan = 395.84;
      this.rpmArcEl.setAttribute('stroke-dashoffset', (arcSpan * (1 - rpmFrac)).toFixed(1));
      this.rpmArcEl.setAttribute('stroke', v.turboActive ? 'url(#rpm-turbo-grad)' : 'url(#rpm-arc-grad)');
      const needleAngle = -135 + rpmFrac * 270;
      this.rpmNeedleEl.setAttribute('transform', `rotate(${needleAngle.toFixed(1)} 110 110)`);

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
        this.interactTextEl.textContent = 'Enderezar coche';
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
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const halfW = w * 0.5;
    const halfH = h * 0.5;
    const zoom = 4.2;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0c1c2e';
    ctx.fillRect(0, 0, w, h);

    const [px, py] = this.worldToBuf(state.x, state.z);

    ctx.save();
    ctx.translate(halfW, halfH);
    ctx.rotate(state.heading);
    ctx.scale(zoom, zoom);
    ctx.drawImage(this.mapBuffer, -px, -py);

    // Traffic dots
    ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
    for (const tc of state.trafficPositions) {
      const [tx, ty] = this.worldToBuf(tc.x, tc.z);
      ctx.beginPath();
      ctx.arc(tx - px, ty - py, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player-drivable vehicle blips
    for (const v of state.allVehicles) {
      if (state.inVehicle && v === state.activeVehicle) continue;
      const [vx, vy] = this.worldToBuf(v.position.x, v.position.z);
      ctx.fillStyle = v.preset === 'taxi' ? '#facc15' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(vx - px, vy - py, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Player chevron
    ctx.save();
    ctx.translate(halfW, halfH);
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    this.northEl.style.transform = `rotate(${((state.heading * 180) / Math.PI).toFixed(0)}deg)`;
  }
}
