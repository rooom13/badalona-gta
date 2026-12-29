import * as THREE from 'three';
import {
  makeAshlarTexture,
  makeCanvasTex,
  makeClockTexture,
  makeTiledRoofTexture,
} from './LandmarkHelpers';

function makeMataderoSignTexture(): THREE.CanvasTexture {
  return makeCanvasTex(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = '#8b372a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#63231a';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#f3ead5';
    ctx.font = '700 76px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MATADERO PVBLICO', w / 2, h / 2 + 3);
  });
}

function makeYearPlaqueTexture(text: string): THREE.CanvasTexture {
  return makeCanvasTex(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#dfd0b2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#943c2e';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#7c2f23';
    ctx.font = '700 34px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

function makeSgraffitoDrumTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d9c7a3';
    ctx.fillRect(0, 0, w, h);

    // Top and bottom terracotta bands
    ctx.fillStyle = '#994132';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillRect(0, h - 22, w, 22);

    // Repeated noucentista sgraffito cartouches around the water tank drum
    const panels = 6;
    const pw = w / panels;
    ctx.strokeStyle = '#994132';
    ctx.fillStyle = '#bfa682';
    for (let i = 0; i < panels; i++) {
      const cx = i * pw + pw * 0.5;
      ctx.lineWidth = 4;
      ctx.strokeRect(i * pw + 8, 34, pw - 16, h - 68);

      // Shield / medallion motif
      ctx.beginPath();
      ctx.moveTo(cx, 54);
      ctx.quadraticCurveTo(cx + pw * 0.28, 70, cx + pw * 0.24, 128);
      ctx.quadraticCurveTo(cx, 178, cx, 190);
      ctx.quadraticCurveTo(cx, 178, cx - pw * 0.24, 128);
      ctx.quadraticCurveTo(cx - pw * 0.28, 70, cx, 54);
      ctx.fill();
      ctx.stroke();

      // Inner circle
      ctx.fillStyle = '#d9c7a3';
      ctx.beginPath();
      ctx.arc(cx, 112, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bfa682';
    }
  }, 2, 1);
}

function makeLatticeBalustradeTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#8b372a';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    const cols = 10;
    const rows = 4;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.beginPath();
        ctx.arc(c * cw + cw * 0.5, r * rh + rh * 0.5, Math.min(cw, rh) * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }, 3, 1);
}

function addScrolledPediment(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  stuccoMat: THREE.Material,
  terraMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Central semicircular capcer
  const archR = width * 0.28;
  const tymp = new THREE.Mesh(
    new THREE.CylinderGeometry(archR, archR, depth, 12, 1, false, 0, Math.PI),
    stuccoMat
  );
  tymp.rotation.x = Math.PI * 0.5;
  tymp.rotation.z = Math.PI * 0.5;
  tymp.position.set(0, height * 0.42, 0);
  g.add(tymp);

  const archRim = new THREE.Mesh(
    new THREE.TorusGeometry(archR + 0.08, 0.14, 6, 12, Math.PI),
    terraMat
  );
  archRim.position.set(0, height * 0.42, depth * 0.42);
  g.add(archRim);

  // Lower base block & flanking scroll shoulders
  const baseBlock = new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.42, depth), stuccoMat);
  baseBlock.position.set(0, height * 0.21, 0);
  g.add(baseBlock);

  const topCap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.25, 0.16, depth + 0.14), terraMat);
  topCap.position.set(0, 0.08, 0);
  g.add(topCap);

  // Central terracotta medallion
  const med = new THREE.Mesh(new THREE.CylinderGeometry(archR * 0.36, archR * 0.36, 0.12, 10), terraMat);
  med.rotation.x = Math.PI * 0.5;
  med.position.set(0, height * 0.52, depth * 0.5 + 0.02);
  g.add(med);

  // Urn finials (center + flanking)
  const finialSpots: [number, number][] = [
    [0, height * 0.42 + archR + 0.36],
    [-width * 0.45, height * 0.42 + 0.32],
    [width * 0.45, height * 0.42 + 0.32],
  ];
  for (const [fx, fy] of finialSpots) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.28), terraMat);
    ped.position.set(fx, fy - 0.18, 0);
    g.add(ped);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), terraMat);
    ball.position.set(fx, fy + 0.06, 0);
    g.add(ball);
  }

  parent.add(g);
}

