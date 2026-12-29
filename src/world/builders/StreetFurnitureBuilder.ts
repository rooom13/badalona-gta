import * as THREE from 'three';
import type { OSMRoad, WorldChunkData } from '../../types';
import { ElevationService } from '../ElevationService';
import { SpatialGrid } from '../SpatialGrid';
import type { SharedCityMaterials } from '../SharedMaterials';
import {
  addBoxToBuf,
  bufToGeo,
  makeBuf,
  makeSignTexture,
  pushQuad,
  ROAD_WIDTHS,
  type DynamicBusStop,
  type DynamicPole,
} from './ChunkMeshUtils';

export function buildFurniture(
  data: WorldChunkData,
  drivableRoads: OSMRoad[],
  elevation: ElevationService,
  collider: SpatialGrid,
  mats: SharedCityMaterials,
  group: THREE.Group,
  ownTextures: THREE.Texture[],
  ownMaterials: THREE.Material[]
): { dynamicBusStops: DynamicBusStop[]; dynamicPoles: DynamicPole[] } {
  const dummy = new THREE.Object3D();
  const dynamicBusStops: DynamicBusStop[] = [];
  const dynamicPoles: DynamicPole[] = [];

  // 1. Knockable Traffic Lights (semáforos con física de caída metálica)
  if (data.signals.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6);
    poleGeo.translate(0, 2.3, 0);
    const boxGeo = new THREE.BoxGeometry(0.34, 0.96, 0.28);
    boxGeo.translate(0, 4.35, 0);
    const redGeo = new THREE.SphereGeometry(0.11, 5, 5);
    redGeo.translate(0, 4.62, 0);
    const amberGeo = new THREE.SphereGeometry(0.11, 5, 5);
    amberGeo.translate(0, 4.35, 0);
    const greenGeo = new THREE.SphereGeometry(0.11, 5, 5);
    greenGeo.translate(0, 4.08, 0);

    const poles = new THREE.InstancedMesh(poleGeo, mats.trafficPole, data.signals.length);
    const boxes = new THREE.InstancedMesh(boxGeo, mats.trafficBox, data.signals.length);
    const reds = new THREE.InstancedMesh(redGeo, mats.trafficRed, data.signals.length);
    const ambers = new THREE.InstancedMesh(amberGeo, mats.trafficAmber, data.signals.length);
    const greens = new THREE.InstancedMesh(greenGeo, mats.trafficGreen, data.signals.length);
    for (let i = 0; i < data.signals.length; i++) {
      const [x, z] = data.signals[i];
      const y = elevation.getHeight(x, z) + 0.36;
      const rotY = (i * 1.1) % 6.28;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      boxes.setMatrixAt(i, dummy.matrix);
      reds.setMatrixAt(i, dummy.matrix);
      ambers.setMatrixAt(i, dummy.matrix);
      greens.setMatrixAt(i, dummy.matrix);

      dynamicPoles.push({
        meshes: [poles, boxes, reds, ambers, greens],
        index: i,
        x,
        y,
        z,
        baseRotY: rotY,
        radius: 0.22,
        massFactor: 0.58,
        fallDirX: 0,
        fallDirZ: 1,
        fallAngle: 0,
        fallVel: 0,
        bounces: 0,
        knocked: false,
        awake: false,
      });
    }
    poles.instanceMatrix.needsUpdate = true;
    boxes.instanceMatrix.needsUpdate = true;
    reds.instanceMatrix.needsUpdate = true;
    ambers.instanceMatrix.needsUpdate = true;
    greens.instanceMatrix.needsUpdate = true;
    group.add(poles, boxes, reds, ambers, greens);
  }

  // 2. Glass Bus Shelters (marquesinas de cristal TUSGSAL / AMB):
  //    - Snapped onto the sidewalk parallel to the road direction
  //    - Open front, cantilevered roof & passenger bench facing the street to shelter passengers
  //    - 5 tempered-glass panels (3 back + 2 side windscreens) that shatter on vehicle impact!
  if (data.busStops.length > 0) {
    interface CurbRoadSeg {
      ax: number;
      az: number;
      bx: number;
      bz: number;
      tx: number;
      tz: number;
      len: number;
      halfW: number;
      urban: boolean;
    }
    const roadSegs: CurbRoadSeg[] = [];
    for (const r of drivableRoads) {
      if (r.tu === 1 || r.p.length < 2) continue;
      const halfW = (ROAD_WIDTHS[r.t] ?? 6.6) * 0.5;
      const urban = r.t !== 'motorway' && r.t !== 'motorway_link';
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i];
        const [bx, bz] = r.p[i + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 0.8) continue;
        roadSegs.push({
          ax,
          az,
          bx,
          bz,
          tx: dx / len,
          tz: dz / len,
          len,
          halfW,
          urban,
        });
      }
    }

    const distToAnyRoadClear = (wx: number, wz: number): boolean => {
      for (let k = 0; k < roadSegs.length; k++) {
        const rs = roadSegs[k];
        const minX = (rs.ax < rs.bx ? rs.ax : rs.bx) - 12;
        const maxX = (rs.ax > rs.bx ? rs.ax : rs.bx) + 12;
        if (wx < minX || wx > maxX) continue;
        const minZ = (rs.az < rs.bz ? rs.az : rs.bz) - 12;
        const maxZ = (rs.az > rs.bz ? rs.az : rs.bz) + 12;
        if (wz < minZ || wz > maxZ) continue;
        const abx = rs.bx - rs.ax;
        const abz = rs.bz - rs.az;
        const lenSq = rs.len * rs.len;
        let t = ((wx - rs.ax) * abx + (wz - rs.az) * abz) / lenSq;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(wx - (rs.ax + t * abx), wz - (rs.az + t * abz));
        if (d < rs.halfW + 0.82) return false;
      }
      return true;
    };

    const alignedStops: { x: number; y: number; z: number; rotY: number }[] = [];
    const candidateShifts = [0, 3.2, -3.2, 6.2, -6.2];

    for (let i = 0; i < data.busStops.length; i++) {
      const s = data.busStops[i];

      // Find nearest urban drivable street segment within 26m
      let bestSeg: CurbRoadSeg | null = null;
      let bestDistSq = 26 * 26;
      let bestAlong = 0;
      for (let k = 0; k < roadSegs.length; k++) {
        const rs = roadSegs[k];
        if (!rs.urban) continue;
        const minX = (rs.ax < rs.bx ? rs.ax : rs.bx) - 26;
        const maxX = (rs.ax > rs.bx ? rs.ax : rs.bx) + 26;
        if (s.x < minX || s.x > maxX) continue;
        const minZ = (rs.az < rs.bz ? rs.az : rs.bz) - 26;
        const maxZ = (rs.az > rs.bz ? rs.az : rs.bz) + 26;
        if (s.z < minZ || s.z > maxZ) continue;

        const along = THREE.MathUtils.clamp(
          (s.x - rs.ax) * rs.tx + (s.z - rs.az) * rs.tz,
          0,
          rs.len
        );
        const cx = rs.ax + rs.tx * along;
        const cz = rs.az + rs.tz * along;
        const dSq = (s.x - cx) ** 2 + (s.z - cz) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestSeg = rs;
          bestAlong = along;
        }
      }
      if (!bestSeg) continue;

      const baseCx = bestSeg.ax + bestSeg.tx * bestAlong;
      const baseCz = bestSeg.az + bestSeg.tz * bestAlong;

      // Right-hand curb normal perpendicular to road direction (tx, tz) is (-tz, tx)
      const rNx = -bestSeg.tz;
      const rNz = bestSeg.tx;
      const sideDot = (s.x - baseCx) * rNx + (s.z - baseCz) * rNz;
      const sideSign = Math.abs(sideDot) > 0.45 ? (sideDot >= 0 ? 1 : -1) : 1;
      const nx = rNx * sideSign;
      const nz = rNz * sideSign;

      // Local +Z points (-nx, -nz) directly toward the roadway so open front, roof & bench shelter waiting passengers!
      const rotY = Math.atan2(-nx, -nz);
      const ux = Math.cos(rotY);
      const uz = -Math.sin(rotY);

      let placedX = 0;
      let placedZ = 0;
      let validPlacement = false;

      for (let sh = 0; sh < candidateShifts.length; sh++) {
        const margin = bestSeg.len > 4.4 ? 1.8 : 0.2;
        const along = THREE.MathUtils.clamp(
          bestAlong + candidateShifts[sh],
          margin,
          Math.max(margin, bestSeg.len - margin)
        );
        const cx = bestSeg.ax + bestSeg.tx * along;
        const cz = bestSeg.az + bestSeg.tz * along;

        let px = cx + nx * (bestSeg.halfW + 1.40);
        let pz = cz + nz * (bestSeg.halfW + 1.40);

        // Keep glass back wall clear of building facades without pushing shelter onto the asphalt
        const bld = collider.resolveCircle(px, pz, 0.72);
        if (bld.hit) {
          px = bld.x;
          pz = bld.z;
        }
        const latDist = (px - cx) * nx + (pz - cz) * nz;
        if (latDist < bestSeg.halfW + 0.90) continue;

        // Ensure entire 3.6m shelter + yellow totem footprint clears all intersecting roadways
        if (
          !distToAnyRoadClear(px, pz) ||
          !distToAnyRoadClear(px - ux * 1.65, pz - uz * 1.65) ||
          !distToAnyRoadClear(px + ux * 2.05, pz + uz * 2.05)
        ) {
          continue;
        }

        placedX = px;
        placedZ = pz;
        validPlacement = true;
        break;
      }

      if (!validPlacement) continue;

      // Deduplicate paired OSM stop_position / platform nodes on the same sidewalk
      if (
        alignedStops.some(
          (ex) => (ex.x - placedX) ** 2 + (ex.z - placedZ) ** 2 < 8.0 * 8.0
        )
      ) {
        continue;
      }

      const py = elevation.getHeight(placedX, placedZ) + 0.64;
      if (py < 0.7) continue;
      alignedStops.push({ x: placedX, y: py, z: placedZ, rotY });
    }

    if (alignedStops.length > 0) {
      // 1. Metallic shelter structure (4 corner columns, 2 rear mullions, cantilevered roof & passenger bench facing road +Z)
      const frameBuf = makeBuf();
      addBoxToBuf(frameBuf, -1.60, 1.15, -0.62, 0.085, 2.78, 0.085);
      addBoxToBuf(frameBuf, 1.60, 1.15, -0.62, 0.085, 2.78, 0.085);
      addBoxToBuf(frameBuf, -1.60, 1.15, 0.46, 0.08, 2.78, 0.08);
      addBoxToBuf(frameBuf, 1.60, 1.15, 0.46, 0.08, 2.78, 0.08);
      addBoxToBuf(frameBuf, -0.53, 1.32, -0.62, 0.05, 2.40, 0.06);
      addBoxToBuf(frameBuf, 0.53, 1.32, -0.62, 0.05, 2.40, 0.06);
      addBoxToBuf(frameBuf, 0, 0.16, -0.62, 3.22, 0.045, 0.055);
      addBoxToBuf(frameBuf, -1.60, 0.16, -0.08, 0.055, 0.045, 1.08);
      addBoxToBuf(frameBuf, 1.60, 0.16, -0.08, 0.055, 0.045, 1.08);
      // Cantilevered protective roof projecting forward (+Z) over waiting passengers
      addBoxToBuf(frameBuf, 0, 2.54, 0.08, 3.46, 0.09, 1.54);
      addBoxToBuf(frameBuf, 0, 2.61, 0.07, 3.30, 0.05, 1.36);
      // Interior passenger bench along rear wall facing the street (+Z)
      addBoxToBuf(frameBuf, 0, 0.48, -0.36, 2.06, 0.06, 0.38);
      addBoxToBuf(frameBuf, -0.76, 0.22, -0.40, 0.07, 0.50, 0.30);
      addBoxToBuf(frameBuf, 0.76, 0.22, -0.40, 0.07, 0.50, 0.30);
      const frameGeo = bufToGeo(frameBuf);

      // 2. Tempered glass enclosure: 3 rear glass panes + 2 side windscreen glass panes + etched safety band
      const glassBuf = makeBuf();
      addBoxToBuf(glassBuf, -1.065, 1.33, -0.62, 0.99, 2.28, 0.025);
      addBoxToBuf(glassBuf, 0, 1.33, -0.62, 0.99, 2.28, 0.025);
      addBoxToBuf(glassBuf, 1.065, 1.33, -0.62, 0.99, 2.28, 0.025);
      addBoxToBuf(glassBuf, -1.60, 1.33, -0.08, 0.025, 2.28, 1.00);
      addBoxToBuf(glassBuf, 1.60, 1.33, -0.08, 0.025, 2.28, 1.00);
      // Subtle safety visibility strips across the glass panes
      addBoxToBuf(glassBuf, 0, 1.05, -0.62, 3.12, 0.06, 0.032);
      addBoxToBuf(glassBuf, -1.60, 1.05, -0.08, 0.032, 0.06, 1.00);
      addBoxToBuf(glassBuf, 1.60, 1.05, -0.08, 0.032, 0.06, 1.00);
      const glassGeo = bufToGeo(glassBuf);

      // 3. Yellow Badalona TUSGSAL / AMB bus stop monolith on the upstream curb end (+X)
      const totemBuf = makeBuf();
      addBoxToBuf(totemBuf, 2.04, 1.22, 0.34, 0.34, 2.74, 0.13);
      const totemGeo = bufToGeo(totemBuf);

      const frames = new THREE.InstancedMesh(frameGeo, mats.busFrame, alignedStops.length);
      const glasses = new THREE.InstancedMesh(glassGeo, mats.busGlass, alignedStops.length);
      const totems = new THREE.InstancedMesh(totemGeo, mats.busTotem, alignedStops.length);
      frames.castShadow = true;
      totems.castShadow = true;
      glasses.renderOrder = 2;

      for (let i = 0; i < alignedStops.length; i++) {
        const st = alignedStops[i];
        dummy.position.set(st.x, st.y, st.z);
        dummy.rotation.set(0, st.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        frames.setMatrixAt(i, dummy.matrix);
        glasses.setMatrixAt(i, dummy.matrix);
        totems.setMatrixAt(i, dummy.matrix);

        dynamicBusStops.push({
          frameMesh: frames,
          glassMesh: glasses,
          totemMesh: totems,
          index: i,
          x: st.x,
          y: st.y,
          z: st.z,
          baseRotY: st.rotY,
          vx: 0,
          vy: 0,
          vz: 0,
          rotX: 0,
          rotY: st.rotY,
          rotZ: 0,
          angX: 0,
          angY: 0,
          angZ: 0,
          glassBroken: false,
          collapsed: false,
          awake: false,
          hitCooldown: 0,
        });
      }
      frames.instanceMatrix.needsUpdate = true;
      glasses.instanceMatrix.needsUpdate = true;
      totems.instanceMatrix.needsUpdate = true;
      group.add(frames, totems, glasses);
    }
  }

  // 3. Glowing green Catalan Pharmacy Crosses (+)
  const pharmacies = data.venues.filter((v) => v.k === 'pharmacy');
  if (pharmacies.length > 0) {
    const vBar = new THREE.BoxGeometry(0.24, 0.92, 0.12);
    const hBar = new THREE.BoxGeometry(0.92, 0.24, 0.12);
    const vInst = new THREE.InstancedMesh(vBar, mats.pharmacyCross, pharmacies.length);
    const hInst = new THREE.InstancedMesh(hBar, mats.pharmacyCross, pharmacies.length);
    for (let i = 0; i < pharmacies.length; i++) {
      const p = pharmacies[i];
      dummy.position.set(p.x, elevation.getHeight(p.x, p.z) + 4.3, p.z);
      dummy.rotation.set(0, (i * 0.8) % Math.PI, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      vInst.setMatrixAt(i, dummy.matrix);
      hInst.setMatrixAt(i, dummy.matrix);
    }
    vInst.instanceMatrix.needsUpdate = true;
    hInst.instanceMatrix.needsUpdate = true;
    group.add(vInst, hInst);
  }

  // 4. Curved-arm urban streetlamps on primary/secondary roads (up to 45 per chunk)
  const lampPos: [number, number, number, number][] = [];
  for (const r of drivableRoads) {
    if (r.t !== 'primary' && r.t !== 'secondary') continue;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i];
      const [bx, bz] = r.p[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 22) continue;
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      const mx = (ax + bx) * 0.5 + nx * 5.2;
      const mz = (az + bz) * 0.5 + nz * 5.2;
      const my = elevation.getHeight(mx, mz);
      if (my > 0.2) lampPos.push([mx, my, mz, Math.atan2(-nx, -nz)]);
      if (lampPos.length >= 45) break;
    }
    if (lampPos.length >= 45) break;
  }
  if (lampPos.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.12, 6.8, 6);
    poleGeo.translate(0, 3.4, 0);
    const armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.55);
    armGeo.translate(0, 6.72, -0.75);
    const bulbGeo = new THREE.BoxGeometry(0.28, 0.12, 0.55);
    bulbGeo.translate(0, 6.66, -1.42);
    const poles = new THREE.InstancedMesh(poleGeo, mats.lampPole, lampPos.length);
    const arms = new THREE.InstancedMesh(armGeo, mats.lampPole, lampPos.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, mats.lampBulb, lampPos.length);
    for (let i = 0; i < lampPos.length; i++) {
      const [lx, ly, lz, lrot] = lampPos[i];
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(0, lrot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      arms.setMatrixAt(i, dummy.matrix);
      bulbs.setMatrixAt(i, dummy.matrix);

      dynamicPoles.push({
        meshes: [poles, arms, bulbs],
        index: i,
        x: lx,
        y: ly,
        z: lz,
        baseRotY: lrot,
        radius: 0.22,
        massFactor: 0.65,
        fallDirX: 0,
        fallDirZ: 1,
        fallAngle: 0,
        fallVel: 0,
        bounces: 0,
        knocked: false,
        awake: false,
      });
    }
    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    group.add(poles, arms, bulbs);
  }

  // 4b. Catalan Café Terraces (parasols + tables) at real cafes/bars/restaurants!
  const cafes = data.venues.filter((v) => v.k === 'cafe' || v.k === 'bar' || v.k === 'restaurant').slice(0, 16);
  if (cafes.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.35, 5);
    poleGeo.translate(0, 1.18, 0);
    const topGeo = new THREE.ConeGeometry(1.35, 0.42, 6);
    topGeo.translate(0, 2.38, 0);
    const poles = new THREE.InstancedMesh(poleGeo, mats.benchIron, cafes.length);
    const creamCount = Math.ceil(cafes.length / 2);
    const terraCount = cafes.length - creamCount;
    const creams = new THREE.InstancedMesh(topGeo, mats.umbrellaCream, creamCount);
    const terras = terraCount > 0 ? new THREE.InstancedMesh(topGeo, mats.umbrellaTerracotta, terraCount) : null;
    let ci = 0, ti = 0;
    for (let i = 0; i < cafes.length; i++) {
      const c = cafes[i];
      dummy.position.set(c.x, elevation.getHeight(c.x, c.z) + 0.48, c.z);
      dummy.rotation.set(0, i * 0.6, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      if (i % 2 === 0) creams.setMatrixAt(ci++, dummy.matrix);
      else if (terras) terras.setMatrixAt(ti++, dummy.matrix);
    }
    poles.instanceMatrix.needsUpdate = true;
    creams.instanceMatrix.needsUpdate = true;
    group.add(poles, creams);
    if (terras) {
      terras.instanceMatrix.needsUpdate = true;
      group.add(terras);
    }
  }

  // 5. Authentic Badalona Blue-and-White Enamel Street Plaques mounted directly on CORNER BUILDING FACADES!
  // Dual shifted 6m intersection hashing so NO crossing on a grid boundary is ever missed!
  const cellRoads = new Map<string, { x: number; z: number; streets: Map<string, { dx: number; dz: number }> }>();
  const addNodeToCell = (key: string, x: number, z: number, name: string, dx: number, dz: number) => {
    let cell = cellRoads.get(key);
    if (!cell) {
      cell = { x, z, streets: new Map() };
      cellRoads.set(key, cell);
    }
    if (!cell.streets.has(name)) {
      cell.streets.set(name, { dx, dz });
    }
  };
  for (const r of data.roads) {
    if (!r.n || r.tu || r.p.length < 2) continue;
    if (
      r.t !== 'primary' &&
      r.t !== 'secondary' &&
      r.t !== 'tertiary' &&
      r.t !== 'residential' &&
      r.t !== 'unclassified' &&
      r.t !== 'living_street' &&
      r.t !== 'pedestrian'
    ) {
      continue;
    }
    for (let i = 0; i < r.p.length; i++) {
      const [x, z] = r.p[i];
      const j = i < r.p.length - 1 ? i + 1 : i - 1;
      const [nx, nz] = r.p[j];
      const segLen = Math.hypot(nx - x, nz - z);
      if (segLen < 0.2) continue;
      const udx = (nx - x) / segLen;
      const udz = (nz - z) / segLen;
      addNodeToCell(`a_${Math.round(x / 6)}_${Math.round(z / 6)}`, x, z, r.n, udx, udz);
      addNodeToCell(`b_${Math.round((x + 3) / 6)}_${Math.round((z + 3) / 6)}`, x, z, r.n, udx, udz);
    }
  }

  // Build a fast spatial hash of tall-enough building corners (24m cells) to snap plaques onto real corner facades!
  interface CornerWallCandidate {
    vx: number;
    vz: number;
    aDirX: number;
    aDirZ: number;
    aLen: number;
    aNormX: number;
    aNormZ: number;
    bDirX: number;
    bDirZ: number;
    bLen: number;
    bNormX: number;
    bNormZ: number;
  }
  const cornerGrid = new Map<string, CornerWallCandidate[]>();
  for (const b of data.buildings) {
    if (b.h < 4.2 || !b.p || b.p.length < 3) continue;
    const pts = b.p;
    const nPts = pts.length;
    let area2 = 0;
    for (let i = 0; i < nPts; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[(i + 1) % nPts];
      area2 += x0 * z1 - x1 * z0;
    }
    const outSign = area2 >= 0 ? 1 : -1;

    for (let i = 0; i < nPts; i++) {
      const [px, pz] = pts[(i - 1 + nPts) % nPts];
      const [vx, vz] = pts[i];
      const [nx, nz] = pts[(i + 1) % nPts];

      const e1x = vx - px, e1z = vz - pz;
      const len1 = Math.hypot(e1x, e1z);
      const e2x = nx - vx, e2z = nz - vz;
      const len2 = Math.hypot(e2x, e2z);
      if (len1 < 2.0 || len2 < 2.0) continue;

      const dotDir = (e1x * e2x + e1z * e2z) / (len1 * len2);
      if (Math.abs(dotDir) > 0.85) continue;

      const n1x = (e1z / len1) * outSign;
      const n1z = (-e1x / len1) * outSign;
      const n2x = (e2z / len2) * outSign;
      const n2z = (-e2x / len2) * outSign;

      const cand: CornerWallCandidate = {
        vx,
        vz,
        aDirX: -e1x / len1,
        aDirZ: -e1z / len1,
        aLen: len1,
        aNormX: n1x,
        aNormZ: n1z,
        bDirX: e2x / len2,
        bDirZ: e2z / len2,
        bLen: len2,
        bNormX: n2x,
        bNormZ: n2z,
      };
      const gx = Math.floor(vx / 24);
      const gz = Math.floor(vz / 24);
      const gKey = `${gx}_${gz}`;
      let list = cornerGrid.get(gKey);
      if (!list) {
        list = [];
        cornerGrid.set(gKey, list);
      }
      list.push(cand);
    }
  }

  // Single 1024x1024 shared Texture Atlas (4 cols x 16 rows = 64 unique street names) + 1 merged mesh!
  // Replaces up to 440 individual 6-material BoxGeometry meshes (~1,000 draw calls) with ONE draw call per chunk!
  const placedCorners: [number, number][] = [];
  const ATLAS_COLS = 4;
  const ATLAS_ROWS = 16;
  const SLOT_W = 256;
  const SLOT_H = 64;
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = ATLAS_COLS * SLOT_W;
  atlasCanvas.height = ATLAS_ROWS * SLOT_H;
  const atlasCtx = atlasCanvas.getContext('2d')!;
  const plaqueSlotMap = new Map<string, number>();
  const plaqueBuf = makeBuf();

  const getPlaqueSlot = (name: string): number => {
    const existing = plaqueSlotMap.get(name);
    if (existing !== undefined) return existing;
    const slot = plaqueSlotMap.size;
    if (slot >= ATLAS_COLS * ATLAS_ROWS) return slot % (ATLAS_COLS * ATLAS_ROWS);
    plaqueSlotMap.set(name, slot);

    const col = slot % ATLAS_COLS;
    const row = Math.floor(slot / ATLAS_COLS);
    const ox = col * SLOT_W;
    const oy = row * SLOT_H;

    atlasCtx.fillStyle = '#0d3b8e';
    atlasCtx.fillRect(ox, oy, SLOT_W, SLOT_H);
    atlasCtx.strokeStyle = '#f8fafc';
    atlasCtx.lineWidth = 4;
    atlasCtx.strokeRect(ox + 4, oy + 4, SLOT_W - 8, SLOT_H - 8);
    atlasCtx.fillStyle = '#ffffff';
    atlasCtx.textAlign = 'center';
    atlasCtx.textBaseline = 'middle';
    const label = name.toUpperCase();
    atlasCtx.font = label.length > 18 ? 'bold 17px system-ui, sans-serif' : 'bold 21px system-ui, sans-serif';
    atlasCtx.fillText(label.slice(0, 26), ox + SLOT_W * 0.5, oy + SLOT_H * 0.52);
    return slot;
  };

  const emitPlaqueQuad = (px: number, py: number, pz: number, nx: number, nz: number, name: string) => {
    const slot = getPlaqueSlot(name);
    const col = slot % ATLAS_COLS;
    const row = Math.floor(slot / ATLAS_COLS);
    const u0 = col / ATLAS_COLS;
    const u1 = (col + 1) / ATLAS_COLS;
    // Canvas Y=0 is top, WebGL flipY=true maps v=1 to top
    const v1 = 1 - row / ATLAS_ROWS;
    const v0 = 1 - (row + 1) / ATLAS_ROWS;

    // Right tangent along wall facing (nx, nz): right = (nz, -nx)
    const rx = nz * 0.48;
    const rz = -nx * 0.48;
    const hh = 0.175;
    pushQuad(
      plaqueBuf,
      px - rx, py - hh, pz - rz,
      px + rx, py - hh, pz + rz,
      px + rx, py + hh, pz + rz,
      px - rx, py + hh, pz - rz,
      nx, 0, nz,
      u0, v0, u1, v1
    );
  };

  const mountCornerPlaques = (
    corner: CornerWallCandidate,
    nameA: string,
    dirA: { dx: number; dz: number },
    nameB: string,
    dirB: { dx: number; dz: number }
  ) => {
    const groundY = elevation.getHeight(corner.vx, corner.vz) + 0.50;
    if (groundY < 0.6) return false;
    placedCorners.push([corner.vx, corner.vz]);

    const alignWall1ToA = Math.abs(corner.aDirX * dirA.dx + corner.aDirZ * dirA.dz);
    const alignWall1ToB = Math.abs(corner.aDirX * dirB.dx + corner.aDirZ * dirB.dz);
    const wall1Name = alignWall1ToA >= alignWall1ToB ? nameA : nameB;
    const wall2Name = alignWall1ToA >= alignWall1ToB ? nameB : nameA;

    const inset1 = Math.min(0.82, corner.aLen * 0.36);
    const p1x = corner.vx + corner.aDirX * inset1 + corner.aNormX * 0.08;
    const p1z = corner.vz + corner.aDirZ * inset1 + corner.aNormZ * 0.08;
    emitPlaqueQuad(p1x, groundY + 3.35, p1z, corner.aNormX, corner.aNormZ, wall1Name);

    const inset2 = Math.min(0.82, corner.bLen * 0.36);
    const p2x = corner.vx + corner.bDirX * inset2 + corner.bNormX * 0.08;
    const p2z = corner.vz + corner.bDirZ * inset2 + corner.bNormZ * 0.08;
    emitPlaqueQuad(p2x, groundY + 3.35, p2z, corner.bNormX, corner.bNormZ, wall2Name);
    return true;
  };

  let mountedCorners = 0;
  for (const cell of cellRoads.values()) {
    if (cell.streets.size < 2 || mountedCorners >= 220) continue;
    const entries = Array.from(cell.streets.entries()).slice(0, 2);
    const [nameA, dirA] = entries[0];
    const [nameB, dirB] = entries[1];

    // Gather up to 2 opposite corner buildings facing this intersection (within 3m..24m)
    const cxGrid = Math.floor(cell.x / 24);
    const czGrid = Math.floor(cell.z / 24);
    const candidates: { c: CornerWallCandidate; dSq: number }[] = [];

    for (let gx = cxGrid - 1; gx <= cxGrid + 1; gx++) {
      for (let gz = czGrid - 1; gz <= czGrid + 1; gz++) {
        const list = cornerGrid.get(`${gx}_${gz}`);
        if (!list) continue;
        for (const c of list) {
          const dx = cell.x - c.vx;
          const dz = cell.z - c.vz;
          const dSq = dx * dx + dz * dz;
          if (dSq < 3.0 * 3.0 || dSq >= 24 * 24) continue;
          const invD = 1 / Math.sqrt(dSq);
          const toIx = dx * invD, toIz = dz * invD;
          const faceScoreA = c.aNormX * toIx + c.aNormZ * toIz;
          const faceScoreB = c.bNormX * toIx + c.bNormZ * toIz;
          if (faceScoreA < 0.05 && faceScoreB < 0.05) continue;
          candidates.push({ c, dSq });
        }
      }
    }

    if (candidates.length === 0) continue;
    candidates.sort((a, b) => a.dSq - b.dSq);

    // Mount on closest corner + a second opposite corner across the intersection (>= 7m apart)
    let addedHere = 0;
    let firstCorner: CornerWallCandidate | null = null;
    for (const { c } of candidates) {
      if (addedHere >= 2 || mountedCorners >= 220) break;
      if (firstCorner) {
        const oppDistSq = (c.vx - firstCorner.vx) ** 2 + (c.vz - firstCorner.vz) ** 2;
        if (oppDistSq < 7 * 7) continue;
      }
      if (placedCorners.some(([px, pz]) => (px - c.vx) ** 2 + (pz - c.vz) ** 2 < 14 * 14)) {
        continue;
      }
      if (mountCornerPlaques(c, nameA, dirA, nameB, dirB)) {
        if (!firstCorner) firstCorner = c;
        addedHere++;
        mountedCorners++;
      }
    }
  }

  if (plaqueBuf.pos.length > 0) {
    const atlasTex = new THREE.CanvasTexture(atlasCanvas);
    atlasTex.colorSpace = THREE.SRGBColorSpace;
    ownTextures.push(atlasTex);
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: atlasTex,
      roughness: 0.28,
      metalness: 0.12,
    });
    ownMaterials.push(plaqueMat);
    const plaqueMesh = new THREE.Mesh(bufToGeo(plaqueBuf), plaqueMat);
    group.add(plaqueMesh);
  }

  const placedVenues: [number, number][] = [];
  for (const v of data.venues) {
    if (placedVenues.length >= 8) break;
    if (placedVenues.some(([px, pz]) => (px - v.x) ** 2 + (pz - v.z) ** 2 < 85 * 85)) continue;
    placedVenues.push([v.x, v.z]);
    const tex = makeSignTexture(v.n, v.k.toUpperCase(), '#1e293b', '#ffffff', '#f59e0b');
    ownTextures.push(tex);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sp.position.set(v.x, elevation.getHeight(v.x, v.z) + 4.9, v.z);
    sp.scale.set(4.5, 1.25, 1);
    group.add(sp);
  }

  return { dynamicBusStops, dynamicPoles };
}
