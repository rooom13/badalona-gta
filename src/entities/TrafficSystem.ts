import * as THREE from 'three';
import type { OSMRoad } from '../types';
import { ElevationService } from '../world/ElevationService';

interface TrafficCar {
  mesh: THREE.Group;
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

/**
 * Autonomous AI traffic flowing along real Badalona primary/secondary/tertiary streets.
 */
export class TrafficSystem {
  public readonly group = new THREE.Group();
  public readonly cars: TrafficCar[] = [];

  constructor(drivableRoads: OSMRoad[], elevation: ElevationService, count = 26) {
    // Pick major roads with at least 3 nodes for clean driving loops
    const candidates = drivableRoads.filter(
      (r) =>
        (r.t === 'primary' || r.t === 'secondary' || r.t === 'tertiary') &&
        r.p.length >= 3
    );
    if (candidates.length === 0) return;

    const bodyGeo = new THREE.BoxGeometry(1.78, 0.56, 4.1);
    const cabinGeo = new THREE.BoxGeometry(1.5, 0.5, 2.05);
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10);
    wheelGeo.rotateZ(Math.PI / 2);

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

    for (let i = 0; i < count; i++) {
      const road = candidates[(i * 7) % candidates.length];
      const isTaxi = i % 5 === 0;
      const color = isTaxi ? '#111827' : TRAFFIC_COLORS[i % TRAFFIC_COLORS.length];

      const carGroup = new THREE.Group();
      const paintMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.35,
        metalness: 0.45,
      });

      const body = new THREE.Mesh(bodyGeo, paintMat);
      body.position.y = 0.58;
      body.castShadow = true;
      carGroup.add(body);

      if (isTaxi) {
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(1.81, 0.54, 1.85),
          new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 })
        );
        stripe.position.y = 0.58;
        carGroup.add(stripe);
      }

      const cabin = new THREE.Mesh(cabinGeo, glassMat);
      cabin.position.set(0, 1.05, 0.1);
      carGroup.add(cabin);

      for (const [wx, wz] of [
        [-0.86, -1.25],
        [0.86, -1.25],
        [-0.86, 1.25],
        [0.86, 1.25],
      ]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(wx, 0.32, wz);
        carGroup.add(w);
      }

      for (const sx of [-0.58, 0.58]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), hlMat);
        hl.position.set(sx, 0.65, -2.06);
        carGroup.add(hl);
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.06), blMat);
        bl.position.set(sx, 0.65, 2.06);
        carGroup.add(bl);
      }

      this.group.add(carGroup);
      const segIdx = i % (road.p.length - 1);
      const car: TrafficCar = {
        mesh: carGroup,
        road,
        segIdx,
        t: (i * 0.27) % 1,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 7.5 + (i % 5) * 1.6, // ~27 - 50 km/h authentic urban traffic
        position: new THREE.Vector3(),
        heading: 0,
      };
      this.updateCarPose(car, elevation);
      this.cars.push(car);
    }
  }

  public update(dt: number, elevation: ElevationService, playerPos: THREE.Vector3) {
    const clampedDt = Math.min(dt, 0.05);

    for (const car of this.cars) {
      // Yield/brake smoothly if right next to the player or player's vehicle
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
  }

  private updateCarPose(car: TrafficCar, elevation: ElevationService) {
    const pts = car.road.p;
    const a = pts[car.segIdx];
    const b = pts[car.segIdx + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.max(0.1, Math.hypot(dx, dz));

    // Offset to the right-hand driving lane (Spain drives on the right!)
    const fdx = (dx / len) * car.dir;
    const fdz = (dz / len) * car.dir;
    const rightX = -fdz;
    const rightZ = fdx;

    const x = a[0] + dx * car.t + rightX * 1.9;
    const z = a[1] + dz * car.t + rightZ * 1.9;
    const y = elevation.getHeight(x, z) + 0.50;

    car.position.set(x, y, z);
    car.heading = Math.atan2(-fdx, -fdz);
    car.mesh.position.copy(car.position);
    car.mesh.rotation.y = car.heading;
  }
}
