import * as THREE from 'three';
import type { SharedCityMaterials } from '../SharedMaterials';
import { addBoxToBuf, bufToGeo, makeBuf, type MeshBuf, type StaticParkedCar } from './ChunkMeshUtils';

export interface GantryPlacement {
  x: number;
  y: number;
  z: number;
  heading: number;
  width: number;
  route: 'C31' | 'B20' | 'B10';
  goingNE: boolean;
}

interface ParkedCarTemplates {
  bodyGeo: THREE.BufferGeometry;
  cabGeo: THREE.BufferGeometry;
  wheelsGeo: THREE.BufferGeometry;
  hlGeo: THREE.BufferGeometry;
  tlGeo: THREE.BufferGeometry;
}

let cachedCarTemplates: ParkedCarTemplates | null = null;
let cachedGantryPostGeo: THREE.CylinderGeometry | null = null;

function markShared<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.shared = true;
  return geo;
}

function appendGeo(buf: MeshBuf, geo: THREE.BufferGeometry) {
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
}

function getParkedCarTemplates(): ParkedCarTemplates {
  if (cachedCarTemplates) return cachedCarTemplates;

  // 1. Sculpted Lower Body + Painted Roof + Wing Mirrors (low-poly ~80 tris, 10x faster than beveled extrusions!)
  const bodyBuf = makeBuf();
  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(1.84, 0.21);
  lowerShape.lineTo(1.78, 0.48);
  lowerShape.quadraticCurveTo(1.30, 0.63, 0.68, 0.67);
  lowerShape.lineTo(-0.72, 0.69);
  lowerShape.quadraticCurveTo(-1.35, 0.71, -1.80, 0.66);
  lowerShape.lineTo(-1.84, 0.25);
  lowerShape.closePath();
  const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: 1.46,
    curveSegments: 2,
    bevelEnabled: false,
  });
  lowerGeo.translate(0, 0, -0.73);
  lowerGeo.rotateY(Math.PI / 2);
  lowerGeo.computeVertexNormals();
  appendGeo(bodyBuf, lowerGeo);

  const roofShape = new THREE.Shape();
  roofShape.moveTo(0.18, 1.04);
  roofShape.lineTo(-0.22, 1.09);
  roofShape.lineTo(-0.66, 1.05);
  roofShape.lineTo(-0.68, 1.01);
  roofShape.lineTo(0.16, 1.00);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 1.16,
    curveSegments: 1,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -0.58);
  roofGeo.rotateY(Math.PI / 2);
  roofGeo.computeVertexNormals();
  appendGeo(bodyBuf, roofGeo);

  for (const sx of [-0.78, 0.78]) {
    addBoxToBuf(bodyBuf, sx, 0.74, -0.42, 0.13, 0.06, 0.09);
  }
  const bodyGeo = markShared(bufToGeo(bodyBuf));

  // 2. Exposed Tinted Glass Canopy (windshield, side windows & rear glass!)
  const glassShape = new THREE.Shape();
  glassShape.moveTo(0.66, 0.64);
  glassShape.lineTo(0.16, 1.04);
  glassShape.lineTo(-0.64, 1.04);
  glassShape.lineTo(-1.26, 0.66);
  glassShape.closePath();
  const cabGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: 1.18,
    curveSegments: 1,
    bevelEnabled: false,
  });
  cabGeo.translate(0, 0, -0.59);
  cabGeo.rotateY(Math.PI / 2);
  cabGeo.computeVertexNormals();
  markShared(cabGeo);

  // 3. Dark Trim: 4 Low-Poly 8-seg Tires + Grille/Diffuser
  const wheelCoords: [number, number][] = [
    [-0.69, -1.16],
    [0.69, -1.16],
    [-0.69, 1.14],
    [0.69, 1.14],
  ];
  const trimBuf = makeBuf();
  for (const [wx, wz] of wheelCoords) {
    const tire = new THREE.CylinderGeometry(0.27, 0.27, 0.20, 8);
    tire.rotateZ(Math.PI / 2);
    tire.translate(wx, 0.27, wz);
    appendGeo(trimBuf, tire);
  }
  addBoxToBuf(trimBuf, 0, 0.34, -1.85, 0.86, 0.14, 0.05); // front grille
  addBoxToBuf(trimBuf, 0, 0.26, 1.85, 1.32, 0.12, 0.10); // rear diffuser
  const wheelsGeo = markShared(bufToGeo(trimBuf));

  // 4. Chrome/Silver Details: Low-Poly Alloy Wheel Discs + Headlight Lenses
  const chromeBuf = makeBuf();
  for (const [wx, wz] of wheelCoords) {
    const rimDisc = new THREE.CylinderGeometry(0.16, 0.16, 0.215, 8);
    rimDisc.rotateZ(Math.PI / 2);
    rimDisc.translate(wx, 0.27, wz);
    appendGeo(chromeBuf, rimDisc);
  }
  addBoxToBuf(chromeBuf, -0.50, 0.485, -1.86, 0.28, 0.06, 0.04);
  addBoxToBuf(chromeBuf, 0.50, 0.485, -1.86, 0.28, 0.06, 0.04);
  const hlGeo = markShared(bufToGeo(chromeBuf));

  // 5. Rear Red Taillights
  const tlBuf = makeBuf();
  addBoxToBuf(tlBuf, -0.50, 0.58, 1.86, 0.30, 0.055, 0.045);
  addBoxToBuf(tlBuf, 0.50, 0.58, 1.86, 0.30, 0.055, 0.045);
  const tlGeo = markShared(bufToGeo(tlBuf));

  cachedCarTemplates = { bodyGeo, cabGeo, wheelsGeo, hlGeo, tlGeo };
  return cachedCarTemplates;
}

const PARKED_HEX_COLORS = ['#e2e8f0', '#475569', '#1e293b', '#94a3b8', '#991b1b', '#1d4ed8'];

export function buildParkedCarsAndGantries(
  parkedCars: [number, number, number, number, number][],
  gantryPositions: GantryPlacement[],
  mats: SharedCityMaterials,
  group: THREE.Group
): StaticParkedCar[] {
  const staticParkedCars: StaticParkedCar[] = [];

  if (parkedCars.length > 0) {
    const { bodyGeo, cabGeo, wheelsGeo, hlGeo, tlGeo } = getParkedCarTemplates();

    const cabInst = new THREE.InstancedMesh(cabGeo, mats.parkedCarGlass, parkedCars.length);
    const wheelsInst = new THREE.InstancedMesh(wheelsGeo, mats.bollard, parkedCars.length);
    const hlInst = new THREE.InstancedMesh(hlGeo, mats.rail, parkedCars.length);
    const tlInst = new THREE.InstancedMesh(tlGeo, mats.parkedCarTaillight, parkedCars.length);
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
      inst.castShadow = false;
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
        colorHex: PARKED_HEX_COLORS[bIdx] || '#94a3b8',
        awake: false,
        hitCooldown: 0,
      });
    }
  }

  // Overhead Blue Highway Sign Gantries on C-31 & B-20 (geographically accurate route & direction!)
  if (gantryPositions.length > 0) {
    if (!cachedGantryPostGeo) {
      cachedGantryPostGeo = markShared(new THREE.CylinderGeometry(0.18, 0.22, 6.4, 6));
    }
    const postGeo = cachedGantryPostGeo;
    for (const gp of gantryPositions) {
      const gantry = new THREE.Group();
      gantry.position.set(gp.x, gp.y, gp.z);
      gantry.rotation.y = gp.heading;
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
  }

  return staticParkedCars;
}
