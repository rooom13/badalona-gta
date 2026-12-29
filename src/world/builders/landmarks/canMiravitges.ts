import * as THREE from 'three';
import {
  addArchedWindow,
  makeAshlarTexture,
  makeCanvasTex,
  makeTiledRoofTexture,
} from './LandmarkHelpers';

/**
 * Creates a procedural Catalan sundial (rellotge de sol) canvas texture.
 */
function makeSundialTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    // Warm lime-plaster square background
    ctx.fillStyle = '#f2ead7';
    ctx.fillRect(0, 0, w, h);

    // Outer terracotta/ochre painted border
    ctx.strokeStyle = '#9e4e35';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    ctx.strokeStyle = '#c89e64';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Radiating hour lines from top-center gnomon origin
    const gx = w * 0.5;
    const gy = 56;
    ctx.strokeStyle = '#4a3a2a';
    ctx.lineWidth = 2.5;
    for (let i = -5; i <= 5; i++) {
      const angle = Math.PI * 0.5 + i * 0.23;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(angle) * 145, gy + Math.sin(angle) * 145);
      ctx.stroke();
    }

    // Semicircular hour arc
    ctx.beginPath();
    ctx.arc(gx, gy, 118, 0.25, Math.PI - 0.25);
    ctx.strokeStyle = '#8b3e28';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Decorative sun disc at gnomon base
    ctx.fillStyle = '#d49a3a';
    ctx.beginPath();
    ctx.arc(gx, gy, 14, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * Builds a 4-sided hipped roof (teulada a quatre aigües) centered at (0, 0) in XZ,
 * rising from y = 0 to y = h, with base (w x d) and ridge length along X.
 */
function makeHippedRoofGeometry(w: number, d: number, h: number, ridgeLen: number): THREE.BufferGeometry {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const hr = Math.min(ridgeLen * 0.5, hw - 0.4);

  // 4 base corners + 2 ridge endpoints
  const fl: [number, number, number] = [-hw, 0, hd];
  const fr: [number, number, number] = [hw, 0, hd];
  const br: [number, number, number] = [hw, 0, -hd];
  const bl: [number, number, number] = [-hw, 0, -hd];
  const rl: [number, number, number] = [-hr, h, 0];
  const rr: [number, number, number] = [hr, h, 0];

  const pos: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number]
  ) => {
    pos.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
  };

  // Front slope (+Z)
  const uScale = w / 10;
  const vScale = Math.hypot(hd, h) / 6;
  pushTri(fl, fr, rr, [0, 0], [uScale, 0], [uScale * 0.85, vScale]);
  pushTri(fl, rr, rl, [0, 0], [uScale * 0.85, vScale], [uScale * 0.15, vScale]);

  // Back slope (-Z)
  pushTri(br, bl, rl, [0, 0], [uScale, 0], [uScale * 0.85, vScale]);
  pushTri(br, rl, rr, [0, 0], [uScale * 0.85, vScale], [uScale * 0.15, vScale]);

  // Left hip (-X)
  const sideUScale = d / 10;
  pushTri(bl, fl, rl, [0, 0], [sideUScale, 0], [sideUScale * 0.5, vScale]);

  // Right hip (+X)
  pushTri(fr, br, rr, [0, 0], [sideUScale, 0], [sideUScale * 0.5, vScale]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds a stone-quoin-framed rectangular window with dark wooden shutters and optional Juliet balcony.
 */
function addMasiaWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  stoneMat: THREE.Material,
  woodMat: THREE.Material,
  glassMat: THREE.Material,
  ironMat: THREE.Material,
  options: { balcony?: boolean; grille?: boolean; shutters?: boolean } = {}
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  // Recessed glass / dark opening
  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), glassMat);
  pane.position.z = 0.02;
  g.add(pane);

  // Sandstone lintel, sill & jambs (Catalan marès stone)
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.42, 0.16, 0.28), stoneMat);
  sill.position.set(0, -h * 0.5 - 0.08, 0.08);
  g.add(sill);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.46, 0.26, 0.24), stoneMat);
  lintel.position.set(0, h * 0.5 + 0.13, 0.07);
  g.add(lintel);

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.2, h + 0.04, 0.2), stoneMat);
    jamb.position.set(sx * (w * 0.5 + 0.1), 0, 0.06);
    g.add(jamb);
  }

  // Dark brown louvered wooden shutters
  if (options.shutters !== false) {
    const shW = w * 0.46;
    for (const sx of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(shW, h - 0.06, 0.07), woodMat);
      sh.position.set(sx * (w * 0.24), 0, 0.09);
      g.add(sh);
    }
  }

  // Wrought-iron Juliet balcony
  if (options.balcony) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.52, 0.14, 0.56), stoneMat);
    slab.position.set(0, -h * 0.5 - 0.05, 0.28);
    g.add(slab);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.46, 0.06, 0.06), ironMat);
    topRail.position.set(0, -h * 0.5 + 0.78, 0.52);
    g.add(topRail);

    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.82, 0.04), ironMat);
      bar.position.set((i / 2) * (w * 0.48), -h * 0.5 + 0.37, 0.52);
      g.add(bar);
    }
    for (const sx of [-1, 1]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.5), ironMat);
      sideRail.position.set(sx * (w * 0.5 + 0.2), -h * 0.5 + 0.78, 0.28);
      g.add(sideRail);
    }
  }

  // Ground-floor wrought-iron security grille
  if (options.grille) {
    for (let i = -1; i <= 1; i++) {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, h - 0.08, 0.04), ironMat);
      vBar.position.set(i * (w * 0.26), 0, 0.14);
      g.add(vBar);
    }
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.04), ironMat);
    hBar.position.set(0, 0, 0.14);
    g.add(hBar);
  }

  parent.add(g);
}

