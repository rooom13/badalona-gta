import * as THREE from 'three';
import {
  makeCanvasTex,
  makeSenyeraTexture,
  makeTiledRoofTexture,
  optimizeLandmarkGroup,
} from './LandmarkHelpers';

function makeStuccoTexture(baseHex: string, noiseAmt = 10): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      const base = new THREE.Color(baseHex);
      for (let y = 0; y < h; y += 4) {
        for (let x = 0; x < w; x += 4) {
          const n =
            Math.sin(x * 0.19 + y * 0.31) * 0.5 +
            Math.cos(x * 0.43 - y * 0.23) * 0.5;
          const d = (n * noiseAmt) / 255;
          const col = base.clone().offsetHSL(0, d * 0.15, d * 0.45);
          ctx.fillStyle = `#${col.getHexString()}`;
          ctx.fillRect(x, y, 4, 4);
        }
      }
    },
    2,
    2
  );
}

function makeCircolLogoTexture(withText = false): THREE.CanvasTexture {
  return makeCanvasTex(withText ? 512 : 256, withText ? 128 : 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    if (withText) {
      ctx.fillStyle = 'rgba(135, 62, 46, 0.92)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d99b84';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }

    const cx = withText ? 70 : w * 0.5;
    const cy = h * 0.5;
    const rOuter = withText ? 42 : w * 0.42;

    // Outer dark slate-grey "C" ring
    ctx.strokeStyle = '#474c52';
    ctx.lineWidth = rOuter * 0.34;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter * 0.78, 0.42, Math.PI * 2 - 0.42);
    ctx.stroke();

    // Inner grey-blue "C" arc
    ctx.strokeStyle = '#7e8a94';
    ctx.lineWidth = rOuter * 0.18;
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter * 0.42, 0.55, Math.PI * 2 - 0.55);
    ctx.stroke();

    // Signature light-blue dot on the right opening
    ctx.fillStyle = '#8fa4b5';
    ctx.beginPath();
    ctx.arc(cx + rOuter * 0.52, cy - rOuter * 0.12, rOuter * 0.15, 0, Math.PI * 2);
    ctx.fill();

    if (withText) {
      ctx.fillStyle = '#f2e8df';
      ctx.font = '800 58px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('EL CÍRCOL', 136, cy + 3);
    }
  });
}

function makeTheatreSgraffitoTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 384, (ctx, w, h) => {
    // Base cream-ochre stucco
    ctx.fillStyle = '#cbb091';
    ctx.fillRect(0, 0, w, h);

    // Subtle plaster mottling
    for (let i = 0; i < 600; i++) {
      const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 78.233) * 0.5 + 0.5) * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(175,140,108,0.14)' : 'rgba(235,215,190,0.12)';
      ctx.fillRect(x, y, 18, 10);
    }

    // Top burgundy & gold frieze (CALDERÓN / literary scrollwork)
    ctx.fillStyle = '#7e2a28';
    ctx.fillRect(0, 0, w, 58);
    ctx.fillStyle = '#d4a359';
    ctx.fillRect(0, 54, w, 4);
    for (let x = 18; x < w; x += 48) {
      ctx.beginPath();
      ctx.arc(x, 28, 14, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(218,172,96,0.7)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = 'rgba(218,172,96,0.45)';
      ctx.fillRect(x - 18, 22, 36, 10);
    }

    // Green-grey ornamental sgraffito surrounds around P1 windows (two bays)
    const bayXs = [148, 364];
    for (const bx of bayXs) {
      ctx.strokeStyle = '#6f7e6c';
      ctx.lineWidth = 10;
      ctx.strokeRect(bx - 56, 72, 112, 106);
      ctx.strokeStyle = '#8b9986';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx - 64, 64, 128, 122);
    }

    // Mid-level continuous burgundy X-fretwork band
    const midY = 198;
    ctx.fillStyle = '#7e2a28';
    ctx.fillRect(0, midY, w, 16);
    ctx.strokeStyle = '#cbb091';
    ctx.lineWidth = 2.5;
    for (let x = 0; x < w; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x + 2, midY + 2);
      ctx.lineTo(x + 14, midY + 14);
      ctx.moveTo(x + 14, midY + 2);
      ctx.lineTo(x + 2, midY + 14);
      ctx.stroke();
    }

    // Ground floor composer sgraffito murals (BEETHOVEN, WAGNER, GRIEG, LISTZ)
    ctx.fillStyle = 'rgba(126, 42, 40, 0.25)';
    ctx.fillRect(0, 224, w, 156);

    // Central lyre medallion between the two doors
    const lx = w * 0.5;
    const ly = 305;
    ctx.fillStyle = '#3f5368';
    ctx.beginPath();
    ctx.arc(lx, ly, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d4a359';
    ctx.lineWidth = 4;
    ctx.stroke();
    // Lyre strings
    ctx.strokeStyle = '#e8c47a';
    ctx.lineWidth = 2;
    for (let sx = -12; sx <= 12; sx += 6) {
      ctx.beginPath();
      ctx.moveTo(lx + sx, ly - 22);
      ctx.lineTo(lx + sx * 0.7, ly + 22);
      ctx.stroke();
    }

    // Composer name banners
    ctx.fillStyle = '#d9bfa0';
    ctx.fillRect(36, 238, 128, 24);
    ctx.fillRect(212, 230, 118, 22);
    ctx.fillRect(352, 240, 124, 24);
    ctx.fillStyle = '#5a2220';
    ctx.font = '700 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BEETHOVEN', 100, 250);
    ctx.fillText('WAGNER · GRIEG', 271, 241);
    ctx.fillText('LISTZ · GLUCK', 414, 252);
  });
}

function addBalconyWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material,
  ironMat: THREE.Material,
  trimMat: THREE.Material,
  withBalcony = true
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  // Recessed dark glass
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, h * 0.9, 0.14), glassMat);
  glass.position.set(0, 0, 0.02);
  g.add(glass);

  // Dark wood/bronze outer frame & vertical/horizontal mullions
  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.22), frameMat);
  topFrame.position.set(0, h * 0.5 - 0.04, 0.05);
  g.add(topFrame);

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.22), frameMat);
    jamb.position.set(sx * (w * 0.5 - 0.04), 0, 0.05);
    g.add(jamb);
  }
  const vMullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, h * 0.92, 0.18), frameMat);
  vMullion.position.set(0, 0, 0.06);
  g.add(vMullion);

  const transom = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.06, 0.18), frameMat);
  transom.position.set(0, h * 0.22, 0.06);
  g.add(transom);

  // Sill
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.14, 0.28), trimMat);
  sill.position.set(0, -h * 0.5 - 0.05, 0.12);
  g.add(sill);

  if (withBalcony) {
    // Juliette wrought-iron railing flush/slightly proud of the facade
    const railH = 0.95;
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.05, 0.06), ironMat);
    railTop.position.set(0, -h * 0.5 + railH, 0.18);
    g.add(railTop);
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.04, 0.06), ironMat);
    railBot.position.set(0, -h * 0.5 + 0.08, 0.18);
    g.add(railBot);

    const bars = 5;
    for (let i = 0; i < bars; i++) {
      const bx = -w * 0.44 + (i / (bars - 1)) * (w * 0.88);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, railH - 0.06, 0.035), ironMat);
      bar.position.set(bx, -h * 0.5 + railH * 0.5 + 0.04, 0.18);
      g.add(bar);
    }
  }

  parent.add(g);
}

