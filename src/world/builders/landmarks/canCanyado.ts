import * as THREE from 'three';
import {
  makeBrickTexture,
  makeCanvasTex,
  makeSenyeraTexture,
  makeTiledRoofTexture,
} from './LandmarkHelpers';

function makeStuccoTexture(baseHex = '#9e9583'): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    const base = new THREE.Color(baseHex);
    for (let i = 0; i < 1200; i++) {
      const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 78.233) * 0.5 + 0.5) * h;
      const r = 3 + (i % 7);
      const d = Math.sin(i * 3.17) * 0.055;
      const c = base.clone().offsetHSL(0, d * 0.2, d);
      ctx.fillStyle = `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},0.22)`;
      ctx.fillRect(x, y, r, r);
    }
  }, 1, 1);
}

function makeTowerRubbleTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c5b08d';
    ctx.fillRect(0, 0, w, h);
    // Irregular rubble stone & lime-mortar patches matching Can Canyadó's tower
    for (let i = 0; i < 420; i++) {
      const x = (Math.sin(i * 19.31 + 1.2) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 43.17 + 0.7) * 0.5 + 0.5) * h;
      const sw = 8 + (i % 14);
      const sh = 5 + ((i * 3) % 9);
      const shade = Math.sin(i * 7.13);
      ctx.fillStyle =
        shade > 0.35
          ? 'rgba(155,126,92,0.45)'
          : shade < -0.35
          ? 'rgba(218,202,172,0.45)'
          : 'rgba(176,149,116,0.35)';
      ctx.fillRect(x, y, sw, sh);
    }
    // Subtle plaster repair patches
    ctx.fillStyle = 'rgba(214,198,168,0.42)';
    ctx.fillRect(42, 95, 110, 72);
    ctx.fillRect(140, 28, 70, 52);
  }, 2, 4);
}

function addFramedWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  stoneMat: THREE.Material,
  woodMat: THREE.Material,
  glassMat: THREE.Material,
  ironMat: THREE.Material | null,
  withGrille = false
): void {
  const wg = new THREE.Group();
  wg.position.set(x, y, z);
  wg.rotation.y = rotY;

  // Recessed dark glass + wooden casement frame
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, h * 0.88, 0.12), glassMat);
  glass.position.set(0, 0, 0.01);
  wg.add(glass);

  const vMullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, h * 0.88, 0.16), woodMat);
  vMullion.position.set(0, 0, 0.03);
  wg.add(vMullion);
  const hMullion = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.07, 0.16), woodMat);
  hMullion.position.set(0, 0.05, 0.03);
  wg.add(hMullion);

  // Dressed stone surround (jambs, lintel, sill)
  const jambW = 0.2;
  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, h + 0.16, 0.22), stoneMat);
    jamb.position.set(sx * (w * 0.5 + jambW * 0.35), 0, 0.05);
    jamb.castShadow = true;
    wg.add(jamb);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + jambW * 2.1, 0.26, 0.26), stoneMat);
  lintel.position.set(0, h * 0.5 + 0.11, 0.06);
  lintel.castShadow = true;
  wg.add(lintel);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + jambW * 2.2, 0.16, 0.3), stoneMat);
  sill.position.set(0, -h * 0.5 - 0.06, 0.08);
  sill.castShadow = true;
  wg.add(sill);

  if (withGrille && ironMat) {
    const cols = 4;
    for (let i = 0; i < cols; i++) {
      const bx = ((i / (cols - 1)) - 0.5) * (w * 0.72);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, h * 0.9, 0.04), ironMat);
      bar.position.set(bx, 0, 0.14);
      wg.add(bar);
    }
    for (const ry of [-0.3, 0, 0.3]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.04, 0.04), ironMat);
      hBar.position.set(0, ry * h, 0.14);
      wg.add(hBar);
    }
  }

  parent.add(wg);
}

