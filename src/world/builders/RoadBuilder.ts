import * as THREE from 'three';
import type { OSMRoad, WorldChunkData } from '../../types';
import { ElevationService } from '../ElevationService';
import { SpatialGrid } from '../SpatialGrid';
import type { SharedCityMaterials } from '../SharedMaterials';
import { createChunkICGCOrthophotoTexture, getTerrainDetailBumpTexture } from '../Textures';
import type { UnderpassIndex } from './UnderpassHelper';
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
  roads: OSMRoad[],
  underpass?: UnderpassIndex,
  terrainSegs = 224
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

  // Configurable terrain mesh density (224x224 Ultra PC -> 96x96 Mobile default for smooth FPS)
  const segs = terrainSegs;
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
    // Carve clean open portals under every highway/rail overpass (removes fake 2.5D LiDAR dirt walls!)
    if (underpass && underpass.carveSegs.length > 0) {
      const upSegs = underpass.carveSegs;
      for (let c = 0; c < upSegs.length; c++) {
        const s = upSegs[c];
        const pad = s.halfW + 5.5;
        const minSx = (s.ax < s.bx ? s.ax : s.bx) - pad;
        const maxSx = (s.ax > s.bx ? s.ax : s.bx) + pad;
        if (wx < minSx || wx > maxSx) continue;
        const minSz = (s.az < s.bz ? s.az : s.bz) - pad;
        const maxSz = (s.az > s.bz ? s.az : s.bz) + pad;
        if (wz < minSz || wz > maxSz) continue;

        const abx = s.bx - s.ax;
        const abz = s.bz - s.az;
        const lenSq = abx * abx + abz * abz;
        let t = lenSq > 1e-4 ? ((wx - s.ax) * abx + (wz - s.az) * abz) / lenSq : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dist = Math.hypot(wx - (s.ax + t * abx), wz - (s.az + t * abz));
        const innerR = s.halfW + 1.5;
        const outerR = s.halfW + 4.8;
        if (dist < outerR) {
          const targetFloor = s.y0 + (s.y1 - s.y0) * t - 0.14;
          if (dist <= innerR) {
            if (targetFloor < h) h = targetFloor;
          } else {
            const f = (dist - innerR) / (outerR - innerR);
            const smooth = f * f * (3 - 2 * f);
            const blended = targetFloor + (h - targetFloor) * smooth;
            if (blended < h) h = blended;
          }
        }
      }
    }
    pos.setY(i, h);
  }
  geo.computeVertexNormals();

  const nw = elevation.xzToLatLon(minX, minZ);
  const se = elevation.xzToLatLon(maxX, maxZ);
  const orthoTex = createChunkICGCOrthophotoTexture(se.lat, nw.lat, nw.lon, se.lon);

  const mat = new THREE.MeshStandardMaterial({
    map: orthoTex,
    bumpMap: getTerrainDetailBumpTexture(),
    bumpScale: 0.38,
    roughness: 0.93,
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
      let h = elevation.getHeight(r.p[i][0], r.p[i][1]);
      if (r.br !== 1 && underpass) {
        const i0 = Math.max(0, i - 1);
        const i1 = Math.min(nPts - 1, i + 1);
        const ldx = r.p[i1][0] - r.p[i0][0];
        const ldz = r.p[i1][1] - r.p[i0][1];
        const ll = Math.hypot(ldx, ldz);
        if (ll > 0.05) {
          const up = underpass.sampleUnderpassY(r.p[i][0], r.p[i][1], ldx / ll, ldz / ll);
          if (up) h = up.cleanY;
        }
      }
      gy[i] = h;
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
  const elevatedAbutmentY = new Map<string, number>();
  const roadBridgeVertY: (Float64Array | null)[] = new Array(nRoads).fill(null);
  const bridgeMinClearY = new Float64Array(nRoads).fill(-999);

  // Pass 3A: Unified Layer-1 Bridge-Chain Anti-Sag & Cross-Boundary Lookahead Solver!
  // Solves split OSM br=1 ways together as continuous 1D viaduct chains so bridge decks NEVER plunge into
  // valleys, underpasses, railways, or rivers where ICGC 2m LiDAR MDT filtered out the overhead bridge deck!
  const ly1Bridges: number[] = [];
  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    if (!isEffBridge[rIdx]) continue;
    const effLy = Math.max(1, data.roads[rIdx].ly || 1);
    if (effLy > 1) continue;
    ly1Bridges.push(rIdx);
    const r = data.roads[rIdx];
    const gy = roadGroundY[rIdx]!;
    const nPts = r.p.length;
    const vy = new Float64Array(nPts);
    const g0 = bridgeStartOnGround[rIdx] === 1;
    const gN = bridgeEndOnGround[rIdx] === 1;
    const isCar = DRIVABLE_TYPES.has(r.t);
    const sLift = surfaceLiftOf(r.t, isCar, r.t === 'cycleway');
    // Motorway/trunk viaducts in ICGC LiDAR already sit on elevated embankments; keep nominal lift subtle (0.28m)
    // so bridges flow seamlessly into connecting ground highways without a 1.5m rollercoaster step!
    const nomLift = isMotorwayFamily(r.t) ? 0.28 : 3.4;

    for (let i = 0; i < nPts; i++) {
      const isGroundEnd = (i === 0 && g0) || (i === nPts - 1 && gN);
      if (isGroundEnd) {
        vy[i] = gy[i] + sLift;
      } else {
        const below = underpass ? underpass.sampleCarvedFloorBelow(r.p[i][0], r.p[i][1]) : null;
        if (below) {
          if (gy[i] >= below.floorY + 4.6) {
            vy[i] = gy[i] + sLift + 0.14;
          } else {
            vy[i] = Math.max(gy[i] + sLift + nomLift, below.floorY + 5.2);
          }
        } else {
          vy[i] = gy[i] + sLift + nomLift;
        }
      }
    }
    roadBridgeVertY[rIdx] = vy;
  }

  // Link collinear layer-1 bridge ways into continuous chains across shared endpoints
  interface BrEp {
    rIdx: number;
    atStart: boolean;
    ux: number; // unit vector pointing OUTWARD from the bridge at this endpoint
    uz: number;
  }
  const brEpBuckets = new Map<string, BrEp[]>();
  const addBrEp = (x: number, z: number, ep: BrEp) => {
    const k = vKey(x, z);
    let arr = brEpBuckets.get(k);
    if (!arr) {
      arr = [];
      brEpBuckets.set(k, arr);
    }
    arr.push(ep);
  };
  for (const rIdx of ly1Bridges) {
    const pts = data.roads[rIdx].p;
    const n = pts.length;
    const d0x = pts[0][0] - pts[1][0];
    const d0z = pts[0][1] - pts[1][1];
    const l0 = Math.hypot(d0x, d0z);
    if (l0 > 0.05) {
      addBrEp(pts[0][0], pts[0][1], { rIdx, atStart: true, ux: d0x / l0, uz: d0z / l0 });
    }
    const dNx = pts[n - 1][0] - pts[n - 2][0];
    const dNz = pts[n - 1][1] - pts[n - 2][1];
    const lN = Math.hypot(dNx, dNz);
    if (lN > 0.05) {
      addBrEp(pts[n - 1][0], pts[n - 1][1], { rIdx, atStart: false, ux: dNx / lN, uz: dNz / lN });
    }
  }

  const epTag = (rIdx: number, atStart: boolean) => `${rIdx}:${atStart ? 0 : 1}`;
  const bestMate = new Map<string, BrEp>();
  for (const arr of brEpBuckets.values()) {
    if (arr.length < 2) continue;
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      let bestDot = -0.55; // require smooth collinear continuation (< ~56 deg bend)
      let bestB: BrEp | null = null;
      for (let j = 0; j < arr.length; j++) {
        if (i === j) continue;
        const b = arr[j];
        if (b.rIdx === a.rIdx) continue;
        const dot = a.ux * b.ux + a.uz * b.uz;
        if (dot < bestDot) {
          bestDot = dot;
          bestB = b;
        }
      }
      if (bestB) bestMate.set(epTag(a.rIdx, a.atStart), bestB);
    }
  }
  const getCollinearMate = (rIdx: number, atStart: boolean): BrEp | null => {
    const m = bestMate.get(epTag(rIdx, atStart));
    if (!m) return null;
    const back = bestMate.get(epTag(m.rIdx, m.atStart));
    if (!back || back.rIdx !== rIdx || back.atStart !== atStart) return null;
    return m;
  };

  const visitedBr = new Set<number>();
  const MAX_BRIDGE_CHORD_SPAN = 175.0;

  interface ChainNode {
    x: number;
    z: number;
    s: number;
    y: number;
    gy: number;
    isGround: boolean;
    isVirtual: boolean;
    sLift: number;
    nomLift: number;
    belowFloorY: number;
    refs: { rIdx: number; vIdx: number }[];
  }

  for (const seedIdx of ly1Bridges) {
    if (visitedBr.has(seedIdx)) continue;
    // Walk backward from start of seedIdx to find chain start (avoiding closed loops)
    let curIdx = seedIdx;
    let curReversed = false;
    const seenWalk = new Set<number>([curIdx]);
    while (true) {
      const mate = getCollinearMate(curIdx, !curReversed);
      if (!mate || visitedBr.has(mate.rIdx) || seenWalk.has(mate.rIdx)) break;
      seenWalk.add(mate.rIdx);
      curIdx = mate.rIdx;
      curReversed = mate.atStart; // enter mate at its non-connected end when walking forward
    }

    // Walk forward from chain start to assemble ordered segments
    const chainSegs: { rIdx: number; reversed: boolean }[] = [];
    while (true) {
      visitedBr.add(curIdx);
      chainSegs.push({ rIdx: curIdx, reversed: curReversed });
      const mate = getCollinearMate(curIdx, curReversed);
      if (!mate || visitedBr.has(mate.rIdx)) break;
      curIdx = mate.rIdx;
      curReversed = !mate.atStart;
    }

    // Flatten ordered segments into chain nodes with cumulative arc length s
    const realNodes: ChainNode[] = [];
    let cumS = 0;
    for (let si = 0; si < chainSegs.length; si++) {
      const { rIdx, reversed } = chainSegs[si];
      const r = data.roads[rIdx];
      const gy = roadGroundY[rIdx]!;
      const vy = roadBridgeVertY[rIdx]!;
      const n = r.p.length;
      const g0 = bridgeStartOnGround[rIdx] === 1;
      const gN = bridgeEndOnGround[rIdx] === 1;
      const isCar = DRIVABLE_TYPES.has(r.t);
      const sLift = surfaceLiftOf(r.t, isCar, r.t === 'cycleway');
      const nomLift = isMotorwayFamily(r.t) ? 0.28 : 3.4;

      for (let step = 0; step < n; step++) {
        const vIdx = reversed ? n - 1 - step : step;
        const [px, pz] = r.p[vIdx];
        const isGnd = (vIdx === 0 && g0) || (vIdx === n - 1 && gN);
        const below = underpass ? underpass.sampleCarvedFloorBelow(px, pz) : null;
        const belowFY = below ? below.floorY : -999;

        if (si > 0 && step === 0 && realNodes.length > 0) {
          // Shared junction node with previous segment in chain
          const prev = realNodes[realNodes.length - 1];
          prev.y = Math.max(prev.y, vy[vIdx]);
          prev.isGround = prev.isGround && isGnd;
          if (belowFY > prev.belowFloorY) prev.belowFloorY = belowFY;
          prev.refs.push({ rIdx, vIdx });
          continue;
        }
        if (realNodes.length > 0) {
          const prev = realNodes[realNodes.length - 1];
          cumS += Math.hypot(px - prev.x, pz - prev.z);
        }
        realNodes.push({
          x: px,
          z: pz,
          s: cumS,
          y: vy[vIdx],
          gy: gy[vIdx],
          isGround: isGnd,
          isVirtual: false,
          sLift,
          nomLift,
          belowFloorY: belowFY,
          refs: [{ rIdx, vIdx }],
        });
      }
    }

    if (realNodes.length < 2) continue;
    const chainIsMotorway = chainSegs.some(({ rIdx }) => isMotorwayFamily(data.roads[rIdx].t));

    // Propagate mid-segment underpass floor clearance (t = 0.25, 0.5, 0.75) into chain nodes
    // so long bridge spans clear transverse streets cleanly WITHOUT discontinuous per-substep cliffs!
    if (underpass) {
      for (let k = 0; k < realNodes.length - 1; k++) {
        const a = realNodes[k];
        const b = realNodes[k + 1];
        for (const t of [0.25, 0.5, 0.75]) {
          const mx = a.x + (b.x - a.x) * t;
          const mz = a.z + (b.z - a.z) * t;
          const bel = underpass.sampleCarvedFloorBelow(mx, mz);
          if (bel) {
            const reqY = bel.floorY + 5.2;
            if (!a.isGround && reqY > a.y) a.y = reqY;
            if (!b.isGround && reqY > b.y) b.y = reqY;
            if (bel.floorY > a.belowFloorY) a.belowFloorY = bel.floorY;
            if (bel.floorY > b.belowFloorY) b.belowFloorY = bel.floorY;
          }
        }
      }
    }

    // For bridges with BOTH chain ends grounded (e.g. street overpasses/ravine bridges), smooth arch ONLY
    // when abutments are near ground level (never add a rollercoaster hump on top of already-high banks!)
    const firstN = realNodes[0];
    const lastN = realNodes[realNodes.length - 1];
    const totalChainS = Math.max(1, lastN.s - firstN.s);
    if (firstN.isGround && lastN.isGround && realNodes.length >= 3) {
      for (let k = 1; k < realNodes.length - 1; k++) {
        const nd = realNodes[k];
        const u = (nd.s - firstN.s) / totalChainS;
        const yBaseChord = firstN.y + (lastN.y - firstN.y) * u;
        const minClear = nd.belowFloorY > -900 ? nd.belowFloorY + 5.2 : -999;
        if (yBaseChord >= nd.gy + 2.2) {
          // High-bank bridge: span cleanly along chord without artificial arch hump
          nd.y = Math.max(yBaseChord, minClear, nd.gy + nd.sLift + 0.14);
        } else {
          const arch = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u))), 0.7);
          const alreadyElev = nd.belowFloorY > -900 && nd.gy >= nd.belowFloorY + 4.6;
          const effArch = alreadyElev ? 0.14 : nd.nomLift * arch;
          nd.y = Math.max(Math.max(nd.gy + nd.sLift, yBaseChord) + effArch, minClear);
        }
      }
    }

    // Virtual approach & cross-chunk-boundary lookahead anchors:
    //  - For grounded abutments (isGround=true): samples 12..36m onto the connecting ground road so a blurred LiDAR
    //    abutment lip (e.g. C-31 @ 810.5,-1062.6 reading 31.0m instead of 33.5m) NEVER creates a V-notch!
    //  - For dangling ends (!isGround): samples 20..75m ahead in global LiDAR to bridge chunk boundaries cleanly.
    const allNodes: ChainNode[] = [];
    {
      const n1 = realNodes[1];
      const odx = firstN.x - n1.x;
      const odz = firstN.z - n1.z;
      const ol = Math.hypot(odx, odz);
      if (ol > 0.1) {
        const ux = odx / ol;
        const uz = odz / ol;
        const virtStart: ChainNode[] = [];
        if (firstN.isGround) {
          const gDists = chainIsMotorway ? [12, 24, 36] : [10, 20];
          for (const d of gDists) {
            const lx = firstN.x + ux * d;
            const lz = firstN.z + uz * d;
            const lh = elevation.getHeight(lx, lz);
            virtStart.push({
              x: lx,
              z: lz,
              s: -d,
              y: lh + firstN.sLift,
              gy: lh,
              isGround: true,
              isVirtual: true,
              sLift: firstN.sLift,
              nomLift: 0,
              belowFloorY: -999,
              refs: [],
            });
          }
        } else {
          let prevH = firstN.gy;
          for (const d of [20, 35, 50, 65, 75]) {
            const lx = firstN.x + ux * d;
            const lz = firstN.z + uz * d;
            const lh = elevation.getHeight(lx, lz);
            const ly = lh + firstN.sLift;
            if (ly > firstN.y + 0.8) {
              virtStart.push({
                x: lx,
                z: lz,
                s: -d,
                y: ly,
                gy: lh,
                isGround: true,
                isVirtual: true,
                sLift: firstN.sLift,
                nomLift: 0,
                belowFloorY: -999,
                refs: [],
              });
              if (lh - prevH < 1.2) break;
            }
            prevH = lh;
          }
        }
        for (let vi = virtStart.length - 1; vi >= 0; vi--) allNodes.push(virtStart[vi]);
      }
    }

    for (const nd of realNodes) allNodes.push(nd);

    {
      const nPrev = realNodes[realNodes.length - 2];
      const odx = lastN.x - nPrev.x;
      const odz = lastN.z - nPrev.z;
      const ol = Math.hypot(odx, odz);
      if (ol > 0.1) {
        const ux = odx / ol;
        const uz = odz / ol;
        if (lastN.isGround) {
          const gDists = chainIsMotorway ? [12, 24, 36] : [10, 20];
          for (const d of gDists) {
            const lx = lastN.x + ux * d;
            const lz = lastN.z + uz * d;
            const lh = elevation.getHeight(lx, lz);
            allNodes.push({
              x: lx,
              z: lz,
              s: lastN.s + d,
              y: lh + lastN.sLift,
              gy: lh,
              isGround: true,
              isVirtual: true,
              sLift: lastN.sLift,
              nomLift: 0,
              belowFloorY: -999,
              refs: [],
            });
          }
        } else {
          let prevH = lastN.gy;
          for (const d of [20, 35, 50, 65, 75]) {
            const lx = lastN.x + ux * d;
            const lz = lastN.z + uz * d;
            const lh = elevation.getHeight(lx, lz);
            const ly = lh + lastN.sLift;
            if (ly > lastN.y + 0.8) {
              allNodes.push({
                x: lx,
                z: lz,
                s: lastN.s + d,
                y: ly,
                gy: lh,
                isGround: true,
                isVirtual: true,
                sLift: lastN.sLift,
                nomLift: 0,
                belowFloorY: -999,
                refs: [],
              });
              if (lh - prevH < 1.2) break;
            }
            prevH = lh;
          }
        }
      }
    }

    // Upper-Chord Anti-Sag Pass (<= 175m span): lifts ANY real bridge vertex (including blurred grounded abutments!)
    // sagging into a LiDAR dip up to the straight chord between higher supports / clean ground approaches!
    const totalN = allNodes.length;
    const solvedY = new Float64Array(totalN);
    for (let k = 0; k < totalN; k++) solvedY[k] = allNodes[k].y;

    for (let k = 0; k < totalN; k++) {
      const nd = allNodes[k];
      if (nd.isVirtual) continue;
      let bestY = solvedY[k];
      for (let a = k - 1; a >= 0; a--) {
        const dLeft = nd.s - allNodes[a].s;
        if (dLeft > MAX_BRIDGE_CHORD_SPAN) break;
        if (dLeft < 0.5) continue;
        const ya = allNodes[a].y;
        for (let b = k + 1; b < totalN; b++) {
          const span = allNodes[b].s - allNodes[a].s;
          if (span > MAX_BRIDGE_CHORD_SPAN) break;
          const frac = dLeft / span;
          const yChord = ya + (allNodes[b].y - ya) * frac;
          if (yChord > bestY) bestY = yChord;
        }
      }
      solvedY[k] = bestY;
    }

    // Motorway vertical-curve smoothing: iron out short-wavelength grade kinks along highway viaducts
    // while strictly preserving minimum terrain & underpass clearance!
    if (chainIsMotorway && totalN >= 3) {
      const minFloorY = new Float64Array(totalN);
      for (let k = 0; k < totalN; k++) {
        const nd = allNodes[k];
        minFloorY[k] = Math.max(
          nd.gy + nd.sLift,
          nd.belowFloorY > -900 ? nd.belowFloorY + 5.2 : -999
        );
      }
      for (let iter = 0; iter < 4; iter++) {
        const nextY = Float64Array.from(solvedY);
        for (let k = 1; k < totalN - 1; k++) {
          if (allNodes[k].isVirtual) continue;
          const d0 = Math.max(0.5, allNodes[k].s - allNodes[k - 1].s);
          const d1 = Math.max(0.5, allNodes[k + 1].s - allNodes[k].s);
          const yLine = (solvedY[k - 1] * d1 + solvedY[k + 1] * d0) / (d0 + d1);
          const smoothed = solvedY[k] * 0.65 + yLine * 0.35;
          nextY[k] = Math.max(minFloorY[k], smoothed);
        }
        solvedY.set(nextY);
      }
    }

    for (let k = 0; k < totalN; k++) {
      const nd = allNodes[k];
      if (nd.isVirtual) continue;
      const yFinal = solvedY[k];
      const vk = vKey(nd.x, nd.z);
      if (nd.isGround) {
        // Record lifted blurred abutments so Pass 3C smoothly blends the connecting ground road with concrete skirts!
        if (yFinal > nd.gy + nd.sLift + 0.08) {
          elevatedAbutmentY.set(vk, Math.max(elevatedAbutmentY.get(vk) ?? -999, yFinal));
          abutmentZeroCushionNodes.add(vk);
        }
      } else {
        sharedBridgeDeckY.set(vk, Math.max(sharedBridgeDeckY.get(vk) ?? -999, yFinal));
      }
      for (const ref of nd.refs) {
        roadBridgeVertY[ref.rIdx]![ref.vIdx] = yFinal;
      }
    }
  }

  // Final sync pass: snap any layer-1 ramp/branch meeting a solved viaduct node to sharedBridgeDeckY & smooth-interpolate to ground end
  for (const rIdx of ly1Bridges) {
    const r = data.roads[rIdx];
    const vy = roadBridgeVertY[rIdx]!;
    const gy = roadGroundY[rIdx]!;
    const nPts = r.p.length;
    const g0 = bridgeStartOnGround[rIdx] === 1;
    const gN = bridgeEndOnGround[rIdx] === 1;
    const isCar = DRIVABLE_TYPES.has(r.t);
    const sLift = surfaceLiftOf(r.t, isCar, r.t === 'cycleway');
    let updated = false;
    for (let i = 0; i < nPts; i++) {
      const isGnd = (i === 0 && g0) || (i === nPts - 1 && gN);
      if (isGnd) continue;
      const sh = sharedBridgeDeckY.get(vKey(r.p[i][0], r.p[i][1]));
      if (sh !== undefined && sh > vy[i] + 0.01) {
        vy[i] = sh;
        updated = true;
      }
    }
    if (updated && g0 !== gN && nPts >= 3) {
      const cum = roadCumLens[rIdx]!;
      const tot = Math.max(1, roadTotalLens[rIdx]);
      const yStart = vy[0];
      const yEnd = vy[nPts - 1];
      for (let i = 1; i < nPts - 1; i++) {
        const u = cum[i] / tot;
        const sU = 0.35 * u + 0.65 * (u * u * (3 - 2 * u));
        vy[i] = Math.max(vy[i], gy[i] + sLift, yStart + (yEnd - yStart) * sU);
      }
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

  // Pass 3C: Record exact target elevation on non-bridge roads meeting ANY elevated bridge abutment
  // (layer-2+ embankments OR layer-1 blurred-LiDAR abutments!) using target-elevation blending so
  // connecting highways glide smoothly without adding a fake hump when terrain climbs back up!
  const roadAbutYStart = new Float64Array(nRoads).fill(-999);
  const roadAbutYEnd = new Float64Array(nRoads).fill(-999);
  const roadAbutLenStart = new Float64Array(nRoads);
  const roadAbutLenEnd = new Float64Array(nRoads);
  if (elevatedAbutmentY.size > 0) {
    for (let rIdx = 0; rIdx < nRoads; rIdx++) {
      const r = data.roads[rIdx];
      if (!roadGroundY[rIdx] || isEffBridge[rIdx] || r.tu === 1 || skipRoad[rIdx]) continue;
      const gy = roadGroundY[rIdx]!;
      const nPts = r.p.length;
      const isCar = DRIVABLE_TYPES.has(r.t);
      const sLift = surfaceLiftOf(r.t, isCar, r.t === 'cycleway');
      const isMw = isMotorwayFamily(r.t);
      const k0 = vKey(r.p[0][0], r.p[0][1]);
      const kN = vKey(r.p[nPts - 1][0], r.p[nPts - 1][1]);
      const abut0 = elevatedAbutmentY.get(k0);
      const abutN = elevatedAbutmentY.get(kN);
      if (abut0 !== undefined && abut0 > gy[0] + sLift + 0.04) {
        roadAbutYStart[rIdx] = abut0;
        const delta0 = abut0 - (gy[0] + sLift);
        roadAbutLenStart[rIdx] = delta0 > 3.5 ? 58.0 : isMw ? 42.0 : 32.0;
      }
      if (abutN !== undefined && abutN > gy[nPts - 1] + sLift + 0.04) {
        roadAbutYEnd[rIdx] = abutN;
        const deltaN = abutN - (gy[nPts - 1] + sLift);
        roadAbutLenEnd[rIdx] = deltaN > 3.5 ? 58.0 : isMw ? 42.0 : 32.0;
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
