import * as THREE from 'three';
import {
  makeBrickTexture,
  makeCanvasTex,
  makeTiledRoofTexture,
} from './LandmarkHelpers';

function makeAnisSignTexture(): THREE.CanvasTexture {
  return makeCanvasTex(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = '#e2d2ad';
    ctx.fillRect(0, 0, w, h);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Draw "ANIS DEL MONO" matching the iconic sea-facing wall lettering
    const drawWord = (text: string, x: number, y: number, font: string) => {
      ctx.font = font;
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#2d1c16';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = '#b92b22';
      ctx.fillText(text, x, y);
    };

    drawWord('ANIS', w * 0.25, h * 0.52, '900 94px "Arial Black", Impact, sans-serif');
    drawWord('DEL', w * 0.48, h * 0.54, '800 56px "Arial Black", Impact, sans-serif');
    drawWord('MONO', w * 0.73, h * 0.52, '900 94px "Arial Black", Impact, sans-serif');
  });
}

function makeMedallionTexture(polychrome: boolean): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.46;

    ctx.clearRect(0, 0, w, h);

    // Outer circular ring
    ctx.fillStyle = polychrome ? '#e8dcc0' : '#d8c59e';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    if (polychrome) {
      // Blue/red/yellow triangular border segments (ref3)
      const segs = 24;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        ctx.fillStyle = i % 3 === 0 ? '#2b5b84' : i % 3 === 1 ? '#b93829' : '#d9a441';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
        ctx.arc(cx, cy, r, a0, a1);
        ctx.lineTo(cx + Math.cos((a0 + a1) * 0.5) * (r * 0.82), cy + Math.sin((a0 + a1) * 0.5) * (r * 0.82));
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#efe5cb';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.lineWidth = 6;
    ctx.strokeStyle = polychrome ? '#7a3322' : '#9d865c';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
    ctx.stroke();

    // Stylized silhouette of the Anis del Mono figure + bottle
    ctx.fillStyle = polychrome ? '#6c4d38' : '#b29b70';
    ctx.beginPath();
    ctx.arc(cx, cy - 18, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - 4, cy + 20, 30, 24, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Scroll & label band
    ctx.fillStyle = polychrome ? '#8c2d20' : '#9d865c';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MARCA DE FABRICA', cx, cy + 62);
  });
}

function addBox(
  g: THREE.Group,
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
  g.add(m);
  return m;
}

