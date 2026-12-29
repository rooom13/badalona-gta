import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

function makeStuccoTexture(baseHex: string, variation = 10, rx = 4, ry = 2, rusticated = false): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = ((i * 73) % 251) * (w / 251);
      const y = ((i * 137) % 251) * (h / 251);
      const s = 4 + (i % 14);
      const light = i % 2 === 0;
      ctx.fillStyle = light
        ? `rgba(255,248,220,${(variation / 500).toFixed(3)})`
        : `rgba(90,70,35,${(variation / 600).toFixed(3)})`;
      ctx.fillRect(x, y, s, s * 0.6);
    }
    if (rusticated) {
      // Subtle horizontal ashlar/stucco joints on the basement plinth
      for (let y = 32; y < h; y += 64) {
        ctx.fillStyle = 'rgba(70,55,25,0.16)';
        ctx.fillRect(0, y, w, 3);
        ctx.fillStyle = 'rgba(255,248,225,0.14)';
        ctx.fillRect(0, y + 3, w, 2);
      }
    }
  }, rx, ry);
}

function makeBlindTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2a6444';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) {
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(0, y, w, 1.5);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(0, y + 4, w, 2);
    }
  });
}

function makeSgraffitoFriezeTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#d9c17e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ebe2c7';
    ctx.lineWidth = 4;
    // Top & bottom border lines
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(w, 8);
    ctx.moveTo(0, h - 8);
    ctx.lineTo(w, h - 8);
    ctx.stroke();

    // Repeating geometric Noucentista meander / square-wave motif
    const step = 32;
    ctx.beginPath();
    for (let x = 0; x < w; x += step) {
      ctx.rect(x + 6, 16, step - 12, h - 32);
    }
    ctx.stroke();
  }, 16, 1);
}

function makeRoofTileTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9e533c';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, y + 13, w, 3);
      ctx.fillStyle = 'rgba(255,210,175,0.08)';
      ctx.fillRect(0, y, w, 2);
    }
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = 'rgba(0,0,0,0.1)';
      ctx.fillRect(x, 0, 2, h);
    }
  }, 10, 4);
}

function makePedimentSgraffitoTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#eae0c4';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b8a370';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.96, w * 0.44, Math.PI * 1.03, Math.PI * 1.97);
    ctx.stroke();

    // Central oval medallion
    ctx.fillStyle = '#f2ead4';
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.54, 44, 58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.54, 30, 42, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Flanking triangular/curved scrollwork
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + dir * 64, h * 0.66);
      ctx.quadraticCurveTo(w / 2 + dir * 130, h * 0.30, w / 2 + dir * 190, h * 0.72);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2 + dir * 132, h * 0.63, 24, 0, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2 + dir * 92, h * 0.48, 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Bottom inscription band
    ctx.fillStyle = '#d9c17e';
    ctx.fillRect(w * 0.08, h * 0.79, w * 0.84, h * 0.19);
    ctx.strokeStyle = '#9c8653';
    ctx.strokeRect(w * 0.08, h * 0.79, w * 0.84, h * 0.19);
    ctx.fillStyle = '#6f5c34';
    ctx.font = '700 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('ESCUELAS NACIONALES', w / 2, h * 0.92);
  });
}

function makeEndGableSgraffitoTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#efe7cf';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#a8925e';
    ctx.lineWidth = 6;

    // Central oval medallion at top
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.34, 34, 46, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Vertical drop garland
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.54);
    ctx.lineTo(w / 2, h * 0.85);
    ctx.stroke();

    // Symmetrical scrollwork filling the curved shoulders
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + dir * 48, h * 0.32);
      ctx.quadraticCurveTo(w / 2 + dir * 130, h * 0.18, w / 2 + dir * 210, h * 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2 + dir * 115, h * 0.44, 24, 0, Math.PI * 1.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2 + dir * 170, h * 0.58, 18, 0, Math.PI * 1.5);
      ctx.stroke();
    }
  });
}

function makeDoorPlaqueTexture(label: string): THREE.CanvasTexture {
  return makeCanvasTex(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#eae0c4';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b8a370';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    // Flanking scrolls
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(w / 2 + dir * 88, h / 2, 12, 0, Math.PI * 1.5);
      ctx.stroke();
    }
    ctx.fillStyle = '#7d6b43';
    ctx.font = '700 26px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2 + 2);
  });
}

