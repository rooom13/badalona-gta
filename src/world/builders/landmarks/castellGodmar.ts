import * as THREE from 'three';
import {
  makeAshlarTexture,
  makeBrickTexture,
  makeCanvasTex,
  makeTiledRoofTexture,
} from './LandmarkHelpers';

function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

/**
 * Adds a row of crenellated merlons along an axis ('x' or 'z').
 * Supports 'square' (with optional arrow-slit groove) and 'stepped' Catalan Gothic merlons.
 */
function addCrenellations(
  parent: THREE.Group,
  axis: 'x' | 'z',
  start: number,
  end: number,
  baseY: number,
  fixedCoord: number,
  thickness: number,
  merlonW: number,
  merlonH: number,
  gap: number,
  style: 'square' | 'stepped',
  wallMat: THREE.Material,
  slitMat: THREE.Material
): void {
  const step = merlonW + gap;
  const span = end - start;
  const count = Math.max(1, Math.floor((span + gap) / step));
  const actualStart = start + (span - (count * step - gap)) * 0.5 + merlonW * 0.5;

  for (let i = 0; i < count; i++) {
    const pos = actualStart + i * step;
    const x = axis === 'x' ? pos : fixedCoord;
    const z = axis === 'z' ? pos : fixedCoord;
    const w = axis === 'x' ? merlonW : thickness;
    const d = axis === 'z' ? merlonW : thickness;

    if (style === 'stepped') {
      // Lower wide step + narrower upper finial
      addBox(parent, w, merlonH * 0.58, d, x, baseY + merlonH * 0.29, z, wallMat);
      const topW = axis === 'x' ? merlonW * 0.48 : thickness;
      const topD = axis === 'z' ? merlonW * 0.48 : thickness;
      addBox(parent, topW, merlonH * 0.42, topD, x, baseY + merlonH * 0.79, z, wallMat);
    } else {
      addBox(parent, w, merlonH, d, x, baseY + merlonH * 0.5, z, wallMat);
      // Vertical arrow-slit (espitllera) on outer face
      const sw = axis === 'x' ? 0.1 : thickness + 0.04;
      const sd = axis === 'z' ? 0.1 : thickness + 0.04;
      addBox(parent, sw, merlonH * 0.48, sd, x, baseY + merlonH * 0.52, z, slitMat, false, false);
    }
  }
}

/**
 * Adds a Gothic trifora/bifora mullioned window with stone surround, recessed dark glass,
 * and slender stone colonnettes.
 */
function addGothicWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  lights: 2 | 3,
  rotY: number,
  stoneMat: THREE.Material,
  glassMat: THREE.Material
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  // Stone surround & sill
  addBox(g, w + 0.36, h + 0.28, 0.18, 0, 0, 0.04, stoneMat);
  addBox(g, w + 0.52, 0.16, 0.28, 0, -h * 0.5 - 0.14, 0.08, stoneMat);

  // Recessed dark glass pane
  addBox(g, w, h, 0.08, 0, 0, 0.11, glassMat, false, false);

  // Slender stone mullions
  for (let i = 1; i < lights; i++) {
    const mx = -w * 0.5 + (w * i) / lights;
    addBox(g, 0.1, h * 0.96, 0.14, mx, 0, 0.13, stoneMat);
  }
  // Top Gothic pointed-arch hood bar
  addBox(g, w + 0.18, 0.18, 0.22, 0, h * 0.5 + 0.06, 0.1, stoneMat);

  parent.add(g);
}

/**
 * Adds a corbelled round corner bartizan (garita / torreta d'angle).
 */
