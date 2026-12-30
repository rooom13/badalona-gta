import * as THREE from 'three';

function makeStuccoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d4c6ad';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle modernist weathered plaster mottling
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const r = 4 + (i % 10);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(182, 165, 138, 0.16)' : 'rgba(235, 226, 208, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBrickTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a44a35';
  ctx.fillRect(0, 0, 128, 128);
  const rowH = 8;
  for (let row = 0; row < 16; row++) {
    const y = row * rowH;
    ctx.fillStyle = '#c8bca8';
    ctx.fillRect(0, y, 128, 1.5);
    const offset = (row % 2) * 10;
    for (let x = offset; x < 128; x += 20) {
      ctx.fillRect(x, y, 1.5, rowH);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoofTileTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9e4b34';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 8) {
    ctx.fillStyle = (x / 8) % 2 === 0 ? '#853c28' : '#b2583e';
    ctx.fillRect(x, 0, 5, 128);
  }
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = 'rgba(40, 15, 10, 0.25)';
    ctx.fillRect(0, y, 128, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addWindowWithGrille(
  g: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  w: number,
  h: number,
  glassMat: THREE.Material,
  trimMat: THREE.Material,
  ironMat: THREE.Material,
  withGrille = true
): void {
  const win = new THREE.Group();
  win.position.set(x, y, z);
  win.rotation.y = rotY;

  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.1), trimMat);
  frame.castShadow = true;
  frame.receiveShadow = true;
  win.add(frame);

  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), glassMat);
  pane.position.z = 0.01;
  win.add(pane);

  if (withGrille) {
    for (const bx of [-w * 0.28, 0, w * 0.28]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, h + 0.06, 0.04), ironMat);
      bar.position.set(bx, 0, 0.09);
      win.add(bar);
    }
    const belly = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.05, 0.12), ironMat);
    belly.position.set(0, -h * 0.38, 0.11);
    win.add(belly);
  }

  g.add(win);
}

/**
 * Casa Pere Busquets / Can Giralt (1914, Joan Amigó i Barriga)
 * c/ del Temple, 25 / Via Augusta, Badalona (BCIL)
 * Local +Z faces the corner intersection (rotated PI on map to face North).
 */