function addUrn(parent: THREE.Group, x: number, y: number, z: number, mat: THREE.Material) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const ped = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.55, 0.66), mat);
  ped.position.y = 0.275;
  g.add(ped);

  const pedCap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.76), mat);
  pedCap.position.y = 0.58;
  g.add(pedCap);

  const pts = [
    new THREE.Vector2(0.22, 0.64),
    new THREE.Vector2(0.14, 0.78),
    new THREE.Vector2(0.28, 1.05),
    new THREE.Vector2(0.26, 1.28),
    new THREE.Vector2(0.16, 1.42),
    new THREE.Vector2(0.29, 1.56),
    new THREE.Vector2(0.24, 1.60),
    new THREE.Vector2(0.0, 1.60),
  ];
  const urn = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), mat);
  urn.castShadow = true;
  g.add(urn);

  parent.add(g);
}

function addWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  frameMat: THREE.Material,
  blindMat: THREE.Material,
  glassMat: THREE.Material,
  blindRatio = 0.8
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const frameDepth = 0.08;
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.1, 0.18), frameMat);
  sill.position.set(0, -h * 0.5 - 0.03, 0.06);
  g.add(sill);

  // Subtle recessed dark reveal around the opening
  const reveal = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.04, frameDepth), glassMat);
  reveal.position.set(0, 0, -0.02);
  g.add(reveal);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, h * 0.96, 0.05), glassMat);
  glass.position.set(0, 0, 0.0);
  g.add(glass);

  const blindH = h * blindRatio;
  const blind = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, blindH, 0.06), blindMat);
  blind.position.set(0, h * 0.5 - blindH * 0.5 - 0.02, 0.015);
  g.add(blind);

  if (blindRatio < 0.92) {
    const unshadedH = h * (1 - blindRatio);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, unshadedH, 0.05), blindMat);
    mullion.position.set(0, -h * 0.5 + unshadedH * 0.5, 0.015);
    g.add(mullion);
  }

  parent.add(g);
}

function addEntranceDoor(
  parent: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  label: string,
  trimMat: THREE.Material,
  doorMat: THREE.Material,
  doorTrimMat: THREE.Material,
  sgraffitoMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const doorW = 1.96;
  const rectH = 2.35;
  const archR = doorW * 0.5;

  // Sgraffito surround pilasters and lintel
  for (const sx of [-1, 1]) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.15, 0.14), trimMat);
    pilaster.position.set(sx * (doorW * 0.5 + 0.22), 2.075, 0.05);
    g.add(pilaster);
  }

  const plaqueMat = new THREE.MeshStandardMaterial({
    map: makeDoorPlaqueTexture(label),
    roughness: 0.78,
  });
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.72, 0.62, 0.16), plaqueMat);
  plaque.position.set(0, 3.84, 0.06);
  g.add(plaque);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.92, 0.16, 0.24), trimMat);
  cap.position.set(0, 4.22, 0.09);
  g.add(cap);

  // Arch spandrel fill behind arched door
  const spandrel = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.14, 0.55, 0.08), sgraffitoMat);
  spandrel.position.set(0, rectH + archR - 0.22, 0.02);
  g.add(spandrel);

  // Extruded arched double door (flush in XY plane, extruded along Z)
  const doorShape = new THREE.Shape();
  doorShape.moveTo(-archR, 0);
  doorShape.lineTo(archR, 0);
  doorShape.lineTo(archR, rectH);
  doorShape.absarc(0, rectH, archR, 0, Math.PI, false);
  doorShape.closePath();

  const doorGeo = new THREE.ExtrudeGeometry(doorShape, { depth: 0.1, bevelEnabled: false });
  const doorMesh = new THREE.Mesh(doorGeo, doorMat);
  doorMesh.position.set(0, 0, 0.01);
  g.add(doorMesh);

  // Center meeting stile & recessed leaf rails (dark green)
  const stile = new THREE.Mesh(new THREE.BoxGeometry(0.07, rectH + archR * 0.94, 0.13), doorTrimMat);
  stile.position.set(0, (rectH + archR * 0.94) * 0.5, 0.06);
  g.add(stile);

  for (const lx of [-doorW * 0.25, doorW * 0.25]) {
    for (const ry of [0.55, 1.35, 2.05]) {
      const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.55, 0.03), doorTrimMat);
      panelFrame.position.set(lx, ry, 0.11);
      g.add(panelFrame);
    }
  }

  // Stone threshold step
  const step = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.2, 0.08, 0.3), trimMat);
  step.position.set(0, 0.04, 0.12);
  g.add(step);

  parent.add(g);
}

