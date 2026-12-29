import * as THREE from 'three';
import type { OSMRoad } from '../../types';
import { ElevationService } from '../ElevationService';
import { createChunkICGCOrthophotoTexture, getTerrainDetailBumpTexture } from '../Textures';
import type { UnderpassIndex } from './UnderpassHelper';
import { DRIVABLE_TYPES } from './ChunkMeshUtils';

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

        const abx = s.bx - s.ax;
        const abz = s.bz - s.az;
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

  const terrainMat = new THREE.MeshStandardMaterial({
    map: orthoTex,
    bumpMap: getTerrainDetailBumpTexture(),
    bumpScale: 0.38,
    roughness: 0.93,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.position.set(midX, 0, midZ);
  terrainMesh.receiveShadow = true;
  return { terrainMesh, orthoTex, terrainMat };
}
