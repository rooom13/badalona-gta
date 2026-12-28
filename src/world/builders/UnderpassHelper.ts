import type { OSMRailway, OSMRoad } from '../../types';
import { ElevationService } from '../ElevationService';
import { DRIVABLE_TYPES, ROAD_WIDTHS } from './ChunkMeshUtils';

export interface UnderpassCarveSeg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfW: number;
  y0: number;
  y1: number;
  origY0: number;
  origY1: number;
}

export interface UnderpassSample {
  cleanY: number;
  rawY: number;
  bump: number;
}

export interface UnderpassIndex {
  carveSegs: UnderpassCarveSeg[];
  sampleUnderpassY(x: number, z: number, tx: number, tz: number): UnderpassSample | null;
  sampleCarvedFloorBelow(x: number, z: number): { floorY: number; bump: number } | null;
}

interface BridgeSeg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ux: number;
  uz: number;
  lenSq: number;
  contamHalfW: number;
}

/**
 * Generic 2.5D LiDAR bridge-contamination remover & underpass portal detector.
 *
 * ICGC 2m LiDAR MDT is a single-height surface: wherever a wide overpass/viaduct (like C-31, B-20,
 * Ronda Litoral, or elevated rail) crosses over a street, the LiDAR captures the UPPER bridge deck
 * instead of the street underneath, creating a fake 5-7m dirt wall across every underpass.
 *
 * This module detects every transverse crossing under any bridge (road or railway), marches along
 * the lower road axis to clean uncontaminated street terrain outside both sides of the bridge, and
 * produces exact interpolated floor elevations for:
 *  1. Lower underpass roads, cycleways, footways & sidewalks
 *  2. Carving clean open portals through the chunk terrain mesh
 *  3. Preventing overhead bridge decks from double-lifting above already-elevated LiDAR embankments
 */
