import * as THREE from 'three';
import type { OSMRoad, WorldChunkData, WorldManifest } from '../types';
import type { SurfaceType } from './builders/RoadBuilder';
import { ElevationService } from './ElevationService';
import { SpatialGrid } from './SpatialGrid';
import { createSharedCityMaterials, type SharedCityMaterials } from './SharedMaterials';
import { createRoadDirectionSignTexture } from './Textures';
import { loadTrafficSigns as loadTrafficSignsImpl } from './TrafficSignLoader';
import { buildMediterraneanSea as buildSeaImpl, buildSkylineLandmarks as buildSkylineImpl } from './SkylineLandmarks';
import {
  updateDynamicBenches as updateBenchesImpl,
  updateDynamicBusStops as updateBusStopsImpl,
  updateDynamicContainers as updateContainersImpl,
  updateDynamicPoles as updatePolesImpl,
  updateDynamicTrees as updateTreesImpl,
  updateParkedCarHits as updateParkedCarHitsImpl,
} from './DestructiblePropsSystem';
import {
  ChunkBuilder,
  type BuiltChunk,
  type DynamicBench,
  type DynamicBusStop,
  type DynamicContainer,
  type DynamicPole,
  type RoadSegment,
} from './ChunkBuilder';

/**
 * Dynamic 1km x 1km spatial chunk streamer for the 52.1 km² metropolitan area:
 * - Loads chunks within 1,400m of player (up to 9 chunks active simultaneously)
 * - Frame-budgeted (max 1 chunk built per frame for smooth 60 FPS)
 * - Properly disposes GPU geometries & per-chunk textures beyond 1,900m
 * - Renders persistent metropolitan skyline landmarks (Les Tres Xemeneies 3x200m,
 *   Metro L2 Pompeu Fabra, Estació R1 Badalona, Anís del Mono / Pont del Petroli)
 */