/**
 * Adds a small attic window (finestró de les golfes) with terracotta/brick surround.
 */
function addAtticFinestro(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  brickMat: THREE.Material,
  glassMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const w = 0.74;
  const h = 0.88;

  const glass = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), glassMat);
  glass.position.z = 0.02;
  g.add(glass);

  const archGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.5, w * 0.5, 0.12, 8, 1, false, 0, Math.PI),
    glassMat
  );
  archGlass.rotation.x = Math.PI * 0.5;
  archGlass.rotation.z = Math.PI * 0.5;
  archGlass.position.set(0, h * 0.5, 0.02);
  g.add(archGlass);

  // Brick/terracotta frame
  for (const sx of [-1, 1]) {
    const j = new THREE.Mesh(new THREE.BoxGeometry(0.11, h, 0.16), brickMat);
    j.position.set(sx * (w * 0.5 + 0.055), 0, 0.04);
    g.add(j);
  }
  const hood = new THREE.Mesh(new THREE.TorusGeometry(w * 0.5 + 0.05, 0.07, 4, 8, Math.PI), brickMat);
  hood.position.set(0, h * 0.5, 0.06);
  g.add(hood);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.1, 0.18), brickMat);
  sill.position.set(0, -h * 0.5 - 0.05, 0.05);
  g.add(sill);

  parent.add(g);
}

/**
 * Adds a slender Catalan masia chimney with pyramidal terracotta cap.
 */
function addChimney(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  stuccoMat: THREE.Material,
  roofMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.7, 0.62), stuccoMat);
  base.position.y = 0.35;
  base.castShadow = true;
  g.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.5, 8), stuccoMat);
  shaft.position.y = 1.4;
  shaft.castShadow = true;
  g.add(shaft);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.14, 8), stuccoMat);
  collar.position.y = 2.18;
  g.add(collar);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.42, 4), roofMat);
  cap.position.y = 2.45;
  cap.rotation.y = Math.PI * 0.25;
  g.add(cap);

  parent.add(g);
}

/**
 * Masia de Can Miravitges (Pomar de Dalt / Serra de Marina, Badalona)
 * 1:1 metric scale, centered at (0, 0, 0), ground base at y = 0.
 * Local +Z = main SE-facing front facade; -X = ochre 2-arch gallery wing; +X = pale yellow chapel.
 */
