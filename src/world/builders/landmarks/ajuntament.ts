import * as THREE from 'three';
import { addArchedWindow, makeCanvasTex, makeClockTexture, makeSenyeraTexture } from './LandmarkHelpers';

function makeLimestoneTexture(rx = 3, ry = 3): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e5ded0';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const offset = r % 2 === 0 ? 0 : 32;
      for (let x = -32; x < w + 32; x += 64) {
        const shade = (Math.sin(r * 11.3 + x * 0.19) * 0.5 + 0.5) * 10 - 5;
        ctx.fillStyle =
          shade > 0
            ? `rgba(255,252,244,${(shade / 255).toFixed(3)})`
            : `rgba(110,98,82,${(-shade / 255).toFixed(3)})`;
        ctx.fillRect(x + offset + 1, y + 1, 62, rh - 2);
      }
      ctx.fillStyle = 'rgba(145,132,114,0.22)';
      ctx.fillRect(0, y, w, 1.5);
    }
  }, rx, ry);
}

function makeCasaConsistorialTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#cfc6b4';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#7a6f5d';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#26211b';
    ctx.font = '800 40px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CASA CONSISTORIAL', w / 2, h / 2 + 2);
  });
}

function makeCoatOfArmsTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2 + 8;

    // Laurel wreath
    ctx.strokeStyle = '#4a7c44';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 78, 0.25 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 78, 0.15 * Math.PI, 0.75 * Math.PI, true);
    ctx.stroke();

    // Shield outline
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy - 52);
    ctx.lineTo(cx + 46, cy - 52);
    ctx.lineTo(cx + 46, cy + 8);
    ctx.quadraticCurveTo(cx + 46, cy + 56, cx, cy + 68);
    ctx.quadraticCurveTo(cx - 46, cy + 56, cx - 46, cy + 8);
    ctx.closePath();
    ctx.clip();

    // Left half: Catalan Senyera (gold & red vertical)
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#dc2626';
      ctx.fillRect(cx - 46 + i * 5.2, cy - 52, 5.4, 125);
    }
    // Right half: blue & white waves
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cx, cy - 52, 46, 125);
    ctx.fillStyle = '#1d4ed8';
    for (let row = 0; row < 5; row++) {
      const wy = cy - 42 + row * 24;
      ctx.fillRect(cx, wy, 46, 10);
    }
    ctx.restore();

    ctx.strokeStyle = '#5c4d38';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy - 52);
    ctx.lineTo(cx + 46, cy - 52);
    ctx.lineTo(cx + 46, cy + 8);
    ctx.quadraticCurveTo(cx + 46, cy + 56, cx, cy + 68);
    ctx.quadraticCurveTo(cx - 46, cy + 56, cx - 46, cy + 8);
    ctx.closePath();
    ctx.stroke();

    // Mural crown
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.fillRect(cx - 34, cy - 76, 68, 20);
    ctx.strokeRect(cx - 34, cy - 76, 68, 20);
    for (let t = -2; t <= 2; t++) {
      ctx.fillRect(cx + t * 14 - 4, cy - 86, 8, 10);
      ctx.strokeRect(cx + t * 14 - 4, cy - 86, 8, 10);
    }
  });
}

function makeBadalonaFlagTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 80, (ctx, w, h) => {
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#dc2626';
      ctx.fillRect(0, (i * h) / 9, w * 0.52, h / 9 + 1);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w * 0.5, 0, w * 0.5, h);
    ctx.fillStyle = '#1d4ed8';
    for (let r = 0; r < 4; r++) {
      ctx.fillRect(w * 0.5, r * 20 + 4, w * 0.5, 9);
    }
  });
}

function makeSpainFlagTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 80, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, h * 0.25);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, h * 0.25, w, h * 0.5);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, h * 0.75, w, h * 0.25);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(w * 0.24, h * 0.36, 14, 22);
  });
}

function makeEUFlagTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 80, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(a) * 20, h / 2 + Math.sin(a) * 20, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/**
 * Adds a ground-floor semicircular arcade portal with stone archivolt and radial wrought-iron gate.
 */
