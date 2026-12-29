import * as THREE from 'three';
import {
  makeBrickTexture,
  makeAshlarTexture,
  makeClockTexture,
  makeCanvasTex,
} from './LandmarkHelpers';

/**
 * Església de Sant Josep de Badalona (1920–1945, Joan Amigó i Barriga).
 * Historicist Neo-Gothic brick church on Plaça de Sant Josep / Av. Sant Ignasi de Loiola.
 * 1:1 metric scale, centered at (0, 0, 0), ground base y = 0, front facade facing +Z,
 * campanar on the right (+X) side.
 */
export function createSantJosep(): THREE.Group {
  const g = new THREE.Group();

  // Warm Catalan buff-ochre brick (obra vista) & Vinaixa stone trim
  const brickTex = makeBrickTexture('#b38b61', '#cfc0a6', 6, 4);
  const brickWallTex = makeBrickTexture('#a47d54', '#c9baa0', 10, 5);
  const darkBrickTex = makeBrickTexture('#8e6945', '#b8a88e', 4, 3);
  const stoneTex = makeAshlarTexture('#d6cab2', '#b8ab92', 3, 2);
  const roofTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8b684b';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 24) {
        const s = Math.sin(x * 0.21 + y * 0.37) * 14;
        ctx.fillStyle = `rgb(${Math.round(142 + s)}, ${Math.round(104 + s * 0.7)}, ${Math.round(74 + s * 0.5)})`;
        ctx.fillRect(x + 1, y + 1, 22, 13);
        ctx.fillStyle = 'rgba(45,28,16,0.25)';
        ctx.fillRect(x, y + 14, 24, 2);
      }
    }
  }, 4, 3);
  const clockTex = makeClockTexture();

  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.86 });
  const brickWallMat = new THREE.MeshStandardMaterial({ map: brickWallTex, roughness: 0.88 });
  const darkBrickMat = new THREE.MeshStandardMaterial({ map: darkBrickTex, roughness: 0.9 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#232930',
    roughness: 0.25,
    metalness: 0.18,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: '#383d42',
    roughness: 0.65,
    metalness: 0.15,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#22252a',
    roughness: 0.45,
    metalness: 0.7,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#6b5839',
    roughness: 0.4,
    metalness: 0.75,
  });
  const clockMat = new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.55 });
  const lowWallBrickMat = new THREE.MeshStandardMaterial({ color: '#9c6649', roughness: 0.88 });

  const box = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    cast = true,
    receive = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    g.add(m);
    return m;
  };

  /** Adds a pointed/round-arched recessed window or portal on a +Z/-Z/+X/-X face */
  const addArchOpening = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
    fillMat: THREE.Material,
    withStoneSill = true,
    withMullion = true
  ) => {
    const og = new THREE.Group();
    og.position.set(x, y, z);
    og.rotation.y = rotY;

    const archR = w * 0.5;
    const rectH = Math.max(0.4, h - archR);

    const rect = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, rectH, 0.22), fillMat);
    rect.position.set(0, -archR * 0.5, 0.02);
    og.add(rect);

    const arch = new THREE.Mesh(
      new THREE.CylinderGeometry(archR * 0.86, archR * 0.86, 0.22, 8, 1, false, 0, Math.PI),
      fillMat
    );
    arch.rotation.x = Math.PI * 0.5;
    arch.rotation.z = Math.PI * 0.5;
    arch.position.set(0, rectH * 0.5 - archR * 0.5, 0.02);
    og.add(arch);

    // Brick archivolt hood
    const hood = new THREE.Mesh(new THREE.TorusGeometry(archR * 0.96, 0.12, 4, 8, Math.PI), darkBrickMat);
    hood.position.set(0, rectH * 0.5 - archR * 0.5, 0.11);
    og.add(hood);

    for (const sx of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.16, rectH, 0.24), darkBrickMat);
      jamb.position.set(sx * w * 0.48, -archR * 0.5, 0.06);
      og.add(jamb);
    }

    if (withStoneSill) {
      const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, 0.16, 0.3), stoneMat);
      sill.position.set(0, -h * 0.5 - 0.04, 0.1);
      og.add(sill);
    }

    if (withMullion) {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h * 0.85, 0.24), stoneMat);
      vBar.position.set(0, -0.05, 0.05);
      og.add(vBar);
    }

    g.add(og);
  };

  /** Helper for a pitched gable roof prism along Z */
  const addGablePrism = (
    w: number,
    wallH: number,
    ridgeH: number,
    lenZ: number,
    cx: number,
    cz: number,
    wallMat: THREE.Material,
    addRoofSlopes = true
  ) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w * 0.5, 0);
    shape.lineTo(w * 0.5, 0);
    shape.lineTo(w * 0.5, wallH);
    shape.lineTo(0, ridgeH);
    shape.lineTo(-w * 0.5, wallH);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: lenZ, bevelEnabled: false });
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.set(cx, 0, cz - lenZ * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    if (addRoofSlopes) {
      const halfW = w * 0.5 + 0.35;
      const dy = ridgeH - wallH;
      const slopeLen = Math.hypot(halfW, dy);
      const angle = Math.atan2(dy, halfW);
      for (const sx of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.28, lenZ + 0.6), roofMat);
        slope.position.set(cx + sx * halfW * 0.5, (wallH + ridgeH) * 0.5 + 0.08, cz);
        slope.rotation.z = -sx * angle;
        slope.castShadow = true;
        slope.receiveShadow = true;
        g.add(slope);
      }
    }
  };

  // =========================================================================
  // 1. CENTRAL NAVE (10 m wide, 32 m long, x = -10.5..-0.5, z = -14..+18)
  // =========================================================================
  const naveCX = -5.5;
  const naveW = 10.0;
  const naveLen = 32.0;
  const naveCZ = 2.0; // spans z = -14 to +18
  const naveEave = 14.2;
  const naveRidge = 18.8;
  addGablePrism(naveW, naveEave, naveRidge, naveLen, naveCX, naveCZ, brickWallMat, true);

  // Iconic rectangular brick gable finial/belfry parapet at front apex (z = +18)
  box(3.3, 3.2, 0.85, brickMat, naveCX, naveRidge + 0.9, 17.65);
  box(3.45, 0.16, 0.95, darkBrickMat, naveCX, naveRidge + 2.55, 17.65);

  // =========================================================================
  // 2. SIDE AISLES (left x=-14.5..-10.5, right x=-0.5..+3.5)
  // =========================================================================
  for (const sx of [-1, 1]) {
    const aisleCX = naveCX + sx * (naveW * 0.5 + 2.0);
    // Main aisle body (z = -12 to +18 -> len = 30, cz = +3)
    box(4.0, 10.4, 30.0, brickWallMat, aisleCX, 5.2, 3.0);
    // Front parapet slightly taller to match facade composition
    box(4.0, 12.2, 1.0, brickMat, aisleCX, 6.1, 17.5);
    box(4.2, 0.22, 1.15, stoneMat, aisleCX, 12.3, 17.5);

    // Lean-to tiled roof sloping down away from central nave
    const roofSlope = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.24, 30.4), roofMat);
    roofSlope.position.set(aisleCX, 11.2, 3.0);
    roofSlope.rotation.z = -sx * 0.42;
    roofSlope.castShadow = true;
    roofSlope.receiveShadow = true;
    g.add(roofSlope);

    // Front aisle portal + tall upper arched window
    addArchOpening(aisleCX, 2.5, 18.02, 1.9, 3.8, 0, doorMat, false, false);
    addArchOpening(aisleCX, 8.8, 18.02, 1.25, 3.8, 0, glassMat, true, true);
  }

  // =========================================================================
  // 3. FRONT FACADE DETAILS (Central Nave at z = +18.0)
  // =========================================================================
  // Horizontal brick stringcourse above portals
  box(18.2, 0.28, 0.25, darkBrickMat, naveCX, 5.6, 18.05);

  // Central grand arched portal + 2 flanking narrow slit windows
  addArchOpening(naveCX, 2.8, 18.02, 3.6, 4.6, 0, doorMat, false, false);
  for (const sx of [-1, 1]) {
    addArchOpening(naveCX + sx * 3.1, 2.6, 18.02, 0.75, 2.0, 0, glassMat, true, false);
  }

  // Stepped 5-lancet window group in upper central facade + framing pointed brick hood
  const lancetSpecs = [
    { dx: -3.1, y: 9.8, w: 1.05, h: 3.6 },
    { dx: -1.65, y: 10.6, w: 1.05, h: 4.8 },
    { dx: 0.0, y: 11.2, w: 1.25, h: 5.6 },
    { dx: 1.65, y: 10.6, w: 1.05, h: 4.8 },
    { dx: 3.1, y: 9.8, w: 1.05, h: 3.6 },
  ];
  for (const l of lancetSpecs) {
    addArchOpening(naveCX + l.dx, l.y, 18.02, l.w, l.h, 0, glassMat, true, true);
  }
  const grandArch = new THREE.Mesh(
    new THREE.TorusGeometry(2.45, 0.16, 4, 10, Math.PI),
    darkBrickMat
  );
  grandArch.position.set(naveCX, 12.6, 18.12);
  g.add(grandArch);

  // =========================================================================
  // 4. CLERESTORY & SIDE AISLE WINDOWS (along Z)
  // =========================================================================
  for (let i = 0; i < 4; i++) {
    const wz = 12.0 - i * 6.5;
    // Right & left clerestory triple-windows above aisle roof
    for (const sx of [-1, 1]) {
      const wx = naveCX + sx * (naveW * 0.5 + 0.02);
      const rot = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      for (const dz of [-0.9, 0, 0.9]) {
        addArchOpening(wx, 13.0, wz + dz, 0.65, 1.8, rot, glassMat, false, false);
      }
      // Side aisle lower windows
      const ax = naveCX + sx * (naveW * 0.5 + 4.02);
      addArchOpening(ax, 6.2, wz, 1.35, 3.4, rot, glassMat, true, true);
    }
  }

  // =========================================================================
  // 5. TRANSEPT, PROJECTING RIGHT CHAPEL (Capella del Santíssim) & APSE
  // =========================================================================
  // Rear transept / presbytery cross-gable (x = -14.5..+7.5, z = -19..-10)
  box(22.0, 14.0, 9.0, brickWallMat, -3.5, 7.0, -14.5);
  // Cross-gable roof along X
  const trHalfD = 4.7;
  const trSlopeLen = Math.hypot(trHalfD, 4.4);
  const trAngle = Math.atan2(4.4, trHalfD);
  for (const sz of [-1, 1]) {
    const trSlope = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.28, trSlopeLen), roofMat);
    trSlope.position.set(-3.5, 16.2, -14.5 + sz * trHalfD * 0.5);
    trSlope.rotation.x = sz * trAngle;
    trSlope.castShadow = true;
    trSlope.receiveShadow = true;
    g.add(trSlope);
  }
  // Right transept gable & windows (facing +X at x = +7.5)
  const trShape = new THREE.Shape();
  trShape.moveTo(-4.5, 0);
  trShape.lineTo(4.5, 0);
  trShape.lineTo(0, 4.4);
  trShape.closePath();
  const trGableGeo = new THREE.ExtrudeGeometry(trShape, { depth: 0.6, bevelEnabled: false });
  const trGable = new THREE.Mesh(trGableGeo, brickWallMat);
  trGable.rotation.y = Math.PI * 0.5;
  trGable.position.set(6.9, 14.0, -14.5);
  g.add(trGable);

  // Projecting right chapel block (Capella del Santíssim, x = +3.5..+11.5, z = -12..-2)
  box(8.0, 11.4, 10.0, brickWallMat, 7.5, 5.7, -7.0);
  box(8.3, 0.22, 10.3, darkBrickMat, 7.5, 4.2, -7.0);
  box(8.4, 0.3, 10.4, stoneMat, 7.5, 11.45, -7.0);
  // Hipped/pitched roof over right chapel
  const capRoof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 2.4, 4), roofMat);
  capRoof.position.set(7.5, 12.8, -7.0);
  capRoof.rotation.y = Math.PI * 0.25;
  capRoof.scale.set(1.0, 1.0, 1.2);
  capRoof.castShadow = true;
  g.add(capRoof);

  // Arched windows on projecting right chapel (visible in facade.jpg)
  for (const wz of [-9.5, -4.5]) {
    addArchOpening(11.52, 7.2, wz, 1.45, 3.6, Math.PI * 0.5, glassMat, true, true);
    addArchOpening(11.52, 2.4, wz, 1.1, 2.0, Math.PI * 0.5, glassMat, true, true);
  }
  addArchOpening(7.5, 7.4, -1.98, 1.4, 3.5, 0, glassMat, true, true);
  addArchOpening(7.5, 7.4, -12.02, 1.4, 3.5, Math.PI, glassMat, true, true);
  // Upper rear transept windows & oculus
  addArchOpening(7.52, 13.0, -14.5, 1.2, 2.8, Math.PI * 0.5, glassMat, true, true);
  const oculus = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.2, 10), glassMat);
  oculus.rotation.z = Math.PI * 0.5;
  oculus.position.set(7.52, 16.4, -14.5);
  g.add(oculus);

  // Rear polygonal apse (z = -22.5..-19)
  const apse = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 13.2, 6), brickWallMat);
  apse.position.set(naveCX, 6.6, -19.5);
  apse.castShadow = true;
  apse.receiveShadow = true;
  g.add(apse);
  const apseRoof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3.2, 6), roofMat);
  apseRoof.position.set(naveCX, 14.8, -19.5);
  apseRoof.castShadow = true;
  g.add(apseRoof);

  // =========================================================================
  // 6. CAMPANAR (BELL TOWER) — 30 m brick shaft + 17 m openwork iron spire
  // =========================================================================
  const twCX = 7.75;
  const twCZ = 12.6;
  const twW = 8.4;
  const twH = 30.0;

  // Main brick tower shaft
  box(twW, twH, twW, brickMat, twCX, twH * 0.5, twCZ);

  // Ground-level front portal on tower
  addArchOpening(twCX, 2.5, twCZ + twW * 0.5 + 0.02, 2.4, 4.4, 0, doorMat, false, false);

  // Lower-mid lancet groups on front face (2 + 3 + 2)
  for (const dx of [-2.6, -2.0, 2.0, 2.6]) {
    addArchOpening(twCX + dx, 9.2, twCZ + twW * 0.5 + 0.02, 0.48, 3.3, 0, glassMat, true, false);
  }
  for (const [dx, h] of [
    [-0.65, 3.7],
    [0.0, 4.5],
    [0.65, 3.7],
  ]) {
    addArchOpening(twCX + dx, 9.6, twCZ + twW * 0.5 + 0.02, 0.5, h, 0, glassMat, true, false);
  }

  // Right-side 5 tall vertical recessed brick niches/lancets (visible in campanar.jpg)
  for (let i = -2; i <= 2; i++) {
    addArchOpening(
      twCX + twW * 0.5 + 0.02,
      15.8,
      twCZ + i * 1.15,
      0.64,
      6.8,
      Math.PI * 0.5,
      darkBrickMat,
      true,
      false
    );
  }

  // Circular white clock face on front face (y = 21.2)
  const clockDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.16, 16), clockMat);
  clockDisc.rotation.x = Math.PI * 0.5;
  clockDisc.position.set(twCX, 21.2, twCZ + twW * 0.5 + 0.06);
  g.add(clockDisc);

  // Belfry stage (y = 23.2..28.5): 3 tall arched openings per face + visible hanging bronze bells
  const belfryY = 25.8;
  const bellFaces: Array<{ rot: number; nx: number; nz: number }> = [
    { rot: 0, nx: 0, nz: 1 },
    { rot: Math.PI, nx: 0, nz: -1 },
    { rot: Math.PI * 0.5, nx: 1, nz: 0 },
    { rot: -Math.PI * 0.5, nx: -1, nz: 0 },
  ];
  for (const f of bellFaces) {
    for (let i = -1; i <= 1; i++) {
      const off = i * 2.25;
      const bx = twCX + f.nx * (twW * 0.5 + 0.02) + (f.nz !== 0 ? off : 0);
      const bz = twCZ + f.nz * (twW * 0.5 + 0.02) + (f.nx !== 0 ? off : 0);
      const archH = i === 0 ? 4.4 : 3.9;
      addArchOpening(bx, belfryY, bz, 1.35, archH, f.rot, glassMat, true, false);

      // Hanging bronze bell mounted visibly in front of the dark bell-chamber recess
      if (f.nz === 1 || (f.nx === 1 && i === -1)) {
        const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 0.8, 8), bronzeMat);
        bell.position.set(
          bx + f.nx * 0.12,
          belfryY - 0.1,
          bz + f.nz * 0.12
        );
        g.add(bell);
      }
    }
  }

  // Crenellated brick battlements around tower top (y = 30.0..31.1)
  const parapetOffsets = [-3.6, -1.8, 0, 1.8, 3.6];
  for (const p of parapetOffsets) {
    box(1.05, 1.1, 0.55, brickMat, twCX + p, 30.55, twCZ + twW * 0.5 - 0.28);
    box(1.05, 1.1, 0.55, brickMat, twCX + p, 30.55, twCZ - twW * 0.5 + 0.28);
    box(0.55, 1.1, 1.05, brickMat, twCX + twW * 0.5 - 0.28, 30.55, twCZ + p);
    box(0.55, 1.1, 1.05, brickMat, twCX - twW * 0.5 + 0.28, 30.55, twCZ + p);
  }

  // Octagonal stair turret attached to right-front of campanar (visible in campanar.jpg)
  const turretX = twCX + twW * 0.5 + 0.35;
  const turretZ = twCZ + 2.2;
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.25, 16.5, 8), brickMat);
  turret.position.set(turretX, 8.25, turretZ);
  turret.castShadow = true;
  turret.receiveShadow = true;
  g.add(turret);
  const turretCornice = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.28, 0.35, 8), stoneMat);
  turretCornice.position.set(turretX, 16.6, turretZ);
  g.add(turretCornice);
  const turretCap = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 1.1, 8), brickMat);
  turretCap.position.set(turretX, 17.3, turretZ);
  g.add(turretCap);
  // Slit windows on stair turret
  addArchOpening(turretX + 1.18, 14.5, turretZ, 0.36, 1.4, Math.PI * 0.5, glassMat, true, false);
  addArchOpening(turretX + 0.85, 14.5, turretZ + 0.85, 0.36, 1.4, Math.PI * 0.25, glassMat, true, false);

  // =========================================================================
  // 7. IRON SPIRE & LANTERN PEDESTAL (y = 30..47 m)
  // =========================================================================
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 3.2, 8), brickMat);
  lantern.position.set(twCX, 31.6, twCZ);
  lantern.castShadow = true;
  g.add(lantern);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    box(0.45, 0.55, 0.3, brickMat, twCX + Math.cos(a) * 1.15, 33.4, twCZ + Math.sin(a) * 1.15);
  }

  // Openwork pyramidal wrought-iron spire (4 corner struts + rings + 2 bells + cross)
  const spireBaseY = 33.2;
  const spireH = 13.5;
  const baseR = 1.05;
  const topR = 0.14;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const x0 = twCX + Math.cos(a) * baseR;
    const z0 = twCZ + Math.sin(a) * baseR;
    const x1 = twCX + Math.cos(a) * topR;
    const z1 = twCZ + Math.sin(a) * topR;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, spireH, dz);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.11, len, 0.11), ironMat);
    strut.position.set((x0 + x1) * 0.5, spireBaseY + spireH * 0.5, (z0 + z1) * 0.5);
    strut.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(dx, spireH, dz).normalize()
    );
    g.add(strut);
  }
  // Horizontal iron ring braces
  for (const frac of [0.18, 0.38, 0.58, 0.78]) {
    const r = baseR * (1 - frac) + topR * frac;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 8, 1, true), ironMat);
    ring.position.set(twCX, spireBaseY + spireH * frac, twCZ);
    g.add(ring);
  }
  // Two small spire bells
  for (const by of [35.4, 38.4]) {
    const sBell = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.45, 8), bronzeMat);
    sBell.position.set(twCX, by, twCZ);
    g.add(sBell);
  }
  // Finial cross at apex
  box(0.1, 1.8, 0.1, ironMat, twCX, spireBaseY + spireH + 0.8, twCZ);
  box(0.9, 0.1, 0.1, ironMat, twCX, spireBaseY + spireH + 1.15, twCZ);

  // =========================================================================
  // 8. LOW BRICK FRONT RETAINING WALL & RAMP (y = 0..0.9 m)
  // =========================================================================
  box(26.8, 0.85, 0.45, lowWallBrickMat, -1.3, 0.42, 19.6);
  box(26.9, 0.14, 0.55, stoneMat, -1.3, 0.88, 19.6);

  return g;
}