function addBartizan(
  parent: THREE.Group,
  x: number,
  baseY: number,
  z: number,
  radius: number,
  height: number,
  stuccoMat: THREE.Material,
  stoneMat: THREE.Material,
  slitMat: THREE.Material
): void {
  // Stepped stone corbel cone
  for (let i = 0; i < 3; i++) {
    const rTop = radius * (1 - i * 0.2);
    const rBot = radius * (0.82 - i * 0.22);
    const corbel = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, 0.36, 10),
      stoneMat
    );
    corbel.position.set(x, baseY - 0.18 - i * 0.34, z);
    corbel.castShadow = true;
    parent.add(corbel);
  }

  // Cylindrical turret body
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 0.96, height, 10),
    stuccoMat
  );
  body.position.set(x, baseY + height * 0.5, z);
  body.castShadow = true;
  body.receiveShadow = true;
  parent.add(body);

  // Crenellated cap merlons around rim
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const mx = x + Math.cos(a) * (radius - 0.12);
    const mz = z + Math.sin(a) * (radius - 0.12);
    addBox(parent, 0.38, 0.55, 0.38, mx, baseY + height + 0.27, mz, stuccoMat);
  }

  // Small slit
  addBox(parent, 0.12, 0.55, 0.12, x + radius * 0.92, baseY + height * 0.55, z, slitMat, false, false);
}

/**
 * Adds a low-pitched terracotta hip/gable roof with overhanging eaves.
 */