function addArchedPortal(
  parent: THREE.Group,
  x: number,
  z: number,
  stoneMat: THREE.Material,
  doorMat: THREE.Material
): void {
  const pg = new THREE.Group();
  pg.position.set(x, 0, z);

  const innerR = 1.05;
  const outerR = 1.62;
  const springY = 2.05;

  // Dark oak arched door
  const doorRect = new THREE.Mesh(new THREE.BoxGeometry(innerR * 2, springY, 0.18), doorMat);
  doorRect.position.set(0, springY * 0.5, 0.02);
  pg.add(doorRect);

  const doorArch = new THREE.Mesh(
    new THREE.CylinderGeometry(innerR, innerR, 0.18, 12, 1, false, 0, Math.PI),
    doorMat
  );
  doorArch.rotation.x = Math.PI * 0.5;
  doorArch.rotation.z = Math.PI * 0.5;
  doorArch.position.set(0, springY, 0.02);
  pg.add(doorArch);

  // Stone jambs
  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(outerR - innerR, springY, 0.28), stoneMat);
    jamb.position.set(sx * ((innerR + outerR) * 0.5), springY * 0.5, 0.07);
    jamb.castShadow = true;
    pg.add(jamb);
  }

  // Voussoir arch (radial stone blocks)
  const archShape = new THREE.Shape();
  archShape.absarc(0, 0, outerR, 0, Math.PI, false);
  archShape.absarc(0, 0, innerR, Math.PI, 0, true);
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 0.26,
    bevelEnabled: false,
    curveSegments: 12,
  });
  const archMesh = new THREE.Mesh(archGeo, stoneMat);
  archMesh.position.set(0, springY, -0.05);
  archMesh.castShadow = true;
  pg.add(archMesh);

  parent.add(pg);
}

function addMachicolation(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  stoneMat: THREE.Material,
  brickMat: THREE.Material,
  darkMat: THREE.Material
): void {
  const mg = new THREE.Group();
  mg.position.set(x, y, z);
  mg.rotation.y = rotY;

  // Two stepped stone corbels
  for (const sx of [-0.62, 0.62]) {
    const lowerCorbel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.36), stoneMat);
    lowerCorbel.position.set(sx, -0.42, 0.16);
    lowerCorbel.castShadow = true;
    mg.add(lowerCorbel);

    const upperCorbel = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.58), stoneMat);
    upperCorbel.position.set(sx, -0.1, 0.28);
    upperCorbel.castShadow = true;
    mg.add(upperCorbel);
  }

  // Projecting brick parapet box with central loophole slit
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.05, 0.56), brickMat);
  box.position.set(0, 0.56, 0.3);
  box.castShadow = true;
  mg.add(box);

  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.12), darkMat);
  slit.position.set(0, 0.58, 0.56);
  mg.add(slit);

  parent.add(mg);
}

