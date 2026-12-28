import * as THREE from 'three';
import type { OSMRoad } from '../types';
import { ElevationService } from '../world/ElevationService';

interface TrafficCar {
  index: number;
  road: OSMRoad;
  segIdx: number;
  t: number;
  dir: 1 | -1;
  speed: number;
  position: THREE.Vector3;
  heading: number;
}

const TRAFFIC_COLORS = [
  '#f8fafc',
  '#94a3b8',
  '#1e293b',
  '#b91c1c',
  '#1d4ed8',
  '#047857',
  '#f59e0b',
  '#374151',
];

function mergeNonIndexedGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIdx = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIdx) totalVerts += g.getAttribute('position').count;
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of nonIdx) {
    const p = g.getAttribute('position').array as Float32Array;
    const n = g.getAttribute('normal').array as Float32Array;
    pos.set(p, offset);
    norm.set(n, offset);
    offset += p.length;
  }
  for (let i = 0; i < geos.length; i++) {
    if (nonIdx[i] !== geos[i]) nonIdx[i].dispose();
    geos[i].dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  return out;
}

/**
 * Autonomous AI traffic flowing along real Badalona primary/secondary/tertiary streets.
 * Fully GPU-instanced into 5 InstancedMeshes (5 draw calls total instead of ~260!).
 */
export class TrafficSystem {
  public readonly group = new THREE.Group();
  public readonly cars: TrafficCar[] = [];

  private bodyInst: THREE.InstancedMesh | null = null;
  private cabinInst: THREE.InstancedMesh | null = null;
  private wheelsInst: THREE.InstancedMesh | null = null;
  private hlInst: THREE.InstancedMesh | null = null;
  private tlInst: THREE.InstancedMesh | null = null;
  private dummy = new THREE.Object3D();

  constructor(drivableRoads: OSMRoad[], elevation: ElevationService, count = 26) {
    const candidates = drivableRoads.filter(
      (r) =>
        (r.t === 'primary' || r.t === 'secondary' || r.t === 'tertiary') &&
        r.p.length >= 3
    );
    if (candidates.length === 0) return;

    const bodyGeo = new THREE.BoxGeometry(1.78, 0.56, 4.1);
    bodyGeo.translate(0, 0.58, 0);

    const cabinGeo = new THREE.BoxGeometry(1.5, 0.5, 2.05);
    cabinGeo.translate(0, 1.05, 0.1);

    const wheelGeos: THREE.BufferGeometry[] = [];
    for (const [wx, wz] of [
      [-0.86, -1.25],
      [0.86, -1.25],
      [-0.86, 1.25],
      [0.86, 1.25],
    ]) {
      const wg = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 8);
      wg.rotateZ(Math.PI / 2);
      wg.translate(wx, 0.32, wz);
      wheelGeos.push(wg);
    }
    const wheelsGeo = mergeNonIndexedGeos(wheelGeos);

