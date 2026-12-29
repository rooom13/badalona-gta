import * as THREE from 'three';
import earcut from 'earcut';
import type { WorldChunkData } from '../../types';
import { ElevationService } from '../ElevationService';
import { SpatialGrid } from '../SpatialGrid';
import type { SharedCityMaterials } from '../SharedMaterials';
import {
  bufToGeo,
  DRIVABLE_TYPES,
  type DynamicTree,
  makeBuf,
  pushQuad,
  pushTerrainTriangle,
  ROAD_WIDTHS,
} from './ChunkMeshUtils';

export function buildParksAndPlazas(
  data: WorldChunkData,
  elevation: ElevationService,
  mats: SharedCityMaterials,
  group: THREE.Group
) {
  if (data.parks.length > 0) {
    const parkBuf = makeBuf();
    for (const park of data.parks) {
      const pts = park.p;
      if (pts.length < 3) continue;
      const flat: number[] = [];
      for (const [x, z] of pts) flat.push(x, z);
      const indices = earcut(flat);
      for (let i = 0; i < indices.length; i += 3) {
        const [x0, z0] = pts[indices[i]];
        const [x1, z1] = pts[indices[i + 1]];
        const [x2, z2] = pts[indices[i + 2]];
        pushTerrainTriangle(parkBuf, x0, z0, x1, z1, x2, z2, 0.16, 0.05, elevation, 14);
      }
    }
    if (parkBuf.pos.length > 0) {
      const m = new THREE.Mesh(bufToGeo(parkBuf), mats.park);
      m.receiveShadow = true;
      group.add(m);
    }
  }

  if (data.plazas.length > 0) {
    const plazaBuf = makeBuf();
    for (const plaza of data.plazas) {
      const pts = plaza.p;
      if (pts.length < 3) continue;
      const flat: number[] = [];
      for (const [x, z] of pts) flat.push(x, z);
      const indices = earcut(flat);
      for (let i = 0; i < indices.length; i += 3) {
        const [x0, z0] = pts[indices[i]];
        const [x1, z1] = pts[indices[i + 1]];
        const [x2, z2] = pts[indices[i + 2]];
        pushTerrainTriangle(plazaBuf, x0, z0, x1, z1, x2, z2, 0.38, 0.22, elevation, 9);
      }
    }
    if (plazaBuf.pos.length > 0) {
      const m = new THREE.Mesh(bufToGeo(plazaBuf), mats.plaza);
      m.receiveShadow = true;
      group.add(m);
    }
  }
}

export function buildWaterways(
  data: WorldChunkData,
  elevation: ElevationService,
  mats: SharedCityMaterials,
  group: THREE.Group
) {
  if (data.waterways.length === 0) return;
  const waterBuf = makeBuf();
  for (const ww of data.waterways) {
    // Only render true open water bodies & wide rivers (skip narrow underground urban rieres!)
    if (ww.a === 0 && (ww.w || 10) < 20) continue;
    if (ww.a === 1 && ww.p.length >= 3) {
      const flat: number[] = [];
      for (const [x, z] of ww.p) flat.push(x, z);
      const indices = earcut(flat);
      for (let i = 0; i < indices.length; i += 3) {
        const [x0, z0] = ww.p[indices[i]];
        const [x1, z1] = ww.p[indices[i + 1]];
        const [x2, z2] = ww.p[indices[i + 2]];
        pushTerrainTriangle(waterBuf, x0, z0, x1, z1, x2, z2, 0.12, 0.05, elevation, 16);
      }
    } else if (ww.a === 0 && ww.p.length >= 2) {
      const halfW = (ww.w || 24) * 0.5;
      for (let i = 0; i < ww.p.length - 1; i++) {
        const [ax, az] = ww.p[i];
        const [bx, bz] = ww.p[i + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 0.5) continue;
        const px = (-dz / len) * halfW;
        const pz = (dx / len) * halfW;
        const y0 = elevation.getHeight(ax, az) + 0.12;
        const y1 = elevation.getHeight(bx, bz) + 0.12;
        pushQuad(
          waterBuf,
          ax - px, y0, az - pz,
          ax + px, y0, az + pz,
          bx + px, y1, bz + pz,
          bx - px, y1, bz - pz,
          0, 1, 0,
          0, 0, 1, 1
        );
      }
    }
  }
  if (waterBuf.pos.length > 0) {
    const m = new THREE.Mesh(bufToGeo(waterBuf), mats.river);
    group.add(m);
  }
}

