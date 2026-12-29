import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

/**
 * 3. Conservatori Professional de Música de Badalona (1927, Adolf Ruiz i Casamitjana)
 * Noucentista corner building (Pare Claret, 2 / Francesc Layret) with ochre stucco,
 * burgundy-and-cream esgrafiats, central pediment, twin-vaulted entrance marquise,
 * and slate-roofed central cupola with oeil-de-boeuf dormers.
 */

function makeOchreWallTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cc8b42';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const x = (Math.sin(i * 19.7) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 31.3) * 0.5 + 0.5) * h;
      const r = 8 + (i % 18);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(235, 190, 125, 0.08)' : 'rgba(120, 68, 28, 0.06)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 4, 3);
}

function makeQuoinTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 512, (ctx, w, h) => {
    ctx.fillStyle = '#cc8b42';
    ctx.fillRect(0, 0, w, h);
    const rows = 14;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh + 4;
      const bh = rh - 8;
      if (r % 2 === 0) {
        for (const cx of [w * 0.28, w * 0.72]) {
          drawMedallion(ctx, cx - 22, y, 44, bh);
        }
      } else {
        drawMedallion(ctx, w * 0.16, y, w * 0.68, bh);
      }
    }
  });
}

function drawMedallion(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const cut = Math.min(w, h) * 0.22;
  ctx.fillStyle = '#f2e8d5';
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
  ctx.fill();

  const pad = 3.5;
  ctx.fillStyle = '#6b2732';
  ctx.beginPath();
  ctx.moveTo(x + cut + pad * 0.5, y + pad);
  ctx.lineTo(x + w - cut - pad * 0.5, y + pad);
  ctx.lineTo(x + w - pad, y + cut + pad * 0.5);
  ctx.lineTo(x + w - pad, y + h - cut - pad * 0.5);
  ctx.lineTo(x + w - cut - pad * 0.5, y + h - pad);
  ctx.lineTo(x + cut + pad * 0.5, y + h - pad);
  ctx.lineTo(x + pad, y + h - cut - pad * 0.5);
  ctx.lineTo(x + pad, y + cut + pad * 0.5);
  ctx.closePath();
  ctx.fill();
}

function makeInscriptionFriezeTexture(withText: boolean): THREE.CanvasTexture {
  return makeCanvasTex(1024, 96, (ctx, w, h) => {
    // Upper half: cream-and-burgundy scrollwork frieze with corner X-cross panels
    ctx.fillStyle = '#f2e8d5';
    ctx.fillRect(0, 0, w, h * 0.46);
    ctx.fillStyle = '#6b2732';
    ctx.fillRect(0, 0, w, 4);
    ctx.fillRect(0, h * 0.46 - 4, w, 4);
    for (let x = 16; x < w; x += 48) {
      ctx.beginPath();
      ctx.arc(x + 12, h * 0.23, 9, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#6b2732';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 24, h * 0.12);
      ctx.lineTo(x + 42, h * 0.34);
      ctx.moveTo(x + 42, h * 0.12);
      ctx.lineTo(x + 24, h * 0.34);
      ctx.stroke();
    }

    // Corner X-cross panels in upper frieze
    for (const bx of [24, w - 24]) {
      ctx.fillStyle = '#6b2732';
      ctx.fillRect(bx - 22, 2, 44, h * 0.46 - 4);
      ctx.strokeStyle = '#f2e8d5';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(bx - 20, 4, 40, h * 0.46 - 8);
      ctx.beginPath();
      ctx.moveTo(bx - 16, 7);
      ctx.lineTo(bx + 16, h * 0.46 - 7);
      ctx.moveTo(bx + 16, 7);
      ctx.lineTo(bx - 16, h * 0.46 - 7);
      ctx.stroke();
    }

    // Lower half: burgundy band with optional Conservatori inscription
    ctx.fillStyle = '#6b2732';
    ctx.fillRect(0, h * 0.46, w, h * 0.54);
    ctx.strokeStyle = '#f2e8d5';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, h * 0.48, w - 4, h * 0.5 - 2);

    if (withText) {
      ctx.fillStyle = '#f5ebd6';
      ctx.font = '700 26px Georgia, serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText('1927', w * 0.425, h * 0.74);
      ctx.font = '600 24px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('1990   CONSERVATORI   DE   MÚSICA', w * 0.52, h * 0.74);
    }
  });
}

function makeBeltCourseTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#6b2732';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f2e8d5';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 4, w - 4, h - 8);
    for (const bx of [24, w * 0.42, w - 24]) {
      ctx.fillStyle = '#6b2732';
      ctx.fillRect(bx - 20, 4, 40, h - 8);
      ctx.strokeRect(bx - 20, 4, 40, h - 8);
      ctx.beginPath();
      ctx.moveTo(bx - 16, 8);
      ctx.lineTo(bx + 16, h - 8);
      ctx.moveTo(bx + 16, 8);
      ctx.lineTo(bx - 16, h - 8);
      ctx.stroke();
    }
  });
}

function makeSpringingBandTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 32, (ctx, w, h) => {
    ctx.fillStyle = '#f2e8d5';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#6b2732';
    ctx.fillRect(0, 0, w, 4);
    ctx.fillRect(0, h - 4, w, 4);
    ctx.strokeStyle = '#6b2732';
    ctx.lineWidth = 2.5;
    for (let x = 12; x < w; x += 28) {
      ctx.beginPath();
      ctx.arc(x, h * 0.5, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, 4, 1);
}

function makeWindowEsgrafiatTexture(): THREE.CanvasTexture {
  return makeCanvasTex(192, 256, (ctx, w, h) => {
    // Ochre base matching wall, with crisp burgundy & cream esgrafiat border & spandrels
    ctx.fillStyle = '#cc8b42';
    ctx.fillRect(0, 0, w, h);

    // Cream outer frame & burgundy inner frame
    ctx.strokeStyle = '#f2e8d5';
    ctx.lineWidth = 7;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.strokeStyle = '#6b2732';
    ctx.lineWidth = 4;
    ctx.strokeRect(9, 9, w - 18, h - 18);

    // Top lintel & spandrel esgrafiat panel (warm cream scrollwork on burgundy)
    ctx.fillStyle = '#6b2732';
    ctx.fillRect(11, 11, w - 22, 62);
    ctx.strokeStyle = '#f2e8d5';
    ctx.lineWidth = 2;
    for (let y = 18; y <= 66; y += 9) {
      ctx.beginPath();
      ctx.moveTo(15, y);
      ctx.lineTo(w - 15, y);
      ctx.stroke();
    }
    for (let x = 26; x < w - 22; x += 26) {
      ctx.beginPath();
      ctx.arc(x, 38, 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Arch spandrel surround
    ctx.strokeStyle = '#f2e8d5';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.42, w * 0.34, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = '#6b2732';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.42, w * 0.34, Math.PI, 0);
    ctx.stroke();

    // Bottom sill apron
    ctx.fillStyle = '#6b2732';
    ctx.fillRect(10, h - 34, w - 20, 24);
    ctx.strokeStyle = '#f2e8d5';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, h - 32, w - 24, 20);
    for (let x = 28; x < w - 20; x += 28) {
      ctx.beginPath();
      ctx.arc(x, h - 22, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

function makeSlateRoofTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#566978';
    ctx.fillRect(0, 0, w, h);
    const rows = 14;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const off = r % 2 === 0 ? 0 : 16;
      for (let x = -16; x < w + 16; x += 32) {
        const s = Math.sin(r * 7.1 + x * 0.13) * 10;
        ctx.fillStyle = `rgb(${Math.round(88 + s)}, ${Math.round(106 + s)}, ${Math.round(121 + s)})`;
        ctx.fillRect(x + off + 1, y + 1, 30, rh - 2);
      }
      ctx.fillStyle = 'rgba(25, 34, 42, 0.35)';
      ctx.fillRect(0, y + rh - 2, w, 2);
    }
  }, 2, 2);
}

/**
 * Helper to create an arched mesh facing +Z with the arch on +Y.
 * CylinderGeometry axis is Y; rotating X by +PI/2 maps Y -> Z and -Z -> Y.
 * With thetaStart = PI/2, thetaLength = PI, cos(theta) <= 0 so -Z >= 0 (+Y).
 */
function makeArchCylinder(radius: number, depth: number, mat: THREE.Material, segs = 16): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radius, radius, depth, segs, 1, false, Math.PI * 0.5, Math.PI);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI * 0.5;
  return mesh;
}

/**
 * Adds a window bay to a facade at (x, z) with outward normal along rotY.
 */
function addConservatoriWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  type: 'ground' | 'first' | 'second',
  stoneMat: THREE.Material,
  creamMat: THREE.Material,
  glassMat: THREE.Material,
  frameMat: THREE.Material,
  ironMat: THREE.Material,
  esgrafWinMat?: THREE.Material
): void {
  const wg = new THREE.Group();
  wg.position.set(x, y, z);
  wg.rotation.y = rotY;

  if (type === 'second' && esgrafWinMat) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.72, h + 0.9, 0.04), esgrafWinMat);
    panel.position.set(0, 0.08, 0.02);
    wg.add(panel);
  }

  // Subtle sill
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.09, 0.14), stoneMat);
  sill.position.set(0, -h * 0.5 - 0.03, 0.06);
  wg.add(sill);

  if (type === 'second') {
    // Round-arched 2nd floor window
    const r = w * 0.5 - 0.05;
    const rectH = h - r;

    // Cream reveal frame
    const rectReveal = new THREE.Mesh(new THREE.BoxGeometry(w, rectH + 0.06, 0.05), creamMat);
    rectReveal.position.set(0, -r * 0.5, 0.045);
    wg.add(rectReveal);
    const archReveal = makeArchCylinder(w * 0.5, 0.05, creamMat);
    archReveal.position.set(0, rectH * 0.5 - r * 0.5, 0.045);
    wg.add(archReveal);

    // Glass
    const rectGlass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, rectH, 0.05), glassMat);
    rectGlass.position.set(0, -r * 0.5, 0.06);
    wg.add(rectGlass);
    const archGlass = makeArchCylinder(r, 0.05, glassMat);
    archGlass.position.set(0, rectH * 0.5 - r * 0.5, 0.06);
    wg.add(archGlass);

    // Sage-green frame & center mullion
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, h - 0.1, 0.06), frameMat);
    mullion.position.set(0, 0, 0.07);
    wg.add(mullion);
    const transom = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.07, 0.06), frameMat);
    transom.position.set(0, rectH * 0.5 - r * 0.5, 0.07);
    wg.add(transom);
  } else {
    // Recessed rectangular ground or 1st floor window with crisp cream reveal
    const reveal = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.1, 0.06), creamMat);
    reveal.position.set(0, 0, 0.035);
    wg.add(reveal);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, h - 0.08, 0.06), glassMat);
    glass.position.set(0, 0, 0.055);
    wg.add(glass);

    // Sage-green wooden frame & center mullion
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, h - 0.08, 0.07), frameMat);
    mullion.position.set(0, 0, 0.075);
    wg.add(mullion);

    if (type === 'ground') {
      // Wrought-iron security grille
      for (const gx of [-w * 0.3, -w * 0.1, w * 0.1, w * 0.3]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.032, h - 0.08, 0.032), ironMat);
        bar.position.set(gx, 0, 0.095);
        wg.add(bar);
      }
      for (const gy of [-h * 0.28, 0, h * 0.28]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.036, 0.036), ironMat);
        rail.position.set(0, gy, 0.095);
        wg.add(rail);
      }
    }
  }

  parent.add(wg);
}

