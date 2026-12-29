import * as THREE from 'three';
import {
  makeAshlarTexture,
  makeCanvasTex,
  makeTiledRoofTexture,
  optimizeLandmarkGroup,
} from './LandmarkHelpers';

function makePlasterRubbleTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cbb799';
    ctx.fillRect(0, 0, w, h);
    // Subtle plaster weathering & exposed stone patches
    for (let i = 0; i < 42; i++) {
      const x = (Math.sin(i * 19.7) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 31.3) * 0.5 + 0.5) * h;
      const rw = 16 + (i % 5) * 8;
      const rh = 10 + (i % 4) * 6;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(130, 108, 84, 0.22)' : 'rgba(235, 224, 202, 0.18)';
      ctx.fillRect(x - rw * 0.5, y - rh * 0.5, rw, rh);
    }
    // Exposed rubble stone band near bottom
    for (let r = 0; r < 4; r++) {
      const y = h - 56 + r * 14;
      for (let x = 0; x < w; x += 22) {
        const off = (r % 2) * 10;
        const shade = Math.sin(r * 7.1 + x * 0.3) * 16;
        ctx.fillStyle = `rgb(${Math.round(145 + shade)}, ${Math.round(126 + shade)}, ${Math.round(102 + shade)})`;
        ctx.fillRect((x + off) % w, y + 1, 18, 11);
      }
    }
  }, 3, 2);
}

/**
 * Adds a low-poly pointed Gothic arch (2 curved ribs meeting at apex) or semicircular arch.
 */
function addArchSpan(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  span: number,
  rise: number,
  depth: number,
  rotY: number,
  mat: THREE.Material,
  pointed = true,
  segs = 6
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const half = span * 0.5;
  const thick = 0.16;
  if (pointed) {
    // Left and right curved ribs meeting at (0, rise)
    for (const side of [-1, 1]) {
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const px = side * half * (1 - t);
        const py = rise * Math.sin(t * Math.PI * 0.5) * (0.75 + 0.25 * t);
        pts.push(new THREE.Vector2(px, py));
      }
      for (let i = 0; i < segs; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const len = Math.hypot(dx, dy);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, thick, depth), mat);
        seg.position.set((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5, 0);
        seg.rotation.z = Math.atan2(dy, dx);
        g.add(seg);
      }
    }
  } else {
    const r = half;
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(r, thick * 0.45, 4, 8, Math.PI),
      mat
    );
    arch.scale.set(1, rise / r, depth / (thick * 0.9));
    g.add(arch);
  }
  parent.add(g);
}

/**
 * Adds a pitched clay-tile roof slab over a rectangular wing.
 */
function addPitchedRoof(
  parent: THREE.Group,
  cx: number,
  yEave: number,
  cz: number,
  length: number,
  width: number,
  ridgeH: number,
  alongX: boolean,
  roofMat: THREE.Material,
  woodMat: THREE.Material
) {
  const span = alongX ? width : length;
  const run = alongX ? length : width;
  const halfSpan = span * 0.5 + 0.35;
  const slopeLen = Math.hypot(halfSpan, ridgeH);
  const angle = Math.atan2(ridgeH, halfSpan);

  const g = new THREE.Group();
  g.position.set(cx, yEave, cz);
  if (!alongX) g.rotation.y = Math.PI * 0.5;

  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(run + 0.6, 0.18, slopeLen), roofMat);
    slope.position.set(0, ridgeH * 0.5, side * halfSpan * 0.5);
    slope.rotation.x = side * angle;
    slope.castShadow = true;
    slope.receiveShadow = true;
    g.add(slope);

    // Timber eave soffit
    const eave = new THREE.Mesh(new THREE.BoxGeometry(run + 0.5, 0.12, 0.45), woodMat);
    eave.position.set(0, -0.05, side * (span * 0.5 + 0.15));
    g.add(eave);
  }
  // Ridge cap
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(run + 0.65, 0.22, 0.32), roofMat);
  ridge.position.set(0, ridgeH + 0.04, 0);
  g.add(ridge);

  parent.add(g);
}