function addGablePrism(
  g: THREE.Group,
  width: number,
  ridgeH: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rotY = 0
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, ridgeH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

function addModernistArchedBay(
  g: THREE.Group,
  cx: number,
  zFront: number,
  stuccoMat: THREE.Material,
  terraMat: THREE.Material,
  ochreMat: THREE.Material,
  glassMat: THREE.Material,
  ironMat: THREE.Material
): void {
  const bayW = 14.0;
  const wallH = 9.4;

  // Stepped gable pediment above wall (y = 9.4..12.6), meeting at x = 0 in a V-valley
  addGablePrism(g, bayW, 3.2, 0.55, cx, wallH, zFront - 0.28, stuccoMat);
  // Flat rectangular stepped crest at top of gable
  addBox(g, 2.8, 1.05, 0.62, cx, wallH + 2.85, zFront - 0.28, stuccoMat);
  addBox(g, 3.1, 0.24, 0.72, cx, wallH + 3.42, zFront - 0.28, terraMat);

  // Sloped terracotta gable coping
  const slopeLen = Math.hypot(bayW / 2 - 1.25, 2.7);
  const slopeAng = Math.atan2(2.7, bayW / 2 - 1.25);
  for (const side of [-1, 1]) {
    const coping = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.24, 0.72), terraMat);
    coping.position.set(cx + side * (bayW / 4 + 0.62), wallH + 1.48, zFront - 0.28);
    coping.rotation.z = -side * slopeAng;
    coping.castShadow = true;
    g.add(coping);
  }

  // Small oculus vent under crest
  const oculus = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 10), ironMat);
  oculus.rotation.x = Math.PI / 2;
  oculus.position.set(cx, wallH + 1.95, zFront + 0.02);
  g.add(oculus);

  // Curved terracotta hood-moulding above the tripartite arch
  const hoodGeo = new THREE.TorusGeometry(3.85, 0.22, 5, 14, Math.PI * 0.68);
  const hood = new THREE.Mesh(hoodGeo, terraMat);
  hood.position.set(cx, 7.35, zFront + 0.08);
  hood.rotation.z = Math.PI * 0.16;
  g.add(hood);

  // Large semicircular arched tripartite window (centered at y = 6.2)
  const archR = 3.1;
  const archCenterY = 6.2;

  const archGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(archR, archR, 0.18, 14, 1, false, 0, Math.PI),
    glassMat
  );
  archGlass.rotation.z = Math.PI / 2;
  archGlass.rotation.y = Math.PI / 2;
  archGlass.position.set(cx, archCenterY, zFront - 0.02);
  g.add(archGlass);

  // Lower rectangular part of tripartite window
  addBox(g, archR * 2, 1.35, 0.18, cx, archCenterY - 0.67, zFront - 0.02, glassMat, false);

  // Outer arch surround
  const archFrame = new THREE.Mesh(new THREE.TorusGeometry(archR + 0.16, 0.2, 5, 14, Math.PI), terraMat);
  archFrame.position.set(cx, archCenterY, zFront + 0.08);
  g.add(archFrame);

  // Vertical terracotta mullions dividing the tripartite window into 3 lights
  for (const mx of [-1.05, 1.05]) {
    addBox(g, 0.34, 4.1, 0.28, cx + mx, archCenterY + 0.85, zFront + 0.08, terraMat);
    addBox(g, 0.48, 0.24, 0.34, cx + mx, archCenterY + 2.15, zFront + 0.1, ochreMat);
  }
  // Sill & pilaster frieze below tripartite window (y = 3.9..4.9)
  addBox(g, bayW - 2.2, 0.26, 0.3, cx, 4.82, zFront + 0.08, terraMat);
  addBox(g, bayW - 2.4, 0.22, 0.24, cx, 3.65, zFront + 0.06, ochreMat);
  for (const px of [-3.4, -1.1, 1.1, 3.4]) {
    addBox(g, 0.42, 1.15, 0.26, cx + px, 4.24, zFront + 0.08, ochreMat);
  }

  // Ground-floor paired rectangular windows
  for (const wx of [-2.4, -0.8, 0.8, 2.4]) {
    addBox(g, 1.05, 1.85, 0.16, cx + wx, 1.95, zFront - 0.02, glassMat, false);
    addBox(g, 1.2, 0.14, 0.22, cx + wx, 2.92, zFront + 0.04, terraMat);
  }
}