function addArcadePortal(
  parent: THREE.Group,
  x: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  stoneMat: THREE.Material,
  voidMat: THREE.Material,
  ironMat: THREE.Material,
  withSunburst = true
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const r = w * 0.5;
  const springY = h - r;

  // Dark recessed interior void (flush with facade plane so it never protrudes)
  const rectVoid = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, springY, 0.06), voidMat);
  rectVoid.position.set(0, springY * 0.5, 0.01);
  g.add(rectVoid);

  const archVoid = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.92, r * 0.92, 0.06, 18, 1, false, 0, Math.PI),
    voidMat
  );
  archVoid.rotation.x = Math.PI * 0.5;
  archVoid.rotation.z = Math.PI * 0.5;
  archVoid.position.set(0, springY, 0.01);
  g.add(archVoid);

  // Stone jambs & moulded archivolt
  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.24, springY, 0.36), stoneMat);
    jamb.position.set(sx * (r + 0.06), springY * 0.5, 0.06);
    g.add(jamb);
  }
  const hoodOuter = new THREE.Mesh(new THREE.TorusGeometry(r + 0.14, 0.14, 8, 20, Math.PI), stoneMat);
  hoodOuter.position.set(0, springY, 0.12);
  g.add(hoodOuter);

  const hoodInner = new THREE.Mesh(new THREE.TorusGeometry(r - 0.02, 0.08, 6, 18, Math.PI), stoneMat);
  hoodInner.position.set(0, springY, 0.08);
  g.add(hoodInner);

  if (withSunburst) {
    // Horizontal transom bar
    const transom = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.08, 0.08), ironMat);
    transom.position.set(0, springY, 0.04);
    g.add(transom);

    // Radial fanlight bars
    for (let i = 1; i < 8; i++) {
      const a = (i / 8) * Math.PI;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.035, r * 0.88, 0.04), ironMat);
      spoke.position.set(Math.cos(a) * r * 0.44, springY + Math.sin(a) * r * 0.44, 0.04);
      spoke.rotation.z = a - Math.PI * 0.5;
      g.add(spoke);
    }

    // Vertical gate bars on side portals
    for (let i = -4; i <= 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, springY, 0.04), ironMat);
      bar.position.set(i * (w * 0.095), springY * 0.5, 0.04);
      g.add(bar);
    }
  }

  parent.add(g);
}

/**
 * Adds a triplet (trifora) of 3 narrow round-arched windows with linked hood mouldings.
 */
function addTrifora(
  parent: THREE.Group,
  cx: number,
  cy: number,
  z: number,
  rotY: number,
  stoneMat: THREE.Material,
  glassMat: THREE.Material,
  ironMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(cx, cy, z);
  g.rotation.y = rotY;

  const spacing = 1.15;
  const sill = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.3), stoneMat);
  sill.position.set(0, -1.08, 0.08);
  g.add(sill);

  for (const dx of [-spacing, 0, spacing]) {
    addArchedWindow(g, dx, 0, 0, 0.88, 2.0, 0, stoneMat, glassMat, ironMat, false);
  }
  parent.add(g);
}

/**
 * Adds a 3-globe ornate cast-iron candelabra lamp on the balcony.
 */
function addCandelabra(parent: THREE.Group, x: number, y: number, z: number, ironMat: THREE.Material, globeMat: THREE.Material) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.08, 2.1, 8), ironMat);
  stem.position.y = 1.05;
  g.add(stem);

  const topGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), globeMat);
  topGlobe.position.y = 2.22;
  g.add(topGlobe);

  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), ironMat);
    arm.position.set(sx * 0.16, 1.92, 0);
    g.add(arm);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), globeMat);
    globe.position.set(sx * 0.3, 2.02, 0);
    g.add(globe);
  }

  parent.add(g);
}

/**
 * 1. Ajuntament de Badalona (Casa de la Vila, 1859–1877, Francesc de Paula del Villar)
 */
