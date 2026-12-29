import * as THREE from 'three';
import {
  makeAshlarTexture,
  makeCanvasTex,
  makeSenyeraTexture,
  makeTiledRoofTexture,
  optimizeLandmarkGroup,
} from './LandmarkHelpers';

function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

function addBalcony(
  parent: THREE.Group,
  w: number,
  d: number,
  x: number,
  y: number,
  z: number,
  slabMat: THREE.Material,
  ironMat: THREE.Material,
  barCount = 9,
  curved = false
) {
  const slab = addBox(parent, w, 0.16, d, x, y, z + d * 0.5, slabMat);
  if (curved) {
    // Underside moulding step
    addBox(parent, w - 0.16, 0.1, d - 0.1, x, y - 0.12, z + d * 0.45, slabMat);
  }
  const railY = y + 0.56;
  // Top & bottom rails
  addBox(parent, w, 0.05, 0.05, x, y + 0.98, z + d - 0.04, ironMat);
  addBox(parent, w, 0.04, 0.04, x, y + 0.12, z + d - 0.04, ironMat);
  for (const sx of [-1, 1]) {
    addBox(parent, 0.05, 0.05, d, x + sx * (w * 0.5 - 0.03), y + 0.98, z + d * 0.5, ironMat);
  }
  // Vertical balusters
  for (let i = 0; i < barCount; i++) {
    const t = barCount === 1 ? 0 : i / (barCount - 1) - 0.5;
    addBox(parent, 0.035, 0.86, 0.035, x + t * (w - 0.12), railY, z + d - 0.04, ironMat, false);
  }
}

function addStandardWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material,
  shutterMat?: THREE.Material
) {
  addBox(parent, w + 0.22, h + 0.22, 0.12, x, y, z + 0.02, frameMat);
  addBox(parent, w, h, 0.14, x, y, z + 0.04, glassMat, false);
  // Central mullion
  addBox(parent, 0.05, h, 0.16, x, y, z + 0.05, frameMat, false);
  addBox(parent, w, 0.05, 0.16, x, y + h * 0.12, z + 0.05, frameMat, false);
  if (shutterMat) {
    for (const sx of [-1, 1]) {
      addBox(parent, w * 0.28, h - 0.06, 0.08, x + sx * (w * 0.34), y, z + 0.08, shutterMat, false);
    }
  }
}

