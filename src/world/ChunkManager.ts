import * as THREE from 'three';
import type { OSMRoad, WorldChunkData, WorldManifest } from '../types';
import { ElevationService } from './ElevationService';
import { SpatialGrid } from './SpatialGrid';
import { createSharedCityMaterials, type SharedCityMaterials } from './SharedMaterials';
import { createRoadDirectionSignTexture } from './Textures';
import {
  ChunkBuilder,
  type BuiltChunk,
  type DynamicBusStop,
  type DynamicContainer,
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

  private manifest: WorldManifest;
  private elevation: ElevationService;
  private loaded = new Map<string, BuiltChunk>();
  private loading = new Set<string>();
  private jsonCache = new Map<string, WorldChunkData>();
  private buildQueue: { key: string; data: WorldChunkData }[] = [];

  private loadRadius = 1380;
  private unloadRadius = 1880;
  private activeDrivableRoads: OSMRoad[] = [];
  private activeNamedSegments: RoadSegment[] = [];
  private activeDrivableSurfaces: THREE.Mesh[] = [];
  private speedBumps: { x: number; z: number }[] = [];
  private globalContainers: DynamicContainer[] = [];
  private containerDummy = new THREE.Object3D();
  private listsDirty = true;
  private proceduralRoot = new THREE.Group();
  private raycaster = new THREE.Raycaster();
  private downVec = new THREE.Vector3(0, -1, 0);
  private rayOrigin = new THREE.Vector3();

  constructor(manifest: WorldManifest, elevation: ElevationService) {
    this.manifest = manifest;
    this.elevation = elevation;
    this.mats = createSharedCityMaterials();
    this.root.add(this.proceduralRoot);

    // Global animated Mediterranean Sea (16 km x 16 km covering coast from Sant Adrià to Montgat!)
    const { seaMesh, seaUniforms } = this.buildMediterraneanSea();
    this.seaMesh = seaMesh;
    this.seaUniforms = seaUniforms;
    this.proceduralRoot.add(seaMesh);

    // Persistent skyline landmarks visible from across the entire metropolitan area
    this.proceduralRoot.add(this.buildSkylineLandmarks());

    // Async load real OSM street details (speed bumps, benches, bins, recycling), terrain features & DGT traffic signs!
    this.loadRealStreetDetails();
    this.loadTerrainFeatures();
    this.loadTrafficSigns();
  }

  public setProceduralVisible(visible: boolean) {
    this.proceduralRoot.visible = visible;
  }

  private assetUrl(p: string): string {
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
        bumps: { x: number; z: number; t: string }[];
        benches: [number, number][];
        bins: [number, number][];
        recycling: [number, number][];
      } = await res.json();

      const dummy = new THREE.Object3D();

      // 1. 149 REAL 3D Speed Bumps (badenes / coixins berlinesos) with physical suspension jolt!
      if (data.bumps && data.bumps.length > 0) {
        this.speedBumps = data.bumps.map((b) => ({ x: b.x, z: b.z }));
        const bumpGeo = new THREE.BoxGeometry(3.4, 0.14, 1.4);
        bumpGeo.translate(0, 0.07, 0);
        const bumps = new THREE.InstancedMesh(bumpGeo, this.mats.speedBump, data.bumps.length);
        bumps.receiveShadow = true;
        for (let i = 0; i < data.bumps.length; i++) {
          const b = data.bumps[i];
          const y = this.elevation.getHeight(b.x, b.z) + 0.48;
          dummy.position.set(b.x, y, b.z);
          dummy.rotation.set(0, (i * 0.78) % Math.PI, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bumps.setMatrixAt(i, dummy.matrix);
        }
        bumps.instanceMatrix.needsUpdate = true;
        this.root.add(bumps);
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
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, (i * 1.1) % (Math.PI * 2), 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          seats.setMatrixAt(i, dummy.matrix);
          backs.setMatrixAt(i, dummy.matrix);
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
          dummy.position.set(x, this.elevation.getHeight(x, z) + 0.46, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bins.setMatrixAt(i, dummy.matrix);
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
   * Loads 3,900+ REAL OSM Spanish DGT vertical traffic signs (STOP, Ceda el paso, Paso de peatones,
   * 30/50/80 speed limits) + C-31/B-20 highway destination boards & Badalona urban directional signposts,
   * all aligned to exact right-hand curbs, facing oncoming traffic at true 1:1 DGT dimensions!
   */
  private async loadTrafficSigns() {
    try {
      const res = await fetch(this.assetUrl('/data/traffic-signs.json'));
      if (!res.ok) return;
      type CurbSign = { x: number; z: number; h: number };
      const data: {
        stops: CurbSign[];
        giveWays: CurbSign[];
        crossings: CurbSign[];
        speedLimits: (CurbSign & { s: number })[];
        exits: (CurbSign & { ref: string; name: string })[];
        destinations: (CurbSign & { t: string; ref: string; mw?: boolean })[];
      } = await res.json();

      const dummy = new THREE.Object3D();
      // True 1:1 Spanish DGT urban vertical sign dimensions: 60cm x 60cm plate, 2.20m pedestrian clearance!
      // Front face (+Z) shows the printed DGT graphic; back face (-Z) is plain metallic grey!
      const poleGeo = new THREE.CylinderGeometry(0.03, 0.034, 2.50, 6);
      poleGeo.translate(0, 1.25, 0);
      const plateGeo = new THREE.PlaneGeometry(0.60, 0.60);
      plateGeo.translate(0, 2.50, 0.044);
      const backPlateGeo = new THREE.PlaneGeometry(0.56, 0.56);
      backPlateGeo.rotateY(Math.PI);
      backPlateGeo.translate(0, 2.50, 0.038);
      const signBackMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.55, metalness: 0.45 });

      const addInstancedSignLayer = (
        pts: { x: number; z: number; rotY: number }[],
        mat: THREE.Material
      ) => {
        if (pts.length === 0) return;
        const poles = new THREE.InstancedMesh(poleGeo, this.mats.catenaryPole, pts.length);
        const plates = new THREE.InstancedMesh(plateGeo, mat, pts.length);
        const backs = new THREE.InstancedMesh(backPlateGeo, signBackMat, pts.length);
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const y = this.elevation.getHeight(p.x, p.z) + 0.50;
          dummy.position.set(p.x, y, p.z);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          poles.setMatrixAt(i, dummy.matrix);
          plates.setMatrixAt(i, dummy.matrix);
          backs.setMatrixAt(i, dummy.matrix);
        }
        poles.instanceMatrix.needsUpdate = true;
        plates.instanceMatrix.needsUpdate = true;
        backs.instanceMatrix.needsUpdate = true;
        this.proceduralRoot.add(poles, plates, backs);
      };

      // 1. 127 real OSM STOP signs on right curb facing oncoming traffic
      addInstancedSignLayer(
        (data.stops || []).map((p) => ({ x: p.x, z: p.z, rotY: p.h })),
        this.mats.signStop
      );

      // 2. 386 real OSM Ceda el paso (Give Way) signs on right curb facing oncoming traffic
      addInstancedSignLayer(
        (data.giveWays || []).map((p) => ({ x: p.x, z: p.z, rotY: p.h })),
        this.mats.signGiveWay
      );

      // 3. Real OSM Paso de peatones (S-13 blue pedestrian crossing) signs (subsample 1 of 2 for crisp spacing)
      const crossingPts: { x: number; z: number; rotY: number }[] = [];
      for (let i = 0; i < (data.crossings || []).length; i += 2) {
        const p = data.crossings[i];
        crossingPts.push({ x: p.x, z: p.z, rotY: p.h });
      }
      addInstancedSignLayer(crossingPts, this.mats.signCrossing);

      // 4. 694 real OSM Speed Limit signs (30 / 50 / 80 km/h) on right curb facing oncoming traffic
      const spd30: { x: number; z: number; rotY: number }[] = [];
      const spd50: { x: number; z: number; rotY: number }[] = [];
      const spd80: { x: number; z: number; rotY: number }[] = [];
      for (const sl of data.speedLimits || []) {
        const item = { x: sl.x, z: sl.z, rotY: sl.h };
        if (sl.s <= 35) spd30.push(item);
        else if (sl.s <= 65) spd50.push(item);
        else spd80.push(item);
      }
      addInstancedSignLayer(spd30, this.mats.signSpeed30);
      addInstancedSignLayer(spd50, this.mats.signSpeed50);
      addInstancedSignLayer(spd80, this.mats.signSpeed80);

      // 5. Real 1:1 Scale Catalan/Spanish Directional Road Signs & Motorway Exit Boards!
      const dirGroup = new THREE.Group();
      const urbanPoleGeo = new THREE.CylinderGeometry(0.04, 0.045, 3.0, 6);
      urbanPoleGeo.translate(0, 1.5, 0);
      const urbanBoardGeo = new THREE.BoxGeometry(1.55, 0.48, 0.05);

      const hwPoleGeo = new THREE.CylinderGeometry(0.055, 0.065, 3.3, 6);
      hwPoleGeo.translate(0, 1.65, 0);
      const hwBoardGeo = new THREE.BoxGeometry(2.45, 0.88, 0.07);

      const dirEdgeMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.4 });

      const mountDirectionBoard = (
        x: number,
        z: number,
        rotY: number,
        ref: string,
        dest: string,
        isMotorway: boolean,
        arrow: 'up' | 'left' | 'right' = 'up'
      ) => {
        const y = this.elevation.getHeight(x, z) + 0.50;
        if (y < 0.7) return;
        const tex = createRoadDirectionSignTexture(ref, dest, isMotorway, arrow);
        const faceMat = new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color('#ffffff'),
          emissiveIntensity: 0.22,
          roughness: 0.32,
          metalness: 0.12,
        });
        // Single-sided printing: +Z (front) faces oncoming traffic in front of the pole; -Z (back) is plain galvanized steel!
        const mats = [dirEdgeMat, dirEdgeMat, dirEdgeMat, dirEdgeMat, faceMat, signBackMat];

        const holder = new THREE.Group();
        holder.position.set(x, y, z);
        holder.rotation.y = rotY;

        if (isMotorway) {
          // Twin galvanized highway posts + 2.45m x 0.88m blue motorway sign
          const pL = new THREE.Mesh(hwPoleGeo, this.mats.catenaryPole);
          pL.position.x = -0.82;
          const pR = new THREE.Mesh(hwPoleGeo, this.mats.catenaryPole);
          pR.position.x = 0.82;
          const board = new THREE.Mesh(hwBoardGeo, mats);
          board.position.set(0, 3.05, 0.05);
          holder.add(pL, pR, board);
        } else {
          // Single urban sidewalk post + realistic 1.55m x 0.48m white directional blade
          const pole = new THREE.Mesh(urbanPoleGeo, this.mats.catenaryPole);
          const board = new THREE.Mesh(urbanBoardGeo, mats);
          board.position.set(0, 2.78, 0.045);
          holder.add(pole, board);
        }
        dirGroup.add(holder);
      };

      // Render ALL real OSM destination & motorway exit boards (no truncation!)
      for (const d of data.destinations || []) {
        const isMw = Boolean(d.mw) || /C-31|B-20|B-10|AP-7|Ronda|Litoral|Barcelona|Mataró/i.test(`${d.ref} ${d.t}`);
        mountDirectionBoard(d.x, d.z, d.h, d.ref, d.t, isMw, 'up');
      }

      for (const ex of data.exits || []) {
        const label = ex.name || 'Badalona · Sortida';
        const refLabel = ex.ref ? `SORTIDA ${ex.ref}` : 'C-31 / B-20';
        mountDirectionBoard(ex.x, ex.z, ex.h, refLabel, label, true, 'right');
      }

      // 6. Key Badalona & Barcelonès Nord Urban Directional Signposts (right-hand sidewalks, facing oncoming traffic!)
      const urbanHubs: { x: number; z: number; rotY: number; ref: string; dest: string; mw: boolean; arrow: 'up' | 'left' | 'right' }[] = [
        { x: 1080.0, z: -435.5, rotY: -2.52, ref: 'CENTRE', dest: 'Platja · Estació R1', mw: false, arrow: 'up' },
        { x: 1091.5, z: -443.5, rotY: 0.62, ref: 'B-20', dest: 'Hospital Can Ruti · Montigalà', mw: true, arrow: 'up' },
        { x: 1183.0, z: -630.0, rotY: -0.75, ref: 'BADALONA', dest: 'Rambla · Pont del Petroli', mw: false, arrow: 'right' },
        { x: 1023.0, z: 263.0, rotY: -2.4, ref: 'PORT', dest: 'Marina Badalona · Sant Adrià', mw: false, arrow: 'right' },
        { x: 695.0, z: 1095.0, rotY: 0.65, ref: 'B-10', dest: 'Ronda Litoral · Fòrum · BCN', mw: true, arrow: 'left' },
        { x: -103.0, z: 211.0, rotY: -0.6, ref: 'C-31', dest: 'Barcelona · Mataró · Olímpic', mw: true, arrow: 'up' },
        { x: 12.0, z: 1835.0, rotY: -1.1, ref: 'B-10', dest: 'Ronda Litoral · Sant Adrià · BCN', mw: true, arrow: 'right' },
        { x: -820.0, z: 2650.0, rotY: -0.8, ref: 'B-10', dest: 'Ronda Litoral · Fòrum · Port', mw: true, arrow: 'up' },
        { x: -1260.0, z: 1524.0, rotY: -0.9, ref: 'B-10', dest: 'Ronda Litoral · Sant Adrià', mw: true, arrow: 'left' },
        { x: 1653.0, z: -1347.0, rotY: 2.5, ref: 'B-20', dest: "Ca l'Arnús · Dalt la Vila", mw: false, arrow: 'left' },
        { x: -2099.0, z: -821.0, rotY: 1.2, ref: 'B-20', dest: 'Santa Coloma · Ronda de Dalt', mw: true, arrow: 'up' },
        { x: -2985.0, z: -1300.0, rotY: -1.4, ref: 'B-20', dest: 'Can Zam · Nus Trinitat · BCN', mw: true, arrow: 'up' },
        { x: 3214.0, z: -2079.0, rotY: 2.3, ref: 'N-II', dest: 'Montgat · Túnel · Mataró', mw: false, arrow: 'up' },
      ];
      for (const h of urbanHubs) {
        mountDirectionBoard(h.x, h.z, h.rotY, h.ref, h.dest, h.mw, h.arrow);
      }

      this.proceduralRoot.add(dirGroup);
    } catch {
      // Optional traffic signs layer
    }
  }

  private buildMediterraneanSea() {
    const seaUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
      uSkyColor: { value: new THREE.Color('#7ec8e3') },
    };
    const seaGeo = new THREE.PlaneGeometry(16000, 16000, 64, 64);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.ShaderMaterial({
      uniforms: seaUniforms,
      transparent: true,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vec3 p = position;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          float w = sin(wp.x * 0.05 + uTime * 1.35) * 0.12
                  + cos(wp.z * 0.045 - uTime * 1.1) * 0.10;
          p.y += w;
          vWave = w;
          vec4 finalWp = modelMatrix * vec4(p, 1.0);
          vWorldPos = finalWp.xyz;
          gl_Position = projectionMatrix * viewMatrix * finalWp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSkyColor;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float nx = cos(vWorldPos.x * 0.18 + uTime * 1.6) * 0.08;
          float nz = sin(vWorldPos.z * 0.16 - uTime * 1.4) * 0.08;
          vec3 normal = normalize(vec3(nx, 1.0, nz));
          float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);
          vec3 deepColor = vec3(0.03, 0.24, 0.39);
          vec3 shallowColor = vec3(0.08, 0.48, 0.56);
          vec3 baseColor = mix(deepColor, shallowColor, clamp(0.45 + vWave * 2.2, 0.0, 1.0));
          vec3 col = mix(baseColor, uSkyColor * 0.9, fresnel * 0.65);
          vec3 halfVec = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(normal, halfVec), 0.0), 110.0);
          col += vec3(1.0, 0.96, 0.86) * spec * 1.1;
          gl_FragColor = vec4(col, 0.93);
        }
      `,
    });
    const seaMesh = new THREE.Mesh(seaGeo, seaMat);
    seaMesh.position.set(1600, -0.05, 1200);
    return { seaMesh, seaUniforms };
  }

  private buildSkylineLandmarks(): THREE.Group {
    const group = new THREE.Group();

    const makeBanner = (title: string, sub: string, bg: string, accent: string) => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 144;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 144);
      ctx.fillStyle = accent; ctx.fillRect(0, 0, 22, 144);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 504, 136);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 38px Inter, system-ui, sans-serif'; ctx.fillText(title, 264, 54);
      ctx.font = '600 22px Inter, system-ui, sans-serif'; ctx.fillText(sub, 264, 102);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    };

    // 1. LES TRES XEMENEIES (Sant Adrià de Besòs — 41.4280, 2.2348 -> x=108.5, z=1809)
    //    3 iconic 200m concrete chimneys + brutalist turbine hall visible across the whole coast!
    {
      const x = 108.5;
      const z = 1809.0;
      const y = this.elevation.getHeight(x, z);
      const tx = new THREE.Group();
      tx.position.set(x, y, z);
      tx.rotation.y = -0.62;

      const concMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.9 });
      const redBandMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7 });
      const hall = new THREE.Mesh(new THREE.BoxGeometry(115, 28, 38), concMat);
      hall.position.set(0, 14, 0);
      hall.castShadow = true;
      tx.add(hall);

      for (const offset of [-38, 0, 38]) {
        const chimney = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 6.8, 185, 14), concMat);
        chimney.position.set(offset, 92.5, 0);
        chimney.castShadow = true;
        tx.add(chimney);

        // Iconic red/white aviation stripes near top of each chimney
        const band = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.5, 14, 14), redBandMat);
        band.position.set(offset, 174, 0);
        tx.add(band);
      }

      const sp = makeBanner('LES TRES XEMENEIES', 'SANT ADRIÀ DE BESÒS · 200m', '#0f172a', '#ef4444');
      sp.position.set(0, 206, 0);
      sp.scale.set(28, 8, 1);
      tx.add(sp);
      group.add(tx);
    }

    // 2. PONT DEL PETROLI & ANÍS DEL MONO (41.44137, 2.24648 -> x=1083.1, z=320.6)
    {
      const x = 1083.1;
      const z = 320.6;
      const y = this.elevation.getHeight(x, z) + 0.4;
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const ped = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.4, 1.6),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 })
      );
      ped.position.y = 0.7;
      const bronze = new THREE.MeshStandardMaterial({ color: '#6b4c2a', roughness: 0.35, metalness: 0.8 });
      const mono = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), bronze);
      mono.position.y = 1.9;
      const sp = makeBanner('PONT DEL PETROLI · ANÍS DEL MONO', 'PLATJA DE BADALONA', '#0f172a', '#f59e0b');
      sp.position.set(0, 5.5, 0);
      sp.scale.set(9.5, 2.7, 1);
      g.add(ped, mono, sp);
      group.add(g);
    }

    // 3. METRO L2 BADALONA POMPEU FABRA (41.4490, 2.2442 -> x=893, z=-528)
    {
      const x = 893.0;
      const z = -528.0;
      const y = this.elevation.getHeight(x, z) + 0.42;
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 6.2, 8),
        new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7 })
      );
      pole.position.y = 3.1;
      const diamond = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 1.7, 0.25),
        new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: new THREE.Color('#dc2626'), emissiveIntensity: 0.55 })
      );
      diamond.position.y = 6.4;
      diamond.rotation.z = Math.PI * 0.25;
      const sp = makeBanner('METRO L2 · POMPEU FABRA', 'BADALONA CENTRE', '#6b21a8', '#dc2626');
      sp.position.set(0, 8.8, 0);
      sp.scale.set(8.5, 2.4, 1);
      g.add(pole, diamond, sp);
      group.add(g);
    }

    // 4. ESTACIÓ RODALIES R1 BADALONA (41.4457, 2.2491 -> x=1302, z=-161)
    {
      const x = 1302.0;
      const z = -161.0;
      const y = this.elevation.getHeight(x, z) + 0.42;
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(14, 0.4, 5.5),
        new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.5 })
      );
      canopy.position.set(0, 4.4, 0);
      const sp = makeBanner('RODALIES R1 · BADALONA', 'ESTACIÓ · LA RAMBLA', '#ea580c', '#facc15');
      sp.position.set(0, 7.2, 0);
      sp.scale.set(9.2, 2.6, 1);
      g.add(canopy, sp);
      group.add(g);
    }

    // 5. CASA DE LA VILA (AJUNTAMENT DE BADALONA — Plaça de la Vila: x=1172, z=-648)
    {
      const x = 1172.0;
      const z = -648.0;
      const y = this.elevation.getHeight(x, z) + 0.45;
      const g = new THREE.Group();
      g.position.set(x, y, z);

      // Iconic tall Mediterranean cypresses (xiprers) flanking Casa de la Vila
      const cypMat = new THREE.MeshStandardMaterial({ color: '#294d2b', roughness: 0.9 });
      for (const cx of [-9.5, 9.5]) {
        const cyp = new THREE.Mesh(new THREE.ConeGeometry(1.15, 9.5, 7), cypMat);
        cyp.position.set(cx, 5.2, 2.5);
        cyp.castShadow = true;
        g.add(cyp);
      }

      // 4 institutional flagpoles (Catalunya, Badalona, España, UE)
      const poleMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7 });
      const flagColors = ['#eab308', '#0284c7', '#dc2626', '#1d4ed8'];
      for (let i = 0; i < 4; i++) {
        const fx = -3.0 + i * 2.0;
        const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 5.5, 5), poleMat);
        fp.position.set(fx, 8.2, 0);
        const flag = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.65, 0.05),
          new THREE.MeshStandardMaterial({ color: flagColors[i], roughness: 0.8 })
        );
        flag.position.set(fx + 0.55, 10.5, 0);
        g.add(fp, flag);
      }

      const sp = makeBanner('AJUNTAMENT DE BADALONA', 'PLAÇA DE LA VILA · CASA DE LA VILA', '#d6c7ae', '#a8543d');
      sp.position.set(0, 13.5, 0);
      sp.scale.set(9.5, 2.6, 1);
      g.add(sp);
      group.add(g);
    }

    // 6. PALAU MUNICIPAL D'ESPORTS DE BADALONA (OLÍMPIC — x=-113.5, z=204.8)
    {
      const x = -113.5, z = 204.8;
      const y = this.elevation.getHeight(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const whiteMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.45, metalness: 0.15 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(82, 16, 62), whiteMat);
      base.position.y = 8;
      const vault = new THREE.Mesh(new THREE.CylinderGeometry(31, 31, 84, 16, 1, false, 0, Math.PI), whiteMat);
      vault.rotation.z = Math.PI * 0.5;
      vault.position.y = 16;
      const sp = makeBanner("PALAU OLÍMPIC DE BADALONA", 'JOVENTUT · BARCELONA 92', '#14532d', '#22c55e');
      sp.position.set(0, 36, 0);
      sp.scale.set(16, 4.5, 1);
      g.add(base, vault, sp);
      group.add(g);
    }

    // 7. FÀBRICA D'ANÍS DEL MONO (Historic Red-Brick Chimney beside Pont del Petroli: x=1035, z=348)
    {
      const x = 1035, z = 348;
      const y = this.elevation.getHeight(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const brickMat = new THREE.MeshStandardMaterial({ color: '#9a4632', roughness: 0.88 });
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.85, 34, 10), brickMat);
      chimney.position.y = 17;
      chimney.castShadow = true;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.0, 1.4, 10), brickMat);
      crown.position.y = 34;
      const sp = makeBanner("FÀBRICA ANÍS DEL MONO", 'PATRIMONI INDUSTRIAL 1870', '#7f1d1d', '#f59e0b');
      sp.position.set(0, 38, 0);
      sp.scale.set(11, 3.1, 1);
      g.add(chimney, crown, sp);
      group.add(g);
    }

    // 8. ESGLÉSIA DE SANTA MARIA DE BADALONA (Dalt la Vila Campanar: x=1315, z=-755)
    {
      const x = 1315, z = -755;
      const y = this.elevation.getHeight(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const stoneMat = new THREE.MeshStandardMaterial({ color: '#d8ccb4', roughness: 0.88 });
      const tower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 32, 6.8), stoneMat);
      tower.position.y = 16;
      tower.castShadow = true;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(4.5, 7.5, 4), this.mats.pitchedRoof);
      spire.position.y = 35.5;
      spire.rotation.y = Math.PI * 0.25;
      const sp = makeBanner('SANTA MARIA DE BADALONA', 'DALT LA VILA · CAMPANAR', '#78350f', '#fbbf24');
      sp.position.set(0, 42, 0);
      sp.scale.set(11, 3.1, 1);
      g.add(tower, spire, sp);
      group.add(g);
    }

    return group;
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
        const built = ChunkBuilder.build(next.data, cs, this.elevation, this.collider, this.mats);
        this.loaded.set(next.key, built);
        this.proceduralRoot.add(built.group);
        this.listsDirty = true;
      }
    }

    // 3. Unload & dispose GPU resources for distant chunks beyond unloadRadius
    for (const [k, ch] of this.loaded.entries()) {
      const midX = (ch.cx + 0.5) * cs;
      const midZ = (ch.cz + 0.5) * cs;
      if (Math.hypot(midX - playerX, midZ - playerZ) > this.unloadRadius) {
        this.disposeChunk(ch);
        this.loaded.delete(k);
        this.listsDirty = true;
      }
    }
  }

  private disposeChunk(ch: BuiltChunk) {
    this.proceduralRoot.remove(ch.group);
    this.collider.removeChunk(ch.key);
    ch.group.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) {
        (obj as THREE.Mesh).geometry.dispose();
      }
      if (obj instanceof THREE.Sprite && obj.material) {
        obj.material.dispose();
      }
    });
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

  /**
   * Returns surface vertical offset above base road height at world (x, z):
   * - 0.00m on asphalt roadway
   * - +0.18m on raised 3D sidewalk (curb step!)
   * Used by 4-wheel vehicle suspension so climbing a Badalona curb physically jolts each wheel!
   */
  public getCurbOffset(x: number, z: number): number {
    // Check if wheel is rolling over one of the 149 real OSM speed bumps (badenes)!
    for (let i = 0; i < this.speedBumps.length; i++) {
      const b = this.speedBumps[i];
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx * dx + dz * dz < 2.25) {
        return 0.13; // Physical +13cm speed bump jolt on the car's suspension!
      }
    }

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
    // Check physical speed bump (+13cm)
    let bumpBoost = 0;
    for (let i = 0; i < this.speedBumps.length; i++) {
      const b = this.speedBumps[i];
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx * dx + dz * dz < 2.25) {
        bumpBoost = 0.13;
        break;
      }
    }

    const baseTerrainY = this.elevation.getHeight(x, z) + 0.50 + bumpBoost;

    // Only raycast against the single chunk containing (x, z) for ultra-fast O(1) performance!
    const cs = this.manifest.chunkSize;
    const chKey = `${Math.floor(x / cs)}_${Math.floor(z / cs)}`;
    const ch = this.loaded.get(chKey);
    if (!ch || ch.drivableSurfaces.length === 0) return baseTerrainY;

    this.rayOrigin.set(x, refY + 2.8, z);
    this.raycaster.set(this.rayOrigin, this.downVec);
    this.raycaster.far = 6.2;

    const hits = this.raycaster.intersectObjects(ch.drivableSurfaces, false);
    if (hits.length === 0) return baseTerrainY;

    // Pick the rendered surface closest to the car's current vertical position (handles bridges & tunnels cleanly!)
    // When multiple coplanar road/sidewalk layers exist at the same level (within 0.4m), take the highest rendered surface!
    let bestY = hits[0].point.y;
    let bestDiff = Math.abs(bestY - refY);
    for (let i = 1; i < hits.length; i++) {
      const hy = hits[i].point.y;
      const diff = Math.abs(hy - refY);
      if (Math.abs(hy - bestY) < 0.45) {
        if (hy > bestY) bestY = hy;
      } else if (diff < bestDiff) {
        bestDiff = diff;
        bestY = hy;
      }
    }
    return bestY + 0.02 + bumpBoost;
  }

  /**
   * Simulates dynamic 3D rigid-body knock-over physics for all Badalona recycling containers:
   * - Car impacts launch, spin & tumble containers onto their side with domino chain reactions!
   * - Only updates GPU instance matrices for awake/hit containers (zero idle overhead).
   */
  public updateDynamicContainers(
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
  public updateDynamicBusStops(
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
}
