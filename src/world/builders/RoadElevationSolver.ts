import type { OSMRoad } from '../../types';
import { ElevationService } from '../ElevationService';
import type { UnderpassIndex } from './UnderpassHelper';
import { DRIVABLE_TYPES } from './ChunkMeshUtils';

export interface SegBox {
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

export const roadVertexKey = (x: number, z: number) => `${Math.round(x * 2)}_${Math.round(z * 2)}`;

export const isMotorwayFamily = (t: string) =>
  t === 'motorway' || t === 'trunk' || t === 'motorway_link' || t === 'trunk_link';

export const roadPriorityOf = (t: string): number => {
  if (t === 'motorway' || t === 'trunk') return 6;
  if (t === 'motorway_link' || t === 'trunk_link') return 5.5;
  if (t === 'primary' || t === 'primary_link') return 5;
  if (t === 'secondary' || t === 'secondary_link') return 4;
  if (t === 'tertiary' || t === 'tertiary_link') return 3;
  if (t === 'residential' || t === 'unclassified') return 2;
  if (t === 'living_street' || t === 'service') return 1;
  return 0;
};

export const surfaceLiftOf = (t: string, isCar: boolean, isCyc: boolean) =>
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

export const samplePolylineFrac = (
  pts: [number, number][],
  cum: Float64Array,
  total: number,
  frac: number
): [number, number] => {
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

export interface RoadElevationSolution {
  roadGroundY: (Float64Array | null)[];
  groundNodeCount: Map<string, number>;
  isEffBridge: Uint8Array;
  bridgeStartOnGround: Uint8Array;
  bridgeEndOnGround: Uint8Array;
  abutmentZeroCushionNodes: Set<string>;
  roadBridgeVertY: (Float64Array | null)[];
  bridgeMinClearY: Float64Array;
  roadAbutYStart: Float64Array;
  roadAbutYEnd: Float64Array;
  roadAbutLenStart: Float64Array;
  roadAbutLenEnd: Float64Array;
}

/**
 * Global 3-Pass Bridge, Multi-Level Overpass (layer>=2), Ramp Merge & Embankment Elevation Solver.
 * Solves split OSM br=1 ways together as continuous 1D viaduct chains (Pass 3A), lifts layer-2+
 * overpasses cleanly over lower viaducts (Pass 3B), and computes target-elevation blending for
 * connecting ground roads at elevated abutments (Pass 3C).
 */
export function solveRoadElevations(
  roads: OSMRoad[],
  roadWidthsComputed: number[],
  roadTotalLens: number[],
  roadCumLens: (Float64Array | null)[],
  skipRoad: Uint8Array,
  carSegBuckets: Map<string, SegBox[]>,
  cellSz: number,
  elevation: ElevationService,
  underpass?: UnderpassIndex
): RoadElevationSolution {
  const nRoads = roads.length;
  const vKey = roadVertexKey;
  const groundRoadNodes = new Set<string>();
  const groundNodeCount = new Map<string, number>();
  const bridgeInteriorNodes = new Set<string>();
  const bridgeNodeCount = new Map<string, number>();
  const roadGroundY: (Float64Array | null)[] = new Array(nRoads).fill(null);

  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    const r = roads[rIdx];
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
    const r = roads[rIdx];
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
  const ly1Bridges: number[] = [];
  for (let rIdx = 0; rIdx < nRoads; rIdx++) {
    if (!isEffBridge[rIdx]) continue;
    const effLy = Math.max(1, roads[rIdx].ly || 1);
    if (effLy > 1) continue;
    ly1Bridges.push(rIdx);
    const r = roads[rIdx];
    const gy = roadGroundY[rIdx]!;
    const nPts = r.p.length;
    const vy = new Float64Array(nPts);
    const g0 = bridgeStartOnGround[rIdx] === 1;
    const gN = bridgeEndOnGround[rIdx] === 1;
    const isCar = DRIVABLE_TYPES.has(r.t);
    const sLift = surfaceLiftOf(r.t, isCar, r.t === 'cycleway');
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
    ux: number;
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
    const pts = roads[rIdx].p;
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
      let bestDot = -0.55;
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
    let curIdx = seedIdx;
    let curReversed = false;
    const seenWalk = new Set<number>([curIdx]);
    while (true) {
      const mate = getCollinearMate(curIdx, !curReversed);
      if (!mate || visitedBr.has(mate.rIdx) || seenWalk.has(mate.rIdx)) break;
      seenWalk.add(mate.rIdx);
      curIdx = mate.rIdx;
      curReversed = mate.atStart;
    }

    const chainSegs: { rIdx: number; reversed: boolean }[] = [];
    while (true) {
      visitedBr.add(curIdx);
      chainSegs.push({ rIdx: curIdx, reversed: curReversed });
      const mate = getCollinearMate(curIdx, curReversed);
      if (!mate || visitedBr.has(mate.rIdx)) break;
      curIdx = mate.rIdx;
      curReversed = !mate.atStart;
    }

    const realNodes: ChainNode[] = [];
    let cumS = 0;
    for (let si = 0; si < chainSegs.length; si++) {
      const { rIdx, reversed } = chainSegs[si];
      const r = roads[rIdx];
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
    const chainIsMotorway = chainSegs.some(({ rIdx }) => isMotorwayFamily(roads[rIdx].t));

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
          nd.y = Math.max(yBaseChord, minClear, nd.gy + nd.sLift + 0.14);
        } else {
          const arch = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u))), 0.7);
          const alreadyElev = nd.belowFloorY > -900 && nd.gy >= nd.belowFloorY + 4.6;
          const effArch = alreadyElev ? 0.14 : nd.nomLift * arch;
          nd.y = Math.max(Math.max(nd.gy + nd.sLift, yBaseChord) + effArch, minClear);
        }
      }
    }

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
    const r = roads[rIdx];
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

  const sampleLowerBridgeDeckY = (x: number, z: number, maxLayerExclusive: number): number => {
    let best = -999;
    const gx0 = Math.floor((x - 18) / cellSz);
    const gx1 = Math.floor((x + 18) / cellSz);
    const gz0 = Math.floor((z - 18) / cellSz);
    const gz1 = Math.floor((z + 18) / cellSz);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const arr = carSegBuckets.get(`${gx},${gz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const s = arr[i];
          if (!s.isBridge || s.effLayer >= maxLayerExclusive) continue;
          const bvy = roadBridgeVertY[s.roadIdx];
          if (!bvy) continue;
          const abx = s.bx - s.ax;
          const abz = s.bz - s.az;
          const lenSq = abx * abx + abz * abz;
          let t = 0;
          if (lenSq > 1e-4) {
            t = ((x - s.ax) * abx + (z - s.az) * abz) / lenSq;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
          }
          const d = Math.hypot(x - (s.ax + t * abx), z - (s.az + t * abz));
          if (d <= s.halfW + 16) {
            const rLow = roads[s.roadIdx];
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
    const effLy = Math.max(1, roads[rIdx].ly || 1);
    if (effLy >= 2) ly2Indices.push(rIdx);
  }
  ly2Indices.sort((a, b) => (roads[a].ly || 2) - (roads[b].ly || 2));

  for (const rIdx of ly2Indices) {
    const r = roads[rIdx];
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

  for (let pass = 0; pass < 2; pass++) {
    const nodeClear = new Map<string, number>();
    for (const rIdx of ly2Indices) {
      const r = roads[rIdx];
      for (const pt of r.p) {
        const k = vKey(pt[0], pt[1]);
        nodeClear.set(k, Math.max(nodeClear.get(k) ?? -999, bridgeMinClearY[rIdx]));
      }
    }
    for (const rIdx of ly2Indices) {
      const r = roads[rIdx];
      for (const pt of r.p) {
        const c = nodeClear.get(vKey(pt[0], pt[1])) ?? -999;
        if (c > bridgeMinClearY[rIdx]) bridgeMinClearY[rIdx] = c;
      }
    }
  }

  for (const rIdx of ly2Indices) {
    const r = roads[rIdx];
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
  const roadAbutYStart = new Float64Array(nRoads).fill(-999);
  const roadAbutYEnd = new Float64Array(nRoads).fill(-999);
  const roadAbutLenStart = new Float64Array(nRoads);
  const roadAbutLenEnd = new Float64Array(nRoads);
  if (elevatedAbutmentY.size > 0) {
    for (let rIdx = 0; rIdx < nRoads; rIdx++) {
      const r = roads[rIdx];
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

  return {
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
  };
}