function addSimpleDoor(
  parent: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  trimMat: THREE.Material,
  doorMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.5, 0.1), doorMat);
  door.position.set(0, 1.25, 0.02);
  g.add(door);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 0.14), trimMat);
  lintel.position.set(0, 2.56, 0.04);
  g.add(lintel);

  parent.add(g);
}

function addBasementGrille(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  w: number,
  h: number,
  glassMat: THREE.Material,
  ironMat: THREE.Material,
  trimMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const backing = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), glassMat);
  backing.position.z = -0.01;
  g.add(backing);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.08, 0.14), trimMat);
  sill.position.set(0, -h * 0.5 - 0.03, 0.04);
  g.add(sill);

  const bars = 6;
  for (let i = 0; i <= bars; i++) {
    const bx = -w * 0.45 + (i / bars) * (w * 0.9);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, h, 0.04), ironMat);
    bar.position.set(bx, 0, 0.03);
    g.add(bar);
  }
  parent.add(g);
}

function addEndGable(
  parent: THREE.Group,
  x: number,
  y: number,
  rotY: number,
  wallMat: THREE.Material,
  trimMat: THREE.Material,
  gableSgraffitoMat: THREE.Material,
  glassMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  g.rotation.y = rotY;

  const halfW = 6.0;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(-halfW, 0.85);
  shape.quadraticCurveTo(-halfW * 0.65, 0.95, -halfW * 0.36, 1.75);
  shape.quadraticCurveTo(0, 2.95, halfW * 0.36, 1.75);
  shape.quadraticCurveTo(halfW * 0.65, 0.95, halfW, 0.85);
  shape.lineTo(halfW, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false });
  geo.translate(0, 0, -0.2);
  const mesh = new THREE.Mesh(geo, wallMat);
  mesh.castShadow = true;
  g.add(mesh);

  // Cream sgraffito band in upper gable with UV-mapped scrollwork
  const sgShape = new THREE.Shape();
  sgShape.moveTo(-halfW * 0.84, 0.88);
  sgShape.quadraticCurveTo(-halfW * 0.4, 1.55, 0, 2.62);
  sgShape.quadraticCurveTo(halfW * 0.4, 1.55, halfW * 0.84, 0.88);
  sgShape.quadraticCurveTo(0, 1.62, -halfW * 0.84, 0.88);
  const sgGeo = new THREE.ShapeGeometry(sgShape);
  const sgPos = sgGeo.attributes.position;
  const sgUv = sgGeo.attributes.uv;
  for (let i = 0; i < sgPos.count; i++) {
    sgUv.setXY(i, (sgPos.getX(i) + halfW * 0.8) / (halfW * 1.6), (sgPos.getY(i) - 0.85) / 1.75);
  }
  const sgMesh = new THREE.Mesh(sgGeo, gableSgraffitoMat);
  sgMesh.position.z = 0.21;
  g.add(sgMesh);

  // Small central oculus
  const oculus = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), glassMat);
  oculus.position.set(0, 1.28, 0.21);
  g.add(oculus);

  const oculusRim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.045, 6, 16), trimMat);
  oculusRim.position.set(0, 1.28, 0.22);
  g.add(oculusRim);

  parent.add(g);
}