export class ChunkManager {
  public readonly root = new THREE.Group();
  public readonly mats: SharedCityMaterials;
  public readonly collider = new SpatialGrid();
  public readonly seaMesh: THREE.Mesh;
  public readonly seaUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSkyColor: { value: THREE.Color };
  };

  manifest: WorldManifest;
  elevation: ElevationService;
  loaded = new Map<string, BuiltChunk>();
  loading = new Set<string>();
  jsonCache = new Map<string, WorldChunkData>();
  buildQueue: { key: string; data: WorldChunkData }[] = [];

  loadRadius = 1380;
  unloadRadius = 1880;
  terrainSegments = 224;
  distantChunkShadows = true;
  activeDrivableRoads: OSMRoad[] = [];
  activeNamedSegments: RoadSegment[] = [];
  activeDrivableSurfaces: THREE.Mesh[] = [];
  speedBumps: { x: number; z: number; yaw: number; cosY: number; sinY: number; halfW: number; width: number; snapped: boolean }[] = [];
  speedBumpMesh: THREE.InstancedMesh | null = null;
  globalContainers: DynamicContainer[] = [];
  globalBenches: DynamicBench[] = [];
  globalPoles: DynamicPole[] = [];
  containerDummy = new THREE.Object3D();
  listsDirty = true;
  proceduralRoot = new THREE.Group();
  raycaster = new THREE.Raycaster();
  downVec = new THREE.Vector3(0, -1, 0);
  rayOrigin = new THREE.Vector3();
  public lastDriveSurface: SurfaceType = 'gravel';

  constructor(manifest: WorldManifest, elevation: ElevationService) {
    this.manifest = manifest;
    this.elevation = elevation;
    this.mats = createSharedCityMaterials();
    this.root.add(this.proceduralRoot);

    // Global animated Mediterranean Sea (16 km x 16 km covering coast from Sant Adrià to Montgat!)
    const { seaMesh, seaUniforms } = buildSeaImpl.call(this);
    this.seaMesh = seaMesh;
    this.seaUniforms = seaUniforms;
    this.proceduralRoot.add(seaMesh);

    // Persistent skyline landmarks visible from across the entire metropolitan area
    this.proceduralRoot.add(buildSkylineImpl.call(this));

    // Async load real OSM street details (speed bumps, benches, bins, recycling), terrain features & DGT traffic signs!
    this.loadRealStreetDetails();
    this.loadTerrainFeatures();
    loadTrafficSignsImpl.call(this);
  }

  public applyGraphicsOptions(opts: {
    loadRadius: number;
    terrainSegments: number;
    distantChunkShadows: boolean;
  }) {
    const segsChanged = this.terrainSegments !== opts.terrainSegments;
    const shadowChanged = this.distantChunkShadows !== opts.distantChunkShadows;
    this.loadRadius = opts.loadRadius;
    this.unloadRadius = Math.max(opts.loadRadius + 380, 1320);
    this.terrainSegments = opts.terrainSegments;
    this.distantChunkShadows = opts.distantChunkShadows;

    if (segsChanged && this.loaded.size > 0) {
      // Rebuild loaded chunks in background with new terrain mesh density
      const cached: { key: string; data: WorldChunkData }[] = [];
      for (const [k, ch] of this.loaded.entries()) {
        const data = this.jsonCache.get(k);
        if (data) cached.push({ key: k, data });
        this.disposeChunk(ch);
        this.loaded.delete(k);
      }
      this.listsDirty = true;
      for (const item of cached) {
        this.loading.add(item.key);
        this.buildQueue.push(item);
      }
    } else if (shadowChanged) {
      for (const ch of this.loaded.values()) {
        ch.group.traverse((o) => {
          if (o instanceof THREE.Mesh && o.userData.isShadowCaster !== false) {
            o.castShadow = this.distantChunkShadows;
          }
        });
      }
    }
  }

  public setProceduralVisible(visible: boolean) {
    this.proceduralRoot.visible = visible;
  }

  assetUrl(p: string): string {
    return `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`;
  }

  private async loadTerrainFeatures() {
    try {
      const res = await fetch(this.assetUrl('/data/terrain-features.json'));
      if (!res.ok) return;
      const data: {
        walls: { p: [number, number][]; h: number; r: number }[];
        cliffs: { p: [number, number][]; h: number }[];
        steps: { p: [number, number][]; w: number }[];
      } = await res.json();

      // 1. 1,680 real retaining walls & cliffs/embankments (muros de contención y desniveles!)
      const wallPos: number[] = [];
      const wallNorm: number[] = [];
      const wallUv: number[] = [];

      const pushWall = (pts: [number, number][], height: number) => {
        for (let i = 0; i < pts.length - 1; i++) {
          const [x0, z0] = pts[i];
          const [x1, z1] = pts[i + 1];
          const dx = x1 - x0, dz = z1 - z0;
          const len = Math.hypot(dx, dz);
          if (len < 0.2) continue;
          const nx = -dz / len, nz = dx / len;
          const y0 = this.elevation.getHeight(x0, z0) - 0.8;
          const y1 = this.elevation.getHeight(x1, z1) - 0.8;
          wallPos.push(
            x0, y0, z0, x1, y1, z1, x1, y1 + height, z1,
            x0, y0, z0, x1, y1 + height, z1, x0, y0 + height, z0
          );
          for (let k = 0; k < 6; k++) wallNorm.push(nx, 0, nz);
          wallUv.push(0, 0, len * 0.25, 0, len * 0.25, 1, 0, 0, len * 0.25, 1, 0, 1);
        }
      };

      for (const w of data.walls || []) pushWall(w.p, w.h);
      for (const c of data.cliffs || []) pushWall(c.p, c.h);

      if (wallPos.length > 0) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(wallNorm, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(wallUv, 2));
        const mesh = new THREE.Mesh(geo, this.mats.retainingWall);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.proceduralRoot.add(mesh);
      }

      // 2. 972 real 3D urban staircases (escaleras de Dalt la Vila, Llefià & Santa Coloma!)
      const stPos: number[] = [];
      const stNorm: number[] = [];
      const stUv: number[] = [];
      for (const st of data.steps || []) {
        const halfW = (st.w || 2.6) * 0.5;
        for (let i = 0; i < st.p.length - 1; i++) {
          const [ax, az] = st.p[i];
          const [bx, bz] = st.p[i + 1];
          const dx = bx - ax, dz = bz - az;
          const len = Math.hypot(dx, dz);
          if (len < 0.5) continue;
          const nx = (-dz / len) * halfW, nz = (dx / len) * halfW;
          const stepCount = Math.min(24, Math.max(2, Math.floor(len / 0.8)));
          for (let s = 0; s < stepCount; s++) {
            const t0 = s / stepCount, t1 = (s + 1) / stepCount;
            const x0 = ax + dx * t0, z0 = az + dz * t0;
            const x1 = ax + dx * t1, z1 = az + dz * t1;
            const y0 = this.elevation.getHeight(x0, z0) + 0.52;
            const y1 = this.elevation.getHeight(x1, z1) + 0.52;
            const yt = Math.max(y0, y1);
            // Step tread (+Y)
            stPos.push(
              x0 - nx, yt, z0 - nz, x0 + nx, yt, z0 + nz, x1 + nx, yt, z1 + nz,
              x0 - nx, yt, z0 - nz, x1 + nx, yt, z1 + nz, x1 - nx, yt, z1 - nz
            );
            for (let k = 0; k < 6; k++) stNorm.push(0, 1, 0);
            stUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
          }
        }
      }
      if (stPos.length > 0) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(stPos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(stNorm, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(stUv, 2));
        const mesh = new THREE.Mesh(geo, this.mats.stairsConcrete);
        mesh.receiveShadow = true;
        this.proceduralRoot.add(mesh);
      }
    } catch {
      // Optional terrain features
    }
  }

  private async loadRealStreetDetails() {
    try {
      const res = await fetch(this.assetUrl('/data/street-details.json'));
      if (!res.ok) return;
      const data: {
        bumps: { x: number; z: number; t: string; yaw?: number; w?: number }[];
        benches: [number, number][];
        bins: [number, number][];
        recycling: [number, number][];
      } = await res.json();

      const dummy = new THREE.Object3D();

      // 1. 149 REAL 3D Speed Bumps (single full-width yellow strip perpendicular to road with rounded relief)
      if (data.bumps && data.bumps.length > 0) {
        this.speedBumps = data.bumps.map((b) => {
          const yaw = b.yaw ?? 0;
          const width = b.w ?? 5.4;
          return {
            x: b.x,
            z: b.z,
            yaw,
            cosY: Math.cos(yaw),
            sinY: Math.sin(yaw),
            halfW: width * 0.5,
            width,
            snapped: false,
          };
        });
        const bumpGeo = this.createSpeedBumpGeometry();
        const bumps = new THREE.InstancedMesh(bumpGeo, this.mats.speedBump, data.bumps.length);
        bumps.receiveShadow = true;
        for (let i = 0; i < this.speedBumps.length; i++) {
          const b = this.speedBumps[i];
          const y = this.elevation.getHeight(b.x, b.z) + 0.48;
          dummy.position.set(b.x, y, b.z);
          dummy.rotation.set(0, b.yaw, 0);
          dummy.scale.set(b.width, 1, 1);
          dummy.updateMatrix();
          bumps.setMatrixAt(i, dummy.matrix);
        }
        bumps.instanceMatrix.needsUpdate = true;
        this.speedBumpMesh = bumps;
        this.root.add(bumps);

        // Snap any bumps whose chunks are already loaded to the exact rendered road height
        for (const [k, ch] of this.loaded) {
          this.snapSpeedBumpsForChunk(k, ch);
        }
      }

      // 2. 1,458 REAL OSM Benches at exact Badalona/Santa Coloma/Sant Adrià coordinates!
      if (data.benches && data.benches.length > 0) {
        const seatGeo = new THREE.BoxGeometry(1.75, 0.08, 0.48);
        seatGeo.translate(0, 0.46, 0);
        const backGeo = new THREE.BoxGeometry(1.75, 0.42, 0.07);
        backGeo.translate(0, 0.74, -0.22);
        const seats = new THREE.InstancedMesh(seatGeo, this.mats.benchWood, data.benches.length);
        const backs = new THREE.InstancedMesh(backGeo, this.mats.benchWood, data.benches.length);
        for (let i = 0; i < data.benches.length; i++) {
          const [x, z] = data.benches[i];
          const y = this.elevation.getHeight(x, z) + 0.46;
          const rotY = (i * 1.1) % (Math.PI * 2);
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          seats.setMatrixAt(i, dummy.matrix);
          backs.setMatrixAt(i, dummy.matrix);
          this.globalBenches.push({
            seats,
            backs,
            legs: null,
            index: i,
            x,
            y,
            z,
            baseRotY: rotY,
            broken: false,
          });
        }
        seats.instanceMatrix.needsUpdate = true;
        backs.instanceMatrix.needsUpdate = true;
        this.root.add(seats, backs);
      }

      // 3. 299 REAL OSM Trash Bins (papeleras)!
      if (data.bins && data.bins.length > 0) {
        const binGeo = new THREE.CylinderGeometry(0.18, 0.16, 0.72, 6);
        binGeo.translate(0, 0.52, 0);
        const bins = new THREE.InstancedMesh(binGeo, this.mats.trashBin, data.bins.length);
        for (let i = 0; i < data.bins.length; i++) {
          const [x, z] = data.bins[i];
          const by = this.elevation.getHeight(x, z) + 0.46;
          dummy.position.set(x, by, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bins.setMatrixAt(i, dummy.matrix);
          this.globalPoles.push({
            meshes: [bins],
            index: i,
            x,
            y: by,
            z,
            baseRotY: 0,
            radius: 0.20,
            massFactor: 0.22,
            fallDirX: 0,
            fallDirZ: 1,
            fallAngle: 0,
            fallVel: 0,
            bounces: 0,
            knocked: false,
            awake: false,
          });
        }
        bins.instanceMatrix.needsUpdate = true;
        this.root.add(bins);
      }

      // 4. 402 REAL OSM Recycling Container Islands (contenedores amarillo/azul/verde/gris) — physically knockable!
      if (data.recycling && data.recycling.length > 0) {
        const cGeo = new THREE.BoxGeometry(1.15, 1.45, 1.05);
        const binMats = [this.mats.binYellow, this.mats.binBlue, this.mats.binGreen, this.mats.binGrey];
        for (let mIdx = 0; mIdx < 4; mIdx++) {
          const inst = new THREE.InstancedMesh(cGeo, binMats[mIdx], data.recycling.length);
          for (let i = 0; i < data.recycling.length; i++) {
            const [x, z] = data.recycling[i];
            const cx = x + (mIdx - 1.5) * 1.25;
            const cy = this.elevation.getHeight(cx, z) + 0.48 + 0.725;
            dummy.position.set(cx, cy, z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
            this.globalContainers.push({
              mesh: inst,
              index: i,
              x: cx,
              y: cy,
              z,
              vx: 0,
              vy: 0,
              vz: 0,
              rotX: 0,
              rotY: 0,
              rotZ: 0,
              angX: 0,
              angY: 0,
              angZ: 0,
              awake: false,
              hitCooldown: 0,
            });
          }
          inst.instanceMatrix.needsUpdate = true;
          this.root.add(inst);
        }
      }
    } catch {
      // Non-critical optional street detail layer
    }
  }



  /**
   * Synchronously preloads the immediate chunks around the initial spawn so the player starts in a complete city.
   */
  public async preloadAround(x: number, z: number): Promise<void> {
    const cs = this.manifest.chunkSize;
    const centerCx = Math.floor(x / cs);
    const centerCz = Math.floor(z / cs);
    const keys: string[] = [];

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const k = `${centerCx + dx}_${centerCz + dz}`;
        if (this.manifest.chunks[k] && !this.loaded.has(k)) {
          keys.push(k);
        }
      }
    }

    await Promise.all(
      keys.map(async (k) => {
        const info = this.manifest.chunks[k];
        if (!info) return;
        const res = await fetch(this.assetUrl(info.file));
        const data: WorldChunkData = await res.json();
        this.jsonCache.set(k, data);
        const built = ChunkBuilder.build(data, cs, this.elevation, this.collider, this.mats);
        this.loaded.set(k, built);
        this.proceduralRoot.add(built.group);
        this.snapSpeedBumpsForChunk(k, built);
      })
    );
    this.listsDirty = true;
  }

  /**
   * Called every frame: streams chunks ahead of player, builds max 1 chunk/frame, unloads distant chunks,
   * and animates shared traffic lights & Mediterranean Sea.
   */
  public update(dt: number, playerX: number, playerZ: number) {
    this.seaUniforms.uTime.value += dt;

    // Cycle shared traffic light materials across all loaded chunks simultaneously!
    const cycle = this.seaUniforms.uTime.value % 14;
    if (cycle < 7) {
      this.mats.trafficGreen.emissiveIntensity = 2.6;
      this.mats.trafficAmber.emissiveIntensity = 0.05;
      this.mats.trafficRed.emissiveIntensity = 0.05;
    } else if (cycle < 9) {
      this.mats.trafficGreen.emissiveIntensity = 0.05;
      this.mats.trafficAmber.emissiveIntensity = 2.6;
      this.mats.trafficRed.emissiveIntensity = 0.05;
    } else {
      this.mats.trafficGreen.emissiveIntensity = 0.05;
      this.mats.trafficAmber.emissiveIntensity = 0.05;
      this.mats.trafficRed.emissiveIntensity = 2.8;
    }

    const cs = this.manifest.chunkSize;
    const centerCx = Math.floor(playerX / cs);
    const centerCz = Math.floor(playerZ / cs);

    // 1. Trigger fetches for chunks within loadRadius
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const k = `${cx}_${cz}`;
        const info = this.manifest.chunks[k];
        if (!info || this.loaded.has(k) || this.loading.has(k)) continue;

        const midX = (cx + 0.5) * cs;
        const midZ = (cz + 0.5) * cs;
        if (Math.hypot(midX - playerX, midZ - playerZ) > this.loadRadius) continue;

        const cached = this.jsonCache.get(k);
        if (cached) {
          this.loading.add(k);
          this.buildQueue.push({ key: k, data: cached });
        } else {
          this.loading.add(k);
          fetch(this.assetUrl(info.file))
            .then((r) => r.json())
            .then((data: WorldChunkData) => {
              this.jsonCache.set(k, data);
              if (this.jsonCache.size > 24) {
                const firstKey = this.jsonCache.keys().next().value;
                if (firstKey && !this.loaded.has(firstKey)) this.jsonCache.delete(firstKey);
              }
              this.buildQueue.push({ key: k, data });
            })
            .catch(() => {
              this.loading.delete(k);
            });
        }
      }
    }

    // 2. Build at most 1 queued chunk per frame to preserve silky 60 FPS!
    if (this.buildQueue.length > 0) {
      const next = this.buildQueue.shift()!;
      this.loading.delete(next.key);
      if (!this.loaded.has(next.key)) {
        const built = ChunkBuilder.build(
          next.data,
          cs,
          this.elevation,
          this.collider,
          this.mats,
          this.terrainSegments
        );
        this.loaded.set(next.key, built);
        this.proceduralRoot.add(built.group);
        this.snapSpeedBumpsForChunk(next.key, built);
        this.listsDirty = true;
      }
    }

    // 3. Unload & dispose GPU resources for distant chunks beyond unloadRadius
    //    and toggle castShadow on far chunks when distantChunkShadows is false
    const pCx = Math.floor(playerX / cs);
    const pCz = Math.floor(playerZ / cs);
    for (const [k, ch] of this.loaded.entries()) {
      const midX = (ch.cx + 0.5) * cs;
      const midZ = (ch.cz + 0.5) * cs;
      if (Math.hypot(midX - playerX, midZ - playerZ) > this.unloadRadius) {
        this.disposeChunk(ch);
        this.loaded.delete(k);
        this.listsDirty = true;
        continue;
      }
      const isNear = Math.abs(ch.cx - pCx) <= 0 && Math.abs(ch.cz - pCz) <= 0;
      const allowShadow = this.distantChunkShadows || isNear;
      if ((ch.group.userData._shadowActive as boolean | undefined) !== allowShadow) {
        ch.group.userData._shadowActive = allowShadow;
        ch.group.traverse((o) => {
          if (o instanceof THREE.Mesh && o.castShadow !== allowShadow) {
            if (o.userData.baseCastShadow === undefined) {
              o.userData.baseCastShadow = o.castShadow;
            }
            o.castShadow = allowShadow ? Boolean(o.userData.baseCastShadow) : false;
          }
        });
      }
    }
  }

  private disposeChunk(ch: BuiltChunk) {
    this.proceduralRoot.remove(ch.group);
    this.collider.removeChunk(ch.key);
    ch.group.traverse((obj) => {
      const geo = (obj as THREE.Mesh).geometry;
      if (geo && !geo.userData?.shared) {
        geo.dispose();
      }
      if (obj instanceof THREE.Sprite && obj.material) {
        obj.material.dispose();
      }
    });
    for (const mat of ch.ownMaterials) {
      mat.dispose();
    }
    for (const tex of ch.ownTextures) {
      tex.dispose();
    }
  }

  public getLoadedChunkCount(): number {
    return this.loaded.size;
  }

  public getActiveDrivableRoads(): OSMRoad[] {
    if (this.listsDirty) this.rebuildActiveLists();
    return this.activeDrivableRoads;
  }

  public getActiveNamedSegments(): RoadSegment[] {
    if (this.listsDirty) this.rebuildActiveLists();
    return this.activeNamedSegments;
  }

  private createSpeedBumpGeometry(): THREE.BufferGeometry {
    // Smooth arched profile (unit width along X, 1.1m along Z, 0.11m crest height) extruded along X
    const halfLen = 0.55;
    const height = 0.11;
    const shape = new THREE.Shape();
    shape.moveTo(-halfLen, 0);
    const segs = 6;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const z = -halfLen + t * (2 * halfLen);
      const y = height * Math.sin(t * Math.PI);
      shape.lineTo(z, y);
    }
    shape.lineTo(halfLen, 0);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.0,
      bevelEnabled: false,
      curveSegments: 1,
    });
    // ExtrudeGeometry extrudes along +Z from 0..1; rotate so extrusion is along X in [-0.5, +0.5] and profile lies in Z
    geo.translate(0, 0, -0.5);
    geo.rotateY(Math.PI * 0.5);
    geo.computeVertexNormals();
    return geo;
  }

  private snapSpeedBumpsForChunk(chunkKey: string, ch: { drivableSurfaces: THREE.Mesh[] }): void {
    if (!this.speedBumpMesh || ch.drivableSurfaces.length === 0) return;
    const cs = this.manifest.chunkSize;
    const dummy = this.containerDummy;
    let dirty = false;
    for (let i = 0; i < this.speedBumps.length; i++) {
      const b = this.speedBumps[i];
      if (b.snapped) continue;
      const bKey = `${Math.floor(b.x / cs)}_${Math.floor(b.z / cs)}`;
      if (bKey !== chunkKey) continue;

      const baseY = this.elevation.getHeight(b.x, b.z);
      this.rayOrigin.set(b.x, baseY + 12, b.z);
      this.raycaster.set(this.rayOrigin, this.downVec);
      this.raycaster.far = 24;
      const hits = this.raycaster.intersectObjects(ch.drivableSurfaces, false);
      if (hits.length > 0) {
        let bestY = hits[0].point.y;
        for (let h = 1; h < hits.length; h++) {
          if (hits[h].point.y > bestY && hits[h].point.y < baseY + 3) {
            bestY = hits[h].point.y;
          }
        }
        dummy.position.set(b.x, bestY + 0.005, b.z);
        dummy.rotation.set(0, b.yaw, 0);
        dummy.scale.set(b.width, 1, 1);
        dummy.updateMatrix();
        this.speedBumpMesh.setMatrixAt(i, dummy.matrix);
        b.snapped = true;
        dirty = true;
      }
    }
    if (dirty) {
      this.speedBumpMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private getSpeedBumpHeight(x: number, z: number): number {
    for (let i = 0; i < this.speedBumps.length; i++) {
      const b = this.speedBumps[i];
      const dx = x - b.x;
      const dz = z - b.z;
      if (Math.abs(dx) > b.halfW + 1.0 || Math.abs(dz) > b.halfW + 1.0) continue;
      // Project into bump local frame: u along X (across road), v along Z (along road)
      const u = dx * b.cosY - dz * b.sinY;
      const v = dx * b.sinY + dz * b.cosY;
      if (Math.abs(u) <= b.halfW && Math.abs(v) <= 0.55) {
        return 0.11 * Math.cos((v / 0.55) * Math.PI * 0.5);
      }
    }
    return 0;
  }

  /**
   * Returns surface vertical offset above base road height at world (x, z):
   * - 0.00m on asphalt roadway
   * - +0.18m on raised 3D sidewalk (curb step!)
   * Used by 4-wheel vehicle suspension so climbing a Badalona curb physically jolts each wheel!
   */
  public getCurbOffset(x: number, z: number): number {
    const bumpH = this.getSpeedBumpHeight(x, z);
    if (bumpH > 0) return bumpH;

    const segs = this.getActiveNamedSegments();
    let minDist = Infinity;
    let nearestHalfW = 3.5;

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      // Quick bounding box rejection
      const minX = s.ax < s.bx ? s.ax : s.bx;
      const maxX = s.ax > s.bx ? s.ax : s.bx;
      if (x < minX - 10 || x > maxX + 10) continue;
      const minZ = s.az < s.bz ? s.az : s.bz;
      const maxZ = s.az > s.bz ? s.az : s.bz;
      if (z < minZ - 10 || z > maxZ + 10) continue;

      const abx = s.bx - s.ax;
      const abz = s.bz - s.az;
      const lenSq = abx * abx + abz * abz;
      let t = 0;
      if (lenSq > 1e-4) {
        t = ((x - s.ax) * abx + (z - s.az) * abz) / lenSq;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
      }
      const dx = x - (s.ax + t * abx);
      const dz = z - (s.az + t * abz);
      const d = Math.hypot(dx, dz);
      if (d < minDist) {
        minDist = d;
        nearestHalfW = s.width * 0.5;
      }
    }

    // Outside asphalt edge and within raised sidewalk band -> +0.18m granite curb step!
    if (minDist > nearestHalfW && minDist < nearestHalfW + 3.2) {
      return 0.18;
    }
    return 0.0;
  }

  private rebuildActiveLists() {
    this.activeDrivableRoads = [];
    this.activeNamedSegments = [];
    this.activeDrivableSurfaces = [];
    for (const ch of this.loaded.values()) {
      for (const r of ch.drivableRoads) this.activeDrivableRoads.push(r);
      for (const s of ch.namedSegments) this.activeNamedSegments.push(s);
      for (const m of ch.drivableSurfaces) this.activeDrivableSurfaces.push(m);
    }
    this.listsDirty = false;
  }

  /**
   * Pixel-exact 3D surface height sampler for vehicles:
   * Raycasts directly against the actual rendered road, sidewalk, bridge, and tunnel meshes
   * in the local chunk containing (x, z) so tires sit 100% flush on the rendered asphalt
   * (zero wheel sinking even on steep cross-sloped hills!), plus speed-bump jolts.
   */
  public sampleDriveHeight(x: number, z: number, refY: number): number {
    // Check physical speed bump (smooth +11cm arch across street width)
    const bumpBoost = this.getSpeedBumpHeight(x, z);

    const baseTerrainY = this.elevation.getHeight(x, z) + 0.50 + bumpBoost;

    // Only raycast against the single chunk containing (x, z) for ultra-fast O(1) performance!
    const cs = this.manifest.chunkSize;
    const chKey = `${Math.floor(x / cs)}_${Math.floor(z / cs)}`;
    const ch = this.loaded.get(chKey);
    if (!ch || ch.drivableSurfaces.length === 0) {
      this.lastDriveSurface = 'gravel';
      return baseTerrainY;
    }

    this.rayOrigin.set(x, refY + 2.8, z);
    this.raycaster.set(this.rayOrigin, this.downVec);
    this.raycaster.far = 6.2;

    const hits = this.raycaster.intersectObjects(ch.drivableSurfaces, false);
    if (hits.length === 0) {
      this.lastDriveSurface = 'gravel';
      return baseTerrainY;
    }

    // Pick the rendered surface closest to the car's current vertical position (handles bridges & tunnels cleanly!)
    // When multiple coplanar road/sidewalk layers exist at the same level (within 0.4m), take the highest rendered surface!
    let bestHit = hits[0];
    let bestY = hits[0].point.y;
    let bestDiff = Math.abs(bestY - refY);
    for (let i = 1; i < hits.length; i++) {
      const hy = hits[i].point.y;
      const diff = Math.abs(hy - refY);
      if (Math.abs(hy - bestY) < 0.45) {
        if (hy > bestY) {
          bestY = hy;
          bestHit = hits[i];
        }
      } else if (diff < bestDiff) {
        bestDiff = diff;
        bestY = hy;
        bestHit = hits[i];
      }
    }
    this.lastDriveSurface = (bestHit.object.userData.surfaceType as SurfaceType) || 'gravel';
    return bestY + 0.02 + bumpBoost;
  }

  /** Rigid-body knock-over physics for recycling containers (see DestructiblePropsSystem.ts). */
  public updateDynamicContainers(...args: Parameters<typeof updateContainersImpl>) {
    return updateContainersImpl.call(this, ...args);
  }

  /** Destructible glass bus shelters (see DestructiblePropsSystem.ts). */
  public updateDynamicBusStops(...args: Parameters<typeof updateBusStopsImpl>) {
    return updateBusStopsImpl.call(this, ...args);
  }

  /** Solid tree trunk impact shake + falling leaves (see DestructiblePropsSystem.ts). */
  public updateDynamicTrees(...args: Parameters<typeof updateTreesImpl>) {
    return updateTreesImpl.call(this, ...args);
  }

  /** Destructible wooden benches (see DestructiblePropsSystem.ts). */
  public updateDynamicBenches(...args: Parameters<typeof updateBenchesImpl>) {
    return updateBenchesImpl.call(this, ...args);
  }

  /** Knockable traffic signs, traffic lights, streetlamps, bollards & trash bins (see DestructiblePropsSystem.ts). */
  public updateDynamicPoles(...args: Parameters<typeof updatePolesImpl>) {
    return updatePolesImpl.call(this, ...args);
  }

  /** Lightweight glass & car debris VFX/SFX on impact with static parked cars (see DestructiblePropsSystem.ts). */
  public updateParkedCarHits(...args: Parameters<typeof updateParkedCarHitsImpl>) {
    return updateParkedCarHitsImpl.call(this, ...args);
  }
}