export function createCanCanyado(): THREE.Group {
  const group = new THREE.Group();

  // Materials
  const stuccoTex = makeStuccoTexture('#9e9583');
  const masiaWallMat = new THREE.MeshStandardMaterial({
    map: stuccoTex,
    roughness: 0.9,
    metalness: 0.02,
  });

  const annexWallMat = new THREE.MeshStandardMaterial({
    color: '#c9bfae',
    roughness: 0.9,
    metalness: 0.02,
  });

  const towerTex = makeTowerRubbleTexture();
  const towerMat = new THREE.MeshStandardMaterial({
    map: towerTex,
    roughness: 0.92,
    metalness: 0.02,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#d4c8b0',
    roughness: 0.85,
    metalness: 0.03,
  });

  const quoinMat = new THREE.MeshStandardMaterial({
    color: '#9c8366',
    roughness: 0.88,
    metalness: 0.02,
  });

  const brickTex = makeBrickTexture('#94432d', '#8e745c', 2, 1);
  const brickMat = new THREE.MeshStandardMaterial({
    map: brickTex,
    roughness: 0.88,
    metalness: 0.02,
  });

  const roofTex = makeTiledRoofTexture();
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    roughness: 0.85,
    metalness: 0.03,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#5a2d1c',
    roughness: 0.78,
    metalness: 0.04,
  });

  const centralWoodMat = new THREE.MeshStandardMaterial({
    color: '#7d341f',
    roughness: 0.74,
    metalness: 0.04,
  });

  const doorMat = new THREE.MeshStandardMaterial({
    color: '#462c1d',
    roughness: 0.82,
    metalness: 0.04,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1b2228',
    roughness: 0.25,
    metalness: 0.35,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#252628',
    roughness: 0.55,
    metalness: 0.65,
  });

  const poleMat = new THREE.MeshStandardMaterial({
    color: '#dfe3e6',
    roughness: 0.4,
    metalness: 0.6,
  });

  const senyeraTex = makeSenyeraTexture();
  const flagMat = new THREE.MeshStandardMaterial({
    map: senyeraTex,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });

  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#b8b2a6',
    roughness: 0.92,
  });

  // =========================================================================
  // 1. MAIN BASILICAL MASIA BODY (left/center, x in [-9.5, +5.3], z in [-8.4, +7.2])
  // =========================================================================
  const masiaW = 14.8;
  const masiaD = 15.6;
  const masiaCX = -2.1;
  const masiaCZ = -0.6;
  const eavesH = 6.3;
  const ridgeH = 9.5;

  // Extruded gable-end prism along Z
  const halfW = masiaW * 0.5;
  const masiaShape = new THREE.Shape();
  masiaShape.moveTo(-halfW, 0);
  masiaShape.lineTo(halfW, 0);
  masiaShape.lineTo(halfW, eavesH);
  masiaShape.lineTo(0, ridgeH);
  masiaShape.lineTo(-halfW, eavesH);
  masiaShape.closePath();

  const masiaGeo = new THREE.ExtrudeGeometry(masiaShape, {
    depth: masiaD,
    bevelEnabled: false,
  });
  masiaGeo.translate(masiaCX, 0, masiaCZ - masiaD * 0.5);
  const uvAttr = masiaGeo.getAttribute('uv');
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setXY(i, uvAttr.getX(i) * 0.08, uvAttr.getY(i) * 0.08);
  }
  const masiaMesh = new THREE.Mesh(masiaGeo, masiaWallMat);
  masiaMesh.castShadow = true;
  masiaMesh.receiveShadow = true;
  group.add(masiaMesh);

  // Two-slope tiled roof (teulada a dues aigües)
  const slopeRun = halfW + 0.4;
  const slopeRise = ridgeH - eavesH;
  const slopeLen = Math.hypot(slopeRun, slopeRise);
  const slopeAngle = Math.atan2(slopeRise, slopeRun);
  const roofD = masiaD + 0.75;

  for (const sx of [-1, 1]) {
    const roofSlab = new THREE.Mesh(
      new THREE.BoxGeometry(slopeLen, 0.22, roofD),
      roofMat
    );
    roofSlab.position.set(
      masiaCX + sx * (slopeRun * 0.5 - 0.1),
      (eavesH + ridgeH) * 0.5 + 0.04,
      masiaCZ
    );
    roofSlab.rotation.z = -sx * slopeAngle;
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    group.add(roofSlab);
  }

  // Terracotta ridge cap
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, roofD), roofMat);
  ridgeCap.position.set(masiaCX, ridgeH + 0.14, masiaCZ);
  ridgeCap.castShadow = true;
  group.add(ridgeCap);

  // Front facade (+Z, z = +7.2)
  const frontZ = masiaCZ + masiaD * 0.5;
  addArchedPortal(group, masiaCX, frontZ, stoneMat, doorMat);

  // Ground floor barred windows flanking portal
  addFramedWindow(group, masiaCX - 4.4, 1.7, frontZ, 1.25, 1.9, 0, stoneMat, woodMat, glassMat, ironMat, true);
  addFramedWindow(group, masiaCX + 4.3, 1.7, frontZ, 1.25, 1.9, 0, stoneMat, woodMat, glassMat, ironMat, true);

  // Upper floor windows (tall central balcony-window + two side windows)
  addFramedWindow(group, masiaCX, 5.15, frontZ, 1.3, 2.25, 0, stoneMat, centralWoodMat, glassMat, null, false);
  addFramedWindow(group, masiaCX - 4.4, 4.9, frontZ, 1.05, 1.45, 0, stoneMat, woodMat, glassMat, null, false);
  addFramedWindow(group, masiaCX + 4.3, 4.9, frontZ, 1.1, 1.55, 0, stoneMat, woodMat, glassMat, null, false);

  // Left facade (-X, x = -9.5) & Rear facade (-Z, z = -8.4) windows for 360° fidelity
  const leftX = masiaCX - halfW;
  for (const wz of [-4.5, 0.5, 4.2]) {
    addFramedWindow(group, leftX, 4.7, wz, 1.0, 1.4, -Math.PI * 0.5, stoneMat, woodMat, glassMat, null, false);
  }
  const rearZ = masiaCZ - masiaD * 0.5;
  for (const wx of [-5.8, -2.1, 1.6]) {
    addFramedWindow(group, wx, 4.9, rearZ, 1.1, 1.5, Math.PI, stoneMat, woodMat, glassMat, null, false);
    addFramedWindow(group, wx, 1.8, rearZ, 1.1, 1.6, Math.PI, stoneMat, woodMat, glassMat, ironMat, true);
  }

  // =========================================================================
  // 2. FRONT-LEFT LOW ANNEX / COURTYARD WING (matches OSM pt 0-7-8)
  // =========================================================================
  const annexW = 3.5;
  const annexD = 6.5;
  const annexH = 3.6;
  const annex = new THREE.Mesh(
    new THREE.BoxGeometry(annexW, annexH, annexD),
    annexWallMat
  );
  annex.position.set(leftX - annexW * 0.5 + 0.15, annexH * 0.5, frontZ - annexD * 0.5);
  annex.castShadow = true;
  annex.receiveShadow = true;
  group.add(annex);

  const annexRoof = new THREE.Mesh(
    new THREE.BoxGeometry(annexW + 0.3, 0.2, annexD + 0.3),
    roofMat
  );
  annexRoof.position.set(leftX - annexW * 0.5 + 0.1, annexH + 0.08, frontZ - annexD * 0.5);
  annexRoof.rotation.z = 0.12;
  annexRoof.castShadow = true;
  group.add(annexRoof);

  // =========================================================================
  // 3. REAR-RIGHT SERVICE WING (matches OSM pt 2-3-4-5)
  // =========================================================================
  const rearWingW = 4.6;
  const rearWingD = 9.2;
  const rearWingH = 5.8;
  const rearWing = new THREE.Mesh(
    new THREE.BoxGeometry(rearWingW, rearWingH, rearWingD),
    masiaWallMat
  );
  rearWing.position.set(masiaCX + halfW + rearWingW * 0.5 - 0.3, rearWingH * 0.5, -3.4);
  rearWing.castShadow = true;
  rearWing.receiveShadow = true;
  group.add(rearWing);

  const rearWingRoof = new THREE.Mesh(
    new THREE.BoxGeometry(rearWingW + 0.4, 0.22, rearWingD + 0.4),
    roofMat
  );
  rearWingRoof.position.set(masiaCX + halfW + rearWingW * 0.5 - 0.25, rearWingH + 0.1, -3.4);
  rearWingRoof.rotation.z = -0.18;
  rearWingRoof.castShadow = true;
  group.add(rearWingRoof);

  // =========================================================================
  // 4. SQUARE DEFENSE TOWER (front-right, x in [+5.05, +10.55], z in [+1.75, +7.25])
  // =========================================================================
  const towerW = 5.5;
  const towerH = 14.6;
  const towerX = 7.8;
  const towerZ = 4.5;

  const towerShaft = new THREE.Mesh(
    new THREE.BoxGeometry(towerW, towerH, towerW),
    towerMat
  );
  towerShaft.position.set(towerX, towerH * 0.5, towerZ);
  towerShaft.castShadow = true;
  towerShaft.receiveShadow = true;
  group.add(towerShaft);

  // Corner quoins (alternating long-and-short dressed stone blocks)
  const quoinLevels = 18;
  const qStep = (towerH - 0.4) / quoinLevels;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let i = 0; i < quoinLevels; i++) {
        const longX = i % 2 === 0;
        const qw = longX ? 0.52 : 0.32;
        const qd = longX ? 0.32 : 0.52;
        const quoin = new THREE.Mesh(
          new THREE.BoxGeometry(qw, qStep * 0.86, qd),
          quoinMat
        );
        quoin.position.set(
          towerX + sx * (towerW * 0.5 - qw * 0.45),
          0.4 + i * qStep,
          towerZ + sz * (towerW * 0.5 - qd * 0.45)
        );
        group.add(quoin);
      }
    }
  }

  // Tower parapet & roof terrace
  const parapetH = 0.65;
  const wallT = 0.42;
  const parapetY = towerH + parapetH * 0.5;
  const roofDeck = new THREE.Mesh(
    new THREE.BoxGeometry(towerW - 0.4, 0.2, towerW - 0.4),
    stoneMat
  );
  roofDeck.position.set(towerX, towerH - 0.1, towerZ);
  group.add(roofDeck);

  for (const sz of [-1, 1]) {
    const pWall = new THREE.Mesh(new THREE.BoxGeometry(towerW, parapetH, wallT), towerMat);
    pWall.position.set(towerX, parapetY, towerZ + sz * (towerW * 0.5 - wallT * 0.5));
    pWall.castShadow = true;
    group.add(pWall);
  }
  for (const sx of [-1, 1]) {
    const pWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, parapetH, towerW - wallT * 2), towerMat);
    pWall.position.set(towerX + sx * (towerW * 0.5 - wallT * 0.5), parapetY, towerZ);
    pWall.castShadow = true;
    group.add(pWall);
  }

  // Stepped Catalan brick merlons (merlets esglaonats) along all 4 sides
  const merlonBaseY = towerH + parapetH;
  const merlonCount = 4;
  const merlonSpan = towerW - 0.9;
  for (let i = 0; i < merlonCount; i++) {
    const offset = ((i / (merlonCount - 1)) - 0.5) * merlonSpan;
    const sides: Array<{ x: number; z: number; rotY: number }> = [
      { x: towerX + offset, z: towerZ + towerW * 0.5 - wallT * 0.5, rotY: 0 },
      { x: towerX + offset, z: towerZ - towerW * 0.5 + wallT * 0.5, rotY: 0 },
      { x: towerX + towerW * 0.5 - wallT * 0.5, z: towerZ + offset, rotY: Math.PI * 0.5 },
      { x: towerX - towerW * 0.5 + wallT * 0.5, z: towerZ + offset, rotY: Math.PI * 0.5 },
    ];
    for (const s of sides) {
      const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.34), brickMat);
      m1.position.set(s.x, merlonBaseY + 0.14, s.z);
      m1.rotation.y = s.rotY;
      m1.castShadow = true;
      group.add(m1);

      const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.26, 0.32), brickMat);
      m2.position.set(s.x, merlonBaseY + 0.41, s.z);
      m2.rotation.y = s.rotY;
      m2.castShadow = true;
      group.add(m2);

      const m3 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.3), brickMat);
      m3.position.set(s.x, merlonBaseY + 0.66, s.z);
      m3.rotation.y = s.rotY;
      m3.castShadow = true;
      group.add(m3);
    }
  }

  // Two projecting brick-and-stone machicolations (matacans) on Front (+Z) and Right (+X)
  addMachicolation(
    group,
    towerX,
    13.85,
    towerZ + towerW * 0.5,
    0,
    stoneMat,
    brickMat,
    glassMat
  );
  addMachicolation(
    group,
    towerX + towerW * 0.5,
    13.85,
    towerZ,
    Math.PI * 0.5,
    stoneMat,
    brickMat,
    glassMat
  );

  // Corner rain spouts / gargoyles (gàrgoles) near tower top
  const gargoyles: Array<{ x: number; z: number; rotY: number }> = [
    { x: towerX - towerW * 0.5 - 0.35, z: towerZ + towerW * 0.5 - 0.55, rotY: Math.PI * 0.5 },
    { x: towerX + towerW * 0.5 - 0.55, z: towerZ + towerW * 0.5 + 0.35, rotY: 0 },
    { x: towerX + towerW * 0.5 + 0.35, z: towerZ - towerW * 0.5 + 0.55, rotY: Math.PI * 0.5 },
    { x: towerX - towerW * 0.5 - 0.35, z: towerZ - towerW * 0.5 + 0.55, rotY: Math.PI * 0.5 },
  ];
  for (const g of gargoyles) {
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.05, 6), ironMat);
    spout.rotation.x = Math.PI * 0.5;
    spout.rotation.z = g.rotY;
    spout.position.set(g.x, 14.05, g.z);
    spout.castShadow = true;
    group.add(spout);
  }

  // Tower windows & arrow-slit loopholes (front +Z and right +X)
  const towerFrontZ = towerZ + towerW * 0.5;
  addFramedWindow(group, towerX, 1.7, towerFrontZ, 1.25, 1.65, 0, stoneMat, woodMat, glassMat, ironMat, true);
  addFramedWindow(group, towerX, 5.5, towerFrontZ, 1.25, 1.35, 0, stoneMat, woodMat, glassMat, null, false);
  addFramedWindow(group, towerX, 10.6, towerFrontZ, 1.15, 1.25, 0, stoneMat, woodMat, glassMat, null, false);

  // Loopholes (espitlleres) flanking upper front window + stone boss below
  for (const sx of [-1.45, 1.45]) {
    const loop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), glassMat);
    loop.position.set(towerX + sx, 10.45, towerFrontZ - 0.02);
    group.add(loop);
  }
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 5), stoneMat);
  boss.position.set(towerX, 8.4, towerFrontZ + 0.04);
  group.add(boss);

  // Right face (+X) tower window & loopholes
  const towerRightX = towerX + towerW * 0.5;
  addFramedWindow(group, towerRightX, 10.6, towerZ, 1.05, 1.15, Math.PI * 0.5, stoneMat, woodMat, glassMat, null, false);
  const rightLoop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), glassMat);
  rightLoop.position.set(towerRightX - 0.02, 5.6, towerZ);
  group.add(rightLoop);

  // Flagpole + Catalan Senyera on tower roof
  const poleH = 5.6;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, poleH, 6), poleMat);
  pole.position.set(towerX - 0.4, towerH + poleH * 0.5, towerZ + 0.2);
  pole.castShadow = true;
  group.add(pole);

  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), flagMat);
  flag.position.set(towerX - 0.4 + 0.92, towerH + poleH - 0.65, towerZ + 0.2);
  flag.castShadow = true;
  group.add(flag);

  // =========================================================================
  // 5. GROUND PLINTH / SIDEWALK CURB
  // =========================================================================
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(24.0, 0.16, 17.0),
    plinthMat
  );
  plinth.position.set(-0.9, 0.08, -0.3);
  plinth.receiveShadow = true;
  group.add(plinth);

  return group;
}