export function createCasaPereBusquets(): THREE.Group {
  const g = new THREE.Group();

  const stuccoMat = new THREE.MeshStandardMaterial({ map: makeStuccoTexture(), roughness: 0.86 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#b3aa99', roughness: 0.9 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#c4b69b', roughness: 0.8 });
  const brickMat = new THREE.MeshStandardMaterial({ map: makeBrickTexture(), roughness: 0.84 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeRoofTileTexture(), roughness: 0.78 });
  const greenTileMat = new THREE.MeshStandardMaterial({ color: '#1e6b50', roughness: 0.42, metalness: 0.12 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#273840', roughness: 0.22, metalness: 0.55 });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#3b251b', roughness: 0.72 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#23201e', roughness: 0.52, metalness: 0.72 });

  // 1. Main villa footprint (local +Z = corner gable facing intersection)
  // Chamfered 5-sided front + rectangular rear: ~14.4m wide x 13.8m deep
  const shape = new THREE.Shape();
  shape.moveTo(-6.8, -6.6);
  shape.lineTo(6.8, -6.6);
  shape.lineTo(6.8, 3.6);
  shape.lineTo(3.4, 6.8);
  shape.lineTo(-3.4, 6.8);
  shape.lineTo(-6.8, 3.6);
  shape.closePath();

  const plinthGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.95, bevelEnabled: false });
  plinthGeo.rotateX(-Math.PI / 2);
  // Note: rotateX(-PI/2) maps shape +Y -> -Z, so mirror Z by rotating Y = PI
  plinthGeo.rotateY(Math.PI);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: 7.05, bevelEnabled: false });
  bodyGeo.rotateX(-Math.PI / 2);
  bodyGeo.rotateY(Math.PI);
  const body = new THREE.Mesh(bodyGeo, stuccoMat);
  body.position.y = 0.95;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Subtle cornice band around main volume (y = 8.0)
  const corniceGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false });
  corniceGeo.rotateX(-Math.PI / 2);
  corniceGeo.rotateY(Math.PI);
  const cornice = new THREE.Mesh(corniceGeo, trimMat);
  cornice.position.y = 7.95;
  cornice.scale.set(1.025, 1, 1.025);
  cornice.castShadow = true;
  g.add(cornice);

  // 2. Front corner entrance steps & arched doorway (+Z face at z = 6.8)
  for (let s = 0; s < 4; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.8 - s * 0.15, 0.22, 1.2 - s * 0.22), plinthMat);
    step.position.set(0, 0.11 + s * 0.22, 7.15 - s * 0.1);
    step.castShadow = true;
    step.receiveShadow = true;
    g.add(step);
  }
  const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.18, 12), doorMat);
  doorArch.rotation.x = Math.PI / 2;
  doorArch.position.set(0, 2.7, 6.82);
  g.add(doorArch);
  const doorRect = new THREE.Mesh(new THREE.BoxGeometry(1.64, 1.9, 0.18), doorMat);
  doorRect.position.set(0, 1.75, 6.82);
  g.add(doorRect);
  const doorSurround = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.9, 0.12), trimMat);
  doorSurround.position.set(0, 2.3, 6.79);
  g.add(doorSurround);

  // 3. Wrap-around First Floor Balcony (y = 4.55)
  const balcShape = new THREE.Shape();
  balcShape.moveTo(-7.55, 0.5);
  balcShape.lineTo(-7.55, 3.85);
  balcShape.lineTo(-3.75, 7.55);
  balcShape.lineTo(3.75, 7.55);
  balcShape.lineTo(7.55, 3.85);
  balcShape.lineTo(7.55, 0.5);
  balcShape.lineTo(6.6, 0.5);
  balcShape.lineTo(6.6, 3.5);
  balcShape.lineTo(3.3, 6.6);
  balcShape.lineTo(-3.3, 6.6);
  balcShape.lineTo(-6.6, 3.5);
  balcShape.lineTo(-6.6, 0.5);
  balcShape.closePath();

  const balcGeo = new THREE.ExtrudeGeometry(balcShape, { depth: 0.18, bevelEnabled: false });
  balcGeo.rotateX(-Math.PI / 2);
  balcGeo.rotateY(Math.PI);
  const balcSlab = new THREE.Mesh(balcGeo, plinthMat);
  balcSlab.position.y = 4.45;
  balcSlab.castShadow = true;
  balcSlab.receiveShadow = true;
  g.add(balcSlab);

  // Balcony railing segments along the 5 front/side spans
  const railSpans: [number, number, number, number][] = [
    [-7.5, -0.5, -7.5, -3.85],
    [-7.5, -3.85, -3.75, -7.5],
    [-3.75, -7.5, 3.75, -7.5],
    [3.75, -7.5, 7.5, -3.85],
    [7.5, -3.85, 7.5, -0.5],
  ];
  for (const [x1, z1, x2, z2] of railSpans) {
    // Flip Z to match rotateY(PI)
    const az1 = -z1;
    const az2 = -z2;
    const dx = x2 - x1;
    const dz = az2 - az1;
    const len = Math.hypot(dx, dz);
    const ang = -Math.atan2(dz, dx);
    const mx = (x1 + x2) * 0.5;
    const mz = (az1 + az2) * 0.5;

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), ironMat);
    topRail.position.set(mx, 5.55, mz);
    topRail.rotation.y = ang;
    g.add(topRail);

    const posts = Math.max(3, Math.round(len / 0.55));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.96, 0.035), ironMat);
      post.position.set(x1 + dx * t, 5.08, az1 + dz * t);
      g.add(post);
    }
  }

  // 4. First Floor Ornate Portal & Windows
  // Center trilobed portal (+Z)
  const portalHood = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 0.16), trimMat);
  portalHood.position.set(0, 6.15, 6.82);
  g.add(portalHood);
  const portalCrest = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.05, 4), trimMat);
  portalCrest.rotation.y = Math.PI / 4;
  portalCrest.scale.set(1.2, 1, 0.25);
  portalCrest.position.set(0, 7.9, 6.86);
  g.add(portalCrest);
  const portalDoor = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.55, 0.18), doorMat);
  portalDoor.position.set(0, 5.9, 6.84);
  g.add(portalDoor);

  // Flanking angled chamfer windows (45 deg)
  for (const sx of [-1, 1]) {
    addWindowWithGrille(g, sx * 5.1, 6.1, 5.2, sx * (Math.PI / 4), 0.72, 1.85, glassMat, trimMat, ironMat, false);
    addWindowWithGrille(g, sx * 5.1, 2.6, 5.2, sx * (Math.PI / 4), 0.68, 1.9, glassMat, trimMat, ironMat, true);
  }

  // Side street facades (+X = Via Augusta, -X = Temple): triplets on ground floor + balcony doors above
  for (const sx of [-1, 1]) {
    const faceRot = sx * (Math.PI / 2);
    for (const wz of [2.4, 1.15, -0.1]) {
      addWindowWithGrille(g, sx * 6.82, 2.55, wz, faceRot, 0.68, 2.05, glassMat, trimMat, ironMat, true);
    }
    // Semi-basement barred windows
    for (const wz of [1.8, -0.2]) {
      addWindowWithGrille(g, sx * 6.82, 0.55, wz, faceRot, 1.1, 0.45, glassMat, trimMat, ironMat, true);
    }
    // First-floor balcony door
    addWindowWithGrille(g, sx * 6.82, 5.95, 1.5, faceRot, 1.35, 2.55, doorMat, trimMat, ironMat, false);
    // Attic triplet windows
    for (const wz of [2.2, 1.3, 0.4]) {
      addWindowWithGrille(g, sx * 6.82, 7.65, wz, faceRot, 0.48, 0.88, glassMat, trimMat, ironMat, false);
    }
  }

  // 5. Green-glazed ceramic eave canopy (ràfec) on Via Augusta side (+X, z = -1.2..-3.6)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 2.6), greenTileMat);
  canopy.position.set(7.45, 6.75, -2.1);
  canopy.rotation.z = -0.35;
  canopy.castShadow = true;
  g.add(canopy);
  for (const cz of [-1.1, -3.1]) {
    const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.22), trimMat);
    corbel.position.set(7.15, 6.45, cz);
    g.add(corbel);
  }

  // 6. Stepped / Ogee Modernist Front Gable (Capcer) at z = 6.65
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-3.4, 0);
  gableShape.lineTo(3.4, 0);
  gableShape.lineTo(3.4, 1.0);
  gableShape.lineTo(2.4, 1.3);
  gableShape.quadraticCurveTo(1.2, 2.1, 0.45, 3.25);
  gableShape.quadraticCurveTo(0, 3.7, -0.45, 3.25);
  gableShape.quadraticCurveTo(-1.2, 2.1, -2.4, 1.3);
  gableShape.lineTo(-3.4, 1.0);
  gableShape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.45, bevelEnabled: false });
  const gable = new THREE.Mesh(gableGeo, stuccoMat);
  gable.position.set(0, 8.0, 6.38);
  gable.castShadow = true;
  gable.receiveShadow = true;
  g.add(gable);

  // Green glazed tile coping on gable crest
  const crestTile = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.3, 0.56), greenTileMat);
  crestTile.position.set(0, 11.45, 6.6);
  g.add(crestTile);
  for (const sx of [-1, 1]) {
    const slopeTile = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.18, 0.54), greenTileMat);
    slopeTile.position.set(sx * 1.45, 10.1, 6.6);
    slopeTile.rotation.z = -sx * 0.72;
    g.add(slopeTile);
  }

  // 2x2 attic windows in the front gable
  for (const wx of [-0.46, 0.46]) {
    for (const wy of [8.75, 9.75]) {
      addWindowWithGrille(g, wx, wy, 6.84, 0, 0.48, 0.72, glassMat, trimMat, ironMat, false);
    }
  }

  // 7. Pitched Terracotta Roof behind the front gable (z = -0.5..6.35)
  for (const sx of [-1, 1]) {
    const pitch = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 6.8), roofMat);
    pitch.position.set(sx * 1.75, 9.25, 3.0);
    pitch.rotation.z = -sx * 0.52;
    pitch.castShadow = true;
    pitch.receiveShadow = true;
    g.add(pitch);
  }
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 6.9), roofMat);
  ridge.position.set(0, 10.35, 3.0);
  g.add(ridge);

  // 8. Rear Brick & Stucco Staircase Tower (Torre-Mirador) at (0, -1.6)
  const towerBase = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.8, 3.0), stuccoMat);
  towerBase.position.set(0, 9.4, -1.6);
  towerBase.castShadow = true;
  towerBase.receiveShadow = true;
  g.add(towerBase);

  const towerBrick = new THREE.Mesh(new THREE.BoxGeometry(2.96, 1.85, 2.96), brickMat);
  towerBrick.position.set(0, 11.72, -1.6);
  towerBrick.castShadow = true;
  g.add(towerBrick);

  const towerCornice = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.34, 3.65), plinthMat);
  towerCornice.position.set(0, 12.82, -1.6);
  towerCornice.castShadow = true;
  g.add(towerCornice);

  // 4 corner brick pinnacles on tower top
  for (const px of [-1.25, 1.25]) {
    for (const pz of [-1.25, 1.25]) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 0.42), brickMat);
      pin.position.set(px, 13.45, -1.6 + pz);
      pin.castShadow = true;
      g.add(pin);
    }
  }

  // 9. Rear Terraced Volume Parapets & Iron Railings (z = -6.6..-0.6)
  const rearParapetPosts: [number, number][] = [
    [-6.6, -0.6],
    [-6.6, -3.6],
    [-6.6, -6.4],
    [0, -6.4],
    [6.6, -6.4],
    [6.6, -3.6],
    [6.6, -0.6],
  ];
  for (const [px, pz] of rearParapetPosts) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.15, 0.5), brickMat);
    pier.position.set(px, 8.55, pz);
    pier.castShadow = true;
    g.add(pier);
  }
  const rearRailL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 5.8), ironMat);
  rearRailL.position.set(-6.6, 8.48, -3.5);
  g.add(rearRailL);
  const rearRailR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 5.8), ironMat);
  rearRailR.position.set(6.6, 8.48, -3.5);
  g.add(rearRailR);
  const rearRailB = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.72, 0.06), ironMat);
  rearRailB.position.set(0, 8.48, -6.4);
  g.add(rearRailB);

  return g;
}