export function buildRailways(
  data: WorldChunkData,
  elevation: ElevationService,
  mats: SharedCityMaterials,
  group: THREE.Group
) {
  if (data.railways.length === 0) return;
  const ballastBuf = makeBuf();
  const tramGrassBuf = makeBuf();
  const railBuf = makeBuf();
  const mastPositions: [number, number, number, number][] = [];

  for (const rw of data.railways) {
    if (rw.tu) continue;
    const isTram = rw.k === 'tram' || rw.k === 'light_rail';
    const bedBuf = isTram ? tramGrassBuf : ballastBuf;
    for (let i = 0; i < rw.p.length - 1; i++) {
      const [ax, az] = rw.p[i];
      const [bx, bz] = rw.p[i + 1];
      const dx = bx - ax, dz = bz - az;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.5) continue;
      const nx = -dz / segLen, nz = dx / segLen;
      const lift = rw.br ? (rw.ly || 1) * 5.0 : 0.38;
      const y0 = elevation.getHeight(ax, az) + lift;
      const y1 = elevation.getHeight(bx, bz) + lift;
      const bw = isTram ? 1.35 : 1.45;
      pushQuad(
        bedBuf,
        ax - nx * bw, y0, az - nz * bw, ax + nx * bw, y0, az + nz * bw,
        bx + nx * bw, y1, bz + nz * bw, bx - nx * bw, y1, bz - nz * bw,
        0, 1, 0, 0, 0, 1, 1
      );
      for (const offset of [-0.75, 0.75]) {
        const rwHalf = 0.08;
        pushQuad(
          railBuf,
          ax + nx * (offset - rwHalf), y0 + 0.14, az + nz * (offset - rwHalf),
          ax + nx * (offset + rwHalf), y0 + 0.14, az + nz * (offset + rwHalf),
          bx + nx * (offset + rwHalf), y1 + 0.14, bz + nz * (offset + rwHalf),
          bx + nx * (offset - rwHalf), y1 + 0.14, bz + nz * (offset - rwHalf),
          0, 1, 0, 0, 0, 1, 1
        );
      }
      if (segLen > 20 && mastPositions.length < 36) {
        const mx = (ax + bx) * 0.5 + nx * 2.0;
        const mz = (az + bz) * 0.5 + nz * 2.0;
        mastPositions.push([mx, elevation.getHeight(mx, mz), mz, Math.atan2(-dx, -dz)]);
      }
    }
  }
  if (ballastBuf.pos.length > 0) group.add(new THREE.Mesh(bufToGeo(ballastBuf), mats.ballast));
  if (tramGrassBuf.pos.length > 0) group.add(new THREE.Mesh(bufToGeo(tramGrassBuf), mats.tramGrass));
  if (railBuf.pos.length > 0) group.add(new THREE.Mesh(bufToGeo(railBuf), mats.rail));
  if (mastPositions.length > 0) {
    const poleGeo = new THREE.BoxGeometry(0.18, 6.8, 0.18);
    poleGeo.translate(0, 3.4, 0);
    const masts = new THREE.InstancedMesh(poleGeo, mats.catenaryPole, mastPositions.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < mastPositions.length; i++) {
      const [x, y, z, h] = mastPositions[i];
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, h, 0);
      dummy.updateMatrix();
      masts.setMatrixAt(i, dummy.matrix);
    }
    masts.instanceMatrix.needsUpdate = true;
    group.add(masts);
  }
}

export function buildPiers(
  data: WorldChunkData,
  _elevation: ElevationService,
  mats: SharedCityMaterials,
  group: THREE.Group
) {
  for (const pier of data.piers) {
    const pts = pier.p;
    if (pts.length < 3) continue;
    // Pont del Petroli is replaced by the 1:1 landmark model in BadalonaLandmarksBuilder
    const dxP = pts[0][0] - 1087.9;
    const dzP = pts[0][1] - 323.6;
    if (dxP * dxP + dzP * dzP < 200 * 200) continue;
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.65, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const deck = new THREE.Mesh(geo, mats.wood);
    deck.position.y = 2.6;
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    const pilGeo = new THREE.CylinderGeometry(0.4, 0.48, 4.2, 8);
    const pilings = new THREE.InstancedMesh(pilGeo, mats.structure, pts.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pts.length; i++) {
      dummy.position.set(pts[i][0], 0.8, pts[i][1]);
      dummy.updateMatrix();
      pilings.setMatrixAt(i, dummy.matrix);
    }
    pilings.instanceMatrix.needsUpdate = true;
    group.add(pilings);
  }
}

