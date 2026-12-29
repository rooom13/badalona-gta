import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

/**
 * Nou Mercat Maignon (Mercat provisional, Plaça de les Puntaires / c. d'Arnús - pge. Maignon, Badalona).
 * 1:1 metric scale: 35.6 m (X, Passatge de Maignon) × 23.6 m (Z, Carrer d'Arnús) × 6.6 m ridge.
 */
export function createMercatMaignonNou(): THREE.Group {
  const g = new THREE.Group();

  const L = 35.6; // X span (along Passatge de Maignon)
  const W = 23.6; // Z span (along Carrer d'Arnús)
  const halfL = L / 2;
  const halfW = W / 2;

  const plinthH = 0.42;
  const eavesY = 4.4;
  const ridgeY = 6.6;
  const wallH = eavesY - plinthH;

  // Palette of vertical corrugated metal strips (matching Mercat Maignon nou.JPG)
  const stripePalette = [
    '#1a3378', // deep navy blue
    '#5e87a1', // slate blue
    '#c8d4dc', // ice grey-white
    '#b5bec4', // cool light grey
    '#23469b', // cobalt blue
    '#4f7993', // steel blue
    '#dce2e6', // pale silver
    '#1f3b88', // royal navy
    '#7fa2b8', // sky-slate blue
    '#c5cdd3', // light grey
  ];

  const drawStripedCorrugated = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    numStripes: number,
    seed = 0
  ) => {
    const sw = w / numStripes;
    for (let i = 0; i < numStripes; i++) {
      const col = stripePalette[(i + seed) % stripePalette.length];
      ctx.fillStyle = col;
      ctx.fillRect(Math.floor(i * sw), 0, Math.ceil(sw) + 1, h);
    }
    // Fine vertical corrugated sheet ribs
    const ribStep = 4;
    for (let x = 0; x < w; x += ribStep) {
      ctx.fillStyle = (x / ribStep) % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(10,18,35,0.14)';
      ctx.fillRect(x, 0, 2, h);
    }
    // Subtle top/bottom weathering
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(15,23,42,0.14)');
    grad.addColorStop(0.1, 'rgba(0,0,0,0)');
    grad.addColorStop(0.88, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(15,23,42,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  };

  // Long facade texture (-Z, Passatge de Maignon) with iconic "mercat maignon / municipal" lettering
  const longFrontTex = makeCanvasTex(1024, 256, (ctx, w, h) => {
    drawStripedCorrugated(ctx, w, h, 26, 0);

    // "mercat maignon" lowercase signage (red "mercat" + lime-green "maignon" + amber "municipal")
    ctx.save();
    ctx.font = '500 72px "Trebuchet MS", "Segoe UI", Arial, sans-serif';
    ctx.textBaseline = 'middle';
    const textY = h * 0.56;
    const xStart = w * 0.27;

    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillText('mercat', xStart + 2, textY + 2);
    ctx.fillStyle = '#d92626';
    ctx.fillText('mercat', xStart, textY);

    const wMercat = ctx.measureText('mercat').width;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillText('maignon', xStart + wMercat + 6 + 2, textY + 2);
    ctx.fillStyle = '#53a818';
    ctx.fillText('maignon', xStart + wMercat + 6, textY);

    ctx.font = '600 28px "Trebuchet MS", "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#f59e0b';
    ctx.fillText('municipal', xStart + wMercat - 14, textY + 46);
    ctx.restore();
  });

  // Plain striped corrugated texture for +Z and -X walls
  const stripedWallTex = makeCanvasTex(512, 256, (ctx, w, h) => {
    drawStripedCorrugated(ctx, w, h, 14, 3);
  });

  // Gable end texture (+X, Carrer d'Arnús) with blue/teal corner accents & municipal schedule sign
  const gableFrontTex = makeCanvasTex(512, 256, (ctx, w, h) => {
    drawStripedCorrugated(ctx, w, h, 16, 1);

    // Municipal schedule info panel on the right corner (pge. Maignon / c. Arnús)
    const sx = w * 0.72;
    const sy = h * 0.24;
    const sw = w * 0.22;
    const sh = h * 0.44;
    ctx.fillStyle = '#1d75b8';
    ctx.fillRect(sx, sy, sw, sh * 0.36);
    ctx.fillStyle = '#7ec8f2';
    ctx.fillRect(sx, sy + sh * 0.36, sw, sh * 0.64);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText('MERCAT MAIGNON', sx + 6, sy + 20);
    ctx.fillStyle = '#0f2942';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText('8 a 14 h', sx + 8, sy + sh * 0.62);
    ctx.fillText('17 a 20 h', sx + 8, sy + sh * 0.85);
  });

  // Cream/off-white PVC tensile membrane roof texture with transverse seam ribs
  const roofTex = makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e5ded2';
    ctx.fillRect(0, 0, w, h);
    const bays = 12;
    for (let i = 0; i < bays; i++) {
      const x = (i / bays) * w;
      ctx.fillStyle = 'rgba(130,118,100,0.22)';
      ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = 'rgba(255,252,245,0.25)';
      ctx.fillRect(x + 3, 0, 3, h);
    }
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(120,110,95,0.16)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(120,110,95,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });

  const longFrontMat = new THREE.MeshStandardMaterial({ map: longFrontTex, roughness: 0.55, metalness: 0.25 });
  const stripedWallMat = new THREE.MeshStandardMaterial({ map: stripedWallTex, roughness: 0.55, metalness: 0.25 });
  const gableFrontMat = new THREE.MeshStandardMaterial({ map: gableFrontTex, roughness: 0.55, metalness: 0.25 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.72, metalness: 0.05 });
  const gableMembraneMat = new THREE.MeshStandardMaterial({ color: '#ddd5c7', roughness: 0.74, metalness: 0.05 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#787d82', roughness: 0.9, metalness: 0.04 });
  const fasciaMat = new THREE.MeshStandardMaterial({ color: '#eef1f4', roughness: 0.45, metalness: 0.22 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1b2638', roughness: 0.42, metalness: 0.55 });
  const galvMat = new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.45, metalness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#142a3a',
    roughness: 0.1,
    metalness: 0.8,
    emissive: '#a8d5f0',
    emissiveIntensity: 0.06,
  });
  const redIronMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.48, metalness: 0.45 });

  // Helper to add a box centered at (x, y, z)
  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    cast = true,
    recv = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    g.add(m);
    return m;
  };

  // --- 1. Concrete Plinth ---
  addBox(L + 0.14, plinthH, W + 0.14, 0, plinthH / 2, 0, plinthMat);

  // --- 2. Main Wall Envelope ---
  // Interior core (prevents any seam gaps)
  addBox(L - 0.06, wallH, W - 0.06, 0, plinthH + wallH / 2, 0, darkSteelMat);

  // -Z long wall (Passatge de Maignon, with "mercat maignon municipal")
  const wallZNeg = new THREE.Mesh(new THREE.PlaneGeometry(L, wallH), longFrontMat);
  wallZNeg.position.set(0, plinthH + wallH / 2, -halfW - 0.01);
  wallZNeg.rotation.y = Math.PI;
  wallZNeg.castShadow = true;
  wallZNeg.receiveShadow = true;
  g.add(wallZNeg);

  // +Z long wall (NE side)
  const wallZPos = new THREE.Mesh(new THREE.PlaneGeometry(L, wallH), stripedWallMat);
  wallZPos.position.set(0, plinthH + wallH / 2, halfW + 0.01);
  wallZPos.castShadow = true;
  wallZPos.receiveShadow = true;
  g.add(wallZPos);

  // +X gable wall (Carrer d'Arnús)
  const wallXPos = new THREE.Mesh(new THREE.PlaneGeometry(W, wallH), gableFrontMat);
  wallXPos.position.set(halfL + 0.01, plinthH + wallH / 2, 0);
  wallXPos.rotation.y = Math.PI / 2;
  wallXPos.castShadow = true;
  wallXPos.receiveShadow = true;
  g.add(wallXPos);

  // -X gable wall (rear)
  const wallXNeg = new THREE.Mesh(new THREE.PlaneGeometry(W, wallH), stripedWallMat);
  wallXNeg.position.set(-halfL - 0.01, plinthH + wallH / 2, 0);
  wallXNeg.rotation.y = -Math.PI / 2;
  wallXNeg.castShadow = true;
  wallXNeg.receiveShadow = true;
  g.add(wallXNeg);

  // --- 3. Gable Triangles (cream membrane, y = eavesY..ridgeY) ---
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfW, 0);
  gableShape.lineTo(halfW, 0);
  gableShape.lineTo(0, ridgeY - eavesY);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: L, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  gableGeo.translate(-halfL, eavesY, 0);
  const gableMesh = new THREE.Mesh(gableGeo, gableMembraneMat);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  g.add(gableMesh);

  // --- 4. Pitched Tensile Membrane Roof & Eaves Fascia ---
  const roofOverhangX = 0.35;
  const roofOverhangZ = 0.42;
  const roofSpanX = L + roofOverhangX * 2;
  const halfSpanZ = halfW + roofOverhangZ;
  const rise = ridgeY - eavesY;
  const slopeRun = halfW;
  const slopeAngle = Math.atan2(rise, slopeRun);
  const slopeLen = Math.hypot(halfSpanZ, rise * (halfSpanZ / halfW));

  for (const side of [-1, 1] as const) {
    const pitch = new THREE.Mesh(new THREE.BoxGeometry(roofSpanX, 0.14, slopeLen), roofMat);
    const midZ = (side * halfSpanZ) / 2;
    const midY = ridgeY - (Math.abs(midZ) / halfW) * rise + 0.08;
    pitch.position.set(0, midY, midZ);
    pitch.rotation.x = side * slopeAngle;
    pitch.castShadow = true;
    pitch.receiveShadow = true;
    g.add(pitch);

    // White/light-grey eaves fascia & gutter along long sides
    addBox(roofSpanX, 0.32, 0.22, 0, eavesY - 0.04, side * (halfW + 0.28), fasciaMat);

    // Gable rake trim at both ends
    for (const end of [-1, 1] as const) {
      const rake = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, slopeLen), fasciaMat);
      rake.position.set(end * (halfL + 0.28), midY, midZ);
      rake.rotation.x = side * slopeAngle;
      g.add(rake);
    }
  }
  // Ridge cap
  addBox(roofSpanX + 0.06, 0.16, 0.34, 0, ridgeY + 0.12, 0, fasciaMat);

  // --- 5. Arnús Gable Entrance (+X, shifted toward +Z) ---
  const entZ = 3.2;
  const entW = 7.4;
  // Dark aluminum storefront frame & glazed sliding doors
  addBox(0.24, 2.95, entW, halfL + 0.08, plinthH + 1.48, entZ, darkSteelMat);
  addBox(0.12, 2.65, entW - 0.35, halfL + 0.16, plinthH + 1.42, entZ, glassMat, false, false);
  // Vertical mullions
  for (let i = -2; i <= 2; i++) {
    addBox(0.16, 2.75, 0.08, halfL + 0.18, plinthH + 1.42, entZ + i * 1.45, darkSteelMat, false, false);
  }
  // Projecting flat dark-navy steel canopy
  addBox(2.25, 0.18, entW + 0.6, halfL + 1.15, 3.38, entZ, darkSteelMat);
  // Decorative open red ironwork crest above canopy (visible in 09_nou.jpg)
  addBox(0.1, 0.08, 4.6, halfL + 0.15, 3.62, entZ, redIronMat);
  addBox(0.1, 0.08, 4.6, halfL + 0.15, 4.42, entZ, redIronMat);
  for (let i = -3; i <= 3; i++) {
    addBox(0.08, 0.82, 0.08, halfL + 0.15, 4.02, entZ + i * 0.72, redIronMat);
  }

  // Concrete accessibility ramp + black handrail along +X facade
  addBox(1.45, 0.38, entW + 1.2, halfL + 0.78, 0.19, entZ, plinthMat);
  addBox(0.06, 0.06, entW + 1.0, halfL + 1.46, 0.96, entZ, darkSteelMat, false, false);
  for (let i = 0; i <= 4; i++) {
    const pz = entZ - (entW + 0.8) / 2 + (i * (entW + 0.8)) / 4;
    addBox(0.06, 0.78, 0.06, halfL + 1.46, 0.58, pz, darkSteelMat, false, false);
  }

  // Round gable vent hood near ridge on +X
  const ventHood = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.55, 10), galvMat);
  ventHood.rotation.z = Math.PI / 2;
  ventHood.position.set(halfL + 0.25, ridgeY - 0.85, 0);
  g.add(ventHood);

  // --- 6. Passatge de Maignon Side Entrance (-Z, toward -X) ---
  const sideEntX = -8.6;
  const sideEntW = 3.8;
  addBox(sideEntW, 2.85, 0.2, sideEntX, plinthH + 1.42, -halfW - 0.08, darkSteelMat);
  addBox(sideEntW - 0.35, 2.55, 0.12, sideEntX, plinthH + 1.38, -halfW - 0.14, glassMat, false, false);
  addBox(sideEntW + 0.6, 0.16, 1.55, sideEntX, 3.22, -halfW - 0.8, darkSteelMat);

  // --- 7. Wall-Mounted Floodlight Brackets & Downspouts ---
  for (const fx of [-12.5, -2.5, 7.5, 15.2]) {
    addBox(0.28, 0.08, 0.72, fx, eavesY - 0.24, -halfW - 0.36, galvMat, false, false);
    addBox(0.28, 0.08, 0.72, fx, eavesY - 0.24, halfW + 0.36, galvMat, false, false);
  }
  for (const dx of [-10.0, 2.0, 12.0]) {
    addBox(0.11, wallH + 0.1, 0.11, dx, plinthH + wallH / 2, -halfW - 0.06, galvMat, false, false);
    addBox(0.11, wallH + 0.1, 0.11, dx, plinthH + wallH / 2, halfW + 0.06, galvMat, false, false);
  }
  // +X gable floodlights
  for (const fz of [-6.5, 6.5]) {
    addBox(0.65, 0.08, 0.26, halfL + 0.34, eavesY - 0.28, fz, galvMat, false, false);
  }

  // --- 8. Low-Profile Rooftop HVAC Units (tucked on +Z roof slope) ---
  for (const hx of [-9.5, 0.5, 9.5]) {
    addBox(1.8, 0.55, 1.25, hx, 5.58, 5.6, galvMat);
  }

  // --- 9. Outdoor Bistro Tables near Side Entrance (-Z) ---
  for (const tx of [-12.6, -14.4]) {
    addBox(0.75, 0.05, 0.75, tx, 0.74, -halfW - 1.35, fasciaMat, false, false);
    addBox(0.08, 0.72, 0.08, tx, 0.36, -halfW - 1.35, darkSteelMat, false, false);
  }

  return g;
}