function addCarriageArch(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  springY: number,
  terraMat: THREE.Material,
  darkMat: THREE.Material,
  doorMat: THREE.Material,
  ironMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Recessed dark opening + wooden double doors below
  const rect = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.9, springY, 0.24), doorMat);
  rect.position.set(0, springY * 0.5, -0.06);
  g.add(rect);

  const fanDark = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.95, radius * 0.95, 0.22, 12, 1, false, 0, Math.PI),
    darkMat
  );
  fanDark.rotation.x = Math.PI * 0.5;
  fanDark.rotation.z = Math.PI * 0.5;
  fanDark.position.set(0, springY, -0.05);
  g.add(fanDark);

  // Terracotta archivolt & jamb pilasters
  const archivolt = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.16, 6, 14, Math.PI),
    terraMat
  );
  archivolt.position.set(0, springY, 0.06);
  g.add(archivolt);

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.32, springY + 0.1, 0.28), terraMat);
    jamb.position.set(sx * radius, springY * 0.5, 0.05);
    g.add(jamb);
  }

  // Wrought-iron radial fanlight grille + concentric inner ring
  const transom = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.9, 0.09, 0.14), ironMat);
  transom.position.set(0, springY, 0.04);
  g.add(transom);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.55, 0.035, 5, 12, Math.PI),
    ironMat
  );
  innerRing.position.set(0, springY, 0.04);
  g.add(innerRing);

  for (let i = 1; i <= 5; i++) {
    const a = (i / 6) * Math.PI;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, radius * 0.92, 0.08), ironMat);
    spoke.position.set(
      Math.cos(a) * radius * 0.46,
      springY + Math.sin(a) * radius * 0.46,
      0.04
    );
    spoke.rotation.z = a - Math.PI * 0.5;
    g.add(spoke);
  }

  parent.add(g);
}

