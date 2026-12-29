import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

/**
 * Col·legi Maristes Champagnat de Badalona (Col·legi del Sagrat Cor, 1901–1903, Joan Amigó i Barriga).
 * 1:1 metric scale, centered at (0, 0, 0), ground base at y = 0.
 * Local +Z faces Carrer del Temple (historic Modernist rose-pink & cream facade);
 * Local -Z faces Carrer del Pare Claret (school courtyard / pati escolar & secondary classroom wing).
 */
export function createMaristes(): THREE.Group {
  const g = new THREE.Group();

  // --- Procedural textures ---
  const roseStuccoTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b45c67';
    ctx.fillRect(0, 0, w, h);
    // Subtle ashlar-like stucco joints & tonal variation visible in close-ups
    ctx.strokeStyle = 'rgba(130, 52, 62, 0.22)';
    ctx.lineWidth = 1.5;
    const rows = 8;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      const off = r % 2 === 0 ? 0 : 32;
      for (let x = off; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + rh);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 450; i++) {
      const x = (Math.sin(i * 73.1) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 41.7) * 0.5 + 0.5) * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,225,0.05)' : 'rgba(90,30,38,0.06)';
      ctx.fillRect(x, y, 4, 4);
    }
  }, 3, 2);

  const creamStuccoTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#dfd5c2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(165, 152, 132, 0.25)';
    ctx.lineWidth = 1.2;
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let i = 0; i < 300; i++) {
      const x = (Math.sin(i * 31.3) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 67.9) * 0.5 + 0.5) * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,245,0.07)' : 'rgba(120,105,85,0.05)';
      ctx.fillRect(x, y, 3, 3);
    }
  }, 2, 2);

  const metalRoofTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#74564e';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 12) {
      ctx.fillStyle = 'rgba(255,235,225,0.14)';
      ctx.fillRect(x, 0, 2, h);
      ctx.fillStyle = 'rgba(35,22,18,0.28)';
      ctx.fillRect(x + 2, 0, 2, h);
    }
  }, 6, 3);

  const courtTex = makeCanvasTex(512, 256, (ctx, w, h) => {
    // Warm schoolyard concrete / sports court
    ctx.fillStyle = '#c4baa6';
    ctx.fillRect(0, 0, w, h);
    // Inner futsal/basketball court
    ctx.fillStyle = '#5f7d6e';
    ctx.fillRect(48, 28, w - 96, h - 56);
    ctx.strokeStyle = '#f4f1ea';
    ctx.lineWidth = 4;
    ctx.strokeRect(54, 34, w - 108, h - 68);
    // Center line & circle
    ctx.beginPath();
    ctx.moveTo(w / 2, 34);
    ctx.lineTo(w / 2, h - 34);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 28, 0, Math.PI * 2);
    ctx.stroke();
    // Penalty / key arcs
    ctx.strokeRect(54, h / 2 - 36, 48, 72);
    ctx.strokeRect(w - 102, h / 2 - 36, 48, 72);
  });

  // --- Shared Materials ---
  const roseMat = new THREE.MeshStandardMaterial({ map: roseStuccoTex, roughness: 0.82 });
  const creamMat = new THREE.MeshStandardMaterial({ map: creamStuccoTex, roughness: 0.78 });
  const creamTrimMat = new THREE.MeshStandardMaterial({ color: '#e6dcc9', roughness: 0.74 });
  const sageFrameMat = new THREE.MeshStandardMaterial({ color: '#6b9d8f', roughness: 0.52, metalness: 0.08 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#2b4758', roughness: 0.18, metalness: 0.45 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#202328', roughness: 0.45, metalness: 0.65 });
  const roofMat = new THREE.MeshStandardMaterial({ map: metalRoofTex, roughness: 0.55, metalness: 0.35 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#3b3230', roughness: 0.5, metalness: 0.55 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#a8b0b8', roughness: 0.32, metalness: 0.82 });
  const louverMat = new THREE.MeshStandardMaterial({ color: '#6d7873', roughness: 0.72 });
  const yardMat = new THREE.MeshStandardMaterial({ color: '#cbc2b0', roughness: 0.9 });
  const courtMat = new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.86 });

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

  // =========================================================================
  // 1. SCHOOLYARD / PATI ESCOLAR BASE (46m x 42m)
  // =========================================================================
  addBox(46, 0.18, 42, 0, 0.09, 0, yardMat, false, true);
  // Painted sports court in the central-east courtyard
  addBox(24, 0.04, 14, 7, 0.2, -5.5, courtMat, false, true);

  // =========================================================================
  // 2. HISTORIC MODERNIST BUILDING (Front Wing: X = -20..+18, Z = +5..+20)
  //    3-bay main wing (X = -20..+8, H = 12.6m) + 1-bay right pavilion (X = +8..+18, H = 15.0m)
  // =========================================================================
  const frontZ = 20.0;
  const pavFrontZ = 20.3;
  const wingDepth = 14.6;
  const wingCenterZ = frontZ - wingDepth / 2; // 12.7

  // Main 3-bay body
  addBox(28.0, 12.4, wingDepth, -6.0, 6.2, wingCenterZ, roseMat);
  // Right taller pavilion (projects 0.3m forward)
  addBox(10.0, 13.6, wingDepth + 0.3, 13.0, 6.8, wingCenterZ + 0.15, roseMat);

  // Cream stone plinth (zócalo) along front & sides of historic building
  addBox(28.2, 2.25, wingDepth + 0.2, -6.0, 1.125, wingCenterZ, creamMat);
  addBox(10.2, 2.25, wingDepth + 0.5, 13.0, 1.125, wingCenterZ + 0.15, creamMat);

  // Pitched brownish-bronze metal roof behind main parapet (ridge at rear, sloping to front)
  const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(27.6, 0.28, 12.8), roofMat);
  mainRoof.position.set(-6.0, 12.35, wingCenterZ - 0.1);
  mainRoof.rotation.x = 0.22;
  mainRoof.castShadow = true;
  mainRoof.receiveShadow = true;
  g.add(mainRoof);

  const pavRoof = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.28, 12.6), roofMat);
  pavRoof.position.set(13.0, 13.1, wingCenterZ - 0.1);
  pavRoof.rotation.x = 0.18;
  pavRoof.castShadow = true;
  pavRoof.receiveShadow = true;
  g.add(pavRoof);

  // Side parapet walls along the roof slope so the roof sits tucked inside
  addBox(0.45, 1.5, 14.4, 17.8, 13.5, wingCenterZ, roseMat);
  addBox(0.45, 1.3, 14.4, -19.8, 12.6, wingCenterZ, roseMat);

  // Rooftop mechanical/skylight box & stainless steel vent chimneys (visible in ref1.jpg)
  addBox(4.2, 1.3, 3.2, 12.8, 14.2, wingCenterZ - 1.5, darkMetalMat);
  for (const cx of [-16.5, -15.6, -12.8, -11.9]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.2, 8), steelMat);
    pipe.position.set(cx, 13.8, wingCenterZ - 2.2);
    pipe.castShadow = true;
    g.add(pipe);
  }
  const smallChimney = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 0.5), darkMetalMat);
  smallChimney.position.set(-1.2, 13.6, wingCenterZ - 1.0);
  g.add(smallChimney);

  // =========================================================================
  // 3. FRONT FACADE DETAILS (Carrer del Temple, Z = +20.0, facing +Z)
  // =========================================================================
  const bayCenters = [-15.2, -6.0, 3.2]; // 3 main bays (each ~9.2m wide)
  const pilasterXs = [-19.8, -10.6, -1.4, 7.8, 17.8]; // 5 vertical cream pilasters

  // Vertical cream pilasters + sculpted floral capitals
  for (const px of pilasterXs) {
    const isPav = px >= 7.8;
    const pz = isPav ? pavFrontZ : frontZ;
    const pH = isPav ? 13.4 : 12.1;
    addBox(1.15, pH, 0.35, px, pH / 2, pz + 0.12, creamMat);
    // Flared Modernist floral capital
    addBox(1.65, 1.15, 0.45, px, isPav ? 11.9 : 11.1, pz + 0.18, creamTrimMat);
    addBox(2.2, 0.55, 0.42, px, isPav ? 12.25 : 11.45, pz + 0.16, creamTrimMat);
    // Lower pedestal band
    addBox(1.32, 0.45, 0.42, px, 4.9, pz + 0.16, creamTrimMat);
  }

  // Main wing cornice + dentils + continuous floral frieze + 3 acroteria finials
  addBox(28.4, 0.65, 0.55, -6.0, 12.15, frontZ + 0.22, creamTrimMat);
  addBox(27.8, 0.55, 0.22, -6.0, 11.45, frontZ + 0.1, creamTrimMat);
  for (let dx = -19.0; dx <= 7.0; dx += 1.0) {
    addBox(0.28, 0.28, 0.24, dx, 11.72, frontZ + 0.28, creamTrimMat, false, false);
  }
  for (const fx of bayCenters) {
    // Stepped floral acroterion on top of parapet
    addBox(1.8, 0.55, 0.32, fx, 12.7, frontZ + 0.18, creamTrimMat);
    addBox(0.75, 0.45, 0.36, fx, 13.1, frontZ + 0.2, creamTrimMat);
  }

  // Helper: Sage-green multi-pane French balcony door + cream floral pediment
  const addFrenchBalconyDoor = (x: number, yBottom: number, w: number, h: number, z: number) => {
    // Cream surround
    addBox(w + 0.55, h + 0.45, 0.18, x, yBottom + h / 2, z + 0.04, creamTrimMat);
    // Sculpted floral pediment crest above lintel
    addBox(w + 0.9, 0.45, 0.24, x, yBottom + h + 0.42, z + 0.1, creamTrimMat);
    addBox(0.85, 0.48, 0.28, x, yBottom + h + 0.72, z + 0.12, creamTrimMat);
    // Glass pane
    addBox(w - 0.18, h - 0.18, 0.08, x, yBottom + h / 2, z + 0.12, glassMat, false, false);
    // Sage-green outer frame & mullions
    addBox(w, 0.14, 0.14, x, yBottom + h - 0.07, z + 0.14, sageFrameMat, false, false);
    addBox(w, 0.14, 0.14, x, yBottom + 0.07, z + 0.14, sageFrameMat, false, false);
    addBox(0.14, h, 0.14, x - w / 2 + 0.07, yBottom + h / 2, z + 0.14, sageFrameMat, false, false);
    addBox(0.14, h, 0.14, x + w / 2 - 0.07, yBottom + h / 2, z + 0.14, sageFrameMat, false, false);
    addBox(0.12, h, 0.14, x, yBottom + h / 2, z + 0.14, sageFrameMat, false, false);
    for (let r = 1; r <= 3; r++) {
      addBox(w - 0.14, 0.07, 0.12, x, yBottom + (h * r) / 4, z + 0.14, sageFrameMat, false, false);
    }
  };

  // Helper: Circular oculus window with cream drop-molding
  const addOculus = (x: number, y: number, z: number) => {
    // Cream drop-shield behind oculus
    addBox(2.2, 2.3, 0.16, x, y - 0.25, z + 0.05, creamTrimMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.16, 6, 12), creamTrimMat);
    ring.position.set(x, y, z + 0.16);
    g.add(ring);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.1, 10), glassMat);
    glass.rotation.x = Math.PI / 2;
    glass.position.set(x, y, z + 0.12);
    g.add(glass);
    // Horizontal sage transom bar
    addBox(1.1, 0.1, 0.14, x, y, z + 0.16, sageFrameMat, false, false);
  };

  // Helper: Wrought-iron balcony railing
  const addBalcony = (x: number, y: number, w: number, depth: number, z: number) => {
    // Stone slab
    addBox(w, 0.24, depth, x, y, z + depth / 2, creamTrimMat);
    // Top & bottom iron rails
    const railH = 1.02;
    addBox(w - 0.1, 0.06, 0.06, x, y + railH, z + depth - 0.06, ironMat, false, false);
    addBox(w - 0.1, 0.05, 0.05, x, y + 0.18, z + depth - 0.06, ironMat, false, false);
    // Side rails
    addBox(0.06, railH, depth, x - w / 2 + 0.06, y + railH / 2 + 0.1, z + depth / 2, ironMat, false, false);
    addBox(0.06, railH, depth, x + w / 2 - 0.06, y + railH / 2 + 0.1, z + depth / 2, ironMat, false, false);
    // Concise vertical balusters
    const count = Math.max(4, Math.floor(w / 0.55));
    for (let i = 0; i <= count; i++) {
      const bx = x - w / 2 + 0.15 + ((w - 0.3) * i) / count;
      addBox(0.04, railH - 0.12, 0.04, bx, y + railH / 2 + 0.1, z + depth - 0.06, ironMat, false, false);
    }
  };

  // Populate the 3 main bays
  for (let i = 0; i < bayCenters.length; i++) {
    const bx = bayCenters[i];

    // Plinth: triple arched ventilation grilles (or left recessed side door)
    if (i === 0) {
      addBox(2.2, 1.85, 0.2, bx - 1.4, 0.95, frontZ + 0.05, darkMetalMat);
      for (const vx of [bx + 1.0, bx + 1.7, bx + 2.4]) {
        addBox(0.52, 1.15, 0.12, vx, 0.95, frontZ + 0.12, louverMat, false, false);
      }
    } else {
      for (const vx of [bx - 0.85, bx, bx + 0.85]) {
        addBox(0.58, 1.2, 0.12, vx, 0.95, frontZ + 0.12, louverMat, false, false);
      }
    }

    // Ground/Mezzanine wide 3-part sage-green casement window
    const gw = 3.2, gh = 2.25, gy = 2.55;
    addBox(gw + 0.45, gh + 0.35, 0.16, bx, gy + gh / 2, frontZ + 0.04, creamTrimMat);
    addBox(gw - 0.15, gh - 0.15, 0.08, bx, gy + gh / 2, frontZ + 0.1, glassMat, false, false);
    addBox(gw, 0.12, 0.14, bx, gy + gh - 0.06, frontZ + 0.12, sageFrameMat, false, false);
    addBox(gw, 0.12, 0.14, bx, gy + 0.06, frontZ + 0.12, sageFrameMat, false, false);
    addBox(0.12, gh, 0.14, bx - gw / 6, gy + gh / 2, frontZ + 0.12, sageFrameMat, false, false);
    addBox(0.12, gh, 0.14, bx + gw / 6, gy + gh / 2, frontZ + 0.12, sageFrameMat, false, false);
    // Floral lintel crest
    addBox(2.0, 0.45, 0.2, bx, gy + gh + 0.32, frontZ + 0.1, creamTrimMat);

    // Piano nobile French balcony door
    addFrenchBalconyDoor(bx, 5.65, 2.55, 3.65, frontZ);

    // Attic circular oculus
    addOculus(bx, 10.7, frontZ);
  }

  // Continuous wrought-iron balcony across all 3 main bays
  addBalcony(-6.0, 5.55, 25.4, 0.95, frontZ);

  // --- Right Taller Pavilion (X = +8..+18, center = +13.0, front = pavFrontZ) ---
  const pavX = 13.0;
  // Ground floor main entrance gate (recessed slatted metal gate)
  addBox(3.6, 4.2, 0.28, pavX, 2.1, pavFrontZ + 0.08, creamTrimMat);
  addBox(2.8, 3.7, 0.18, pavX, 1.85, pavFrontZ + 0.16, darkMetalMat);
  // School plaque next to entrance
  addBox(0.95, 0.6, 0.1, pavX + 2.45, 2.2, pavFrontZ + 0.24, steelMat, false, false);

  // Piano nobile French door + individual wrought-iron balcony
  addFrenchBalconyDoor(pavX, 5.65, 2.45, 3.65, pavFrontZ);
  addBalcony(pavX, 5.55, 5.8, 1.05, pavFrontZ);

  // Unified cream Modernist upper crown + rose-pink arched tympanum + twin arched windows
  addBox(9.2, 1.9, 0.22, pavX, 12.65, pavFrontZ + 0.1, creamTrimMat);
  addBox(6.8, 0.9, 0.45, pavX, 14.05, pavFrontZ + 0.18, creamTrimMat);
  addBox(3.8, 0.85, 0.48, pavX, 14.75, pavFrontZ + 0.2, creamTrimMat);
  // Sinuous arch frame around the twin windows
  const archFrame = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.24, 12), creamTrimMat);
  archFrame.rotation.x = Math.PI / 2;
  archFrame.position.set(pavX, 11.4, pavFrontZ + 0.12);
  g.add(archFrame);
  const archRose = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.26, 12), roseMat);
  archRose.rotation.x = Math.PI / 2;
  archRose.position.set(pavX, 11.35, pavFrontZ + 0.13);
  g.add(archRose);
  for (const wx of [pavX - 0.58, pavX + 0.58]) {
    addBox(0.7, 1.65, 0.12, wx, 11.1, pavFrontZ + 0.24, glassMat, false, false);
    const archTop = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.12, 8), glassMat);
    archTop.rotation.x = Math.PI / 2;
    archTop.position.set(wx, 11.92, pavFrontZ + 0.24);
    g.add(archTop);
  }

  // =========================================================================
  // 4. REAR CLASSROOM WING & COURTYARD PERIMETER (Z = -20..+5)
  //    Fits cleanly inside Building 109 without touching Conservatori
  // =========================================================================
  // 2-story classroom wing along SW/rear side (X = -22..-4, Z = -19..-11, H = 8.4m)
  addBox(18.0, 8.4, 8.0, -13.0, 4.2, -15.0, roseMat);
  addBox(18.2, 1.6, 8.2, -13.0, 0.8, -15.0, creamMat);
  addBox(18.4, 0.45, 8.4, -13.0, 8.45, -15.0, creamTrimMat);
  // Classroom windows facing courtyard (+Z) and Pare Claret (-Z)
  for (const wx of [-19.5, -15.2, -10.8, -6.5]) {
    for (const wy of [3.0, 6.2]) {
      addBox(1.8, 1.8, 0.14, wx, wy, -10.98, sageFrameMat, false, false);
      addBox(1.5, 1.5, 0.16, wx, wy, -10.95, glassMat, false, false);
      addBox(1.8, 1.8, 0.14, wx, wy, -19.02, sageFrameMat, false, false);
      addBox(1.5, 1.5, 0.16, wx, wy, -19.05, glassMat, false, false);
    }
  }

  // Rear facade of front historic building facing courtyard (-Z)
  for (const wx of [-15.2, -6.0, 3.2, 13.0]) {
    for (const wy of [3.4, 7.2, 10.6]) {
      addBox(2.0, 2.0, 0.14, wx, wy, wingCenterZ - wingDepth / 2 - 0.04, sageFrameMat, false, false);
      addBox(1.7, 1.7, 0.16, wx, wy, wingCenterZ - wingDepth / 2 - 0.06, glassMat, false, false);
    }
  }

  // Perimeter courtyard walls along Carrer del Pare Claret (-Z), Francesc Layret (+X), and SW (-X)
  addBox(26.0, 3.2, 0.45, 9.0, 1.6, -19.5, creamMat); // Pare Claret wall
  addBox(3.6, 3.4, 0.55, 8.0, 1.7, -19.5, darkMetalMat); // Pare Claret patio gate
  addBox(0.45, 3.2, 24.5, 21.8, 1.6, -7.25, creamMat); // Francesc Layret wall
  addBox(0.45, 3.2, 16.0, -21.8, 1.6, -3.0, creamMat); // SW wall

  // Two basketball hoops on the courtyard sports court
  for (const [hx, dir] of [[-4.5, 1], [18.5, -1]] as [number, number][]) {
    addBox(0.16, 3.4, 0.16, hx, 1.7, -5.5, steelMat);
    addBox(0.08, 1.05, 1.5, hx + dir * 0.45, 3.15, -5.5, creamTrimMat);
    addBox(0.42, 0.06, 0.42, hx + dir * 0.72, 2.85, -5.5, darkMetalMat, false, false);
  }

  return g;
}