export function createCanMiravitges(): THREE.Group {
  const root = new THREE.Group();

  // Textures & Materials (shared across sub-meshes for optimizeLandmarkGroup batching)
  const roofTex = makeTiledRoofTexture();
  const stoneTex = makeAshlarTexture('#a9987e', '#766855', 3, 2);
  const sundialTex = makeSundialTexture();

  const whiteStuccoMat = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.88 });
  const ochreStuccoMat = new THREE.MeshStandardMaterial({ color: '#cbb188', roughness: 0.9 });
  const chapelYellowMat = new THREE.MeshStandardMaterial({ color: '#eadba0', roughness: 0.86 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: '#b5a48a', roughness: 0.92 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#4c3222', roughness: 0.82 });
  const brickMat = new THREE.MeshStandardMaterial({ color: '#8f4632', roughness: 0.88 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#212b36', roughness: 0.35, metalness: 0.15 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#26282a', roughness: 0.5, metalness: 0.65 });
  const sundialMat = new THREE.MeshStandardMaterial({ map: sundialTex, roughness: 0.78 });
  const bellMat = new THREE.MeshStandardMaterial({ color: '#8d7343', roughness: 0.42, metalness: 0.75 });

  // =========================================================================
  // 1. MAIN 3-STORY MASIA BODY (24.0 m wide x 13.6 m deep x 9.6 m eaves)
  // =========================================================================
  const mainX = -1.5;
  const mainW = 24.0;
  const mainD = 13.6;
  const eavesY = 9.6;

  // Stone plinth base
  const mainPlinth = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.25, 0.7, mainD + 0.25), stoneMat);
  mainPlinth.position.set(mainX, 0.35, 0);
  mainPlinth.castShadow = true;
  mainPlinth.receiveShadow = true;
  root.add(mainPlinth);

  // Main white stucco volume
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(mainW, eavesY - 0.7, mainD), whiteStuccoMat);
  mainBody.position.set(mainX, 0.7 + (eavesY - 0.7) * 0.5, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  root.add(mainBody);

  // Timber eaves soffit / cornice
  const mainCornice = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.9, 0.22, mainD + 0.9), woodMat);
  mainCornice.position.set(mainX, eavesY - 0.05, 0);
  mainCornice.castShadow = true;
  root.add(mainCornice);

  // Hipped clay-tile roof (teulada a quatre aigües)
  const mainRoofGeo = makeHippedRoofGeometry(mainW + 1.0, mainD + 1.0, 3.05, 11.4);
  const mainRoof = new THREE.Mesh(mainRoofGeo, roofMat);
  mainRoof.position.set(mainX, eavesY + 0.02, 0);
  mainRoof.castShadow = true;
  mainRoof.receiveShadow = true;
  root.add(mainRoof);

  // =========================================================================
  // 2. CENTRAL BELVEDERE / LANTERN TOWER (TORRATXA)
  // =========================================================================
  const torW = 6.4;
  const torD = 5.4;
  const torBaseY = 11.5;
  const torEavesY = 14.35;

  const torBody = new THREE.Mesh(new THREE.BoxGeometry(torW, torEavesY - torBaseY, torD), whiteStuccoMat);
  torBody.position.set(mainX, torBaseY + (torEavesY - torBaseY) * 0.5, 0);
  torBody.castShadow = true;
  torBody.receiveShadow = true;
  root.add(torBody);

  // Subtle terracotta frieze band below belvedere eaves (visible in reference photos)
  const torBand = new THREE.Mesh(new THREE.BoxGeometry(torW + 0.06, 0.16, torD + 0.06), brickMat);
  torBand.position.set(mainX, torEavesY - 0.25, 0);
  root.add(torBand);

  const torCornice = new THREE.Mesh(new THREE.BoxGeometry(torW + 0.55, 0.16, torD + 0.55), woodMat);
  torCornice.position.set(mainX, torEavesY, 0);
  root.add(torCornice);

  const torRoofGeo = makeHippedRoofGeometry(torW + 0.65, torD + 0.65, 1.65, 2.0);
  const torRoof = new THREE.Mesh(torRoofGeo, roofMat);
  torRoof.position.set(mainX, torEavesY + 0.05, 0);
  torRoof.castShadow = true;
  torRoof.receiveShadow = true;
  root.add(torRoof);

  // 3 tall arched windows on front (+Z) & rear (-Z) of belvedere
  for (const dz of [-1, 1]) {
    const faceZ = dz * (torD * 0.5);
    const rY = dz > 0 ? 0 : Math.PI;
    for (const dx of [-1.85, 0, 1.85]) {
      addArchedWindow(root, mainX + dx, 13.05, faceZ, 1.25, 1.85, rY, stoneMat, glassMat, ironMat, false);
    }
  }
  // 2 arched windows on each side (+X / -X) of belvedere
  for (const sx of [-1, 1]) {
    const faceX = mainX + sx * (torW * 0.5);
    const rY = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (const dz of [-1.25, 1.25]) {
      addArchedWindow(root, faceX, 13.05, dz, 1.2, 1.8, rY, stoneMat, glassMat, ironMat, false);
    }
  }

  // =========================================================================
  // 3. MAIN FRONT FACADE (+Z = 6.8) & REAR FACADE (-Z = -6.8)
  // =========================================================================
  const frontZ = mainD * 0.5;
  const backZ = -mainD * 0.5;

  // Ground-floor arched stone portal (portal adovellat) on front facade
  const portalX = mainX - 2.8;
  const portalDoor = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.6, 0.2), woodMat);
  portalDoor.position.set(portalX, 1.3, frontZ - 0.02);
  root.add(portalDoor);

  const portalArchDoor = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.05, 0.2, 10, 1, false, 0, Math.PI),
    woodMat
  );
  portalArchDoor.rotation.x = Math.PI * 0.5;
  portalArchDoor.rotation.z = Math.PI * 0.5;
  portalArchDoor.position.set(portalX, 2.6, frontZ - 0.02);
  root.add(portalArchDoor);

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.65, 0.24), stoneMat);
    jamb.position.set(portalX + sx * 1.26, 1.325, frontZ + 0.04);
    root.add(jamb);
  }
  const portalArch = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.22, 5, 12, Math.PI), stoneMat);
  portalArch.position.set(portalX, 2.6, frontZ + 0.06);
  root.add(portalArch);

  // Ground-floor flanking windows (front)
  for (const wx of [mainX - 8.6, mainX + 2.8, mainX + 7.6]) {
    addMasiaWindow(root, wx, 2.1, frontZ, 1.45, 2.0, 0, stoneMat, woodMat, glassMat, ironMat, {
      grille: true,
      shutters: false,
    });
  }

  // First-floor (piano nobile) stone-framed windows with shutters & Juliet balconies (front)
  addMasiaWindow(root, mainX - 8.6, 6.0, frontZ, 1.55, 2.45, 0, stoneMat, woodMat, glassMat, ironMat, {
    balcony: true,
  });
  addMasiaWindow(root, mainX - 2.8, 6.0, frontZ, 1.65, 2.55, 0, stoneMat, woodMat, glassMat, ironMat, {
    balcony: true,
  });
  addMasiaWindow(root, mainX + 7.6, 6.0, frontZ, 1.65, 2.55, 0, stoneMat, woodMat, glassMat, ironMat, {
    balcony: true,
  });

  // Sundial (Rellotge de Sol) between center & right first-floor balconies
  const sundialX = mainX + 2.6;
  const sundialY = 6.15;
  const sundialPlate = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.1, 0.08), sundialMat);
  sundialPlate.position.set(sundialX, sundialY, frontZ + 0.04);
  root.add(sundialPlate);

  // 3D iron gnomon rod
  const gnomon = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.65, 6), ironMat);
  gnomon.position.set(sundialX, sundialY + 0.25, frontZ + 0.28);
  gnomon.rotation.x = Math.PI * 0.36;
  root.add(gnomon);

  // Attic level (golfes): 7 rhythmic small arched windows under the eaves (front & rear)
  for (let i = 0; i < 7; i++) {
    const ax = mainX - 9.6 + i * 3.2;
    addAtticFinestro(root, ax, 8.62, frontZ, 0, brickMat, glassMat);
    addAtticFinestro(root, ax, 8.62, backZ, Math.PI, brickMat, glassMat);
    if (i < 6) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.06), glassMat);
      slit.position.set(ax + 1.6, 8.58, frontZ + 0.01);
      root.add(slit);
    }
  }

  // Rear facade ground & first-floor windows
  for (const wx of [mainX - 8.4, mainX - 2.8, mainX + 2.8, mainX + 8.4]) {
    addMasiaWindow(root, wx, 2.1, backZ, 1.35, 1.85, Math.PI, stoneMat, woodMat, glassMat, ironMat, {
      grille: true,
      shutters: false,
    });
    addMasiaWindow(root, wx, 6.0, backZ, 1.45, 2.15, Math.PI, stoneMat, woodMat, glassMat, ironMat, {
      balcony: false,
    });
  }

  // Side facade windows (-X exposed upper wall above gallery & +X upper wall)
  for (const dz of [-3.2, 3.2]) {
    addAtticFinestro(root, mainX - mainW * 0.5, 8.62, dz, -Math.PI * 0.5, brickMat, glassMat);
  }

  // Tall white chimneys on main roof (left & right ends)
  addChimney(root, mainX - 10.6, 9.7, 1.6, whiteStuccoMat, roofMat);
  addChimney(root, mainX + 9.8, 9.7, -1.4, whiteStuccoMat, roofMat);

  // =========================================================================
  // 4. LEFT WING: OCHRE 2-ARCH GALLERY (GALERIA, -X side)
  // =========================================================================
  const wingX = -17.5; // attaches to mainX - 12.0 = -13.5
  const wingW = 8.2;
  const wingD = 10.2;
  const wingZ = -0.5;
  const wingEavesY = 6.5;

  // Lower battered stone base / retaining wall
  const wingBase = new THREE.Mesh(new THREE.BoxGeometry(wingW, 3.4, wingD), stoneMat);
  wingBase.position.set(wingX, 1.7, wingZ);
  wingBase.castShadow = true;
  wingBase.receiveShadow = true;
  root.add(wingBase);

  // Upper ochre stucco gallery block (solid rear + side walls)
  const wingUpper = new THREE.Mesh(new THREE.BoxGeometry(wingW, wingEavesY - 3.4, wingD - 1.2), ochreStuccoMat);
  wingUpper.position.set(wingX, 3.4 + (wingEavesY - 3.4) * 0.5, wingZ - 0.6);
  wingUpper.castShadow = true;
  wingUpper.receiveShadow = true;
  root.add(wingUpper);

  // Front gallery colonnade wall with 2 arched loggia openings at +Z (z = wingZ + wingD * 0.5 = +4.6)
  const galFrontZ = wingZ + wingD * 0.5;
  // Low parapet wall below the 2 arches
  const galParapet = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.9, 0.45), ochreStuccoMat);
  galParapet.position.set(wingX, 3.85, galFrontZ - 0.22);
  root.add(galParapet);

  // Dark recessed interior behind the 2 gallery arches
  const galVoid = new THREE.Mesh(new THREE.BoxGeometry(wingW - 1.4, 2.1, 0.3), glassMat);
  galVoid.position.set(wingX, 5.15, galFrontZ - 0.75);
  root.add(galVoid);

  // 3 piers (left, center, right) + 2 arched loggia openings
  for (const px of [wingX - 3.55, wingX, wingX + 3.55]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.5), ochreStuccoMat);
    pier.position.set(px, 5.4, galFrontZ - 0.25);
    pier.castShadow = true;
    root.add(pier);
  }
  for (const ax of [wingX - 1.775, wingX + 1.775]) {
    const archTrim = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.14, 4, 8, Math.PI), stoneMat);
    archTrim.position.set(ax, 5.15, galFrontZ - 0.02);
    root.add(archTrim);
  }
  const galHeader = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.55, 0.5), ochreStuccoMat);
  galHeader.position.set(wingX, 6.22, galFrontZ - 0.25);
  root.add(galHeader);

  // Pitched clay-tile roof over left gallery wing
  const wingRoofGeo = makeHippedRoofGeometry(wingW + 0.5, wingD + 0.6, 1.55, wingW - 1.5);
  const wingRoof = new THREE.Mesh(wingRoofGeo, roofMat);
  wingRoof.position.set(wingX, wingEavesY, wingZ);
  wingRoof.castShadow = true;
  wingRoof.receiveShadow = true;
  root.add(wingRoof);

  // =========================================================================
  // 5. RIGHT WING: PALE YELLOW CHAPEL WITH BELL-GABLE (CAPELLA, +X side)
  // =========================================================================
  const capX = 13.4; // attaches to mainX + 12.0 = +10.5
  const capW = 5.8;
  const capD = 10.6;
  const capZ = 0.2;
  const capWallH = 8.8;

  const capPlinth = new THREE.Mesh(new THREE.BoxGeometry(capW + 0.2, 0.7, capD + 0.2), stoneMat);
  capPlinth.position.set(capX, 0.35, capZ);
  capPlinth.castShadow = true;
  capPlinth.receiveShadow = true;
  root.add(capPlinth);

  const capBody = new THREE.Mesh(new THREE.BoxGeometry(capW, capWallH - 0.7, capD), chapelYellowMat);
  capBody.position.set(capX, 0.7 + (capWallH - 0.7) * 0.5, capZ);
  capBody.castShadow = true;
  capBody.receiveShadow = true;
  root.add(capBody);

  // Chapel front parapet & bell-gable (espadanya) at +Z
  const capFrontZ = capZ + capD * 0.5;
  const capTopTrim = new THREE.Mesh(new THREE.BoxGeometry(capW + 0.24, 0.2, 0.5), whiteStuccoMat);
  capTopTrim.position.set(capX, capWallH + 0.1, capFrontZ - 0.2);
  root.add(capTopTrim);

  // Espadanya (bell-gable) piers + arched top + bronze bell
  for (const sx of [-1, 1]) {
    const bPier = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.55, 0.42), chapelYellowMat);
    bPier.position.set(capX + sx * 0.75, capWallH + 0.85, capFrontZ - 0.22);
    bPier.castShadow = true;
    root.add(bPier);
  }
  const bArch = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.28, 4, 8, Math.PI), chapelYellowMat);
  bArch.position.set(capX, capWallH + 1.55, capFrontZ - 0.22);
  bArch.castShadow = true;
  root.add(bArch);

  const bCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.06), ironMat);
  bCrossV.position.set(capX, capWallH + 2.78, capFrontZ - 0.22);
  root.add(bCrossV);
  const bCrossH = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.06), ironMat);
  bCrossH.position.set(capX, capWallH + 2.86, capFrontZ - 0.22);
  root.add(bCrossH);

  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.52, 8), bellMat);
  bell.position.set(capX, capWallH + 1.25, capFrontZ - 0.22);
  root.add(bell);

  // Chapel tall stone-framed front window
  addMasiaWindow(root, capX, 5.4, capFrontZ, 1.55, 2.45, 0, stoneMat, woodMat, glassMat, ironMat, {
    shutters: false,
  });

  // Chapel +X side wall windows (visible in oblique/side views)
  const capRightX = capX + capW * 0.5;
  addMasiaWindow(root, capRightX, 5.4, capZ + 1.2, 1.25, 1.85, Math.PI * 0.5, stoneMat, woodMat, glassMat, ironMat, {
    shutters: false,
  });
  for (const dz of [-2.4, 2.4]) {
    addAtticFinestro(root, capRightX, 7.65, capZ + dz, Math.PI * 0.5, brickMat, glassMat);
  }

  // Chapel pitched roof behind front parapet
  const capRoofGeo = makeHippedRoofGeometry(capW + 0.2, capD - 0.4, 1.45, 0.5);
  const capRoof = new THREE.Mesh(capRoofGeo, roofMat);
  capRoof.position.set(capX, capWallH - 0.2, capZ - 0.2);
  capRoof.castShadow = true;
  capRoof.receiveShadow = true;
  root.add(capRoof);

  // Chapel chimney
  addChimney(root, capX - 1.4, capWallH - 0.1, capZ - 1.8, whiteStuccoMat, roofMat);

  return root;
}