export function buildUnderpassIndex(
  roads: OSMRoad[],
  railways: OSMRailway[] | undefined,
  elevation: ElevationService
): UnderpassIndex {
  const cellSz = 32;
  const bridgeBuckets = new Map<string, BridgeSeg[]>();

  const insertBridgeSeg = (ax: number, az: number, bx: number, bz: number, halfW: number) => {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return;
    // Extra 13m margin covers dual-carriageway highway LiDAR embankment slopes cleanly
    const contamHalfW = halfW + 13.0;
    const seg: BridgeSeg = {
      ax,
      az,
      bx,
      bz,
      ux: dx / len,
      uz: dz / len,
      lenSq: len * len,
      contamHalfW,
    };
    const pad = contamHalfW + 2;
    const gx0 = Math.floor((Math.min(ax, bx) - pad) / cellSz);
    const gx1 = Math.floor((Math.max(ax, bx) + pad) / cellSz);
    const gz0 = Math.floor((Math.min(az, bz) - pad) / cellSz);
    const gz1 = Math.floor((Math.max(az, bz) + pad) / cellSz);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = `${gx},${gz}`;
        let arr = bridgeBuckets.get(k);
        if (!arr) {
          arr = [];
          bridgeBuckets.set(k, arr);
        }
        arr.push(seg);
      }
    }
  };

  for (const r of roads) {
    if (r.br !== 1 || r.tu === 1 || r.p.length < 2) continue;
    const baseW = ROAD_WIDTHS[r.t] ?? 8.0;
    const w = r.l && r.l >= 1 && DRIVABLE_TYPES.has(r.t) ? Math.min(13.5, Math.max(4.4, r.l * 3.25)) : baseW;
    const hw = w * 0.5;
    for (let i = 0; i < r.p.length - 1; i++) {
      insertBridgeSeg(r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], hw);
    }
  }

  if (railways) {
    for (const rw of railways) {
      if (rw.br !== 1 || rw.tu === 1 || rw.p.length < 2) continue;
      for (let i = 0; i < rw.p.length - 1; i++) {
        insertBridgeSeg(rw.p[i][0], rw.p[i][1], rw.p[i + 1][0], rw.p[i + 1][1], 4.8);
      }
    }
  }

  const hasBridges = bridgeBuckets.size > 0;

  const isInsideBridgeZone = (x: number, z: number, tx?: number, tz?: number): boolean => {
    if (!hasBridges) return false;
    const gx = Math.floor(x / cellSz);
    const gz = Math.floor(z / cellSz);
    const arr = bridgeBuckets.get(`${gx},${gz}`);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (tx !== undefined && tz !== undefined) {
        // Ignore nearly parallel frontage roads running alongside a highway; only catch transverse underpasses
        if (Math.abs(tx * s.ux + tz * s.uz) > 0.84) continue;
      }
      let t = ((x - s.ax) * (s.bx - s.ax) + (z - s.az) * (s.bz - s.az)) / s.lenSq;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - (s.ax + t * (s.bx - s.ax));
      const dz = z - (s.az + t * (s.bz - s.az));
      if (dx * dx + dz * dz <= s.contamHalfW * s.contamHalfW) {
        return true;
      }
    }
    return false;
  };

  const sampleUnderpassY = (x: number, z: number, tx: number, tz: number): UnderpassSample | null => {
    if (!hasBridges || !isInsideBridgeZone(x, z, tx, tz)) return null;

    const step = 4.0;
    const maxDist = 140.0;

    let dFwd = 0;
    let foundFwd = false;
    let hFwd = 0;
    for (let d = step; d <= maxDist; d += step) {
      const px = x + tx * d;
      const pz = z + tz * d;
      if (!isInsideBridgeZone(px, pz)) {
        // Step 4m further past contamination edge for clean street altitude
        const ex = x + tx * (d + 4.0);
        const ez = z + tz * (d + 4.0);
        dFwd = d + 4.0;
        hFwd = elevation.getHeight(ex, ez);
        foundFwd = true;
        break;
      }
    }

    let dBwd = 0;
    let foundBwd = false;
    let hBwd = 0;
    for (let d = step; d <= maxDist; d += step) {
      const px = x - tx * d;
      const pz = z - tz * d;
      if (!isInsideBridgeZone(px, pz)) {
        const ex = x - tx * (d + 4.0);
        const ez = z - tz * (d + 4.0);
        dBwd = d + 4.0;
        hBwd = elevation.getHeight(ex, ez);
        foundBwd = true;
        break;
      }
    }

    if (!foundFwd || !foundBwd) return null;
    const rawY = elevation.getHeight(x, z);
    const cleanY = (hBwd * dFwd + hFwd * dBwd) / (dFwd + dBwd);
    const bump = rawY - cleanY;
    if (bump <= 0.45) return null;
    return { cleanY, rawY, bump };
  };

  // Precompute terrain-carving segments AND all transverse lower-road floor segments under bridges
  const carveSegs: UnderpassCarveSeg[] = [];
  const floorBuckets = new Map<string, UnderpassCarveSeg[]>();

  if (hasBridges) {
    for (const r of roads) {
      if (r.br === 1 || r.tu === 1 || r.p.length < 2) continue;
      const isCar = DRIVABLE_TYPES.has(r.t);
      const isCycOrPed = r.t === 'cycleway' || r.t === 'footway' || r.t === 'pedestrian';
      if (!isCar && !isCycOrPed) continue;
      const baseW = ROAD_WIDTHS[r.t] ?? 5.0;
      const hw = Math.max(2.8, baseW * 0.5 + (isCar ? 2.4 : 1.6));

      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i];
        const [bx, bz] = r.p[i + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 0.2) continue;
        const tx = dx / segLen;
        const tz = dz / segLen;

        const steps = Math.max(1, Math.ceil(segLen / 6.0));
        for (let s = 0; s < steps; s++) {
          const t0 = s / steps;
          const t1 = (s + 1) / steps;
          const p0x = ax + dx * t0;
          const p0z = az + dz * t0;
          const p1x = ax + dx * t1;
          const p1z = az + dz * t1;

          const in0 = isInsideBridgeZone(p0x, p0z, tx, tz);
          const in1 = isInsideBridgeZone(p1x, p1z, tx, tz);
          if (!in0 && !in1) continue;

          const u0 = in0 ? sampleUnderpassY(p0x, p0z, tx, tz) : null;
          const u1 = in1 ? sampleUnderpassY(p1x, p1z, tx, tz) : null;

          const origY0 = u0 ? u0.rawY : elevation.getHeight(p0x, p0z);
          const origY1 = u1 ? u1.rawY : elevation.getHeight(p1x, p1z);
          const y0 = u0 ? u0.cleanY : origY0;
          const y1 = u1 ? u1.cleanY : origY1;

          const cseg: UnderpassCarveSeg = {
            ax: p0x,
            az: p0z,
            bx: p1x,
            bz: p1z,
            halfW: hw,
            y0,
            y1,
            origY0,
            origY1,
          };
          // Only carve terrain when LiDAR actually has a fake bridge-deck hump (bump > 0.45m)
          if (u0 || u1) {
            carveSegs.push(cseg);
          }

          // Always record transverse lower-road floor height so overhead bridge decks enforce >= 5.2m clearance!
          const pad = hw + 14;
          const gx0 = Math.floor((Math.min(p0x, p1x) - pad) / cellSz);
          const gx1 = Math.floor((Math.max(p0x, p1x) + pad) / cellSz);
          const gz0 = Math.floor((Math.min(p0z, p1z) - pad) / cellSz);
          const gz1 = Math.floor((Math.max(p0z, p1z) + pad) / cellSz);
          for (let gx = gx0; gx <= gx1; gx++) {
            for (let gz = gz0; gz <= gz1; gz++) {
              const k = `${gx},${gz}`;
              let arr = floorBuckets.get(k);
              if (!arr) {
                arr = [];
                floorBuckets.set(k, arr);
              }
              arr.push(cseg);
            }
          }
        }
      }
    }
  }

  const sampleCarvedFloorBelow = (x: number, z: number): { floorY: number; bump: number } | null => {
    if (floorBuckets.size === 0) return null;
    const gx = Math.floor(x / cellSz);
    const gz = Math.floor(z / cellSz);
    const arr = floorBuckets.get(`${gx},${gz}`);
    if (!arr) return null;
    let bestFloor = -999;
    let bestBump = 0;
    let found = false;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      const abx = s.bx - s.ax;
      const abz = s.bz - s.az;
      const lenSq = abx * abx + abz * abz;
      let t = lenSq > 1e-4 ? ((x - s.ax) * abx + (z - s.az) * abz) / lenSq : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - (s.ax + t * abx), z - (s.az + t * abz));
      if (d <= s.halfW + 10.0) {
        const fy = s.y0 + (s.y1 - s.y0) * t;
        const oy = s.origY0 + (s.origY1 - s.origY0) * t;
        const bump = oy - fy;
        if (!found || fy > bestFloor) {
          bestFloor = fy;
          bestBump = Math.max(bestBump, bump);
          found = true;
        }
      }
    }
    return found ? { floorY: bestFloor, bump: bestBump } : null;
  };

  return {
    carveSegs,
    sampleUnderpassY,
    sampleCarvedFloorBelow,
  };
}
