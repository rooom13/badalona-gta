import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

const ARC_CX = -0.5;
const ARC_CZ = -16.5;
const OUTER_R = 21.2;
const INNER_R = 19.6;
const THETA_MIN = -0.76;
const THETA_MAX = 0.76;

function arcPoint(r: number, theta: number): [number, number] {
  return [ARC_CX + r * Math.sin(theta), ARC_CZ + r * Math.cos(theta)];
}

/** Build a 2D sector/wedge shape in (x, -z) for ExtrudeGeometry rotated -PI/2 on X. */
function makeWedgeShape(r: number, thetaMin: number, thetaMax: number, segments = 28): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(ARC_CX, -ARC_CZ);
  for (let i = 0; i <= segments; i++) {
    const t = thetaMin + (i / segments) * (thetaMax - thetaMin);
    const [x, z] = arcPoint(r, t);
    s.lineTo(x, -z);
  }
  s.closePath();
  return s;
}

/** Build a curved wall/ring-sector shell between rInner and rOuter. */
function makeArcBandShape(
  rInner: number,
  rOuter: number,
  thetaMin: number,
  thetaMax: number,
  segments = 28
): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const t = thetaMin + (i / segments) * (thetaMax - thetaMin);
    const [x, z] = arcPoint(rOuter, t);
    if (i === 0) s.moveTo(x, -z);
    else s.lineTo(x, -z);
  }
  for (let i = segments; i >= 0; i--) {
    const t = thetaMin + (i / segments) * (thetaMax - thetaMin);
    const [x, z] = arcPoint(rInner, t);
    s.lineTo(x, -z);
  }
  s.closePath();
  return s;
}

function extrudeVertical(shape: THREE.Shape, y0: number, height: number): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 24,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y0, 0);
  return geo;
}

function makeLimestonePanelTex(): THREE.CanvasTexture {
  const tex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e4dfd4';
    ctx.fillRect(0, 0, w, h);
    const cols = 4;
    const rows = 4;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        const y = r * rh;
        const delta = Math.sin(r * 11.3 + c * 7.7) * 5;
        const v = Math.round(229 + delta);
        ctx.fillStyle = `rgb(${v}, ${v - 4}, ${v - 12})`;
        ctx.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 3);
      }
    }
    ctx.fillStyle = '#9e978b';
    for (let r = 0; r <= rows; r++) {
      ctx.fillRect(0, Math.min(h - 2, r * rh), w, 2);
    }
    for (let c = 0; c <= cols; c++) {
      ctx.fillRect(Math.min(w - 2, c * cw), 0, 2, h);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.24, 0.31);
  return tex;
}

function makeLoggiaGlassTex(): THREE.CanvasTexture {
  const tex = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#c6dff2');
    grad.addColorStop(0.55, '#8fb8d9');
    grad.addColorStop(1, '#5d83a3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Sky/cloud reflection bands
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.fillRect(14, 18, 56, 94);
    ctx.fillRect(126, 14, 48, 108);
    ctx.fillRect(194, 34, 44, 74);

    // Crisp aluminum mullion grid (4 cols x 3 rows)
    ctx.fillStyle = '#5c6670';
    for (let c = 0; c <= 4; c++) {
      const x = Math.round((c / 4) * (w - 5));
      ctx.fillRect(x, 0, 5, h);
    }
    for (let r = 0; r <= 3; r++) {
      const y = Math.round((r / 3) * (h - 5));
      ctx.fillRect(0, y, w, 5);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.32, 0.26);
  return tex;
}

function makeGroundGlassTex(): THREE.CanvasTexture {
  const tex = makeCanvasTex(256, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#3a4957');
    grad.addColorStop(0.5, '#26323d');
    grad.addColorStop(1, '#1a2229');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Interior warm lobby glow
    ctx.fillStyle = 'rgba(225, 208, 175, 0.22)';
    ctx.fillRect(12, 16, w - 24, h - 24);

    // Vertical mullions
    ctx.fillStyle = '#14191e';
    for (let c = 0; c <= 8; c++) {
      const x = Math.round((c / 8) * (w - 4));
      ctx.fillRect(x, 0, 4, h);
    }
    ctx.fillRect(0, 0, w, 4);
    ctx.fillRect(0, Math.round(h * 0.28), w, 3);
    ctx.fillRect(0, h - 4, w, 4);
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.18, 0.21);
  return tex;
}

function makeCanopySignTex(label = 'MUSEU DE BADALONA'): THREE.CanvasTexture {
  return makeCanvasTex(512, 64, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#9b9387');
    grad.addColorStop(0.5, '#8a8276');
    grad.addColorStop(1, '#736c61');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, h - 4, w, 4);

    ctx.font = 'bold 28px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Subtle 3D letter shadow
    ctx.fillStyle = '#0e2842';
    ctx.fillText(label, w / 2 + 1.5, h / 2 + 2);
    ctx.fillStyle = '#1e5b94';
    ctx.fillText(label, w / 2, h / 2);
  });
}