export function createFabricaAnisMono(): THREE.Group {
  const g = new THREE.Group();

  const brickTex = makeBrickTexture('#9e4332', '#d6cbb8', 4, 3);
  const roofTex = makeTiledRoofTexture();
  const signTex = makeAnisSignTexture();
  const polyMedallionTex = makeMedallionTexture(true);
  const reliefMedallionTex = makeMedallionTexture(false);

  const stuccoMat = new THREE.MeshStandardMaterial({ color: '#e2d2ad', roughness: 0.86 });
  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.85 });
  const terraMat = new THREE.MeshStandardMaterial({ color: '#8c3825', roughness: 0.78 });
  const ochreMat = new THREE.MeshStandardMaterial({ color: '#b89258', roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.82 });
  const naveRoofMat = new THREE.MeshStandardMaterial({ color: '#8f8879', roughness: 0.78 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2634', roughness: 0.25, metalness: 0.35 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#22262b', roughness: 0.55, metalness: 0.65 });
  const copperMat = new THREE.MeshStandardMaterial({ color: '#c86d3b', roughness: 0.3, metalness: 0.82 });
  const courtyardFloorMat = new THREE.MeshStandardMaterial({ color: '#8d8374', roughness: 0.92 });
  const creamBandMat = new THREE.MeshStandardMaterial({ color: '#e5d8b8', roughness: 0.82 });

  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.84 });
  const polyMedallionMat = new THREE.MeshStandardMaterial({
    map: polyMedallionTex,
    roughness: 0.55,
    transparent: true,
  });
  const reliefMedallionMat = new THREE.MeshStandardMaterial({
    map: reliefMedallionTex,
    roughness: 0.82,
    transparent: true,
  });

  const fg = new THREE.Group();
  fg.scale.set(1.78, 1.15, 2.08);
  g.add(fg);

  // =========================================================================
  // 1. SEA-FACING MAIN INDUSTRIAL NAVE (Passeig Marítim side, -Z)
  //    x: -21.5 .. +13.5 (35 m), z: -15.5 .. -3.5 (12 m), wall H = 8.4 m
  // =========================================================================
  const naveW = 35.0;
  const naveD = 12.0;
  const naveX = -4.0;
  const naveZ = -9.5;
  const naveH = 8.4;

  addBox(fg, naveW, naveH, naveD, naveX, naveH / 2, naveZ, stuccoMat);
  // Base plinth along sea facade
  addBox(fg, naveW + 0.2, 1.15, naveD + 0.2, naveX, 0.58, naveZ, ochreMat);

  // Giant "ANIS DEL MONO" sign on the sea-facing (-Z) wall
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(25.0, 3.6), signMat);
  signMesh.position.set(naveX, 5.2, naveZ - naveD / 2 - 0.05);
  signMesh.rotation.y = Math.PI;
  fg.add(signMesh);

  // Small rectangular windows & loading doors along the sea-facing base
  for (let wx = -17.5; wx <= 9.5; wx += 5.4) {
    addBox(fg, 1.4, 1.5, 0.16, wx, 2.0, naveZ - naveD / 2 - 0.03, glassMat, false);
    addBox(fg, 1.6, 0.14, 0.2, wx, 2.8, naveZ - naveD / 2 - 0.04, terraMat);
  }

  // Pitched roof + raised clerestory monitor ridge
  addGablePrism(fg, naveD + 0.5, 2.8, naveW + 0.4, naveX, naveH, naveZ, naveRoofMat, Math.PI / 2);
  addBox(fg, naveW - 3.0, 1.1, 2.8, naveX, naveH + 2.55, naveZ, naveRoofMat);
  addBox(fg, naveW - 3.4, 0.55, 2.9, naveX, naveH + 2.45, naveZ, glassMat, false);

  // =========================================================================
  // 2. SW GABLED WING (Carrer de l'Estrop / sea corner, +X)
  //    x: +13.5 .. +21.5 (8 m), z: -15.5 .. +1.5 (17 m), wall H = 8.4 m
  // =========================================================================
  const swX = 17.5;
  const swZ = -7.0;
  const swW = 8.0;
  const swD = 17.0;
  addBox(fg, swW, naveH, swD, swX, naveH / 2, swZ, stuccoMat);
  addBox(fg, swW + 0.2, 1.15, swD + 0.2, swX, 0.58, swZ, ochreMat);
  addGablePrism(fg, swW + 0.1, 2.9, swD - 0.2, swX, naveH, swZ, stuccoMat);
  addGablePrism(fg, swW + 0.6, 3.1, swD + 0.4, swX, naveH + 0.22, swZ, roofMat);

  // Relief medallion on the SW sea-facing gable (visible in ref1.jpg left)
  const swMedallion = new THREE.Mesh(new THREE.CircleGeometry(1.15, 16), reliefMedallionMat);
  swMedallion.position.set(swX, naveH + 1.15, swZ - swD / 2 - 0.18);
  swMedallion.rotation.y = Math.PI;
  fg.add(swMedallion);

  // Pair of horizontal slit windows below the SW gable
  for (const wx of [swX - 1.8, swX + 1.8]) {
    addBox(fg, 1.6, 0.75, 0.16, wx, 5.8, swZ - swD / 2 - 0.04, glassMat, false);
  }

  // =========================================================================
  // 3. MODERNIST TWIN-GABLE STREET PAVILION (c/ d'Eduard Maristany, 115, +Z)
  //    x: -14.0 .. +14.0 (28 m), z: +4.5 .. +15.5 (11 m), wall H = 9.4 m
  // =========================================================================
  const pavW = 28.0;
  const pavD = 11.0;
  const pavZ = 10.0;
  const pavH = 9.4;
  const zFront = pavZ + pavD / 2;

  addBox(fg, pavW, pavH, pavD, 0, pavH / 2, pavZ, stuccoMat);
  addBox(fg, pavW + 0.2, 1.15, pavD + 0.2, 0, 0.58, pavZ, ochreMat);

  // Twin symmetrical modernist bays (x = -7.0 and x = +7.0)
  addModernistArchedBay(fg, -7.0, zFront, stuccoMat, terraMat, ochreMat, glassMat, ironMat);
  addModernistArchedBay(fg, 7.0, zFront, stuccoMat, terraMat, ochreMat, glassMat, ironMat);

  // Side windows & terracotta stringcourses on the east/west pavilion flanks (x = ±14.0)
  for (const sx of [-pavW / 2, pavW / 2]) {
    addBox(fg, 0.24, 0.24, pavD + 0.2, sx, 4.82, pavZ, terraMat);
    addBox(fg, 0.22, 0.2, pavD + 0.2, sx, 9.3, pavZ, terraMat);
    for (const wz of [pavZ - 2.8, pavZ + 2.8]) {
      addBox(fg, 0.16, 2.2, 1.35, sx + Math.sign(sx) * 0.02, 6.4, wz, glassMat, false);
      addBox(fg, 0.22, 0.16, 1.5, sx + Math.sign(sx) * 0.04, 7.55, wz, terraMat);
      addBox(fg, 0.16, 1.8, 1.2, sx + Math.sign(sx) * 0.02, 2.1, wz, glassMat, false);
    }
  }

  // Central connector bay with terracotta cornices & polychrome medallion (ref3.jpg)
  addBox(fg, 4.4, 0.28, 0.3, 0, 4.82, zFront + 0.08, terraMat);
  addBox(fg, 4.4, 0.24, 0.24, 0, 3.65, zFront + 0.06, ochreMat);

  const frontMedallion = new THREE.Mesh(new THREE.CircleGeometry(1.55, 20), polyMedallionMat);
  frontMedallion.position.set(0, 8.2, zFront + 0.12);
  fg.add(frontMedallion);

  // Main street entrance gate in central bay
  addBox(fg, 2.8, 3.2, 0.25, 0, 1.6, zFront - 0.02, ironMat);
  addBox(fg, 3.2, 0.28, 0.35, 0, 3.3, zFront + 0.06, terraMat);

  // Pitched tiled roofs behind the twin gables
  for (const gx of [-7.0, 7.0]) {
    addGablePrism(fg, 13.6, 3.0, pavD - 0.6, gx, pavH + 0.15, pavZ, roofMat);
  }

  // =========================================================================
  // 4. CENTRAL COURTYARD & DISTILLATION PORTICO WITH COPPER ALAMBIQUES
  //    x: -21.5 .. +13.5, z: -3.5 .. +4.5
  // =========================================================================
  addBox(fg, 42.5, 0.14, 9.0, 0, 0.07, 0.5, courtyardFloorMat, false, true);

  // Red-brick courtyard perimeter walls (NE & SW) with terracotta coping
  addBox(fg, 0.6, 4.2, 19.0, -21.2, 2.1, 5.7, brickMat);
  addBox(fg, 0.75, 0.24, 19.2, -21.2, 4.3, 5.7, terraMat);
  addBox(fg, 0.6, 4.2, 14.0, 21.2, 2.1, 8.5, brickMat);
  addBox(fg, 0.75, 0.24, 14.2, 21.2, 4.3, 8.5, terraMat);

  // Arched brick courtyard walls & wrought-iron gates closing NE & SW street corners
  addBox(fg, 7.5, 4.2, 0.6, -17.7, 2.1, 15.2, brickMat);
  addBox(fg, 7.7, 0.24, 0.75, -17.7, 4.3, 15.2, terraMat);
  addBox(fg, 3.2, 3.4, 0.15, -17.7, 1.7, 15.2, ironMat);

  addBox(fg, 7.5, 4.2, 0.6, 17.7, 2.1, 15.2, brickMat);
  addBox(fg, 7.7, 0.24, 0.75, 17.7, 4.3, 15.2, terraMat);
  addBox(fg, 0.9, 4.6, 0.9, 21.2, 2.3, 15.2, brickMat);
  addBox(fg, 0.9, 4.6, 0.9, -21.2, 2.3, 15.2, brickMat);

  // Open-sided courtyard distillation portico housing 4 visible copper alambiques
  addBox(fg, 18.0, 0.25, 4.2, -2.0, 4.4, 2.2, roofMat);
  for (const px of [-10.0, -4.5, 1.0, 6.5, 10.0]) {
    addBox(fg, 0.45, 4.4, 0.45, px, 2.2, 0.3, brickMat);
  }
  for (const ax of [-7.5, -3.5, 0.5, 4.5]) {
    // Brick furnace base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 1.1, 10), brickMat);
    base.position.set(ax, 0.55, 2.0);
    base.castShadow = true;
    fg.add(base);
    // Copper pot still belly & swan-neck dome
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.88, 10, 8), copperMat);
    belly.position.set(ax, 1.65, 2.0);
    belly.castShadow = true;
    fg.add(belly);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.48, 1.15, 8), copperMat);
    neck.position.set(ax, 2.65, 2.0);
    fg.add(neck);
  }

  // =========================================================================
  // 5. TALL INDUSTRIAL BRICK CHIMNEY (Xemeneia, SW courtyard at x=+29.0, z=+10.0)
  // =========================================================================
  const chX = 29.0;
  const chZ = 10.0;

  // Square brick pedestal base (y = 0..5.6 m)
  addBox(g, 3.2, 5.6, 3.2, chX, 2.8, chZ, brickMat);
  addBox(g, 3.5, 0.35, 3.5, chX, 5.65, chZ, creamBandMat);

  // Tapered octagonal/10-sided brick shaft (y = 5.6..28.5 m)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.25, 22.9, 10), brickMat);
  shaft.position.set(chX, 5.6 + 11.45, chZ);
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  // Cream/stone horizontal banding rings up the chimney (matching ref1.jpg)
  for (let i = 0; i < 6; i++) {
    const ry = 8.4 + i * 3.4;
    const t = (ry - 5.6) / 22.9;
    const rr = 1.25 * (1 - t) + 0.72 * t + 0.08;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.32, 10), creamBandMat);
    ring.position.set(chX, ry, chZ);
    g.add(ring);
  }

  // Flared corbelled brick crown at top (y = 28.5..29.8 m)
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.74, 1.1, 10), brickMat);
  crown.position.set(chX, 29.05, chZ);
  crown.castShadow = true;
  g.add(crown);
  const crownCap = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.25, 10), creamBandMat);
  crownCap.position.set(chX, 29.7, chZ);
  g.add(crownCap);
  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.2, 8), ironMat);
  flue.position.set(chX, 29.78, chZ);
  g.add(flue);

  return g;
}