function addCentralPediment(
  parent: THREE.Group,
  z: number,
  y: number,
  rotY: number,
  wallMat: THREE.Material,
  trimMat: THREE.Material,
  sgraffitoMat: THREE.Material,
  tympMat: THREE.Material
) {
  const g = new THREE.Group();
  g.position.set(0, y, z);
  g.rotation.y = rotY;

  const shape = new THREE.Shape();
  shape.moveTo(-4.5, 0);
  shape.lineTo(-4.5, 0.78);
  shape.lineTo(-2.72, 0.88);
  shape.absarc(0, 0.72, 2.74, Math.PI, 0, true);
  shape.lineTo(4.5, 0.78);
  shape.lineTo(4.5, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.44, bevelEnabled: false });
  geo.translate(0, 0, -0.22);
  const body = new THREE.Mesh(geo, wallMat);
  body.castShadow = true;
  g.add(body);

  // Arched coping rim flush on front
  const archRim = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.13, 8, 24, Math.PI), trimMat);
  archRim.position.set(0, 0.72, 0.18);
  g.add(archRim);

  // Sgraffito tympanum (CircleGeometry lies in XY plane facing +Z)
  const tympGeo = new THREE.CircleGeometry(2.5, 28, 0, Math.PI);
  const tPos = tympGeo.attributes.position;
  const tUv = tympGeo.attributes.uv;
  for (let i = 0; i < tPos.count; i++) {
    tUv.setXY(i, (tPos.getX(i) + 2.5) / 5.0, tPos.getY(i) / 2.5);
  }
  const tymp = new THREE.Mesh(tympGeo, tympMat);
  tymp.position.set(0, 0.72, 0.23);
  g.add(tymp);

  // Flanking wing sgraffito panels
  for (const sx of [-1, 1]) {
    const wingPanel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.46, 0.04), sgraffitoMat);
    wingPanel.position.set(sx * 3.45, 0.42, 0.22);
    g.add(wingPanel);
  }

  // Flanking urns on taller pedestals
  for (const sx of [-1, 1]) {
    const basePed = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.45, 0.72), trimMat);
    basePed.position.set(sx * 4.3, 0.225, 0);
    g.add(basePed);
    addUrn(g, sx * 4.3, 0.45, 0, trimMat);
  }

  parent.add(g);
}

/**
 * 4. Grup Escolar Ventós Mir (1924–1926, Adolf Ruiz i Casamitjana, BCIL)
 */
