import * as THREE from 'three';
import { makeCanvasTex, makeBrickTexture } from './LandmarkHelpers';

/**
 * Institut La Llauna (Badalona) — 1:1 metric model.
 * Original modernist factory "Fàbrica Gottardo de Andreis" (1905–1922, Joan Amigó i Barriga)
 * rehabilitated into a secondary school (1984–1986, Enric Miralles & Carme Pinós).
 *
 * Local axes (centered at plot bbox center (961.5, 171.2), rotY = -0.731):
 *   -X (x = -44.5): Carrer de la Indústria (iconic 3-arch Secessionist facade)
 *   +X (x = +43.5): Carrer d'Eduard Maristany / Railway (3-gable facade + Lluís Brú mosaic oculi)
 *   -Z (z = -15.5): Carrer de Sagunt (88m industrial elevation + Pinós/Miralles open ground porch)
 *   +Z (z = +9.5..+15.5): Interior courtyard wing & Pinós/Miralles glazed extension
 */
export function createLaLlauna(): THREE.Group {
  const g = new THREE.Group();

  // --- Procedural textures ---
  const rusticTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#a38962';
    ctx.fillRect(0, 0, w, h);
    const rows = 10;
    const cols = 6;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const off = r % 2 === 0 ? 0 : cw * 0.5;
      const isBand = r % 2 === 1;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        const n = Math.sin(r * 13.7 + c * 7.3) * 0.5 + 0.5;
        ctx.fillStyle = isBand
          ? (n > 0.5 ? '#cbb38a' : '#c0a67b')
          : (n > 0.5 ? '#b79a6e' : '#aa8d61');
        ctx.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 3);
        ctx.fillStyle = 'rgba(255,245,220,0.16)';
        ctx.fillRect(x + 2, y + 2, cw - 4, 3);
      }
    }
  }, 6, 3);

  const stuccoTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cca07e';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) {
      const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 78.233) * 0.5 + 0.5) * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,215,0.08)' : 'rgba(110,70,45,0.07)';
      ctx.fillRect(x, y, 4, 4);
    }
  }, 4, 2);

  const windowTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1e2f3d';
    ctx.fillRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(130,175,205,0.28)');
    grad.addColorStop(0.5, 'rgba(60,95,120,0.12)');
    grad.addColorStop(1, 'rgba(20,35,48,0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e8e2d5';
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.33, 0); ctx.lineTo(w * 0.33, h);
    ctx.moveTo(w * 0.67, 0); ctx.lineTo(w * 0.67, h);
    ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5);
    ctx.stroke();
  });

  const grilleTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#19232c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3f4750';
    ctx.lineWidth = 4;
    for (let x = 16; x < w; x += 18) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 24; y < h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  });

  const mosaicTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.46;
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.25, 0, Math.PI * 2); ctx.fill();
  });

  const skylightTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#89b4c9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2d3748';
    ctx.lineWidth = 4;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }, 10, 3);

  const brickTex = makeBrickTexture('#a44c38', '#d2c5b0', 6, 3);

  // --- Materials ---
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#cbb999', roughness: 0.88 });
  const rusticMat = new THREE.MeshStandardMaterial({ map: rusticTex, roughness: 0.9 });
  const stuccoMat = new THREE.MeshStandardMaterial({ map: stuccoTex, roughness: 0.84 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#dccab0', roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#7a756c', roughness: 0.92 });
  const winMat = new THREE.MeshStandardMaterial({ map: windowTex, roughness: 0.28, metalness: 0.25 });
  const grilleMat = new THREE.MeshStandardMaterial({ map: grilleTex, roughness: 0.45, metalness: 0.4 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#2b3137', roughness: 0.48, metalness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    map: skylightTex,
    color: '#a8d5e5',
    roughness: 0.2,
    metalness: 0.2,
    transparent: true,
    opacity: 0.72,
  });
  const mosaicMat = new THREE.MeshStandardMaterial({ map: mosaicTex, roughness: 0.35 });
  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.88 });

  const addBox = (
    w: number, h: number, d: number,
    x: number, y: number, z: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    g.add(m);
    return m;
  };

  // --- Footprint constants ---
  // Main historic block: x in [-44.5, +43.5] (88m), z in [-15.5, +9.5] (25m), center (-0.5, -3.0)
  const xMin = -44.5;
  const xMax = 43.5;
  const lenX = xMax - xMin; // 88m
  const cx = (xMin + xMax) * 0.5; // -0.5
  const zMin = -15.5;
  const zMax = 9.5;
  const lenZ = zMax - zMin; // 25m
  const cz = (zMin + zMax) * 0.5; // -3.0

  // 1. Main Structural Massing (3 vertical registers)
  // Plinth (0 .. 1.4m), recessed slightly along Sagunt porch [-24..+24]
  addBox(lenX, 1.4, lenZ, cx, 0.7, cz, plinthMat);

  // Lower rusticated stone block (1.4 .. 7.8m)
  // Recessed porch zone on Sagunt (-Z) between x = -22 and +22
  addBox(22.5, 6.4, lenZ, -33.25, 4.6, cz, rusticMat); // NW end block
  addBox(21.5, 6.4, lenZ, 32.75, 4.6, cz, rusticMat);  // SE end block
  // Central block: ground floor recessed by 2.4m on Sagunt (-Z) for open porch, upper floor overhangs
  addBox(44.0, 2.8, lenZ - 2.4, -0.5, 2.8, cz + 1.2, rusticMat);
  addBox(44.0, 3.6, lenZ, -0.5, 6.0, cz, rusticMat);

  // Horizontal decorative frieze/cornice at y = 7.8 .. 8.3m
  addBox(lenX + 0.4, 0.5, lenZ + 0.4, cx, 8.05, cz, trimMat);

  // Second-floor gallery recessed glazing band (y = 8.3 .. 9.8m)
  addBox(lenX - 0.3, 1.5, lenZ - 0.3, cx, 9.05, cz, grilleMat);

  // Upper roundel cornice band (y = 9.8 .. 10.3m)
  addBox(lenX + 0.3, 0.5, lenZ + 0.3, cx, 10.05, cz, trimMat);

  // Upper stuccoed attic (y = 10.3 .. 13.2m)
  addBox(lenX, 2.9, lenZ, cx, 11.75, cz, stuccoMat);

  // Flat roof deck & parapet coping
  addBox(lenX - 0.4, 0.25, lenZ - 0.4, cx, 13.22, cz, roofMat, false, true);
  addBox(lenX + 0.3, 0.35, 0.35, cx, 13.35, zMin, trimMat);
  addBox(lenX + 0.3, 0.35, 0.35, cx, 13.35, zMax, trimMat);

  // 2. Pinós & Miralles Open Ground Porch on Carrer de Sagunt (z = zMin, x in [-21, +21])
  for (let px = -20; px <= 20; px += 5) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.2, 8), steelMat);
    col.position.set(px, 2.1, zMin + 0.45);
    col.castShadow = true;
    g.add(col);
  }
  // Angled cantilevered steel-and-glass entrance canopy at main Sagunt entrance
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.14, 3.4), glassMat);
  canopy.position.set(-1.5, 3.9, zMin - 1.3);
  canopy.rotation.x = 0.12;
  g.add(canopy);
  addBox(13.7, 0.18, 0.2, -1.5, 4.1, zMin - 0.05, steelMat);
  addBox(13.7, 0.14, 0.2, -1.5, 3.7, zMin - 2.95, steelMat);

  // 3. Pinós & Miralles Central Glass Skylight Roof (x in [-40, +39], z in [-8.5, +2.5])
  const skyLen = 79;
  const skyZ = -3.0;
  // Curb & two pitched translucent glass slopes meeting cleanly at y = 15.1m
  addBox(skyLen + 0.4, 0.35, 11.4, -0.5, 13.38, skyZ, trimMat);
  const halfSpan = 5.6;
  const rise = 1.65;
  const slopeW = Math.hypot(halfSpan, rise);
  const pitch = Math.atan2(rise, halfSpan);
  const slope1 = new THREE.Mesh(new THREE.BoxGeometry(skyLen, 0.1, slopeW), glassMat);
  slope1.position.set(-0.5, 13.55 + rise * 0.5, skyZ - halfSpan * 0.5);
  slope1.rotation.x = -pitch;
  g.add(slope1);
  const slope2 = new THREE.Mesh(new THREE.BoxGeometry(skyLen, 0.1, slopeW), glassMat);
  slope2.position.set(-0.5, 13.55 + rise * 0.5, skyZ + halfSpan * 0.5);
  slope2.rotation.x = pitch;
  g.add(slope2);
  // Ridge beam & exposed steel trusses
  addBox(skyLen + 0.4, 0.24, 0.24, -0.5, 13.55 + rise, skyZ, steelMat);
  for (let tx = -38; tx <= 38; tx += 9.5) {
    addBox(0.2, 0.2, 11.2, tx, 13.5, skyZ, steelMat);
    addBox(0.16, rise, 0.16, tx, 13.5 + rise * 0.5, skyZ, steelMat);
  }

  // 4. SW Courtyard Wing Extension (matching bld 143 vertices 5,6,7: x in [-17.5, +14.5], z in [+9.5, +15.5])
  addBox(32.0, 1.4, 6.0, -1.5, 0.7, 12.5, plinthMat);
  addBox(32.0, 7.0, 6.0, -1.5, 4.9, 12.5, brickMat);
  addBox(32.0, 4.2, 6.0, -1.5, 10.5, 12.5, stuccoMat);
  addBox(32.2, 0.3, 6.2, -1.5, 12.65, 12.5, trimMat);
  // Glazed classroom curtain wall + steel brise-soleil with diagonal tie-rods on +Z courtyard face
  for (let wx = -14; wx <= 11; wx += 5) {
    addBox(3.4, 2.6, 0.12, wx, 3.2, 15.52, winMat, false, false);
    addBox(3.4, 2.6, 0.12, wx, 6.6, 15.52, winMat, false, false);
    addBox(3.4, 2.0, 0.12, wx, 10.4, 15.52, winMat, false, false);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 0.1), steelMat);
    strut.position.set(wx + 2.2, 9.5, 16.3);
    strut.rotation.x = -0.65;
    g.add(strut);
  }
  addBox(32.4, 0.16, 2.0, -1.5, 8.6, 16.4, steelMat);

  // 5. Iconic 3-Bay Secessionist Facade Helper (used on -X Indústria & +X Eduard Maristany)
  const buildEndFacade = (xPos: number, dir: -1 | 1, isMaristany: boolean) => {
    const faceX = xPos + dir * 0.12;
    const bayZ = [-11.3, -3.0, 5.3]; // 3 symmetric bays across 25m width

    // 7 ground-floor barred windows (2 + 3 + 2 rhythm)
    const gfZs = [-13.1, -9.5, -5.8, -3.0, -0.2, 3.5, 7.1];
    for (const wz of gfZs) {
      addBox(0.14, 2.3, 1.85, faceX, 2.9, wz, grilleMat, false, false);
      addBox(0.22, 0.18, 2.05, faceX, 1.72, wz, trimMat, false, false);
    }
    // Stringcourse at y = 4.55m
    addBox(0.28, 0.25, lenZ + 0.2, xPos + dir * 0.08, 4.55, cz, trimMat);

    // 3 tripartite first-floor windows
    for (const bz of bayZ) {
      addBox(0.14, 2.1, 3.8, faceX, 6.1, bz, winMat, false, false);
      // Flanking mullions
      addBox(0.22, 2.2, 0.22, faceX, 6.1, bz - 1.15, trimMat, false, false);
      addBox(0.22, 2.2, 0.22, faceX, 6.1, bz + 1.15, trimMat, false, false);
    }

    // Corner spiral volutes on the 8.05m cornice
    for (const vz of [zMin - 0.1, zMax + 0.1]) {
      const vol = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.55, 8), trimMat);
      vol.rotation.z = Math.PI / 2;
      vol.position.set(xPos + dir * 0.15, 8.05, vz);
      g.add(vol);
    }

    // 2nd-floor colonnette gallery (23 colonnettes + 23 roundels above)
    for (let i = 0; i < 23; i++) {
      const pz = zMin + 0.7 + (i * (lenZ - 1.4)) / 22;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.5, 6), trimMat);
      col.position.set(xPos + dir * 0.16, 9.05, pz);
      g.add(col);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 8), trimMat);
      disc.rotation.z = Math.PI / 2;
      disc.position.set(xPos + dir * 0.18, 10.05, pz);
      g.add(disc);
    }

    // Upper attic: 3 arched clerestory windows (or Lluís Brú mosaic oculi on Maristany side)
    for (const bz of bayZ) {
      addBox(0.14, 1.45, 3.6, faceX, 11.75, bz, winMat, false, false);
      addBox(0.22, 0.22, 3.85, faceX, 10.95, bz, trimMat, false, false);
      if (isMaristany) {
        // Lluís Brú ceramic mosaic medallion above each bay
        const oculus = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.18, 14), mosaicMat);
        oculus.rotation.z = Math.PI / 2;
        oculus.position.set(xPos + dir * 0.16, 13.5, bz);
        g.add(oculus);
      }
    }

    // 4 Secessionist lyre/floral relief motifs between & flanking the 3 upper bays
    for (const lz of [-15.1, -7.15, 1.15, 9.1]) {
      addBox(0.16, 2.1, 0.24, faceX, 11.4, lz, trimMat, false, false);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.09, 4, 8), trimMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(xPos + dir * 0.14, 12.15, lz);
      g.add(ring);
    }

    // 3 stepped-shoulder semicircular parapet gables (y = 13.2 .. 15.4m), matching ref1.jpg
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-3.75, 0);
    gableShape.lineTo(-3.75, 0.65);
    gableShape.lineTo(-3.2, 0.65);
    gableShape.lineTo(-3.2, 0.95);
    gableShape.absarc(0, 0.95, 3.2, Math.PI, 0, true);
    gableShape.lineTo(3.2, 0.65);
    gableShape.lineTo(3.75, 0.65);
    gableShape.lineTo(3.75, 0);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.46, bevelEnabled: false });
    gableGeo.rotateY(Math.PI / 2);

    for (const bz of bayZ) {
      const gable = new THREE.Mesh(gableGeo, stuccoMat);
      gable.position.set(dir > 0 ? xPos - 0.46 : xPos, 13.18, bz);
      gable.castShadow = true;
      gable.receiveShadow = true;
      g.add(gable);
    }

    // 2 square floral relief plaques between the 3 gables
    for (const pz of [-7.15, 1.15]) {
      addBox(0.54, 1.15, 1.15, xPos - dir * 0.22, 13.72, pz, trimMat);
    }
  };

  buildEndFacade(xMin, -1, false); // NW: Carrer de la Indústria (ref1.jpg)
  buildEndFacade(xMax, 1, true);   // SE: Carrer d'Eduard Maristany (Lluís Brú mosaics)

  // 6. Long Industrial Elevations along Carrer de Sagunt (z = zMin) & SW Courtyard (z = zMax)
  for (let bx = -39; bx <= 39; bx += 7.8) {
    // Sagunt (-Z) elevation
    addBox(4.2, 2.2, 0.14, bx, 6.1, zMin - 0.08, winMat, false, false);
    addBox(4.2, 1.5, 0.14, bx, 11.75, zMin - 0.08, winMat, false, false);
    if (Math.abs(bx) > 23) {
      addBox(3.6, 2.3, 0.14, bx, 2.9, zMin - 0.08, grilleMat, false, false);
    }
    addBox(0.55, 6.4, 0.22, bx + 3.9, 4.6, zMin - 0.05, trimMat);

    // SW Courtyard (+Z) elevation (skipping central brick wing x in [-18, +15])
    if (bx < -19 || bx > 16) {
      addBox(3.6, 2.3, 0.14, bx, 2.9, zMax + 0.08, grilleMat, false, false);
      addBox(4.2, 2.2, 0.14, bx, 6.1, zMax + 0.08, winMat, false, false);
      addBox(4.2, 1.5, 0.14, bx, 11.75, zMax + 0.08, winMat, false, false);
      addBox(0.55, 6.4, 0.22, bx + 3.9, 4.6, zMax + 0.05, trimMat);
    }
  }

  // Continuous 2nd-floor gallery mullions along Sagunt (-Z) and SW Courtyard (+Z)
  for (let gx = -43; gx <= 42; gx += 1.4) {
    const colS = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 6), trimMat);
    colS.position.set(gx, 9.05, zMin + 0.02);
    g.add(colS);
    if (gx < -18 || gx > 15) {
      const colC = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 6), trimMat);
      colC.position.set(gx, 9.05, zMax - 0.02);
      g.add(colC);
    }
  }

  return g;
}
