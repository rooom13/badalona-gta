import * as THREE from 'three';
import { makeBrickTexture } from './LandmarkHelpers';

/**
 * Creates a segmental-arch (arc rebaixat) window with brick voussoir header and sill.
 */
function addSegmentalWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  isGround: boolean,
  trimMat: THREE.Material,
  upperPaneMat: THREE.Material,
  groundPaneMat: THREE.Material
): void {
  const wg = new THREE.Group();
  wg.position.set(x, y, z);
  wg.rotation.y = rotY;

  const hw = w * 0.5;
  const archRise = Math.min(w * 0.16, h * 0.35);
  const sideH = Math.max(0.15, h - archRise);

  const paneShape = new THREE.Shape();
  paneShape.moveTo(-hw, 0);
  paneShape.lineTo(hw, 0);
  paneShape.lineTo(hw, sideH);
  paneShape.quadraticCurveTo(0, h + archRise * 0.6, -hw, sideH);
  paneShape.closePath();

  const paneGeo = new THREE.ExtrudeGeometry(paneShape, { depth: 0.08, bevelEnabled: false, curveSegments: 4 });
  paneGeo.translate(0, 0, -0.02);
  const pane = new THREE.Mesh(paneGeo, isGround ? groundPaneMat : upperPaneMat);
  wg.add(pane);

  const archOuter = hw + 0.16;
  const archShape = new THREE.Shape();
  archShape.moveTo(-archOuter, sideH - 0.04);
  archShape.quadraticCurveTo(0, h + archRise * 0.6 + 0.24, archOuter, sideH - 0.04);
  archShape.lineTo(hw, sideH);
  archShape.quadraticCurveTo(0, h + archRise * 0.6, -hw, sideH);
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.12, bevelEnabled: false, curveSegments: 4 });
  const arch = new THREE.Mesh(archGeo, trimMat);
  wg.add(arch);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.11, 0.16), trimMat);
  sill.position.set(0, -0.04, 0.05);
  wg.add(sill);

  parent.add(wg);
}

/**
 * Adds a gable roof, brick gable end triangles, eaves gutters, and raking bargeboards.
 */
function addGableSectionRoof(
  parent: THREE.Group,
  cx: number,
  length: number,
  width: number,
  eavesY: number,
  ridgeY: number,
  brickMat: THREE.Material,
  roofMat: THREE.Material,
  metalMat: THREE.Material
): void {
  const hw = width * 0.5;
  const rise = ridgeY - eavesY;

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-hw, 0);
  gableShape.lineTo(hw, 0);
  gableShape.lineTo(0, rise);
  gableShape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: length, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  gableGeo.translate(cx - length * 0.5, eavesY, 0);
  const gableMesh = new THREE.Mesh(gableGeo, brickMat);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  parent.add(gableMesh);

  const overhangX = 0.25;
  const overhangZ = 0.35;
  const slopeLen = Math.hypot(hw + overhangZ, rise);
  const slopeAngle = Math.atan2(rise, hw);
  const roofThick = 0.18;

  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(length + overhangX * 2, roofThick, slopeLen),
      roofMat
    );
    const midZ = side * (hw * 0.5 + overhangZ * 0.35);
    const midY = eavesY + rise * 0.5 + roofThick * 0.4;
    slab.position.set(cx, midY, midZ);
    slab.rotation.x = side * slopeAngle;
    slab.castShadow = true;
    slab.receiveShadow = true;
    parent.add(slab);

    // Eaves gutter
    const gutter = new THREE.Mesh(new THREE.BoxGeometry(length + overhangX * 2, 0.16, 0.16), metalMat);
    gutter.position.set(cx, eavesY - 0.04, side * (hw + 0.16));
    parent.add(gutter);
  }

  // Raking metal bargeboards at both gable ends
  const bargeSlope = Math.hypot(hw + 0.2, rise);
  for (const endSide of [-1, 1]) {
    const ex = cx + endSide * (length * 0.5 + 0.12);
    for (const side of [-1, 1]) {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, bargeSlope), metalMat);
      barge.position.set(ex, eavesY + rise * 0.5 + 0.04, side * (hw * 0.5 + 0.08));
      barge.rotation.x = side * slopeAngle;
      parent.add(barge);
    }
  }

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(length + overhangX * 2, 0.14, 0.32), metalMat);
  ridge.position.set(cx, ridgeY + 0.08, 0);
  parent.add(ridge);
}

/**
 * Fàbrica CACI de Badalona (1899, Jaume Botey i Garriga)
 * 1:1 metric scale: 69.2 m x 15.9 m, 4-floor wings + 6-level central body.
 * Local +X = NE, -X = SW, +Z = SE (Pg. Marítim), -Z = NW (Av. Eduard Maristany).
 */