export function buildTrees(
  data: WorldChunkData,
  chunkKey: string,
  elevation: ElevationService,
  collider: SpatialGrid,
  mats: SharedCityMaterials,
  group: THREE.Group
): DynamicTree[] {
  const dynamicTrees: DynamicTree[] = [];
  if (data.trees.length === 0) return dynamicTrees;

  // Build fast 24m spatial grid of surface car-road lanes so street trees NEVER sprout inside asphalt lanes!
  interface TreeRoadSeg {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    halfW: number;
  }
  const trGrid = new Map<string, TreeRoadSeg[]>();
  for (const r of data.roads) {
    if (r.tu === 1 || r.br === 1 || !DRIVABLE_TYPES.has(r.t) || r.p.length < 2) continue;
    let w = ROAD_WIDTHS[r.t] || 6.0;
    if (r.l && r.l >= 1) w = Math.min(13.5, Math.max(4.4, r.l * 3.25));
    else if (r.o === 1 && (r.t === 'residential' || r.t === 'unclassified')) w = 4.6;
    const hw = w * 0.5;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i];
      const [bx, bz] = r.p[i + 1];
      const pad = hw + 2.5;
      const x0 = Math.floor((Math.min(ax, bx) - pad) / 24);
      const x1 = Math.floor((Math.max(ax, bx) + pad) / 24);
      const z0 = Math.floor((Math.min(az, bz) - pad) / 24);
      const z1 = Math.floor((Math.max(az, bz) + pad) / 24);
      const seg: TreeRoadSeg = { ax, az, bx, bz, halfW: hw };
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = `${gx},${gz}`;
          let list = trGrid.get(k);
          if (!list) {
            list = [];
            trGrid.set(k, list);
          }
          list.push(seg);
        }
      }
    }
  }

  const nudgeTreeOffRoad = (tx: number, tz: number): [number, number] | null => {
    let x = tx,
      z = tz;
    const list = trGrid.get(`${Math.floor(x / 24)},${Math.floor(z / 24)}`);
    if (!list) return [x, z];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const abx = s.bx - s.ax,
        abz = s.bz - s.az;
      const lenSq = abx * abx + abz * abz;
      let t = 0;
      if (lenSq > 1e-4) {
        t = ((x - s.ax) * abx + (z - s.az) * abz) / lenSq;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
      }
      const cx = s.ax + t * abx,
        cz = s.az + t * abz;
      const dx = x - cx,
        dz = z - cz;
      const d = Math.hypot(dx, dz);
      const minClear = s.halfW + 0.95;
      if (d < minClear) {
        if (d < 0.25) return null; // Right on road centerline -> skip
        const targetD = s.halfW + 1.15;
        x = cx + (dx / d) * targetD;
        z = cz + (dz / d) * targetD;
      }
    }
    // Verify nudged position doesn't still land inside an intersecting road
    const verify = trGrid.get(`${Math.floor(x / 24)},${Math.floor(z / 24)}`);
    if (verify) {
      for (let i = 0; i < verify.length; i++) {
        const s = verify[i];
        const abx = s.bx - s.ax,
          abz = s.bz - s.az;
        const lenSq = abx * abx + abz * abz;
        let t = 0;
        if (lenSq > 1e-4) {
          t = ((x - s.ax) * abx + (z - s.az) * abz) / lenSq;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
        }
        if (Math.hypot(x - (s.ax + t * abx), z - (s.az + t * abz)) < s.halfW + 0.75) {
          return null;
        }
      }
    }
    return [x, z];
  };

  // Cap per-chunk trees to 420 for 60 FPS across 9 loaded chunks
  const step = Math.max(1, Math.floor(data.trees.length / 420));
  const palms: [number, number][] = [];
  const urban: [number, number][] = [];
  for (let i = 0; i < data.trees.length; i += step) {
    const nudged = nudgeTreeOffRoad(data.trees[i][0], data.trees[i][1]);
    if (!nudged) continue;
    const elev = elevation.getHeight(nudged[0], nudged[1]);
    if (elev < 6.5) palms.push(nudged);
    else urban.push(nudged);
  }

  const dummy = new THREE.Object3D();
  // 1. Organic Urban Plane Trees (Plataners) with dark iron tree grate (alcorque) & multi-cluster canopy!
  if (urban.length > 0) {
    const grateGeo = new THREE.BoxGeometry(1.15, 0.06, 1.15);
    grateGeo.translate(0, 0.46, 0);
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.25, 3.3, 6);
    trunkGeo.translate(0, 2.0, 0);
    const mainCanopyGeo = new THREE.IcosahedronGeometry(2.05, 1);
    mainCanopyGeo.translate(0, 4.7, 0);
    const sideCanopyGeo = new THREE.IcosahedronGeometry(1.45, 1);
    sideCanopyGeo.translate(1.05, 4.15, 0.45);

    const grates = new THREE.InstancedMesh(grateGeo, mats.treeGrate, urban.length);
    const trunks = new THREE.InstancedMesh(trunkGeo, mats.treeTrunk, urban.length);
    const canopies = new THREE.InstancedMesh(mainCanopyGeo, mats.treeCanopy, urban.length);
    const sideCanopies = new THREE.InstancedMesh(sideCanopyGeo, mats.treeCanopy, urban.length);
    canopies.castShadow = true;

    for (let i = 0; i < urban.length; i++) {
      const [x, z] = urban[i];
      const y = elevation.getHeight(x, z);
      const sc = 0.78 + ((i * 37) % 100) / 210;
      const rotY = (i * 1.618) % 6.28;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      grates.setMatrixAt(i, dummy.matrix);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      canopies.setMatrixAt(i, dummy.matrix);
      sideCanopies.setMatrixAt(i, dummy.matrix);

      const trunkR = 0.34 * sc;
      collider.addCircle(x, z, trunkR, chunkKey);
      dynamicTrees.push({
        meshes: [trunks, canopies, sideCanopies],
        index: i,
        x,
        y,
        z,
        baseRotY: rotY,
        scale: sc,
        radius: trunkR,
        isPalm: false,
        shakeX: 0,
        shakeZ: 0,
        velX: 0,
        velZ: 0,
        awake: false,
        hitCooldown: 0,
      });
    }
    grates.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    sideCanopies.instanceMatrix.needsUpdate = true;
    group.add(grates, trunks, canopies, sideCanopies);
  }

  // 2. Real Coastal Palm Trees (Palmeres) with 6 arching 3D fronds instead of flat cones!
  if (palms.length > 0) {
    const pTrunkGeo = new THREE.CylinderGeometry(0.13, 0.24, 6.4, 6);
    pTrunkGeo.translate(0, 3.4, 0);
    const pTrunks = new THREE.InstancedMesh(pTrunkGeo, mats.palmTrunk, palms.length);

    // Build 6 radiating arching palm fronds via 6 instanced meshes (6 draw calls total for all palms!)
    const frondGeo = new THREE.BoxGeometry(0.42, 0.08, 2.65);
    frondGeo.rotateX(0.32);
    frondGeo.translate(0, 6.35, 1.25);

    const frondMeshes: THREE.InstancedMesh[] = [];
    for (let f = 0; f < 6; f++) {
      frondMeshes.push(new THREE.InstancedMesh(frondGeo, mats.palmCrown, palms.length));
    }

    for (let i = 0; i < palms.length; i++) {
      const [x, z] = palms[i];
      const y = elevation.getHeight(x, z);
      const sc = 0.85 + ((i * 23) % 50) / 140;
      const baseRot = (i * 2.1) % 6.28;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, baseRot, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(i, dummy.matrix);

      for (let f = 0; f < 6; f++) {
        dummy.rotation.set(0, baseRot + (f * Math.PI) / 3, 0);
        dummy.updateMatrix();
        frondMeshes[f].setMatrixAt(i, dummy.matrix);
      }

      const trunkR = 0.30 * sc;
      collider.addCircle(x, z, trunkR, chunkKey);
      dynamicTrees.push({
        meshes: [pTrunks, ...frondMeshes],
        index: i,
        x,
        y,
        z,
        baseRotY: baseRot,
        scale: sc,
        radius: trunkR,
        isPalm: true,
        shakeX: 0,
        shakeZ: 0,
        velX: 0,
        velZ: 0,
        awake: false,
        hitCooldown: 0,
      });
    }
    pTrunks.instanceMatrix.needsUpdate = true;
    group.add(pTrunks);
    for (const fm of frondMeshes) {
      fm.instanceMatrix.needsUpdate = true;
      group.add(fm);
    }
  }

  return dynamicTrees;
}