export function createEscorxador(): THREE.Group {
  const g = new THREE.Group();

  const stuccoTex = makeAshlarTexture('#dfd0b2', '#cbb997', 3, 2);
  const roofTex = makeTiledRoofTexture();
  const sgraffitoTex = makeSgraffitoDrumTexture();
  const latticeTex = makeLatticeBalustradeTexture();
  const signTex = makeMataderoSignTexture();
  const anoTex = makeYearPlaqueTexture('AÑO');
  const yearTex = makeYearPlaqueTexture('1926');
  const clockTex = makeClockTexture();

  const stuccoMat = new THREE.MeshStandardMaterial({
    map: stuccoTex,
    color: '#e6d8bc',
    roughness: 0.84,
  });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#7e7161', roughness: 0.9 });
  const terraMat = new THREE.MeshStandardMaterial({ color: '#943c2e', roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.85 });
  const sgraffitoMat = new THREE.MeshStandardMaterial({ map: sgraffitoTex, roughness: 0.8 });
  const latticeMat = new THREE.MeshStandardMaterial({
    map: latticeTex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.82,
  });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.65 });
  const anoMat = new THREE.MeshStandardMaterial({ map: anoTex, roughness: 0.72 });
  const yearMat = new THREE.MeshStandardMaterial({ map: yearTex, roughness: 0.72 });
  const clockMat = new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#27303a', roughness: 0.42 });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#b7ae9c', roughness: 0.8 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#5c6358', roughness: 0.82 });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#25282c',
    roughness: 0.55,
    metalness: 0.45,
  });

  // 1. Main Entrance Portico (Center front, z = +3.5..+7.5, x = -7.5..+7.5)
  const porticoW = 15.2;
  const porticoD = 4.4;
  const porticoH = 5.4;
  const porticoZ = 5.3;

  const porticoPlinth = new THREE.Mesh(
    new THREE.BoxGeometry(porticoW + 0.3, 0.75, porticoD + 0.3),
    plinthMat
  );
  porticoPlinth.position.set(0, 0.375, porticoZ);
  porticoPlinth.castShadow = true;
  porticoPlinth.receiveShadow = true;
  g.add(porticoPlinth);

  const porticoBody = new THREE.Mesh(
    new THREE.BoxGeometry(porticoW, porticoH - 0.75, porticoD),
    stuccoMat
  );
  porticoBody.position.set(0, 0.75 + (porticoH - 0.75) * 0.5, porticoZ);
  porticoBody.castShadow = true;
  porticoBody.receiveShadow = true;
  g.add(porticoBody);

  // Terracotta entablature & MATADERO PVBLICO signboard
  const entab = new THREE.Mesh(
    new THREE.BoxGeometry(porticoW + 0.36, 1.05, porticoD + 0.3),
    terraMat
  );
  entab.position.set(0, porticoH + 0.525, porticoZ);
  entab.castShadow = true;
  g.add(entab);

  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(porticoW + 0.6, 0.24, porticoD + 0.55),
    terraMat
  );
  cornice.position.set(0, porticoH + 1.12, porticoZ);
  g.add(cornice);

  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.92, 0.16), signMat);
  signBoard.position.set(0, porticoH + 0.54, porticoZ + porticoD * 0.5 + 0.16);
  g.add(signBoard);

  // Perforated terracotta balustrade (gelosia) & piers along front parapet
  const balY = porticoH + 1.24;
  const balZ = porticoZ + porticoD * 0.5 - 0.12;
  const balPanel = new THREE.Mesh(new THREE.BoxGeometry(porticoW - 0.4, 0.9, 0.24), latticeMat);
  balPanel.position.set(0, balY + 0.45, balZ);
  g.add(balPanel);

  const balRail = new THREE.Mesh(new THREE.BoxGeometry(porticoW + 0.2, 0.16, 0.34), terraMat);
  balRail.position.set(0, balY + 0.96, balZ);
  g.add(balRail);

  for (const px of [-7.3, -3.5, 3.5, 7.3]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.08, 0.38), terraMat);
    pier.position.set(px, balY + 0.54, balZ);
    g.add(pier);
    const urn = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), terraMat);
    urn.position.set(px, balY + 1.24, balZ);
    g.add(urn);
  }

  // Central scrolled noucentista pediment above MATADERO PVBLICO
  addScrolledPediment(g, 0, balY + 0.05, balZ, 4.6, 2.25, 0.45, stuccoMat, terraMat);

  // Front facade horizontal stringcourse + three-bay arches + AÑO 1926 plaques
  const frontZ = porticoZ + porticoD * 0.5;
  const stringCourse = new THREE.Mesh(new THREE.BoxGeometry(porticoW + 0.12, 0.16, 0.14), terraMat);
  stringCourse.position.set(0, 4.78, frontZ + 0.04);
  g.add(stringCourse);

  addCarriageArch(g, -4.6, 0, frontZ + 0.04, 2.1, 2.2, terraMat, darkMat, doorMat, ironMat);
  addCarriageArch(g, 4.6, 0, frontZ + 0.04, 2.1, 2.2, terraMat, darkMat, doorMat, ironMat);
  addCarriageArch(g, 0, 1.1, frontZ + 0.04, 0.95, 1.65, terraMat, darkMat, doorMat, ironMat);

  const anoPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.38, 0.08), anoMat);
  anoPlaque.position.set(-1.55, 3.62, frontZ + 0.05);
  g.add(anoPlaque);

  const yearPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.38, 0.08), yearMat);
  yearPlaque.position.set(1.55, 3.62, frontZ + 0.05);
  g.add(yearPlaque);

  // 2. Flanking Left & Right Pavilions (x = -12..-7.6 and +7.6..+12, z = +2..+6.6)
  for (const sx of [-1, 1]) {
    const wx = sx * 9.8;
    const wingW = 4.6;
    const wingD = 4.6;
    const wingH = 4.7;
    const wingZ = 4.3;

    const wPlinth = new THREE.Mesh(
      new THREE.BoxGeometry(wingW + 0.2, 0.75, wingD + 0.2),
      plinthMat
    );
    wPlinth.position.set(wx, 0.375, wingZ);
    wPlinth.receiveShadow = true;
    g.add(wPlinth);

    const wBody = new THREE.Mesh(
      new THREE.BoxGeometry(wingW, wingH - 0.75, wingD),
      stuccoMat
    );
    wBody.position.set(wx, 0.75 + (wingH - 0.75) * 0.5, wingZ);
    wBody.castShadow = true;
    wBody.receiveShadow = true;
    g.add(wBody);

    const wCornice = new THREE.Mesh(
      new THREE.BoxGeometry(wingW + 0.35, 0.28, wingD + 0.35),
      terraMat
    );
    wCornice.position.set(wx, wingH + 0.14, wingZ);
    g.add(wCornice);

    // Wing front window with arched terracotta hood
    const winZ = wingZ + wingD * 0.5 + 0.04;
    const winGlass = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.1, 0.16), darkMat);
    winGlass.position.set(wx, 2.25, winZ);
    g.add(winGlass);
    const winHood = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.12, 6, 10, Math.PI),
      terraMat
    );
    winHood.position.set(wx, 3.25, winZ + 0.04);
    g.add(winHood);
    for (const bx of [-0.85, 0.85]) {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.15, 0.14), shutterMat);
      shutter.position.set(wx + bx, 2.25, winZ + 0.04);
      g.add(shutter);
    }

    // Scrolled pediment on wing roof
    addScrolledPediment(g, wx, wingH + 0.28, wingZ + wingD * 0.5 - 0.15, 3.2, 1.65, 0.36, stuccoMat, terraMat);
  }

  // 3. Rear Industrial Basilical Naves (z = -7.5..+3.1, x = -11.5..+11.5)
  const naveConfigs = [
    { x: 0, w: 9.6, d: 10.6, h: 6.2, ridgeH: 2.2, z: -2.2 },
    { x: -8.2, w: 6.8, d: 10.0, h: 4.9, ridgeH: 1.7, z: -2.5 },
    { x: 8.2, w: 6.8, d: 10.0, h: 4.9, ridgeH: 1.7, z: -2.5 },
  ];

  for (const nc of naveConfigs) {
    const nPlinth = new THREE.Mesh(new THREE.BoxGeometry(nc.w + 0.2, 0.75, nc.d + 0.2), plinthMat);
    nPlinth.position.set(nc.x, 0.375, nc.z);
    nPlinth.receiveShadow = true;
    g.add(nPlinth);

    const nBody = new THREE.Mesh(new THREE.BoxGeometry(nc.w, nc.h - 0.75, nc.d), stuccoMat);
    nBody.position.set(nc.x, 0.75 + (nc.h - 0.75) * 0.5, nc.z);
    nBody.castShadow = true;
    nBody.receiveShadow = true;
    g.add(nBody);

    // Gable pitched roof (two sloped slabs)
    const halfW = nc.w * 0.5 + 0.35;
    const slopeLen = Math.hypot(halfW, nc.ridgeH);
    const slopeAngle = Math.atan2(nc.ridgeH, halfW);
    for (const sx of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.22, nc.d + 0.5), roofMat);
      slope.position.set(nc.x + sx * halfW * 0.5, nc.h + nc.ridgeH * 0.5, nc.z);
      slope.rotation.z = -sx * slopeAngle;
      slope.castShadow = true;
      g.add(slope);
    }

    // Brick corner pilasters & side/rear windows
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.45, nc.h, 0.45), terraMat);
        pil.position.set(nc.x + sx * (nc.w * 0.5 - 0.1), nc.h * 0.5, nc.z + sz * (nc.d * 0.5 - 0.1));
        g.add(pil);
      }
    }
  }

  // Side windows on outer naves (+X and -X) and rear (-Z)
  for (const sx of [-1, 1]) {
    for (const wz of [-5.5, -2.5, 0.5]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.0, 1.3), darkMat);
      win.position.set(sx * 11.62, 2.7, wz);
      g.add(win);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.5), terraMat);
      hood.position.set(sx * 11.62, 3.8, wz);
      g.add(hood);
    }
  }
  for (const wx of [-8.2, -2.4, 0, 2.4, 8.2]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.1, 0.18), darkMat);
    win.position.set(wx, 2.8, -7.52);
    g.add(win);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.24), terraMat);
    hood.position.set(wx, 3.95, -7.52);
    g.add(hood);
  }

  // 4. Iconic Cylindrical Clock & Water Tower (x = -7.6, z = 0.6 — behind left portico)
  const tx = -7.6;
  const tz = 0.6;
  const shaftR = 2.05;
  const shaftH = 15.6;

  const towerPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(shaftR + 0.35, shaftR + 0.45, 1.2, 16),
    plinthMat
  );
  towerPlinth.position.set(tx, 0.6, tz);
  towerPlinth.castShadow = true;
  g.add(towerPlinth);

  const towerShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(shaftR, shaftR + 0.12, shaftH, 16),
    stuccoMat
  );
  towerShaft.position.set(tx, shaftH * 0.5, tz);
  towerShaft.castShadow = true;
  towerShaft.receiveShadow = true;
  g.add(towerShaft);

  // Mid-shaft terracotta ring & slit windows
  const midRing = new THREE.Mesh(
    new THREE.CylinderGeometry(shaftR + 0.18, shaftR + 0.18, 0.32, 16),
    terraMat
  );
  midRing.position.set(tx, 10.6, tz);
  g.add(midRing);

  for (const wy of [9.0, 11.8]) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.16), darkMat);
      slit.position.set(tx + Math.sin(a) * shaftR, wy, tz + Math.cos(a) * shaftR);
      slit.rotation.y = a;
      g.add(slit);
    }
  }

  // 4 Clock faces near top of shaft (y = 14.1 m)
  const clockY = 14.1;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.18, 14), terraMat);
    bezel.rotation.x = Math.PI * 0.5;
    bezel.rotation.z = -a;
    bezel.position.set(tx + Math.sin(a) * (shaftR + 0.04), clockY, tz + Math.cos(a) * (shaftR + 0.04));
    g.add(bezel);

    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.2, 14), clockMat);
    dial.rotation.x = Math.PI * 0.5;
    dial.rotation.z = -a;
    dial.position.set(tx + Math.sin(a) * (shaftR + 0.06), clockY, tz + Math.cos(a) * (shaftR + 0.06));
    g.add(dial);
  }

  // Corbelled terracotta gallery / machicolation ring (y = 15.2..16.5 m)
  const corbelDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, shaftR + 0.08, 1.3, 16),
    terraMat
  );
  corbelDrum.position.set(tx, 15.85, tz);
  corbelDrum.castShadow = true;
  g.add(corbelDrum);

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.45), terraMat);
    bracket.position.set(tx + Math.sin(a) * 2.38, 15.75, tz + Math.cos(a) * 2.38);
    bracket.rotation.y = a;
    g.add(bracket);
  }

  // Wider sgraffito water tank drum (y = 16.5..20.5 m)
  const tankR = 2.65;
  const tankH = 4.0;
  const tankDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(tankR, tankR, tankH, 16),
    sgraffitoMat
  );
  tankDrum.position.set(tx, 16.5 + tankH * 0.5, tz);
  tankDrum.castShadow = true;
  tankDrum.receiveShadow = true;
  g.add(tankDrum);

  // Small triangular dormer vents near top of water tank drum
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const vent = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.45, 3), darkMat);
    vent.position.set(tx + Math.sin(a) * (tankR + 0.02), 19.75, tz + Math.cos(a) * (tankR + 0.02));
    vent.rotation.y = a;
    g.add(vent);
  }

  // Stepped terracotta cornice & low-profile domed cap
  const tankCornice = new THREE.Mesh(
    new THREE.CylinderGeometry(tankR + 0.36, tankR + 0.14, 0.42, 16),
    terraMat
  );
  tankCornice.position.set(tx, 20.68, tz);
  g.add(tankCornice);

  const tankDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, tankR + 0.1, 0.65, 16),
    roofMat
  );
  tankDome.position.set(tx, 21.2, tz);
  tankDome.castShadow = true;
  g.add(tankDome);

  // Open wrought-iron cupola & weathervane spire on top
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.06), ironMat);
    rib.position.set(tx + Math.sin(a) * 0.48, 22.0, tz + Math.cos(a) * 0.48);
    rib.rotation.z = Math.sin(a) * 0.25;
    rib.rotation.x = -Math.cos(a) * 0.25;
    g.add(rib);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.8, 6), ironMat);
  spire.position.set(tx, 22.9, tz);
  g.add(spire);
  const vane = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.03), ironMat);
  vane.position.set(tx + 0.18, 23.4, tz);
  g.add(vane);

  return g;
}
