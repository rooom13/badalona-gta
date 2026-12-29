import * as THREE from 'three';
import {
  addArchedWindow,
  makeAshlarTexture,
  makeCanvasTex,
  makeTiledRoofTexture,
} from './LandmarkHelpers';

function makeZorrillaMarqueeTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 112, (ctx, w, h) => {
    ctx.fillStyle = '#1b1d24';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#f8f0dc';
    ctx.font = '700 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TEATRE ZORRILLA', w / 2, h / 2 - 10);
    ctx.fillStyle = '#d4af37';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText('CENTRE D\'ARTS ESCÈNIQUES · 1868', w / 2, h / 2 + 28);
  });
}

function makePosterTexture(accent: string): THREE.CanvasTexture {
  return makeCanvasTex(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#1e1b22';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(10, 12, w - 20, h - 54);
    ctx.fillStyle = '#f5ebd6';
    ctx.fillRect(16, 20, w - 32, 10);
    ctx.fillRect(24, 38, w - 48, 6);
    ctx.fillStyle = '#f5ebd6';
    ctx.fillRect(14, h - 32, w - 28, 8);
    ctx.fillRect(28, h - 18, w - 56, 5);
  });
}

/**
 * 1:1 metric model of Teatre Zorrilla (c/ del Canonge Baranera, 17, Badalona).
 * Local +X aligns along c/ del Canonge Baranera (SW -> NE, ~64 m span);
 * Local +Z faces SE onto c/ del Canonge Baranera (main neoclassical entrance wing).
 */
