import * as THREE from 'three';
import {
  makeBrickTexture,
  makeCanvasTex,
  makeTiledRoofTexture,
} from './LandmarkHelpers';

/**
 * Antic Mercat Maignon (1889, Pere Falqués i Urpí) — Plaça de Maignon, Badalona.
 * 1:1 metric scale: 47.2 m (X, Arnús–Lleó) × 20.5 m (Z, Plaça de Maignon) × 11.2 m ridge.
 */
export function createMercatMaignon(): THREE.Group {
  const g = new THREE.Group();

  const L = 47.2; // X span (Carrer d'Arnús to Carrer del Lleó)
  const W = 20.5; // Z span (NE Plaça to SW Plaça)
  const halfL = L / 2;
  const halfW = W / 2;

  const plinthH = 0.62;
  const corniceY = 4.65;
  const eavesY = 8.65;
  const ridgeY = 11.15;

  // --- Textures & Materials ---
  const brickTexLong = makeBrickTexture('#a84a35', '#d9c6af', 14, 3);
  const brickTexShort = makeBrickTexture('#a84a35', '#d9c6af', 6, 3);
  const brickTexPilaster = makeBrickTexture('#ad4e38', '#d9c6af', 1, 5);
  const roofTex = makeTiledRoofTexture();
  roofTex.repeat.set(8, 3);

  // Stained-glass Coat of Arms of Catalonia + radial iron spokes
  const stainedGlassTex = makeCanvasTex(512, 320, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h * 0.54, 18, w / 2, h * 0.54, w * 0.55);
    grad.addColorStop(0, '#7ba0ad');
    grad.addColorStop(0.55, '#527482');
    grad.addColorStop(1, '#364d59');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h * 0.54;
    const outerR = h * 0.48;
    const innerR = h * 0.25;

    // Outer semicircular iron arch & radial spokes
    ctx.strokeStyle = '#73231b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, h - 8, outerR * 1.46, Math.PI * 1.03, Math.PI * 1.97);
    ctx.stroke();

    for (let i = 0; i <= 6; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
      ctx.lineTo(cx + Math.cos(a) * (w * 0.56), cy + Math.sin(a) * (h * 0.56));
      ctx.stroke();
    }
    // Horizontal iron bars
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.moveTo(0, h * 0.82);
    ctx.lineTo(w, h * 0.82);
    ctx.stroke();

    // Central circular stained-glass wreath
    ctx.fillStyle = '#6da6c7';
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.fill();

    // Floral/laurel ring in blue-green & gold
    ctx.strokeStyle = '#2f855a';
    ctx.lineWidth = 14;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, innerR * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Catalan shield (4 red bars on gold)
    const sw = innerR * 0.72;
    const sh = innerR * 0.88;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(cx - sw / 2, cy - sh / 2, sw, sh);
    ctx.fillStyle = '#b91c1c';
    const barW = sw / 9;
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(cx - sw / 2 + barW * (1 + i * 2), cy - sh / 2, barW, sh);
    }
    ctx.strokeStyle = '#3b2c1a';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - sw / 2, cy - sh / 2, sw, sh);

    // Outer red iron ring around medallion
    ctx.strokeStyle = '#73231b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Entrance frieze sign: "Mercat Maignon [crest] Plaça Vella 1889"
  const signTex = makeCanvasTex(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#843b2b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(220,195,170,0.22)';
    for (let y = 12; y < h; y += 14) {
      ctx.fillRect(0, y, w, 2);
    }
    ctx.fillStyle = '#d4b254';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(w / 2 - 7, h / 2 - 9, 14, 18);
    ctx.fillStyle = '#f0cf72';
    ctx.font = '700 23px Georgia, serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.fillText('Mercat Maignon', w / 2 - 28, h / 2 + 1);
    ctx.textAlign = 'left';
    ctx.fillText('Plaça Vella 1889', w / 2 + 28, h / 2 + 1);
  });

  // Louvered vent texture (horizontal slats)
  const louverTex = makeCanvasTex(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#251e1c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#634c42';
    for (let y = 2; y < h; y += 5) {
      ctx.fillRect(2, y, w - 4, 2.5);
    }
  });

  // Terracotta openwork grille (gelosia) texture
  const grilleTex = makeCanvasTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#3c211b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b45a40';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w / 2, 4);
    ctx.lineTo(w / 2, h - 4);
    ctx.moveTo(4, h / 2);
    ctx.lineTo(w - 4, h / 2);
    ctx.stroke();
  });

  // Dentil brick frieze texture
  const dentilTex = makeCanvasTex(256, 24, (ctx, w, h) => {
    ctx.fillStyle = '#a44834';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5f2519';
    for (let x = 2; x < w; x += 12) {
      ctx.fillRect(x, 4, 5, h - 8);
    }
  }, 8, 1);

  const brickLongMat = new THREE.MeshStandardMaterial({ map: brickTexLong, roughness: 0.85 });
  const brickShortMat = new THREE.MeshStandardMaterial({ map: brickTexShort, roughness: 0.85 });
  const pilasterMat = new THREE.MeshStandardMaterial({ map: brickTexPilaster, roughness: 0.84 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#d8b892', roughness: 0.76 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#786e64', roughness: 0.88 });
  const ironRedMat = new THREE.MeshStandardMaterial({ color: '#73231b', roughness: 0.5, metalness: 0.62 });
  const ironGreenMat = new THREE.MeshStandardMaterial({ color: '#276749', roughness: 0.52, metalness: 0.55 });
  const ironDarkMat = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.55, metalness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#c2d6de', roughness: 0.26, metalness: 0.22 });
  const mullionMat = new THREE.MeshStandardMaterial({ color: '#e6ebed', roughness: 0.52 });
  const stainedMat = new THREE.MeshStandardMaterial({ map: stainedGlassTex, roughness: 0.32, metalness: 0.18 });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 });
  const louverMat = new THREE.MeshStandardMaterial({ map: louverTex, roughness: 0.82 });
  const grilleMat = new THREE.MeshStandardMaterial({ map: grilleTex, roughness: 0.82 });
  const dentilMat = new THREE.MeshStandardMaterial({ map: dentilTex, roughness: 0.84 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.86 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: '#1b1918', roughness: 0.95 });
  const awningMat = new THREE.MeshStandardMaterial({ color: '#117a4b', roughness: 0.78 });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    cast = true,
    recv = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    g.add(m);
    return m;
  };

  // --- 1. Plinth & Lower Brick Core ---
  addBox(L + 0.16, plinthH, W + 0.16, 0, plinthH / 2, 0, plinthMat);
  addBox(L, corniceY - plinthH, W, 0, plinthH + (corniceY - plinthH) / 2, 0, brickLongMat);

  // Upper recessed core behind clerestory (between pilasters)
  addBox(L - 0.4, eavesY - (corniceY + 0.34), W - 0.55, 0, (corniceY + 0.34 + eavesY) / 2, 0, brickShortMat);

  // --- 2. Long Facades (8 bays along X, z = ±halfW) ---
  const numBays = 8;
  const bayW = (L - 1.1) / numBays;
  const pilasterXs: number[] = [];
  for (let i = 0; i <= numBays; i++) {
    pilasterXs.push(-halfL + 0.55 + i * bayW);
  }

  for (const side of [-1, 1]) {
    const zWall = side * halfW;

    // Continuous projecting cornice along long facade (y = 4.65..5.00) + terracotta gutter trim
    addBox(L + 0.72, 0.32, 0.56, 0, corniceY + 0.16, zWall + side * 0.18, stoneMat);
    addBox(L + 0.56, 0.14, 0.44, 0, corniceY - 0.04, zWall + side * 0.14, stoneMat);
    addBox(L + 0.6, 0.14, 0.16, 0, corniceY + 0.12, zWall + side * 0.46, brickShortMat);

    // 9 brick pilasters along each long side
    for (const px of pilasterXs) {
      addBox(0.84, eavesY + 0.35, 0.38, px, (eavesY + 0.35) / 2, zWall + side * 0.12, pilasterMat);
      // Stone corbel block at cornice level (y = 4.65..5.10)
      addBox(0.92, 0.46, 0.62, px, corniceY + 0.24, zWall + side * 0.24, stoneMat);
      // Stone capital & finial block at eaves (y = 8.45..9.25)
      addBox(1.02, 0.42, 0.54, px, eavesY - 0.05, zWall + side * 0.18, stoneMat);
      addBox(0.88, 0.55, 0.44, px, eavesY + 0.42, zWall + side * 0.14, stoneMat);
    }

    // 8 bays: clerestory windows, iron eaves truss, and lower wall openings
    for (let b = 0; b < numBays; b++) {
      const bx = (pilasterXs[b] + pilasterXs[b + 1]) / 2;
      const clearW = bayW - 0.92;

      // Clerestory frosted glass panel (y = 5.05..8.05)
      const winH = 2.95;
      const winY = 6.52;
      addBox(clearW, winH, 0.08, bx, winY, zWall - side * 0.14, glassMat, false, true);

      // Mullions: 4 vertical + 1 horizontal white bar
      for (let m = 0; m <= 4; m++) {
        const mx = bx - clearW / 2 + (m / 4) * clearW;
        addBox(0.06, winH, 0.12, mx, winY, zWall - side * 0.11, mullionMat, false, false);
      }
      for (const my of [winY - winH / 2, winY, winY + winH / 2]) {
        addBox(clearW, 0.06, 0.12, bx, my, zWall - side * 0.11, mullionMat, false, false);
      }

      // Dark-red iron truss beam above clerestory (y = 8.05..8.55)
      addBox(clearW + 0.1, 0.08, 0.16, bx, 8.06, zWall - side * 0.06, ironRedMat);
      addBox(clearW + 0.1, 0.12, 0.22, bx, 8.55, zWall - side * 0.02, ironRedMat);
      for (let t = 0; t < 4; t++) {
        const tx = bx - clearW * 0.375 + t * (clearW * 0.25);
        const diag1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.08), ironRedMat);
        diag1.position.set(tx, 8.3, zWall - side * 0.06);
        diag1.rotation.z = 0.72;
        g.add(diag1);
        const diag2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.08), ironRedMat);
        diag2.position.set(tx, 8.3, zWall - side * 0.06);
        diag2.rotation.z = -0.72;
        g.add(diag2);
      }

      // Lower wall: bays 1 and 6 have tall wrought-iron double gates + louver transom
      if (b === 1 || b === 6) {
        addBox(2.75, 3.85, 0.14, bx, 2.02, zWall - side * 0.02, interiorMat, false, true);
        addBox(2.65, 1.05, 0.18, bx, 3.4, zWall + side * 0.02, louverMat);
        addBox(2.7, 0.1, 0.16, bx, 2.82, zWall + side * 0.04, ironRedMat);
        addBox(0.1, 2.75, 0.16, bx, 1.42, zWall + side * 0.04, ironRedMat);
        for (let k = -3; k <= 3; k++) {
          if (k === 0) continue;
          addBox(0.05, 2.7, 0.1, bx + k * 0.36, 1.42, zWall + side * 0.04, ironRedMat);
        }
        addBox(2.65, 0.07, 0.12, bx, 0.85, zWall + side * 0.04, ironRedMat);
        addBox(2.65, 0.07, 0.12, bx, 2.35, zWall + side * 0.04, ironRedMat);
      } else {
        addBox(2.4, 1.08, 0.12, bx, 3.72, zWall + side * 0.02, louverMat);
        addBox(0.56, 0.56, 0.1, bx - 1.75, 4.02, zWall + side * 0.02, grilleMat);
        addBox(0.56, 0.56, 0.1, bx + 1.75, 4.02, zWall + side * 0.02, grilleMat);
      }
    }
  }

  // --- 3. Gable End Facades (x = ±halfL, Carrer d'Arnús & Carrer del Lleó) ---
  const gablePilasterZs = [-9.75, -3.75, 3.75, 9.75];

  for (const end of [-1, 1]) {
    const xWall = end * halfL;

    // 4 vertical pilasters with tall stone crowning blocks & medallions
    for (let i = 0; i < gablePilasterZs.length; i++) {
      const pz = gablePilasterZs[i];
      const isInner = i === 1 || i === 2;
      const topY = isInner ? 11.15 : 9.75;

      addBox(0.42, topY - 0.6, 0.96, xWall + end * 0.14, (topY + 0.6) / 2, pz, pilasterMat);
      // Red iron tie-rod detail on upper pilaster
      addBox(0.48, 1.4, 0.08, xWall + end * 0.18, 7.2, pz - 0.34, ironRedMat);
      addBox(0.48, 1.4, 0.08, xWall + end * 0.18, 7.2, pz + 0.34, ironRedMat);
      // Stone band at cornice
      addBox(0.58, 0.44, 1.08, xWall + end * 0.22, corniceY + 0.24, pz, stoneMat);
      // Stone band at upper window head
      addBox(0.52, 0.44, 1.06, xWall + end * 0.2, 8.65, pz, stoneMat);
      // Tall pale-stone crowning block
      addBox(0.56, 1.2, 1.12, xWall + end * 0.2, topY - 0.15, pz, stoneMat);

      // Circular sculpted terracotta medallion on crowning block
      const med = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.16, 10), stoneMat);
      med.rotation.z = Math.PI / 2;
      med.position.set(xWall + end * 0.48, topY - 0.1, pz);
      g.add(med);
      const medInner = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10), brickShortMat);
      medInner.rotation.z = Math.PI / 2;
      medInner.position.set(xWall + end * 0.5, topY - 0.1, pz);
      g.add(medInner);
    }

    // Center bay (z = -3.25..+3.25): Main entrance + sign frieze + X-truss + stained glass
    addBox(0.3, 3.65, 4.4, xWall - end * 0.05, 1.85, 0, interiorMat, false, true);
    addBox(0.12, 3.3, 4.2, xWall + end * 0.04, 1.7, 0, ironDarkMat);
    // Gold-lettered sign frieze ("Mercat Maignon · Plaça Vella 1889")
    addBox(0.16, 0.72, 4.6, xWall + end * 0.06, 4.08, 0, signMat);

    // Red-and-green X-braced iron lattice girder (y = 4.55..5.15)
    addBox(0.2, 0.1, 6.4, xWall + end * 0.08, 4.58, 0, ironRedMat);
    addBox(0.2, 0.1, 6.4, xWall + end * 0.08, 5.12, 0, ironRedMat);
    for (let k = -4; k <= 4; k++) {
      const kz = k * 0.68;
      const mat = Math.abs(k) >= 3 ? ironGreenMat : ironRedMat;
      const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 0.06), mat);
      d1.position.set(xWall + end * 0.09, 4.85, kz);
      d1.rotation.x = 0.72;
      g.add(d1);
      const d2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 0.06), mat);
      d2.position.set(xWall + end * 0.09, 4.85, kz);
      d2.rotation.x = -0.72;
      g.add(d2);
    }

    // Great stained-glass window with Coat of Arms of Catalonia (y = 5.2..8.55)
    addBox(0.14, 3.35, 6.2, xWall + end * 0.02, 6.88, 0, stainedMat, false, true);
    addBox(0.2, 0.12, 6.3, xWall + end * 0.06, 8.55, 0, ironRedMat);
    // Physical semicircular red iron arch rim
    const archRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.05, 0.07, 6, 14, Math.PI),
      ironRedMat
    );
    archRing.rotation.y = Math.PI / 2;
    archRing.position.set(xWall + end * 0.09, 5.45, 0);
    g.add(archRing);

    // Side bays (z = ±6.75): Side cornice + dentil sill + 4x3 glazed window + shutter
    for (const side of [-1, 1]) {
      const sz = side * 6.75;
      // Cornice only on side bays (broken at central entrance)
      addBox(0.54, 0.3, 5.4, xWall + end * 0.18, corniceY + 0.15, sz, stoneMat);
      addBox(0.24, 0.28, 5.1, xWall + end * 0.04, corniceY + 0.44, sz, dentilMat);

      // Ground shutter
      addBox(0.14, 3.15, 3.2, xWall + end * 0.02, 1.7, sz, ironDarkMat);
      // Green awning on Arnús front-right corner (as in ref_corner_arnus.jpg)
      if (end === -1 && side === 1) {
        const awning = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 4.2), awningMat);
        awning.position.set(xWall + end * 0.72, 3.55, sz);
        awning.rotation.z = end * -0.28;
        g.add(awning);
      }

      // Upper 4x3 multi-pane window (y = 5.25..8.35)
      const sw = 4.6;
      const sh = 3.05;
      const sy = 6.8;
      addBox(0.1, sh, sw, xWall - end * 0.05, sy, sz, glassMat, false, true);
      for (let m = 0; m <= 4; m++) {
        const mz = sz - sw / 2 + (m / 4) * sw;
        addBox(0.14, sh, 0.06, xWall - end * 0.01, sy, mz, mullionMat, false, false);
      }
      for (let r = 0; r <= 3; r++) {
        const ry = sy - sh / 2 + (r / 3) * sh;
        addBox(0.14, 0.06, sw, xWall - end * 0.01, ry, sz, mullionMat, false, false);
      }
    }

    // Horizontal dentil brick frieze above the 3 bays (y = 8.65..9.02)
    addBox(0.22, 0.34, W - 0.6, xWall + end * 0.04, 8.82, 0, dentilMat);

    // Triangular gable tympanum (y = 8.95..11.15)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-halfW, 8.95);
    gableShape.lineTo(0, ridgeY);
    gableShape.lineTo(halfW, 8.95);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.4, bevelEnabled: false });
    gableGeo.rotateY(Math.PI / 2);
    const gableMesh = new THREE.Mesh(gableGeo, brickShortMat);
    gableMesh.position.set(xWall - (end > 0 ? 0.4 : 0), 0, 0);
    gableMesh.castShadow = true;
    gableMesh.receiveShadow = true;
    g.add(gableMesh);

    // Small arched louvered vent in gable center
    addBox(0.18, 0.78, 1.45, xWall + end * 0.04, 9.75, 0, louverMat);
    addBox(0.24, 0.14, 1.65, xWall + end * 0.06, 10.18, 0, brickShortMat);
  }

  // --- 4. Pitched Gable Roof + Central Ridge Monitor ---
  const slopeAngle = Math.atan2(ridgeY - eavesY, halfW);
  const slopeLen = Math.hypot(halfW + 0.65, ridgeY - eavesY + 0.16);
  const roofL = L + 1.4;

  for (const side of [-1, 1]) {
    const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(roofL, 0.22, slopeLen), roofMat);
    roofPanel.position.set(
      0,
      (eavesY + ridgeY) / 2 + 0.08,
      side * (halfW / 2 + 0.25)
    );
    roofPanel.rotation.x = side * slopeAngle;
    roofPanel.castShadow = true;
    roofPanel.receiveShadow = true;
    g.add(roofPanel);
  }

  // Ridge cap beam
  addBox(roofL + 0.1, 0.26, 0.52, 0, ridgeY + 0.12, 0, stoneMat);

  // Raised central ventilation / skylight lantern along the ridge
  const lanternL = 31.0;
  const lanternW = 2.4;
  const lanternY = ridgeY + 0.22;
  addBox(lanternL, 0.5, lanternW, 0, lanternY + 0.25, 0, louverMat);
  for (const side of [-1, 1]) {
    const lRoof = new THREE.Mesh(new THREE.BoxGeometry(lanternL + 0.6, 0.1, lanternW * 0.62), roofMat);
    lRoof.position.set(0, lanternY + 0.6, side * lanternW * 0.27);
    lRoof.rotation.x = side * 0.28;
    lRoof.castShadow = true;
    g.add(lRoof);
  }

  return g;
}
