import * as THREE from 'three';
import {
  makeAshlarTexture,
  makeBrickTexture,
  makeCanvasTex,
  makeClockTexture,
  makeTiledRoofTexture,
  optimizeLandmarkGroup,
} from './LandmarkHelpers';

function makeOchreStuccoTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d6ba88';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 36; i++) {
      const x = (Math.sin(i * 17.3) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 29.1) * 0.5 + 0.5) * h;
      const rw = 18 + (i % 5) * 10;
      const rh = 14 + (i % 4) * 8;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(175,142,95,0.16)' : 'rgba(245,232,202,0.15)';
      ctx.fillRect(x - rw * 0.5, y - rh * 0.5, rw, rh);
    }
    ctx.fillStyle = 'rgba(130,105,72,0.18)';
    for (let y = 0; y < h; y += 64) {
      ctx.fillRect(0, y, w, 2);
    }
  }, 3, 2);
}

function makeRustedIronTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8b4626';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 48; i++) {
      const x = (Math.sin(i * 13.7) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 23.9) * 0.5 + 0.5) * h;
      const rw = 10 + (i % 4) * 8;
      const rh = 24 + (i % 5) * 14;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(78,34,16,0.28)' : 'rgba(176,94,48,0.22)';
      ctx.fillRect(x - rw * 0.5, y - rh * 0.5, rw, rh);
    }
    // Vertical riveted plate seams
    ctx.fillStyle = 'rgba(54,22,10,0.45)';
    for (let x = 0; x < w; x += 32) {
      ctx.fillRect(x, 0, 2, h);
    }
    ctx.fillRect(0, h * 0.5, w, 2);
  }, 2, 1);
}

function makeSlateRoofTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3b434e';
    ctx.fillRect(0, 0, w, h);
    const rows = 14;
    const cols = 10;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = Math.sin(r * 7.3 + c * 11.1) * 10;
        ctx.fillStyle = `rgb(${Math.round(58 + shade)},${Math.round(66 + shade)},${Math.round(78 + shade)})`;
        ctx.fillRect(c * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
      }
    }
  }, 3, 2);
}

function addBalustrade(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  length: number,
  rotY: number,
  stoneMat: THREE.Material,
  height = 0.85
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const base = new THREE.Mesh(new THREE.BoxGeometry(length, 0.14, 0.24), stoneMat);
  base.position.y = 0.07;
  g.add(base);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(length + 0.08, 0.12, 0.28), stoneMat);
  rail.position.y = height - 0.06;
  g.add(rail);

  const count = Math.max(2, Math.floor(length / 0.48));
  const span = length - 0.3;
  for (let i = 0; i <= count; i++) {
    const px = -span * 0.5 + (i / count) * span;
    const bal = new THREE.Mesh(new THREE.BoxGeometry(0.12, height - 0.26, 0.12), stoneMat);
    bal.position.set(px, height * 0.5, 0);
    g.add(bal);
  }
  parent.add(g);
}

function addRoundArchOpen(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  span: number,
  totalH: number,
  depth: number,
  rotY: number,
  wallMat: THREE.Material,
  darkMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const r = span * 0.5;
  const pierH = Math.max(0.4, totalH - r);
  const darkBack = new THREE.Mesh(new THREE.BoxGeometry(span * 0.92, totalH * 0.94, 0.12), darkMat);
  darkBack.position.set(0, totalH * 0.47, -depth * 0.35);
  g.add(darkBack);

  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(r, 0.14, 4, 8, Math.PI),
    wallMat
  );
  arch.position.set(0, pierH, depth * 0.42);
  g.add(arch);

  for (const sx of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, pierH, 6), wallMat);
    col.position.set(sx * r, pierH * 0.5, depth * 0.38);
    g.add(col);
  }

  parent.add(g);
}

