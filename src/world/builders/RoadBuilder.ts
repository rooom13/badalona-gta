import * as THREE from 'three';
import type { OSMRoad, WorldChunkData } from '../../types';

export type SurfaceType = 'asphalt' | 'cobble' | 'wood' | 'gravel';
import { ElevationService } from '../ElevationService';
import { SpatialGrid } from '../SpatialGrid';
import type { SharedCityMaterials } from '../SharedMaterials';
import type { UnderpassIndex } from './UnderpassHelper';
import { buildParkedCarsAndGantries, type GantryPlacement } from './ParkedCarBuilder';
import {
  isMotorwayFamily,
  roadPriorityOf,
  roadVertexKey,
  samplePolylineFrac,
  solveRoadElevations,
  surfaceLiftOf,
  type SegBox,
} from './RoadElevationSolver';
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
} from './ChunkMeshUtils';

export function buildRoads(
  data: WorldChunkData,
  chunkKey: string,
  elevation: ElevationService,
  collider: SpatialGrid,
  mats: SharedCityMaterials,
  group: THREE.Group,
  underpass?: UnderpassIndex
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
  const gantryPositions: GantryPlacement[] = [];

  // 1. Pre-compute widths & index car-road vs cycle/pedestrian segments into separate spatial hashes
  const carSegBuckets = new Map<string, SegBox[]>();
  const nonCarSegBuckets = new Map<string, SegBox[]>();
  const cellSz = 24;
  const nRoads = data.roads.length;
  const roadWidthsComputed: number[] = new Array(nRoads).fill(0);
  const roadTotalLens: number[] = new Array(nRoads).fill(0);
  const roadCumLens: (Float64Array | null)[] = new Array(nRoads).fill(null);
  const isRoundaboutRoad = new Uint8Array(nRoads);
  const roundaboutRadius = new Float32Array(nRoads);

  // Pre-detect single-way AND multi-way OSM roundabouts (OSM frequently splits a roundabout into 4-8 separate arcs!)
  const rbtEpKey = (x: number, z: number) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  interface RbtArcInfo {
    rIdx: number;
    startK: string;
    endK: string;
    len: number;
    signedTurn: number;
  }
  const rbtCandByStart = new Map<string, RbtArcInfo[]>();
  const rbtCandList: RbtArcInfo[] = [];

  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    const road = data.roads[rIdx];
    if (!DRIVABLE_TYPES.has(road.t) || road.tu === 1 || road.br === 1 || road.p.length < 2) continue;
    // Authoritative OSM junction=roundabout / junction=circular tag (covers ALL 1,900+ roundabouts generically!)
    if (road.rb === 1) {
      isRoundaboutRoad[rIdx] = 1;
      continue;
    }
    if (road.p.length < 3) continue;
    let totLen = 0;
    let absTurn = 0;
    let signedTurn = 0;
    let prevDx = 0;
    let prevDz = 0;
    let hasPrev = false;
    for (let i = 0; i < road.p.length - 1; i++) {
      const sdx = road.p[i + 1][0] - road.p[i][0];
      const sdz = road.p[i + 1][1] - road.p[i][1];
      const sl = Math.hypot(sdx, sdz);
      if (sl < 0.05) continue;
      totLen += sl;
      const ux = sdx / sl;
      const uz = sdz / sl;
      if (hasPrev) {
        const dot = Math.max(-1, Math.min(1, prevDx * ux + prevDz * uz));
        const cross = prevDx * uz - prevDz * ux;
        const ang = Math.atan2(cross, dot);
        absTurn += Math.abs(ang);
        signedTurn += ang;
      }
      prevDx = ux;
      prevDz = uz;
      hasPrev = true;
    }
    if (totLen < 3 || totLen > 280) continue;
    const p0 = road.p[0];
    const pEnd = road.p[road.p.length - 1];
    const chord = Math.hypot(pEnd[0] - p0[0], pEnd[1] - p0[1]);
    // Case 1: Single closed-loop roundabout way
    if (chord < 1.5 && totLen > 12 && Math.abs(signedTurn) > Math.PI * 1.25 && Math.abs(signedTurn) >= absTurn * 0.78) {
      isRoundaboutRoad[rIdx] = 1;
      roundaboutRadius[rIdx] = totLen / (Math.PI * 2);
      continue;
    }
    // Case 2: Candidate arc of a multi-way split roundabout (consistent one-sided curvature, radius 4..48m)
    if (totLen <= 95 && Math.abs(signedTurn) > 0.16 && Math.abs(signedTurn) >= absTurn * 0.78) {
      const estR = totLen / Math.abs(signedTurn);
      if (estR >= 3.5 && estR <= 48) {
        const startK = rbtEpKey(p0[0], p0[1]);
        const endK = rbtEpKey(pEnd[0], pEnd[1]);
        const info: RbtArcInfo = { rIdx, startK, endK, len: totLen, signedTurn };
        rbtCandList.push(info);
        let arr = rbtCandByStart.get(startK);
        if (!arr) {
          arr = [];
          rbtCandByStart.set(startK, arr);
        }
        arr.push(info);
      }
    }
  }

  // Find closed cycles of same-sign curved candidate arcs (multi-way OSM roundabouts like Montgat's 5-arc Camí Ral!)
  for (const startArc of rbtCandList) {
    if (isRoundaboutRoad[startArc.rIdx]) continue;
    const wantSign = Math.sign(startArc.signedTurn);
    const pathArcs: RbtArcInfo[] = [startArc];
    const visitedNodes = new Set<string>([startArc.startK]);
    const dfs = (curKey: string, accLen: number, accTurn: number, depth: number): boolean => {
      if (depth > 10 || accLen > 280) return false;
      if (curKey === startArc.startK && depth >= 2 && Math.abs(accTurn) > Math.PI * 1.15) {
        const estR = accLen / (Math.PI * 2);
        for (const a of pathArcs) {
          isRoundaboutRoad[a.rIdx] = 1;
          roundaboutRadius[a.rIdx] = estR;
        }
        return true;
      }
      if (visitedNodes.has(curKey)) return false;
      visitedNodes.add(curKey);
      const nexts = rbtCandByStart.get(curKey);
      if (nexts) {
        for (const nxt of nexts) {
          if (Math.sign(nxt.signedTurn) !== wantSign) continue;
          pathArcs.push(nxt);
          if (dfs(nxt.endK, accLen + nxt.len, accTurn + nxt.signedTurn, depth + 1)) return true;
          pathArcs.pop();
        }
      }
      visitedNodes.delete(curKey);
      return false;
    };
    dfs(startArc.endK, startArc.len, startArc.signedTurn, 1);
  }

  // Group all detected/tagged roundabout ways into connected components to compute exact centroid (cx, cz) & radius R
  interface RbtComponentInfo {
    cx: number;
    cz: number;
    radius: number;
    halfW: number;
  }
  const rbtAdj = new Map<string, number[]>();
  const rbtWayIds: number[] = [];
  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    if (!isRoundaboutRoad[rIdx]) continue;
    rbtWayIds.push(rIdx);
    const road = data.roads[rIdx];
    const k0 = rbtEpKey(road.p[0][0], road.p[0][1]);
    const kN = rbtEpKey(road.p[road.p.length - 1][0], road.p[road.p.length - 1][1]);
    for (const k of [k0, kN]) {
      let arr = rbtAdj.get(k);
      if (!arr) {
        arr = [];
        rbtAdj.set(k, arr);
      }
      arr.push(rIdx);
    }
  }
  const rbtCompOfRoad: (RbtComponentInfo | null)[] = new Array(nRoads).fill(null);
  const rbtNodeInfo = new Map<string, RbtComponentInfo>();
  const rbtVisited = new Uint8Array(nRoads);
  for (const seed of rbtWayIds) {
    if (rbtVisited[seed]) continue;
    const comp: number[] = [];
    const q = [seed];
    rbtVisited[seed] = 1;
    while (q.length > 0) {
      const cur = q.pop()!;
      comp.push(cur);
      const pts = data.roads[cur].p;
      const ks = [rbtEpKey(pts[0][0], pts[0][1]), rbtEpKey(pts[pts.length - 1][0], pts[pts.length - 1][1])];
      for (const k of ks) {
        const nbrs = rbtAdj.get(k);
        if (!nbrs) continue;
        for (const nIdx of nbrs) {
          if (!rbtVisited[nIdx]) {
            rbtVisited[nIdx] = 1;
            q.push(nIdx);
          }
        }
      }
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let sumLen = 0;
    for (const id of comp) {
      const pts = data.roads[id].p;
      for (let i = 0; i < pts.length; i++) {
        const [x, z] = pts[i];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        if (i + 1 < pts.length) {
          sumLen += Math.hypot(pts[i + 1][0] - x, pts[i + 1][1] - z);
        }
      }
    }
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const bboxR = Math.max(maxX - minX, maxZ - minZ) * 0.5;
    const perimR = sumLen / (Math.PI * 2);
    const estR = Math.max(4.5, Math.min(85, bboxR > 3 ? (bboxR + perimR) * 0.5 : Math.max(perimR, 8)));
    const info: RbtComponentInfo = { cx, cz, radius: estR, halfW: 3.0 };
    for (const id of comp) {
      roundaboutRadius[id] = estR;
      rbtCompOfRoad[id] = info;
      for (const pt of data.roads[id].p) {
        rbtNodeInfo.set(rbtEpKey(pt[0], pt[1]), info);
      }
    }
  }

  // Endpoint tangent table for seamless C1 curve stitching across split OSM road ways (roundabouts, ramps, avenues)
  interface EpLink {
    roadIdx: number;
    atStart: boolean;
    dirX: number; // unit direction pointing INTO the endpoint if !atStart, or OUT OF the endpoint if atStart
    dirZ: number;
    isCar: boolean;
    isCyc: boolean;
    isRbt: boolean;
  }
  const epLinkMap = new Map<string, EpLink[]>();
  const addEpLink = (x: number, z: number, link: EpLink) => {
    const k = rbtEpKey(x, z);
    let arr = epLinkMap.get(k);
    if (!arr) {
      arr = [];
      epLinkMap.set(k, arr);
    }
    arr.push(link);
  };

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
    const isRbt = isRoundaboutRoad[rIdx] === 1;
    if (road.l && road.l >= 1 && isCar) {
      w = Math.min(13.5, Math.max(4.4, road.l * 3.25));
    } else if (road.o === 1 && isCar) {
      // Realistic single-direction divided carriageway widths (prevents parallel dual-carriageway overlap!)
      if (road.t === 'motorway' || road.t === 'trunk') w = 8.4;
      else if (road.t === 'primary') w = 6.2;
      else if (road.t === 'secondary') w = 5.6;
      else if (road.t === 'tertiary') w = 5.0;
      else if (road.t === 'residential' || road.t === 'unclassified') w = 4.6;
      else if (road.t.endsWith('_link')) w = 5.2;
    }
    if (isRbt) {
      // Proportional roundabout ring width: tight roundabouts stay sleek (~5.2-7.2m), huge city roundabouts up to 10.5m
      const estR = roundaboutRadius[rIdx] || 10;
      const maxRbtW = estR >= 22 ? Math.min(10.5, Math.max(7.2, estR * 0.34)) : Math.max(5.0, Math.min(7.2, estR * 0.62));
      w = Math.min(w, maxRbtW);
      const compInfo = rbtCompOfRoad[rIdx];
      if (compInfo) compInfo.halfW = Math.max(compInfo.halfW, w * 0.5);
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

    // Register endpoints for cross-way C1 tangent stitching (surface roads & cycleways)
    if (road.br !== 1 && (isCar || road.t === 'cycleway') && acc > 0.2) {
      const p0 = road.p[0];
      const p1 = road.p[1];
      const l0 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (l0 >= 0.05) {
        addEpLink(p0[0], p0[1], {
          roadIdx: rIdx,
          atStart: true,
          dirX: (p1[0] - p0[0]) / l0,
          dirZ: (p1[1] - p0[1]) / l0,
          isCar,
          isCyc: road.t === 'cycleway',
          isRbt,
        });
      }
      const pN = road.p[road.p.length - 1];
      const pPrev = road.p[road.p.length - 2];
      const lN = Math.hypot(pN[0] - pPrev[0], pN[1] - pPrev[1]);
      if (lN >= 0.05) {
        addEpLink(pN[0], pN[1], {
          roadIdx: rIdx,
          atStart: false,
          dirX: (pN[0] - pPrev[0]) / lN,
          dirZ: (pN[1] - pPrev[1]) / lN,
          isCar,
          isCyc: road.t === 'cycleway',
          isRbt,
        });
      }
    }

    const hw = w * 0.5;
    const isBr = road.br === 1;
    const effLy = isBr ? Math.max(1, road.ly || 1) : 0;
    const prio = isRbt ? Math.max(5.2, roadPriorityOf(road.t) + 0.35) : roadPriorityOf(road.t);
    const sLift = surfaceLiftOf(road.t, isCar, road.t === 'cycleway') + (isRbt ? 0.018 : 0);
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

  // 3. Global 3-Pass Bridge, Multi-Level Overpass (layer>=2), Ramp Merge & Embankment Elevation Solver!
  const vKey = roadVertexKey;
  const {
    roadGroundY,
    groundNodeCount,
    isEffBridge,
    bridgeStartOnGround,
    bridgeEndOnGround,
    abutmentZeroCushionNodes,
    roadBridgeVertY,
    bridgeMinClearY,
    roadAbutYStart,
    roadAbutYEnd,
    roadAbutLenStart,
    roadAbutLenEnd,
  } = solveRoadElevations(
    data.roads,
    roadWidthsComputed,
    roadTotalLens,
    roadCumLens,
    skipRoad,
    carSegBuckets,
    cellSz,
    elevation,
    underpass
  );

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
  ): { surfY: number; embLift: number; realG: number; underpassBump: number; rawG: number } => {
    const up = underpass ? underpass.sampleUnderpassY(px, pz, txU, tzU) : null;
    if (up) {
      // Road passes underneath an overhead bridge: stay laser-flat on clean interpolated floor (ignore 2.5D LiDAR deck bump!)
      return {
        surfY: up.cleanY + ownLift,
        embLift: 0,
        realG: up.cleanY,
        underpassBump: up.bump,
        rawG: up.rawY,
      };
    }

    const realG = elevation.getHeight(px, pz);
    const isMw = isMotorwayFamily(data.roads[ownIdx].t);
    let microDelta = 0;
    if (isMw) {
      // Highway-grade +/-36m longitudinal vertical curve filter: irons out short LiDAR dips & bumps
      // so motorways glide smoothly without ever clipping underground on crests!
      const hm3 = elevation.getHeight(px - txU * 36.0, pz - tzU * 36.0);
      const hm2 = elevation.getHeight(px - txU * 24.0, pz - tzU * 24.0);
      const hm1 = elevation.getHeight(px - txU * 12.0, pz - tzU * 12.0);
      const hp1 = elevation.getHeight(px + txU * 12.0, pz + tzU * 12.0);
      const hp2 = elevation.getHeight(px + txU * 24.0, pz + tzU * 24.0);
      const hp3 = elevation.getHeight(px + txU * 36.0, pz + tzU * 36.0);
      const smoothAvg =
        hm3 * 0.08 + hm2 * 0.13 + hm1 * 0.18 + realG * 0.22 + hp1 * 0.18 + hp2 * 0.13 + hp3 * 0.08;
      microDelta = Math.max(-0.08, Math.min(1.6, smoothAvg - realG));
    } else {
      // Smooth 5-point +/-10m longitudinal vertical curve filter (clamped to +/-28cm) for urban streets
      const hm2 = elevation.getHeight(px - txU * 10.0, pz - tzU * 10.0);
      const hm1 = elevation.getHeight(px - txU * 5.0, pz - tzU * 5.0);
      const hp1 = elevation.getHeight(px + txU * 5.0, pz + tzU * 5.0);
      const hp2 = elevation.getHeight(px + txU * 10.0, pz + tzU * 10.0);
      const smoothAvg = hm2 * 0.14 + hm1 * 0.22 + realG * 0.28 + hp1 * 0.22 + hp2 * 0.14;
      microDelta = Math.max(-0.28, Math.min(0.28, smoothAvg - realG));
    }

    const edgeMax = Math.max(elevation.getHeight(lx, lz), elevation.getHeight(rx, rz));
    const crossCush = Math.min(0.14, Math.max(0, edgeMax - realG) * 0.35) * zeroCushWeight;
    let surfY = realG + microDelta * (isMw ? 1.0 : zeroCushWeight) + crossCush + ownLift;

    // Target-elevation blending at elevated bridge abutments (eliminates BOTH V-notches AND approach humps!)
    const abutY0 = roadAbutYStart[ownIdx];
    const abutLen0 = roadAbutLenStart[ownIdx];
    if (abutY0 > -900 && abutLen0 > 1 && distAlong < abutLen0) {
      const f = Math.max(0, 1 - distAlong / abutLen0);
      const w = f * f * (3 - 2 * f);
      surfY = Math.max(surfY, abutY0 * w + surfY * (1 - w));
    }
    const abutYN = roadAbutYEnd[ownIdx];
    const abutLenN = roadAbutLenEnd[ownIdx];
    if (abutYN > -900 && abutLenN > 1 && totLen - distAlong < abutLenN) {
      const f = Math.max(0, 1 - (totLen - distAlong) / abutLenN);
      const w = f * f * (3 - 2 * f);
      surfY = Math.max(surfY, abutYN * w + surfY * (1 - w));
    }
    const embLift = Math.max(0, surfY - (realG + ownLift));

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

    return { surfY, embLift, realG, underpassBump: 0, rawG: realG };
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
    const isRbt = isRoundaboutRoad[rIdx] === 1;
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
      if (isRbt) {
        // Roundabout rings look cleanest with crisp 2-lane dashed markings (or multi-lane on huge wide roundabouts)
        targetBuf = width >= 6.9 ? asphaltMultiBuf : asphaltBuf;
      } else if (road.t === 'motorway' || road.t === 'trunk' || (road.t === 'primary' && road.o !== 1) || (road.l && road.l >= 3)) {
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
      !isRbt &&
      (road.t === 'primary' ||
        road.t === 'secondary' ||
        road.t === 'tertiary' ||
        road.t === 'residential' ||
        road.t === 'unclassified');
    const sidewalkW = road.t === 'primary' || road.t === 'secondary' ? 2.6 : 1.9;

    const surfaceLift = surfaceLiftOf(road.t, isCarRoad, isCycleway) + (isRbt ? 0.018 : 0);
    const baseLift = surfaceLift;
    const ownPrio = isRbt ? Math.max(5.2, roadPriorityOf(road.t) + 0.35) : roadPriorityOf(road.t);

    const nPts = road.p.length;
    const smoothVertY = roadGroundY[rIdx]!;
    const solvedBridgeY = roadBridgeVertY[rIdx];
    const isMwFam = isMotorwayFamily(road.t);
    const bridgeNomLift = effLayer >= 2 ? 4.8 + (effLayer - 2) * 4.2 : isMwFam ? 0.28 : 3.4;

    // Register surface car-road vertices into junctionNodes (placed 14mm BELOW road markings!)
    if (isCarRoad && !effBridge) {
      const cum = roadCumLens[rIdx]!;
      for (let i = 0; i < nPts; i++) {
        const [jx, jz] = road.p[i];
        const jk = jNodeKey(jx, jz);
        let jy = smoothVertY[i] + surfaceLift;
        if (roadAbutYStart[rIdx] > -900 && roadAbutLenStart[rIdx] > 1 && cum[i] < roadAbutLenStart[rIdx]) {
          const f = Math.max(0, 1 - cum[i] / roadAbutLenStart[rIdx]);
          const w = f * f * (3 - 2 * f);
          jy = Math.max(jy, roadAbutYStart[rIdx] * w + jy * (1 - w));
        }
        if (roadAbutYEnd[rIdx] > -900 && roadAbutLenEnd[rIdx] > 1 && totalRoadLen - cum[i] < roadAbutLenEnd[rIdx]) {
          const f = Math.max(0, 1 - (totalRoadLen - cum[i]) / roadAbutLenEnd[rIdx]);
          const w = f * f * (3 - 2 * f);
          jy = Math.max(jy, roadAbutYEnd[rIdx] * w + jy * (1 - w));
        }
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

    // Precompute C1 vertex tangents (stitched across split OSM ways!) + mitered vertex normals for smooth rounded curves
    const miterNx = new Float64Array(nPts);
    const miterNz = new Float64Array(nPts);
    const vTanX = new Float64Array(nPts);
    const vTanZ = new Float64Array(nPts);
    const vSmooth = new Uint8Array(nPts);
    const isClosedLoop =
      nPts >= 4 &&
      Math.hypot(road.p[0][0] - road.p[nPts - 1][0], road.p[0][1] - road.p[nPts - 1][1]) < 0.8;
    const segDirX: number[] = new Array(nPts - 1).fill(0);
    const segDirZ: number[] = new Array(nPts - 1).fill(0);
    const segNx: number[] = new Array(nPts - 1).fill(0);
    const segNz: number[] = new Array(nPts - 1).fill(0);
    for (let sIdx = 0; sIdx < nPts - 1; sIdx++) {
      const sdx = road.p[sIdx + 1][0] - road.p[sIdx][0];
      const sdz = road.p[sIdx + 1][1] - road.p[sIdx][1];
      const sl = Math.hypot(sdx, sdz);
      if (sl >= 0.05) {
        segDirX[sIdx] = sdx / sl;
        segDirZ[sIdx] = sdz / sl;
        segNx[sIdx] = -sdz / sl;
        segNz[sIdx] = sdx / sl;
      }
    }

    // Look up stitched incoming/outgoing tangent from continuing OSM way at endpoints (critical for split roundabouts!)
    const findStitchedDir = (pt: [number, number], ownDirX: number, ownDirZ: number, wantAtStart: boolean) => {
      if (effBridge || (!isCarRoad && !isCycleway)) return null;
      const links = epLinkMap.get(rbtEpKey(pt[0], pt[1]));
      if (!links) return null;
      let bestDot = 0.48;
      let best: { dx: number; dz: number; rbtMatch: boolean } | null = null;
      for (const lk of links) {
        if (lk.roadIdx === rIdx) continue;
        if (lk.isCar !== isCarRoad || lk.isCyc !== isCycleway) continue;
        // If we are at our start (want incoming dir), a neighbor ending here has dirX pointing INTO us; a neighbor starting here has -dirX pointing INTO us
        let cx = lk.dirX;
        let cz = lk.dirZ;
        if (wantAtStart && lk.atStart) {
          cx = -cx;
          cz = -cz;
        } else if (!wantAtStart && !lk.atStart) {
          cx = -cx;
          cz = -cz;
        }
        const dot = cx * ownDirX + cz * ownDirZ;
        const rbtMatch = lk.isRbt === isRbt;
        if (dot > bestDot || (rbtMatch && !best?.rbtMatch && dot > 0.35)) {
          if (!best || (rbtMatch && !best.rbtMatch) || (rbtMatch === best.rbtMatch && dot > bestDot)) {
            bestDot = dot;
            best = { dx: cx, dz: cz, rbtMatch };
          }
        }
      }
      return best;
    };

    const startStitched = !isClosedLoop && nPts >= 2 ? findStitchedDir(road.p[0], segDirX[0], segDirZ[0], true) : null;
    const endStitched =
      !isClosedLoop && nPts >= 2 ? findStitchedDir(road.p[nPts - 1], segDirX[nPts - 2], segDirZ[nPts - 2], false) : null;

    for (let k = 0; k < nPts; k++) {
      let prevIdx = k - 1;
      let nextIdx = k;
      if (k === 0) prevIdx = isClosedLoop ? nPts - 2 : 0;
      if (k === nPts - 1) nextIdx = isClosedLoop ? 0 : nPts - 2;
      while (prevIdx > 0 && segDirX[prevIdx] === 0 && segDirZ[prevIdx] === 0) prevIdx--;
      while (nextIdx < nPts - 2 && segDirX[nextIdx] === 0 && segDirZ[nextIdx] === 0) nextIdx++;
      let d0x = segDirX[prevIdx] ?? 0;
      let d0z = segDirZ[prevIdx] ?? 0;
      let d1x = segDirX[nextIdx] ?? d0x;
      let d1z = segDirZ[nextIdx] ?? d0z;
      if (k === 0 && startStitched) {
        d0x = startStitched.dx;
        d0z = startStitched.dz;
      } else if (k === nPts - 1 && endStitched) {
        d1x = endStitched.dx;
        d1z = endStitched.dz;
      }
      const n0x = -d0z;
      const n0z = d0x;
      const n1x = -d1z;
      const n1z = d1x;

      let tx = d0x + d1x;
      let tz = d0z + d1z;
      const tLen = Math.hypot(tx, tz);
      const dirDot = d0x * d1x + d0z * d1z;
      if (tLen > 1e-4) {
        tx /= tLen;
        tz /= tLen;
        vTanX[k] = tx;
        vTanZ[k] = tz;
        // Enable C1 Hermite curve rounding whenever adjacent segments bend smoothly (< ~72 deg)
        const hasTurn = (k > 0 && k < nPts - 1) || isClosedLoop || (k === 0 && !!startStitched) || (k === nPts - 1 && !!endStitched);
        if (hasTurn && dirDot > 0.30 && dirDot < 0.9995) {
          vSmooth[k] = 1;
        }
      } else {
        vTanX[k] = d1x;
        vTanZ[k] = d1z;
      }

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
        const mScale = dot > 0.42 ? Math.min(1.45, 1.0 / dot) : 1.0;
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

      // Skip emitting duplicate bridge geometry for segments lying 100% outside this chunk (owned by neighbor chunk),
      // while still advancing accumLen and keeping all vertices in Pass 3A for seamless cross-chunk continuity!
      if (
        effBridge &&
        ((ax < chunkMinX && bx < chunkMinX) ||
          (ax >= chunkMaxX && bx >= chunkMaxX) ||
          (az < chunkMinZ && bz < chunkMinZ) ||
          (az >= chunkMaxZ && bz >= chunkMaxZ))
      ) {
        accumLen += segLen;
        continue;
      }

      if (road.n) {
        namedSegments.push({ ax, az, bx, bz, name: road.n, type: road.t, width, length: segLen });
      }

      const useCurve = (isCarRoad || isCycleway) && !effBridge && (vSmooth[i] === 1 || vSmooth[i + 1] === 1);
      // Ultra-smooth 1.4m steps on roundabouts, 2.4m on car roads/curves so lanes are genuinely rounded
      const steps = Math.max(
        isRbt ? 3 : useCurve ? 2 : 1,
        Math.ceil(segLen / (isRbt ? 1.4 : isCarRoad ? 2.4 : isCycleway ? 2.2 : 4.2))
      );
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
        // Parallel-parked cars across Zona Blava one-way bays AND two-way urban streets/avenues (outside roundabouts/motorways/bridges/tunnels)
        const allowUrbanParking =
          !isRbt &&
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
      // C1 Cubic Hermite curve evaluator for smooth rounded lanes on roundabouts & curved roads
      const hT0x = (vSmooth[i] ? vTanX[i] : txUnit) * segLen;
      const hT0z = (vSmooth[i] ? vTanZ[i] : tzUnit) * segLen;
      const hT1x = (vSmooth[i + 1] ? vTanX[i + 1] : txUnit) * segLen;
      const hT1z = (vSmooth[i + 1] ? vTanZ[i + 1] : tzUnit) * segLen;
      const evalRibbonAt = (t: number) => {
        if (!useCurve) {
          const cx = ax + dx * t;
          const cz = az + dz * t;
          const pvx = m0x + (m1x - m0x) * t;
          const pvz = m0z + (m1z - m0z) * t;
          const uvx = u0x + (u1x - u0x) * t;
          const uvz = u0z + (u1z - u0z) * t;
          return { cx, cz, pvx, pvz, uvx, uvz, tx: txUnit, tz: tzUnit };
        }
        const t2 = t * t;
        const t3 = t2 * t;
        const h00 = 2 * t3 - 3 * t2 + 1;
        const h10 = t3 - 2 * t2 + t;
        const h01 = -2 * t3 + 3 * t2;
        const h11 = t3 - t2;
        const cx = h00 * ax + h10 * hT0x + h01 * bx + h11 * hT1x;
        const cz = h00 * az + h10 * hT0z + h01 * bz + h11 * hT1z;

        const d00 = 6 * t2 - 6 * t;
        const d10 = 3 * t2 - 4 * t + 1;
        const d01 = -6 * t2 + 6 * t;
        const d11 = 3 * t2 - 2 * t;
        let dtx = d00 * ax + d10 * hT0x + d01 * bx + d11 * hT1x;
        let dtz = d00 * az + d10 * hT0z + d01 * bz + d11 * hT1z;
        const dLen = Math.hypot(dtx, dtz);
        if (dLen > 1e-4) {
          dtx /= dLen;
          dtz /= dLen;
        } else {
          dtx = txUnit;
          dtz = tzUnit;
        }
        const uvx = -dtz;
        const uvz = dtx;
        return { cx, cz, pvx: uvx * halfW, pvz: uvz * halfW, uvx, uvz, tx: dtx, tz: dtz };
      };

      const startArmRbt = !isRbt && !effBridge && isCarRoad && i === 0 ? rbtNodeInfo.get(rbtEpKey(ax, az)) || null : null;
      const endArmRbt = !isRbt && !effBridge && isCarRoad && i === road.p.length - 2 ? rbtNodeInfo.get(rbtEpKey(bx, bz)) || null : null;
      const clampOutsideRbtIsland = (vx: number, vz: number, rbt: RbtComponentInfo | null): [number, number] => {
        if (!rbt) return [vx, vz];
        const rx = vx - rbt.cx;
        const rz = vz - rbt.cz;
        const dist = Math.hypot(rx, rz);
        const minR = Math.max(1.2, rbt.radius - rbt.halfW * 0.72);
        if (dist > 0.05 && dist < minR) {
          const s = minR / dist;
          return [rbt.cx + rx * s, rbt.cz + rz * s];
        }
        return [vx, vz];
      };

      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const rp0 = evalRibbonAt(t0);
        const rp1 = evalRibbonAt(t1);
        const x0 = rp0.cx, z0 = rp0.cz;
        const x1 = rp1.cx, z1 = rp1.cz;

        let l0x = x0 + rp0.pvx, l0z = z0 + rp0.pvz;
        let r0x = x0 - rp0.pvx, r0z = z0 - rp0.pvz;
        let l1x = x1 + rp1.pvx, l1z = z1 + rp1.pvz;
        let r1x = x1 - rp1.pvx, r1z = z1 - rp1.pvz;

        if (startArmRbt && segLen * t0 < 12) {
          [l0x, l0z] = clampOutsideRbtIsland(l0x, l0z, startArmRbt);
          [r0x, r0z] = clampOutsideRbtIsland(r0x, r0z, startArmRbt);
          [l1x, l1z] = clampOutsideRbtIsland(l1x, l1z, startArmRbt);
          [r1x, r1z] = clampOutsideRbtIsland(r1x, r1z, startArmRbt);
        }
        if (endArmRbt && segLen * (1 - t1) < 12) {
          [l0x, l0z] = clampOutsideRbtIsland(l0x, l0z, endArmRbt);
          [r0x, r0z] = clampOutsideRbtIsland(r0x, r0z, endArmRbt);
          [l1x, l1z] = clampOutsideRbtIsland(l1x, l1z, endArmRbt);
          [r1x, r1z] = clampOutsideRbtIsland(r1x, r1z, endArmRbt);
        }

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
        let upBump0 = 0;
        let upBump1 = 0;
        let rawG0 = 0;
        let rawG1 = 0;

        if (effBridge && solvedBridgeY && totalRoadLen > 0.5) {
          realG0 = elevation.getHeight(x0, z0);
          realG1 = elevation.getHeight(x1, z1);
          const below0 = underpass ? underpass.sampleCarvedFloorBelow(x0, z0) : null;
          const below1 = underpass ? underpass.sampleCarvedFloorBelow(x1, z1) : null;
          const gStart = bridgeStartOnGround[rIdx] === 1;
          const gEnd = bridgeEndOnGround[rIdx] === 1;
          const evalBridgeSubY = (segT: number, locG: number, below: { floorY: number; bump: number } | null) => {
            const linV = solvedBridgeY[i] + (solvedBridgeY[i + 1] - solvedBridgeY[i]) * segT;
            if (effLayer >= 2) {
              return Math.max(linV, locG + surfaceLift, bridgeMinClearY[rIdx]);
            }
            const alreadyElev = Boolean(below && locG >= below.floorY + 4.6);
            const u = Math.min(1, Math.max(0, (accumLen + segLen * segT) / totalRoadLen));
            if (gStart && gEnd && nPts === 2) {
              const arch = Math.pow(Math.sin(Math.PI * u), 0.7);
              return Math.max(
                linV,
                locG + surfaceLift + (alreadyElev ? 0.14 : bridgeNomLift * arch)
              );
            }
            // All clearance & anti-sag constraints are already smoothly solved at chain vertices in Pass 3A!
            // Linear interpolation between solved vertices guarantees ZERO per-substep kinks or staircase cliffs!
            return Math.max(linV, locG + surfaceLift);
          };
          yl0 = evalBridgeSubY(t0, realG0, below0);
          yl1 = evalBridgeSubY(t1, realG1, below1);
          if (below0) realG0 = below0.floorY;
          if (below1) realG1 = below1.floorY;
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
          upBump0 = ev0.underpassBump;
          upBump1 = ev1.underpassBump;
          rawG0 = ev0.rawG;
          rawG1 = ev1.rawG;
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

        // Vertical concrete bridge-abutment retaining walls flanking the outer sides of carved underpass portals!
        if (!effBridge && (upBump0 > 1.2 || upBump1 > 1.2)) {
          const lWallMidX = (l0x + l1x) * 0.5 + nxUnit * 1.6;
          const lWallMidZ = (l0z + l1z) * 0.5 + nzUnit * 1.6;
          if (!overlapsCarSeg(lWallMidX, lWallMidZ, rIdx, 1.8, 'any') && !overlapsNonCarSeg(lWallMidX, lWallMidZ, rIdx, 1.4)) {
            const top0 = Math.max(yl0 + 0.4, rawG0 + 0.35);
            const top1 = Math.max(yl1 + 0.4, rawG1 + 0.35);
            const wx0 = l0x + nxUnit * 1.2, wz0 = l0z + nzUnit * 1.2;
            const wx1 = l1x + nxUnit * 1.2, wz1 = l1z + nzUnit * 1.2;
            pushQuad(
              structureBuf,
              wx1, yl1 - 0.5, wz1, wx0, yl0 - 0.5, wz0, wx0, top0, wz0, wx1, top1, wz1,
              -nxUnit, 0, -nzUnit, 0, 0, 1, 1
            );
          }
          const rWallMidX = (r0x + r1x) * 0.5 - nxUnit * 1.6;
          const rWallMidZ = (r0z + r1z) * 0.5 - nzUnit * 1.6;
          if (!overlapsCarSeg(rWallMidX, rWallMidZ, rIdx, 1.8, 'any') && !overlapsNonCarSeg(rWallMidX, rWallMidZ, rIdx, 1.4)) {
            const top0 = Math.max(yr0 + 0.4, rawG0 + 0.35);
            const top1 = Math.max(yr1 + 0.4, rawG1 + 0.35);
            const wx0 = r0x - nxUnit * 1.2, wz0 = r0z - nzUnit * 1.2;
            const wx1 = r1x - nxUnit * 1.2, wz1 = r1z - nzUnit * 1.2;
            pushQuad(
              structureBuf,
              wx0, yr0 - 0.5, wz0, wx1, yr1 - 0.5, wz1, wx1, top1, wz1, wx0, top0, wz0,
              nxUnit, 0, nzUnit, 0, 0, 1, 1
            );
          }
        }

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
          const sw0 = evalRibbonAt(ct0);
          const sw1 = evalRibbonAt(ct1);

          const slIn0x = sw0.cx + sw0.pvx, slIn0z = sw0.cz + sw0.pvz;
          const slIn1x = sw1.cx + sw1.pvx, slIn1z = sw1.cz + sw1.pvz;
          const srIn0x = sw0.cx - sw0.pvx, srIn0z = sw0.cz - sw0.pvz;
          const srIn1x = sw1.cx - sw1.pvx, srIn1z = sw1.cz - sw1.pvz;

          const slOut0x = slIn0x + sw0.uvx * sidewalkW, slOut0z = slIn0z + sw0.uvz * sidewalkW;
          const slOut1x = slIn1x + sw1.uvx * sidewalkW, slOut1z = slIn1z + sw1.uvz * sidewalkW;
          const srOut0x = srIn0x - sw0.uvx * sidewalkW, srOut0z = srIn0z - sw0.uvz * sidewalkW;
          const srOut1x = srIn1x - sw1.uvx * sidewalkW, srOut1z = srIn1z - sw1.uvz * sidewalkW;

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
          const maxGuardH = isMwFam ? 0.82 : 0.88;
          const maxDeckThick = isMwFam ? 0.92 : 0.82;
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
            const belowMid = underpass ? underpass.sampleCarvedFloorBelow(mx, mz) : null;
            const groundY = belowMid ? belowMid.floorY : elevation.getHeight(mx, mz);
            const deckY = (yl0 + yl1) * 0.5 - (deckThick0 + deckThick1) * 0.5;
            if (
              deckY - groundY > 1.3 &&
              !overlapsCarSeg(mx, mz, rIdx, 1.5, 'any') &&
              !overlapsNonCarSeg(mx, mz, rIdx, 1.1)
            ) {
              pillarPositions.push({ x: mx, y: groundY, z: mz, h: deckY - groundY });
            }
          }
        }
      }
      accumLen += segLen;
    }
  }

  // Stamp slope-conforming asphalt underlay discs strictly at non-roundabout multi-road intersections (deg >= 3)
  // Roundabout nodes are skipped because the continuous C1 Hermite circular ring already seals the merge cleanly!
  const jSides = 12;
  for (const jn of junctionNodes.values()) {
    if (jn.deg < 3 || jn.radius < 2.0) continue;
    if (rbtNodeInfo.has(rbtEpKey(jn.x, jn.z))) continue;
    const r = Math.min(jn.radius * 0.90, 4.4);
    const centerG = elevation.getHeight(jn.x, jn.z);
    const centerY = jn.minY - 0.024;
    for (let s = 0; s < jSides; s++) {
      const a0 = (s / jSides) * Math.PI * 2;
      const a1 = ((s + 1) / jSides) * Math.PI * 2;
      const x0 = jn.x + Math.cos(a0) * r;
      const z0 = jn.z + Math.sin(a0) * r;
      const x1 = jn.x + Math.cos(a1) * r;
      const z1 = jn.z + Math.sin(a1) * r;
      const y0 = centerY + (elevation.getHeight(x0, z0) - centerG);
      const y1 = centerY + (elevation.getHeight(x1, z1) - centerG);
      junctionUnderlayBuf.pos.push(jn.x, centerY, jn.z, x1, y1, z1, x0, y0, z0);
      junctionUnderlayBuf.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      junctionUnderlayBuf.uv.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5);
    }
  }

  const addMesh = (
    buf: MeshBuf,
    mat: THREE.Material,
    cast = false,
    drivable = false,
    surfaceType: SurfaceType = 'asphalt'
  ) => {
    if (buf.pos.length === 0) return;
    const m = new THREE.Mesh(bufToGeo(buf), mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    if (drivable) {
      m.userData.surfaceType = surfaceType;
      drivableSurfaces.push(m);
    }
    group.add(m);
  };

  // Mark all actual road, sidewalk & pedestrian meshes as raycastable drivableSurfaces
  // so all 4 tires sit 100% flush on the EXACT rendered asphalt/sidewalk surface (never sinking on cross-slopes!)
  addMesh(junctionUnderlayBuf, mats.asphaltPlain, false, true, 'asphalt');
  addMesh(asphaltBuf, mats.asphalt, false, true, 'asphalt');
  addMesh(asphaltOneWayBuf, mats.asphaltOneWay, false, true, 'asphalt');
  addMesh(asphaltMultiBuf, mats.asphaltMulti, false, true, 'asphalt');
  addMesh(panotBuf, mats.panot, false, true, 'cobble');
  addMesh(sauloBuf, mats.saulo, false, true, 'gravel');
  addMesh(cobbleBuf, mats.cobble, false, true, 'cobble');
  addMesh(cycleBuf, mats.cycleway, false, true, 'asphalt');
  addMesh(concreteBuf, mats.concrete, false, true, 'cobble');
  addMesh(woodBuf, mats.wood, false, true, 'wood');
  addMesh(sidewalkBuf, mats.sidewalk, false, true, 'cobble');
  addMesh(curbBuf, mats.curb);
  addMesh(crosswalkBuf, mats.crosswalk);
  addMesh(structureBuf, mats.structure, true);

  if (bridgeDeckBuf.pos.length > 0) {
    const bm = new THREE.Mesh(bufToGeo(bridgeDeckBuf), mats.asphaltMulti);
    bm.castShadow = true;
    bm.receiveShadow = true;
    bm.userData.surfaceType = 'asphalt';
    group.add(bm);
    drivableSurfaces.push(bm);
  }
  if (tunnelFloorBuf.pos.length > 0) {
    const tm = new THREE.Mesh(bufToGeo(tunnelFloorBuf), mats.asphalt);
    tm.receiveShadow = true;
    tm.userData.surfaceType = 'asphalt';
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

  const staticParkedCars = buildParkedCarsAndGantries(parkedCars, gantryPositions, mats, group);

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
