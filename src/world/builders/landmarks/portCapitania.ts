import * as THREE from 'three';

/**
 * 8. Port de Badalona: Far de Capitania
 * Port entrance lighthouse & Capitania signal tower (1:1 metric scale, ground y = 0).
 */
export function createPortCapitania(): THREE.Group {
  const g = new THREE.Group();

  // Materials
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#9aa5b1', roughness: 0.82 });
  const stoneTrimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.7 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.48 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#c81e1e', roughness: 0.42 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.55 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.36,
  });
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: '#3b526b',
    roughness: 0.12,
    metalness: 0.78,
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

  // 1. Stepped octagonal/cylindrical concrete harbor plinth (y = 0 .. 1.55)
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.75, 3.9, 0.45, 16), concreteMat);
  pad.position.y = 0.225;
  pad.receiveShadow = true;
  pad.castShadow = true;
  g.add(pad);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.45, 0.95, 24), concreteMat);
  plinth.position.y = 0.925;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const plinthCap = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.18, 24), stoneTrimMat);
  plinthCap.position.y = 1.49;
  plinthCap.castShadow = true;
  g.add(plinthCap);

  // Access staircase & landing on +Z front leading cleanly to plinth deck (y = 0 .. 1.58)
  const landing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.56, 0.95), concreteMat);
  landing.position.set(0, 0.78, 3.45);
  landing.castShadow = true;
  landing.receiveShadow = true;
  g.add(landing);

  for (let i = 0; i < 5; i++) {
    const stepH = 0.26;
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.64, stepH, 0.38), stoneTrimMat);
    step.position.set(0, stepH * 0.5 + i * stepH, 4.55 - i * 0.28);
    step.castShadow = true;
    step.receiveShadow = true;
    g.add(step);
  }

  // Staircase side cheek-walls
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 1.45), concreteMat);
    cheek.position.set(side * 0.9, 0.475, 4.05);
    cheek.castShadow = true;
    g.add(cheek);
  }

  // 2. Main tapered white cylindrical tower (y = 1.58 .. 10.6)
  const towerH = 9.02;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.32, 2.95, towerH, 28), whiteMat);
  tower.position.y = 1.58 + towerH / 2;
  tower.castShadow = true;
  tower.receiveShadow = true;
  g.add(tower);

  // Base collar & mid-tower architectural ring
  const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(3.02, 3.08, 0.35, 28), stoneTrimMat);
  baseCollar.position.y = 1.75;
  g.add(baseCollar);

  const midRing = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.07, 8, 28), stoneTrimMat);
  midRing.rotation.x = Math.PI / 2;
  midRing.position.y = 6.0;
  g.add(midRing);

  // Entrance doorway housing on +Z with pediment lintel, porthole, & bulkhead sconce
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.4, 0.56), stoneTrimMat);
  doorFrame.position.set(0, 2.75, 2.82);
  doorFrame.castShadow = true;
  g.add(doorFrame);

  const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.18, 0.68), stoneTrimMat);
  doorLintel.position.set(0, 3.98, 2.86);
  doorLintel.castShadow = true;
  g.add(doorLintel);

  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.15, 0.6), darkIronMat);
  doorPanel.position.set(0, 2.65, 2.84);
  g.add(doorPanel);

  const doorPorthole = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 14), brassMat);
  doorPorthole.position.set(0, 3.15, 3.15);
  g.add(doorPorthole);

  const doorGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 14), windowGlassMat);
  doorGlass.rotation.x = Math.PI / 2;
  doorGlass.position.set(0, 3.15, 3.14);
  g.add(doorGlass);

  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), brassMat);
  doorHandle.position.set(0.36, 2.55, 3.16);
  g.add(doorHandle);

  const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), sconceGlowMat);
  sconce.position.set(0, 4.22, 2.92);
  g.add(sconce);

  // Brass-rimmed porthole windows along the tower
  const portholeHeights = [5.2, 7.6, 9.5];
  const portholeAngles = [0, Math.PI * 0.55, -Math.PI * 0.55];
  for (let i = 0; i < portholeHeights.length; i++) {
    const py = portholeHeights[i];
    const ang = portholeAngles[i];
    const t = (py - 1.58) / towerH;
    const rAtY = 2.95 + (2.32 - 2.95) * t;

    const portholeGroup = new THREE.Group();
    portholeGroup.position.set(Math.sin(ang) * (rAtY - 0.01), py, Math.cos(ang) * (rAtY - 0.01));
    portholeGroup.rotation.y = ang;

    const outerCollar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 18), stoneTrimMat);
    portholeGroup.add(outerCollar);

    const brassRim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.04, 8, 16), brassMat);
    brassRim.position.z = 0.02;
    portholeGroup.add(brassRim);

    const pane = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.07, 16), windowGlassMat);
    pane.rotation.x = Math.PI / 2;
    portholeGroup.add(pane);

    g.add(portholeGroup);
  }

  // White/red transition collar ring
  const bandCollar = new THREE.Mesh(new THREE.TorusGeometry(2.33, 0.055, 8, 28), stoneTrimMat);
  bandCollar.rotation.x = Math.PI / 2;
  bandCollar.position.y = 10.6;
  g.add(bandCollar);

  // 3. Upper red signal band (y = 10.6 .. 12.2)
  const redBand = new THREE.Mesh(new THREE.CylinderGeometry(2.24, 2.32, 1.6, 28), redMat);
  redBand.position.y = 11.4;
  redBand.castShadow = true;
  g.add(redBand);

  // 4. Cantilevered gallery balcony & corbels (y = 12.2 .. 12.55)
  const galleryDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.98, 2.68, 0.32, 28), whiteMat);
  galleryDeck.position.y = 12.36;
  galleryDeck.castShadow = true;
  galleryDeck.receiveShadow = true;
  g.add(galleryDeck);

  const galleryCurb = new THREE.Mesh(new THREE.TorusGeometry(2.93, 0.06, 8, 28), stoneTrimMat);
  galleryCurb.rotation.x = Math.PI / 2;
  galleryCurb.position.y = 12.53;
  g.add(galleryCurb);

  // Radial support corbels under gallery
  const corbelCount = 12;
  for (let i = 0; i < corbelCount; i++) {
    const ang = (i / corbelCount) * Math.PI * 2;
    const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.55), whiteMat);
    corbel.position.set(Math.sin(ang) * 2.52, 12.02, Math.cos(ang) * 2.52);
    corbel.rotation.y = ang;
    corbel.rotation.x = 0.25;
    g.add(corbel);
  }

  // Gallery safety railing (y = 12.52 .. 13.48)
  const railRadius = 2.86;
  const topRail = new THREE.Mesh(new THREE.TorusGeometry(railRadius, 0.035, 8, 32), railMat);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.y = 13.48;
  g.add(topRail);

  const midRail = new THREE.Mesh(new THREE.TorusGeometry(railRadius, 0.025, 8, 32), railMat);
  midRail.rotation.x = Math.PI / 2;
  midRail.position.y = 13.02;
  g.add(midRail);

  const stanchionCount = 18;
  for (let i = 0; i < stanchionCount; i++) {
    const ang = (i / stanchionCount) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.98, 6), railMat);
    post.position.set(Math.sin(ang) * railRadius, 13.01, Math.cos(ang) * railRadius);
    g.add(post);
  }

  // 5. Lantern room: lower red/iron parapet, glazed cage, internal Fresnel optic (y = 12.52 .. 14.85)
  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(1.86, 1.9, 0.68, 24), redMat);
  lanternBase.position.y = 12.86;
  lanternBase.castShadow = true;
  g.add(lanternBase);

  const lanternSill = new THREE.Mesh(new THREE.CylinderGeometry(1.94, 1.94, 0.08, 24), darkIronMat);
  lanternSill.position.y = 13.22;
  g.add(lanternSill);

  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.74, 1.74, 1.52, 24), glassMat);
  lanternGlass.position.y = 14.02;
  g.add(lanternGlass);

  // Lantern cage mullions (12 vertical + 2 horizontal rings)
  const mullionCount = 12;
  for (let i = 0; i < mullionCount; i++) {
    const ang = (i / mullionCount) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.56, 6), darkIronMat);
    bar.position.set(Math.sin(ang) * 1.78, 14.02, Math.cos(ang) * 1.78);
    g.add(bar);
  }
  const midGlassRing = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.03, 6, 24), darkIronMat);
  midGlassRing.rotation.x = Math.PI / 2;
  midGlassRing.position.y = 14.02;
  g.add(midGlassRing);

  // Internal Fresnel optic with stepped prism rings & glowing core
  const opticPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.35, 16), darkIronMat);
  opticPedestal.position.y = 13.4;
  g.add(opticPedestal);

  const opticDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.92, 16), fresnelMat);
  opticDrum.position.y = 14.02;
  g.add(opticDrum);

  for (const ringY of [13.72, 14.02, 14.32]) {
    const prismRing = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.04, 6, 16), brassMat);
    prismRing.rotation.x = Math.PI / 2;
    prismRing.position.y = ringY;
    g.add(prismRing);
  }

  const lightCore = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.62, 12), lightCoreMat);
  lightCore.position.y = 14.02;
  g.add(lightCore);

  // Port Capitania VHF / radar mast on gallery edge
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.45, 6), railMat);
  mast.position.set(-2.35, 13.9, -1.35);
  g.add(mast);

  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.12), whiteMat);
  radarBar.position.set(-2.35, 14.55, -1.35);
  g.add(radarBar);

  // 6. Red cupola dome, ventilator ball & lightning rod (y = 14.78 .. 17.3)
  const eavesRing = new THREE.Mesh(new THREE.CylinderGeometry(2.04, 1.88, 0.16, 24), redMat);
  eavesRing.position.y = 14.86;
  eavesRing.castShadow = true;
  g.add(eavesRing);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.88, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    redMat,
  );
  dome.scale.set(1, 0.78, 1);
  dome.position.y = 14.92;
  dome.castShadow = true;
  g.add(dome);

  const ventBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), redMat);
  ventBall.position.y = 16.46;
  g.add(ventBall);

  const finialSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.85, 8), darkIronMat);
  finialSpire.position.y = 17.05;
  g.add(finialSpire);

  // Wind vane crossbar near top of spire
  const vaneBar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.03, 0.03), darkIronMat);
  vaneBar.position.y = 17.2;
  g.add(vaneBar);

  return g;
}