function makePosterTex(variant: 'dark' | 'collage'): THREE.CanvasTexture {
  return makeCanvasTex(256, 128, (ctx, w, h) => {
    if (variant === 'dark') {
      ctx.fillStyle = '#1b1815';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#6d5439';
      ctx.fillRect(10, 12, w * 0.52, h - 24);
      ctx.fillStyle = '#a8865c';
      ctx.fillRect(22, 34, w * 0.32, h - 54);
      ctx.fillStyle = '#e8dfd1';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('BAETULO', w * 0.6, 46);
      ctx.fillStyle = '#c5b7a1';
      ctx.font = '11px sans-serif';
      ctx.fillText('TERMES ROMANES', w * 0.6, 66);
    } else {
      ctx.fillStyle = '#257bb8';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#eef3f7';
      ctx.fillRect(12, 10, w - 24, h - 24);
      ctx.fillStyle = '#474c52';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(20 + i * 56, 18, 48, h - 46);
      }
      ctx.fillStyle = '#c42b2b';
      ctx.beginPath();
      ctx.arc(w - 38, h - 28, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function createMuseuBadalona(): THREE.Group {
  const g = new THREE.Group();

  const limestoneMat = new THREE.MeshStandardMaterial({
    map: makeLimestonePanelTex(),
    roughness: 0.78,
    metalness: 0.03,
  });
  const trimStoneMat = new THREE.MeshStandardMaterial({
    color: '#dcd6ca',
    roughness: 0.72,
    metalness: 0.04,
  });
  const darkSlitMat = new THREE.MeshStandardMaterial({
    color: '#1b2229',
    roughness: 0.25,
    metalness: 0.65,
  });
  const slitFrameMat = new THREE.MeshStandardMaterial({
    color: '#3c4045',
    roughness: 0.55,
    metalness: 0.5,
  });
  const loggiaGlassMat = new THREE.MeshStandardMaterial({
    map: makeLoggiaGlassTex(),
    roughness: 0.2,
    metalness: 0.55,
  });
  const groundGlassMat = new THREE.MeshStandardMaterial({
    map: makeGroundGlassTex(),
    roughness: 0.22,
    metalness: 0.5,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#888074',
    roughness: 0.42,
    metalness: 0.55,
  });
  const canopySignMat = new THREE.MeshStandardMaterial({
    map: makeCanopySignTex(),
    roughness: 0.42,
    metalness: 0.45,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#5a5f64',
    roughness: 0.38,
    metalness: 0.75,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#8c8880',
    roughness: 0.88,
  });
  const planterMat = new THREE.MeshStandardMaterial({
    color: '#2d3136',
    roughness: 0.8,
  });
  const shrubMat = new THREE.MeshStandardMaterial({
    color: '#355c32',
    roughness: 0.9,
  });

  // 1. Ground floor recessed glazed wedge (y = 0 .. 4.7)
  const groundCore = new THREE.Mesh(
    extrudeVertical(makeWedgeShape(INNER_R, THETA_MIN, THETA_MAX, 24), 0, 4.7),
    groundGlassMat
  );
  groundCore.castShadow = true;
  groundCore.receiveShadow = true;
  g.add(groundCore);

  // Side solid piers flanking the ground floor at the two ends
  for (const [t0, t1] of [
    [THETA_MIN, THETA_MIN + 0.08],
    [THETA_MAX - 0.14, THETA_MAX],
  ]) {
    const pier = new THREE.Mesh(
      extrudeVertical(makeArcBandShape(INNER_R - 0.2, OUTER_R, t0, t1, 4), 0, 4.7),
      limestoneMat
    );
    pier.castShadow = true;
    pier.receiveShadow = true;
    g.add(pier);
  }

  // 2. Main 4-story curved limestone block (y = 4.7 .. 17.6)
  const mainBody = new THREE.Mesh(
    extrudeVertical(makeWedgeShape(OUTER_R, THETA_MIN, THETA_MAX, 32), 4.7, 12.9),
    limestoneMat
  );
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  g.add(mainBody);

  // 3. Top floor glazed loggia (y = 17.6 .. 21.5)
  // Recessed glazed core
  const topGlazedCore = new THREE.Mesh(
    extrudeVertical(makeWedgeShape(INNER_R + 0.25, THETA_MIN + 0.05, THETA_MAX - 0.1, 28), 17.6, 3.85),
    loggiaGlassMat
  );
  topGlazedCore.castShadow = true;
  g.add(topGlazedCore);

  // Solid stone side corner piers at top floor (narrower on left, wider on right as in photo)
  for (const [t0, t1] of [
    [THETA_MIN, THETA_MIN + 0.06],
    [THETA_MAX - 0.12, THETA_MAX],
  ]) {
    const topPier = new THREE.Mesh(
      extrudeVertical(makeWedgeShape(OUTER_R, t0, t1, 4), 17.6, 4.1),
      limestoneMat
    );
    topPier.castShadow = true;
    topPier.receiveShadow = true;
    g.add(topPier);
  }

  // Vertical stone fins (pilasters) dividing the top glazed loggia into 7 bays
  const finAngles = [-0.58, -0.4, -0.21, -0.02, 0.17, 0.36, 0.54];
  for (const theta of finAngles) {
    const [fx, fz] = arcPoint(OUTER_R - 0.65, theta);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.48, 3.9, 1.35), trimStoneMat);
    fin.position.set(fx, 19.55, fz);
    fin.rotation.y = theta;
    fin.castShadow = true;
    fin.receiveShadow = true;
    g.add(fin);
  }

  // Curved top parapet / cornice ring (y = 21.4 .. 22.05)
  const parapet = new THREE.Mesh(
    extrudeVertical(makeArcBandShape(INNER_R + 0.1, OUTER_R + 0.06, THETA_MIN, THETA_MAX, 32), 21.4, 0.65),
    trimStoneMat
  );
  parapet.castShadow = true;
  parapet.receiveShadow = true;
  g.add(parapet);

  // Flat roof slab + rooftop HVAC/skylight units
  const roofSlab = new THREE.Mesh(
    extrudeVertical(makeWedgeShape(INNER_R + 0.15, THETA_MIN, THETA_MAX, 24), 21.45, 0.25),
    roofMat
  );
  roofSlab.receiveShadow = true;
  g.add(roofSlab);

  const hvac = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 3.0), trimStoneMat);
  hvac.position.set(-0.5, 22.25, -8.5);
  hvac.castShadow = true;
  g.add(hvac);

  // 4. Paired horizontal slit windows across 4 middle floors (7 bays x 4 floors)
  // 5 central bays + 1 left + 1 right
  const bayAngles = [-0.67, -0.46, -0.28, -0.095, 0.095, 0.28, 0.46, 0.67];
  // Wait: ref1.jpg shows 7 bays total (1 left pier, 5 central curved, 1 right pier).
  // Let's use 7 evenly spaced bays matching the loggia rhythm:
  const sevenBays = [-0.66, -0.44, -0.22, 0.0, 0.22, 0.44, 0.66];
  const floorBaseYs = [5.95, 9.15, 12.35, 15.55];

  for (const fy of floorBaseYs) {
    for (let b = 0; b < sevenBays.length; b++) {
      const theta = sevenBays[b];
      const [wx, wz] = arcPoint(OUTER_R + 0.03, theta);
      const slitW = b === 0 || b === 6 ? 1.55 : 2.05;

      // Upper slit + lower slit
      for (const dy of [-0.28, 0.28]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(slitW + 0.12, 0.4, 0.12), slitFrameMat);
        frame.position.set(wx, fy + dy, wz);
        frame.rotation.y = theta;
        g.add(frame);

        const glass = new THREE.Mesh(new THREE.BoxGeometry(slitW, 0.3, 0.15), darkSlitMat);
        glass.position.set(wx, fy + dy, wz);
        glass.rotation.y = theta;
        g.add(glass);
      }
    }
  }

  // Extra top-right pier slit pair (visible on far right pier in ref1.jpg)
  {
    const theta = 0.66;
    const [wx, wz] = arcPoint(OUTER_R + 0.03, theta);
    for (const dy of [-0.28, 0.28]) {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.3, 0.15), darkSlitMat);
      glass.position.set(wx, 19.6 + dy, wz);
      glass.rotation.y = theta;
      g.add(glass);
    }
  }

  // 5. Cantilevered 2-segment faceted brushed-bronze marquee/canopy at ground entrance
  {
    const [cL0x, cL0z] = arcPoint(OUTER_R + 0.25, -0.68);
    const [cAx, cAz] = arcPoint(OUTER_R + 3.1, -0.22); // protruding apex over column
    const [cR0x, cR0z] = arcPoint(OUTER_R + 0.25, 0.64);
    const [cBLx, cBLz] = arcPoint(INNER_R - 0.2, -0.22);

    const canopyShape = new THREE.Shape();
    canopyShape.moveTo(cL0x, -cL0z);
    canopyShape.lineTo(cAx, -cAz);
    canopyShape.lineTo(cR0x, -cR0z);
    canopyShape.lineTo(cBLx, -cBLz);
    canopyShape.closePath();

    const canopy = new THREE.Mesh(extrudeVertical(canopyShape, 3.72, 0.95), canopyMat);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    g.add(canopy);

    // Canopy sign panels ("MUSEU DE BADALONA") flush along the two angled fascia edges
    const leftEdgeDx = cAx - cL0x;
    const leftEdgeDz = cAz - cL0z;
    const leftLen = Math.hypot(leftEdgeDx, leftEdgeDz);
    const leftMidX = (cL0x + cAx) / 2;
    const leftMidZ = (cL0z + cAz) / 2;
    const leftRot = -Math.atan2(leftEdgeDz, leftEdgeDx);
    const leftSign = new THREE.Mesh(new THREE.BoxGeometry(leftLen * 0.72, 0.82, 0.1), canopySignMat);
    leftSign.position.set(leftMidX + Math.sin(leftRot) * 0.08, 4.18, leftMidZ + Math.cos(leftRot) * 0.08);
    leftSign.rotation.y = leftRot;
    g.add(leftSign);

    const rightEdgeDx = cR0x - cAx;
    const rightEdgeDz = cR0z - cAz;
    const rightLen = Math.hypot(rightEdgeDx, rightEdgeDz);
    const rightMidX = (cAx + cR0x) / 2;
    const rightMidZ = (cAz + cR0z) / 2;
    const rightRot = -Math.atan2(rightEdgeDz, rightEdgeDx);
    const rightSign = new THREE.Mesh(new THREE.BoxGeometry(rightLen * 0.72, 0.82, 0.1), canopySignMat);
    rightSign.position.set(rightMidX + Math.sin(rightRot) * 0.08, 4.18, rightMidZ + Math.cos(rightRot) * 0.08);
    rightSign.rotation.y = rightRot;
    g.add(rightSign);

    // Slender steel support column directly under the canopy apex
    const [px, pz] = arcPoint(OUTER_R + 2.35, -0.22);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.76, 10), steelMat);
    col.position.set(px, 1.88, pz);
    col.castShadow = true;
    g.add(col);
  }

  // Central double glass entrance doors with stainless push-bars
  {
    const [dx, dz] = arcPoint(INNER_R + 0.06, -0.04);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.65, 0.12), steelMat);
    doorFrame.position.set(dx, 1.325, dz);
    doorFrame.rotation.y = -0.04;
    g.add(doorFrame);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.45, 0.14), loggiaGlassMat);
    doorGlass.position.set(dx, 1.3, dz);
    doorGlass.rotation.y = -0.04;
    g.add(doorGlass);
  }

  // 6. Exhibition posters & planters under the canopy
  const darkPosterMat = new THREE.MeshStandardMaterial({
    map: makePosterTex('dark'),
    roughness: 0.45,
  });
  const collagePosterMat = new THREE.MeshStandardMaterial({
    map: makePosterTex('collage'),
    roughness: 0.45,
  });

  {
    const [lx, lz] = arcPoint(INNER_R + 0.12, -0.34);
    const pLeft = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.1, 0.12), darkPosterMat);
    pLeft.position.set(lx, 1.75, lz);
    pLeft.rotation.y = -0.34;
    g.add(pLeft);

    const [rx, rz] = arcPoint(INNER_R + 0.12, 0.26);
    const pRight = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.1, 0.12), collagePosterMat);
    pRight.position.set(rx, 1.75, rz);
    pRight.rotation.y = 0.26;
    g.add(pRight);
  }

  // Planter pots with shrubs flanking the glass entrance doors
  for (const pt of [-0.14, 0.11]) {
    const [px, pz] = arcPoint(INNER_R + 0.65, pt);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.38, 0.65, 10), planterMat);
    pot.position.set(px, 0.325, pz);
    pot.castShadow = true;
    g.add(pot);

    const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), shrubMat);
    shrub.position.set(px, 0.95, pz);
    shrub.castShadow = true;
    g.add(shrub);
  }

  return g;
}
