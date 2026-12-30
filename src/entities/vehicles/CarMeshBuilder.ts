import * as THREE from 'three';
import type { Vehicle, VehiclePreset } from '../Vehicle';

export function buildCarMesh(this: Vehicle, preset: VehiclePreset, customColor?: string) {
  const isSuv = preset === 'suv';
  const isTaxi = preset === 'taxi';
  const isSuper = preset === 'supercar';
  const isElectric = preset === 'electric';

  // True compact European city-car proportions so the car fits cleanly inside Badalona's narrow lanes!
  const bodyW = isSuv ? 1.66 : isTaxi ? 1.56 : 1.62;
  const bodyL = isSuper ? 3.85 : isElectric ? 3.78 : isSuv ? 3.8 : 3.68;
  const bodyH = isSuper ? 0.38 : isElectric ? 0.41 : isSuv ? 0.58 : 0.44;
  const cabinH = isSuper ? 0.34 : isElectric ? 0.37 : isSuv ? 0.52 : 0.44;
  this.wheelRadius = isSuv ? 0.34 : 0.29;
  const wheelR = this.wheelRadius;

  const mainColor =
    customColor || (isSuper ? '#dc2626' : isElectric ? '#06b6d4' : isTaxi ? '#111827' : '#2563eb');

  // Showroom automotive clearcoat paint & glossy reflective tinted glass
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: mainColor,
    roughness: 0.2,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const yellowTaxiMat = new THREE.MeshPhysicalMaterial({
    color: '#facc15',
    roughness: 0.24,
    metalness: 0.32,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#12151c',
    roughness: 0.52,
    metalness: 0.38,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#181c24',
    roughness: 0.32,
    metalness: 0.55,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.14,
    metalness: 0.94,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0a1624',
    roughness: 0.05,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 1.0,
  });
  this.headlightMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: new THREE.Color('#fff7d6'),
    emissiveIntensity: 0.55,
  });
  this.brakeLightMat = new THREE.MeshStandardMaterial({
    color: '#991b1b',
    emissive: new THREE.Color('#ff1e1e'),
    emissiveIntensity: 0.45,
  });
  this.reverseLightMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.08,
  });

  const baseY = wheelR * 0.82;
  const halfL = bodyL * 0.5;
  const cabinBottomY = baseY + bodyH;
  const cabinW = bodyW * (isSuper ? 0.76 : 0.82);
  const cabinL = isSuper ? bodyL * 0.44 : isSuv ? bodyL * 0.56 : bodyL * 0.48;
  const cabinZ = isSuper ? 0.14 : isSuv ? 0.16 : 0.1;

  // Helper: extrude a 2D side profile (x = +front .. -rear, y = height) across width with smooth bevels
  const extrudeSideProfile = (
    shape: THREE.Shape,
    width: number,
    bevelT = 0.05,
    bevelS = 0.04
  ) => {
    const innerW = Math.max(0.05, width - bevelT * 2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: innerW,
      bevelEnabled: true,
      bevelThickness: bevelT,
      bevelSize: bevelS,
      bevelSegments: 3,
    });
    geo.translate(0, 0, -innerW * 0.5);
    geo.rotateY(Math.PI / 2); // +shapeX -> -Z (front), +shapeY -> +Y (up), depth -> X (left..right)
    geo.computeVertexNormals();
    return geo;
  };

  // 1. Sculpted Aerodynamic Lower Body Silhouette (no more boxy rectangles!)
  const bodyShape = new THREE.Shape();
  if (isSuper) {
    bodyShape.moveTo(halfL, baseY + 0.05); // aggressive low nose lip
    bodyShape.lineTo(halfL * 0.96, baseY + bodyH * 0.62); // nose tip
    bodyShape.quadraticCurveTo(halfL * 0.68, baseY + bodyH * 0.88, halfL * 0.34, cabinBottomY); // sleek hood
    bodyShape.lineTo(-halfL * 0.38, cabinBottomY + 0.04); // rising sport beltline
    bodyShape.quadraticCurveTo(-halfL * 0.72, cabinBottomY + 0.08, -halfL * 0.98, cabinBottomY + 0.02); // rear haunch
    bodyShape.lineTo(-halfL, baseY + 0.11); // Kammback tail
    bodyShape.lineTo(-halfL * 0.84, baseY + 0.03); // diffuser undercut
    bodyShape.lineTo(halfL * 0.88, baseY + 0.02); // flat underbody
    bodyShape.closePath();
  } else if (isSuv) {
    bodyShape.moveTo(halfL, baseY + 0.08);
    bodyShape.lineTo(halfL * 0.95, cabinBottomY - 0.06);
    bodyShape.lineTo(halfL * 0.42, cabinBottomY);
    bodyShape.lineTo(-halfL * 0.94, cabinBottomY);
    bodyShape.lineTo(-halfL, baseY + 0.12);
    bodyShape.lineTo(halfL * 0.9, baseY + 0.06);
    bodyShape.closePath();
  } else {
    bodyShape.moveTo(halfL, baseY + 0.06);
    bodyShape.lineTo(halfL * 0.94, baseY + bodyH * 0.76);
    bodyShape.lineTo(halfL * 0.38, cabinBottomY);
    bodyShape.lineTo(-halfL * 0.94, cabinBottomY + 0.02);
    bodyShape.lineTo(-halfL, baseY + 0.1);
    bodyShape.lineTo(halfL * 0.88, baseY + 0.04);
    bodyShape.closePath();
  }

  const sculptedBody = new THREE.Mesh(
    extrudeSideProfile(bodyShape, bodyW, 0.055, 0.038),
    paintMat
  );
  sculptedBody.castShadow = true;
  sculptedBody.receiveShadow = true;
  this.bodyTiltGroup.add(sculptedBody);

  // Sculpted sport hood power-dome & side aero intakes on supercar
  if (isSuper) {
    const hoodDome = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.42, 0.035, bodyL * 0.24), paintMat);
    hoodDome.position.set(0, cabinBottomY - 0.04, -bodyL * 0.28);
    hoodDome.rotation.x = 0.12;
    this.bodyTiltGroup.add(hoodDome);

    for (const sx of [-bodyW * 0.502, bodyW * 0.502]) {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.035, bodyH * 0.56, 0.44), carbonMat);
      intake.position.set(sx, baseY + bodyH * 0.54, bodyL * 0.14);
      this.bodyTiltGroup.add(intake);
    }
  }

  // Carbon front splitter, side skirts & 4-fin rear racing diffuser
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.98, 0.045, 0.36), carbonMat);
  splitter.position.set(0, baseY + 0.015, -bodyL * 0.46);
  this.bodyTiltGroup.add(splitter);
  const skirts = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.05, 0.065, bodyL * 0.54), carbonMat);
  skirts.position.set(0, baseY + 0.035, 0.0);
  this.bodyTiltGroup.add(skirts);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.86, 0.13, 0.16), carbonMat);
  diffuser.position.set(0, baseY + 0.075, bodyL * 0.465);
  this.bodyTiltGroup.add(diffuser);
  for (const fx of [-0.26, -0.09, 0.09, 0.26]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.16), darkTrimMat);
    fin.position.set(fx, baseY + 0.07, bodyL * 0.485);
    this.bodyTiltGroup.add(fin);
  }

  // Quad / Dual chrome sport exhaust tips
  const exhaustGeo = new THREE.CylinderGeometry(0.044, 0.048, 0.16, 10);
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaustXs = isSuper ? [-0.46, -0.34, 0.34, 0.46] : [-0.38, 0.38];
  for (const sx of exhaustXs) {
    const tip = new THREE.Mesh(exhaustGeo, chromeMat);
    tip.position.set(sx, baseY + 0.085, bodyL * 0.495);
    this.bodyTiltGroup.add(tip);
  }

  // Classic Barcelona/Badalona AMB Taxi yellow doors!
  if (isTaxi) {
    const doorStripe = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.025, bodyH * 0.92, bodyL * 0.44),
      yellowTaxiMat
    );
    doorStripe.position.set(0, baseY + bodyH * 0.5, 0.04);
    this.bodyTiltGroup.add(doorStripe);
  }

  // 2. Seamless Extruded Glass Canopy + Flush Painted Roof & A/B/C Pillars (zero sticking-out glass boxes!)
  const glassShape = new THREE.Shape();
  const roofTopY = cabinBottomY + cabinH;
  if (isSuper) {
    // Flowing fastback coupe canopy: raked windshield -> curved roof -> fastback rear glass
    glassShape.moveTo(halfL * 0.33, cabinBottomY - 0.03);
    glassShape.lineTo(halfL * 0.03, roofTopY);
    glassShape.quadraticCurveTo(-halfL * 0.14, roofTopY + 0.03, -halfL * 0.30, roofTopY - 0.01);
    glassShape.lineTo(-halfL * 0.68, cabinBottomY + 0.02);
    glassShape.closePath();
  } else if (isSuv) {
    glassShape.moveTo(halfL * 0.38, cabinBottomY - 0.02);
    glassShape.lineTo(halfL * 0.18, roofTopY);
    glassShape.lineTo(-halfL * 0.72, roofTopY);
    glassShape.lineTo(-halfL * 0.88, cabinBottomY - 0.01);
    glassShape.closePath();
  } else {
    glassShape.moveTo(halfL * 0.34, cabinBottomY - 0.02);
    glassShape.lineTo(halfL * 0.12, roofTopY);
    glassShape.lineTo(-halfL * 0.44, roofTopY);
    glassShape.lineTo(-halfL * 0.70, cabinBottomY - 0.01);
    glassShape.closePath();
  }

  const glassCanopy = new THREE.Mesh(
    extrudeSideProfile(glassShape, cabinW, 0.04, 0.025),
    glassMat
  );
  glassCanopy.castShadow = true;
  this.bodyTiltGroup.add(glassCanopy);

  // Flush painted roof skin sitting cleanly atop the glass canopy
  const roofShape = new THREE.Shape();
  if (isSuper) {
    roofShape.moveTo(halfL * 0.05, roofTopY - 0.025);
    roofShape.quadraticCurveTo(-halfL * 0.13, roofTopY + 0.042, -halfL * 0.32, roofTopY - 0.015);
    roofShape.lineTo(-halfL * 0.34, roofTopY - 0.045);
    roofShape.lineTo(halfL * 0.03, roofTopY - 0.05);
    roofShape.closePath();
  } else if (isSuv) {
    roofShape.moveTo(halfL * 0.19, roofTopY - 0.02);
    roofShape.lineTo(halfL * 0.17, roofTopY + 0.025);
    roofShape.lineTo(-halfL * 0.73, roofTopY + 0.025);
    roofShape.lineTo(-halfL * 0.74, roofTopY - 0.02);
    roofShape.closePath();
  } else {
    roofShape.moveTo(halfL * 0.13, roofTopY - 0.02);
    roofShape.lineTo(halfL * 0.11, roofTopY + 0.025);
    roofShape.lineTo(-halfL * 0.45, roofTopY + 0.025);
    roofShape.lineTo(-halfL * 0.46, roofTopY - 0.02);
    roofShape.closePath();
  }
  const roofSkin = new THREE.Mesh(
    extrudeSideProfile(roofShape, cabinW * 0.94, 0.03, 0.015),
    paintMat
  );
  this.bodyTiltGroup.add(roofSkin);

  // Painted exterior A-pillars, B-pillars & C-pillars framing the flush side windows
  const exteriorPillarGroup = new THREE.Group();
  const addExteriorPillar = (
    xTop: number,
    yTop: number,
    xBot: number,
    yBot: number,
    thick: number,
    mat: THREE.Material
  ) => {
    const zTop = -xTop;
    const zBot = -xBot;
    const len = Math.hypot(yTop - yBot, zTop - zBot);
    const tilt = Math.atan2(zTop - zBot, yTop - yBot);
    for (const sx of [-cabinW * 0.485, cabinW * 0.485]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.036, len, thick), mat);
      p.position.set(sx, (yTop + yBot) * 0.5, (zTop + zBot) * 0.5);
      p.rotation.x = tilt;
      exteriorPillarGroup.add(p);
    }
  };

  if (isSuper) {
    addExteriorPillar(halfL * 0.03, roofTopY - 0.01, halfL * 0.32, cabinBottomY, 0.048, paintMat); // A-pillar
    addExteriorPillar(-halfL * 0.11, roofTopY, -halfL * 0.13, cabinBottomY + 0.01, 0.04, darkTrimMat); // B-pillar
    addExteriorPillar(-halfL * 0.29, roofTopY - 0.01, -halfL * 0.65, cabinBottomY + 0.02, 0.075, paintMat); // C-pillar
  } else if (isSuv) {
    addExteriorPillar(halfL * 0.18, roofTopY, halfL * 0.37, cabinBottomY, 0.05, paintMat);
    addExteriorPillar(-halfL * 0.18, roofTopY, -halfL * 0.18, cabinBottomY, 0.045, darkTrimMat);
    addExteriorPillar(-halfL * 0.71, roofTopY, -halfL * 0.86, cabinBottomY, 0.07, paintMat);
  } else {
    addExteriorPillar(halfL * 0.12, roofTopY, halfL * 0.33, cabinBottomY, 0.048, paintMat);
    addExteriorPillar(-halfL * 0.14, roofTopY, -halfL * 0.14, cabinBottomY, 0.042, darkTrimMat);
    addExteriorPillar(-halfL * 0.43, roofTopY, -halfL * 0.68, cabinBottomY, 0.068, paintMat);
  }
  this.bodyTiltGroup.add(exteriorPillarGroup);
  this.exteriorCabinMeshes.push(glassCanopy, roofSkin, exteriorPillarGroup);

  // Aerodynamic wing mirrors on slim stalks
  for (const sx of [-bodyW * 0.535, bodyW * 0.535]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.065, 0.10), paintMat);
    mirror.position.set(sx, cabinBottomY + 0.09, -halfL * 0.18);
    this.bodyTiltGroup.add(mirror);
  }

  // === FIRST-PERSON DRIVER COCKPIT INTERIOR (Left-hand drive, shown in Cockpit POV) ===
  buildCockpitInterior.call(this, bodyW, cabinW, cabinH, cabinL, cabinZ, cabinBottomY, darkTrimMat, chromeMat);

  if (isTaxi) {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.14, 0.18),
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: new THREE.Color('#22c55e'),
        emissiveIntensity: 0.7,
      })
    );
    sign.position.set(0, cabinBottomY + cabinH + 0.07, cabinZ - 0.08);
    this.bodyTiltGroup.add(sign);
  }

  // Swan-neck carbon rear GT wing with side endplates!
  if (isSuper) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.96, 0.038, 0.22), carbonMat);
    wing.position.set(0, cabinBottomY + 0.25, bodyL * 0.43);
    wing.rotation.x = 0.08;
    wing.castShadow = true;
    this.bodyTiltGroup.add(wing);
    for (const sx of [-bodyW * 0.48, bodyW * 0.48]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.13, 0.26), carbonMat);
      endplate.position.set(sx, cabinBottomY + 0.24, bodyL * 0.43);
      this.bodyTiltGroup.add(endplate);
    }
    for (const sx of [-0.36, 0.36]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.10), carbonMat);
      strut.position.set(sx, cabinBottomY + 0.13, bodyL * 0.42);
      strut.rotation.x = -0.18;
      this.bodyTiltGroup.add(strut);
    }
  }

  // Aggressive front honeycomb grille, twin side air intakes & sleek angular LED headlights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.56, bodyH * 0.32, 0.06), darkTrimMat);
  grille.position.set(0, baseY + bodyH * 0.24, -bodyL * 0.495);
  this.bodyTiltGroup.add(grille);

  for (const sx of [-bodyW * 0.35, bodyW * 0.35]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.08), darkTrimMat);
    housing.position.set(sx, baseY + bodyH * 0.56, -bodyL * 0.485);
    housing.rotation.y = sx < 0 ? 0.18 : -0.18;
    this.bodyTiltGroup.add(housing);

    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.085), this.headlightMat);
    hl.position.set(sx, baseY + bodyH * 0.57, -bodyL * 0.49);
    hl.rotation.y = sx < 0 ? 0.18 : -0.18;
    this.bodyTiltGroup.add(hl);
  }

  // Two corner Sportcar Taillight Clusters (each corner: upper red LED brake/tail lamp + lower white reverse lamp)
  const rearFaceZ = halfL + 0.032;
  for (const side of [-1, 1]) {
    const cx = side * bodyW * 0.34;
    const cy = baseY + bodyH * 0.64;

    // Dark recessed sportcar bezel on each rear corner
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.125, 0.036), darkTrimMat);
    bezel.position.set(cx, cy, rearFaceZ);
    this.bodyTiltGroup.add(bezel);

    // Upper red sportcar LED brake / position lamp
    const redLamp = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.048, 0.044), this.brakeLightMat);
    redLamp.position.set(cx, cy + 0.026, rearFaceZ + 0.008);
    redLamp.rotation.z = side * 0.05;
    this.bodyTiltGroup.add(redLamp);

    // Lower white reverse lamp ("luz blanca marcha atrás")
    const revLamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.034, 0.044), this.reverseLightMat);
    revLamp.position.set(cx - side * 0.015, cy - 0.026, rearFaceZ + 0.008);
    revLamp.rotation.z = side * 0.05;
    this.bodyTiltGroup.add(revLamp);

    // Individual rear SpotLight per corner taillight cluster aimed back & down onto the road
    const rearSpot = new THREE.SpotLight('#ff1e1e', 0, 14, Math.PI * 0.34, 0.75, 1.5);
    rearSpot.position.set(cx, cy, rearFaceZ + 0.05);
    const rearTarget = new THREE.Object3D();
    rearTarget.position.set(cx * 1.1, 0.05, rearFaceZ + 7.5);
    this.bodyTiltGroup.add(rearTarget);
    rearSpot.target = rearTarget;
    this.bodyTiltGroup.add(rearSpot);
    this.tailLights.push(rearSpot);
  }

  // Dual blue nitro exhaust flames (visible during double-W 300 km/h turbo!)
  const flameGeo = new THREE.ConeGeometry(0.11, 0.82, 7);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.9,
  });
  for (const sx of [-0.38, 0.38]) {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(sx, baseY + 0.09, bodyL * 0.5 + 0.38);
    flame.visible = false;
    this.bodyTiltGroup.add(flame);
    this.nitroFlames.push(flame);
  }

  // Fiery Orange-Yellow Anti-Lag / Shift Backfire Flames ("petardeo / lanzallamas") + ground flash light!
  const bfGeo = new THREE.ConeGeometry(0.16, 1.05, 7);
  bfGeo.rotateX(Math.PI / 2);
  const bfMat = new THREE.MeshBasicMaterial({
    color: '#ff6b1a',
    transparent: true,
    opacity: 0.95,
  });
  for (const sx of [-0.38, 0.38]) {
    const bf = new THREE.Mesh(bfGeo, bfMat);
    bf.position.set(sx, baseY + 0.09, bodyL * 0.5 + 0.48);
    bf.visible = false;
    this.bodyTiltGroup.add(bf);
    this.backfireFlames.push(bf);
  }
  this.backfireLight = new THREE.PointLight('#ff7722', 0, 9, 1.8);
  this.backfireLight.position.set(0, baseY + 0.15, bodyL * 0.5 + 0.55);
  this.bodyTiltGroup.add(this.backfireLight);

  for (const sx of [-0.52, 0.52]) {
    const spot = new THREE.SpotLight('#fff6d9', 0, 62, Math.PI * 0.24, 0.55, 1.4);
    spot.position.set(sx, baseY + bodyH * 0.56, -bodyL * 0.52);
    const target = new THREE.Object3D();
    target.position.set(sx * 0.8, 0.1, -bodyL * 0.52 - 24);
    this.bodyTiltGroup.add(target);
    spot.target = target;
    this.bodyTiltGroup.add(spot);
    this.spotLights.push(spot);
  }

  // Sculpted 5-spoke sport alloy wheels with dark tires, brake discs & stationary red brake calipers!
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.23, 22);
  wheelGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: '#111317', roughness: 0.88 });
  const barrelGeo = new THREE.CylinderGeometry(wheelR * 0.72, wheelR * 0.72, 0.238, 18);
  barrelGeo.rotateZ(Math.PI / 2);
  const rimRingGeo = new THREE.TorusGeometry(wheelR * 0.68, 0.016, 8, 22);
  rimRingGeo.rotateY(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.022, wheelR * 1.32, 0.034);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.2, wheelR * 0.2, 0.252, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const brakeDiscGeo = new THREE.CylinderGeometry(wheelR * 0.52, wheelR * 0.52, 0.025, 16);
  brakeDiscGeo.rotateZ(Math.PI / 2);
  const discMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.35, metalness: 0.88 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.28, metalness: 0.4 });
  const caliperGeo = new THREE.BoxGeometry(0.055, wheelR * 0.42, wheelR * 0.26);

  const wheelCoords: [number, number, boolean][] = [
    [-bodyW * 0.48, -bodyL * 0.30, true],
    [bodyW * 0.48, -bodyL * 0.30, true],
    [-bodyW * 0.48, bodyL * 0.30, false],
    [bodyW * 0.48, bodyL * 0.30, false],
  ];

  for (const [wx, wz, isFront] of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelR, wz);
    const outerSign = Math.sign(wx);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const barrel = new THREE.Mesh(barrelGeo, darkTrimMat);
    const rimRing = new THREE.Mesh(rimRingGeo, chromeMat);
    rimRing.position.x = outerSign * 0.105;
    const hub = new THREE.Mesh(hubGeo, darkTrimMat);
    spinGroup.add(tire, barrel, rimRing, hub);

    // 5 sport alloy spokes on the outer face
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, chromeMat);
      spoke.position.x = outerSign * 0.102;
      spoke.rotation.x = (s * Math.PI) / 5;
      spinGroup.add(spoke);
    }

    // Metallic brake disc + stationary red sport brake caliper
    const disc = new THREE.Mesh(brakeDiscGeo, discMat);
    disc.position.x = outerSign * 0.055;
    spinGroup.add(disc);

    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(outerSign * 0.068, 0.02, isFront ? 0.08 : -0.08);
    pivot.add(caliper);

    pivot.add(spinGroup);
    this.root.add(pivot);
    this.wheelPivots.push(pivot);
    this.wheelBaseY.push(wheelR);
    this.wheelLocalCoords.push([wx, wz]);
    this.wheelMeshes.push(spinGroup);
    if (isFront) this.frontWheelPivots.push(pivot);
  }
}

