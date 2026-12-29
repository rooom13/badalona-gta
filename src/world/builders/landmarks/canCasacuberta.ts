import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

/**
 * Biblioteca Can Casacuberta (Badalona)
 * Antiga fàbrica tèxtil modernista (1907, Joan Amigó i Barriga).
 * 1:1 scale centered at (0, 0, 0), ground base at y = 0:
 *  - +Z: Carrer de Colom (17-bay modernist sawtooth gable facade, ~120.7 m)
 *  - -X: Carrer d'Enric Borràs 47 (library entrance porch & "CAN CASACUBERTA" sign)
 *  - +X: Carrer de Mossèn Anton Romeu (L-wing extending toward -Z)
 */
export function createCanCasacuberta(): THREE.Group {
  const g = new THREE.Group();

  // --- Materials ---
  const creamTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e2d8c3';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) {
      const x = (i * 73) % w;
      const y = (i * 137) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(180,165,140,0.14)' : 'rgba(255,250,240,0.12)';
      ctx.fillRect(x, y, 4, 4);
    }
  }, 6, 2);
  const creamMat = new THREE.MeshStandardMaterial({
    map: creamTex,
    color: '#ebe2cf',
    roughness: 0.86,
  });

  const greyStuccoTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#a8acae';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = (i * 97) % w;
      const y = (i * 53) % h;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(80,84,88,0.14)' : 'rgba(235,238,240,0.14)';
      ctx.fillRect(x, y, 5, 5);
    }
  }, 4, 2);
  const greyStuccoMat = new THREE.MeshStandardMaterial({
    map: greyStuccoTex,
    color: '#b4b8ba',
    roughness: 0.9,
  });

  const zincRoofTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#7c848a';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = 'rgba(40,46,52,0.22)';
      ctx.fillRect(x, 0, 2, h);
      ctx.fillStyle = 'rgba(220,228,235,0.14)';
      ctx.fillRect(x + 2, 0, 2, h);
    }
  }, 8, 4);
  const zincRoofMat = new THREE.MeshStandardMaterial({
    map: zincRoofTex,
    color: '#8a9299',
    roughness: 0.55,
    metalness: 0.35,
  });

  const skylightMat = new THREE.MeshStandardMaterial({
    color: '#52738a',
    roughness: 0.22,
    metalness: 0.35,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#525860',
    roughness: 0.48,
    metalness: 0.42,
  });

  const lightSteelMat = new THREE.MeshStandardMaterial({
    color: '#c2c8ce',
    roughness: 0.42,
    metalness: 0.55,
  });

  const ventMat = new THREE.MeshStandardMaterial({
    color: '#28201d',
    roughness: 0.78,
  });

  const cortenMat = new THREE.MeshStandardMaterial({
    color: '#3a241d',
    roughness: 0.72,
    metalness: 0.15,
  });

  const whiteTileTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ebe9e3';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(160,158,152,0.35)';
    ctx.lineWidth = 1.5;
    for (let d = -w; d < w * 2; d += 24) {
      ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d + w, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(d + w, 0); ctx.lineTo(d, h); ctx.stroke();
    }
  }, 3, 2);
  const whiteTileMat = new THREE.MeshStandardMaterial({
    map: whiteTileTex,
    color: '#f0eee8',
    roughness: 0.55,
  });

  // Modernist painted color-field accents on the Colom stucco bays
  const accentColors = ['#8c3b42', '#7b8c5e', '#9c8848', '#4f6b7a'];
  const accentMats = accentColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88 })
  );

  // Sign texture for "CAN CASACUBERTA" on Enric Borràs entrance
  const signTex = makeCanvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#241a16';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d9c59a';
    ctx.font = '600 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CAN CASACUBERTA', w / 2, h / 2 + 2);
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.65,
  });

  // --- Helper ---
  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // --- Core dimensions ---
  const numBays = 17;
  const bayW = 7.1;
  const totalW = numBays * bayW; // 120.7 m
  const halfW = totalW / 2; // 60.35 m
  const mainD = 22.0; // z: -11 .. +11
  const halfD = mainD / 2; // 11.0 m
  const wallH = 5.4;

  // 1. Main body core (set slightly inside the Colom facade so grey bay panels read as recessed)
  // Mossèn Anton Romeu (+X) street line skews inward by dx/dz = +0.181 (~10.26 deg)
  const mossSkew = 0.181;
  const mossAngle = Math.atan(mossSkew); // +0.1790 rad

  // Extrude main body & L-wing in (x, z) so the +X wall aligns parallel to c/ de Mossèn Anton Romeu
  const extrudeXZ = (pts: [number, number][], h: number, mat: THREE.Material) => {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      shape.lineTo(pts[i][0], -pts[i][1]);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  const mainEastRearX = halfW - 0.3 - mossSkew * (mainD - 0.5);
  extrudeXZ(
    [
      [-halfW + 0.3, halfD - 0.5],
      [halfW - 0.3, halfD - 0.5],
      [mainEastRearX, -halfD],
      [-halfW + 0.3, -halfD],
    ],
    wallH,
    creamMat
  );

  // L-wing on Mossèn Anton Romeu (+X) side extending toward -Z (z: -33 .. -11)
  const wingD = 22.0;
  const wingWestX = 34.5;
  const wingEastFrontX = halfW - 0.3 - mossSkew * mainD;
  const wingEastRearX = halfW - 0.3 - mossSkew * (mainD + wingD);
  extrudeXZ(
    [
      [wingWestX, -halfD],
      [wingEastFrontX, -halfD],
      [wingEastRearX, -halfD - wingD],
      [wingWestX, -halfD - wingD],
    ],
    wallH,
    creamMat
  );

  // 2. Continuous base plinth along Colom (+Z) & Mossèn Anton Romeu (+X)
  addBox(totalW + 0.4, 0.65, 0.45, 0, 0.325, halfD + 0.05, creamMat);

  // 3. Shared geometries for the 17 Colom modernist bays
  // 3a. Bay grey stucco panel with gable peak
  const bayShape = new THREE.Shape();
  const bwHalf = bayW / 2 - 0.32;
  bayShape.moveTo(-bwHalf, 0.65);
  bayShape.lineTo(bwHalf, 0.65);
  bayShape.lineTo(bwHalf, 5.35);
  bayShape.lineTo(0, 7.55);
  bayShape.lineTo(-bwHalf, 5.35);
  bayShape.closePath();
  const bayPanelGeo = new THREE.ExtrudeGeometry(bayShape, { depth: 0.18, bevelEnabled: false });

  // 3b. Secessionist cream gable crown architrave
  const crownShape = new THREE.Shape();
  const cw = bayW / 2 - 0.05;
  crownShape.moveTo(-cw, 5.15);
  crownShape.quadraticCurveTo(-cw + 0.45, 5.65, -1.45, 6.45);
  crownShape.lineTo(0, 7.75);
  crownShape.lineTo(1.45, 6.45);
  crownShape.quadraticCurveTo(cw - 0.45, 5.65, cw, 5.15);
  crownShape.lineTo(cw, 5.65);
  crownShape.lineTo(1.6, 6.85);
  crownShape.lineTo(0, 8.25);
  crownShape.lineTo(-1.6, 6.85);
  crownShape.lineTo(-cw, 5.65);
  crownShape.closePath();
  const crownGeo = new THREE.ExtrudeGeometry(crownShape, { depth: 0.42, bevelEnabled: false });

  // 3c. Triangular louvered gable vent
  const ventShape = new THREE.Shape();
  ventShape.moveTo(-1.45, 6.42);
  ventShape.lineTo(1.45, 6.42);
  ventShape.lineTo(0, 7.45);
  ventShape.closePath();
  const ventGeo = new THREE.ExtrudeGeometry(ventShape, { depth: 0.22, bevelEnabled: false });

  // 3d. Inverted triangular window below vent
  const triWinShape = new THREE.Shape();
  triWinShape.moveTo(-0.55, 6.32);
  triWinShape.lineTo(0.55, 6.32);
  triWinShape.lineTo(0, 5.68);
  triWinShape.closePath();
  const triWinGeo = new THREE.ExtrudeGeometry(triWinShape, { depth: 0.24, bevelEnabled: false });

  // 3e. Flared buttress pilaster profile (extruded along Z)
  const pilasterShape = new THREE.Shape();
  pilasterShape.moveTo(-0.72, 0.65);
  pilasterShape.lineTo(0.72, 0.65);
  pilasterShape.quadraticCurveTo(0.36, 2.3, 0.32, 5.45);
  pilasterShape.lineTo(-0.32, 5.45);
  pilasterShape.quadraticCurveTo(-0.36, 2.3, -0.72, 0.65);
  const pilasterGeo = new THREE.ExtrudeGeometry(pilasterShape, { depth: 0.38, bevelEnabled: false });

  // 3f. Sawtooth shed roof prism (extruded along Z across main body)
  const shedShape = new THREE.Shape();
  shedShape.moveTo(-bayW / 2, wallH);
  shedShape.lineTo(bayW / 2, wallH);
  shedShape.lineTo(bayW / 2 - 1.35, wallH + 2.35);
  shedShape.closePath();
  const shedGeo = new THREE.ExtrudeGeometry(shedShape, {
    depth: mainD - 1.4,
    bevelEnabled: false,
  });

  // 3g. Glazed north-light strip on the steep face of each sawtooth
  const shedGlassH = Math.hypot(1.35, 2.35);
  const shedGlassAngle = Math.atan2(2.35, 1.35);

  // Build 17 Colom bays + 17 sawtooth shed roofs
  for (let i = 0; i < numBays; i++) {
    const bx = -halfW + (i + 0.5) * bayW;

    const panel = new THREE.Mesh(bayPanelGeo, greyStuccoMat);
    panel.position.set(bx, 0, halfD - 0.14);
    panel.castShadow = true;
    panel.receiveShadow = true;
    g.add(panel);

    const crown = new THREE.Mesh(crownGeo, creamMat);
    crown.position.set(bx, 0, halfD - 0.14);
    crown.castShadow = true;
    crown.receiveShadow = true;
    g.add(crown);

    const vent = new THREE.Mesh(ventGeo, ventMat);
    vent.position.set(bx, 0, halfD - 0.12);
    g.add(vent);

    // Dark bronze horizontal sill bar under the triangular vent
    addBox(3.1, 0.12, 0.24, bx, 6.4, halfD - 0.02, ventMat, false);

    const triWin = new THREE.Mesh(triWinGeo, skylightMat);
    triWin.position.set(bx, 0, halfD - 0.12);
    g.add(triWin);

    // Subtle geometric color-field accent on alternating bays (as in ref photos)
    const accentMat = accentMats[i % accentMats.length];
    const accentW = 1.35 + (i % 3) * 0.25;
    const accentH = 2.4 + (i % 2) * 0.6;
    const accent = new THREE.Mesh(new THREE.BoxGeometry(accentW, accentH, 0.06), accentMat);
    accent.position.set(bx + ((i % 2 === 0 ? 1 : -1) * 0.25), 4.0, halfD + 0.03);
    accent.rotation.z = i % 2 === 0 ? 0.16 : -0.14;
    g.add(accent);

    // Sawtooth shed roof behind the gable
    const shed = new THREE.Mesh(shedGeo, zincRoofMat);
    shed.position.set(bx, 0, -halfD + 0.7);
    shed.castShadow = true;
    shed.receiveShadow = true;
    g.add(shed);

    // Skylight glass strip on the steep face (+X side of each shed)
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, shedGlassH * 0.76, mainD - 2.0),
      skylightMat
    );
    glass.position.set(bx + bayW / 2 - 0.68, wallH + 1.18, 0);
    glass.rotation.z = Math.PI / 2 - shedGlassAngle;
    g.add(glass);
  }

  // 18 flared buttress pilasters along Colom (+Z)
  for (let i = 0; i <= numBays; i++) {
    const px = -halfW + i * bayW;
    const pil = new THREE.Mesh(pilasterGeo, creamMat);
    pil.position.set(px, 0, halfD - 0.08);
    pil.castShadow = true;
    pil.receiveShadow = true;
    g.add(pil);

    // Two horizontal Secessionist relief bars (=) near top of pilaster
    addBox(1.22, 0.18, 0.46, px, 4.45, halfD + 0.12, creamMat, false);
    addBox(1.22, 0.18, 0.46, px, 4.82, halfD + 0.12, creamMat, false);
  }

  // Corner pylon at Enric Borràs / Colom (-X, +Z)
  addBox(1.65, 8.6, 1.65, -halfW + 0.1, 4.3, halfD - 0.25, creamMat);
  // Corner pylon at Mossèn Anton Romeu / Colom (+X, +Z)
  addBox(1.5, 7.2, 1.5, halfW - 0.1, 3.6, halfD - 0.25, creamMat);

  // 4. Carrer d'Enric Borràs 47 Main Library Entrance (-X face)
  const entX = -halfW;
  // White tiled corner wall near Colom (z: +4.5 .. +10.5)
  addBox(0.35, 5.4, 6.0, entX - 0.08, 2.7, 7.5, whiteTileMat);
  // Dark brown/corten entrance wall (z: -10.5 .. -2.5)
  addBox(0.35, 3.4, 8.2, entX - 0.08, 1.7, -6.4, cortenMat);
  // "CAN CASACUBERTA" sign panel facing -X
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 6.2), signMat);
  signMesh.position.set(entX - 0.26, 2.45, -6.4);
  g.add(signMesh);

  // Glazed upper clerestory gallery above the entrance (-X face)
  addBox(0.28, 1.8, 14.5, entX - 0.05, 4.3, -3.2, skylightMat);
  // Dark metal canopy sloping up toward street along -X (x: -60.35 .. -64.4)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 16.2), darkMetalMat);
  canopy.position.set(entX - 2.15, 5.15, -2.5);
  canopy.rotation.z = 0.09;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);
  // Outer fascia beam & slender steel columns supporting the canopy
  addBox(0.18, 0.26, 16.2, entX - 4.25, 5.32, -2.5, lightSteelMat, false);
  for (const cz of [-10.2, -3.8, 2.6, 5.2]) {
    addBox(0.16, 5.25, 0.16, entX - 4.1, 2.625, cz, lightSteelMat);
  }

  // 5. Modern library upper volume & HVAC/clerestory box (set back behind Colom sheds)
  addBox(34.0, 2.9, 10.5, 24.0, wallH + 1.45, -5.5, darkMetalMat);
  addBox(33.2, 1.0, 10.65, 24.0, wallH + 2.0, -5.5, skylightMat, false);
  addBox(34.4, 0.22, 10.8, 24.0, wallH + 2.95, -5.5, lightSteelMat, false);

  // 6. Mossèn Anton Romeu (+X) facade (skewed parallel to street) & L-wing sawtooth roofs
  const mossLen = Math.hypot(mossSkew * (mainD + wingD), mainD + wingD);
  const mossGroup = new THREE.Group();
  mossGroup.position.set(halfW, 0, halfD);
  mossGroup.rotation.y = mossAngle;
  g.add(mossGroup);

  const addMossBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    mossGroup.add(m);
  };

  addMossBox(0.45, 0.65, mossLen, 0.05, 0.325, -mossLen / 2, creamMat);
  const mossBays = 6;
  const mossBayD = mossLen / mossBays;
  for (let i = 0; i < mossBays; i++) {
    const bz = -(i + 0.5) * mossBayD;
    addMossBox(0.25, 4.6, mossBayD - 0.7, -0.05, 2.8, bz, greyStuccoMat, false);
    if (i > 0) {
      addMossBox(0.45, 5.8, 0.75, 0.05, 2.9, -i * mossBayD, creamMat);
    }
  }
  addMossBox(0.45, 5.8, 0.75, 0.05, 2.9, -mossLen, creamMat);

  // Sawtooth roofs over the L-wing (kept inside wingWestX .. wingEastRearX)
  const wingRoofBays = 3;
  const wingRoofW = (wingEastRearX - wingWestX) / wingRoofBays;
  for (let i = 0; i < wingRoofBays; i++) {
    const wingShed = new THREE.Mesh(shedGeo, zincRoofMat);
    wingShed.scale.set(wingRoofW / bayW, 0.85, wingD / (mainD - 1.4));
    wingShed.position.set(wingWestX + (i + 0.5) * wingRoofW, 0, -halfD - wingD);
    wingShed.castShadow = true;
    wingShed.receiveShadow = true;
    g.add(wingShed);
  }

  // 7. Rear (-Z) facade pilasters & high factory windows
  for (let x = -halfW + 7.1; x < wingWestX; x += 7.1) {
    addBox(0.6, wallH + 0.4, 0.35, x, (wallH + 0.4) / 2, -halfD - 0.25, creamMat);
    addBox(4.8, 1.5, 0.2, x - 3.55, 3.6, -halfD - 0.22, skylightMat, false);
  }

  return g;
}
