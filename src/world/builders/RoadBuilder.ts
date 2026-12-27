import * as THREE from 'three';
import type { OSMRoad, WorldChunkData } from '../../types';
import { ElevationService } from '../ElevationService';
import { SpatialGrid } from '../SpatialGrid';
import type { SharedCityMaterials } from '../SharedMaterials';
import { createChunkICGCOrthophotoTexture } from '../Textures';
import {
  addBoxToBuf,
  bufToGeo,
  DRIVABLE_TYPES,
  makeBuf,
  pushQuad,
  ROAD_WIDTHS,
  type DynamicBench,
  type DynamicContainer,
  type DynamicPole,
  type MeshBuf,
  type RoadSegment,
  type StaticParkedCar,
} from './ChunkMeshUtils';

export function buildChunkTerrain(
  cx: number,
  cz: number,
  chunkSize: number,
  elevation: ElevationService,
  roads: OSMRoad[]
) {
  const minX = cx * chunkSize;
  const maxX = minX + chunkSize;
  const minZ = cz * chunkSize;
  const maxZ = minZ + chunkSize;
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;

  // Precompute underpass corridors in this chunk so the terrain mesh carves open sunken ramps under railways!
  interface TunnelCarveSeg {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    uStart: number;
    uEnd: number;
    halfW: number;
  }
  const carveSegs: TunnelCarveSeg[] = [];
  for (const r of roads) {
    if (r.tu !== 1 || r.p.length < 2) continue;
    let totalLen = 0;
    for (let i = 0; i < r.p.length - 1; i++) {
      totalLen += Math.hypot(r.p[i + 1][0] - r.p[i][0], r.p[i + 1][1] - r.p[i][1]);
    }
    if (totalLen < 6) continue;
    const halfW = DRIVABLE_TYPES.has(r.t) ? 5.0 : 3.2;
    let acc = 0;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i];
      const [bx, bz] = r.p[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen < 0.2) continue;
      carveSegs.push({
        ax,
        az,
        bx,
        bz,
        uStart: acc / totalLen,
        uEnd: (acc + segLen) / totalLen,
        halfW,
      });
      acc += segLen;
    }
  }

  // High-resolution 96x96 (~10.4m vertex spacing) terrain patch to capture sharp ravines, hills & Besòs banks!
  const segs = 96;
  const geo = new THREE.PlaneGeometry(chunkSize, chunkSize, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + midX;
    const wz = pos.getZ(i) + midZ;
    let h = elevation.getHeight(wx, wz);
    if (h <= 0.08) {
      pos.setY(i, -0.9);
      continue;
    }
    if (carveSegs.length > 0) {
      let maxCarve = 0;
      for (let c = 0; c < carveSegs.length; c++) {
        const s = carveSegs[c];
        const minSx = (s.ax < s.bx ? s.ax : s.bx) - 18;
        const maxSx = (s.ax > s.bx ? s.ax : s.bx) + 18;
        if (wx < minSx || wx > maxSx) continue;
        const minSz = (s.az < s.bz ? s.az : s.bz) - 18;
        const maxSz = (s.az > s.bz ? s.az : s.bz) + 18;
        if (wz < minSz || wz > maxSz) continue;

        const abx = s.bx - s.ax, abz = s.bz - s.az;
        const lenSq = abx * abx + abz * abz;
        let t = lenSq > 1e-4 ? ((wx - s.ax) * abx + (wz - s.az) * abz) / lenSq : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dist = Math.hypot(wx - (s.ax + t * abx), wz - (s.az + t * abz));
        const outerR = s.halfW + 11.5;
        if (dist < outerR) {
          const u = s.uStart + t * (s.uEnd - s.uStart);
          const depth = 4.6 * Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
          const latFalloff = dist <= s.halfW + 2.5 ? 1.0 : Math.max(0, 1 - (dist - (s.halfW + 2.5)) / 9.0);
          const carve = depth * latFalloff;
          if (carve > maxCarve) maxCarve = carve;
        }
      }
      h -= maxCarve;
    }
    pos.setY(i, h);
  }
  geo.computeVertexNormals();

  const nw = elevation.xzToLatLon(minX, minZ);
  const se = elevation.xzToLatLon(maxX, maxZ);
  const orthoTex = createChunkICGCOrthophotoTexture(se.lat, nw.lat, nw.lon, se.lon);

  const mat = new THREE.MeshStandardMaterial({
    map: orthoTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(geo, mat);
  terrainMesh.position.set(midX, 0, midZ);
  terrainMesh.receiveShadow = true;
  return { terrainMesh, orthoTex };
}

export function buildRoads(
  data: WorldChunkData,
  chunkKey: string,
  elevation: ElevationService,
  collider: SpatialGrid,
  mats: SharedCityMaterials,
  group: THREE.Group
) {
  const asphaltBuf = makeBuf();
  const asphaltOneWayBuf = makeBuf();
  const asphaltMultiBuf = makeBuf();
  const junctionUnderlayBuf = makeBuf(); // Plain #1e2229 asphalt underlay BELOW lane markings
  const panotBuf = makeBuf();
  const sauloBuf = makeBuf();
  const cobbleBuf = makeBuf();
  const concreteBuf = makeBuf();
  const cycleBuf = makeBuf();
  const woodBuf = makeBuf();
  const sidewalkBuf = makeBuf();
  const curbBuf = makeBuf();
  const crosswalkBuf = makeBuf();
  const structureBuf = makeBuf();
  const bridgeDeckBuf = makeBuf(); // Dedicated raycastable drivable bridge decks
  const tunnelFloorBuf = makeBuf(); // Dedicated raycastable underground tunnel floors
  const tunnelLightBuf = makeBuf(); // Glowing 24/7 underground tunnel ceiling LEDs

  const drivableRoads: OSMRoad[] = [];
  const namedSegments: RoadSegment[] = [];
  const drivableSurfaces: THREE.Mesh[] = [];
  const dynamicContainers: DynamicContainer[] = [];
  const dynamicBenches: DynamicBench[] = [];
  const dynamicPoles: DynamicPole[] = [];
  const chunkMinX = data.cx * 1000;
  const chunkMaxX = chunkMinX + 1000;
  const chunkMinZ = data.cz * 1000;
  const chunkMaxZ = chunkMinZ + 1000;
  const pillarPositions: { x: number; y: number; z: number; h: number }[] = [];
  const bollardPositions: [number, number, number][] = [];
  const benchTransforms: [number, number, number, number][] = [];
  const trashBinPositions: [number, number, number][] = [];
  const containerBays: [number, number, number, number][] = [];
  const parkedCars: [number, number, number, number, number][] = []; // x, y, z, heading, pitch
  const gantryPositions: { x: number; y: number; z: number; heading: number; width: number; route: 'C31' | 'B20' | 'B10'; goingNE: boolean }[] = [];

  const isMotorwayFamily = (t: string) =>
    t === 'motorway' || t === 'trunk' || t === 'motorway_link' || t === 'trunk_link';
  const roadPriorityOf = (t: string): number => {
    if (t === 'motorway' || t === 'trunk') return 6;
    if (t === 'motorway_link' || t === 'trunk_link') return 5.5;
    if (t === 'primary' || t === 'primary_link') return 5;
    if (t === 'secondary' || t === 'secondary_link') return 4;
    if (t === 'tertiary' || t === 'tertiary_link') return 3;
    if (t === 'residential' || t === 'unclassified') return 2;
    if (t === 'living_street' || t === 'service') return 1;
    return 0;
  };
  const surfaceLiftOf = (t: string, isCar: boolean, isCyc: boolean) =>
    t === 'primary' || t === 'motorway' || t === 'trunk'
      ? 0.52
      : t === 'motorway_link' || t === 'trunk_link' || t === 'primary_link'
        ? 0.51
        : t === 'secondary' || t === 'tertiary'
          ? 0.50
          : isCar
            ? 0.49
            : isCyc
              ? 0.47
              : 0.46;

  // 1. Pre-compute widths & index car-road vs cycle/pedestrian segments into separate spatial hashes
  interface SegBox {
    roadIdx: number;
    ax: number;
    az: number;
    bx: number;
    bz: number;
    ux: number;
    uz: number;
    len: number;
    halfW: number;
    prio: number;
    surfLift: number;
    isBridge: boolean;
    effLayer: number;
  }
  const carSegBuckets = new Map<string, SegBox[]>();
  const nonCarSegBuckets = new Map<string, SegBox[]>();
  const cellSz = 24;
  const nRoads = data.roads.length;
  const roadWidthsComputed: number[] = new Array(nRoads).fill(0);
  const roadTotalLens: number[] = new Array(nRoads).fill(0);
  const roadCumLens: (Float64Array | null)[] = new Array(nRoads).fill(null);

  const insertSegBox = (buckets: Map<string, SegBox[]>, sb: SegBox) => {
    const pad = sb.halfW + 7;
    const x0 = Math.floor((Math.min(sb.ax, sb.bx) - pad) / cellSz);
    const x1 = Math.floor((Math.max(sb.ax, sb.bx) + pad) / cellSz);
    const z0 = Math.floor((Math.min(sb.az, sb.bz) - pad) / cellSz);
    const z1 = Math.floor((Math.max(sb.az, sb.bz) + pad) / cellSz);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const k = `${gx},${gz}`;
        let arr = buckets.get(k);
        if (!arr) {
          arr = [];
          buckets.set(k, arr);
        }
        arr.push(sb);
      }
    }
  };

  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    const road = data.roads[rIdx];
    let w = ROAD_WIDTHS[road.t];
    if (!w || road.p.length < 2) continue;
    const isCar = DRIVABLE_TYPES.has(road.t);
    if (road.l && road.l >= 1 && isCar) {
      w = Math.min(13.5, Math.max(4.4, road.l * 3.25));
    } else if (road.o === 1 && (road.t === 'residential' || road.t === 'unclassified')) {
      w = 4.6;
    }
    roadWidthsComputed[rIdx] = w;

    const cum = new Float64Array(road.p.length);
    let acc = 0;
    for (let i = 0; i < road.p.length - 1; i++) {
      acc += Math.hypot(road.p[i + 1][0] - road.p[i][0], road.p[i + 1][1] - road.p[i][1]);
      cum[i + 1] = acc;
    }
    roadTotalLens[rIdx] = acc;
    roadCumLens[rIdx] = cum;

    if (road.tu === 1) continue;
    const isCycOrPed = road.t === 'cycleway' || road.t === 'pedestrian';
    if (!isCar && !isCycOrPed) continue;

    const hw = w * 0.5;
    const isBr = road.br === 1;
    const effLy = isBr ? Math.max(1, road.ly || 1) : 0;
    const prio = roadPriorityOf(road.t);
    const sLift = surfaceLiftOf(road.t, isCar, road.t === 'cycleway');
    const targetBuckets = isCar ? carSegBuckets : nonCarSegBuckets;
    for (let i = 0; i < road.p.length - 1; i++) {
      const [ax, az] = road.p[i];
      const [bx, bz] = road.p[i + 1];
      const segL = Math.hypot(bx - ax, bz - az);
      if (segL < 0.1) continue;
      insertSegBox(targetBuckets, {
        roadIdx: rIdx,
        ax,
        az,
        bx,
        bz,
        ux: (bx - ax) / segL,
        uz: (bz - az) / segL,
        len: segL,
        halfW: hw,
        prio,
        surfLift: sLift,
        isBridge: isBr,
        effLayer: effLy,
      });
    }
  }

  const overlapsCarSeg = (
    x: number,
    z: number,
    ownRoadIdx: number,
    margin: number,
    bridgeMode: 'any' | 'surface' | 'bridge' = 'any',
    sameLayerOnly = 0
  ): boolean => {
    const gx = Math.floor(x / cellSz);
    const gz = Math.floor(z / cellSz);
    const arr = carSegBuckets.get(`${gx},${gz}`);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (s.roadIdx === ownRoadIdx) continue;
      if (bridgeMode === 'surface' && s.isBridge) continue;
      if (bridgeMode === 'bridge' && !s.isBridge) continue;
      if (sameLayerOnly > 0 && s.effLayer !== sameLayerOnly) continue;
      const abx = s.bx - s.ax,
        abz = s.bz - s.az;
      const lenSq = abx * abx + abz * abz;
      let t = 0;
      if (lenSq > 1e-4) {
        t = ((x - s.ax) * abx + (z - s.az) * abz) / lenSq;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
      }
      const d = Math.hypot(x - (s.ax + t * abx), z - (s.az + t * abz));
      if (d < s.halfW + margin) return true;
    }
    return false;
  };

  const overlapsNonCarSeg = (x: number, z: number, ownRoadIdx: number, margin: number): boolean => {
    const gx = Math.floor(x / cellSz);
    const gz = Math.floor(z / cellSz);
    const arr = nonCarSegBuckets.get(`${gx},${gz}`);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (s.roadIdx === ownRoadIdx) continue;
      const abx = s.bx - s.ax,
        abz = s.bz - s.az;
      const lenSq = abx * abx + abz * abz;
      let t = 0;
      if (lenSq > 1e-4) {
        t = ((x - s.ax) * abx + (z - s.az) * abz) / lenSq;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
      }
      const d = Math.hypot(x - (s.ax + t * abx), z - (s.az + t * abz));
      if (d < s.halfW + margin) return true;
    }
    return false;
  };

  const overlapsOtherRoad = (x: number, z: number, ownRoadIdx: number, margin: number): boolean =>
    overlapsCarSeg(x, z, ownRoadIdx, margin, 'any') ||
    overlapsNonCarSeg(x, z, ownRoadIdx, margin * 0.8);

  const samplePolylineFrac = (pts: [number, number][], cum: Float64Array, total: number, frac: number): [number, number] => {
    if (total <= 1e-3 || pts.length < 2) return pts[0];
    const target = Math.min(total, Math.max(0, total * frac));
    for (let i = 0; i < pts.length - 1; i++) {
      if (cum[i + 1] >= target || i === pts.length - 2) {
        const segL = Math.max(1e-4, cum[i + 1] - cum[i]);
        const lt = Math.min(1, Math.max(0, (target - cum[i]) / segL));
        return [
          pts[i][0] + (pts[i + 1][0] - pts[i][0]) * lt,
          pts[i][1] + (pts[i + 1][1] - pts[i][1]) * lt,
        ];
      }
    }
    return pts[pts.length - 1];
  };

  // 2. Filter duplicate parallel 'footway' ribbons (both surface sidewalks AND duplicate bridge sidewalk beams!)
  // Real boulevards like La Rambla beachfront are 'pedestrian' (preserved 100%), while streets like
  // "Rambla de Sant Joan" or "General Weyler" had separate parallel 'footway' ways causing floating tan tiles & triple viaduct beams!
  const skipRoad = new Uint8Array(nRoads);
  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    const road = data.roads[rIdx];
    if (!roadWidthsComputed[rIdx] || road.p.length < 2 || road.tu === 1) continue;
    if (road.t === 'footway') {
      const cum = roadCumLens[rIdx]!;
      const tot = roadTotalLens[rIdx];
      const pA = samplePolylineFrac(road.p, cum, tot, 0.15);
      const pB = samplePolylineFrac(road.p, cum, tot, 0.50);
      const pC = samplePolylineFrac(road.p, cum, tot, 0.85);
      if (road.br === 1) {
        // Parallel sidewalk on a car bridge overlaps a car bridge at all 3 fractions (standalone perpendicular footbridges do NOT!)
        if (
          overlapsCarSeg(pA[0], pA[1], rIdx, 7.8, 'bridge') &&
          overlapsCarSeg(pB[0], pB[1], rIdx, 7.8, 'bridge') &&
          overlapsCarSeg(pC[0], pC[1], rIdx, 7.8, 'bridge')
        ) {
          skipRoad[rIdx] = 1;
        }
      } else {
        let hits = 0;
        if (overlapsCarSeg(pA[0], pA[1], rIdx, 3.6, 'surface')) hits++;
        if (overlapsCarSeg(pB[0], pB[1], rIdx, 3.6, 'surface')) hits++;
        if (overlapsCarSeg(pC[0], pC[1], rIdx, 3.6, 'surface')) hits++;
        if (hits >= 2) {
          skipRoad[rIdx] = 1;
        }
      }
    }
  }

  // 3. Global 2-Pass Bridge, Multi-Level Overpass (layer>=2), Ramp Merge & Embankment Elevation Solver!
  // IMPORTANT: Never use unweighted vertex-index smoothing on non-uniform OSM polylines (a 4m intersection node
  // next to a 100m hillside block would get yanked +1.4m into mid-air!). Surface roads instead sample terrain
  // directly at every 4m sub-step and table-snap flush across intersecting higher-priority avenues!
  const vKey = (x: number, z: number) => `${Math.round(x * 2)}_${Math.round(z * 2)}`;
  const groundRoadNodes = new Set<string>();
  const groundNodeCount = new Map<string, number>();
  const bridgeInteriorNodes = new Set<string>();
  const bridgeNodeCount = new Map<string, number>();
  const roadGroundY: (Float64Array | null)[] = new Array(nRoads).fill(null);

  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    const r = data.roads[rIdx];
    if (!roadWidthsComputed[rIdx] || r.p.length < 2 || r.tu === 1 || skipRoad[rIdx]) continue;
    const nPts = r.p.length;
    const gy = new Float64Array(nPts);
    for (let i = 0; i < nPts; i++) {
      gy[i] = elevation.getHeight(r.p[i][0], r.p[i][1]);
    }
    roadGroundY[rIdx] = gy;

    if (r.br === 1) {
      for (let i = 0; i < nPts; i++) {
        const k = vKey(r.p[i][0], r.p[i][1]);
        bridgeNodeCount.set(k, (bridgeNodeCount.get(k) || 0) + 1);
        if (i > 0 && i < nPts - 1) bridgeInteriorNodes.add(k);
      }
    } else {
      for (let i = 0; i < nPts; i++) {
        const k = vKey(r.p[i][0], r.p[i][1]);
        groundRoadNodes.add(k);
        groundNodeCount.set(k, (groundNodeCount.get(k) || 0) + 1);
      }
    }
  }

  const isEffBridge = new Uint8Array(nRoads);
  const bridgeStartOnGround = new Uint8Array(nRoads);
  const bridgeEndOnGround = new Uint8Array(nRoads);
  const abutmentZeroCushionNodes = new Set<string>();

  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    const r = data.roads[rIdx];
    if (!roadWidthsComputed[rIdx] || r.p.length < 2 || r.tu === 1 || skipRoad[rIdx] || r.br !== 1) continue;
    const k0 = vKey(r.p[0][0], r.p[0][1]);
    const kN = vKey(r.p[r.p.length - 1][0], r.p[r.p.length - 1][1]);
    const shared0 = (bridgeNodeCount.get(k0) || 0) > 1;
    const sharedN = (bridgeNodeCount.get(kN) || 0) > 1;
    if (roadTotalLens[rIdx] >= 12 || shared0 || sharedN) {
      isEffBridge[rIdx] = 1;
      const g0 = groundRoadNodes.has(k0) && !bridgeInteriorNodes.has(k0);
      const gN = groundRoadNodes.has(kN) && !bridgeInteriorNodes.has(kN);
      bridgeStartOnGround[rIdx] = g0 ? 1 : 0;
      bridgeEndOnGround[rIdx] = gN ? 1 : 0;
      if (g0) abutmentZeroCushionNodes.add(k0);
      if (gN) abutmentZeroCushionNodes.add(kN);
    }
  }

  const sharedBridgeDeckY = new Map<string, number>();
  const roadBridgeVertY: (Float64Array | null)[] = new Array(nRoads).fill(null);
  const bridgeMinClearY = new Float64Array(nRoads).fill(-999);

  // Pass 3A: Layer-1 viaducts & ramps (continuous viaducts first so interior merge nodes like [1.8,-183.8] have exact deck Y!)
  for (let subPass = 0; subPass < 2; subPass++) {
    for (let rIdx = 0; rIdx < nRoads; rIdx++) {
      if (!isEffBridge[rIdx]) continue;
      const r = data.roads[rIdx];
      const effLy = Math.max(1, r.ly || 1);
      if (effLy > 1) continue;
      const g0 = bridgeStartOnGround[rIdx] === 1;
      const gN = bridgeEndOnGround[rIdx] === 1;
      if (subPass === 0 && (g0 || gN)) continue;
      if (subPass === 1 && !g0 && !gN) continue;

      const gy = roadGroundY[rIdx]!;
      const nPts = r.p.length;
      const vy = new Float64Array(nPts);
      const isCar = DRIVABLE_TYPES.has(r.t);
      const sLift = surfaceLiftOf(r.t, isCar, r.t === 'cycleway');
      const nomLift = isMotorwayFamily(r.t) ? 1.45 : 3.4;

      if (!g0 && !gN) {
        for (let i = 0; i < nPts; i++) {
          const k = vKey(r.p[i][0], r.p[i][1]);
          const prev = sharedBridgeDeckY.get(k);
          const y = prev !== undefined ? Math.max(prev, gy[i] + sLift + nomLift) : gy[i] + sLift + nomLift;
          vy[i] = y;
          sharedBridgeDeckY.set(k, y);
        }
      } else {
        const k0 = vKey(r.p[0][0], r.p[0][1]);
        const kN = vKey(r.p[nPts - 1][0], r.p[nPts - 1][1]);
        const yStart = g0 ? gy[0] + sLift : (sharedBridgeDeckY.get(k0) ?? gy[0] + sLift + nomLift);
        const yEnd = gN ? gy[nPts - 1] + sLift : (sharedBridgeDeckY.get(kN) ?? gy[nPts - 1] + sLift + nomLift);
        const cum = roadCumLens[rIdx]!;
        const tot = Math.max(1, roadTotalLens[rIdx]);
        for (let i = 0; i < nPts; i++) {
          const u = cum[i] / tot;
          if (g0 && gN) {
            const arch = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u))), 0.7);
            vy[i] = Math.max(gy[i] + sLift, yStart + (yEnd - yStart) * u) + nomLift * arch;
          } else {
            const sU = 0.35 * u + 0.65 * (u * u * (3 - 2 * u));
            vy[i] = Math.max(gy[i] + sLift, yStart + (yEnd - yStart) * sU);
          }
          const ki = vKey(r.p[i][0], r.p[i][1]);
          if ((!g0 && i === 0) || (!gN && i === nPts - 1) || (i > 0 && i < nPts - 1)) {
            sharedBridgeDeckY.set(ki, Math.max(sharedBridgeDeckY.get(ki) ?? -999, vy[i]));
          }
        }
      }
      roadBridgeVertY[rIdx] = vy;
    }
  }

  // Helper to sample max layer-1 bridge deck Y near (x, z) so layer-2+ overpasses clear lower viaducts by >= 3.85m!
  const sampleLowerBridgeDeckY = (x: number, z: number, maxLayerExclusive: number): number => {
    let best = -999;
    const gx0 = Math.floor((x - 18) / cellSz),
      gx1 = Math.floor((x + 18) / cellSz);
    const gz0 = Math.floor((z - 18) / cellSz),
      gz1 = Math.floor((z + 18) / cellSz);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const arr = carSegBuckets.get(`${gx},${gz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const s = arr[i];
          if (!s.isBridge || s.effLayer >= maxLayerExclusive) continue;
          const bvy = roadBridgeVertY[s.roadIdx];
          if (!bvy) continue;
          const abx = s.bx - s.ax,
            abz = s.bz - s.az;
          const lenSq = abx * abx + abz * abz;
          let t = 0;
          if (lenSq > 1e-4) {
            t = ((x - s.ax) * abx + (z - s.az) * abz) / lenSq;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
          }
          const d = Math.hypot(x - (s.ax + t * abx), z - (s.az + t * abz));
          if (d <= s.halfW + 16) {
            // Estimate lower bridge deck Y from its solved polyline vertices
            const rLow = data.roads[s.roadIdx];
            for (let vi = 0; vi < rLow.p.length - 1; vi++) {
              if (
                Math.abs(rLow.p[vi][0] - s.ax) < 0.05 &&
                Math.abs(rLow.p[vi][1] - s.az) < 0.05
              ) {
                const yEst = bvy[vi] + (bvy[vi + 1] - bvy[vi]) * t;
                if (yEst > best) best = yEst;
                break;
              }
            }
          }
        }
      }
    }
    return best;
  };

  // Pass 3B: Layer-2+ overpasses (e.g. Carrer del General Weyler over C-31, Pont del Molinet, Nus de la Trinitat)
  const elevatedAbutmentY = new Map<string, number>();
  const ly2Indices: number[] = [];
  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    if (!isEffBridge[rIdx]) continue;
    const effLy = Math.max(1, data.roads[rIdx].ly || 1);
    if (effLy >= 2) ly2Indices.push(rIdx);
  }
  ly2Indices.sort((a, b) => (data.roads[a].ly || 2) - (data.roads[b].ly || 2));

  // Propagate required overpass clearance across connected layer-2+ bridge chains (e.g. Weyler segments 57 + 371)
  for (const rIdx of ly2Indices) {
    const r = data.roads[rIdx];
    const effLy = Math.max(2, r.ly || 2);
    const cum = roadCumLens[rIdx]!;
    const tot = roadTotalLens[rIdx];
    let maxUnder = -999;
    for (let s = 0; s <= 6; s++) {
      const pt = samplePolylineFrac(r.p, cum, tot, s / 6);
      const uY = sampleLowerBridgeDeckY(pt[0], pt[1], effLy);
      if (uY > maxUnder) maxUnder = uY;
    }
    const fallbackLift = 4.8 + (effLy - 2) * 4.2;
    const gy = roadGroundY[rIdx]!;
    let minGround = 9999;
    for (let i = 0; i < gy.length; i++) if (gy[i] < minGround) minGround = gy[i];
    bridgeMinClearY[rIdx] =
      maxUnder > -900 ? maxUnder + 3.95 : minGround + 0.50 + fallbackLift;
  }
  // Unify clearance across chained layer-2+ segments sharing an interior bridge node
  for (let pass = 0; pass < 2; pass++) {
    const nodeClear = new Map<string, number>();
    for (const rIdx of ly2Indices) {
      const r = data.roads[rIdx];
      for (const pt of r.p) {
        const k = vKey(pt[0], pt[1]);
        nodeClear.set(k, Math.max(nodeClear.get(k) ?? -999, bridgeMinClearY[rIdx]));
      }
    }
    for (const rIdx of ly2Indices) {
      const r = data.roads[rIdx];
      for (const pt of r.p) {
        const c = nodeClear.get(vKey(pt[0], pt[1])) ?? -999;
        if (c > bridgeMinClearY[rIdx]) bridgeMinClearY[rIdx] = c;
      }
    }
  }
  for (const rIdx of ly2Indices) {
    const r = data.roads[rIdx];
    const gy = roadGroundY[rIdx]!;
    const nPts = r.p.length;
    const vy = new Float64Array(nPts);
    const isCar = DRIVABLE_TYPES.has(r.t);
    const sLift = surfaceLiftOf(r.t, isCar, r.t === 'cycleway');
    const minClear = bridgeMinClearY[rIdx];
    for (let i = 0; i < nPts; i++) {
      const k = vKey(r.p[i][0], r.p[i][1]);
      const y = Math.max(gy[i] + sLift, minClear, sharedBridgeDeckY.get(k) ?? -999);
      vy[i] = y;
      sharedBridgeDeckY.set(k, y);
      if ((i === 0 && bridgeStartOnGround[rIdx]) || (i === nPts - 1 && bridgeEndOnGround[rIdx])) {
        if (y > gy[i] + sLift + 0.08) {
          elevatedAbutmentY.set(k, Math.max(elevatedAbutmentY.get(k) ?? -999, y));
          abutmentZeroCushionNodes.add(k);
        }
      }
    }
    roadBridgeVertY[rIdx] = vy;
  }

  // Pass 3C: Record exact 58m embankment approach lifts ONLY on non-bridge streets meeting an elevated layer-2+ bridge abutment
  const roadEmbankStart = new Float64Array(nRoads);
  const roadEmbankEnd = new Float64Array(nRoads);
  if (elevatedAbutmentY.size > 0) {
    for (let rIdx = 0; rIdx < nRoads; rIdx++) {
      const r = data.roads[rIdx];
      if (!roadGroundY[rIdx] || isEffBridge[rIdx] || r.tu === 1 || skipRoad[rIdx]) continue;
      const gy = roadGroundY[rIdx]!;
      const nPts = r.p.length;
      const isCar = DRIVABLE_TYPES.has(r.t);
      const sLift = surfaceLiftOf(r.t, isCar, r.t === 'cycleway');
      const k0 = vKey(r.p[0][0], r.p[0][1]);
      const kN = vKey(r.p[nPts - 1][0], r.p[nPts - 1][1]);
      const abut0 = elevatedAbutmentY.get(k0);
      const abutN = elevatedAbutmentY.get(kN);
      if (abut0 !== undefined) {
        roadEmbankStart[rIdx] = Math.max(0, abut0 - sLift - gy[0]);
      }
      if (abutN !== undefined) {
        roadEmbankEnd[rIdx] = Math.max(0, abutN - sLift - gy[nPts - 1]);
      }
    }
  }

  // Transverse Intersection Table Snap: flattens side streets across intersecting higher-priority avenues
  // so side streets on steep Badalona hills NEVER poke diagonal wedges through main lanes or launch into mid-air!
  const evalSurfacePointY = (
    px: number,
    pz: number,
    lx: number,
    lz: number,
    rx: number,
    rz: number,
    txU: number,
    tzU: number,
    distAlong: number,
    totLen: number,
    ownIdx: number,
    ownHalfW: number,
    ownPrio: number,
    ownLift: number,
    isCar: boolean,
    zeroCushWeight: number
  ): { surfY: number; embLift: number; realG: number } => {
    const realG = elevation.getHeight(px, pz);
    // Smooth 5-point +/-10m longitudinal vertical curve filter (clamped to +/-28cm) to eliminate grade-change kinks
    const hm2 = elevation.getHeight(px - txU * 10.0, pz - tzU * 10.0);
    const hm1 = elevation.getHeight(px - txU * 5.0, pz - tzU * 5.0);
    const hp1 = elevation.getHeight(px + txU * 5.0, pz + tzU * 5.0);
    const hp2 = elevation.getHeight(px + txU * 10.0, pz + tzU * 10.0);
    const smoothAvg = hm2 * 0.14 + hm1 * 0.22 + realG * 0.28 + hp1 * 0.22 + hp2 * 0.14;
    const microDelta = Math.max(-0.28, Math.min(0.28, smoothAvg - realG));

    const emb0 = roadEmbankStart[ownIdx];
    const embN = roadEmbankEnd[ownIdx];
    let embLift = 0;
    if (emb0 > 0.02) {
      const f = Math.max(0, 1 - distAlong / 58.0);
      embLift += emb0 * f * f * (3 - 2 * f);
    }
    if (embN > 0.02) {
      const f = Math.max(0, 1 - (totLen - distAlong) / 58.0);
      embLift += embN * f * f * (3 - 2 * f);
    }

    const edgeMax = Math.max(elevation.getHeight(lx, lz), elevation.getHeight(rx, rz));
    const crossCush = Math.min(0.14, Math.max(0, edgeMax - realG) * 0.35) * zeroCushWeight;
    let surfY = realG + microDelta * zeroCushWeight + crossCush + embLift + ownLift;

    if (isCar && embLift < 0.12) {
      const gx = Math.floor(px / cellSz);
      const gz = Math.floor(pz / cellSz);
      const arr = carSegBuckets.get(`${gx},${gz}`);
      if (arr) {
        let bestW = 0;
        let targetMainY = surfY;
        for (let k = 0; k < arr.length; k++) {
          const s = arr[k];
          if (s.roadIdx === ownIdx || s.isBridge) continue;
          const dominates =
            s.prio > ownPrio ||
            (s.prio === ownPrio &&
              (s.halfW > ownHalfW + 0.1 ||
                (Math.abs(s.halfW - ownHalfW) <= 0.1 && s.roadIdx < ownIdx)));
          if (!dominates) continue;
          // Skip parallel carriageways & collinear continuations; only table-snap transverse/angled intersections!
          const absDot = Math.abs(txU * s.ux + tzU * s.uz);
          if (absDot > 0.84) continue;

          const along = (px - s.ax) * s.ux + (pz - s.az) * s.uz;
          if (along < -1.8 || along > s.len + 1.8) continue;
          const clAlong = along < 0 ? 0 : along > s.len ? s.len : along;
          const projX = s.ax + s.ux * clAlong;
          const projZ = s.az + s.uz * clAlong;
          const latD = Math.hypot(px - projX, pz - projZ);
          const blendZone = 5.8;
          if (latD >= s.halfW + blendZone) continue;

          const u = latD <= s.halfW ? 0 : (latD - s.halfW) / blendZone;
          const wSnap = 1 - u * u * (3 - 2 * u);
          if (wSnap > bestW) {
            bestW = wSnap;
            // Place side street 4mm beneath main avenue markings inside the intersection table
            targetMainY = elevation.getHeight(projX, projZ) + s.surfLift - 0.004;
          }
        }
        if (bestW > 0) {
          surfY = surfY * (1 - bestW) + targetMainY * bestW;
        }
      }
    }

    return { surfY, embLift, realG };
  };

  // Track car-road junctions & bends to stamp smooth rounded asphalt discs BELOW lane markings
  const junctionNodes = new Map<
    string,
    { x: number; z: number; minY: number; radius: number; deg: number }
  >();
  const jNodeKey = (x: number, z: number) => `${Math.round(x)}_${Math.round(z)}`;

  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    if (skipRoad[rIdx]) continue;
    const road = data.roads[rIdx];
    const width = roadWidthsComputed[rIdx];
    if (!width || road.p.length < 2) continue;

    const isCarRoad = DRIVABLE_TYPES.has(road.t);
    const isBridge = road.br === 1;
    const isTunnel = road.tu === 1;
    const isPedestrian =
      road.t === 'pedestrian' || road.t === 'footway' || road.t === 'steps';
    const isCycleway = road.t === 'cycleway';

    // True UNDERGROUND drivable & walkable underpasses (e.g. Martí Pujol under Rodalies R1 tracks!)
    // Terrain is carved open along the corridor; retaining walls & ceiling stay STRICTLY below surface level!
    if (isTunnel) {
      if ((isCarRoad || isPedestrian || isCycleway) && road.p.length >= 2) {
        let totalLen = 0;
        for (let i = 0; i < road.p.length - 1; i++) {
          totalLen += Math.hypot(road.p[i + 1][0] - road.p[i][0], road.p[i + 1][1] - road.p[i][1]);
        }
        if (totalLen >= 6) {
          const halfW = width * 0.5;
          const tunH = 3.6;
          const floorBuf = isCarRoad ? tunnelFloorBuf : isCycleway ? cycleBuf : panotBuf;
          let acc = 0;
          for (let i = 0; i < road.p.length - 1; i++) {
            const [ax, az] = road.p[i];
            const [bx, bz] = road.p[i + 1];
            const dx = bx - ax, dz = bz - az;
            const segLen = Math.hypot(dx, dz);
            if (segLen < 0.2) continue;
            const nxU = -dz / segLen, nzU = dx / segLen;
            const px = nxU * halfW, pz = nzU * halfW;
            const steps = Math.max(2, Math.ceil(segLen / 4));
            for (let s = 0; s < steps; s++) {
              const t0 = s / steps, t1 = (s + 1) / steps;
              const u0 = (acc + segLen * t0) / totalLen;
              const u1 = (acc + segLen * t1) / totalLen;
              // Smooth underground dip: 0m at portals -> -4.2m underground right under the railway tracks!
              const dip0 = -4.2 * Math.sin(Math.min(1, Math.max(0, u0)) * Math.PI);
              const dip1 = -4.2 * Math.sin(Math.min(1, Math.max(0, u1)) * Math.PI);
              const x0 = ax + dx * t0, z0 = az + dz * t0;
              const x1 = ax + dx * t1, z1 = az + dz * t1;
              const surf0 = elevation.getHeight(x0, z0) + 0.46;
              const surf1 = elevation.getHeight(x1, z1) + 0.46;
              const y0 = surf0 + dip0;
              const y1 = surf1 + dip1;
              const l0x = x0 + px, l0z = z0 + pz, r0x = x0 - px, r0z = z0 - pz;
              const l1x = x1 + px, l1z = z1 + pz, r1x = x1 - px, r1z = z1 - pz;

              // Drivable/walkable sunken floor (+Y upward)
              pushQuad(floorBuf, r0x, y0, r0z, l0x, y0, l0z, l1x, y1, l1z, r1x, y1, r1z, 0, 1, 0, 0, u0 * 4, 1, u1 * 4);

              // Retaining walls strictly capped AT OR BELOW surface height (NEVER poking out as grey walls!)
              if (dip0 < -0.25 || dip1 < -0.25) {
                const top0 = Math.min(y0 + tunH, surf0 - 0.05);
                const top1 = Math.min(y1 + tunH, surf1 - 0.05);
                if (top0 > y0 + 0.15 && top1 > y1 + 0.15) {
                  pushQuad(structureBuf, l1x, y1, l1z, l0x, y0, l0z, l0x, top0, l0z, l1x, top1, l1z, -nxU, 0, -nzU, 0, 0, 1, 1);
                  pushQuad(structureBuf, r0x, y0, r0z, r1x, y1, r1z, r1x, top1, r1z, r0x, top0, r0z, nxU, 0, nzU, 0, 0, 1, 1);
                }
              }

              // Concrete underpass ceiling + LED lighting strip ONLY deep under the tracks (strictly below surface!)
              if (dip0 < -2.4 && dip1 < -2.4) {
                const ceil0 = Math.min(y0 + tunH, surf0 - 0.08);
                const ceil1 = Math.min(y1 + tunH, surf1 - 0.08);
                pushQuad(structureBuf, r0x, ceil0, r0z, l0x, ceil0, l0z, l1x, ceil1, l1z, r1x, ceil1, r1z, 0, -1, 0, 0, 0, 1, 1);
                // Glowing LED strip along underground ceiling
                pushQuad(
                  tunnelLightBuf,
                  x0 - nxU * 0.35, ceil0 - 0.08, z0 - nzU * 0.35,
                  x0 + nxU * 0.35, ceil0 - 0.08, z0 + nzU * 0.35,
                  x1 + nxU * 0.35, ceil1 - 0.08, z1 + nzU * 0.35,
                  x1 - nxU * 0.35, ceil1 - 0.08, z1 - nzU * 0.35,
                  0, -1, 0, 0, 0, 1, 1
                );
              }
            }
            acc += segLen;
          }
        }
      }
      continue;
    }

    if (isCarRoad && !isBridge) {
      drivableRoads.push(road);
    }

    let targetBuf = asphaltBuf;
    const surf = road.s || '';
    const rName = (road.n || '').toLowerCase();
    if (surf === 'wood') targetBuf = woodBuf;
    else if (isCycleway) targetBuf = cycleBuf;
    else if (rName.includes('rambla') && isPedestrian) targetBuf = sauloBuf;
    else if (surf === 'compacted' || surf === 'gravel' || surf === 'sand') targetBuf = sauloBuf;
    else if (
      surf === 'cobblestone' ||
      rName.includes('carrer de mar') ||
      rName.includes('carrer de la costa') ||
      rName.includes('carrer de dalt') ||
      rName.includes('carrer del temple')
    ) {
      targetBuf = cobbleBuf;
    } else if (isPedestrian) {
      targetBuf = surf === 'concrete:plates' ? concreteBuf : panotBuf;
    } else if (surf === 'concrete:plates' && !isCarRoad) {
      targetBuf = concreteBuf;
    } else if (isCarRoad) {
      if (road.t === 'motorway' || road.t === 'trunk' || road.t === 'primary' || (road.l && road.l >= 3)) {
        targetBuf = asphaltMultiBuf;
      } else if (road.o === 1 && (road.t === 'residential' || road.t === 'unclassified')) {
        targetBuf = asphaltOneWayBuf;
      } else {
        targetBuf = asphaltBuf;
      }
    }

    const halfW = width * 0.5;
    const totalRoadLen = roadTotalLens[rIdx];
    const effBridge = isEffBridge[rIdx] === 1;
    const effLayer = effBridge ? Math.max(1, road.ly || 1) : 0;

    const hasSidewalks =
      !effBridge &&
      (road.t === 'primary' ||
        road.t === 'secondary' ||
        road.t === 'tertiary' ||
        road.t === 'residential' ||
        road.t === 'unclassified');
    const sidewalkW = road.t === 'primary' || road.t === 'secondary' ? 2.6 : 1.9;

    const surfaceLift = surfaceLiftOf(road.t, isCarRoad, isCycleway);
    const baseLift = surfaceLift;
    const ownPrio = roadPriorityOf(road.t);

    const nPts = road.p.length;
    const smoothVertY = roadGroundY[rIdx]!;
    const solvedBridgeY = roadBridgeVertY[rIdx];
    const isMwFam = isMotorwayFamily(road.t);
    const bridgeNomLift = effLayer >= 2 ? 4.8 + (effLayer - 2) * 4.2 : isMwFam ? 1.45 : 3.4;

    // Register surface car-road vertices into junctionNodes (placed 14mm BELOW road markings!)
    if (isCarRoad && !effBridge) {
      const cum = roadCumLens[rIdx]!;
      for (let i = 0; i < nPts; i++) {
        const [jx, jz] = road.p[i];
        const jk = jNodeKey(jx, jz);
        let emb = 0;
        if (roadEmbankStart[rIdx] > 0.02) {
          const f = Math.max(0, 1 - cum[i] / 58.0);
          emb += roadEmbankStart[rIdx] * f * f * (3 - 2 * f);
        }
        if (roadEmbankEnd[rIdx] > 0.02) {
          const f = Math.max(0, 1 - (totalRoadLen - cum[i]) / 58.0);
          emb += roadEmbankEnd[rIdx] * f * f * (3 - 2 * f);
        }
        const jy = smoothVertY[i] + emb + surfaceLift;
        const prev = junctionNodes.get(jk);
        const degInc = i === 0 || i === nPts - 1 ? 1 : 2;
        if (!prev) {
          junctionNodes.set(jk, { x: jx, z: jz, minY: jy, radius: halfW, deg: degInc });
        } else {
          prev.deg += degInc;
          if (halfW > prev.radius) prev.radius = halfW;
          if (jy < prev.minY) prev.minY = jy;
        }
      }
    }

    // Precompute mitered vertex normals along the road polyline so curves & roundabouts form a watertight continuous ribbon
    const miterNx = new Float64Array(nPts);
    const miterNz = new Float64Array(nPts);
    const isClosedLoop =
      nPts >= 4 &&
      Math.hypot(road.p[0][0] - road.p[nPts - 1][0], road.p[0][1] - road.p[nPts - 1][1]) < 0.8;
    const segNx: number[] = new Array(nPts - 1).fill(0);
    const segNz: number[] = new Array(nPts - 1).fill(0);
    for (let sIdx = 0; sIdx < nPts - 1; sIdx++) {
      const sdx = road.p[sIdx + 1][0] - road.p[sIdx][0];
      const sdz = road.p[sIdx + 1][1] - road.p[sIdx][1];
      const sl = Math.hypot(sdx, sdz);
      if (sl >= 0.05) {
        segNx[sIdx] = -sdz / sl;
        segNz[sIdx] = sdx / sl;
      }
    }
    for (let k = 0; k < nPts; k++) {
      let prevIdx = k - 1;
      let nextIdx = k;
      if (k === 0) prevIdx = isClosedLoop ? nPts - 2 : 0;
      if (k === nPts - 1) nextIdx = isClosedLoop ? 0 : nPts - 2;
      while (prevIdx > 0 && segNx[prevIdx] === 0 && segNz[prevIdx] === 0) prevIdx--;
      while (nextIdx < nPts - 2 && segNx[nextIdx] === 0 && segNz[nextIdx] === 0) nextIdx++;
      const n0x = segNx[prevIdx] ?? 0;
      const n0z = segNz[prevIdx] ?? 0;
      const n1x = segNx[nextIdx] ?? n0x;
      const n1z = segNz[nextIdx] ?? n0z;
      let mx = n0x + n1x;
      let mz = n0z + n1z;
      const mLen = Math.hypot(mx, mz);
      if (mLen < 1e-4) {
        miterNx[k] = n1x;
        miterNz[k] = n1z;
      } else {
        mx /= mLen;
        mz /= mLen;
        const dot = mx * n1x + mz * n1z;
        const mScale = dot > 0.42 ? Math.min(1.5, 1.0 / dot) : 1.0;
        miterNx[k] = mx * mScale;
        miterNz[k] = mz * mScale;
      }
    }

    let accumLen = 0;
    for (let i = 0; i < road.p.length - 1; i++) {
      const [ax, az] = road.p[i];
      const [bx, bz] = road.p[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.2) continue;

      if (road.n) {
        namedSegments.push({ ax, az, bx, bz, name: road.n, type: road.t, width, length: segLen });
      }

      // Fine 2.6m longitudinal steps on car roads so hills & curves flow smoothly without planar chords
      const steps = Math.max(1, Math.ceil(segLen / (isCarRoad ? 2.6 : 4.2)));
      const px = (-dz / segLen) * halfW;
      const pz = (dx / segLen) * halfW;
      const nxUnit = -dz / segLen;
      const nzUnit = dx / segLen;
      const u0x = miterNx[i];
      const u0z = miterNz[i];
      const u1x = miterNx[i + 1];
      const u1z = miterNz[i + 1];
      const m0x = u0x * halfW;
      const m0z = u0z * halfW;
      const m1x = u1x * halfW;
      const m1z = u1z * halfW;
      const segHeading = Math.atan2(-dx, -dz);

      if (isPedestrian && !isBridge && segLen > 10 && bollardPositions.length < 90) {
        const offset = halfW * 0.85;
        const bxL = ax + dx * 0.15 + nxUnit * offset;
        const bzL = az + dz * 0.15 + nzUnit * offset;
        const bxR = ax + dx * 0.15 - nxUnit * offset;
        const bzR = az + dz * 0.15 - nzUnit * offset;
        bollardPositions.push([bxL, elevation.getHeight(bxL, bzL) + baseLift, bzL]);
        bollardPositions.push([bxR, elevation.getHeight(bxR, bzR) + baseLift, bzR]);
      }

      if (
        isCarRoad &&
        !isBridge &&
        road.t !== 'motorway' &&
        road.t !== 'trunk' &&
        segLen >= 16 &&
        i === 0
      ) {
        const cwStart = 2.2 / segLen;
        const cwEnd = 5.4 / segLen;
        const cx0 = ax + dx * cwStart;
        const cz0 = az + dz * cwStart;
        const cx1 = ax + dx * cwEnd;
        const cz1 = az + dz * cwEnd;
        const cwHalf = halfW * 0.86;
        const cwy0 = elevation.getHeight(cx0, cz0) + baseLift + 0.03;
        const cwy1 = elevation.getHeight(cx1, cz1) + baseLift + 0.03;
        pushQuad(
          crosswalkBuf,
          cx0 - nxUnit * cwHalf, cwy0, cz0 - nzUnit * cwHalf,
          cx0 + nxUnit * cwHalf, cwy0, cz0 + nzUnit * cwHalf,
          cx1 + nxUnit * cwHalf, cwy1, cz1 + nzUnit * cwHalf,
          cx1 - nxUnit * cwHalf, cwy1, cz1 - nzUnit * cwHalf,
          0, 1, 0,
          0, 0, 1, 1
        );
      }

      // Raised 3D Sidewalks (+12cm ABOVE asphalt!) evaluated across the WHOLE block so we NEVER emit
      // chopped 5m "postage-stamp" floating white squares next to bike lanes, medians, or intersections!
      const trimDist = Math.min(segLen * 0.22, halfW + 1.5);
      const swSpanLen = segLen - trimDist * 2;
      const canPlaceSidewalk = hasSidewalks && swSpanLen >= 11.5;
      const swMinT = canPlaceSidewalk ? trimDist / segLen : 1;
      const swMaxT = canPlaceSidewalk ? 1 - trimDist / segLen : 0;

      let allowLeftSW = false;
      let allowRightSW = false;
      if (canPlaceSidewalk) {
        allowLeftSW = true;
        allowRightSW = true;
        const sampleQs = [0.04, 0.27, 0.50, 0.73, 0.96];
        for (let qi = 0; qi < sampleQs.length; qi++) {
          const qt = swMinT + (swMaxT - swMinT) * sampleQs[qi];
          const qx = ax + dx * qt;
          const qz = az + dz * qt;
          if (allowLeftSW) {
            const lMidX = qx + px + nxUnit * (sidewalkW * 0.5);
            const lMidZ = qz + pz + nzUnit * (sidewalkW * 0.5);
            const lOutX = qx + px + nxUnit * sidewalkW;
            const lOutZ = qz + pz + nzUnit * sidewalkW;
            if (
              overlapsCarSeg(lMidX, lMidZ, rIdx, sidewalkW * 0.65, 'any') ||
              overlapsCarSeg(lOutX, lOutZ, rIdx, 0.9, 'any') ||
              overlapsNonCarSeg(lMidX, lMidZ, rIdx, sidewalkW * 0.55) ||
              overlapsNonCarSeg(lOutX, lOutZ, rIdx, 0.65)
            ) {
              allowLeftSW = false;
            }
          }
          if (allowRightSW) {
            const rMidX = qx - px - nxUnit * (sidewalkW * 0.5);
            const rMidZ = qz - pz - nzUnit * (sidewalkW * 0.5);
            const rOutX = qx - px - nxUnit * sidewalkW;
            const rOutZ = qz - pz - nzUnit * sidewalkW;
            if (
              overlapsCarSeg(rMidX, rMidZ, rIdx, sidewalkW * 0.65, 'any') ||
              overlapsCarSeg(rOutX, rOutZ, rIdx, 0.9, 'any') ||
              overlapsNonCarSeg(rMidX, rMidZ, rIdx, sidewalkW * 0.55) ||
              overlapsNonCarSeg(rOutX, rOutZ, rIdx, 0.65)
            ) {
              allowRightSW = false;
            }
          }
        }
      }

      // Place authentic Catalan benches, trash bins (papeleras), and recycling containers ON verified raised sidewalks!
      if ((allowLeftSW || allowRightSW) && segLen >= 22) {
        const midX = (ax + bx) * 0.5;
        const midZ = (az + bz) * 0.5;
        const midG = (smoothVertY[i] + smoothVertY[i + 1]) * 0.5;
        const baseM = Math.max(
          midG,
          elevation.getHeight(midX + px, midZ + pz),
          elevation.getHeight(midX - px, midZ - pz)
        );
        const swTopY = baseM + baseLift + 0.14;
        const prefSide = i % 2 === 0 ? 1 : -1;
        const side =
          prefSide === 1
            ? allowLeftSW
              ? 1
              : -1
            : allowRightSW
              ? -1
              : 1;

        if (benchTransforms.length < 65) {
          const bDist = halfW + sidewalkW * 0.58;
          const bxPos = midX + nxUnit * bDist * side;
          const bzPos = midZ + nzUnit * bDist * side;
          if (!overlapsOtherRoad(bxPos, bzPos, rIdx, 1.4)) {
            benchTransforms.push([bxPos, swTopY, bzPos, segHeading + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5)]);
            if (trashBinPositions.length < 85) {
              const txPos = bxPos + (dx / segLen) * 2.0;
              const tzPos = bzPos + (dz / segLen) * 2.0;
              if (!overlapsOtherRoad(txPos, tzPos, rIdx, 1.2)) {
                trashBinPositions.push([txPos, swTopY, tzPos]);
              }
            }
          }
        }
        if (allowRightSW && segLen >= 38 && containerBays.length < 18 && i % 3 === 1) {
          const cDist = halfW + 0.85;
          const cxPos = ax + dx * 0.32 - nxUnit * cDist;
          const czPos = az + dz * 0.32 - nzUnit * cDist;
          if (!overlapsOtherRoad(cxPos, czPos, rIdx, 1.6)) {
            const cy = elevation.getHeight(cxPos, czPos) + baseLift + 0.12;
            containerBays.push([cxPos, cy, czPos, segHeading]);
          }
        }
        // Parallel-parked cars across Zona Blava one-way bays AND two-way urban streets/avenues (outside motorways/bridges/tunnels)
        const allowUrbanParking =
          (targetBuf === asphaltOneWayBuf ||
            ((targetBuf === asphaltBuf ||
              (targetBuf === asphaltMultiBuf && road.t !== 'motorway' && road.t !== 'trunk')) &&
              width >= 6.4)) &&
          !effBridge &&
          !isTunnel &&
          width >= 4.4 &&
          segLen >= 10 &&
          parkedCars.length < 450;

        if (allowUrbanParking) {
          const isOneWayBlue = targetBuf === asphaltOneWayBuf;
          const margin = Math.min(0.24, 3.2 / segLen);
          const slotLen = 5.8;
          const numSlots = Math.max(1, Math.floor((segLen * (1 - 2 * margin)) / slotLen));
          const sides: { sign: number; pDist: number; h: number }[] = isOneWayBlue
            ? [{ sign: 1, pDist: halfW * 0.72, h: segHeading }]
            : road.o === 1
              ? [
                  { sign: -1, pDist: halfW - 1.05, h: segHeading },
                  { sign: 1, pDist: halfW - 1.05, h: segHeading },
                ]
              : [
                  { sign: -1, pDist: halfW - 1.05, h: segHeading },
                  { sign: 1, pDist: halfW - 1.05, h: segHeading + Math.PI },
                ];

          for (const sd of sides) {
            for (let sIdx = 0; sIdx < numSlots && parkedCars.length < 450; sIdx++) {
              if (Math.random() > 0.70) continue;
              const along =
                numSlots === 1
                  ? 0.35 + Math.random() * 0.30
                  : margin + ((sIdx + 0.28 + Math.random() * 0.44) / numSlots) * (1 - 2 * margin);
              const pxPos = ax + dx * along + nxUnit * sd.pDist * sd.sign;
              const pzPos = az + dz * along + nzUnit * sd.pDist * sd.sign;
              const inThisChunk =
                pxPos >= chunkMinX &&
                pxPos < chunkMaxX &&
                pzPos >= chunkMinZ &&
                pzPos < chunkMaxZ;
              if (!inThisChunk) continue;
              const tooCloseOther = parkedCars.some(
                ([ox, , oz]) => (ox - pxPos) ** 2 + (oz - pzPos) ** 2 < 5.1 * 5.1
              );
              if (!tooCloseOther && !overlapsOtherRoad(pxPos, pzPos, rIdx, 1.15)) {
                const cx = ax + dx * along;
                const cz = az + dz * along;
                const dStep = 1.7 / segLen;
                const tF = Math.min(1, along + dStep);
                const tB = Math.max(0, along - dStep);
                const spanD = Math.max(0.4, (tF - tB) * segLen);
                const fX = ax + dx * tF, fZ = az + dz * tF;
                const bX = ax + dx * tB, bZ = az + dz * tB;
                const txU = dx / segLen, tzU = dz / segLen;

                const evC = evalSurfacePointY(
                  cx, cz, cx + px, cz + pz, cx - px, cz - pz, txU, tzU,
                  accumLen + segLen * along, totalRoadLen, rIdx, halfW, ownPrio, surfaceLift, isCarRoad, 1
                );
                const evF = evalSurfacePointY(
                  fX, fZ, fX + px, fZ + pz, fX - px, fZ - pz, txU, tzU,
                  accumLen + segLen * tF, totalRoadLen, rIdx, halfW, ownPrio, surfaceLift, isCarRoad, 1
                );
                const evB = evalSurfacePointY(
                  bX, bZ, bX + px, bZ + pz, bX - px, bZ - pz, txU, tzU,
                  accumLen + segLen * tB, totalRoadLen, rIdx, halfW, ownPrio, surfaceLift, isCarRoad, 1
                );
                const py = evC.surfY;
                // When facing opposite to segment direction (sd.h !== segHeading), invert pitch sign!
                const rawPitch = THREE.MathUtils.clamp(Math.atan2(evF.surfY - evB.surfY, spanD), -0.35, 0.35);
                const pitch = sd.h === segHeading ? rawPitch : -rawPitch;
                parkedCars.push([pxPos, py, pzPos, sd.h, pitch]);
              }
            }
          }
        }
      }

      // Blue overhead highway gantries on C-31, B-20 (Ronda de Dalt) & B-10 (Ronda Litoral) — evenly spaced every ~160m!
      const midSegIdx = Math.floor((road.p.length - 1) * 0.5);
      if ((road.t === 'motorway' || road.t === 'trunk') && segLen >= 10 && i === midSegIdx && gantryPositions.length < 10) {
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        const tooClose = gantryPositions.some((g) => (g.x - mx) ** 2 + (g.z - mz) ** 2 < 155 * 155);
        if (!tooClose) {
          const my =
            effBridge && solvedBridgeY
              ? (solvedBridgeY[i] + solvedBridgeY[i + 1]) * 0.5
              : (smoothVertY[i] + smoothVertY[i + 1]) * 0.5 + surfaceLift;
          const rName = (road.n || '').toLowerCase();
          let route: 'C31' | 'B20' | 'B10' = 'C31';
          if (
            rName.includes('b-10') ||
            rName.includes('litoral') ||
            (!rName.includes('c-31') && !rName.includes('b-20') && mx < -450 && mz > 1350)
          ) {
            route = 'B10';
          } else if (
            rName.includes('b-20') ||
            rName.includes('ronda de dalt') ||
            rName.includes('pota') ||
            (!rName.includes('c-31') && !rName.includes('maresme') && (mx < -1000 || (mz < -1200 && mx < 2200)))
          ) {
            route = 'B20';
          }
          // Northeast (+X, -Z) goes toward Badalona/Montgat/Mataró; Southwest (-X, +Z) goes toward Sant Adrià/Barcelona!
          const goingNE = dx - dz > 0;
          gantryPositions.push({ x: mx, y: my, z: mz, heading: segHeading, width: width + 1.5, route, goingNE });
        }
      }

      const kSegStart = vKey(ax, az);
      const kSegEnd = vKey(bx, bz);
      const startZeroCush =
        abutmentZeroCushionNodes.has(kSegStart) || (groundNodeCount.get(kSegStart) || 0) > 1;
      const endZeroCush =
        abutmentZeroCushionNodes.has(kSegEnd) || (groundNodeCount.get(kSegEnd) || 0) > 1;
      const txUnit = dx / segLen;
      const tzUnit = dz / segLen;

      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const x0 = ax + dx * t0;
        const z0 = az + dz * t0;
        const x1 = ax + dx * t1;
        const z1 = az + dz * t1;

        const p0x = m0x + (m1x - m0x) * t0;
        const p0z = m0z + (m1z - m0z) * t0;
        const p1x = m0x + (m1x - m0x) * t1;
        const p1z = m0z + (m1z - m0z) * t1;

        const l0x = x0 + p0x, l0z = z0 + p0z;
        const r0x = x0 - p0x, r0z = z0 - p0z;
        const l1x = x1 + p1x, l1z = z1 + p1z;
        const r1x = x1 - p1x, r1z = z1 - p1z;

        const dist0 = accumLen + segLen * t0;
        const dist1 = accumLen + segLen * t1;
        const cushScale0 =
          (startZeroCush ? Math.min(1, (segLen * t0) / 5.0) : 1) *
          (endZeroCush ? Math.min(1, (segLen * (1 - t0)) / 5.0) : 1);
        const cushScale1 =
          (startZeroCush ? Math.min(1, (segLen * t1) / 5.0) : 1) *
          (endZeroCush ? Math.min(1, (segLen * (1 - t1)) / 5.0) : 1);

        let yl0 = 0;
        let yl1 = 0;
        let realG0 = 0;
        let realG1 = 0;
        let emb0 = 0;
        let emb1 = 0;

        if (effBridge && solvedBridgeY && totalRoadLen > 0.5) {
          realG0 = elevation.getHeight(x0, z0);
          realG1 = elevation.getHeight(x1, z1);
          const gStart = bridgeStartOnGround[rIdx] === 1;
          const gEnd = bridgeEndOnGround[rIdx] === 1;
          const evalBridgeSubY = (segT: number, locG: number) => {
            const linV = solvedBridgeY[i] + (solvedBridgeY[i + 1] - solvedBridgeY[i]) * segT;
            if (effLayer >= 2) {
              return Math.max(linV, locG + surfaceLift, bridgeMinClearY[rIdx]);
            }
            const u = Math.min(1, Math.max(0, (accumLen + segLen * segT) / totalRoadLen));
            if (!gStart && !gEnd) {
              return Math.max(linV, locG + surfaceLift + bridgeNomLift * 0.85);
            }
            if (gStart && gEnd && nPts === 2) {
              const arch = Math.pow(Math.sin(Math.PI * u), 0.7);
              return Math.max(locG + surfaceLift, linV) + bridgeNomLift * arch;
            }
            if (gStart !== gEnd && nPts === 2) {
              const sU = 0.35 * u + 0.65 * (u * u * (3 - 2 * u));
              return Math.max(
                locG + surfaceLift,
                solvedBridgeY[0] + (solvedBridgeY[nPts - 1] - solvedBridgeY[0]) * sU
              );
            }
            return Math.max(locG + surfaceLift, linV);
          };
          yl0 = evalBridgeSubY(t0, realG0);
          yl1 = evalBridgeSubY(t1, realG1);
        } else {
          const ev0 = evalSurfacePointY(
            x0, z0, l0x, l0z, r0x, r0z, txUnit, tzUnit,
            dist0, totalRoadLen, rIdx, halfW, ownPrio, surfaceLift, isCarRoad, cushScale0
          );
          const ev1 = evalSurfacePointY(
            x1, z1, l1x, l1z, r1x, r1z, txUnit, tzUnit,
            dist1, totalRoadLen, rIdx, halfW, ownPrio, surfaceLift, isCarRoad, cushScale1
          );
          yl0 = ev0.surfY;
          yl1 = ev1.surfY;
          realG0 = ev0.realG;
          realG1 = ev1.realG;
          emb0 = ev0.embLift;
          emb1 = ev1.embLift;
        }

        const yr0 = yl0;
        const yr1 = yl1;

        // Sharper UV repeat (8m per tile on asphalt -> crisp markings & grain!)
        const vScale = targetBuf === asphaltBuf ? 8.5 : 4.0;
        const v0 = (accumLen + segLen * t0) / vScale;
        const v1 = (accumLen + segLen * t1) / vScale;

        // Upward-facing (+Y) road deck quad (bridges go into dedicated raycastable bridgeDeckBuf!)
        pushQuad(
          effBridge ? bridgeDeckBuf : targetBuf,
          r0x, yr0, r0z, l0x, yl0, l0z, l1x, yl1, l1z, r1x, yr1, r1z,
          0, 1, 0, 0, v0, 1, v1
        );

        // Retaining embankment side skirts STRICTLY ONLY on layer-2+ bridge approach embankments!
        if (!effBridge && (emb0 > 0.30 || emb1 > 0.30)) {
          const bot0 = Math.min(yl0 - 0.1, realG0 - 0.2);
          const bot1 = Math.min(yl1 - 0.1, realG1 - 0.2);
          pushQuad(
            structureBuf,
            l0x, bot0, l0z, l1x, bot1, l1z, l1x, yl1 + 0.18, l1z, l0x, yl0 + 0.18, l0z,
            nxUnit, 0, nzUnit, 0, 0, 1, 1
          );
          pushQuad(
            structureBuf,
            r1x, bot1, r1z, r0x, bot0, r0z, r0x, yr0 + 0.18, r0z, r1x, yr1 + 0.18, r1z,
            -nxUnit, 0, -nzUnit, 0, 0, 1, 1
          );
        }

        // Physically RAISED 3D Sidewalks (+0.12m ABOVE asphalt) emitted as continuous, solidly-grounded urban blocks!
        if ((allowLeftSW || allowRightSW) && t1 > swMinT && t0 < swMaxT) {
          const ct0 = Math.max(t0, swMinT);
          const ct1 = Math.min(t1, swMaxT);
          const isFirstCap = t0 <= swMinT && t1 > swMinT;
          const isLastCap = t0 < swMaxT && t1 >= swMaxT;
          const sx0 = ax + dx * ct0, sz0 = az + dz * ct0;
          const sx1 = ax + dx * ct1, sz1 = az + dz * ct1;

          const swP0x = m0x + (m1x - m0x) * ct0, swP0z = m0z + (m1z - m0z) * ct0;
          const swP1x = m0x + (m1x - m0x) * ct1, swP1z = m0z + (m1z - m0z) * ct1;
          const swU0x = u0x + (u1x - u0x) * ct0, swU0z = u0z + (u1z - u0z) * ct0;
          const swU1x = u0x + (u1x - u0x) * ct1, swU1z = u0z + (u1z - u0z) * ct1;

          const slIn0x = sx0 + swP0x, slIn0z = sz0 + swP0z;
          const slIn1x = sx1 + swP1x, slIn1z = sz1 + swP1z;
          const srIn0x = sx0 - swP0x, srIn0z = sz0 - swP0z;
          const srIn1x = sx1 - swP1x, srIn1z = sz1 - swP1z;

          const slOut0x = slIn0x + swU0x * sidewalkW, slOut0z = slIn0z + swU0z * sidewalkW;
          const slOut1x = slIn1x + swU1x * sidewalkW, slOut1z = slIn1z + swU1z * sidewalkW;
          const srOut0x = srIn0x - swU0x * sidewalkW, srOut0z = srIn0z - swU0z * sidewalkW;
          const srOut1x = srIn1x - swU1x * sidewalkW, srOut1z = srIn1z - swU1z * sidewalkW;

          const subSpan = Math.max(1e-4, t1 - t0);
          const f0 = (ct0 - t0) / subSpan;
          const f1 = (ct1 - t0) / subSpan;
          const roadY0 = yl0 + (yl1 - yl0) * f0;
          const roadY1 = yl0 + (yl1 - yl0) * f1;
          const swY0 = roadY0 + 0.12;
          const swY1 = roadY1 + 0.12;
          const swV0 = (accumLen + segLen * ct0) / 3.2;
          const swV1 = (accumLen + segLen * ct1) / 3.2;

          if (allowLeftSW) {
            const lBot0 = Math.min(roadY0 - 0.35, elevation.getHeight(slOut0x, slOut0z) - 0.30);
            const lBot1 = Math.min(roadY1 - 0.35, elevation.getHeight(slOut1x, slOut1z) - 0.30);
            pushQuad(
              sidewalkBuf,
              slIn0x, swY0, slIn0z, slOut0x, swY0, slOut0z, slOut1x, swY1, slOut1z, slIn1x, swY1, slIn1z,
              0, 1, 0, 0, swV0, 1, swV1
            );
            pushQuad(
              curbBuf,
              slIn1x, roadY1, slIn1z, slIn0x, roadY0, slIn0z, slIn0x, swY0, slIn0z, slIn1x, swY1, slIn1z,
              -nxUnit, 0, -nzUnit, 0, 0, 1, 1
            );
            pushQuad(
              curbBuf,
              slOut0x, lBot0, slOut0z, slOut1x, lBot1, slOut1z, slOut1x, swY1, slOut1z, slOut0x, swY0, slOut0z,
              nxUnit, 0, nzUnit, 0, 0, 1, 1
            );
            if (isFirstCap) {
              pushQuad(
                curbBuf,
                slIn0x, roadY0, slIn0z, slOut0x, lBot0, slOut0z, slOut0x, swY0, slOut0z, slIn0x, swY0, slIn0z,
                -txUnit, 0, -tzUnit, 0, 0, 1, 1
              );
            }
            if (isLastCap) {
              pushQuad(
                curbBuf,
                slOut1x, lBot1, slOut1z, slIn1x, roadY1, slIn1z, slIn1x, swY1, slIn1z, slOut1x, swY1, slOut1z,
                txUnit, 0, tzUnit, 0, 0, 1, 1
              );
            }
          }

          if (allowRightSW) {
            const rBot0 = Math.min(roadY0 - 0.35, elevation.getHeight(srOut0x, srOut0z) - 0.30);
            const rBot1 = Math.min(roadY1 - 0.35, elevation.getHeight(srOut1x, srOut1z) - 0.30);
            pushQuad(
              sidewalkBuf,
              srOut0x, swY0, srOut0z, srIn0x, swY0, srIn0z, srIn1x, swY1, srIn1z, srOut1x, swY1, srOut1z,
              0, 1, 0, 0, swV0, 1, swV1
            );
            pushQuad(
              curbBuf,
              srIn0x, roadY0, srIn0z, srIn1x, roadY1, srIn1z, srIn1x, swY1, srIn1z, srIn0x, swY0, srIn0z,
              nxUnit, 0, nzUnit, 0, 0, 1, 1
            );
            pushQuad(
              curbBuf,
              srOut1x, rBot1, srOut1z, srOut0x, rBot0, srOut0z, srOut0x, swY0, srOut0z, srOut1x, swY1, srOut1z,
              -nxUnit, 0, -nzUnit, 0, 0, 1, 1
            );
            if (isFirstCap) {
              pushQuad(
                curbBuf,
                srOut0x, rBot0, srOut0z, srIn0x, roadY0, srIn0z, srIn0x, swY0, srIn0z, srOut0x, swY0, srOut0z,
                -txUnit, 0, -tzUnit, 0, 0, 1, 1
              );
            }
            if (isLastCap) {
              pushQuad(
                curbBuf,
                srIn1x, roadY1, srIn1z, srOut1x, rBot1, srOut1z, srOut1x, swY1, srOut1z, srIn1x, swY1, srIn1z,
                txUnit, 0, tzUnit, 0, 0, 1, 1
              );
            }
          }
        }

        if (effBridge) {
          const maxGuardH = isMwFam ? 0.78 : 0.88;
          const maxDeckThick = isMwFam ? 0.58 : 0.68;
          const clr0 = Math.max(0, yl0 - (realG0 + surfaceLift));
          const clr1 = Math.max(0, yl1 - (realG1 + surfaceLift));
          const tap0 = Math.min(1, clr0 / 1.1);
          const tap1 = Math.min(1, clr1 / 1.1);
          const guardH0 = 0.10 + (maxGuardH - 0.10) * tap0;
          const guardH1 = 0.10 + (maxGuardH - 0.10) * tap1;
          const deckThick0 = 0.06 + (maxDeckThick - 0.06) * tap0;
          const deckThick1 = 0.06 + (maxDeckThick - 0.06) * tap1;

          // Open inner parapet wall at highway merge gores where two bridge decks at the same layer overlap!
          const leftEdgeClear = !overlapsCarSeg(
            (l0x + l1x) * 0.5,
            (l0z + l1z) * 0.5,
            rIdx,
            0.3,
            'bridge',
            effLayer
          );
          const rightEdgeClear = !overlapsCarSeg(
            (r0x + r1x) * 0.5,
            (r0z + r1z) * 0.5,
            rIdx,
            0.3,
            'bridge',
            effLayer
          );
          if (leftEdgeClear) {
            pushQuad(
              structureBuf,
              l0x, yl0 - deckThick0, l0z, l1x, yl1 - deckThick1, l1z, l1x, yl1 + guardH1, l1z, l0x, yl0 + guardH0, l0z,
              nxUnit, 0, nzUnit, 0, 0, 1, 1
            );
          }
          if (rightEdgeClear) {
            pushQuad(
              structureBuf,
              r1x, yr1 - deckThick1, r1z, r0x, yr0 - deckThick0, r0z, r0x, yr0 + guardH0, r0z, r1x, yr1 + guardH1, r1z,
              -nxUnit, 0, -nzUnit, 0, 0, 1, 1
            );
          }
          pushQuad(
            structureBuf,
            r0x, yr0 - deckThick0, r0z, l0x, yl0 - deckThick0, l0z, l1x, yl1 - deckThick1, l1z, r1x, yr1 - deckThick1, r1z,
            0, -1, 0, 0, 0, 1, 1
          );
          if (s === 0 && pillarPositions.length < 60) {
            const mx = (x0 + x1) * 0.5;
            const mz = (z0 + z1) * 0.5;
            const groundY = elevation.getHeight(mx, mz);
            const deckY = (yl0 + yl1) * 0.5 - (deckThick0 + deckThick1) * 0.5;
            if (deckY - groundY > 1.3 && !overlapsCarSeg(mx, mz, rIdx, 1.2, 'any')) {
              pillarPositions.push({ x: mx, y: groundY, z: mz, h: deckY - groundY });
            }
          }
        }
      }
      accumLen += segLen;
    }
  }

  // Stamp seamless 12-sided rounded asphalt underlay discs 14mm BELOW road markings at bends & intersections
  // (closes all outer V-notches between angled road quads while NEVER blotting out arrows, dashes, or blue lines!)
  const jSides = 12;
  for (const jn of junctionNodes.values()) {
    if (jn.deg < 2 || jn.radius < 2.0) continue;
    const r = jn.radius * 0.99;
    const jy = jn.minY - 0.014;
    for (let s = 0; s < jSides; s++) {
      const a0 = (s / jSides) * Math.PI * 2;
      const a1 = ((s + 1) / jSides) * Math.PI * 2;
      const x0 = jn.x + Math.cos(a0) * r;
      const z0 = jn.z + Math.sin(a0) * r;
      const x1 = jn.x + Math.cos(a1) * r;
      const z1 = jn.z + Math.sin(a1) * r;
      junctionUnderlayBuf.pos.push(jn.x, jy, jn.z, x1, jy, z1, x0, jy, z0);
      junctionUnderlayBuf.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      junctionUnderlayBuf.uv.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5);
    }
  }

  const addMesh = (buf: MeshBuf, mat: THREE.Material, cast = false, drivable = false) => {
    if (buf.pos.length === 0) return;
    const m = new THREE.Mesh(bufToGeo(buf), mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    if (drivable) drivableSurfaces.push(m);
  };

  // Mark all actual road, sidewalk & pedestrian meshes as raycastable drivableSurfaces
  // so all 4 tires sit 100% flush on the EXACT rendered asphalt/sidewalk surface (never sinking on cross-slopes!)
  addMesh(junctionUnderlayBuf, mats.asphaltPlain, false, true);
  addMesh(asphaltBuf, mats.asphalt, false, true);
  addMesh(asphaltOneWayBuf, mats.asphaltOneWay, false, true);
  addMesh(asphaltMultiBuf, mats.asphaltMulti, false, true);
  addMesh(panotBuf, mats.panot, false, true);
  addMesh(sauloBuf, mats.saulo, false, true);
  addMesh(cobbleBuf, mats.cobble, false, true);
  addMesh(cycleBuf, mats.cycleway, false, true);
  addMesh(concreteBuf, mats.concrete, false, true);
  addMesh(woodBuf, mats.wood, false, true);
  addMesh(sidewalkBuf, mats.sidewalk, false, true);
  addMesh(curbBuf, mats.curb);
  addMesh(crosswalkBuf, mats.crosswalk);
  addMesh(structureBuf, mats.structure, true);

  if (bridgeDeckBuf.pos.length > 0) {
    const bm = new THREE.Mesh(bufToGeo(bridgeDeckBuf), mats.asphaltMulti);
    bm.castShadow = true;
    bm.receiveShadow = true;
    group.add(bm);
    drivableSurfaces.push(bm);
  }
  if (tunnelFloorBuf.pos.length > 0) {
    const tm = new THREE.Mesh(bufToGeo(tunnelFloorBuf), mats.asphalt);
    tm.receiveShadow = true;
    group.add(tm);
    drivableSurfaces.push(tm);
  }
  if (tunnelLightBuf.pos.length > 0) {
    group.add(new THREE.Mesh(bufToGeo(tunnelLightBuf), mats.tunnelLight));
  }

  // Instanced Catalan Wooden & Iron Benches (Bancs de Badalona) on raised sidewalks!
  if (benchTransforms.length > 0) {
    const seatGeo = new THREE.BoxGeometry(1.75, 0.08, 0.48);
    seatGeo.translate(0, 0.46, 0);
    const backGeo = new THREE.BoxGeometry(1.75, 0.42, 0.07);
    backGeo.translate(0, 0.74, -0.22);
    const legGeo = new THREE.BoxGeometry(1.62, 0.44, 0.42);
    legGeo.translate(0, 0.22, 0);

    const seats = new THREE.InstancedMesh(seatGeo, mats.benchWood, benchTransforms.length);
    const backs = new THREE.InstancedMesh(backGeo, mats.benchWood, benchTransforms.length);
    const legs = new THREE.InstancedMesh(legGeo, mats.benchIron, benchTransforms.length);
    seats.castShadow = true;
    backs.castShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < benchTransforms.length; i++) {
      const [x, y, z, h] = benchTransforms[i];
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, h, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      seats.setMatrixAt(i, dummy.matrix);
      backs.setMatrixAt(i, dummy.matrix);
      legs.setMatrixAt(i, dummy.matrix);
      dynamicBenches.push({
        seats,
        backs,
        legs,
        index: i,
        x,
        y,
        z,
        baseRotY: h,
        broken: false,
      });
    }
    seats.instanceMatrix.needsUpdate = true;
    backs.instanceMatrix.needsUpdate = true;
    legs.instanceMatrix.needsUpdate = true;
    group.add(seats, backs, legs);
  }

  // Instanced Badalona Street Trash Bins (Papeleras municipales)
  if (trashBinPositions.length > 0) {
    const binGeo = new THREE.CylinderGeometry(0.18, 0.16, 0.72, 7);
    binGeo.translate(0, 0.62, 0);
    const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.05, 5);
    postGeo.translate(0, 0.525, 0);
    const bins = new THREE.InstancedMesh(binGeo, mats.trashBin, trashBinPositions.length);
    const posts = new THREE.InstancedMesh(postGeo, mats.benchIron, trashBinPositions.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < trashBinPositions.length; i++) {
      const [x, y, z] = trashBinPositions[i];
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bins.setMatrixAt(i, dummy.matrix);
      posts.setMatrixAt(i, dummy.matrix);
      dynamicPoles.push({
        meshes: [bins, posts],
        index: i,
        x,
        y,
        z,
        baseRotY: 0,
        radius: 0.22,
        massFactor: 0.25,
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
    posts.instanceMatrix.needsUpdate = true;
    group.add(bins, posts);
  }

  // Instanced 4-Color Catalan Recycling Containers (Contenedores: Amarillo, Azul, Verde, Gris) — physically knockable!
  if (containerBays.length > 0) {
    const cGeo = new THREE.BoxGeometry(1.15, 1.45, 1.05);
    const binMats = [mats.binYellow, mats.binBlue, mats.binGreen, mats.binGrey];
    const dummy = new THREE.Object3D();
    for (let mIdx = 0; mIdx < 4; mIdx++) {
      const inst = new THREE.InstancedMesh(cGeo, binMats[mIdx], containerBays.length);
      inst.castShadow = true;
      for (let i = 0; i < containerBays.length; i++) {
        const [x, y, z, h] = containerBays[i];
        const along = (mIdx - 1.5) * 1.35;
        const fx = -Math.sin(h);
        const fz = -Math.cos(h);
        const cx = x + fx * along;
        const cy = y + 0.725;
        const cz = z + fz * along;
        dummy.position.set(cx, cy, cz);
        dummy.rotation.set(0, h, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        dynamicContainers.push({
          mesh: inst,
          index: i,
          x: cx,
          y: cy,
          z: cz,
          vx: 0,
          vy: 0,
          vz: 0,
          rotX: 0,
          rotY: h,
          rotZ: 0,
          angX: 0,
          angY: 0,
          angZ: 0,
          awake: false,
          hitCooldown: 0,
        });
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    }
  }

  if (bollardPositions.length > 0) {
    const bGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.85, 6);
    bGeo.translate(0, 0.425, 0);
    const bandGeo = new THREE.CylinderGeometry(0.086, 0.086, 0.12, 6);
    bandGeo.translate(0, 0.68, 0);
    const bollards = new THREE.InstancedMesh(bGeo, mats.bollard, bollardPositions.length);
    const bands = new THREE.InstancedMesh(bandGeo, mats.bollardBand, bollardPositions.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < bollardPositions.length; i++) {
      const [x, y, z] = bollardPositions[i];
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      bollards.setMatrixAt(i, dummy.matrix);
      bands.setMatrixAt(i, dummy.matrix);
      dynamicPoles.push({
        meshes: [bollards, bands],
        index: i,
        x,
        y,
        z,
        baseRotY: 0,
        radius: 0.16,
        massFactor: 0.30,
        fallDirX: 0,
        fallDirZ: 1,
        fallAngle: 0,
        fallVel: 0,
        bounces: 0,
        knocked: false,
        awake: false,
      });
    }
    bollards.instanceMatrix.needsUpdate = true;
    bands.instanceMatrix.needsUpdate = true;
    group.add(bollards, bands);
  }

  if (pillarPositions.length > 0) {
    const pilGeo = new THREE.CylinderGeometry(0.65, 0.78, 1, 8);
    pilGeo.translate(0, 0.5, 0);
    const pillars = new THREE.InstancedMesh(pilGeo, mats.structure, pillarPositions.length);
    pillars.castShadow = true;
    pillars.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pillarPositions.length; i++) {
      const p = pillarPositions[i];
      dummy.position.set(p.x, p.y - 0.5, p.z);
      dummy.scale.set(1, p.h + 0.6, 1);
      dummy.updateMatrix();
      pillars.setMatrixAt(i, dummy.matrix);
    }
    pillars.instanceMatrix.needsUpdate = true;
    group.add(pillars);
  }

  // High-detail parallel-parked European cars in Zona Blava (matching player car detail, 100% instanced!)
  const staticParkedCars: StaticParkedCar[] = [];
  const parkedHexColors = ['#e2e8f0', '#475569', '#1e293b', '#94a3b8', '#991b1b', '#1d4ed8'];
  if (parkedCars.length > 0) {
    const appendGeo = (buf: MeshBuf, geo: THREE.BufferGeometry) => {
      const nonIdx = geo.index ? geo.toNonIndexed() : geo;
      const p = nonIdx.getAttribute('position');
      const n = nonIdx.getAttribute('normal');
      const u = nonIdx.getAttribute('uv');
      for (let k = 0; k < p.count; k++) {
        buf.pos.push(p.getX(k), p.getY(k), p.getZ(k));
        buf.norm.push(n.getX(k), n.getY(k), n.getZ(k));
        buf.uv.push(u ? u.getX(k) : 0, u ? u.getY(k) : 0);
      }
      if (nonIdx !== geo) nonIdx.dispose();
      geo.dispose();
    };

    // 1. Sculpted Lower Body (beltline only, y=0.20..0.68) + Painted Roof Skin + A/C Pillars + Wing Mirrors
    const bodyBuf = makeBuf();
    const lowerShape = new THREE.Shape();
    lowerShape.moveTo(1.84, 0.21); // front nose lip
    lowerShape.lineTo(1.78, 0.48); // front fascia
    lowerShape.quadraticCurveTo(1.30, 0.63, 0.68, 0.67); // sculpted hood
    lowerShape.lineTo(-0.72, 0.69); // beltline
    lowerShape.quadraticCurveTo(-1.35, 0.71, -1.80, 0.66); // rear haunch
    lowerShape.lineTo(-1.84, 0.25); // rear tail
    lowerShape.closePath();
    const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
      depth: 1.42,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.032,
      bevelSegments: 2,
    });
    lowerGeo.translate(0, 0, -0.71);
    lowerGeo.rotateY(Math.PI / 2);
    lowerGeo.computeVertexNormals();
    appendGeo(bodyBuf, lowerGeo);

    // Painted roof skin on top of the glass canopy
    const roofShape = new THREE.Shape();
    roofShape.moveTo(0.18, 1.04);
    roofShape.quadraticCurveTo(-0.22, 1.10, -0.66, 1.05);
    roofShape.lineTo(-0.68, 1.01);
    roofShape.lineTo(0.16, 1.00);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: 1.14,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    roofGeo.translate(0, 0, -0.57);
    roofGeo.rotateY(Math.PI / 2);
    roofGeo.computeVertexNormals();
    appendGeo(bodyBuf, roofGeo);

    // Painted A-pillars, C-pillars & wing mirrors
    for (const sx of [-0.59, 0.59]) {
      const aPillar = new THREE.BoxGeometry(0.042, 0.58, 0.052);
      aPillar.rotateX(0.92);
      aPillar.translate(sx, 0.85, -0.43);
      appendGeo(bodyBuf, aPillar);

      const cPillar = new THREE.BoxGeometry(0.058, 0.58, 0.078);
      cPillar.rotateX(-0.96);
      cPillar.translate(sx, 0.86, 0.92);
      appendGeo(bodyBuf, cPillar);

      const mirror = new THREE.BoxGeometry(0.13, 0.06, 0.09);
      mirror.translate(Math.sign(sx) * 0.78, 0.74, -0.42);
      appendGeo(bodyBuf, mirror);
    }
    const bodyGeo = bufToGeo(bodyBuf);

    // 2. Exposed Tinted Glass Canopy (windshield, side windows & rear glass!)
    const glassShape = new THREE.Shape();
    glassShape.moveTo(0.66, 0.64);
    glassShape.lineTo(0.16, 1.04);
    glassShape.lineTo(-0.64, 1.04);
    glassShape.lineTo(-1.26, 0.66);
    glassShape.closePath();
    const cabGeo = new THREE.ExtrudeGeometry(glassShape, {
      depth: 1.16,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    cabGeo.translate(0, 0, -0.58);
    cabGeo.rotateY(Math.PI / 2);
    cabGeo.computeVertexNormals();

    // 3. Dark Trim: 4 Tires + Front Grille/Splitter + Side Skirts + Rear Diffuser + Light Housings + B-pillars
    const trimBuf = makeBuf();
    for (const [wx, wz] of [
      [-0.69, -1.16],
      [0.69, -1.16],
      [-0.69, 1.14],
      [0.69, 1.14],
    ] as [number, number][]) {
      const tire = new THREE.CylinderGeometry(0.27, 0.27, 0.20, 14);
      tire.rotateZ(Math.PI / 2);
      tire.translate(wx, 0.27, wz);
      appendGeo(trimBuf, tire);
    }
    for (const sx of [-0.59, 0.59]) {
      addBoxToBuf(trimBuf, sx, 0.85, 0.22, 0.036, 0.36, 0.05); // B-pillar
    }
    addBoxToBuf(trimBuf, 0, 0.21, -1.84, 1.44, 0.05, 0.24); // front splitter
    addBoxToBuf(trimBuf, 0, 0.34, -1.86, 0.86, 0.14, 0.05); // front grille
    addBoxToBuf(trimBuf, 0, 0.22, 0.0, 1.50, 0.06, 2.04); // side skirts
    addBoxToBuf(trimBuf, 0, 0.26, 1.85, 1.32, 0.12, 0.12); // rear diffuser
    addBoxToBuf(trimBuf, -0.50, 0.48, -1.85, 0.32, 0.09, 0.06); // left HL housing
    addBoxToBuf(trimBuf, 0.50, 0.48, -1.85, 0.32, 0.09, 0.06); // right HL housing
    addBoxToBuf(trimBuf, -0.50, 0.56, 1.85, 0.34, 0.11, 0.06); // left TL housing
    addBoxToBuf(trimBuf, 0.50, 0.56, 1.85, 0.34, 0.11, 0.06); // right TL housing
    const wheelsGeo = bufToGeo(trimBuf);

    // 4. Chrome/Silver Details: 5-Spoke Alloy Rims + Hubs + Twin Exhaust Tips + Front Headlight Lenses
    const chromeBuf = makeBuf();
    for (const [wx, wz] of [
      [-0.69, -1.16],
      [0.69, -1.16],
      [-0.69, 1.14],
      [0.69, 1.14],
    ] as [number, number][]) {
      const signX = Math.sign(wx);
      const rim = new THREE.TorusGeometry(0.18, 0.016, 6, 14);
      rim.rotateY(Math.PI / 2);
      rim.translate(wx + signX * 0.095, 0.27, wz);
      appendGeo(chromeBuf, rim);

      const hub = new THREE.CylinderGeometry(0.055, 0.055, 0.21, 8);
      hub.rotateZ(Math.PI / 2);
      hub.translate(wx, 0.27, wz);
      appendGeo(chromeBuf, hub);

      for (let s = 0; s < 5; s++) {
        const sp = new THREE.BoxGeometry(0.02, 0.34, 0.03);
        sp.rotateX((s * Math.PI) / 5);
        sp.translate(wx + signX * 0.092, 0.27, wz);
        appendGeo(chromeBuf, sp);
      }
    }
    for (const ex of [-0.36, -0.24, 0.24, 0.36]) {
      const tip = new THREE.CylinderGeometry(0.038, 0.04, 0.12, 8);
      tip.rotateX(Math.PI / 2);
      tip.translate(ex, 0.26, 1.88);
      appendGeo(chromeBuf, tip);
    }
    // Front headlight lenses + rear lower white reverse lenses
    addBoxToBuf(chromeBuf, -0.50, 0.485, -1.87, 0.27, 0.05, 0.04);
    addBoxToBuf(chromeBuf, 0.50, 0.485, -1.87, 0.27, 0.05, 0.04);
    addBoxToBuf(chromeBuf, -0.49, 0.53, 1.87, 0.22, 0.032, 0.04);
    addBoxToBuf(chromeBuf, 0.49, 0.53, 1.87, 0.22, 0.032, 0.04);
    const hlGeo = bufToGeo(chromeBuf);

    // 5. Rear Red Taillights
    const tlBuf = makeBuf();
    addBoxToBuf(tlBuf, -0.50, 0.58, 1.87, 0.29, 0.045, 0.045);
    addBoxToBuf(tlBuf, 0.50, 0.58, 1.87, 0.29, 0.045, 0.045);
    const tlGeo = bufToGeo(tlBuf);

    const cabInst = new THREE.InstancedMesh(cabGeo, mats.parkedCarGlass, parkedCars.length);
    const wheelsInst = new THREE.InstancedMesh(wheelsGeo, mats.bollard, parkedCars.length);
    const hlInst = new THREE.InstancedMesh(hlGeo, mats.rail, parkedCars.length);
    const tlInst = new THREE.InstancedMesh(tlGeo, mats.trafficRed, parkedCars.length);
    const dummy = new THREE.Object3D();
    const buckets: [number, number, number, number, number][][] = mats.parkedCarColors.map(() => []);
    const carColorIndices: number[] = [];
    const carBucketItemIndices: number[] = [];
    dummy.rotation.order = 'YXZ';
    for (let i = 0; i < parkedCars.length; i++) {
      const [x, y, z, h, pitch] = parkedCars[i];
      dummy.position.set(x, y, z);
      dummy.rotation.set(pitch, h, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cabInst.setMatrixAt(i, dummy.matrix);
      wheelsInst.setMatrixAt(i, dummy.matrix);
      hlInst.setMatrixAt(i, dummy.matrix);
      tlInst.setMatrixAt(i, dummy.matrix);
      const colorIdx = Math.floor(Math.random() * buckets.length);
      carColorIndices.push(colorIdx);
      carBucketItemIndices.push(buckets[colorIdx].length);
      buckets[colorIdx].push(parkedCars[i]);
    }
    cabInst.instanceMatrix.needsUpdate = true;
    wheelsInst.instanceMatrix.needsUpdate = true;
    hlInst.instanceMatrix.needsUpdate = true;
    tlInst.instanceMatrix.needsUpdate = true;
    group.add(cabInst, wheelsInst, hlInst, tlInst);

    const bodyInsts: (THREE.InstancedMesh | null)[] = mats.parkedCarColors.map(() => null);
    for (let b = 0; b < buckets.length; b++) {
      const list = buckets[b];
      if (list.length === 0) continue;
      const inst = new THREE.InstancedMesh(bodyGeo, mats.parkedCarColors[b], list.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        const [x, y, z, h, pitch] = list[i];
        dummy.position.set(x, y, z);
        dummy.rotation.set(pitch, h, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
      bodyInsts[b] = inst;
    }

    for (let i = 0; i < parkedCars.length; i++) {
      const [x, y, z, h, pitch] = parkedCars[i];
      const bIdx = carColorIndices[i];
      const bItemIdx = carBucketItemIndices[i];
      const bodyInst = bodyInsts[bIdx]!;
      staticParkedCars.push({
        meshes: [cabInst, wheelsInst, hlInst, tlInst, bodyInst],
        indices: [i, i, i, i, bItemIdx],
        x,
        y,
        z,
        heading: h,
        pitch,
        vx: 0,
        vy: 0,
        vz: 0,
        yawVel: 0,
        colorHex: parkedHexColors[bIdx] || '#94a3b8',
        awake: false,
        hitCooldown: 0,
      });
    }
  }

  // Overhead Blue Highway Sign Gantries on C-31 & B-20 (geographically accurate route & direction!)
  for (const gp of gantryPositions) {
    const gantry = new THREE.Group();
    gantry.position.set(gp.x, gp.y, gp.z);
    gantry.rotation.y = gp.heading;
    const postGeo = new THREE.CylinderGeometry(0.18, 0.22, 6.4, 6);
    const leftP = new THREE.Mesh(postGeo, mats.catenaryPole);
    leftP.position.set(-gp.width * 0.5, 3.2, 0);
    const rightP = new THREE.Mesh(postGeo, mats.catenaryPole);
    rightP.position.set(gp.width * 0.5, 3.2, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(gp.width + 0.4, 0.35, 0.35), mats.catenaryPole);
    beam.position.set(0, 6.3, 0);
    const faceMat =
      gp.route === 'B10'
        ? gp.goingNE
          ? mats.gantryB10Besos
          : mats.gantryB10Bcn
        : gp.route === 'B20'
          ? gp.goingNE
            ? mats.gantryB20Mataro
            : mats.gantryB20Bcn
          : gp.goingNE
            ? mats.gantryC31Mataro
            : mats.gantryC31Bcn;
    // Single-sided motorway gantry: printed front face (+Z) toward oncoming traffic, metallic grey back (-Z)
    const boardMats = [
      mats.highwaySignBlue,
      mats.highwaySignBlue,
      mats.highwaySignBlue,
      mats.highwaySignBlue,
      faceMat,
      mats.catenaryPole,
    ];
    const boardW = Math.min(7.2, Math.max(4.6, gp.width * 0.62));
    const board = new THREE.Mesh(new THREE.BoxGeometry(boardW, 1.65, 0.16), boardMats);
    board.position.set(0, 6.2, 0.20);
    gantry.add(leftP, rightP, beam, board);
    group.add(gantry);
  }

  return {
    drivableRoads,
    namedSegments,
    drivableSurfaces,
    dynamicContainers,
    dynamicBenches,
    dynamicPoles,
    staticParkedCars,
  };
}