function addTiledRoof(
  parent: THREE.Group,
  w: number,
  d: number,
  h: number,
  x: number,
  baseY: number,
  z: number,
  roofMat: THREE.Material
): void {
  const geo = new THREE.ConeGeometry(Math.SQRT1_2, h, 4);
  geo.rotateY(Math.PI / 4);
  geo.scale(w, 1, d);
  const mesh = new THREE.Mesh(geo, roofMat);
  mesh.position.set(x, baseY + h * 0.5, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

/**
 * Castell de Godmar (Cal Comte), Pomar de Dalt, Badalona.
 * 1:1 metric scale (~26 m x 24 m main complex, keep + brick belvedere to ~20.5 m).
 * Local +X faces the main courtyard & entrance lane (ESE); local +Z faces the 6-bay arcade garden wing (SSW).
 */
export function createCastellGodmar(): THREE.Group {
  const g = new THREE.Group();

  // Procedural textures
  const stuccoTex = makeAshlarTexture('#d5cbb6', '#c2b69e', 4, 3);
  const roughStoneTex = makeAshlarTexture('#9c917c', '#7a705e', 4, 4);
  const roofTex = makeTiledRoofTexture();
  const brickTex = makeBrickTexture('#9e4c36', '#c9bca8', 2, 2);
  const coatTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c8bca4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8b2e24';
    ctx.beginPath();
    ctx.moveTo(w * 0.25, h * 0.2);
    ctx.lineTo(w * 0.75, h * 0.2);
    ctx.lineTo(w * 0.75, h * 0.62);
    ctx.quadraticCurveTo(w * 0.5, h * 0.9, w * 0.25, h * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e5c97b';
    ctx.lineWidth = 6;
    ctx.stroke();
  });

  // Shared materials (batched via optimizeLandmarkGroup)
  const stuccoMat = new THREE.MeshStandardMaterial({ map: stuccoTex, roughness: 0.88 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: roughStoneTex, roughness: 0.92 });
  const trimStoneMat = new THREE.MeshStandardMaterial({ color: '#c4b8a0', roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.85 });
  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.84 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1b242c', roughness: 0.25, metalness: 0.35 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#3b2b20', roughness: 0.82 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#222629', roughness: 0.55, metalness: 0.7 });
  const coatMat = new THREE.MeshStandardMaterial({ map: coatTex, roughness: 0.75 });

  // =========================================================================
  // 1. GARDEN TERRACE / RETAINING BASE (y = 0 .. 1.8 m)
  // =========================================================================
  addBox(g, 24.5, 1.8, 22.0, -0.5, 0.9, 0.5, stoneMat);

  // =========================================================================
  // 2. MAIN 3-STOREY MANOR BLOCK (Courtyard facade on +X, height y = 1.8 .. 11.4 m)
  // =========================================================================
  const mainW = 15.0;
  const mainH = 9.6;
  const mainD = 16.0;
  const mainX = -1.5;
  const mainZ = -1.0;
  const mainTopY = 1.8 + mainH; // 11.4 m
  addBox(g, mainW, mainH, mainD, mainX, 1.8 + mainH * 0.5, mainZ, stuccoMat);

  // Pitched terracotta roof behind courtyard parapet
  addTiledRoof(g, mainW - 0.8, mainD - 0.8, 2.2, mainX, mainTopY - 0.2, mainZ, roofMat);

  // Stepped Catalan crenellations along +X courtyard facade & sides
  const frontX = mainX + mainW * 0.5; // +6.0
  addCrenellations(g, 'z', mainZ - mainD * 0.5 + 0.3, mainZ + mainD * 0.5 - 0.3, mainTopY, frontX - 0.22, 0.44, 0.9, 1.45, 0.42, 'stepped', stuccoMat, ironMat);
  addCrenellations(g, 'x', mainX - mainW * 0.5 + 0.3, mainX + mainW * 0.5 - 0.3, mainTopY, mainZ - mainD * 0.5 + 0.22, 0.44, 1.0, 1.25, 0.5, 'square', stuccoMat, ironMat);

  // --- Courtyard Facade (+X face, x = +6.0) ---
  // Stone plinth along base
  addBox(g, 0.24, 1.0, mainD + 0.1, frontX + 0.05, 2.3, mainZ, trimStoneMat);

  // Main portal (centered at z = -0.5)
  addBox(g, 0.28, 3.2, 2.6, frontX + 0.08, 3.4, -0.5, trimStoneMat);
  addBox(g, 0.14, 2.9, 2.1, frontX + 0.16, 3.25, -0.5, woodMat);
  addBox(g, 0.16, 2.5, 1.7, frontX + 0.18, 3.35, -0.5, glassMat, false, false);
  // Sculpted coat-of-arms (escut) above portal
  addBox(g, 0.22, 1.05, 0.95, frontX + 0.16, 5.45, -0.5, coatMat);

  // Ground-floor iron-grilled windows (left/south of portal)
  for (const wz of [3.2, 5.6]) {
    addBox(g, 0.2, 2.2, 1.3, frontX + 0.05, 3.4, wz, trimStoneMat);
    addBox(g, 0.12, 2.0, 1.1, frontX + 0.11, 3.4, wz, glassMat, false, false);
    addBox(g, 0.08, 2.0, 0.08, frontX + 0.18, 3.4, wz - 0.25, ironMat);
    addBox(g, 0.08, 2.0, 0.08, frontX + 0.18, 3.4, wz + 0.25, ironMat);
  }

  // Piano nobile: 3 Gothic trifora mullioned windows (+X face)
  for (const wz of [3.2, -0.5, -4.2]) {
    addGothicWindow(g, frontX + 0.04, 7.2, wz, 1.75, 2.35, 3, Math.PI / 2, trimStoneMat, glassMat);
  }
  // Small Gothic lancet window right of triforas
  addGothicWindow(g, frontX + 0.04, 7.0, -7.0, 0.75, 1.5, 2, Math.PI / 2, trimStoneMat, glassMat);

  // Attic windows & corbelled machicolation (matacà) above portal
  for (const wz of [3.2, -4.2]) {
    addBox(g, 0.14, 0.95, 0.95, frontX + 0.04, 10.1, wz, glassMat, false, false);
  }
  // Matacà projection
  addBox(g, 0.9, 1.3, 1.9, frontX + 0.42, 10.55, -0.5, stuccoMat);
  for (const cz of [-1.2, -0.5, 0.2]) {
    addBox(g, 0.65, 0.45, 0.22, frontX + 0.3, 9.75, cz, trimStoneMat);
  }

  // =========================================================================
  // 3. SOUTH-WEST 2-STOREY ARCADE WING (+Z face, 6-bay Romanesque/Gothic loggia)
  // =========================================================================
  const wingW = 17.5;
  const wingH = 7.2;
  const wingD = 6.5;
  const wingX = -1.8;
  const wingZ = 8.2;
  const wingTopY = 1.8 + wingH; // 9.0 m
  addBox(g, wingW, wingH, wingD, wingX, 1.8 + wingH * 0.5, wingZ, stuccoMat);

  // Pitched terracotta roof behind square crenellated parapet
  addTiledRoof(g, wingW - 0.8, wingD - 0.8, 1.6, wingX, wingTopY - 0.2, wingZ, roofMat);

  const arcadeZ = wingZ + wingD * 0.5; // +11.45
  // Square crenellations with arrow slits along +Z, +X, -X of the wing
  addCrenellations(g, 'x', wingX - wingW * 0.5 + 0.3, wingX + wingW * 0.5 - 0.3, wingTopY, arcadeZ - 0.22, 0.44, 0.95, 1.35, 0.45, 'square', stuccoMat, ironMat);
  addCrenellations(g, 'z', wingZ - wingD * 0.5 + 0.3, arcadeZ - 0.3, wingTopY, wingX + wingW * 0.5 - 0.22, 0.44, 0.95, 1.35, 0.45, 'square', stuccoMat, ironMat);
  addCrenellations(g, 'z', wingZ - wingD * 0.5 + 0.3, arcadeZ - 0.3, wingTopY, wingX - wingW * 0.5 + 0.22, 0.44, 0.95, 1.35, 0.45, 'square', stuccoMat, ironMat);

  // 6-bay upper loggia arcade on +Z face (x from -6.2 to +2.8)
  const arcadeSpan = 9.0;
  const arcadeStartX = -6.2;
  const bayW = arcadeSpan / 6;
  // Recessed dark loggia backing + stone sill ledge
  addBox(g, arcadeSpan, 2.0, 0.35, arcadeStartX + arcadeSpan * 0.5, 7.1, arcadeZ - 0.1, glassMat, false, false);
  addBox(g, arcadeSpan + 0.6, 0.18, 0.36, arcadeStartX + arcadeSpan * 0.5, 6.02, arcadeZ + 0.08, trimStoneMat);
  // Dentil/eave cornice below the crenellated parapet
  addBox(g, wingW + 0.32, 0.22, 0.38, wingX, wingTopY - 0.12, arcadeZ + 0.12, roofMat);
  addBox(g, 0.38, 0.22, wingD + 0.32, wingX + wingW * 0.5 + 0.12, wingTopY - 0.12, wingZ, roofMat);

  // Engaged corner columns flanking the 6-bay arcade
  for (const cx of [arcadeStartX - 0.25, arcadeStartX + arcadeSpan + 0.25]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 5.2, 8), trimStoneMat);
    col.position.set(cx, 5.6, arcadeZ + 0.08);
    col.castShadow = true;
    g.add(col);
    addBox(g, 0.62, 0.35, 0.52, cx, 8.25, arcadeZ + 0.1, trimStoneMat);
  }
  // 5 slender intermediate columns + 6 round-arched spandrels
  for (let i = 0; i <= 6; i++) {
    const cx = arcadeStartX + i * bayW;
    if (i > 0 && i < 6) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 1.75, 8), trimStoneMat);
      col.position.set(cx, 6.95, arcadeZ + 0.08);
      g.add(col);
      addBox(g, 0.34, 0.16, 0.32, cx, 7.85, arcadeZ + 0.08, trimStoneMat);
    }
    if (i < 6) {
      const bx = cx + bayW * 0.5;
      addBox(g, bayW + 0.04, 0.38, 0.3, bx, 8.22, arcadeZ + 0.06, trimStoneMat);
      // Corner arch haunches to suggest round arches
      addBox(g, 0.32, 0.28, 0.26, cx + 0.2, 7.96, arcadeZ + 0.06, trimStoneMat);
      addBox(g, 0.32, 0.28, 0.26, cx + bayW - 0.2, 7.96, arcadeZ + 0.06, trimStoneMat);
    }
  }
  // Flanking small windows on +Z and +X faces of the arcade wing
  addBox(g, 1.0, 1.15, 0.14, 4.9, 7.3, arcadeZ + 0.04, glassMat, false, false);
  addBox(g, 1.0, 1.15, 0.14, -8.7, 7.3, arcadeZ + 0.04, glassMat, false, false);
  addBox(g, 0.14, 1.15, 1.1, wingX + wingW * 0.5 + 0.04, 7.3, wingZ + 0.8, glassMat, false, false);

  // =========================================================================
  // 4. CENTRAL SQUARE KEEP (TORRE DEL HOMENATGE, y = 1.8 .. 15.8 m)
  // =========================================================================
  const keepW = 9.4;
  const keepD = 9.4;
  const keepX = -2.2;
  const keepZ = 0.2;
  const keepTopY = 15.8;
  addBox(g, keepW, keepTopY - 1.8, keepD, keepX, (1.8 + keepTopY) * 0.5, keepZ, stuccoMat);

  // Keep crenellations on all 4 sides
  addCrenellations(g, 'x', keepX - keepW * 0.5 + 0.4, keepX + keepW * 0.5 - 0.4, keepTopY, keepZ + keepD * 0.5 - 0.22, 0.44, 0.9, 1.35, 0.45, 'square', stuccoMat, ironMat);
  addCrenellations(g, 'x', keepX - keepW * 0.5 + 0.4, keepX + keepW * 0.5 - 0.4, keepTopY, keepZ - keepD * 0.5 + 0.22, 0.44, 0.9, 1.35, 0.45, 'square', stuccoMat, ironMat);
  addCrenellations(g, 'z', keepZ - keepD * 0.5 + 0.4, keepZ + keepD * 0.5 - 0.4, keepTopY, keepX + keepW * 0.5 - 0.22, 0.44, 0.9, 1.35, 0.45, 'square', stuccoMat, ironMat);
  addCrenellations(g, 'z', keepZ - keepD * 0.5 + 0.4, keepZ + keepD * 0.5 - 0.4, keepTopY, keepX - keepW * 0.5 + 0.22, 0.44, 0.9, 1.35, 0.45, 'square', stuccoMat, ironMat);

  // Corbelled corner bartizans (garites) on SW & SE corners of keep
  addBartizan(g, keepX - keepW * 0.5, keepTopY - 1.8, keepZ + keepD * 0.5, 0.85, 2.5, stuccoMat, trimStoneMat, ironMat);
  addBartizan(g, keepX + keepW * 0.5, keepTopY - 1.8, keepZ + keepD * 0.5, 0.85, 2.5, stuccoMat, trimStoneMat, ironMat);

  // Two medieval stone chimneys with pyramidal caps on keep/main roofline
  for (const [cx, cz] of [[keepX + 3.6, keepZ + 2.8], [keepX + 4.2, keepZ - 3.6]]) {
    addBox(g, 1.0, 2.6, 1.0, cx, keepTopY + 0.2, cz, trimStoneMat);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.15, 4), trimStoneMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(cx, keepTopY + 2.05, cz);
    cap.castShadow = true;
    g.add(cap);
  }

  // =========================================================================
  // 5. RED-BRICK BELVEDERE LANTERN (TORRATXA, y = 15.8 .. 21.1 m)
  // =========================================================================
  const belX = keepX - 0.4;
  const belZ = keepZ - 0.4;
  const belBaseY = keepTopY;
  // Brick base plinth
  addBox(g, 4.4, 1.0, 4.4, belX, belBaseY + 0.5, belZ, brickMat);
  // 4 corner brick piers + white stone corner columns
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(g, 1.0, 3.1, 1.0, belX + sx * 1.55, belBaseY + 2.55, belZ + sz * 1.55, brickMat);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 3.0, 8), trimStoneMat);
      col.position.set(belX + sx * 2.02, belBaseY + 2.5, belZ + sz * 2.02);
      g.add(col);
    }
  }
  // Dark arched interior core
  addBox(g, 2.5, 2.8, 2.5, belX, belBaseY + 2.4, belZ, glassMat, false, false);
  // Brick entablature & corbelled cornice
  addBox(g, 4.6, 0.75, 4.6, belX, belBaseY + 4.45, belZ, brickMat);
  addBox(g, 4.9, 0.26, 4.9, belX, belBaseY + 4.88, belZ, trimStoneMat);
  // Brick crenellated parapet
  addCrenellations(g, 'x', belX - 2.1, belX + 2.1, belBaseY + 5.0, belZ + 2.05, 0.4, 0.75, 0.85, 0.45, 'square', brickMat, ironMat);
  addCrenellations(g, 'x', belX - 2.1, belX + 2.1, belBaseY + 5.0, belZ - 2.05, 0.4, 0.75, 0.85, 0.45, 'square', brickMat, ironMat);
  addCrenellations(g, 'z', belZ - 2.1, belZ + 2.1, belBaseY + 5.0, belX + 2.05, 0.4, 0.75, 0.85, 0.45, 'square', brickMat, ironMat);
  addCrenellations(g, 'z', belZ - 2.1, belZ + 2.1, belBaseY + 5.0, belX - 2.05, 0.4, 0.75, 0.85, 0.45, 'square', brickMat, ironMat);

  // Flagpole on top of belvedere
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.2, 6), ironMat);
  pole.position.set(belX, belBaseY + 7.1, belZ);
  g.add(pole);

  // =========================================================================
  // 6. NORTH-EAST ROUGH-STONE DEFENSIVE TOWER & ANNEX (z = -12.5 .. -8.5)
  // =========================================================================
  const stoneTowerW = 6.8;
  const stoneTowerH = 12.6;
  const stoneTowerD = 6.4;
  const stoneTowerX = 3.2;
  const stoneTowerZ = -11.4;
  addBox(g, stoneTowerW, stoneTowerH, stoneTowerD, stoneTowerX, stoneTowerH * 0.5, stoneTowerZ, stoneMat);
  addTiledRoof(g, stoneTowerW + 0.5, stoneTowerD + 0.5, 1.4, stoneTowerX, stoneTowerH - 0.1, stoneTowerZ, roofMat);

  // Vertical windows & 3 small attic vents on +X face of stone tower
  for (const wy of [4.8, 8.2]) {
    addBox(g, 0.16, 1.6, 1.05, stoneTowerX + stoneTowerW * 0.5 + 0.04, wy, stoneTowerZ, glassMat, false, false);
  }
  for (const vz of [stoneTowerZ - 1.7, stoneTowerZ, stoneTowerZ + 1.7]) {
    addBox(g, 0.14, 0.55, 0.45, stoneTowerX + stoneTowerW * 0.5 + 0.04, 11.4, vz, glassMat, false, false);
  }

  // Lower whitewashed courtyard annex extending -Z / +X
  addBox(g, 7.5, 5.2, 6.0, 8.6, 2.6, -12.6, stuccoMat);
  addTiledRoof(g, 7.9, 6.4, 1.3, 8.6, 5.2, -12.6, roofMat);

  // =========================================================================
  // 7. COURTYARD ENTRANCE GATE PIERS & GARDEN WALL (+X side, flush with terrace)
  // =========================================================================
  for (const gz of [5.4, 9.4]) {
    addBox(g, 0.85, 3.4, 0.85, 9.8, 3.5, gz, trimStoneMat);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.85, 4), trimStoneMat);
    fin.rotation.y = Math.PI / 4;
    fin.position.set(9.8, 5.62, gz);
    g.add(fin);
  }
  addBox(g, 0.12, 2.6, 3.2, 9.8, 3.1, 7.4, ironMat);
  addBox(g, 0.42, 1.9, 5.6, 9.8, 2.75, 2.2, stuccoMat);

  return g;
}