export function createAjuntamentBadalona(): THREE.Group {
  const g = new THREE.Group();
  const W = 20.6;
  const D = 18.4;
  const EAVES_Y = 13.2;
  const PEAK_Y = 16.0;

  const limestoneTex = makeLimestoneTexture(3, 3);
  const wallMat = new THREE.MeshStandardMaterial({ map: limestoneTex, roughness: 0.82 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#d8cfc0', roughness: 0.76 });
  const capitalMat = new THREE.MeshStandardMaterial({ color: '#6b6456', roughness: 0.85 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#9c9383', roughness: 0.88 });
  const voidMat = new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1c2633', roughness: 0.18, metalness: 0.65 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1e2126', roughness: 0.45, metalness: 0.75 });
  const zincMat = new THREE.MeshStandardMaterial({ color: '#5d6670', roughness: 0.48, metalness: 0.45 });
  const globeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#fef3c7', emissiveIntensity: 0.35, roughness: 0.25 });
  const clockMat = new THREE.MeshStandardMaterial({ map: makeClockTexture(), emissive: '#fef3c7', emissiveIntensity: 0.08, roughness: 0.35 });
  const plaqueMat = new THREE.MeshStandardMaterial({ map: makeCasaConsistorialTexture(), roughness: 0.75 });
  const shieldMat = new THREE.MeshStandardMaterial({ map: makeCoatOfArmsTexture(), transparent: true, roughness: 0.6 });

  // Low stone curb plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.35, D + 0.3), plinthMat);
  plinth.position.y = 0.175;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Main rectangular building block up to eaves
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, EAVES_Y - 0.35, D), wallMat);
  body.position.y = 0.35 + (EAVES_Y - 0.35) * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Triangular front pediment + full-depth gabled roof mass
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-W * 0.5, EAVES_Y);
  gableShape.lineTo(0, PEAK_Y);
  gableShape.lineTo(W * 0.5, EAVES_Y);
  gableShape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D, bevelEnabled: false });
  gableGeo.translate(0, 0, -D * 0.5);
  const gableMesh = new THREE.Mesh(gableGeo, wallMat);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  g.add(gableMesh);

  // Raking pediment cornices (front & rear) + dentil blocks
  const halfW = W * 0.5 + 0.35;
  const slopeRise = PEAK_Y - EAVES_Y;
  const slopeLen = Math.hypot(halfW, slopeRise);
  const slopeAngle = Math.atan2(slopeRise, halfW);

  for (const sz of [-1, 1]) {
    const fz = sz * (D * 0.5 + 0.18);
    for (const sx of [-1, 1]) {
      const rake = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.34, 0.65), stoneMat);
      rake.position.set(sx * halfW * 0.5, EAVES_Y + slopeRise * 0.5 + 0.12, fz);
      rake.rotation.z = -sx * slopeAngle;
      g.add(rake);
    }
    // Dentils under the front & rear pediment rakes
    const numDentils = 26;
    for (let i = 0; i <= numDentils; i++) {
      const t = i / numDentils;
      const dx = -W * 0.48 + t * (W * 0.96);
      const dy = PEAK_Y - (Math.abs(dx) / (W * 0.5)) * slopeRise - 0.18;
      const dentil = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.32), stoneMat);
      dentil.position.set(dx, dy, fz - sz * 0.05);
      g.add(dentil);
    }
  }

  // Side eaves cornices & dentils
  for (const sx of [-1, 1]) {
    const fx = sx * (W * 0.5 + 0.22);
    const eave = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, D + 0.6), stoneMat);
    eave.position.set(fx, EAVES_Y + 0.1, 0);
    g.add(eave);
    for (let z = -D * 0.46; z <= D * 0.46; z += 0.72) {
      const dentil = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.22), stoneMat);
      dentil.position.set(fx - sx * 0.06, EAVES_Y - 0.2, z);
      g.add(dentil);
    }
  }

  // Horizontal stringcourses (ground-floor impost full wrap; 1st-floor band split on front to frame central arch)
  const band1 = new THREE.Mesh(new THREE.BoxGeometry(W + 0.45, 0.26, D + 0.45), stoneMat);
  band1.position.y = 4.65;
  g.add(band1);

  for (const sx of [-1, 1]) {
    const frontSeg = new THREE.Mesh(new THREE.BoxGeometry(8.3, 0.26, 0.35), stoneMat);
    frontSeg.position.set(sx * (W * 0.5 - 4.05), 8.95, D * 0.5 + 0.05);
    g.add(frontSeg);
    const sideSeg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.26, D + 0.45), stoneMat);
    sideSeg.position.set(sx * (W * 0.5 + 0.05), 8.95, 0);
    g.add(sideSeg);
  }
  const rearBand2 = new THREE.Mesh(new THREE.BoxGeometry(W + 0.45, 0.26, 0.35), stoneMat);
  rearBand2.position.set(0, 8.95, -D * 0.5 - 0.05);
  g.add(rearBand2);

  // Corner engaged cylindrical columns with banded rustication & Corinthian capitals + rounded cornice drums
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (W * 0.5 - 0.12);
      const cz = sz * (D * 0.5 - 0.12);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 11.4, 16), stoneMat);
      col.position.set(cx, 6.0, cz);
      col.castShadow = true;
      g.add(col);

      // Horizontal rustication rings along the shaft
      for (let ry = 1.1; ry <= 11.2; ry += 0.85) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 16), plinthMat);
        ring.position.set(cx, ry, cz);
        g.add(ring);
      }

      // Ornate Corinthian capital + volutes + rounded cornice drum
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.46, 1.05, 12), capitalMat);
      cap.position.set(cx, 12.2, cz);
      g.add(cap);
      for (const vx of [-0.45, 0.45]) {
        for (const vz of [-0.45, 0.45]) {
          const volute = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), capitalMat);
          volute.position.set(cx + vx, 12.55, cz + vz);
          g.add(volute);
        }
      }
      const abacus = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 0.34, 16), stoneMat);
      abacus.position.set(cx, 12.92, cz);
      g.add(abacus);
      const drumCornice = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.78, 0.36, 16), stoneMat);
      drumCornice.position.set(cx, 13.3, cz);
      g.add(drumCornice);
    }
  }

  // Stepped parapet behind the front pediment + side roof railings
  const parapetZ = D * 0.5 - 1.1;
  const steps: [number, number, number][] = [
    [W - 1.2, 1.2, 14.5],
    [11.4, 1.0, 15.6],
    [5.2, 0.9, 16.4],
  ];
  for (const [sw, sh, sy] of steps) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.38), stoneMat);
    p.position.set(0, sy, parapetZ);
    g.add(p);
  }
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 0.06), ironMat);
    rail.position.set(sx * 7.6, 15.75, parapetZ);
    g.add(rail);
    for (const rx of [-1.4, 0, 1.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.05), ironMat);
      post.position.set(sx * 7.6 + rx, 15.4, parapetZ);
      g.add(post);
    }
  }

  // --- FRONT FACADE (+Z) ---
  const fz = D * 0.5;

  // Ground floor: 3 grand semicircular arcade portals
  addArcadePortal(g, -6.2, fz, 3.3, 4.1, 0, stoneMat, voidMat, ironMat, true);
  addArcadePortal(g, 0, fz, 3.6, 4.35, 0, stoneMat, voidMat, ironMat, false);
  addArcadePortal(g, 6.2, fz, 3.3, 4.1, 0, stoneMat, voidMat, ironMat, true);

  // First floor (Piano Nobile): grand central portal + double archivolt + transom + flanking arched windows
  addArchedWindow(g, 0, 7.6, fz, 3.2, 5.2, 0, stoneMat, glassMat, ironMat, false);
  const centralOuterHood = new THREE.Mesh(new THREE.TorusGeometry(1.76, 0.13, 8, 22, Math.PI), stoneMat);
  centralOuterHood.position.set(0, 8.6, fz + 0.14);
  g.add(centralOuterHood);
  const centralTransom = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.12, 0.14), ironMat);
  centralTransom.position.set(0, 8.55, fz + 0.08);
  g.add(centralTransom);
  addArchedWindow(g, -6.2, 6.85, fz, 1.85, 3.3, 0, stoneMat, glassMat, ironMat, false);
  addArchedWindow(g, 6.2, 6.85, fz, 1.85, 3.3, 0, stoneMat, glassMat, ironMat, false);

  // Flush Juliet railings on flanking 1st floor windows
  for (const jx of [-6.2, 6.2]) {
    const jRail = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.06), ironMat);
    jRail.position.set(jx, 6.1, fz + 0.08);
    g.add(jRail);
    for (let i = -3; i <= 3; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.85, 0.04), ironMat);
      p.position.set(jx + i * 0.25, 5.68, fz + 0.08);
      g.add(p);
    }
  }

  // Projecting central balcony on 4 carved stone corbels + iron railing + 2 candelabra
  const balcY = 5.0;
  const balcW = 5.8;
  const balcD = 1.25;
  const balcSlab = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.26, balcD), stoneMat);
  balcSlab.position.set(0, balcY, fz + balcD * 0.5);
  balcSlab.castShadow = true;
  g.add(balcSlab);

  for (const cx of [-2.3, -0.8, 0.8, 2.3]) {
    const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.52, 0.95), stoneMat);
    corbel.position.set(cx, balcY - 0.36, fz + 0.45);
    g.add(corbel);
  }
  const bFrontRail = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.07, 0.07), ironMat);
  bFrontRail.position.set(0, balcY + 1.02, fz + balcD - 0.06);
  g.add(bFrontRail);
  for (let i = -12; i <= 12; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.95, 0.04), ironMat);
    post.position.set(i * (balcW / 25), balcY + 0.55, fz + balcD - 0.06);
    g.add(post);
  }
  for (const sx of [-1, 1]) {
    const bSideRail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, balcD), ironMat);
    bSideRail.position.set(sx * (balcW * 0.5 - 0.04), balcY + 1.02, fz + balcD * 0.5);
    g.add(bSideRail);
    addCandelabra(g, sx * (balcW * 0.5 - 0.25), balcY + 0.13, fz + balcD - 0.2, ironMat, globeMat);
  }

  // Second floor: flanking triforas + central CASA CONSISTORIAL plaque
  addTrifora(g, -6.2, 10.9, fz, 0, stoneMat, glassMat, ironMat);
  addTrifora(g, 6.2, 10.9, fz, 0, stoneMat, glassMat, ironMat);

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.75, 0.18), plaqueMat);
  plaque.position.set(0, 11.45, fz + 0.09);
  g.add(plaque);

  // Pediment tympanum: Badalona Coat of Arms, Clock, and 2 small attic windows
  const shield = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), shieldMat);
  shield.position.set(0, 12.95, fz + 0.08);
  g.add(shield);

  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.055, 8, 24), ironMat);
  clockRim.position.set(0, 14.45, fz + 0.1);
  g.add(clockRim);
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.52, 24), clockMat);
  dial.position.set(0, 14.45, fz + 0.11);
  g.add(dial);

  for (const ax of [-6.2, 6.2]) {
    addArchedWindow(g, ax, 13.45, fz, 0.85, 1.15, 0, stoneMat, glassMat, ironMat, false);
  }

  // --- REAR FACADE (-Z) ---
  const rz = -D * 0.5;
  for (const bx of [-6.2, 0, 6.2]) {
    addArchedWindow(g, bx, 2.5, rz, 1.8, 3.2, Math.PI, stoneMat, glassMat, ironMat, false);
    addArchedWindow(g, bx, 6.85, rz, 1.8, 3.2, Math.PI, stoneMat, glassMat, ironMat, false);
    addArchedWindow(g, bx, 10.9, rz, 1.7, 2.7, Math.PI, stoneMat, glassMat, ironMat, false);
  }

  // --- SIDE FACADES (±X) ---
  for (const sx of [1, -1]) {
    const fx = sx * (W * 0.5);
    const rotY = sx === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;

    // Ground floor: return arch near front + 3 arched windows
    addArcadePortal(g, fx, 5.8, 3.1, 4.0, rotY, stoneMat, voidMat, ironMat, false);
    for (const wz of [1.4, -2.4, -6.2]) {
      addArchedWindow(g, fx, 2.45, wz, 1.45, 2.7, rotY, stoneMat, glassMat, ironMat, false);
    }

    // First floor: 5 arched windows
    for (const wz of [6.0, 3.0, 0, -3.0, -6.0]) {
      addArchedWindow(g, fx, 6.85, wz, 1.55, 3.0, rotY, stoneMat, glassMat, ironMat, false);
    }

    // Second floor: trifora near front + 3 arched windows
    addTrifora(g, fx, 10.9, 5.0, rotY, stoneMat, glassMat, ironMat);
    for (const wz of [0.2, -3.0, -6.2]) {
      addArchedWindow(g, fx, 10.9, wz, 1.4, 2.4, rotY, stoneMat, glassMat, ironMat, false);
    }
  }

  // --- 2003 ZINC & GLASS REMUNTA (set back behind pediment) ---
  const remunta = new THREE.Mesh(new THREE.BoxGeometry(W - 5.2, 2.6, D - 7.0), zincMat);
  remunta.position.set(0, 14.9, -2.2);
  remunta.castShadow = true;
  g.add(remunta);
  const remWin = new THREE.Mesh(new THREE.BoxGeometry(W - 5.6, 1.4, D - 6.8), glassMat);
  remWin.position.set(0, 15.0, -2.2);
  g.add(remWin);

  // --- 4 ROOFTOP FLAGPOLES (Badalona, Spain, Catalunya, EU) ---
  const flagTextures = [
    makeBadalonaFlagTexture(),
    makeSpainFlagTexture(),
    makeSenyeraTexture(),
    makeEUFlagTexture(),
  ];
  const poleXs = [-2.25, -0.75, 0.75, 2.25];
  for (let i = 0; i < 4; i++) {
    const px = poleXs[i];
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 4.4, 8), new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.6, roughness: 0.3 }));
    pole.position.set(px, 18.6, parapetZ);
    g.add(pole);

    const fMat = new THREE.MeshStandardMaterial({ map: flagTextures[i], roughness: 0.65, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.75, 0.03), fMat);
    flag.position.set(px + 0.58, 20.3, parapetZ);
    g.add(flag);
  }

  return g;
}