export function createConservatoriBadalona(): THREE.Group {
  const g = new THREE.Group();
  const W = 24.0; // Pare Claret main facade (+Z / -Z)
  const D = 20.0; // Francesc Layret side facade (+X / -X)

  const wallMat = new THREE.MeshStandardMaterial({ map: makeOchreWallTexture(), roughness: 0.85 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#9e9589', roughness: 0.88 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#b5a895', roughness: 0.8 });
  const burgundyMat = new THREE.MeshStandardMaterial({ color: '#6b2732', roughness: 0.78 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#f2e8d5', roughness: 0.76 });
  const quoinMat = new THREE.MeshStandardMaterial({ map: makeQuoinTexture(), roughness: 0.78 });
  const mainFriezeMat = new THREE.MeshStandardMaterial({ map: makeInscriptionFriezeTexture(true), roughness: 0.78 });
  const sideFriezeMat = new THREE.MeshStandardMaterial({ map: makeInscriptionFriezeTexture(false), roughness: 0.78 });
  const beltMat = new THREE.MeshStandardMaterial({ map: makeBeltCourseTexture(), roughness: 0.78 });
  const springBandMat = new THREE.MeshStandardMaterial({ map: makeSpringingBandTexture(), roughness: 0.78 });
  const esgrafWinMat = new THREE.MeshStandardMaterial({ map: makeWindowEsgrafiatTexture(), roughness: 0.78 });
  const slateMat = new THREE.MeshStandardMaterial({ map: makeSlateRoofTexture(), roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#27434f', roughness: 0.18, metalness: 0.65 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#4d7362', roughness: 0.6 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.75 });
  const marquiseMat = new THREE.MeshStandardMaterial({ color: '#4b6e61', roughness: 0.45, metalness: 0.25 });
  const lanternGlassMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', emissive: '#fef08a', emissiveIntensity: 0.2, roughness: 0.3 });

  // 1. Stone Plinth (zócalo)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 1.25, D + 0.3), plinthMat);
  plinth.position.y = 0.625;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // 2. Main 3-story Ochre Body (y = 1.25 to 14.0)
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, 12.75, D), wallMat);
  body.position.y = 1.25 + 6.375;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // 3. Corner Quoins (ground + 1st floor) & 2nd-floor Stone Pilasters with base/capital
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const quoin = new THREE.Mesh(new THREE.BoxGeometry(0.98, 8.2, 0.98), quoinMat);
      quoin.position.set(sx * (W * 0.5 - 0.43), 5.35, sz * (D * 0.5 - 0.43));
      g.add(quoin);

      const px = sx * (W * 0.5 - 0.38);
      const pz = sz * (D * 0.5 - 0.38);
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.6, 0.9), stoneMat);
      pilaster.position.set(px, 12.0, pz);
      g.add(pilaster);
      const pilBase = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.22, 1.04), stoneMat);
      pilBase.position.set(px, 10.3, pz);
      g.add(pilBase);
      const pilCap = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 1.06), stoneMat);
      pilCap.position.set(px, 13.75, pz);
      g.add(pilCap);
    }
  }

  // 4. Horizontal Belt Courses & Esgrafiat Friezes (wrapping proud of corner quoins)
  const belt1 = new THREE.Mesh(new THREE.BoxGeometry(W + 0.22, 0.48, D + 0.22), beltMat);
  belt1.position.y = 5.3;
  g.add(belt1);
  const belt1Cap = new THREE.Mesh(new THREE.BoxGeometry(W + 0.34, 0.1, D + 0.34), stoneMat);
  belt1Cap.position.y = 5.57;
  g.add(belt1Cap);

  for (const sz of [1, -1]) {
    const fStrip = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.22, 0.82, 0.08),
      sz === 1 ? mainFriezeMat : sideFriezeMat
    );
    fStrip.position.set(0, 9.75, sz * (D * 0.5 + 0.06));
    g.add(fStrip);
  }
  for (const sx of [1, -1]) {
    const sStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, D + 0.22), sideFriezeMat);
    sStrip.position.set(sx * (W * 0.5 + 0.06), 9.75, 0);
    g.add(sStrip);
  }
  const friezeCap = new THREE.Mesh(new THREE.BoxGeometry(W + 0.34, 0.1, D + 0.34), stoneMat);
  friezeCap.position.y = 10.2;
  g.add(friezeCap);

  // Thin horizontal esgrafiat band aligned to 2nd-floor arch springing line
  const springBand = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 0.22, D + 0.06), springBandMat);
  springBand.position.y = 12.52;
  g.add(springBand);

  // 5. Top Cornice & Roof Parapet
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(W + 0.65, 0.4, D + 0.65), stoneMat);
  cornice.position.y = 14.0;
  cornice.castShadow = true;
  g.add(cornice);

  const parapet = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 0.62, D + 0.14), wallMat);
  parapet.position.y = 14.51;
  g.add(parapet);

  const parapetCap = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.12, D + 0.3), stoneMat);
  parapetCap.position.y = 14.88;
  g.add(parapetCap);

  // 6. Window Bays
  const zBaysX = [-9.0, -5.4, -1.8, 1.8, 5.4, 9.0];
  const centerX = -1.8;

  for (const side of [1, -1]) {
    const fz = side * (D * 0.5);
    const rotY = side === 1 ? 0 : Math.PI;
    for (const bx of zBaysX) {
      const isMainEntrance = side === 1 && bx === centerX;
      if (!isMainEntrance) {
        addConservatoriWindow(g, bx, 3.05, fz, 1.25, 2.4, rotY, 'ground', stoneMat, creamMat, glassMat, frameMat, ironMat);
      }
      addConservatoriWindow(g, bx, 7.45, fz, 1.25, 2.85, rotY, 'first', stoneMat, creamMat, glassMat, frameMat, ironMat);
      addConservatoriWindow(g, bx, 11.95, fz, 1.32, 2.45, rotY, 'second', stoneMat, creamMat, glassMat, frameMat, ironMat, esgrafWinMat);
    }
  }

  const xBaysZ = [-7.0, -3.5, 0, 3.5, 7.0];
  for (const sx of [1, -1]) {
    const fx = sx * (W * 0.5);
    const rotY = sx === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (const bz of xBaysZ) {
      addConservatoriWindow(g, fx, 3.05, bz, 1.25, 2.4, rotY, 'ground', stoneMat, creamMat, glassMat, frameMat, ironMat);
      addConservatoriWindow(g, fx, 7.45, bz, 1.25, 2.85, rotY, 'first', stoneMat, creamMat, glassMat, frameMat, ironMat);
      addConservatoriWindow(g, fx, 11.95, bz, 1.32, 2.45, rotY, 'second', stoneMat, creamMat, glassMat, frameMat, ironMat, esgrafWinMat);
    }
  }

  // 7. Main Entrance, Twin-Vaulted Marquise Canopy & Central Pediment (on +Z at x = centerX)
  const frontZ = D * 0.5;

  // Arched entrance door
  const doorVoid = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.6, 0.14), ironMat);
  doorVoid.position.set(centerX, 2.55, frontZ + 0.02);
  g.add(doorVoid);
  const doorArch = makeArchCylinder(0.95, 0.14, ironMat);
  doorArch.position.set(centerX, 3.85, frontZ + 0.02);
  g.add(doorArch);

  // Twin-vaulted green-patina marquise canopy with iron-framed lanterns
  for (const dx of [-0.85, 0.85]) {
    const vault = new THREE.Mesh(
      new THREE.CylinderGeometry(0.88, 0.88, 1.75, 14, 1, false, -Math.PI * 0.5, Math.PI),
      marquiseMat
    );
    vault.rotation.x = Math.PI * 0.5;
    vault.scale.set(1, 1, 0.32);
    vault.position.set(centerX + dx, 4.35, frontZ + 0.88);
    vault.castShadow = true;
    g.add(vault);

    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.55, 1.45), ironMat);
    bracket.position.set(centerX + dx * 1.85, 3.95, frontZ + 0.72);
    g.add(bracket);

    const lanternFrame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.28), ironMat);
    lanternFrame.position.set(centerX + dx * 1.48, 4.78, frontZ + 0.55);
    g.add(lanternFrame);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 4), ironMat);
    lanternCap.rotation.y = Math.PI * 0.25;
    lanternCap.position.set(centerX + dx * 1.48, 5.07, frontZ + 0.55);
    g.add(lanternCap);
    const lanternGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.29), lanternGlassMat);
    lanternGlass.position.set(centerX + dx * 1.48, 4.78, frontZ + 0.55);
    g.add(lanternGlass);
  }
  const marquiseFascia = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.08, 0.08), ironMat);
  marquiseFascia.position.set(centerX, 4.32, frontZ + 1.74);
  g.add(marquiseFascia);

  // Vertical burgundy esgrafiat strips & sill apron around 1st-floor center window
  for (const dx of [-1.25, 1.25]) {
    const vStrip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 0.05), burgundyMat);
    vStrip.position.set(centerX + dx, 7.45, frontZ + 0.025);
    g.add(vStrip);
  }
  const centerSillApron = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.32, 0.05), creamMat);
  centerSillApron.position.set(centerX, 5.82, frontZ + 0.025);
  g.add(centerSillApron);

  // Two stone pilasters flanking 2nd-floor center window
  for (const dx of [-1.45, 1.45]) {
    const cPil = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.65, 0.22), stoneMat);
    cPil.position.set(centerX + dx, 11.95, frontZ + 0.08);
    g.add(cPil);
  }

  // Two angled flagpoles on 2nd-floor center bay
  for (const dx of [0.85, 1.15]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.7, 6), ironMat);
    pole.position.set(centerX + dx, 11.8, frontZ + 0.68);
    pole.rotation.x = Math.PI * 0.28;
    g.add(pole);
  }

  // Central Noucentista Curved Pediment above cornice with stone coping & escut
  const pedBase = new THREE.Mesh(new THREE.BoxGeometry(3.7, 1.1, 0.4), wallMat);
  pedBase.position.set(centerX, 15.25, frontZ - 0.02);
  g.add(pedBase);

  const pedArch = makeArchCylinder(1.2, 0.4, wallMat, 20);
  pedArch.position.set(centerX, 15.8, frontZ - 0.02);
  g.add(pedArch);

  // Stone coping molding along shoulders and arch
  const pedArchCoping = makeArchCylinder(1.32, 0.46, stoneMat, 20);
  pedArchCoping.position.set(centerX, 15.8, frontZ - 0.03);
  g.add(pedArchCoping);
  for (const dx of [-1.45, 1.45]) {
    const shoulderCap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.46), stoneMat);
    shoulderCap.position.set(centerX + dx, 15.82, frontZ - 0.02);
    g.add(shoulderCap);
  }

  const pedPanel = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.85, 0.08), burgundyMat);
  pedPanel.position.set(centerX, 15.25, frontZ + 0.17);
  g.add(pedPanel);

  const pedArchPanel = makeArchCylinder(0.95, 0.08, burgundyMat, 18);
  pedArchPanel.position.set(centerX, 15.68, frontZ + 0.17);
  g.add(pedArchPanel);

  const pedCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16), creamMat);
  pedCrest.rotation.x = Math.PI * 0.5;
  pedCrest.scale.set(0.85, 1, 1.15);
  pedCrest.position.set(centerX, 15.62, frontZ + 0.21);
  g.add(pedCrest);
  const pedCrown = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.14), stoneMat);
  pedCrown.position.set(centerX, 16.16, frontZ + 0.21);
  g.add(pedCrown);

  // 8. Central Roof Cupola / Lantern (aligned behind the pediment at x = centerX, z = 0)
  const cupolaX = centerX;
  const cupolaZ = 0;

  const cBase = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.1, 4.6), wallMat);
  cBase.position.set(cupolaX, 14.75, cupolaZ);
  g.add(cBase);

  // Steeply-pitched 4-sided slate mansard pyramid
  const mansard = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 3.25, 4.1, 4), slateMat);
  mansard.rotation.y = Math.PI * 0.25;
  mansard.position.set(cupolaX, 17.35, cupolaZ);
  mansard.castShadow = true;
  g.add(mansard);

  // 4 corner hip ribs along the mansard pyramid edges
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI * 0.25;
    const ribGroup = new THREE.Group();
    ribGroup.position.set(cupolaX, 17.35, cupolaZ);
    ribGroup.rotation.y = angle;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.45, 0.14), stoneMat);
    rib.position.set(0, 0, 2.28);
    rib.rotation.x = -0.434;
    ribGroup.add(rib);
    g.add(ribGroup);
  }

  // 4 circular oeil-de-boeuf dormer windows tilted to match the mansard slope
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const dg = new THREE.Group();
    dg.position.set(cupolaX + Math.sin(angle) * 1.66, 17.15, cupolaZ + Math.cos(angle) * 1.66);
    dg.rotation.y = angle;

    const tilt = new THREE.Group();
    tilt.rotation.x = -0.42;

    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 16), creamMat);
    hood.rotation.x = Math.PI * 0.5;
    tilt.add(hood);

    const oeilGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.27, 16), glassMat);
    oeilGlass.rotation.x = Math.PI * 0.5;
    tilt.add(oeilGlass);

    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.29), creamMat);
    tilt.add(barH);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.29), creamMat);
    tilt.add(barV);

    dg.add(tilt);
    g.add(dg);
  }

  // Narrow lantern collar & ribbed slate dome (cupulí)
  const collar = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.48, 2.05), creamMat);
  collar.position.set(cupolaX, 19.62, cupolaZ);
  g.add(collar);
  const collarCap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 2.2), stoneMat);
  collarCap.position.set(cupolaX, 19.9, cupolaZ);
  g.add(collarCap);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    slateMat
  );
  dome.scale.set(1, 1.08, 1);
  dome.position.set(cupolaX, 19.92, cupolaZ);
  dome.castShadow = true;
  g.add(dome);

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 8), stoneMat);
  finial.position.set(cupolaX, 21.15, cupolaZ);
  g.add(finial);

  return g;
}