export function createEscolaVentosMir(): THREE.Group {
  const g = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({
    map: makeStuccoTexture('#d9c17e', 12, 5, 2),
    roughness: 0.82,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    map: makeStuccoTexture('#cbb370', 10, 6, 1, true),
    roughness: 0.86,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#d4bc79', roughness: 0.78 });
  const sgraffitoMat = new THREE.MeshStandardMaterial({ color: '#eae0c4', roughness: 0.8 });
  const friezeMat = new THREE.MeshStandardMaterial({
    map: makeSgraffitoFriezeTexture(),
    roughness: 0.8,
  });
  const tympMat = new THREE.MeshStandardMaterial({
    map: makePedimentSgraffitoTexture(),
    roughness: 0.78,
  });
  const gableSgraffitoMat = new THREE.MeshStandardMaterial({
    map: makeEndGableSgraffitoTexture(),
    roughness: 0.8,
  });
  const blindMat = new THREE.MeshStandardMaterial({ map: makeBlindTexture(), roughness: 0.76 });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#216b42', roughness: 0.72 });
  const doorTrimMat = new THREE.MeshStandardMaterial({ color: '#164d2f', roughness: 0.75 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1a2b36', roughness: 0.22, metalness: 0.5 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#22282f', roughness: 0.5, metalness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeRoofTileTexture(), roughness: 0.84 });

  const W = 36.0;
  const D = 12.4;
  const H = 9.7;

  // Main building block (stucco)
  const main = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), wallMat);
  main.position.y = H * 0.5;
  main.castShadow = true;
  main.receiveShadow = true;
  g.add(main);

  // Basement plinth band (rusticated ochre stucco)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 1.75, D + 0.14), plinthMat);
  plinth.position.y = 0.875;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Horizontal mouldings: plinth cap, mid-floor stringcourse, upper cornice
  for (const [my, mh, proj] of [
    [1.8, 0.14, 0.24],
    [5.4, 0.2, 0.28],
    [9.65, 0.28, 0.44],
  ] as const) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(W + proj, mh, D + proj), trimMat);
    band.position.y = my;
    g.add(band);
  }

  // Continuous geometric sgraffito frieze band at upper-window lintel height
  const frieze = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.26, D + 0.04), friezeMat);
  frieze.position.y = 8.95;
  g.add(frieze);

  // Parapet wall around long sides
  const parapetH = 0.85;
  for (const side of [1, -1]) {
    const longPara = new THREE.Mesh(new THREE.BoxGeometry(W, parapetH, 0.36), wallMat);
    longPara.position.set(0, H + parapetH * 0.5, side * (D * 0.5 - 0.18));
    g.add(longPara);

    const longCap = new THREE.Mesh(new THREE.BoxGeometry(W + 0.18, 0.12, 0.46), trimMat);
    longCap.position.set(0, H + parapetH + 0.06, side * (D * 0.5 - 0.18));
    g.add(longCap);
  }

  // Low-pitched hipped ceramic tile roof inside parapet
  const roofH = 1.45;
  const rx = W * 0.5 - 0.4;
  const rz = D * 0.5 - 0.4;
  const ridgeX = rx - rz;
  const roofGeo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    // South slope
    -rx, 0, rz,   rx, 0, rz,   ridgeX, roofH, 0,
    -rx, 0, rz,   ridgeX, roofH, 0,  -ridgeX, roofH, 0,
    // North slope
    rx, 0, -rz,  -rx, 0, -rz,  -ridgeX, roofH, 0,
    rx, 0, -rz,  -ridgeX, roofH, 0,   ridgeX, roofH, 0,
    // East hip
    rx, 0, rz,    rx, 0, -rz,   ridgeX, roofH, 0,
    // West hip
    -rx, 0, -rz, -rx, 0, rz,   -ridgeX, roofH, 0,
  ]);
  const uvs = new Float32Array([
    0, 0,  1, 0,  0.8, 1,
    0, 0,  0.8, 1,  0.2, 1,
    0, 0,  1, 0,  0.8, 1,
    0, 0,  0.8, 1,  0.2, 1,
    0, 0,  1, 0,  0.5, 1,
    0, 0,  1, 0,  0.5, 1,
  ]);
  roofGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  roofGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  roofGeo.computeVertexNormals();
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = H + 0.1;
  roof.receiveShadow = true;
  g.add(roof);

  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(ridgeX * 2 + 0.2, 0.14, 0.24), roofMat);
  ridgeCap.position.y = H + 0.1 + roofH;
  g.add(ridgeCap);

  // Two small terracotta-capped chimneys
  for (const cx of [-8.5, 8.5]) {
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.3, 0.7), trimMat);
    chim.position.set(cx, H + 0.9, -1.5);
    g.add(chim);
    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.84), roofMat);
    chimCap.position.set(cx, H + 1.6, -1.5);
    g.add(chimCap);
  }

  // Corner pedestals and urns
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addUrn(g, sx * (W * 0.5 - 0.34), H + parapetH, sz * (D * 0.5 - 0.34), trimMat);
    }
  }

  // Central arched pediments on front & back long facades
  for (const side of [1, -1]) {
    const rotY = side === 1 ? 0 : Math.PI;
    addCentralPediment(g, side * (D * 0.5 - 0.2), H + parapetH, rotY, wallMat, trimMat, sgraffitoMat, tympMat);
  }

  // Curved Noucentista gables on the two short end facades
  addEndGable(g, W * 0.5 - 0.2, H, Math.PI * 0.5, wallMat, trimMat, gableSgraffitoMat, glassMat);
  addEndGable(g, -W * 0.5 + 0.2, H, -Math.PI * 0.5, wallMat, trimMat, gableSgraffitoMat, glassMat);

  // 11-bay rhythm along the long facades (x from -15 to +15, step 3.0m)
  const bayXs = [-15, -12, -9, -6, -3, 0, 3, 6, 9, 12, 15];
  for (const side of [1, -1]) {
    const fz = side * (D * 0.5);
    const rotY = side === 1 ? 0 : Math.PI;

    for (let i = 0; i < bayXs.length; i++) {
      const bx = bayXs[i];
      addWindow(g, bx, 7.55, fz, 1.42, 2.38, rotY, trimMat, blindMat, glassMat, 0.8);

      if (side === 1 && (i === 1 || i === 9)) {
        addEntranceDoor(
          g,
          bx,
          fz,
          rotY,
          i === 9 ? 'NIÑOS' : 'NIÑAS',
          trimMat,
          doorMat,
          doorTrimMat,
          sgraffitoMat
        );
      } else {
        addWindow(g, bx, 3.65, fz, 1.42, 2.38, rotY, trimMat, blindMat, glassMat, 0.84);
        addBasementGrille(g, bx, 0.88, fz + side * 0.07, rotY, 1.28, 1.05, glassMat, ironMat, trimMat);
      }
    }
  }

  // Short end facades (x = ±18m): 2 upper windows + ground window + simple side door
  for (const sx of [-1, 1]) {
    const fx = sx * (W * 0.5);
    const rotY = sx === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (const wz of [-2.4, 2.4]) {
      addWindow(g, fx, 7.55, wz, 1.38, 2.28, rotY, trimMat, blindMat, glassMat, 0.84);
    }
    addWindow(g, fx, 3.4, -2.4, 1.1, 1.1, rotY, trimMat, blindMat, glassMat, 0.8);
    addSimpleDoor(g, fx + sx * 0.07, 2.4, rotY, trimMat, doorMat);
  }

  return g;
}