function buildTorreArnus(
  ox: number,
  oz: number,
  stuccoMat: THREE.Material,
  stoneMat: THREE.Material,
  darkGlassMat: THREE.Material,
  woodShutterMat: THREE.Material,
  ironMat: THREE.Material,
  gravelMat: THREE.Material
): THREE.Group {
  const villa = new THREE.Group();
  villa.position.set(ox, 0, oz);

  // Subtle gravel esplanade pad + deep foundation skirt for hillside placement
  const esplanade = new THREE.Mesh(new THREE.BoxGeometry(24.5, 0.16, 20.5), gravelMat);
  esplanade.position.set(0, 0.08, 1.5);
  esplanade.receiveShadow = true;
  villa.add(esplanade);

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(20.6, 3.6, 15.6), stoneMat);
  skirt.position.set(0, -1.8, 0);
  villa.add(skirt);

  // Main stone plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.65, 15.4), stoneMat);
  plinth.position.set(0, 0.325, 0);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  villa.add(plinth);

  // Central 3-story projecting block (9.4m x 14.6m x 10.6m)
  const center = new THREE.Mesh(new THREE.BoxGeometry(9.4, 10.2, 14.6), stuccoMat);
  center.position.set(0, 0.65 + 5.1, 0.2);
  center.castShadow = true;
  center.receiveShadow = true;
  villa.add(center);

  // Central front projection (slightly proud)
  const midBay = new THREE.Mesh(new THREE.BoxGeometry(4.2, 10.4, 0.45), stuccoMat);
  midBay.position.set(0, 0.65 + 5.2, 7.55);
  midBay.castShadow = true;
  villa.add(midBay);

  // Rusticated corner quoins on central block
  for (const sx of [-1, 1]) {
    for (const qx of [sx * 4.65, sx * 2.1]) {
      for (let qy = 1.2; qy <= 10.4; qy += 0.72) {
        const quoin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.26), stoneMat);
        quoin.position.set(qx, qy, qx === sx * 2.1 ? 7.72 : 7.45);
        villa.add(quoin);
      }
    }
  }

  // Central cornice & attic parapet
  const cCornice = new THREE.Mesh(new THREE.BoxGeometry(9.9, 0.34, 15.2), stoneMat);
  cCornice.position.set(0, 10.95, 0.2);
  cCornice.castShadow = true;
  villa.add(cCornice);

  const cParapet = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.55, 14.8), stuccoMat);
  cParapet.position.set(0, 11.35, 0.2);
  villa.add(cParapet);

  // 4-column classical front portico + terrace + stairs
  const porticoDeck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.55, 3.2), stoneMat);
  porticoDeck.position.set(0, 0.275, 8.9);
  porticoDeck.receiveShadow = true;
  villa.add(porticoDeck);

  // Front stairs (5 steps)
  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 0.36), stoneMat);
    step.position.set(0, 0.07 + s * 0.11, 11.3 - s * 0.32);
    villa.add(step);
  }

  // 4 Tuscan columns
  for (const cx of [-2.4, -0.85, 0.85, 2.4]) {
    const colBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.46), stoneMat);
    colBase.position.set(cx, 0.69, 9.8);
    villa.add(colBase);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.35, 8), stoneMat);
    col.position.set(cx, 2.5, 9.8);
    col.castShadow = true;
    villa.add(col);
  }

  // Portico entablature & 2nd-floor terrace balustrade
  const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.42, 3.4), stoneMat);
  porticoRoof.position.set(0, 4.35, 8.95);
  porticoRoof.castShadow = true;
  villa.add(porticoRoof);

  addBalustrade(villa, 0, 4.56, 10.45, 6.2, 0, stoneMat, 0.88);
  addBalustrade(villa, -3.0, 4.56, 8.95, 2.9, Math.PI * 0.5, stoneMat, 0.88);
  addBalustrade(villa, 3.0, 4.56, 8.95, 2.9, Math.PI * 0.5, stoneMat, 0.88);

  // Portico recessed main portal
  const mainDoor = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.1, 0.24), woodShutterMat);
  mainDoor.position.set(0, 2.15, 7.72);
  villa.add(mainDoor);

  // Central windows on ground, piano nobile, and attic
  for (const wx of [-3.3, 0, 3.3]) {
    if (wx !== 0) {
      // Ground floor window
      const gw = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.1, 0.16), woodShutterMat);
      gw.position.set(wx, 2.35, 7.52);
      villa.add(gw);
      const gf = new THREE.Mesh(new THREE.BoxGeometry(1.64, 2.34, 0.1), stoneMat);
      gf.position.set(wx, 2.35, 7.48);
      villa.add(gf);
    }
    // Piano nobile window
    const pw = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.4, 0.16), darkGlassMat);
    pw.position.set(wx, 6.25, wx === 0 ? 7.75 : 7.52);
    villa.add(pw);
    const pf = new THREE.Mesh(new THREE.BoxGeometry(1.62, 2.66, 0.12), stoneMat);
    pf.position.set(wx, 6.25, wx === 0 ? 7.71 : 7.48);
    villa.add(pf);

    if (wx !== 0) {
      // Wrought-iron Juliet balcony
      const balSlab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.52), stoneMat);
      balSlab.position.set(wx, 4.95, 7.72);
      villa.add(balSlab);
      const balRail = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.72, 0.08), ironMat);
      balRail.position.set(wx, 5.38, 7.95);
      villa.add(balRail);
    } else {
      // Curved pediment & coat-of-arms cartouche above central window
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.24, 8, 1, false, 0, Math.PI), stoneMat);
      ped.rotation.x = Math.PI * 0.5;
      ped.rotation.z = Math.PI * 0.5;
      ped.position.set(0, 7.72, 7.82);
      villa.add(ped);
    }

    // Attic small window
    const aw = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 0.16), darkGlassMat);
    aw.position.set(wx, 9.75, wx === 0 ? 7.75 : 7.52);
    villa.add(aw);
    const af = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.96, 0.1), stoneMat);
    af.position.set(wx, 9.75, wx === 0 ? 7.71 : 7.48);
    villa.add(af);
  }

  // Two flanking 2-story side wings with open arched loggias
  for (const sx of [-1, 1]) {
    const wingX = sx * 7.3;
    const wingBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.1, 13.4), stuccoMat);
    wingBase.position.set(wingX, 0.65 + 2.05, 0);
    wingBase.castShadow = true;
    wingBase.receiveShadow = true;
    villa.add(wingBase);

    const wingSlab = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.28, 13.8), stoneMat);
    wingSlab.position.set(wingX, 4.88, 0);
    wingSlab.castShadow = true;
    villa.add(wingSlab);

    // Loggia roof slab & rooftop stone balustrade
    const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.34, 13.8), stoneMat);
    wingRoof.position.set(wingX, 8.35, 0);
    wingRoof.castShadow = true;
    villa.add(wingRoof);

    // Corner piers of the loggia
    for (const pz of [-6.45, 6.45]) {
      for (const px of [wingX - 2.35, wingX + 2.35]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.3, 0.55), stuccoMat);
        pier.position.set(px, 6.55, pz);
        pier.castShadow = true;
        villa.add(pier);
      }
    }

    // Center column inside wide front loggia arch (as seen in reference photo)
    const midCol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.9, 6), stoneMat);
    midCol.position.set(wingX, 6.45, 6.55);
    villa.add(midCol);

    // Front loggia arch + balustrade
    addRoundArchOpen(villa, wingX, 5.02, 6.55, 3.4, 3.0, 0.4, 0, stoneMat, darkGlassMat);
    addBalustrade(villa, wingX, 5.02, 6.62, 3.6, 0, stoneMat, 0.84);
    addBalustrade(villa, wingX, 8.52, 6.72, 5.2, 0, stoneMat, 0.86);

    // Side 4-bay arched colonnade + rooftop balustrade
    const outerX = sx * 9.78;
    for (let b = 0; b < 4; b++) {
      const bz = -4.5 + b * 3.0;
      addRoundArchOpen(villa, outerX, 5.02, bz, 2.4, 3.0, 0.35, sx * Math.PI * 0.5, stoneMat, darkGlassMat);
    }
    addBalustrade(villa, outerX, 8.52, 0, 13.4, Math.PI * 0.5, stoneMat, 0.86);

    // Ground floor side windows
    for (let b = 0; b < 4; b++) {
      const bz = -4.5 + b * 3.0;
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.9, 1.25), woodShutterMat);
      sw.position.set(sx * 9.92, 2.35, bz);
      villa.add(sw);
    }

    // Front ground floor arched portal on left wing (with steps)
    if (sx === -1) {
      const sideDoor = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.8, 0.2), woodShutterMat);
      sideDoor.position.set(wingX, 2.05, 6.72);
      villa.add(sideDoor);
      const sideFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.1, 0.14), stoneMat);
      sideFrame.position.set(wingX, 2.15, 6.68);
      villa.add(sideFrame);
      for (let st = 0; st < 4; st++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.34), stoneMat);
        step.position.set(wingX, 0.07 + st * 0.12, 7.85 - st * 0.3);
        villa.add(step);
      }
    } else {
      const rw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 0.16), woodShutterMat);
      rw.position.set(wingX, 2.3, 6.72);
      villa.add(rw);
    }
  }

  // Chimneys & weathervane on main roof
  for (const cx of [-3.6, 3.6]) {
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.35, 0.6), stuccoMat);
    chim.position.set(cx, 12.1, -2.5);
    villa.add(chim);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 2.8, 6), ironMat);
  mast.position.set(0, 12.9, 1.2);
  villa.add(mast);

  // Front stone bollards + hanging iron chain rail
  for (let bx = -9.5; bx <= 9.5; bx += 3.15) {
    const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.72, 6), stoneMat);
    bol.position.set(bx, 0.36, 11.4);
    villa.add(bol);
  }
  const chainBar = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.05, 0.05), ironMat);
  chainBar.position.set(0, 0.56, 11.4);
  villa.add(chainBar);

  return villa;
}