function buildCockpitInterior(
  this: Vehicle,
  bodyW: number,
  cabinW: number,
  cabinH: number,
  cabinL: number,
  cabinZ: number,
  cabinBottomY: number,
  darkTrimMat: THREE.Material,
  chromeMat: THREE.Material
) {
  const interiorMat = new THREE.MeshStandardMaterial({
    color: '#11161f',
    roughness: 0.78,
    metalness: 0.18,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#1c222d',
    roughness: 0.62,
    metalness: 0.12,
  });
  const redStripeMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const screenMat = new THREE.MeshBasicMaterial({ color: '#0f2942' });

  const driverX = -cabinW * 0.24;
  const eyeY = cabinBottomY + Math.max(0.34, cabinH * 0.88);
  const eyeZ = cabinZ - 0.04;
  const dashZ = eyeZ - 0.62;
  const dashY = eyeY - 0.27;
  const roofY = eyeY + 0.26;

  // Driver eye anchor inside bodyTiltGroup so camera moves with suspension, pitch, roll & jumps!
  this.cockpitEyeAnchor.position.set(driverX, eyeY, eyeZ);
  this.bodyTiltGroup.add(this.cockpitEyeAnchor);

  // Sleek low-profile dashboard (leaves top 70% of viewport completely open for the road!)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.98, 0.11, 0.30), interiorMat);
  dash.position.set(0, dashY, dashZ);
  this.cockpitGroup.add(dash);

  // Compact driver instrument cluster hood + digital display
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.15), leatherMat);
  binnacle.position.set(driverX, dashY + 0.068, dashZ + 0.03);
  this.cockpitGroup.add(binnacle);

  const clusterBg = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.052), screenMat);
  clusterBg.position.set(driverX, dashY + 0.068, dashZ + 0.107);
  this.cockpitGroup.add(clusterBg);

  // Live glowing cockpit RPM bar inside the instrument cluster
  this.cockpitRpmMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
  this.cockpitRpmBar = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.015), this.cockpitRpmMat);
  this.cockpitRpmBar.position.set(driverX, dashY + 0.078, dashZ + 0.109);
  this.cockpitGroup.add(this.cockpitRpmBar);

  // Low center console + sleek infotainment screen + gear shifter
  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.10, 0.58), interiorMat);
  centerConsole.position.set(0, dashY - 0.06, dashZ + 0.36);
  this.cockpitGroup.add(centerConsole);

  const navScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.15, 0.075),
    new THREE.MeshBasicMaterial({ color: '#164e63' })
  );
  navScreen.position.set(0, dashY + 0.065, dashZ + 0.13);
  navScreen.rotation.x = -0.15;
  this.cockpitGroup.add(navScreen);

  const shifterStick = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.09, 8), chromeMat);
  shifterStick.position.set(0, dashY + 0.02, dashZ + 0.36);
  this.cockpitGroup.add(shifterStick);
  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), leatherMat);
  shifterKnob.position.set(0, dashY + 0.07, dashZ + 0.36);
  this.cockpitGroup.add(shifterKnob);

  // Left & right inner door sills
  for (const sx of [-bodyW * 0.45, bodyW * 0.45]) {
    const doorSill = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, cabinL * 0.82), interiorMat);
    doorSill.position.set(sx, dashY - 0.01, cabinZ);
    this.cockpitGroup.add(doorSill);
  }

  // Slim angled A-pillars framing the wide panoramic windshield
  const pillarTopZ = eyeZ - 0.34;
  const pillarBotZ = dashZ - 0.14;
  const pillarH = Math.hypot(roofY - dashY, pillarTopZ - pillarBotZ);
  const pillarTilt = Math.atan2(pillarTopZ - pillarBotZ, roofY - dashY);
  for (const sx of [-cabinW * 0.47, cabinW * 0.47]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.036, pillarH, 0.038), darkTrimMat);
    pillar.position.set(sx, (dashY + roofY) * 0.5, (pillarBotZ + pillarTopZ) * 0.5);
    pillar.rotation.x = pillarTilt;
    this.cockpitGroup.add(pillar);
  }

  // Slim interior roof header & compact rear-view mirror near top edge
  const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.96, 0.032, 0.07), interiorMat);
  roofHeader.position.set(0, roofY, pillarTopZ + 0.02);
  this.cockpitGroup.add(roofHeader);

  const rearViewMirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.038, 0.022), darkTrimMat);
  rearViewMirror.position.set(0, roofY - 0.048, pillarTopZ - 0.01);
  this.cockpitGroup.add(rearViewMirror);
  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.125, 0.028),
    new THREE.MeshBasicMaterial({ color: '#334155' })
  );
  mirrorGlass.position.set(0, roofY - 0.048, pillarTopZ + 0.004);
  this.cockpitGroup.add(mirrorGlass);

  // Compact motorsport steering wheel sitting naturally in the lower third of the view
  const wheelMount = new THREE.Group();
  wheelMount.position.set(driverX, eyeY - 0.225, eyeZ - 0.45);
  wheelMount.rotation.x = 0.24;

  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.22, 10), interiorMat);
  column.rotation.x = Math.PI / 2;
  column.position.set(0, 0, -0.13);
  wheelMount.add(column);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.013, 10, 28), leatherMat);
  this.steeringWheelSpin.add(rim);

  // Sleek red motorsport top-center marker at 12 o'clock
  const topStripe = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.027, 0.028), redStripeMat);
  topStripe.position.set(0, 0.112, 0);
  this.steeringWheelSpin.add(topStripe);

  // 3 metallic spokes + flush central hub
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.02, 0.012), chromeMat);
  spokeH.position.set(0, -0.006, 0);
  this.steeringWheelSpin.add(spokeH);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.105, 0.012), chromeMat);
  spokeV.position.set(0, -0.055, 0);
  this.steeringWheelSpin.add(spokeV);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 14), interiorMat);
  hub.rotation.x = Math.PI / 2;
  this.steeringWheelSpin.add(hub);

  wheelMount.add(this.steeringWheelSpin);
  this.cockpitGroup.add(wheelMount);

  this.cockpitGroup.visible = false;
  this.bodyTiltGroup.add(this.cockpitGroup);
}