/**
 * Adds a 1:1 Gothic-Renaissance Monestir de Sant Jeroni de la Murtra (Badalona).
 * Local axes: +X = ENE (~60°), +Z = SSE (main south facade & Torre Prioral).
 * Ground base at y = 0, centered around (-1062, -2860) in world space.
 */
export function createSantJeroniMurtra(): THREE.Group {
  const g = new THREE.Group();

  // --- Shared Materials ---
  const plasterTex = makePlasterRubbleTexture();
  const plasterMat = new THREE.MeshStandardMaterial({
    map: plasterTex,
    color: '#d4c2a5',
    roughness: 0.9,
  });

  const ashlarTex = makeAshlarTexture('#a99b84', '#7a6f5d', 3, 2);
  const ashlarMat = new THREE.MeshStandardMaterial({
    map: ashlarTex,
    color: '#b4a68e',
    roughness: 0.85,
  });

  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: '#887b68',
    roughness: 0.9,
  });

  const marbleMat = new THREE.MeshStandardMaterial({
    color: '#d9d3c7',
    roughness: 0.55,
  });

  const brickMat = new THREE.MeshStandardMaterial({
    color: '#a3563d',
    roughness: 0.85,
  });

  const roofTex = makeTiledRoofTexture();
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    color: '#e6c8b5',
    roughness: 0.82,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#463223',
    roughness: 0.85,
  });

  const darkInteriorMat = new THREE.MeshStandardMaterial({
    color: '#1e1a16',
    roughness: 0.95,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#252e36',
    roughness: 0.25,
    metalness: 0.2,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#262626',
    roughness: 0.6,
    metalness: 0.7,
  });

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#5c4b32',
    roughness: 0.45,
    metalness: 0.75,
  });

  const grassMat = new THREE.MeshStandardMaterial({
    color: '#3f5f2e',
    roughness: 0.95,
  });

  const hedgeMat = new THREE.MeshStandardMaterial({
    color: '#2c4a21',
    roughness: 0.92,
  });

  const pavingMat = new THREE.MeshStandardMaterial({
    color: '#b8aa93',
    roughness: 0.9,
  });

  // =========================================================================
  // 1. CLOISTER QUADRANGLE (x: -22.7..+6.6, z: -18.7..+9.6, center: -8.0, -4.5)
  // =========================================================================
  const clCX = -8.05;
  const clCZ = -4.55;
  const clOuterW = 29.3;
  const clOuterD = 28.3;
  const clGalW = 4.2; // gallery depth
  const clInnerW = clOuterW - clGalW * 2; // 20.9 m
  const clInnerD = clOuterD - clGalW * 2; // 19.9 m

  // Courtyard ground paving & lawn quadrants
  const clFloor = new THREE.Mesh(new THREE.BoxGeometry(clOuterW, 0.16, clOuterD), pavingMat);
  clFloor.position.set(clCX, 0.08, clCZ);
  clFloor.receiveShadow = true;
  g.add(clFloor);

  const quadW = (clInnerW - 3.6) * 0.5;
  const quadD = (clInnerD - 3.6) * 0.5;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const qx = clCX + sx * (quadW * 0.5 + 1.1);
      const qz = clCZ + sz * (quadD * 0.5 + 1.1);
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(quadW, 0.1, quadD), grassMat);
      lawn.position.set(qx, 0.16, qz);
      lawn.receiveShadow = true;
      g.add(lawn);

      // Low boxwood hedge border
      const hedge = new THREE.Mesh(new THREE.BoxGeometry(quadW - 0.6, 0.55, quadD - 0.6), hedgeMat);
      hedge.position.set(qx, 0.45, qz);
      hedge.castShadow = true;
      g.add(hedge);

      // Cypress/olive tree in each quadrant
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.4, 6), woodMat);
      trunk.position.set(qx, 1.1, qz);
      g.add(trunk);
      const crown = new THREE.Mesh(
        sx === sz ? new THREE.ConeGeometry(1.1, 4.4, 7) : new THREE.DodecahedronGeometry(1.35, 0),
        hedgeMat
      );
      crown.position.set(qx, sx === sz ? 3.5 : 2.3, qz);
      crown.castShadow = true;
      g.add(crown);
    }
  }

  // Central stone well (Pou i brollador)
  const wellBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.95, 8), ashlarMat);
  wellBase.position.set(clCX, 0.55, clCZ);
  wellBase.castShadow = true;
  g.add(wellBase);
  for (const sx of [-0.75, 0.75]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 0.12), ironMat);
    post.position.set(clCX + sx, 1.75, clCZ);
    g.add(post);
  }
  const wellArch = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 4, 8, Math.PI), ironMat);
  wellArch.position.set(clCX, 2.55, clCZ);
  g.add(wellArch);

  // Helper to build one side of the 2-tier cloister arcade
  const buildCloisterSide = (
    cx: number,
    cz: number,
    spanLen: number,
    rotY: number,
    bays: number
  ) => {
    const sideG = new THREE.Group();
    sideG.position.set(cx, 0, cz);
    sideG.rotation.y = rotY;

    const bayW = spanLen / bays;
    // Low stone parapet bench on courtyard side
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.88, 0.52), ashlarMat);
    parapet.position.set(0, 0.44, 0);
    parapet.castShadow = true;
    parapet.receiveShadow = true;
    sideG.add(parapet);

    // Upper gallery spandrel & parapet (y = 4.2 .. 5.25)
    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 1.15, 0.56), ashlarMat);
    upperWall.position.set(0, 4.65, 0);
    upperWall.castShadow = true;
    upperWall.receiveShadow = true;
    sideG.add(upperWall);

    // Lower piers/buttresses & Gothic bifora arches
    for (let i = 0; i <= bays; i++) {
      const bx = -spanLen * 0.5 + i * bayW;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.78, 4.5, 0.86), ashlarMat);
      pier.position.set(bx, 2.25, 0.08);
      pier.castShadow = true;
      pier.receiveShadow = true;
      sideG.add(pier);

      // Buttress cap
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.98), darkStoneMat);
      cap.position.set(bx, 4.55, 0.08);
      sideG.add(cap);

      if (i < bays) {
        const midX = bx + bayW * 0.5;
        // Central slender marble colonnette
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.05, 8), marbleMat);
        col.position.set(midX, 1.9, 0);
        col.castShadow = true;
        sideG.add(col);
        const capC = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.32), ashlarMat);
        capC.position.set(midX, 2.98, 0);
        sideG.add(capC);

        // Twin pointed Gothic arches per bay
        const subW = (bayW - 0.78) * 0.5;
        addArchSpan(sideG, midX - subW * 0.5, 3.05, 0, subW, 1.05, 0.42, 0, ashlarMat, true, 5);
        addArchSpan(sideG, midX + subW * 0.5, 3.05, 0, subW, 1.05, 0.42, 0, ashlarMat, true, 5);

        // Upper Renaissance loggia: 2 arches per lower bay
        for (const sub of [-0.25, 0.25]) {
          const ux = midX + sub * bayW;
          addArchSpan(
            sideG,
            ux,
            6.75,
            0,
            bayW * 0.46,
            0.72,
            0.36,
            0,
            ashlarMat,
            false,
            6
          );
        }
        // Slender upper columns
        for (const uOff of [-0.5, 0, 0.5]) {
          if (uOff === -0.5 && i > 0) continue;
          const ucol = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 1.55, 8), marbleMat);
          ucol.position.set(midX + uOff * bayW, 6.0, 0);
          ucol.castShadow = true;
          sideG.add(ucol);
        }
      }
    }

    // Cloister ambulatory back wall (plaster outside, dark recessed interior)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 7.2, 0.36), plasterMat);
    backWall.position.set(0, 3.6, -clGalW + 0.1);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    sideG.add(backWall);

    const roofSlope = new THREE.Mesh(new THREE.BoxGeometry(spanLen + 0.6, 0.18, clGalW + 1.0), roofMat);
    roofSlope.position.set(0, 8.15, -clGalW * 0.45);
    roofSlope.rotation.x = 0.28;
    roofSlope.castShadow = true;
    roofSlope.receiveShadow = true;
    sideG.add(roofSlope);

    const eave = new THREE.Mesh(new THREE.BoxGeometry(spanLen + 0.4, 0.14, 0.5), woodMat);
    eave.position.set(0, 7.52, 0.25);
    sideG.add(eave);

    g.add(sideG);
  };

  // Build all 4 cloister sides facing inward toward (clCX, clCZ)
  buildCloisterSide(clCX, clCZ + clInnerD * 0.5, clInnerW, Math.PI, 5); // South gallery
  buildCloisterSide(clCX, clCZ - clInnerD * 0.5, clInnerW, 0, 5); // North gallery
  buildCloisterSide(clCX - clInnerW * 0.5, clCZ, clInnerD, Math.PI * 0.5, 5); // West gallery
  buildCloisterSide(clCX + clInnerW * 0.5, clCZ, clInnerD, -Math.PI * 0.5, 5); // East gallery

  // =========================================================================
  // 2. SOUTH WING & MAIN ENTRANCE FACADE (x: -23.5..+6.6, z: +9.6..+24.9)
  // =========================================================================
  const southW = 30.1;
  const southD = 15.3;
  const southH = 10.2;
  const southCX = -8.45;
  const southCZ = 17.25;

  const southBody = new THREE.Mesh(new THREE.BoxGeometry(southW, southH, southD), plasterMat);
  southBody.position.set(southCX, southH * 0.5, southCZ);
  southBody.castShadow = true;
  southBody.receiveShadow = true;
  g.add(southBody);

  addPitchedRoof(g, southCX, southH, southCZ, southW, southD, 2.2, true, roofMat, woodMat);

  // Gothic Portal d'Entrada on +Z face (x = -10.5, z = 24.9)
  const portalX = -10.5;
  const portalZ = 24.92;
  const portalVoid = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.2, 0.5), darkInteriorMat);
  portalVoid.position.set(portalX, 2.1, portalZ - 0.12);
  g.add(portalVoid);

  // Stone portal surround & pointed arch
  for (const sx of [-1.85, 1.85]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.0, 0.45), ashlarMat);
    jamb.position.set(portalX + sx, 2.0, portalZ);
    g.add(jamb);
  }
  addArchSpan(g, portalX, 3.85, portalZ + 0.05, 3.9, 1.75, 0.45, 0, ashlarMat, true, 6);
  // Ogee pinnacle + Sant Jeroni niche + stone cross above portal
  const ogee = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.4, 4), ashlarMat);
  ogee.position.set(portalX, 6.0, portalZ + 0.1);
  g.add(ogee);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.75, 0.18), ashlarMat);
  crossV.position.set(portalX, 6.9, portalZ + 0.12);
  g.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.18), ashlarMat);
  crossH.position.set(portalX, 6.98, portalZ + 0.12);
  g.add(crossH);

  // South facade upper floor windows + wrought-iron balconies + attic vents
  const southWinXs = [-19.5, -15.5, -12.2, -8.8, -4.5, -0.5, 3.5];
  for (const wx of southWinXs) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.3, 0.22), glassMat);
    win.position.set(wx, 6.3, portalZ);
    g.add(win);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.5, 0.14), ashlarMat);
    frame.position.set(wx, 6.3, portalZ - 0.05);
    g.add(frame);
    // Balcony slab & iron rail
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.75), darkStoneMat);
    slab.position.set(wx, 5.1, portalZ + 0.35);
    g.add(slab);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.85, 0.06), ironMat);
    rail.position.set(wx, 5.58, portalZ + 0.68);
    g.add(rail);
    // Small attic window
    const attic = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.9, 0.18), darkInteriorMat);
    attic.position.set(wx, 9.1, portalZ);
    g.add(attic);
  }

  // =========================================================================
  // 3. TORRE PRIORAL (SW Corner: x: -32.8..-23.5, z: +20.7..+28.9, h: 14.5m)
  // =========================================================================
  const tpW = 9.3;
  const tpD = 8.2;
  const tpH = 13.8;
  const tpCX = -28.15;
  const tpCZ = 24.8;

  const tpBody = new THREE.Mesh(new THREE.BoxGeometry(tpW, tpH, tpD), plasterMat);
  tpBody.position.set(tpCX, tpH * 0.5, tpCZ);
  tpBody.castShadow = true;
  tpBody.receiveShadow = true;
  g.add(tpBody);

  // Corner stone quoins on Torre Prioral
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const quoin = new THREE.Mesh(new THREE.BoxGeometry(0.65, tpH, 0.65), ashlarMat);
      quoin.position.set(tpCX + sx * (tpW * 0.5 - 0.28), tpH * 0.5, tpCZ + sz * (tpD * 0.5 - 0.28));
      g.add(quoin);
    }
  }

  // Upper 4-arch loggia on South, North & West faces of Torre Prioral (y = 11.4 .. 12.9)
  for (const faceZ of [tpCZ + tpD * 0.5 + 0.04, tpCZ - tpD * 0.5 - 0.04]) {
    for (let a = 0; a < 4; a++) {
      const ax = tpCX - 2.7 + a * 1.8;
      const archVoid = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.55, 0.24), darkInteriorMat);
      archVoid.position.set(ax, 12.0, faceZ);
      g.add(archVoid);
      addArchSpan(g, ax, 12.6, faceZ, 1.3, 0.5, 0.28, 0, ashlarMat, false, 5);
    }
  }
  for (let a = 0; a < 4; a++) {
    const az = tpCZ - 2.4 + a * 1.6;
    const archVoid = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.55, 1.15), darkInteriorMat);
    archVoid.position.set(tpCX - tpW * 0.5 - 0.04, 12.0, az);
    g.add(archVoid);
    addArchSpan(g, tpCX - tpW * 0.5 - 0.04, 12.6, az, 1.2, 0.48, 0.28, Math.PI * 0.5, ashlarMat, false, 5);
  }
  // Pierced brick balustrade & cornice at top of Torre Prioral
  const tpCornice = new THREE.Mesh(new THREE.BoxGeometry(tpW + 0.4, 0.3, tpD + 0.4), ashlarMat);
  tpCornice.position.set(tpCX, tpH + 0.1, tpCZ);
  g.add(tpCornice);
  for (const sz of [-1, 1]) {
    for (let p = 0; p < 7; p++) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.72, 0.42), brickMat);
      pier.position.set(tpCX - 3.9 + p * 1.3, tpH + 0.6, tpCZ + sz * (tpD * 0.5 - 0.18));
      g.add(pier);
    }
  }
  for (const sx of [-1, 1]) {
    for (let p = 0; p < 6; p++) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.6), brickMat);
      pier.position.set(tpCX + sx * (tpW * 0.5 - 0.18), tpH + 0.6, tpCZ - 3.25 + p * 1.3);
      g.add(pier);
    }
  }
  const tpCapRail = new THREE.Mesh(new THREE.BoxGeometry(tpW + 0.1, 0.16, tpD + 0.1), brickMat);
  tpCapRail.position.set(tpCX, tpH + 1.0, tpCZ);
  g.add(tpCapRail);

  // Torre Prioral windows (south face)
  const tpWin1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.2), glassMat);
  tpWin1.position.set(tpCX, 5.2, tpCZ + tpD * 0.5 + 0.02);
  g.add(tpWin1);
  const tpWin2 = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.4, 0.2), glassMat);
  tpWin2.position.set(tpCX, 8.6, tpCZ + tpD * 0.5 + 0.02);
  g.add(tpWin2);

  // Two signature cypresses flanking Torre Prioral
  for (const cxOff of [-3.2, 1.8]) {
    const cyTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.5, 6), woodMat);
    cyTrunk.position.set(tpCX + cxOff, 0.75, tpCZ + tpD * 0.5 + 1.4);
    g.add(cyTrunk);
    const cyCrown = new THREE.Mesh(new THREE.ConeGeometry(0.95, 9.2, 7), hedgeMat);
    cyCrown.position.set(tpCX + cxOff, 5.8, tpCZ + tpD * 0.5 + 1.4);
    cyCrown.castShadow = true;
    g.add(cyCrown);
  }

  // =========================================================================
  // 4. BELL TOWER / CAMPANAR (x: +3.8..+6.7, z: +9.0..+11.8, h: 20.5m)
  // =========================================================================
  const btX = 5.25;
  const btZ = 10.4;
  const btW = 3.1;

  const btShaft = new THREE.Mesh(new THREE.BoxGeometry(btW, 14.0, btW), plasterMat);
  btShaft.position.set(btX, 7.0, btZ);
  btShaft.castShadow = true;
  btShaft.receiveShadow = true;
  g.add(btShaft);

  // Belfry cornice & frieze
  const btFrieze = new THREE.Mesh(new THREE.BoxGeometry(btW + 0.3, 0.45, btW + 0.3), ashlarMat);
  btFrieze.position.set(btX, 13.8, btZ);
  g.add(btFrieze);

  // Belfry piers (4 corners) + open arched bell chamber (y = 14.0 .. 18.0)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const bPier = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.0, 0.75), ashlarMat);
      bPier.position.set(btX + sx * 1.15, 16.0, btZ + sz * 1.15);
      bPier.castShadow = true;
      g.add(bPier);
    }
  }
  // 4 belfry arches
  addArchSpan(g, btX, 17.0, btZ + 1.22, 1.7, 0.85, 0.42, 0, ashlarMat, false, 6);
  addArchSpan(g, btX, 17.0, btZ - 1.22, 1.7, 0.85, 0.42, 0, ashlarMat, false, 6);
  addArchSpan(g, btX + 1.22, 17.0, btZ, 1.7, 0.85, 0.42, Math.PI * 0.5, ashlarMat, false, 6);
  addArchSpan(g, btX - 1.22, 17.0, btZ, 1.7, 0.85, 0.42, Math.PI * 0.5, ashlarMat, false, 6);

  // Hanging bronze bells
  for (const bzOff of [-0.38, 0.38]) {
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 0.6, 8), bronzeMat);
    bell.position.set(btX, 16.0, btZ + bzOff);
    g.add(bell);
  }

  // Top cornice, 4 corner pinnacles with terracotta balls, domed cap & iron cross
  const btTopCornice = new THREE.Mesh(new THREE.BoxGeometry(btW + 0.55, 0.38, btW + 0.55), ashlarMat);
  btTopCornice.position.set(btX, 18.15, btZ);
  g.add(btTopCornice);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.75, 0.42), ashlarMat);
      pin.position.set(btX + sx * 1.25, 18.7, btZ + sz * 1.25);
      g.add(pin);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 5), brickMat);
      ball.position.set(btX + sx * 1.25, 19.22, btZ + sz * 1.25);
      g.add(ball);
    }
  }
  const btDome = new THREE.Mesh(new THREE.SphereGeometry(1.05, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), roofMat);
  btDome.position.set(btX, 18.3, btZ);
  g.add(btDome);
  const btSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 2.2, 5), ironMat);
  btSpire.position.set(btX, 20.3, btZ);
  g.add(btSpire);
  const btCrossBar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.05), ironMat);
  btCrossBar.position.set(btX, 21.1, btZ);
  g.add(btCrossBar);

  // =========================================================================
  // 5. OBRA NOVA / SOUTH-EAST ARCADE WING (x: +6.6..+32.3, z: +8.6..+24.9)
  // =========================================================================
  const onW = 25.7;
  const onD = 16.3;
  const onH = 9.2;
  const onCX = 19.45;
  const onCZ = 16.75;

  const onBody = new THREE.Mesh(new THREE.BoxGeometry(onW, onH, onD - 1.2), plasterMat);
  onBody.position.set(onCX, onH * 0.5, onCZ - 0.6);
  onBody.castShadow = true;
  onBody.receiveShadow = true;
  g.add(onBody);

  addPitchedRoof(g, onCX, onH, onCZ, onW, onD, 2.0, true, roofMat, woodMat);

  // Famous 9-arch upper loggia on South (+Z) face (seen in 01_panoramica.jpg!)
  const loggiaZ = onCZ + onD * 0.5 - 0.1;
  const loggiaBack = new THREE.Mesh(new THREE.BoxGeometry(onW - 2.0, 2.8, 0.25), darkInteriorMat);
  loggiaBack.position.set(onCX, 6.2, loggiaZ - 0.7);
  g.add(loggiaBack);

  const nLoggiaArches = 9;
  const lSpan = (onW - 2.4) / nLoggiaArches;
  for (let i = 0; i <= nLoggiaArches; i++) {
    const lx = onCX - (onW - 2.4) * 0.5 + i * lSpan;
    const lCol = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.4, 7), ashlarMat);
    lCol.position.set(lx, 5.9, loggiaZ);
    lCol.castShadow = true;
    g.add(lCol);
    if (i < nLoggiaArches) {
      addArchSpan(g, lx + lSpan * 0.5, 7.15, loggiaZ, lSpan * 0.88, 0.82, 0.36, 0, ashlarMat, false, 6);
    }
  }
  // Lower ground-floor arched windows/doorways under Obra Nova
  for (let i = 0; i < 4; i++) {
    const gx = onCX - 9.0 + i * 6.0;
    const gArchVoid = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.6, 0.25), glassMat);
    gArchVoid.position.set(gx, 2.1, loggiaZ - 0.45);
    g.add(gArchVoid);
    addArchSpan(g, gx, 3.2, loggiaZ - 0.35, 2.4, 0.9, 0.32, 0, ashlarMat, false, 6);
  }

  // =========================================================================
  // 6. WEST WING / GALERIA REIAL (x: -31.2..-22.7, z: -26.6..+20.7)
  // =========================================================================
  const wW = 8.5;
  const wD = 47.3;
  const wH = 9.8;
  const wCX = -26.95;
  const wCZ = -2.95;

  const wBody = new THREE.Mesh(new THREE.BoxGeometry(wW, wH, wD), plasterMat);
  wBody.position.set(wCX, wH * 0.5, wCZ);
  wBody.castShadow = true;
  wBody.receiveShadow = true;
  g.add(wBody);

  addPitchedRoof(g, wCX, wH, wCZ, wW, wD, 1.9, false, roofMat, woodMat);

  // West facade windows & stone chimney
  for (let i = 0; i < 7; i++) {
    const wz = -20.0 + i * 6.2;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.0, 1.3), glassMat);
    win.position.set(-31.22, 6.2, wz);
    g.add(win);
    const lowWin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.5, 1.2), glassMat);
    lowWin.position.set(-31.22, 2.5, wz);
    g.add(lowWin);
  }
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.6, 1.4), brickMat);
  chimney.position.set(wCX + 1.2, wH + 1.6, -2.0);
  g.add(chimney);

  // =========================================================================
  // 7. NORTH WING & RUINED GOTHIC CHURCH (x: -22.7..+32.3, z: -26.6..-18.7)
  // =========================================================================
  // 7a. North-West Refectory / Kitchen Wing (x: -22.7..+4.0)
  const nwW = 26.7;
  const nwD = 7.9;
  const nwH = 9.6;
  const nwCX = -9.35;
  const nwCZ = -22.65;

  const nwBody = new THREE.Mesh(new THREE.BoxGeometry(nwW, nwH, nwD), plasterMat);
  nwBody.position.set(nwCX, nwH * 0.5, nwCZ);
  nwBody.castShadow = true;
  nwBody.receiveShadow = true;
  g.add(nwBody);
  addPitchedRoof(g, nwCX, nwH, nwCZ, nwW, nwD, 1.8, true, roofMat, woodMat);

  // 7b. Ruined Gothic Church (x: +4.0..+32.3, z: -26.6..-16.0) — unroofed!
  const chStartX = 4.0;
  const chEndX = 31.8;
  const chLen = chEndX - chStartX; // 27.8 m
  const chWallH = 11.4;
  const chNorthZ = -26.2;
  const chSouthZ = -17.2;

  // North & South ruined nave walls
  const chNorthWall = new THREE.Mesh(new THREE.BoxGeometry(chLen - 3.5, chWallH, 0.95), darkStoneMat);
  chNorthWall.position.set(chStartX + (chLen - 3.5) * 0.5, chWallH * 0.5, chNorthZ);
  chNorthWall.castShadow = true;
  chNorthWall.receiveShadow = true;
  g.add(chNorthWall);

  const chSouthWall = new THREE.Mesh(new THREE.BoxGeometry(chLen - 3.5, chWallH, 0.95), darkStoneMat);
  chSouthWall.position.set(chStartX + (chLen - 3.5) * 0.5, chWallH * 0.5, chSouthZ);
  chSouthWall.castShadow = true;
  chSouthWall.receiveShadow = true;
  g.add(chSouthWall);

  // Church floor paving
  const chFloor = new THREE.Mesh(new THREE.BoxGeometry(chLen, 0.16, chSouthZ - chNorthZ), pavingMat);
  chFloor.position.set(chStartX + chLen * 0.5, 0.08, (chNorthZ + chSouthZ) * 0.5);
  chFloor.receiveShadow = true;
  g.add(chFloor);

  // Stepped exterior buttresses & transverse Gothic diaphragm arches
  for (let i = 0; i < 4; i++) {
    const bx = chStartX + 4.5 + i * 6.0;
    const buttN = new THREE.Mesh(new THREE.BoxGeometry(1.1, 10.2, 1.4), ashlarMat);
    buttN.position.set(bx, 5.1, chNorthZ - 0.9);
    buttN.castShadow = true;
    g.add(buttN);

    // Side chapel pointed arch recess on south wall
    addArchSpan(g, bx - 2.5, 4.6, chSouthZ + 0.35, 3.8, 2.4, 0.5, 0, brickMat, true, 6);

    // Transverse Gothic diaphragm arch spanning the unroofed nave (signature silhouette!)
    if (i > 0 && i < 3) {
      addArchSpan(
        g,
        bx,
        6.5,
        (chNorthZ + chSouthZ) * 0.5,
        chSouthZ - chNorthZ - 0.8,
        4.2,
        0.75,
        Math.PI * 0.5,
        ashlarMat,
        true,
        6
      );
    }
  }

  // Polygonal Gothic Apse at East end (x = +28.3 .. +32.3) with lancet windows
  const apseCenterX = 28.5;
  const apseCenterZ = (chNorthZ + chSouthZ) * 0.5;
  for (let f = -1; f <= 1; f++) {
    const ang = f * (Math.PI / 4);
    const px = apseCenterX + Math.cos(ang) * 4.4;
    const pz = apseCenterZ + Math.sin(ang) * 4.4;
    const apseWall = new THREE.Mesh(new THREE.BoxGeometry(0.85, chWallH - 0.4, 4.2), darkStoneMat);
    apseWall.position.set(px, (chWallH - 0.4) * 0.5, pz);
    apseWall.rotation.y = -ang;
    apseWall.castShadow = true;
    g.add(apseWall);

    // Gothic lancet window opening near top of apse
    const lancet = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.8, 1.15), darkInteriorMat);
    lancet.position.set(px, 8.2, pz);
    lancet.rotation.y = -ang;
    g.add(lancet);
  }

  // =========================================================================
  // 8. EAST WING (x: +24.0..+32.3, z: -16.0..+8.6)
  // =========================================================================
  const eW = 8.3;
  const eD = 24.6;
  const eH = 8.8;
  const eCX = 28.15;
  const eCZ = -3.7;

  const eBody = new THREE.Mesh(new THREE.BoxGeometry(eW, eH, eD), plasterMat);
  eBody.position.set(eCX, eH * 0.5, eCZ);
  eBody.castShadow = true;
  eBody.receiveShadow = true;
  g.add(eBody);
  addPitchedRoof(g, eCX, eH, eCZ, eW, eD, 1.7, false, roofMat, woodMat);

  return optimizeLandmarkGroup(g);
}