function buildCastellDelLlac(
  ox: number,
  oz: number,
  redBrickMat: THREE.Material,
  ashlarMat: THREE.Material,
  slateMat: THREE.Material,
  waterMat: THREE.Material,
  darkGlassMat: THREE.Material,
  ironMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(ox, 0, oz);

  // Romantic lake basin & stone rim
  const pondRim = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.55, 12.6), ashlarMat);
  pondRim.position.set(0, 0.275, 0);
  pondRim.receiveShadow = true;
  g.add(pondRim);

  const pondSkirt = new THREE.Mesh(new THREE.BoxGeometry(14.6, 3.6, 12.6), ashlarMat);
  pondSkirt.position.set(0, -1.8, 0);
  g.add(pondSkirt);

  const water = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.18, 11.4), waterMat);
  water.position.set(0, 0.5, 0);
  water.receiveShadow = true;
  g.add(water);

  // Grey ashlar stone island base (with boat-dock arch recess on +X side)
  const islandBase = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.2, 6.8), ashlarMat);
  islandBase.position.set(0.4, 1.1, 0);
  islandBase.castShadow = true;
  islandBase.receiveShadow = true;
  g.add(islandBase);

  const dockOpening = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.45, 2.4), darkGlassMat);
  dockOpening.position.set(4.48, 0.95, 0);
  g.add(dockOpening);

  // Main red-brick keep
  const keep = new THREE.Mesh(new THREE.BoxGeometry(7.4, 6.4, 6.0), redBrickMat);
  keep.position.set(0.6, 2.2 + 3.2, 0);
  keep.castShadow = true;
  keep.receiveShadow = true;
  g.add(keep);

  // Machicolation corbel brackets & crenellated battlements
  const parapetBand = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.85, 6.4), redBrickMat);
  parapetBand.position.set(0.6, 8.95, 0);
  parapetBand.castShadow = true;
  g.add(parapetBand);

  for (let i = -3; i <= 3; i++) {
    for (const sz of [-1, 1]) {
      const corb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.45, 0.34), redBrickMat);
      corb.position.set(0.6 + i * 1.05, 8.35, sz * 3.12);
      g.add(corb);
    }
    if (i % 2 === 0 || Math.abs(i) === 3) {
      for (const sz of [-1, 1]) {
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 0.42), redBrickMat);
        merlon.position.set(0.6 + i * 1.05, 9.85, sz * 2.98);
        merlon.castShadow = true;
        g.add(merlon);
        const arrowSlit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.46), darkGlassMat);
        arrowSlit.position.set(0.6 + i * 1.05, 9.9, sz * 2.98);
        g.add(arrowSlit);
      }
    }
  }
  for (let j = -2; j <= 2; j += 2) {
    for (const sx of [-1, 1]) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 1.15), redBrickMat);
      merlon.position.set(0.6 + sx * 3.68, 9.85, j * 1.15);
      merlon.castShadow = true;
      g.add(merlon);
    }
  }

  // Keep windows
  for (const sz of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.16), darkGlassMat);
    win.position.set(1.2, 6.1, sz * 3.02);
    g.add(win);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.95, 0.16), darkGlassMat);
    slit.position.set(2.4, 3.6, sz * 3.02);
    g.add(slit);
  }

  // Corner cylindrical turret (torreó) with steep conical slate roof & lightning rod
  const turretX = -2.85;
  const turretZ = 2.65;
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.58, 9.6, 10), redBrickMat);
  turret.position.set(turretX, 5.8, turretZ);
  turret.castShadow = true;
  turret.receiveShadow = true;
  g.add(turret);

  const turretEaves = new THREE.Mesh(new THREE.CylinderGeometry(1.82, 1.58, 0.45, 10), redBrickMat);
  turretEaves.position.set(turretX, 10.65, turretZ);
  g.add(turretEaves);

  const coneRoof = new THREE.Mesh(new THREE.ConeGeometry(1.92, 4.1, 10), slateMat);
  coneRoof.position.set(turretX, 12.9, turretZ);
  coneRoof.castShadow = true;
  g.add(coneRoof);

  const finialBall = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), ashlarMat);
  finialBall.position.set(turretX, 15.05, turretZ);
  g.add(finialBall);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 2.4, 6), ironMat);
  spire.position.set(turretX, 16.2, turretZ);
  g.add(spire);

  // Turret stacked slit windows
  for (const ty of [4.2, 6.5, 8.8]) {
    const tw = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.18), darkGlassMat);
    tw.position.set(turretX, ty, turretZ + 1.52);
    g.add(tw);
  }

  // Romantic footbridge on the -X / -Z corner
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 1.6), ashlarMat);
  bridge.position.set(-5.3, 0.68, -1.8);
  bridge.rotation.z = 0.08;
  g.add(bridge);

  return g;
}