export function createCasesModernistesRambla(): THREE.Group {
  const root = new THREE.Group();

  // Shared materials
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1f3342',
    roughness: 0.18,
    metalness: 0.35,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#1e2226',
    roughness: 0.55,
    metalness: 0.72,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: '#4a2618',
    roughness: 0.65,
  });
  const honeyWoodMat = new THREE.MeshStandardMaterial({
    color: '#9c6232',
    roughness: 0.52,
  });
  const creamStoneMat = new THREE.MeshStandardMaterial({
    color: '#e5dac4',
    roughness: 0.78,
  });
  const darkPlinthMat = new THREE.MeshStandardMaterial({
    color: '#5a544c',
    roughness: 0.85,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: makeTiledRoofTexture(),
    roughness: 0.82,
  });
  const rearWallMat = new THREE.MeshStandardMaterial({
    color: '#cfc4b2',
    roughness: 0.88,
  });
  const shutterCreamMat = new THREE.MeshStandardMaterial({
    color: '#ebe4d2',
    roughness: 0.7,
  });
  const senyeraMat = new THREE.MeshStandardMaterial({
    map: makeSenyeraTexture(),
    roughness: 0.75,
    side: THREE.DoubleSide,
  });

  // -------------------------------------------------------------------------
  // 1. CASA CLARÓS (Can Tanet) — x: [-18.0 .. -10.4], w = 7.6 m, h = 12.4 m
  // -------------------------------------------------------------------------
  {
    const x0 = -14.2;
    const w = 7.6;
    const d = 12.0;
    const ochreAshlarMat = new THREE.MeshStandardMaterial({
      map: makeAshlarTexture('#d4b374', '#b49456', 3, 2),
      roughness: 0.82,
    });
    const mintSgraffitoTex = makeCanvasTex(256, 256, (ctx, cw, ch) => {
      ctx.fillStyle = '#8db8a2';
      ctx.fillRect(0, 0, cw, ch);
      // Fine ceramic grid
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      for (let y = 0; y < ch; y += 16) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke();
      }
      // Vertical floral sgraffito borders
      ctx.fillStyle = '#4e7c66';
      ctx.fillRect(0, 0, 20, ch);
      ctx.fillRect(cw - 20, 0, 20, ch);
      ctx.fillStyle = '#cbe3d5';
      for (let y = 12; y < ch; y += 28) {
        ctx.beginPath(); ctx.arc(10, y, 5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cw - 10, y, 5, 0, Math.PI * 2); ctx.fill();
      }
    });
    const mintMat = new THREE.MeshStandardMaterial({ map: mintSgraffitoTex, roughness: 0.68 });
    const friezeMat = new THREE.MeshStandardMaterial({ color: '#c8a55d', roughness: 0.72 });

    // Ground floor (0 .. 4.0)
    addBox(root, w, 0.55, d + 0.1, x0, 0.275, 0, darkPlinthMat);
    addBox(root, w, 3.55, d, x0, 2.275, 0, ochreAshlarMat);
    // Sculpted floral frieze below 1st floor balcony
    addBox(root, w + 0.08, 0.42, 0.22, x0, 3.88, d * 0.5 + 0.05, friezeMat);

    // Central tall timber door & flanking grilles
    addBox(root, 1.55, 3.1, 0.18, x0, 1.85, d * 0.5 + 0.02, creamStoneMat);
    addBox(root, 1.25, 2.95, 0.14, x0, 1.78, d * 0.5 + 0.06, honeyWoodMat);
    for (const sx of [-1, 1]) {
      const wx = x0 + sx * 2.25;
      addStandardWindow(root, wx, 2.05, d * 0.5, 1.25, 2.15, creamStoneMat, glassMat);
      // Wrought-iron window grille
      for (let g = -2; g <= 2; g++) {
        addBox(root, 0.035, 2.15, 0.035, wx + g * 0.24, 2.05, d * 0.5 + 0.18, ironMat, false);
      }
      // Basement arched vent
      addBox(root, 1.25, 0.42, 0.12, wx, 0.35, d * 0.5 + 0.06, ironMat, false);
    }

    // Upper 2 floors (4.0 .. 11.7)
    addBox(root, w, 7.7, d, x0, 7.85, 0, mintMat);
    // Continuous 1st-floor balcony
    addBalcony(root, w - 0.3, 0.85, x0, 4.1, d * 0.5, creamStoneMat, ironMat, 19);
    // Catalan flag draped on balcony
    addBox(root, 1.1, 0.72, 0.03, x0 - 1.2, 4.62, d * 0.5 + 0.84, senyeraMat, false);

    // 3 bays on 1st floor (y=5.65) and 2nd floor (y=9.65)
    for (let i = -1; i <= 1; i++) {
      const bx = x0 + i * 2.25;
      // 1F balcony door + pediment
      addStandardWindow(root, bx, 5.65, d * 0.5, 1.2, 2.55, creamStoneMat, glassMat, shutterCreamMat);
      addBox(root, 1.56, 0.22, 0.24, bx, 7.12, d * 0.5 + 0.08, creamStoneMat);
      addBox(root, 0.9, 0.24, 0.26, bx, 7.28, d * 0.5 + 0.09, friezeMat);

      // 2F window + twin colonnettes
      addStandardWindow(root, bx, 9.65, d * 0.5, 1.1, 1.95, creamStoneMat, glassMat, shutterCreamMat);
      for (const sx of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.95, 8), creamStoneMat);
        col.position.set(bx + sx * 0.72, 9.65, d * 0.5 + 0.14);
        col.castShadow = true;
        root.add(col);
      }
    }

    // Overhanging dark timber-eaved tiled roof
    addBox(root, w + 0.15, 0.35, d + 0.7, x0, 11.85, 0.25, darkWoodMat);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.15, 0.5, d + 0.6), roofMat);
    roof.position.set(x0, 12.22, 0.15);
    roof.castShadow = true;
    root.add(roof);
  }

  // -------------------------------------------------------------------------
  // 2. CASA PAU RODON — x: [-10.4 .. -4.0], w = 6.4 m, h = 10.4 m (Secessionist)
  // -------------------------------------------------------------------------
  {
    const x0 = -7.2;
    const w = 6.4;
    const d = 12.0;
    const pebbleMat = new THREE.MeshStandardMaterial({ color: '#c4b7a3', roughness: 0.92 });
    const trimStoneMat = new THREE.MeshStandardMaterial({ color: '#ddd2bf', roughness: 0.76 });

    // Main 2-story volume (0 .. 8.8)
    addBox(root, w, 0.45, d + 0.08, x0, 0.225, 0, darkPlinthMat);
    addBox(root, w, 8.4, d, x0, 4.65, 0, pebbleMat);

    // Pointed/gabled openings helper (Vienna Secession)
    const addPointedOpening = (ox: number, oy: number, ow: number, oh: number, isDoor: boolean, canopy: boolean) => {
      const rectH = oh * 0.72;
      addBox(root, ow + 0.24, rectH, 0.16, ox, oy - oh * 0.14, d * 0.5 + 0.02, trimStoneMat);
      addBox(root, ow, rectH, 0.18, ox, oy - oh * 0.14, d * 0.5 + 0.04, isDoor ? darkWoodMat : glassMat, false);
      // Angled gable cheeks
      const cheekLen = ow * 0.74;
      for (const sx of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(cheekLen, 0.14, 0.22), trimStoneMat);
        cheek.position.set(ox + sx * ow * 0.26, oy + rectH * 0.5 - oh * 0.02, d * 0.5 + 0.06);
        cheek.rotation.z = -sx * 0.62;
        root.add(cheek);
        if (canopy) {
          const ironCheek = new THREE.Mesh(new THREE.BoxGeometry(cheekLen + 0.25, 0.05, 0.42), ironMat);
          ironCheek.position.set(ox + sx * ow * 0.27, oy + rectH * 0.5 + 0.14, d * 0.5 + 0.22);
          ironCheek.rotation.z = -sx * 0.62;
          root.add(ironCheek);
        }
      }
    };

    // Ground floor: left pointed door + right pointed window + central lozenge cross
    addPointedOpening(x0 - 1.55, 2.05, 1.5, 3.1, true, false);
    addPointedOpening(x0 + 1.55, 2.05, 1.5, 2.8, false, false);
    // Diamond lozenge relief between GF openings
    const gfLozenge = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.16), trimStoneMat);
    gfLozenge.position.set(x0, 3.05, d * 0.5 + 0.06);
    gfLozenge.rotation.z = Math.PI * 0.25;
    root.add(gfLozenge);

    // 1st floor: continuous curved-underside balcony + 2 pointed doors with iron canopies + lozenge
    addBalcony(root, w - 0.25, 0.9, x0, 4.25, d * 0.5, trimStoneMat, ironMat, 15, true);
    addBox(root, 0.95, 0.72, 0.03, x0, 4.78, d * 0.5 + 0.89, senyeraMat, false);
    addPointedOpening(x0 - 1.55, 6.25, 1.35, 2.95, false, true);
    addPointedOpening(x0 + 1.55, 6.25, 1.35, 2.95, false, true);
    const ufLozenge = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.18), trimStoneMat);
    ufLozenge.position.set(x0, 7.25, d * 0.5 + 0.07);
    ufLozenge.rotation.z = Math.PI * 0.25;
    root.add(ufLozenge);

    // Cornice & rooftop terrace parapet piers + iron grid
    addBox(root, w + 0.14, 0.26, d + 0.45, x0, 8.95, 0.15, trimStoneMat);
    for (const px of [x0 - w * 0.46, x0, x0 + w * 0.46]) {
      addBox(root, 0.48, 1.15, 0.35, px, 9.65, d * 0.5 - 0.15, trimStoneMat);
    }
    addBox(root, w - 0.2, 0.06, 0.06, x0, 10.05, d * 0.5 - 0.15, ironMat, false);
    for (let i = -7; i <= 7; i++) {
      if (Math.abs(i) === 0 || Math.abs(i) === 7) continue;
      addBox(root, 0.04, 0.95, 0.04, x0 + i * 0.4, 9.55, d * 0.5 - 0.15, ironMat, false);
    }
  }

  // -------------------------------------------------------------------------
  // 3. CASA FRANCESC PRAT I BOSCH (Casa Bosch) — x: [-4.0 .. +3.6], w = 7.6 m, h = 13.2 m
  // -------------------------------------------------------------------------
  {
    const x0 = -0.2;
    const w = 7.6;
    const d = 12.0;
    const boschTex = makeCanvasTex(512, 512, (ctx, cw, ch) => {
      // Warm terracotta-rose stucco
      ctx.fillStyle = '#b98876';
      ctx.fillRect(0, 0, cw, ch);
      // Cream botanical tree-of-life sgraffito in center
      ctx.strokeStyle = '#eadbc8';
      ctx.fillStyle = '#eadbc8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cw * 0.5, ch * 0.68);
      ctx.lineTo(cw * 0.5, ch * 0.28);
      ctx.stroke();
      for (let k = 0; k < 4; k++) {
        const y = ch * (0.6 - k * 0.08);
        ctx.beginPath(); ctx.arc(cw * 0.5 - 26, y, 10, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cw * 0.5 + 26, y, 10, 0, Math.PI * 2); ctx.fill();
      }
      // Quatrefoil medallion "MCMXXIII"
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cw * 0.5, ch * 0.2, 46, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#c89b89';
      ctx.beginPath(); ctx.arc(cw * 0.5, ch * 0.2, 42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2e8da';
      ctx.font = 'bold 18px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MCMXXIII', cw * 0.5, ch * 0.2);
      // Cream sgraffito window surrounds
      ctx.strokeStyle = '#eadbc8';
      ctx.lineWidth = 6;
      for (const sx of [0.22, 0.78]) {
        ctx.strokeRect(cw * sx - 44, ch * 0.14, 88, 120);
        ctx.strokeRect(cw * sx - 48, ch * 0.44, 96, 130);
      }
    });
    const boschUpperMat = new THREE.MeshStandardMaterial({ map: boschTex, roughness: 0.74 });
    const boschGfMat = new THREE.MeshStandardMaterial({ color: '#6b6553', roughness: 0.8 });
    const ceramicTileMat = new THREE.MeshStandardMaterial({ color: '#3b6482', roughness: 0.45 });
    const greenRosetteMat = new THREE.MeshStandardMaterial({ color: '#2b7a53', roughness: 0.45 });

    // Ground floor (0 .. 4.1)
    addBox(root, w, 0.45, d + 0.08, x0, 0.225, 0, darkPlinthMat);
    addBox(root, w, 3.7, d, x0, 2.275, 0, boschGfMat);
    addBox(root, 1.45, 3.05, 0.18, x0, 1.85, d * 0.5 + 0.02, creamStoneMat);
    addBox(root, 1.18, 2.9, 0.15, x0, 1.8, d * 0.5 + 0.05, darkWoodMat);
    for (const sx of [-1, 1]) {
      addStandardWindow(root, x0 + sx * 2.35, 2.05, d * 0.5, 1.25, 2.05, creamStoneMat, glassMat);
    }

    // Upper 2 floors (4.1 .. 12.2)
    addBox(root, w, 8.1, d, x0, 8.15, 0, boschUpperMat);
    // 1st floor continuous balcony with ceramic underside
    addBalcony(root, w - 0.35, 0.9, x0, 4.2, d * 0.5, ceramicTileMat, ironMat, 19, true);
    for (const sx of [-1, 1]) {
      const bx = x0 + sx * 2.15;
      // 1F balcony door
      addStandardWindow(root, bx, 5.75, d * 0.5, 1.2, 2.55, creamStoneMat, glassMat, shutterCreamMat);
      // 2F individual balcony + door
      addBalcony(root, 2.1, 0.78, bx, 8.2, d * 0.5, ceramicTileMat, ironMat, 7, true);
      addStandardWindow(root, bx, 9.65, d * 0.5, 1.15, 2.35, creamStoneMat, glassMat, shutterCreamMat);
    }

    // Stepped top crest, corbel brackets & 3 green ceramic rosettes
    addBox(root, w + 0.1, 0.28, d + 0.4, x0, 12.34, 0.12, creamStoneMat);
    addBox(root, 3.1, 0.85, 0.35, x0, 12.82, d * 0.5 - 0.15, creamStoneMat);
    for (const sx of [-1, 1]) {
      addBox(root, 0.38, 0.95, 0.32, x0 + sx * 1.35, 11.95, d * 0.5 + 0.12, creamStoneMat);
    }
    for (const rx of [-0.55, 0, 0.55]) {
      const ros = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 8), greenRosetteMat);
      ros.rotation.x = Math.PI * 0.5;
      ros.position.set(x0 + rx, 12.75 + (rx === 0 ? 0.22 : 0), d * 0.5 + 0.04);
      root.add(ros);
    }
  }

  // -------------------------------------------------------------------------
  // 4. DROGUERIA BOTER (c/ de Mar, 71) — x: [+3.6 .. +10.8], w = 7.2 m, h = 12.0 m
  // -------------------------------------------------------------------------
  {
    const x0 = 7.2;
    const w = 7.2;
    const d = 12.0;
    const emeraldMat = new THREE.MeshStandardMaterial({ color: '#1e7a4c', roughness: 0.55 });
    const boterSignTex = makeCanvasTex(512, 84, (ctx, cw, ch) => {
      ctx.fillStyle = '#111315';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, cw - 8, ch - 8);
      ctx.fillStyle = '#e5c158';
      ctx.font = 'bold 34px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('71   DROGUERIA BOTER   71', cw / 2, ch / 2 + 2);
    });
    const boterSignMat = new THREE.MeshStandardMaterial({ map: boterSignTex, roughness: 0.4 });
    const canopyGlassMat = new THREE.MeshStandardMaterial({
      color: '#cfe8df',
      roughness: 0.25,
      metalness: 0.2,
    });
    const boterUpperMat = new THREE.MeshStandardMaterial({ color: '#e2d8c5', roughness: 0.8 });

    // Ground floor (0 .. 4.2)
    addBox(root, w, 4.2, d, x0, 2.1, 0, boterUpperMat);
    // Emerald green surround
    addBox(root, 6.2, 3.65, 0.24, x0, 1.825, d * 0.5 + 0.04, emeraldMat);
    // Black & gold fascia sign
    addBox(root, 6.0, 0.58, 0.28, x0, 3.35, d * 0.5 + 0.14, boterSignMat);
    // Arched scalloped glass canopy (ràfec)
    const canopyArch = new THREE.Mesh(
      new THREE.CylinderGeometry(2.85, 2.85, 0.22, 12, 1, false, -Math.PI * 0.5, Math.PI),
      emeraldMat
    );
    canopyArch.rotation.x = -Math.PI * 0.5;
    canopyArch.scale.set(1.05, 1, 0.38);
    canopyArch.position.set(x0, 3.62, d * 0.5 + 0.16);
    root.add(canopyArch);
    // Scalloped white glass petals along canopy rim
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI;
      const px = x0 - Math.cos(a) * 2.9;
      const py = 3.62 + Math.sin(a) * 1.05;
      const petal = addBox(root, 0.56, 0.08, 0.55, px, py, d * 0.5 + 0.38, canopyGlassMat, false);
      petal.rotation.z = a - Math.PI * 0.5;
    }

    // Honey-oak timber shopfront & recessed arched entrance
    addBox(root, 5.4, 2.85, 0.22, x0, 1.45, d * 0.5 + 0.08, honeyWoodMat);
    // Central recessed doorway
    addBox(root, 1.55, 2.6, 0.35, x0, 1.3, d * 0.5 - 0.05, darkWoodMat);
    addBox(root, 1.1, 2.3, 0.12, x0, 1.2, d * 0.5 - 0.12, glassMat, false);
    // Flanking display windows
    for (const sx of [-1, 1]) {
      addBox(root, 1.65, 2.0, 0.14, x0 + sx * 1.8, 1.75, d * 0.5 + 0.14, glassMat, false);
      addBox(root, 1.75, 0.65, 0.18, x0 + sx * 1.8, 0.38, d * 0.5 + 0.14, creamStoneMat);
    }

    // Upper 2 floors (4.2 .. 12.0)
    addBox(root, w, 7.8, d, x0, 8.1, 0, boterUpperMat);
    for (const sx of [-1, 1]) {
      const bx = x0 + sx * 1.75;
      addBalcony(root, 2.1, 0.72, bx, 4.35, d * 0.5, creamStoneMat, ironMat, 7);
      addStandardWindow(root, bx, 5.85, d * 0.5, 1.15, 2.35, creamStoneMat, glassMat, shutterCreamMat);
      addBalcony(root, 2.1, 0.72, bx, 8.15, d * 0.5, creamStoneMat, ironMat, 7);
      addStandardWindow(root, bx, 9.65, d * 0.5, 1.15, 2.25, creamStoneMat, glassMat, shutterCreamMat);
    }
    addBox(root, w + 0.14, 0.35, d + 0.35, x0, 12.0, 0.1, creamStoneMat);
  }

  // -------------------------------------------------------------------------
  // 5. FARMÀCIA SERENTILL (c/ de Mar, 23) — x: [+10.8 .. +18.0], w = 7.2 m, h = 12.2 m
  // -------------------------------------------------------------------------
  {
    const x0 = 14.4;
    const w = 7.2;
    const d = 12.0;
    const creamMarbleMat = new THREE.MeshStandardMaterial({ color: '#e4d5b8', roughness: 0.35 });
    const blackMarbleMat = new THREE.MeshStandardMaterial({ color: '#202428', roughness: 0.3 });
    const mahoganyMat = new THREE.MeshStandardMaterial({ color: '#452016', roughness: 0.45 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: '#6b532e', roughness: 0.4, metalness: 0.65 });
    const lanternGlassMat = new THREE.MeshStandardMaterial({
      color: '#f4c97a',
      emissive: '#a86f22',
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    const serentillSignTex = makeCanvasTex(512, 84, (ctx, cw, ch) => {
      ctx.fillStyle = '#e4d5b8';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = '#bfa87f';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, cw - 8, ch - 8);
      // Number medallions
      for (const nx of [44, cw - 44]) {
        ctx.strokeStyle = '#9c7a32';
        ctx.beginPath(); ctx.arc(nx, ch / 2, 24, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#9c7a32';
        ctx.font = 'bold 24px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('23', nx, ch / 2 + 1);
      }
      ctx.fillStyle = '#9c7a32';
      ctx.font = 'italic bold 36px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Farmacia Serentill', cw / 2, ch / 2 + 2);
    });
    const serentillSignMat = new THREE.MeshStandardMaterial({ map: serentillSignTex, roughness: 0.35 });
    const salmonUpperMat = new THREE.MeshStandardMaterial({ color: '#d8b498', roughness: 0.8 });

    // Ground floor (0 .. 4.2)
    addBox(root, w, 4.2, d, x0, 2.1, 0, salmonUpperMat);
    // Black marble plinth & veined cream marble pilasters (open center for recessed portico)
    for (const sx of [-1, 1]) {
      addBox(root, 1.05, 0.72, 0.28, x0 + sx * 2.65, 0.36, d * 0.5 + 0.06, blackMarbleMat);
      addBox(root, 1.05, 2.65, 0.24, x0 + sx * 2.65, 2.04, d * 0.5 + 0.04, creamMarbleMat);
    }
    // Fascia sign "23 Farmacia Serentill 23"
    addBox(root, 6.35, 0.68, 0.28, x0, 3.58, d * 0.5 + 0.08, serentillSignMat);

    // Deeply recessed mahogany portico + display bays
    addBox(root, 4.3, 3.1, 0.24, x0, 1.62, d * 0.5 - 0.12, mahoganyMat);
    addBox(root, 1.45, 2.7, 0.2, x0, 1.42, d * 0.5 - 0.02, glassMat, false);
    addBox(root, 1.62, 0.18, 0.24, x0, 2.85, d * 0.5 - 0.01, mahoganyMat);
    for (const sx of [-1, 1]) {
      // Display bay glass
      addBox(root, 1.15, 2.15, 0.16, x0 + sx * 1.5, 1.85, d * 0.5 + 0.01, glassMat, false);
      addBox(root, 1.2, 0.62, 0.18, x0 + sx * 1.5, 0.38, d * 0.5 + 0.02, blackMarbleMat);
      // Hexagonal bronze & stained-glass lanterns on marble pilasters
      const lx = x0 + sx * 2.65;
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 6), lanternGlassMat);
      lantern.position.set(lx, 2.45, d * 0.5 + 0.26);
      root.add(lantern);
      addBox(root, 0.52, 0.1, 0.52, lx, 2.84, d * 0.5 + 0.26, bronzeMat, false);
      addBox(root, 0.52, 0.1, 0.52, lx, 2.06, d * 0.5 + 0.26, bronzeMat, false);
    }

    // Upper 2 floors (4.2 .. 12.2)
    addBox(root, w, 8.0, d, x0, 8.2, 0, salmonUpperMat);
    for (const sx of [-1, 1]) {
      const bx = x0 + sx * 1.75;
      addBalcony(root, 2.1, 0.74, bx, 4.35, d * 0.5, creamStoneMat, ironMat, 7);
      addStandardWindow(root, bx, 5.85, d * 0.5, 1.15, 2.35, creamStoneMat, glassMat, shutterCreamMat);
      addBalcony(root, 2.1, 0.74, bx, 8.25, d * 0.5, creamStoneMat, ironMat, 7);
      addStandardWindow(root, bx, 9.75, d * 0.5, 1.15, 2.25, creamStoneMat, glassMat, shutterCreamMat);
    }
    addBox(root, w + 0.16, 0.38, d + 0.4, x0, 12.2, 0.12, creamStoneMat);
  }

  // Rear (-Z) subtle windows across the 5-townhouse row so rear view isn't blank
  const rearXs = [-16.0, -12.4, -8.6, -5.8, -2.1, 1.7, 5.4, 9.0, 12.6, 16.2];
  for (const rx of rearXs) {
    addBox(root, 1.0, 1.55, 0.12, rx, 5.8, -6.02, glassMat, false);
    addBox(root, 1.0, 1.45, 0.12, rx, 9.5, -6.02, glassMat, false);
  }
  // Party-wall divider strips on rear & roof
  for (const px of [-10.4, -4.0, 3.6, 10.8]) {
    addBox(root, 0.22, 10.6, 0.24, px, 5.3, -6.02, rearWallMat, false);
  }

  return optimizeLandmarkGroup(root);
}