    const hlGeos: THREE.BufferGeometry[] = [];
    const tlGeos: THREE.BufferGeometry[] = [];
    for (const sx of [-0.58, 0.58]) {
      const hg = new THREE.BoxGeometry(0.32, 0.12, 0.06);
      hg.translate(sx, 0.65, -2.06);
      hlGeos.push(hg);
      const tg = new THREE.BoxGeometry(0.34, 0.12, 0.06);
      tg.translate(sx, 0.65, 2.06);
      tlGeos.push(tg);
    }
    const hlGeo = mergeNonIndexedGeos(hlGeos);
    const tlGeo = mergeNonIndexedGeos(tlGeos);

    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#111c2b',
      roughness: 0.15,
      metalness: 0.7,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111317', roughness: 0.9 });
    const hlMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: new THREE.Color('#fef3c7'),
      emissiveIntensity: 0.8,
    });
    const blMat = new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      emissive: new THREE.Color('#ef4444'),
      emissiveIntensity: 0.7,
    });

    this.bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
    this.bodyInst.castShadow = true;
    this.bodyInst.frustumCulled = false;
    this.cabinInst = new THREE.InstancedMesh(cabinGeo, glassMat, count);
    this.cabinInst.frustumCulled = false;
    this.wheelsInst = new THREE.InstancedMesh(wheelsGeo, tireMat, count);
    this.wheelsInst.frustumCulled = false;
    this.hlInst = new THREE.InstancedMesh(hlGeo, hlMat, count);
    this.hlInst.frustumCulled = false;
    this.tlInst = new THREE.InstancedMesh(tlGeo, blMat, count);
    this.tlInst.frustumCulled = false;

    const tmpColor = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const road = candidates[(i * 7) % candidates.length];
      const isTaxi = i % 5 === 0;
      const color = isTaxi ? '#eab308' : TRAFFIC_COLORS[i % TRAFFIC_COLORS.length];
      this.bodyInst.setColorAt(i, tmpColor.set(color));

      const segIdx = i % (road.p.length - 1);
      const car: TrafficCar = {
        index: i,
        road,
        segIdx,
        t: (i * 0.27) % 1,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 7.5 + (i % 5) * 1.6,
        position: new THREE.Vector3(),
        heading: 0,
      };
      this.updateCarPose(car, elevation);
      this.cars.push(car);
    }

    if (this.bodyInst.instanceColor) this.bodyInst.instanceColor.needsUpdate = true;
    this.syncInstanceMatrices();
    this.group.add(this.bodyInst, this.cabinInst, this.wheelsInst, this.hlInst, this.tlInst);
  }

  private syncInstanceMatrices() {
    if (!this.bodyInst || !this.cabinInst || !this.wheelsInst || !this.hlInst || !this.tlInst) return;
    this.bodyInst.instanceMatrix.needsUpdate = true;
    this.cabinInst.instanceMatrix.needsUpdate = true;
    this.wheelsInst.instanceMatrix.needsUpdate = true;
    this.hlInst.instanceMatrix.needsUpdate = true;
    this.tlInst.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number, elevation: ElevationService, playerPos: THREE.Vector3) {
    if (this.cars.length === 0) return;
    const clampedDt = Math.min(dt, 0.05);

    for (const car of this.cars) {
      const distToPlayerSq =
        (car.position.x - playerPos.x) ** 2 + (car.position.z - playerPos.z) ** 2;
      const effSpeed = distToPlayerSq < 110 ? 0 : car.speed;

      const pts = car.road.p;
      const a = pts[car.segIdx];
      const b = pts[car.segIdx + 1];
      const segLen = Math.max(0.5, Math.hypot(b[0] - a[0], b[1] - a[1]));

      car.t += ((effSpeed * clampedDt) / segLen) * car.dir;

      if (car.t >= 1) {
        if (car.segIdx < pts.length - 2) {
          car.segIdx++;
          car.t = 0;
        } else {
          car.dir = -1;
          car.t = 1;
        }
      } else if (car.t <= 0) {
        if (car.segIdx > 0) {
          car.segIdx--;
          car.t = 1;
        } else {
          car.dir = 1;
          car.t = 0;
        }
      }

      this.updateCarPose(car, elevation);
    }

    this.syncInstanceMatrices();
  }

  private updateCarPose(car: TrafficCar, elevation: ElevationService) {
    const pts = car.road.p;
    const a = pts[car.segIdx];
    const b = pts[car.segIdx + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.max(0.1, Math.hypot(dx, dz));

    const fdx = (dx / len) * car.dir;
    const fdz = (dz / len) * car.dir;
    const rightX = -fdz;
    const rightZ = fdx;

    const x = a[0] + dx * car.t + rightX * 1.9;
    const z = a[1] + dz * car.t + rightZ * 1.9;
    const y = elevation.getHeight(x, z) + 0.50;

    car.position.set(x, y, z);
    car.heading = Math.atan2(-fdx, -fdz);

    if (this.bodyInst && this.cabinInst && this.wheelsInst && this.hlInst && this.tlInst) {
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(0, car.heading, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.bodyInst.setMatrixAt(car.index, this.dummy.matrix);
      this.cabinInst.setMatrixAt(car.index, this.dummy.matrix);
      this.wheelsInst.setMatrixAt(car.index, this.dummy.matrix);
      this.hlInst.setMatrixAt(car.index, this.dummy.matrix);
      this.tlInst.setMatrixAt(car.index, this.dummy.matrix);
    }
  }
}