export function createCaci(): THREE.Group {
  const g = new THREE.Group();

  const brickTex = makeBrickTexture('#b88864', '#d8cbb8', 10, 5);
  const brickMat = new THREE.MeshStandardMaterial({
    map: brickTex,
    roughness: 0.88,
    metalness: 0.02,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: '#8f5c40',
    roughness: 0.85,
  });

  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#6b5e55',
    roughness: 0.9,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: '#3a3838',
    roughness: 0.82,
    metalness: 0.08,
  });

  const upperPaneMat = new THREE.MeshStandardMaterial({
    color: '#bcc2c7',
    roughness: 0.72,
    metalness: 0.05,
  });

  const groundPaneMat = new THREE.MeshStandardMaterial({
    color: '#1b2025',
    roughness: 0.35,
    metalness: 0.25,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: '#4c5258',
    roughness: 0.45,
    metalness: 0.65,
  });

  const W = 15.9;
  const wingEaves = 12.6;
  const wingRidge = 15.4;
  const centerEaves = 17.6;
  const centerRidge = 20.6;

  const sections = [
    { name: 'sw', x0: -34.6, x1: -6.0, w: W, eaves: wingEaves, ridge: wingRidge, floors: 4, bays: 6 },
    { name: 'center', x0: -6.0, x1: 11.7, w: W + 0.26, eaves: centerEaves, ridge: centerRidge, floors: 6, bays: 4 },
    { name: 'ne', x0: 11.7, x1: 34.6, w: W, eaves: wingEaves, ridge: wingRidge, floors: 4, bays: 4 },
  ];

  // Floor heights: ground (3.3), 1st (3.0), 2nd (3.0), 3rd (3.0), 4th (2.9), 5th (2.4)
  const floorHeights = [3.3, 3.0, 3.0, 3.0, 2.9, 2.4];

  for (const sec of sections) {
    const len = sec.x1 - sec.x0;
    const cx = (sec.x0 + sec.x1) * 0.5;
    const hw = sec.w * 0.5;

    const body = new THREE.Mesh(new THREE.BoxGeometry(len, sec.eaves, sec.w), brickMat);
    body.position.set(cx, sec.eaves * 0.5, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.55, sec.w + 0.08), plinthMat);
    plinth.position.set(cx, 0.275, 0);
    plinth.receiveShadow = true;
    g.add(plinth);

    addGableSectionRoof(g, cx, len, sec.w, sec.eaves, sec.ridge, brickMat, roofMat, metalMat);

    const bandHeights = [3.25, 6.25, 9.25, sec.eaves - 0.18];
    if (sec.floors === 6) bandHeights.push(12.25, 15.15);
    for (const by of bandHeights) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(len + 0.1, 0.14, sec.w + 0.12), trimMat);
      band.position.set(cx, by, 0);
      g.add(band);
    }

    const bayMargin = 1.6;
    const usableLen = len - bayMargin * 2;
    const step = usableLen / (sec.bays - 1);

    for (let b = 0; b < sec.bays; b++) {
      const bx = sec.x0 + bayMargin + b * step;
      let curY = 0;
      for (let f = 0; f < sec.floors; f++) {
        const fh = floorHeights[f];
        const isGround = f === 0;
        const isTop = f === sec.floors - 1;
        const winW = 2.15;
        const winH = isGround ? 2.0 : isTop ? 1.15 : 1.95;
        const sillY = curY + (isGround ? 0.65 : isTop ? 0.72 : 0.68);

        addSegmentalWindow(g, bx, sillY, -hw, winW, winH, Math.PI, isGround, trimMat, upperPaneMat, groundPaneMat);
        addSegmentalWindow(g, bx, sillY, hw, winW, winH, 0, isGround, trimMat, upperPaneMat, groundPaneMat);

        curY += fh;
      }

      if (b < sec.bays - 1) {
        const vx = bx + step * 0.5;
        const ventFloors = sec.floors === 6 ? [3.85, 6.85, 9.85, 12.85, 15.75] : [3.85, 6.85, 9.85];
        for (const vy of ventFloors) {
          for (const side of [-1, 1]) {
            const vent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.06), metalMat);
            vent.position.set(vx, vy, side * (hw + 0.02));
            g.add(vent);
          }
        }
      }
    }
  }

  // Gable end facades: SW end (x = -34.6) and NE end (x = +34.6), 3 bays x 4 floors
  const endZOffsets = [-4.6, 0, 4.6];
  for (const endSide of [-1, 1]) {
    const ex = endSide * 34.6;
    const rotY = endSide === 1 ? Math.PI / 2 : -Math.PI / 2;

    for (const ez of endZOffsets) {
      let curY = 0;
      for (let f = 0; f < 4; f++) {
        const fh = floorHeights[f];
        const isGround = f === 0;
        const isTop = f === 3;
        const winW = 2.1;
        const winH = isGround ? 2.0 : isTop ? 1.85 : 1.95;
        const sillY = curY + (isGround ? 0.65 : 0.68);
        addSegmentalWindow(g, ex, sillY, ez, winW, winH, rotY, isGround, trimMat, upperPaneMat, groundPaneMat);
        curY += fh;
      }
    }
  }

  // Central body upper gable end windows (above wing roofs)
  addSegmentalWindow(g, -6.0, 16.05, 0, 2.0, 1.35, -Math.PI / 2, false, trimMat, upperPaneMat, groundPaneMat);
  addSegmentalWindow(g, 11.7, 16.05, 0, 2.0, 1.35, Math.PI / 2, false, trimMat, upperPaneMat, groundPaneMat);

  // Steel roof-access cat-ladder on SW gable end of central body
  const ladderX = -6.12;
  const ladderZ = 2.4;
  for (const railOff of [-0.22, 0.22]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 5.2, 0.05), metalMat);
    rail.position.set(ladderX, 17.8, ladderZ + railOff);
    g.add(rail);
  }
  for (let ry = 15.5; ry <= 20.1; ry += 0.45) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.44), metalMat);
    rung.position.set(ladderX, ry, ladderZ);
    g.add(rung);
  }

  return g;
}