export function createTeatreZorrilla(): THREE.Group {
  const root = new THREE.Group();

  const stuccoTex = makeAshlarTexture('#e3cfa8', '#cbb58b', 4, 3);
  const stoneTex = makeAshlarTexture('#d2be96', '#b59f78', 2, 2);
  const roofTex = makeTiledRoofTexture();
  const marqueeTex = makeZorrillaMarqueeTexture();
  const posterTexA = makePosterTexture('#9e2a2b');
  const posterTexB = makePosterTexture('#264653');

  const stuccoMat = new THREE.MeshStandardMaterial({
    map: stuccoTex,
    roughness: 0.85,
  });
  const warmOchreMat = new THREE.MeshStandardMaterial({
    color: '#d8bc8a',
    roughness: 0.84,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    roughness: 0.78,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#7a7267',
    roughness: 0.88,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    roughness: 0.86,
  });
  const darkMetalRoofMat = new THREE.MeshStandardMaterial({
    color: '#484d54',
    roughness: 0.6,
    metalness: 0.35,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1b2634',
    roughness: 0.22,
    metalness: 0.55,
  });
  const doorWoodMat = new THREE.MeshStandardMaterial({
    color: '#3f2318',
    roughness: 0.68,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#22262b',
    roughness: 0.48,
    metalness: 0.65,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#c9a348',
    roughness: 0.35,
    metalness: 0.7,
  });
  const marqueeMat = new THREE.MeshStandardMaterial({
    map: marqueeTex,
    emissive: '#3a2c14',
    emissiveIntensity: 0.45,
    roughness: 0.45,
  });
  const posterMatA = new THREE.MeshStandardMaterial({
    map: posterTexA,
    emissive: '#44201a',
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const posterMatB = new THREE.MeshStandardMaterial({
    map: posterTexB,
    emissive: '#182b33',
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    cast = true,
    receive = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    root.add(m);
    return m;
  };

  // ============================================================================
  // 1. NEOCLASSICAL ENTRANCE WING (c/ del Canonge Baranera, 17)
  //    Width: 10.5 m (x = -23.1 .. -12.6, center x = -17.85)
  //    Depth: 13.4 m (z = +1.7 .. +15.1)
  // ============================================================================
  const fx = -17.85;
  const fW = 10.5;
  const fD = 13.4;
  const fZ = 8.4; // center of [1.7 .. 15.1]
  const fFrontZ = 15.1;

  // Main foyer volume (0 .. 9.6 m)
  addBox(fW, 9.6, fD, fx, 4.8, fZ, stuccoMat);
  // Granite plinth base
  addBox(fW + 0.16, 0.75, fD + 0.1, fx, 0.375, fZ, plinthMat);

  // Horizontal stringcourses & main entablature
  addBox(fW + 0.24, 0.28, fD + 0.2, fx, 4.2, fZ, stoneMat);
  addBox(fW + 0.36, 0.55, fD + 0.28, fx, 9.55, fZ, stoneMat);
  addBox(fW + 0.54, 0.26, fD + 0.42, fx, 9.95, fZ, stoneMat);

  // 4 Front Corinthian/classical pilasters
  for (const pxOff of [-4.75, -1.75, 1.75, 4.75]) {
    addBox(0.55, 8.9, 0.28, fx + pxOff, 5.15, fFrontZ + 0.1, stoneMat);
    // Pilaster capital & base
    addBox(0.72, 0.28, 0.36, fx + pxOff, 9.18, fFrontZ + 0.12, stoneMat, false);
    addBox(0.72, 0.32, 0.36, fx + pxOff, 0.9, fFrontZ + 0.12, stoneMat, false);
  }

  // Ground-floor entrance portico: central double doors + flanking ticket/vitrine bays
  addBox(2.9, 3.25, 0.24, fx, 1.625, fFrontZ - 0.04, doorWoodMat, false);
  addBox(2.4, 2.75, 0.16, fx, 1.45, fFrontZ + 0.05, glassMat, false);
  // Vertical door mullion & brass handles
  addBox(0.1, 2.75, 0.2, fx, 1.45, fFrontZ + 0.08, ironMat, false);
  for (const sx of [-0.18, 0.18]) {
    addBox(0.05, 0.48, 0.12, fx + sx, 1.35, fFrontZ + 0.16, goldMat, false);
  }
  // Entrance stone architrave & flanking brass sconces
  addBox(3.4, 0.32, 0.3, fx, 3.35, fFrontZ + 0.08, stoneMat, false);
  for (const sx of [-1.85, 1.85]) {
    addBox(0.18, 0.34, 0.22, fx + sx, 2.7, fFrontZ + 0.22, goldMat, false);
  }

  // Flanking poster vitrines on ground floor
  for (const [idx, sx] of [-3.25, 3.25].entries()) {
    addBox(1.5, 2.1, 0.16, fx + sx, 2.05, fFrontZ + 0.06, ironMat, false);
    addBox(1.26, 1.86, 0.08, fx + sx, 2.05, fFrontZ + 0.12, idx === 0 ? posterMatA : posterMatB, false);
  }

  // Projecting theater marquee / canopy over Canonge Baranera entrance
  addBox(5.8, 0.24, 1.8, fx, 3.85, fFrontZ + 0.85, ironMat);
  addBox(5.6, 0.62, 0.16, fx, 4.18, fFrontZ + 1.68, ironMat);
  // Illuminated marquee sign face
  const marqueeFace = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 0.52), marqueeMat);
  marqueeFace.position.set(fx, 4.18, fFrontZ + 1.77);
  root.add(marqueeFace);
  // Tie-rods supporting marquee
  for (const sx of [-2.4, 2.4]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 6), ironMat);
    rod.position.set(fx + sx, 4.55, fFrontZ + 0.85);
    rod.rotation.x = Math.PI * 0.32;
    root.add(rod);
  }

  // Upper-floor 3 arched balcony windows
  for (const sx of [-3.25, 0, 3.25]) {
    addArchedWindow(root, fx + sx, 6.7, fFrontZ + 0.02, 1.55, 2.85, 0, stoneMat, glassMat, ironMat, true);
  }

  // Neoclassical triangular pediment on front facade + recessed tympanum
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-5.35, 0);
  pedShape.lineTo(5.35, 0);
  pedShape.lineTo(0, 1.85);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.45, bevelEnabled: false });
  const pedMesh = new THREE.Mesh(pedGeo, stoneMat);
  pedMesh.position.set(fx, 10.08, fFrontZ - 0.12);
  pedMesh.castShadow = true;
  pedMesh.receiveShadow = true;
  root.add(pedMesh);

  const tympInsetShape = new THREE.Shape();
  tympInsetShape.moveTo(-4.4, 0.22);
  tympInsetShape.lineTo(4.4, 0.22);
  tympInsetShape.lineTo(0, 1.52);
  tympInsetShape.closePath();
  const tympInsetGeo = new THREE.ExtrudeGeometry(tympInsetShape, { depth: 0.1, bevelEnabled: false });
  const tympInset = new THREE.Mesh(tympInsetGeo, warmOchreMat);
  tympInset.position.set(fx, 10.08, fFrontZ + 0.27);
  root.add(tympInset);

  // Pediment tympanum central medallion
  const tympGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.14, 10);
  tympGeo.rotateX(Math.PI * 0.5);
  const medallion = new THREE.Mesh(tympGeo, goldMat);
  medallion.position.set(fx, 10.74, fFrontZ + 0.36);
  root.add(medallion);

  // Acroteria finials at pediment apex and corners
  for (const [ax, ay] of [[0, 12.15], [-5.2, 10.35], [5.2, 10.35]]) {
    addBox(0.38, 0.45, 0.38, fx + ax, ay, fFrontZ + 0.1, stoneMat, false);
  }

  // Pitched tiled roof over entrance wing
  const foyerRoofShape = new THREE.Shape();
  foyerRoofShape.moveTo(-fW * 0.5, 0);
  foyerRoofShape.lineTo(fW * 0.5, 0);
  foyerRoofShape.lineTo(0, 1.75);
  foyerRoofShape.closePath();
  const foyerRoofGeo = new THREE.ExtrudeGeometry(foyerRoofShape, { depth: fD - 0.4, bevelEnabled: false });
  const foyerRoof = new THREE.Mesh(foyerRoofGeo, roofMat);
  foyerRoof.position.set(fx, 10.05, 1.9);
  foyerRoof.castShadow = true;
  foyerRoof.receiveShadow = true;
  root.add(foyerRoof);

  // ============================================================================
  // 2. MAIN AUDITORIUM & HORSESHOE HALL ("Sala a la italiana")
  //    x = -31.9 .. +14.0 (45.9 m), z = -15.1 .. +1.7 (16.8 m), eaves h = 10.4 m
  // ============================================================================
  const audW = 45.9;
  const audD = 16.8;
  const audX = -8.95;
  const audZ = -6.7;

  addBox(audW, 10.4, audD, audX, 5.2, audZ, stuccoMat);
  addBox(audW + 0.16, 0.75, audD + 0.16, audX, 0.375, audZ, plinthMat);
  addBox(audW + 0.3, 0.42, audD + 0.3, audX, 10.4, audZ, stoneMat);

  // Pilaster rhythm & blind/clerestory bays along front (z = +1.7) and rear (z = -15.1)
  for (let bx = -29; bx <= 11; bx += 5) {
    addBox(0.45, 9.6, 0.22, bx, 5.2, audZ + audD * 0.5 + 0.06, warmOchreMat, false);
    addBox(0.45, 9.6, 0.22, bx, 5.2, audZ - audD * 0.5 - 0.06, warmOchreMat, false);
  }
  for (let wx = -26.5; wx <= 8.5; wx += 5) {
    // Upper clerestory windows on auditorium walls
    addArchedWindow(root, wx, 7.6, audZ + audD * 0.5 + 0.02, 1.35, 2.0, 0, stoneMat, glassMat, ironMat, false);
    addArchedWindow(root, wx, 7.6, audZ - audD * 0.5 - 0.02, 1.35, 2.0, Math.PI, stoneMat, glassMat, ironMat, false);
  }

  // Pitched terracotta roof over auditorium
  const audRoofShape = new THREE.Shape();
  audRoofShape.moveTo(-audD * 0.5 - 0.25, 0);
  audRoofShape.lineTo(audD * 0.5 + 0.25, 0);
  audRoofShape.lineTo(0, 2.5);
  audRoofShape.closePath();
  const audRoofGeo = new THREE.ExtrudeGeometry(audRoofShape, { depth: audW, bevelEnabled: false });
  audRoofGeo.rotateY(Math.PI * 0.5);
  const audRoof = new THREE.Mesh(audRoofGeo, roofMat);
  audRoof.position.set(audX - audW * 0.5, 10.6, audZ);
  audRoof.castShadow = true;
  audRoof.receiveShadow = true;
  root.add(audRoof);

  // Octagonal roof lantern / dome drum over the painted auditorium ceiling
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 1.4, 8), warmOchreMat);
  drum.position.set(-14.5, 12.4, audZ);
  drum.castShadow = true;
  root.add(drum);
  const domeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 4.3, 1.1, 8), darkMetalRoofMat);
  domeCap.position.set(-14.5, 13.65, audZ);
  root.add(domeCap);

  // ============================================================================
  // 3. STAGE HOUSE & FLY TOWER ("Caixa escènica / Torre de pinta")
  //    x = +6.5 .. +18.5 (12.0 m), z = -14.6 .. -1.4 (13.2 m), height = 16.5 m
  // ============================================================================
  const ftW = 12.0;
  const ftD = 13.2;
  const ftX = 12.5;
  const ftZ = -8.0;

  addBox(ftW, 16.5, ftD, ftX, 8.25, ftZ, stuccoMat);
  addBox(ftW + 0.36, 0.45, ftD + 0.36, ftX, 16.5, ftZ, stoneMat);
  // Corner pilasters on fly tower
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(0.65, 16.2, 0.65, ftX + sx * (ftW * 0.5 - 0.2), 8.1, ftZ + sz * (ftD * 0.5 - 0.2), warmOchreMat, false);
    }
  }
  // Acoustic / smoke-exhaust louver bands near top of fly tower (slatted)
  for (const sz of [-1, 1]) {
    addBox(6.8, 1.15, 0.14, ftX, 14.5, ftZ + sz * (ftD * 0.5 + 0.03), ironMat, false);
    for (const ly of [14.15, 14.5, 14.85]) {
      addBox(6.9, 0.1, 0.2, ftX, ly, ftZ + sz * (ftD * 0.5 + 0.06), stoneMat, false);
    }
  }
  for (const sx of [-1, 1]) {
    addBox(0.14, 1.15, 6.8, ftX + sx * (ftW * 0.5 + 0.03), 14.5, ftZ, ironMat, false);
    for (const ly of [14.15, 14.5, 14.85]) {
      addBox(0.2, 0.1, 6.9, ftX + sx * (ftW * 0.5 + 0.06), ly, ftZ, stoneMat, false);
    }
  }
  // Fly tower roof & skylight/ventilation penthouse
  addBox(ftW - 0.4, 0.5, ftD - 0.4, ftX, 16.95, ftZ, darkMetalRoofMat);
  addBox(4.4, 1.1, 4.4, ftX, 17.65, ftZ, darkMetalRoofMat, false);

  // ============================================================================
  // 4. BACKSTAGE & REHEARSAL WING (NE toward c/ de Sant Miquel)
  //    x = +14.0 .. +32.0 (18.0 m), z = -15.1 .. -4.3 (10.8 m), height = 8.4 m
  // ============================================================================
  const bsW = 18.0;
  const bsD = 10.8;
  const bsX = 23.0;
  const bsZ = -9.7;

  addBox(bsW, 8.4, bsD, bsX, 4.2, bsZ, stuccoMat);
  addBox(bsW + 0.16, 0.75, bsD + 0.16, bsX, 0.375, bsZ, plinthMat);
  addBox(bsW + 0.28, 0.36, bsD + 0.28, bsX, 8.45, bsZ, stoneMat);
  addBox(bsW - 0.3, 0.35, bsD - 0.3, bsX, 8.75, bsZ, darkMetalRoofMat);

  // Rehearsal-wing windows & backstage service door
  for (const wx of [17.5, 22.5, 27.5]) {
    addArchedWindow(root, wx, 5.8, bsZ + bsD * 0.5 + 0.02, 1.3, 1.9, 0, stoneMat, glassMat, ironMat, false);
    addArchedWindow(root, wx, 5.8, bsZ - bsD * 0.5 - 0.02, 1.3, 1.9, Math.PI, stoneMat, glassMat, ironMat, false);
  }
  addBox(2.2, 2.8, 0.2, 26.5, 1.4, bsZ + bsD * 0.5 + 0.04, doorWoodMat, false);
  addBox(2.4, 2.95, 0.16, 26.5, 1.48, bsZ + bsD * 0.5, stoneMat, false);

  return root;
}
