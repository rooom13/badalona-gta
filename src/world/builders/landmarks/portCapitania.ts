import * as THREE from 'three';

/**
 * 8. Port de Badalona: Edifici de Capitania i Far
 * Contemporary 4-story Capitania Marítima building (Dora Castellà & Borja Carreras-Moysi, 2005)
 * with its 1-story waterfront annex and the Far de Capitania lighthouse tower.
 * 1:1 metric scale, ground y = 0.
 *
 * Local orientation (for placement rotY = 2.881 at 730.3, 1164.9):
 *   - Main 4-story Capitania: x in [-8.8, +9.7] (18.5 m), z in [-4.4, +6.5] (10.9 m), h = 12.6 m
 *   - 1-story annex: x in [-12.8, -8.8] x z in [-6.65, +6.45] + [-8.8, -2.0] x [-6.65, -4.4], h = 3.8 m
 *   - Far de Capitania lighthouse: centered at (-18.5, 0, -2.5) on the pier esplanade
 */
export function createPortCapitania(): THREE.Group {
  const g = new THREE.Group();

  // ── Shared Materials ────────────────────────────────────────────────────────
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#9aa5b1', roughness: 0.82 });
  const stoneTrimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.7 });
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: '#585550', roughness: 0.68, metalness: 0.12 });
  const charcoalPanelMat = new THREE.MeshStandardMaterial({ color: '#2b3138', roughness: 0.55, metalness: 0.25 });
  const warmTimberMat = new THREE.MeshStandardMaterial({ color: '#8a5836', roughness: 0.72 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.55 });
  const aluminumMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.35, metalness: 0.6 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.48 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#c81e1e', roughness: 0.42 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.45 });
  const curtainGlassMat = new THREE.MeshStandardMaterial({
    color: '#4ea3b8',
    roughness: 0.14,
    metalness: 0.55,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.36,
  });
  const sconceGlowMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const lightCoreMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#facc15',
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const fresnelMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#eab308',
    emissiveIntensity: 0.9,
    roughness: 0.2,
    transparent: true,
    opacity: 0.85,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.3, metalness: 0.75 });

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    parent.add(m);
    return m;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // PART A: EDIFICI DE CAPITANIA MARÍTIMA
  // ═══════════════════════════════════════════════════════════════════════════
  const bldg = new THREE.Group();

  // Main 4-story block bounds: x in [-8.8, 9.7] (w = 18.5), z in [-4.4, 6.5] (d = 10.9)
  const mainCX = 0.45;
  const mainCZ = 1.05;
  const mainW = 18.5;
  const mainD = 10.9;

  // 1. Ground floor recessed base (y = 0 .. 3.4 m)
  addBox(bldg, mainW - 0.5, 3.4, mainD - 0.5, mainCX, 1.7, mainCZ, charcoalPanelMat);
  // Ground floor glazed reception/office bands on -Z, +Z, +X
  addBox(bldg, 13.0, 2.7, 0.2, 1.8, 1.45, -4.15, curtainGlassMat, false);
  addBox(bldg, 15.0, 2.7, 0.2, 0.45, 1.45, 6.25, curtainGlassMat, false);
  addBox(bldg, 0.2, 2.7, 8.6, 9.45, 1.45, 1.05, curtainGlassMat, false);

  // Perimeter structural columns on ground floor
  for (const x of [-8.4, -3.8, 0.8, 5.4, 9.45]) {
    addBox(bldg, 0.38, 3.45, 0.38, x, 1.725, -4.2, darkSlateMat);
    addBox(bldg, 0.38, 3.45, 0.38, x, 1.725, 6.3, darkSlateMat);
  }
  // Entrance canopy on +X (road-facing side, clear of the projecting corner glass box)
  addBox(bldg, 2.1, 0.22, 3.4, 10.35, 3.25, 3.4, charcoalPanelMat);
  addBox(bldg, 0.16, 0.12, 2.8, 11.2, 3.12, 3.4, sconceGlowMat, false, false);

  // 2. Upper 3 floors (y = 3.4 .. 12.6 m) — horizontal slate bands + continuous ribbon windows
  // Floor 2: spandrel 3.4..4.05, glass 4.05..5.65, spandrel 5.65..6.45
  // Floor 3: spandrel 6.45..7.05, glass 7.05..8.65, spandrel 8.65..9.45
  // Floor 4: spandrel 9.45..10.05, glass 10.05..11.65, parapet 11.65..12.6
  const spandrelBands: Array<[number, number]> = [
    [3.4, 4.05],
    [5.65, 7.05],
    [8.65, 10.05],
    [11.65, 12.6],
  ];
  for (const [y0, y1] of spandrelBands) {
    addBox(bldg, mainW, y1 - y0, mainD, mainCX, (y0 + y1) * 0.5, mainCZ, darkSlateMat);
    // Subtle horizontal metallic reveal trim at top of each band
    addBox(bldg, mainW + 0.08, 0.08, mainD + 0.08, mainCX, y1 - 0.04, mainCZ, charcoalPanelMat, false);
  }

  // Continuous recessed ribbon glazing on floors 2, 3, 4
  const windowBands: Array<[number, number]> = [
    [4.05, 5.65],
    [7.05, 8.65],
    [10.05, 11.65],
  ];
  for (const [y0, y1] of windowBands) {
    const h = y1 - y0;
    const yc = (y0 + y1) * 0.5;
    addBox(bldg, mainW - 0.24, h, mainD - 0.24, mainCX, yc, mainCZ, curtainGlassMat, true, false);

    // Vertical aluminum mullions along front (-Z) and back (+Z)
    for (let mx = -8.0; mx <= 9.0; mx += 2.12) {
      addBox(bldg, 0.1, h, 0.12, mx, yc, -4.35, darkIronMat, false);
      addBox(bldg, 0.1, h, 0.12, mx, yc, 6.45, darkIronMat, false);
    }
    // Vertical mullions along -X and +X ends
    for (let mz = -3.6; mz <= 5.8; mz += 2.35) {
      addBox(bldg, 0.12, h, 0.1, -8.75, yc, mz, darkIronMat, false);
      addBox(bldg, 0.12, h, 0.1, 9.65, yc, mz, darkIronMat, false);
    }
  }

  // Vertical slate corner piers & accent pilasters so the facade has crisp rhythm
  for (const [px, pz] of [
    [-8.65, -4.25],
    [-8.65, 6.35],
    [9.55, 6.35],
    [-1.8, -4.25],
    [-1.8, 6.35],
  ]) {
    addBox(bldg, 0.52, 9.2, 0.52, px, 8.0, pz, charcoalPanelMat);
  }

  // 3. Projecting 3-story glazed corner atrium at (+X, -Z) (x: 3.8..10.1, z: -4.9..0.4, y: 0..10.05)
  addBox(bldg, 6.3, 10.05, 5.3, 6.95, 5.025, -2.25, curtainGlassMat, true, true);
  // Horizontal curtain-wall transoms on the projecting glass box
  for (const ty of [3.35, 6.65, 9.95]) {
    addBox(bldg, 6.42, 0.18, 5.42, 6.95, ty, -2.25, darkIronMat, false);
  }
  // Vertical curtain-wall mullions
  for (const tx of [4.2, 5.9, 7.6, 9.3, 10.05]) {
    addBox(bldg, 0.1, 10.05, 0.14, tx, 5.025, -4.9, darkIronMat, false);
  }
  for (const tz of [-4.5, -2.8, -1.1, 0.35]) {
    addBox(bldg, 0.14, 10.05, 0.1, 10.1, 5.025, tz, darkIronMat, false);
  }

  // 4. 1-Story Waterfront Annex (h = 3.8 m) wrapping -X and -Z
  // -X wing: x in [-12.8, -8.8], z in [-6.65, 6.45]
  addBox(bldg, 4.0, 3.35, 13.1, -10.8, 1.675, -0.1, charcoalPanelMat);
  // -Z strip: x in [-8.8, -2.0], z in [-6.65, -4.4]
  addBox(bldg, 6.8, 3.35, 2.25, -5.4, 1.675, -5.525, charcoalPanelMat);
  // Cantilevered flat roof fascia over annex (y = 3.35 .. 3.85)
  addBox(bldg, 4.45, 0.5, 13.55, -10.95, 3.6, -0.1, darkSlateMat);
  addBox(bldg, 7.1, 0.5, 2.6, -5.4, 3.6, -5.6, darkSlateMat);

  // Warm timber cladding accent & glazed openings on annex waterfront faces
  addBox(bldg, 0.16, 2.6, 11.4, -12.82, 1.5, -0.1, warmTimberMat, false);
  addBox(bldg, 0.18, 2.1, 7.6, -12.84, 1.45, -0.4, curtainGlassMat, false);
  addBox(bldg, 8.6, 2.1, 0.18, -7.4, 1.45, -6.66, curtainGlassMat, false);
  // Timber pergola fins on annex roof edge
  for (let pz = -5.8; pz <= 5.4; pz += 1.4) {
    addBox(bldg, 0.12, 2.9, 0.14, -12.9, 1.45, pz, darkIronMat);
  }

  // 5. Rooftop Mechanical Penthouse, Radar & Communications Masts (y = 12.6 .. 16.4)
  addBox(bldg, 6.2, 1.45, 4.4, -1.5, 13.325, 1.4, darkSlateMat);
  addBox(bldg, 2.8, 1.1, 2.4, 4.2, 13.15, 1.8, charcoalPanelMat);
  // Perimeter parapet cap
  addBox(bldg, mainW + 0.16, 0.16, mainD + 0.16, mainCX, 12.68, mainCZ, aluminumMat, false);

  // Primary Capitania VHF / Radar mast on roof
  const roofMast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 3.8, 8), railMat);
  roofMast.position.set(-2.2, 15.2, 0.8);
  bldg.add(roofMast);
  addBox(bldg, 0.9, 0.12, 0.18, -2.2, 16.2, 0.8, whiteMat, false);
  addBox(bldg, 1.2, 0.06, 0.06, -2.2, 15.5, 0.8, aluminumMat, false);

  const secMast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 2.6, 6), aluminumMat);
  secMast.position.set(1.2, 14.6, -1.6);
  bldg.add(secMast);

  g.add(bldg);

  // ═══════════════════════════════════════════════════════════════════════════
  // PART B: FAR DE CAPITANIA (LIGHTHOUSE TOWER) ON PIER ESPLANADE
  // ═══════════════════════════════════════════════════════════════════════════
  const far = new THREE.Group();
  far.position.set(-18.5, 0, -2.5);

  // 1. Stepped octagonal/cylindrical concrete harbor plinth (y = 0 .. 1.55)
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.55, 0.45, 12), concreteMat);
  pad.position.y = 0.225;
  pad.receiveShadow = true;
  pad.castShadow = true;
  far.add(pad);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.15, 0.95, 16), concreteMat);
  plinth.position.y = 0.925;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  far.add(plinth);

  const plinthCap = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.18, 16), stoneTrimMat);
  plinthCap.position.y = 1.49;
  plinthCap.castShadow = true;
  far.add(plinthCap);

  // Access staircase & landing on +Z front leading cleanly to plinth deck (y = 0 .. 1.58)
  const landing = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.56, 0.9), concreteMat);
  landing.position.set(0, 0.78, 3.15);
  landing.castShadow = true;
  landing.receiveShadow = true;
  far.add(landing);

  for (let i = 0; i < 5; i++) {
    const stepH = 0.26;
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.56, stepH, 0.36), stoneTrimMat);
    step.position.set(0, stepH * 0.5 + i * stepH, 4.2 - i * 0.26);
    step.castShadow = true;
    step.receiveShadow = true;
    far.add(step);
  }

  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 1.4), concreteMat);
    cheek.position.set(side * 0.86, 0.475, 3.72);
    cheek.castShadow = true;
    far.add(cheek);
  }

  // 2. Main tapered white cylindrical tower (y = 1.58 .. 10.6)
  const towerH = 9.02;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.7, towerH, 16), whiteMat);
  tower.position.y = 1.58 + towerH / 2;
  tower.castShadow = true;
  tower.receiveShadow = true;
  far.add(tower);

  const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(2.78, 2.84, 0.35, 16), stoneTrimMat);
  baseCollar.position.y = 1.75;
  far.add(baseCollar);

  const midRing = new THREE.Mesh(new THREE.TorusGeometry(2.44, 0.065, 6, 16), stoneTrimMat);
  midRing.rotation.x = Math.PI / 2;
  midRing.position.y = 6.0;
  far.add(midRing);

  // Entrance doorway housing on +Z
  addBox(far, 1.38, 2.35, 0.54, 0, 2.75, 2.58, stoneTrimMat, true, false);
  addBox(far, 1.58, 0.18, 0.64, 0, 3.96, 2.62, stoneTrimMat, true, false);
  addBox(far, 1.02, 2.1, 0.58, 0, 2.65, 2.6, darkIronMat, false, false);

  const doorPorthole = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 10), brassMat);
  doorPorthole.position.set(0, 3.15, 2.91);
  far.add(doorPorthole);

  const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), sconceGlowMat);
  sconce.position.set(0, 4.2, 2.68);
  far.add(sconce);

  // Brass-rimmed porthole windows along the tower
  const portholeHeights = [5.2, 7.6, 9.5];
  const portholeAngles = [0, Math.PI * 0.55, -Math.PI * 0.55];
  for (let i = 0; i < portholeHeights.length; i++) {
    const py = portholeHeights[i];
    const ang = portholeAngles[i];
    const t = (py - 1.58) / towerH;
    const rAtY = 2.7 + (2.15 - 2.7) * t;

    const portholeGroup = new THREE.Group();
    portholeGroup.position.set(Math.sin(ang) * (rAtY - 0.01), py, Math.cos(ang) * (rAtY - 0.01));
    portholeGroup.rotation.y = ang;

    const outerCollar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 10), stoneTrimMat);
    portholeGroup.add(outerCollar);

    const brassRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 6, 10), brassMat);
    brassRim.position.z = 0.02;
    portholeGroup.add(brassRim);

    const pane = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 10), curtainGlassMat);
    pane.rotation.x = Math.PI / 2;
    portholeGroup.add(pane);

    far.add(portholeGroup);
  }

  // White/red transition collar ring
  const bandCollar = new THREE.Mesh(new THREE.TorusGeometry(2.16, 0.05, 6, 16), stoneTrimMat);
  bandCollar.rotation.x = Math.PI / 2;
  bandCollar.position.y = 10.6;
  far.add(bandCollar);

  // 3. Upper red signal band (y = 10.6 .. 12.2)
  const redBand = new THREE.Mesh(new THREE.CylinderGeometry(2.08, 2.15, 1.6, 16), redMat);
  redBand.position.y = 11.4;
  redBand.castShadow = true;
  far.add(redBand);

  // 4. Cantilevered gallery balcony & corbels (y = 12.2 .. 12.55)
  const galleryDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.48, 0.32, 16), whiteMat);
  galleryDeck.position.y = 12.36;
  galleryDeck.castShadow = true;
  galleryDeck.receiveShadow = true;
  far.add(galleryDeck);

  const galleryCurb = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.055, 6, 16), stoneTrimMat);
  galleryCurb.rotation.x = Math.PI / 2;
  galleryCurb.position.y = 12.53;
  far.add(galleryCurb);

  const corbelCount = 8;
  for (let i = 0; i < corbelCount; i++) {
    const ang = (i / corbelCount) * Math.PI * 2;
    const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.5), whiteMat);
    corbel.position.set(Math.sin(ang) * 2.32, 12.02, Math.cos(ang) * 2.32);
    corbel.rotation.y = ang;
    corbel.rotation.x = 0.25;
    far.add(corbel);
  }

  // Gallery safety railing (y = 12.52 .. 13.48)
  const railRadius = 2.64;
  const topRail = new THREE.Mesh(new THREE.TorusGeometry(railRadius, 0.032, 6, 16), railMat);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.y = 13.48;
  far.add(topRail);

  const midRail = new THREE.Mesh(new THREE.TorusGeometry(railRadius, 0.022, 6, 16), railMat);
  midRail.rotation.x = Math.PI / 2;
  midRail.position.y = 13.02;
  far.add(midRail);

  const stanchionCount = 12;
  for (let i = 0; i < stanchionCount; i++) {
    const ang = (i / stanchionCount) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.98, 6), railMat);
    post.position.set(Math.sin(ang) * railRadius, 13.01, Math.cos(ang) * railRadius);
    far.add(post);
  }

  // 5. Lantern room & Fresnel optic (y = 12.52 .. 14.85)
  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.76, 0.68, 16), redMat);
  lanternBase.position.y = 12.86;
  lanternBase.castShadow = true;
  far.add(lanternBase);

  const lanternSill = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.08, 16), darkIronMat);
  lanternSill.position.y = 13.22;
  far.add(lanternSill);

  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 1.52, 16), glassMat);
  lanternGlass.position.y = 14.02;
  far.add(lanternGlass);

  const mullionCount = 8;
  for (let i = 0; i < mullionCount; i++) {
    const ang = (i / mullionCount) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.56, 6), darkIronMat);
    bar.position.set(Math.sin(ang) * 1.66, 14.02, Math.cos(ang) * 1.66);
    far.add(bar);
  }
  const midGlassRing = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.03, 6, 16), darkIronMat);
  midGlassRing.rotation.x = Math.PI / 2;
  midGlassRing.position.y = 14.02;
  far.add(midGlassRing);

  const opticPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.35, 10), darkIronMat);
  opticPedestal.position.y = 13.4;
  far.add(opticPedestal);

  const opticDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.92, 10), fresnelMat);
  opticDrum.position.y = 14.02;
  far.add(opticDrum);

  for (const ringY of [13.72, 14.02, 14.32]) {
    const prismRing = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.038, 6, 10), brassMat);
    prismRing.rotation.x = Math.PI / 2;
    prismRing.position.y = ringY;
    far.add(prismRing);
  }

  const lightCore = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.62, 8), lightCoreMat);
  lightCore.position.y = 14.02;
  far.add(lightCore);

  // 6. Red cupola dome, ventilator ball & lightning rod (y = 14.78 .. 17.3)
  const eavesRing = new THREE.Mesh(new THREE.CylinderGeometry(1.88, 1.74, 0.16, 16), redMat);
  eavesRing.position.y = 14.86;
  eavesRing.castShadow = true;
  far.add(eavesRing);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.74, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    redMat,
  );
  dome.scale.set(1, 0.78, 1);
  dome.position.y = 14.92;
  dome.castShadow = true;
  far.add(dome);

  const ventBall = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), redMat);
  ventBall.position.y = 16.46;
  far.add(ventBall);

  const finialSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.045, 0.85, 6), darkIronMat);
  finialSpire.position.y = 17.05;
  far.add(finialSpire);

  addBox(far, 0.6, 0.03, 0.03, 0, 17.2, 0, darkIronMat, false, false);

  g.add(far);

  return g;
}
