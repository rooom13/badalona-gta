import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

/**
 * Casa Enric Pavillard (1906, Joan Amigó i Barriga) — Av. de Martí Pujol, 23, Badalona (BCIN).
 * 1:1 metric scale, ground base at y = 0, centered at (0, 0, 0).
 * Local +Z faces Av. de Martí Pujol (NE); Local -X faces C. de Mossèn Anton Romeu (SE).
 */

function makePavillardWallTexture(rx = 2, ry = 2): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    // Warm cream-ochre stucco base
    ctx.fillStyle = '#efe5cf';
    ctx.fillRect(0, 0, w, h);

    // Subtle pebbledash stipple
    for (let i = 0; i < 1600; i++) {
      const x = ((i * 97) % 509) * (w / 509);
      const y = ((i * 173) % 509) * (h / 509);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,240,0.22)' : 'rgba(130,110,75,0.09)';
      ctx.fillRect(x, y, 3, 3);
    }

    // Faux-ashlar incised rusticated blocks
    const rows = 12;
    const cols = 6;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const off = r % 2 === 0 ? 0 : cw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        ctx.fillStyle = 'rgba(205,190,158,0.38)';
        ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
        ctx.strokeStyle = 'rgba(145,125,90,0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 3, y + 3, cw - 6, rh - 6);
      }
    }
  }, rx, ry);
}

function makeSgraffitoFloralTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#efe5cf';
    ctx.fillRect(0, 0, w, h);

    // Recessed ochre-olive sgraffito ground
    ctx.fillStyle = '#c8b893';
    ctx.beginPath();
    ctx.roundRect(14, 16, w - 28, h - 32, 24);
    ctx.fill();

    // Raised cream floral stems, blossoms & shells
    ctx.strokeStyle = '#f3ebd8';
    ctx.fillStyle = '#f3ebd8';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';

    for (const cx of [w * 0.2, w * 0.5, w * 0.8]) {
      const cy = h * 0.52;
      // Scrolling vine tendrils
      ctx.beginPath();
      ctx.moveTo(cx - 70, cy + 40);
      ctx.quadraticCurveTo(cx - 35, cy - 45, cx, cy);
      ctx.quadraticCurveTo(cx + 35, cy - 45, cx + 70, cy + 40);
      ctx.stroke();

      // 6-petal Modernista flower
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18, 12, 7, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#c8b893';
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3ebd8';
    }
  });
}

function makeShutterTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4f8c6b';
    ctx.fillRect(0, 0, w, h);
    // Vertical stile divider
    ctx.fillStyle = '#3c6e53';
    ctx.fillRect(w * 0.48, 0, w * 0.04, h);
    // Horizontal louver slats
    for (let y = 6; y < h - 6; y += 6) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(6, y, w - 12, 1.5);
      ctx.fillStyle = 'rgba(18,45,30,0.28)';
      ctx.fillRect(6, y + 3, w - 12, 2);
    }
  });
}

function makeStainedGlassTexture(): THREE.CanvasTexture {
  return makeCanvasTex(192, 384, (ctx, w, h) => {
    // Leaded glass base (translucent warm/violet/amber/green panes)
    ctx.fillStyle = '#a4b2c2';
    ctx.fillRect(0, 0, w, h);

    // Top floral stained-glass frieze
    ctx.fillStyle = '#b66e88';
    ctx.fillRect(0, 0, w, 40);
    ctx.fillStyle = '#5e9c78';
    ctx.fillRect(14, 8, w - 28, 24);

    // Central tall leaded panes (violet-amber side borders, clear/pale-blue center)
    ctx.fillStyle = '#86697a';
    ctx.fillRect(10, 46, w * 0.22, h - 122);
    ctx.fillStyle = '#c4d0da';
    ctx.fillRect(w * 0.24, 46, w * 0.52, h - 122);
    ctx.fillStyle = '#86697a';
    ctx.fillRect(w * 0.78, 46, w * 0.17, h - 122);

    // Green transom band
    ctx.fillStyle = '#3e8460';
    ctx.fillRect(8, h - 72, w - 16, 18);

    // Lower frosted panels
    ctx.fillStyle = '#cfd8df';
    ctx.fillRect(8, h - 50, w - 16, 42);

    // Lead cames grid
    ctx.strokeStyle = '#2d3238';
    ctx.lineWidth = 2.5;
    for (let y = 46; y < h - 72; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (const x of [w * 0.23, w * 0.77]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    // Modernista curved arch came near top
    ctx.beginPath();
    ctx.moveTo(w * 0.23, 130);
    ctx.quadraticCurveTo(w * 0.5, 95, w * 0.77, 130);
    ctx.stroke();
  });
}

function makeCarvedDoorTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#8b572a';
    ctx.fillRect(0, 0, w, h);
    // Twin door leaves & central colonnette
    ctx.fillStyle = '#6c401c';
    ctx.fillRect(w * 0.48, 0, w * 0.04, h);
    for (const lx of [18, w * 0.54]) {
      const lw = w * 0.38;
      // Upper carved floral panel
      ctx.fillStyle = '#9b6434';
      ctx.fillRect(lx, 24, lw, 190);
      ctx.strokeStyle = '#5a3415';
      ctx.lineWidth = 4;
      ctx.strokeRect(lx, 24, lw, 190);
      // Lower diamond panels
      ctx.fillRect(lx, 232, lw, 48);
      ctx.strokeRect(lx, 232, lw, 48);
      ctx.fillRect(lx, 294, lw, 72);
      ctx.strokeRect(lx, 294, lw, 72);
    }
  });
}

function makeRoofTileTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7e4332';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, y + 13, w, 3);
      ctx.fillStyle = 'rgba(255,205,170,0.08)';
      ctx.fillRect(0, y, w, 2);
    }
    for (let x = 0; x < w; x += 20) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, 0, 2, h);
    }
  }, 4, 3);
}

export function createCasaEnricPavillard(): THREE.Group {
  const g = new THREE.Group();

  // Shared materials
  const wallTex = makePavillardWallTexture(2, 2);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.86 });
  const stuccoPlainMat = new THREE.MeshStandardMaterial({ color: '#efe5cf', roughness: 0.88 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#b47454', roughness: 0.88 });
  const sgraffitoMat = new THREE.MeshStandardMaterial({ map: makeSgraffitoFloralTexture(), roughness: 0.82 });
  const shutterMat = new THREE.MeshStandardMaterial({ map: makeShutterTexture(), roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#223344', roughness: 0.15, metalness: 0.25 });
  const stainedMat = new THREE.MeshStandardMaterial({
    map: makeStainedGlassTexture(),
    roughness: 0.2,
    metalness: 0.15,
  });
  const doorMat = new THREE.MeshStandardMaterial({ map: makeCarvedDoorTexture(), roughness: 0.65 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#24272b', roughness: 0.48, metalness: 0.7 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#422c20', roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeRoofTileTexture(), roughness: 0.85 });
  const copperMat = new THREE.MeshStandardMaterial({ color: '#4d7c68', roughness: 0.45, metalness: 0.35 });
  const stoneFinialMat = new THREE.MeshStandardMaterial({ color: '#dfd3b8', roughness: 0.8 });

  const addBox = (
    w: number, h: number, d: number,
    x: number, y: number, z: number,
    mat: THREE.Material,
    cast = true, recv = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    g.add(m);
    return m;
  };

  // Helper: shuttered window / French door
  const addWindow = (
    x: number, y: number, z: number,
    w: number, h: number, rotY: number,
    withGrille = false
  ) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.12), stuccoPlainMat);
    frame.position.z = 0.02;
    wg.add(frame);

    const shutter = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), shutterMat);
    shutter.position.z = 0.05;
    wg.add(shutter);

    if (withGrille) {
      const grille = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.55, 0.08), ironMat);
      grille.position.set(0, -h * 0.5 + 0.28, 0.14);
      wg.add(grille);
    }
    g.add(wg);
  };

  // Helper: wrought-iron balcony railing segment with corbel brackets
  const addBalconySegment = (
    x: number, y: number, z: number,
    length: number, depth: number, rotY: number,
    bracketCount: number
  ) => {
    const bg = new THREE.Group();
    bg.position.set(x, y, z);
    bg.rotation.y = rotY;

    // Thin slab
    const slab = new THREE.Mesh(new THREE.BoxGeometry(length, 0.12, depth), ironMat);
    slab.position.set(0, 0, depth * 0.5);
    slab.castShadow = true;
    bg.add(slab);

    // Top & bottom rails
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.06, 0.06), ironMat);
    topRail.position.set(0, 0.96, depth - 0.04);
    bg.add(topRail);

    const botRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.05, 0.05), ironMat);
    botRail.position.set(0, 0.14, depth - 0.04);
    bg.add(botRail);

    // Vertical wrought-iron balusters
    const numBars = Math.max(4, Math.round(length * 3.2));
    for (let i = 0; i <= numBars; i++) {
      const bx = -length * 0.5 + (i / numBars) * length;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.84, 0.035), ironMat);
      bar.position.set(bx, 0.54, depth - 0.04);
      bg.add(bar);
    }

    // Horizontal lattice bar
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.03, 0.03), ironMat);
    midRail.position.set(0, 0.54, depth - 0.04);
    bg.add(midRail);

    // Ornate corbel brackets underneath
    for (let i = 0; i < bracketCount; i++) {
      const bx = bracketCount === 1 ? 0 : -length * 0.46 + (i / (bracketCount - 1)) * (length * 0.92);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, 0.12), ironMat);
      bracket.position.set(bx, -0.28, depth * 0.42);
      bracket.rotation.x = 0.25;
      bg.add(bracket);
    }

    g.add(bg);
  };

  // =========================================================================
  // 1. GABLE-ROOFED CORNER WING (x: -4.2 .. +1.2, z: -4.8 .. +4.4)
  // =========================================================================
  // Ground floor main body (recessed on +Z right half for entrance porch)
  addBox(5.4, 3.8, 8.0, -1.5, 1.9, -0.8, stuccoPlainMat);
  // Left half of +Z ground floor extending forward to z = +4.4
  addBox(2.6, 3.8, 1.2, -2.9, 1.9, 3.8, stuccoPlainMat);

  // Terracotta-ochre plinth around ground floor
  addBox(5.46, 0.92, 8.06, -1.5, 0.46, -0.8, plinthMat);
  addBox(2.66, 0.92, 1.26, -2.9, 0.46, 3.8, plinthMat);

  // Upper floor (1st floor, y = 3.8 .. 7.4) full footprint
  addBox(5.4, 3.6, 9.2, -1.5, 5.6, -0.2, wallMat);

  // Sgraffito floral friezes on C. Mossèn Anton Romeu (-X) and Av. Martí Pujol (+Z)
  addBox(0.06, 1.15, 7.2, -4.22, 5.5, -0.2, sgraffitoMat, false, true);
  addBox(2.4, 1.05, 0.06, -2.9, 5.45, 4.42, sgraffitoMat, false, true);

  // Gable wall (-X facing C. Mossèn Anton Romeu, y = 7.4 .. 9.65)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-4.6, 0);
  gableShape.lineTo(4.6, 0);
  gableShape.lineTo(4.6, 0.85);
  gableShape.lineTo(2.4, 1.85);
  gableShape.lineTo(0, 2.28);
  gableShape.lineTo(-2.4, 1.85);
  gableShape.lineTo(-4.6, 0.85);
  gableShape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 5.4, bevelEnabled: false });
  gableGeo.rotateY(Math.PI * 0.5);
  const gableMesh = new THREE.Mesh(gableGeo, wallMat);
  gableMesh.position.set(-4.2, 7.4, -0.2);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  g.add(gableMesh);

  // Sgraffito band under gable eaves
  addBox(0.06, 0.65, 5.4, -4.22, 8.95, -0.2, sgraffitoMat, false, true);

  // Gable roof slopes (dark wood soffit + terracotta tile cap)
  for (const sz of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.22, 5.4), roofMat);
    slope.position.set(-1.7, 8.85, -0.2 + sz * 2.55);
    slope.rotation.x = sz * 0.24;
    slope.castShadow = true;
    slope.receiveShadow = true;
    g.add(slope);

    const soffit = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.12, 5.3), darkWoodMat);
    soffit.position.set(-1.7, 8.72, -0.2 + sz * 2.55);
    soffit.rotation.x = sz * 0.24;
    g.add(soffit);
  }
  // Ridge cap & green copper spirelet finial at -X gable peak
  addBox(6.6, 0.22, 0.45, -1.7, 9.52, -0.2, roofMat);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.95, 6), copperMat);
  spire.position.set(-4.75, 10.0, -0.2);
  spire.castShadow = true;
  g.add(spire);

  // --- Windows & Doors on Gable Wing ---
  // C. Mossèn Anton Romeu (-X face, x = -4.2)
  addWindow(-4.2, 2.0, -1.9, 1.15, 2.25, -Math.PI * 0.5, true);
  addWindow(-4.2, 2.0, 1.5, 1.15, 2.25, -Math.PI * 0.5, true);
  addWindow(-4.2, 5.55, -1.9, 1.2, 2.45, -Math.PI * 0.5, false);
  addWindow(-4.2, 5.55, 1.5, 1.2, 2.45, -Math.PI * 0.5, false);
  // 3 attic windows on gable
  for (const wz of [-1.0, -0.2, 0.6]) {
    addWindow(-4.2, 8.15, wz, 0.55, 1.05, -Math.PI * 0.5, false);
  }

  // Av. Martí Pujol (+Z face)
  // Ground floor left window
  addWindow(-2.9, 2.0, 4.4, 1.2, 2.25, 0, true);
  // Recessed entrance carved oak door
  const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(1.38, 2.75, 0.16), doorMat);
  doorMesh.position.set(-0.25, 1.48, 3.22);
  doorMesh.castShadow = true;
  g.add(doorMesh);

  // Circular wrought-iron bullseye window on right cheek wall of entrance porch
  const bullseye = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 12), ironMat);
  bullseye.rotation.z = Math.PI * 0.5;
  bullseye.position.set(1.18, 1.45, 3.85);
  g.add(bullseye);

  // Blue street plaque "23 / Av. de Martí Pujol"
  const plaqueMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.5 });
  addBox(0.46, 0.26, 0.04, -3.85, 2.95, 4.42, plaqueMat, false, false);

  // 2 horizontal attic vent grilles on +Z face under eaves
  for (const gx of [-3.4, -2.15]) {
    addBox(0.95, 0.42, 0.12, gx, 7.22, 4.42, ironMat);
  }

  // --- Wrap-around Wrought-Iron Balcony (1st floor, y = 3.85) ---
  addBalconySegment(-4.2, 3.85, -0.2, 8.6, 0.85, -Math.PI * 0.5, 10);
  addBalconySegment(-2.9, 3.85, 4.4, 2.7, 0.85, 0, 3);

  // --- Low Wavy Terracotta Garden Wall & Iron Fence (Av. Martí Pujol front) ---
  addBox(3.4, 0.72, 0.22, -0.4, 0.36, 4.65, plinthMat);
  addBox(5.5, 0.06, 0.06, -1.45, 1.12, 4.65, ironMat);
  for (let i = 0; i <= 14; i++) {
    addBox(0.04, 0.82, 0.04, -4.15 + i * 0.39, 0.74, 4.65, ironMat);
  }

  // =========================================================================
  // 2. ICONIC POLYGONAL IRON & STAINED-GLASS TRIBUNE (x = -0.25, y = 3.85..6.85, z = +4.4)
  // =========================================================================
  // Curved sgraffito soffit beneath the tribune
  const soffitBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 0.95, 0.32, 8, 1, false, -Math.PI * 0.5, Math.PI),
    sgraffitoMat
  );
  soffitBase.position.set(-0.25, 3.72, 4.35);
  soffitBase.castShadow = true;
  g.add(soffitBase);

  // 3-sided polygonal bay window (3 crisp angled stained-glass faces + iron mullions)
  const tribPanels: Array<{ x: number; z: number; ry: number; w: number }> = [
    { x: -1.12, z: 4.82, ry: -Math.PI * 0.32, w: 1.02 },
    { x: -0.25, z: 5.30, ry: 0, w: 1.18 },
    { x: 0.62, z: 4.82, ry: Math.PI * 0.32, w: 1.02 },
  ];
  for (const tp of tribPanels) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(tp.w, 2.82, 0.08), stainedMat);
    pane.position.set(tp.x, 5.28, tp.z);
    pane.rotation.y = tp.ry;
    pane.castShadow = true;
    g.add(pane);
  }
  // Vertical iron corner mullions & top cresting finials
  for (const mx of [-1.42, -0.84, 0.34, 0.92]) {
    const mz = Math.abs(mx + 0.25) > 0.8 ? 4.42 : 5.28;
    addBox(0.07, 3.05, 0.07, mx, 5.38, mz, ironMat);
  }
  // Top iron cornice ring on tribune
  const tribuneCap = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.18, 0.1, 6, 1, false, -Math.PI * 0.5, Math.PI),
    ironMat
  );
  tribuneCap.position.set(-0.25, 6.72, 4.35);
  g.add(tribuneCap);

  // Two wrought-iron circular medallions on lower tribune panels
  for (const sx of [-0.55, 0.55]) {
    const med = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 10), ironMat);
    med.rotation.x = Math.PI * 0.5;
    med.position.set(-0.25 + sx, 4.25, 5.26);
    g.add(med);
  }

  // =========================================================================
  // 3. TALLER STEPPED-PARAPET TOWER WING (x: +1.2 .. +4.4, z: -4.8 .. +4.65)
  // =========================================================================
  addBox(3.2, 9.6, 9.45, 2.8, 4.8, -0.075, wallMat);
  // Terracotta plinth
  addBox(3.26, 0.92, 9.51, 2.8, 0.46, -0.075, plinthMat);

  // Sgraffito band on tower 1st & 2nd floor
  addBox(3.0, 0.85, 0.06, 2.8, 6.9, 4.66, sgraffitoMat, false, true);

  // Ground floor window
  addWindow(2.8, 2.0, 4.65, 1.15, 2.25, 0, true);

  // 1st floor French door + open curved/bowed wrought-iron balcony
  addWindow(2.8, 5.55, 4.65, 1.2, 2.45, 0, false);
  const bowSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, 0.14, 10, 1, false, -Math.PI * 0.5, Math.PI),
    ironMat
  );
  bowSlab.position.set(2.8, 3.88, 4.65);
  bowSlab.castShadow = true;
  g.add(bowSlab);

  // Curved top & bottom iron handrails (torus arcs) + vertical balusters
  for (const ry of [4.02, 4.42, 4.82]) {
    const arcRail = new THREE.Mesh(
      new THREE.TorusGeometry(1.04, 0.028, 4, 10, Math.PI),
      ironMat
    );
    arcRail.rotation.x = Math.PI * 0.5;
    arcRail.position.set(2.8, ry, 4.65);
    g.add(arcRail);
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    const bx = 2.8 + Math.cos(a) * 1.04;
    const bz = 4.65 + Math.sin(a) * 1.04;
    addBox(0.035, 0.86, 0.035, bx, 4.38, bz, ironMat);
  }

  for (const bx of [2.1, 2.55, 3.05, 3.5]) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.12), ironMat);
    br.position.set(bx, 3.6, 5.1);
    br.rotation.x = 0.25;
    g.add(br);
  }

  // 2nd floor triplet narrow windows
  for (const wx of [2.15, 2.8, 3.45]) {
    addWindow(wx, 8.35, 4.65, 0.46, 1.25, 0, false);
  }

  // Stepped/curved Modernista parapet (coronament) at top of tower (y = 9.6 .. 11.15)
  const parapetShape = new THREE.Shape();
  parapetShape.moveTo(-1.6, 0);
  parapetShape.lineTo(1.6, 0);
  parapetShape.lineTo(1.6, 0.45);
  parapetShape.lineTo(0.95, 0.45);
  parapetShape.lineTo(0.85, 0.95);
  parapetShape.lineTo(0.45, 1.05);
  parapetShape.quadraticCurveTo(0, 1.55, -0.45, 1.05);
  parapetShape.lineTo(-0.85, 0.95);
  parapetShape.lineTo(-0.95, 0.45);
  parapetShape.lineTo(-1.6, 0.45);
  parapetShape.closePath();

  const parapetGeo = new THREE.ExtrudeGeometry(parapetShape, { depth: 0.36, bevelEnabled: false });
  const parapetMesh = new THREE.Mesh(parapetGeo, stuccoPlainMat);
  parapetMesh.position.set(2.8, 9.6, 4.29);
  parapetMesh.castShadow = true;
  parapetMesh.receiveShadow = true;
  g.add(parapetMesh);

  // Sgraffito medallion flush on parapet face
  addBox(1.4, 0.55, 0.04, 2.8, 10.25, 4.66, sgraffitoMat, false, true);

  // Sculpted stone floral urn/finial at parapet apex
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), stoneFinialMat);
  finial.scale.set(0.85, 1.25, 0.85);
  finial.position.set(2.8, 11.15, 4.48);
  finial.castShadow = true;
  g.add(finial);

  // Wrought-iron corner cresting & finials on tower parapet
  for (const fx of [1.35, 4.25]) {
    addBox(0.05, 1.15, 0.05, fx, 10.65, 4.48, ironMat);
    addBox(0.45, 0.38, 0.04, fx + (fx < 2.8 ? 0.22 : -0.22), 10.25, 4.48, ironMat);
  }

  // Side/rear roof parapet on flat-roofed tower
  addBox(0.22, 0.45, 9.0, 4.29, 9.82, -0.2, stuccoPlainMat);
  addBox(3.2, 0.45, 0.22, 2.8, 9.82, -4.69, stuccoPlainMat);

  // Subtle recessed glass backing on windows for depth
  addBox(0.05, 0.1, 0.05, 0, 0.05, 0, glassMat, false, false);

  return g;
}