function buildTorreAigua(
  ox: number,
  oz: number,
  buffBrickMat: THREE.Material,
  stoneMat: THREE.Material,
  rustedIronMat: THREE.Material,
  waterMat: THREE.Material,
  darkGlassMat: THREE.Material,
  ironMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(ox, 0, oz);

  // Adjacent rectangular stone-rimmed water reservoir
  const poolRim = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.6, 7.2), stoneMat);
  poolRim.position.set(-3.2, 0.3, 0);
  poolRim.receiveShadow = true;
  g.add(poolRim);

  const poolSkirt = new THREE.Mesh(new THREE.BoxGeometry(9.8, 3.6, 7.4), stoneMat);
  poolSkirt.position.set(-2.5, -1.8, 0);
  g.add(poolSkirt);

  const poolWater = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.16, 6.4), waterMat);
  poolWater.position.set(-3.2, 0.56, 0);
  g.add(poolWater);

  // Thin iron safety railing around the water pool
  for (const sz of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.05, 0.05), ironMat);
    rail.position.set(-3.2, 1.35, sz * 3.55);
    g.add(rail);
    for (let px = -7.8; px <= 1.4; px += 1.53) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.05), ironMat);
      post.position.set(px, 0.96, sz * 3.55);
      g.add(post);
    }
  }
  const westRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 7.1), ironMat);
  westRail.position.set(-7.9, 1.35, 0);
  g.add(westRail);

  // Octagonal buff-brick tower shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.2, 9.4, 8), buffBrickMat);
  shaft.position.set(2.8, 4.7, 0);
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  // 8 vertical limestone corner pilasters
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.28, 9.3, 0.28), stoneMat);
    pil.position.set(2.8 + Math.cos(a) * 2.12, 4.65, Math.sin(a) * 2.12);
    pil.rotation.y = -a;
    g.add(pil);
  }

  // Classical pedimented doorway at base
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.18), darkGlassMat);
  door.position.set(2.8, 1.05, 2.08);
  g.add(door);
  const doorPed = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.45, 4), stoneMat);
  doorPed.rotation.y = Math.PI * 0.25;
  doorPed.position.set(2.8, 2.35, 2.12);
  g.add(doorPed);

  // Staggered small arched windows
  for (const [ang, wy] of [[0, 4.8], [Math.PI * 0.25, 6.1], [-Math.PI * 0.25, 3.9], [Math.PI * 0.5, 5.4]] as [number, number][]) {
    const wFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.92, 0.18), stoneMat);
    wFrame.position.set(2.8 + Math.sin(ang) * 2.05, wy, Math.cos(ang) * 2.05);
    wFrame.rotation.y = ang;
    g.add(wFrame);
    const wGlass = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.7, 0.2), darkGlassMat);
    wGlass.position.set(2.8 + Math.sin(ang) * 2.07, wy, Math.cos(ang) * 2.07);
    wGlass.rotation.y = ang;
    g.add(wGlass);
  }

  // Projecting octagonal cornice & platform
  const frieze = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.18, 0.65, 8), stoneMat);
  frieze.position.set(2.8, 9.2, 0);
  g.add(frieze);

  const platform = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.45, 0.42, 8), stoneMat);
  platform.position.set(2.8, 9.72, 0);
  platform.castShadow = true;
  g.add(platform);

  // Rusted-iron cylindrical water tank + cupola cap
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.22, 2.22, 3.25, 12), rustedIronMat);
  tank.position.set(2.8, 11.55, 0);
  tank.castShadow = true;
  tank.receiveShadow = true;
  g.add(tank);

  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.15, 0.62, 10), stoneMat);
  cupola.position.set(2.8, 13.48, 0);
  g.add(cupola);

  return g;
}