export function createElCircol(): THREE.Group {
  const root = new THREE.Group();

  // Textures & Materials
  const stuccoTex = makeStuccoTexture('#c86c50', 10);
  const stuccoMat = new THREE.MeshStandardMaterial({
    map: stuccoTex,
    roughness: 0.88,
    metalness: 0.02,
  });
  const socleMat = new THREE.MeshStandardMaterial({
    color: '#9f523b',
    roughness: 0.92,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#d67f63',
    roughness: 0.78,
  });
  const wingCreamTex = makeTheatreSgraffitoTexture();
  const wingFacadeMat = new THREE.MeshStandardMaterial({
    map: wingCreamTex,
    roughness: 0.86,
  });
  const wingPlainMat = new THREE.MeshStandardMaterial({
    color: '#cbb091',
    roughness: 0.88,
  });
  const roofTileMat = new THREE.MeshStandardMaterial({
    map: makeTiledRoofTexture(),
    roughness: 0.85,
  });
  const roofFlatMat = new THREE.MeshStandardMaterial({
    color: '#7a5245',
    roughness: 0.92,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: '#362820',
    roughness: 0.65,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1b242c',
    roughness: 0.22,
    metalness: 0.35,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#202226',
    roughness: 0.5,
    metalness: 0.6,
  });
  const steelDoorMat = new THREE.MeshStandardMaterial({
    color: '#56697a',
    roughness: 0.55,
    metalness: 0.35,
  });
  const logoMat = new THREE.MeshStandardMaterial({
    map: makeCircolLogoTexture(false),
    transparent: true,
    roughness: 0.75,
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: makeCircolLogoTexture(true),
    roughness: 0.6,
  });
  const senyeraMat = new THREE.MeshStandardMaterial({
    map: makeSenyeraTexture(),
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  const posterMat = new THREE.MeshStandardMaterial({
    color: '#c93b32',
    roughness: 0.7,
  });
  const acMat = new THREE.MeshStandardMaterial({
    color: '#d8d4cc',
    roughness: 0.65,
  });

  // =========================================================================
  // 1. MAIN CORNER BUILDING (3 stories, c/ Sant Anastasi x c/ Francesc Layret)
  //    X in [-7.2, +7.2] (14.4 m), Z in [-0.5, +13.0] (13.5 m), H = 12.2 m
  // =========================================================================
  const mainW = 14.4;
  const mainD = 13.5;
  const mainH = 11.7;
  const mainZ = 6.25; // spans [-0.5, +13.0]

  const mainMass = new THREE.Mesh(new THREE.BoxGeometry(mainW, mainH, mainD), stuccoMat);
  mainMass.position.set(0, mainH * 0.5, mainZ);
  mainMass.castShadow = true;
  mainMass.receiveShadow = true;
  root.add(mainMass);

  // Darker terracotta ground socle (0..1.05 m)
  const socle = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.06, 1.05, mainD + 0.06), socleMat);
  socle.position.set(0, 0.525, mainZ);
  socle.receiveShadow = true;
  root.add(socle);

  // Ground-to-P1 stringcourse cornice (y = 3.92 m)
  const midCornice = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.24, 0.24, mainD + 0.24), trimMat);
  midCornice.position.set(0, 3.92, mainZ);
  midCornice.castShadow = true;
  root.add(midCornice);

  // Top eaves cornice (y = 11.45 m), recessed flat roof (y = 11.68 m) & perimeter parapet walls (11.55..12.2 m)
  const topCornice = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.34, 0.28, mainD + 0.34), trimMat);
  topCornice.position.set(0, 11.45, mainZ);
  topCornice.castShadow = true;
  root.add(topCornice);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(mainW - 0.6, 0.12, mainD - 0.6), roofFlatMat);
  roofCap.position.set(0, 11.68, mainZ);
  roofCap.receiveShadow = true;
  root.add(roofCap);

  const pH = 0.62;
  const pT = 0.38;
  for (const sz of [-1, 1]) {
    const pWallZ = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.08, pH, pT), stuccoMat);
    pWallZ.position.set(0, 11.88, mainZ + sz * (mainD * 0.5 - pT * 0.5 + 0.04));
    pWallZ.castShadow = true;
    root.add(pWallZ);
  }
  for (const sx of [-1, 1]) {
    const pWallX = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, mainD - pT * 1.5), stuccoMat);
    pWallX.position.set(sx * (mainW * 0.5 - pT * 0.5 + 0.04), 11.88, mainZ);
    pWallX.castShadow = true;
    root.add(pWallX);
  }

  // --- Francesc Layret Facade (+Z face at z = +13.0) ---
  const flZ = 13.0;
  const flBays = [-4.4, 0.0, 4.4];

  // PB Left bay: wide window + AC unit
  const flWinL = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.25, 0.18), glassMat);
  flWinL.position.set(-4.4, 1.55, flZ + 0.02);
  root.add(flWinL);
  const flWinLFrame = new THREE.Mesh(new THREE.BoxGeometry(2.26, 2.4, 0.14), frameMat);
  flWinLFrame.position.set(-4.4, 1.55, flZ + 0.01);
  root.add(flWinLFrame);
  const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.42), acMat);
  acBox.position.set(-3.75, 2.42, flZ + 0.2);
  root.add(acBox);

  // PB Center bay: Main Double Entrance + mullions + "EL CÍRCOL" sign
  const flDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.75, 0.18), glassMat);
  flDoorGlass.position.set(0, 1.38, flZ + 0.02);
  root.add(flDoorGlass);
  const flDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.9, 0.22), frameMat);
  flDoorFrame.position.set(0, 1.45, flZ + 0.01);
  root.add(flDoorFrame);
  const flDoorMullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.7, 0.22), frameMat);
  flDoorMullion.position.set(0, 1.38, flZ + 0.04);
  root.add(flDoorMullion);
  const flSign = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.56, 0.12), signMat);
  flSign.position.set(0, 3.22, flZ + 0.09);
  root.add(flSign);

  // PB Right bay: secondary doorway with double transom
  const flDoorR = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.55, 0.18), glassMat);
  flDoorR.position.set(4.4, 1.28, flZ + 0.02);
  root.add(flDoorR);
  const flDoorRFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.7, 0.2), frameMat);
  flDoorRFrame.position.set(4.4, 1.35, flZ + 0.01);
  root.add(flDoorRFrame);
  const flDoorRTransom = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.22), frameMat);
  flDoorRTransom.position.set(4.4, 2.08, flZ + 0.04);
  root.add(flDoorRTransom);

  // Corner street plaque on Francesc Layret side
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.06), acMat);
  plaque.position.set(-6.55, 2.75, flZ + 0.04);
  root.add(plaque);

  // P1 (y = 5.85 m): 3 tall French windows with Juliette balconies
  for (const bx of flBays) {
    addBalconyWindow(root, bx, 5.85, flZ, 1.55, 2.65, 0, frameMat, glassMat, ironMat, trimMat, true);
  }

  // P2 (y = 9.55 m): Left & Right balconies + Center smaller window
  addBalconyWindow(root, -4.4, 9.55, flZ, 1.45, 2.45, 0, frameMat, glassMat, ironMat, trimMat, true);
  addBalconyWindow(root, 0.0, 9.85, flZ, 1.05, 1.35, 0, frameMat, glassMat, ironMat, trimMat, false);
  addBalconyWindow(root, 4.4, 9.55, flZ, 1.45, 2.45, 0, frameMat, glassMat, ironMat, trimMat, true);

  // --- Sant Anastasi Facade (-X face at x = -7.2, Z in [-0.5, +13.0]) ---
  const saX = -7.2;

  // PB Entrance at z = +9.8 + "EL CÍRCOL" sign + poster board
  const saDoor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.75, 1.7), glassMat);
  saDoor.position.set(saX - 0.02, 1.38, 9.8);
  root.add(saDoor);
  const saDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 1.9), frameMat);
  saDoorFrame.position.set(saX - 0.01, 1.45, 9.8);
  root.add(saDoorFrame);
  const saSign = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 2.05), signMat);
  saSign.position.set(saX - 0.08, 3.22, 9.8);
  root.add(saSign);

  // Poster frame next to entrance
  const posterFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.35, 0.95), ironMat);
  posterFrame.position.set(saX - 0.06, 1.85, 11.45);
  root.add(posterFrame);
  const posterInner = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.78), posterMat);
  posterInner.position.set(saX - 0.07, 1.85, 11.45);
  root.add(posterInner);

  // PB Left square window (z = +7.1) & small service door (z = +4.4)
  const saWinPB = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.55, 1.45), glassMat);
  saWinPB.position.set(saX - 0.02, 1.85, 7.1);
  root.add(saWinPB);
  const saWinPBFrame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.7, 1.6), frameMat);
  saWinPBFrame.position.set(saX - 0.01, 1.85, 7.1);
  root.add(saWinPBFrame);

  const saServiceDoor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.3, 0.95), frameMat);
  saServiceDoor.position.set(saX - 0.02, 1.15, 4.4);
  root.add(saServiceDoor);

  // Large circular "C" logo painted on the Sant Anastasi wall (y = 5.4, z = +6.6)
  const logoPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.35), logoMat);
  logoPlane.position.set(saX - 0.04, 5.45, 6.6);
  logoPlane.rotation.y = -Math.PI * 0.5;
  root.add(logoPlane);

  // P1 & P2 Balcony Windows at z = +9.8 + P2 small window at z = +6.6
  addBalconyWindow(root, saX, 5.85, 9.8, 1.55, 2.65, -Math.PI * 0.5, frameMat, glassMat, ironMat, trimMat, true);
  addBalconyWindow(root, saX, 9.55, 9.8, 1.45, 2.45, -Math.PI * 0.5, frameMat, glassMat, ironMat, trimMat, true);
  addBalconyWindow(root, saX, 9.85, 6.6, 0.95, 1.3, -Math.PI * 0.5, frameMat, glassMat, ironMat, trimMat, false);

  // Catalan Senyera flag on angled pole on Sant Anastasi P2 (z = +8.2)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.3, 6), ironMat);
  pole.position.set(saX - 0.72, 9.8, 8.2);
  pole.rotation.z = 0.65;
  root.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), senyeraMat);
  flag.position.set(saX - 1.12, 10.1, 8.2);
  flag.rotation.y = -Math.PI * 0.5 + 0.2;
  flag.rotation.z = 0.15;
  root.add(flag);

  // Vertical rain downspouts & Roof floodlight brackets
  for (const [px, pz] of [
    [-2.1, flZ + 0.08],
    [2.3, flZ + 0.08],
    [saX - 0.08, 2.4],
  ]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 11.4, 6), trimMat);
    pipe.position.set(px, 5.7, pz);
    root.add(pipe);
  }

  for (const fx of [-4.6, 0.0, 4.6]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.85), ironMat);
    arm.position.set(fx, 12.25, flZ + 0.35);
    arm.rotation.x = 0.25;
    root.add(arm);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.26), ironMat);
    head.position.set(fx, 12.16, flZ + 0.75);
    root.add(head);
  }
  for (const fz of [6.4, 10.6]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.08), ironMat);
    arm.position.set(saX - 0.35, 12.25, fz);
    arm.rotation.z = -0.25;
    root.add(arm);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.38), ironMat);
    head.position.set(saX - 0.75, 12.16, fz);
    root.add(head);
  }

  // =========================================================================
  // 2. ADJACENT THEATRE WING (2 stories, sgraffito facade on c/ Sant Anastasi)
  //    X in [-7.2, +6.6] (13.8 m), Z in [-13.0, -0.5] (12.5 m), H = 8.4 m
  // =========================================================================
  const wingW = 13.8;
  const wingD = 12.5;
  const wingH = 8.4;
  const wingX = -0.3;
  const wingZ = -6.75;

  const wingMass = new THREE.Mesh(new THREE.BoxGeometry(wingW, wingH, wingD), wingPlainMat);
  wingMass.position.set(wingX, wingH * 0.5, wingZ);
  wingMass.castShadow = true;
  wingMass.receiveShadow = true;
  root.add(wingMass);

  // Sgraffito painted street facade plane on Sant Anastasi (-X face at x = -7.2)
  const sgraffitoFace = new THREE.Mesh(new THREE.PlaneGeometry(wingD, wingH), wingFacadeMat);
  sgraffitoFace.position.set(saX - 0.02, wingH * 0.5, wingZ);
  sgraffitoFace.rotation.y = -Math.PI * 0.5;
  sgraffitoFace.receiveShadow = true;
  root.add(sgraffitoFace);

  // Wing cornice & pitched tiled roof
  const wingCornice = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.2, 0.22, wingD + 0.16), wingPlainMat);
  wingCornice.position.set(wingX, wingH + 0.05, wingZ);
  root.add(wingCornice);

  const roofSlope = new THREE.CylinderGeometry(0.15, 1, wingD - 0.2, 4, 1);
  roofSlope.rotateY(Math.PI * 0.25);
  roofSlope.rotateX(Math.PI * 0.5);
  const wingRoof = new THREE.Mesh(roofSlope, roofTileMat);
  wingRoof.scale.set(wingW * 0.72, 1.65, 1);
  wingRoof.position.set(wingX, wingH + 0.72, wingZ);
  wingRoof.castShadow = true;
  root.add(wingRoof);

  // Two blue-grey steel theatre emergency exit doors on PB (z = -4.2 and z = -9.4)
  for (const dz of [-4.2, -9.4]) {
    const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.45, 1.85), steelDoorMat);
    exitDoor.position.set(saX - 0.04, 1.225, dz);
    root.add(exitDoor);
  }

  // Two 3-light mullioned P1 theatre windows with wheel transom vents (z = -4.2 and z = -9.4)
  for (const wz of [-4.2, -9.4]) {
    const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.25, 2.2), glassMat);
    winGlass.position.set(saX - 0.04, 5.45, wz);
    root.add(winGlass);
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 2.35), frameMat);
    winFrame.position.set(saX - 0.03, 5.45, wz);
    root.add(winFrame);
    // Vertical mullions dividing into 3 lights
    for (const mz of [-0.36, 0.36]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.75, 0.06), frameMat);
      m.position.set(saX - 0.05, 5.15, wz + mz);
      root.add(m);
    }
    // Transom bar above the 3 lights
    const trans = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 2.25), frameMat);
    trans.position.set(saX - 0.05, 6.02, wz);
    root.add(trans);
  }

  return optimizeLandmarkGroup(root);
}