function buildTorreRellotge(
  ox: number,
  oz: number,
  plasterMat: THREE.Material,
  redBrickMat: THREE.Material,
  stoneMat: THREE.Material,
  tileRoofMat: THREE.Material,
  clockMat: THREE.Material,
  darkGlassMat: THREE.Material,
  ironMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(ox, 0, oz);

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.6, 3.8), stoneMat);
  skirt.position.set(0, -1.8, 0);
  g.add(skirt);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.55, 3.7), stoneMat);
  plinth.position.set(0, 0.275, 0);
  g.add(plinth);

  // Main pale-plaster tower body
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.3, 9.6, 3.3), plasterMat);
  body.position.set(0, 5.35, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Red-brick recessed panels on front & back
  for (const sz of [-1, 1]) {
    const lowBrick = new THREE.Mesh(new THREE.BoxGeometry(2.55, 4.1, 0.12), redBrickMat);
    lowBrick.position.set(0, 2.85, sz * 1.63);
    g.add(lowBrick);

    const hiBrick = new THREE.Mesh(new THREE.BoxGeometry(2.55, 3.9, 0.12), redBrickMat);
    hiBrick.position.set(0, 7.65, sz * 1.63);
    g.add(hiBrick);

    // Lower window with stepped limestone surround
    const lwFrame = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.62, 0.16), stoneMat);
    lwFrame.position.set(0, 2.85, sz * 1.65);
    g.add(lwFrame);
    const lw = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.32, 0.18), darkGlassMat);
    lw.position.set(0, 2.85, sz * 1.67);
    g.add(lw);

    // Upper clock / meteorological dial
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 12), clockMat);
    dial.rotation.x = Math.PI * 0.5;
    dial.position.set(0, 7.8, sz * 1.68);
    g.add(dial);
  }

  // Mid-height & eaves stone cornices
  const midBelt = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.28, 3.55), stoneMat);
  midBelt.position.set(0, 5.35, 0);
  g.add(midBelt);

  const topBelt = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.32, 3.6), stoneMat);
  topBelt.position.set(0, 10.1, 0);
  g.add(topBelt);

  // Curved barrel-vaulted ceramic-tile roof with plaster side gable lunettes
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(1.78, 1.78, 3.45, 10, 1, false, 0, Math.PI),
    tileRoofMat
  );
  barrel.rotation.z = Math.PI * 0.5;
  barrel.position.set(0, 10.3, 0);
  barrel.castShadow = true;
  g.add(barrel);

  for (const sx of [-1, 1]) {
    const gable = new THREE.Mesh(
      new THREE.CylinderGeometry(1.74, 1.74, 0.16, 10, 1, false, 0, Math.PI),
      plasterMat
    );
    gable.rotation.z = Math.PI * 0.5;
    gable.position.set(sx * 1.7, 10.3, 0);
    g.add(gable);
  }

  // Weathervane on top
  const vane = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.75, 6), ironMat);
  vane.position.set(0, 12.8, 0);
  g.add(vane);

  // Short front garden balustrade (as seen in reference photo)
  addBalustrade(g, 0, 0, 3.2, 5.6, 0, stoneMat, 0.9);

  return g;
}

export function createCaLarnusCanSolei(): THREE.Group {
  const root = new THREE.Group();

  const stuccoTex = makeOchreStuccoTex();
  const stoneTex = makeAshlarTexture('#cfc8ba', '#9c9486', 2, 2);
  const redBrickTex = makeBrickTexture('#9e4b3a', '#cbbba6', 4, 4);
  const buffBrickTex = makeBrickTexture('#c99474', '#dfd5c3', 3, 4);
  const rustedIronTex = makeRustedIronTex();
  const slateTex = makeSlateRoofTex();
  const tileRoofTex = makeTiledRoofTexture();
  const clockTex = makeClockTexture();

  const stuccoMat = new THREE.MeshStandardMaterial({ map: stuccoTex, roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.82 });
  const ashlarMat = new THREE.MeshStandardMaterial({
    map: makeAshlarTexture('#8b8d8e', '#5d6062', 2, 2),
    roughness: 0.88,
  });
  const redBrickMat = new THREE.MeshStandardMaterial({ map: redBrickTex, roughness: 0.84 });
  const buffBrickMat = new THREE.MeshStandardMaterial({ map: buffBrickTex, roughness: 0.84 });
  const rustedIronMat = new THREE.MeshStandardMaterial({ map: rustedIronTex, roughness: 0.72, metalness: 0.35 });
  const slateMat = new THREE.MeshStandardMaterial({ map: slateTex, roughness: 0.75 });
  const tileRoofMat = new THREE.MeshStandardMaterial({ map: tileRoofTex, roughness: 0.78 });
  const clockMat = new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.45 });
  const darkGlassMat = new THREE.MeshStandardMaterial({ color: '#1b222c', roughness: 0.25, metalness: 0.3 });
  const woodShutterMat = new THREE.MeshStandardMaterial({ color: '#6b472b', roughness: 0.82 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#22262b', roughness: 0.55, metalness: 0.5 });
  const waterMat = new THREE.MeshStandardMaterial({ color: '#233b35', roughness: 0.18, metalness: 0.25 });
  const gravelMat = new THREE.MeshStandardMaterial({ color: '#cbb999', roughness: 0.96 });

  const plasterMat = new THREE.MeshStandardMaterial({ color: '#cfc7b6', roughness: 0.86 });

  // Ensemble centered around (0, 0, 0) with Torre Arnús as main palace & 3 iconic park pavilions
  root.add(buildTorreArnus(-7, -4, stuccoMat, stoneMat, darkGlassMat, woodShutterMat, ironMat, gravelMat));
  root.add(buildCastellDelLlac(17, 13, redBrickMat, ashlarMat, slateMat, waterMat, darkGlassMat, ironMat));
  root.add(buildTorreAigua(16, -12, buffBrickMat, stoneMat, rustedIronMat, waterMat, darkGlassMat, ironMat));
  root.add(buildTorreRellotge(-18, 12, plasterMat, redBrickMat, stoneMat, tileRoofMat, clockMat, darkGlassMat, ironMat));

  return optimizeLandmarkGroup(root);
}
