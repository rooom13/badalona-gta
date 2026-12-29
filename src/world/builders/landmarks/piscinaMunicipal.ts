import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

const HALL_W = 32.4; // X: [-13.6, +18.8]
const HALL_D = 25.6; // Z: [-12.8, +12.8]
const HALL_CX = 2.6;
const SEA_EAVE_H = 5.4;    // -Z seaward eave height
const STREET_EAVE_H = 8.0; // +Z c/ Eduard Maristany eave height
const ROOF_SLOPE = Math.atan2(STREET_EAVE_H - SEA_EAVE_H, HALL_D);

const ANNEX_W = 5.25; // X: [-18.85, -13.6]
const ANNEX_CX = -16.225;

function makeStuccoWallTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#efeae0';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      const x = (Math.sin(i * 19.3) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 31.7) * 0.5 + 0.5) * h;
      const r = 4 + (i % 9);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(214,204,188,0.18)' : 'rgba(255,252,245,0.2)';
      ctx.fillRect(x, y, r, r * 0.6);
    }
    // Subtle vertical coastal weathering streaks near top
    const grad = ctx.createLinearGradient(0, 0, 0, h * 0.35);
    grad.addColorStop(0, 'rgba(168,148,124,0.22)');
    grad.addColorStop(1, 'rgba(168,148,124,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h * 0.35);
  }, 3, 2);
}

function makeBeigeBrickTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b8a890';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const cols = 8;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = Math.round(Math.sin(r * 7.1 + c * 11.3) * 8);
        ctx.fillStyle = `rgb(${205 + shade}, ${189 + shade}, ${163 + shade})`;
        ctx.fillRect(c * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
      }
    }
  }, 4, 1);
}

function makeBreezeBlockTex(): THREE.CanvasTexture {
  return makeCanvasTex(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#e8e2d6';
    ctx.fillRect(0, 0, w, h);
    const cols = 4;
    const rows = 2;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(c * cw + 6, r * rh + 6, cw - 12, rh - 12);
        ctx.strokeStyle = '#d6cfc2';
        ctx.lineWidth = 3;
        ctx.strokeRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
  }, 8, 1);
}

function makeRoofMetalTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x + 3, 0, 2, h);
    }
  }, 6, 4);
}

function makeSeawardGlassTex(): THREE.CanvasTexture {
  return makeCanvasTex(128, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#bae6fd');
    grad.addColorStop(0.45, '#60a5fa');
    grad.addColorStop(1, '#3b82f6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Vertical louver / reflection bands
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(10, 6, w * 0.28, h - 12);
    ctx.fillStyle = 'rgba(30,58,138,0.18)';
    ctx.fillRect(w * 0.55, 6, w * 0.18, h - 12);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.52);
    ctx.lineTo(w, h * 0.52);
    ctx.stroke();
  });
}

function makePoolGlassTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#dbeafe');
    grad.addColorStop(0.55, '#7dd3fc');
    grad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(12, 8, w * 0.3, h - 16);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 5;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.stroke();
  });
}

function makeMuralTex(): THREE.CanvasTexture {
  return makeCanvasTex(512, 128, (ctx, w, h) => {
    // Sky-blue & white foam water background matching real Mireia Belmonte mural
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#bae6fd');
    grad.addColorStop(0.65, '#e0f2fe');
    grad.addColorStop(1, '#f8fafc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Horizontal red-and-white lane-line buoys across the mural
    const buoyY = h * 0.36;
    for (let x = 0; x < w; x += 14) {
      const isRed = Math.floor(x / 28) % 2 === 0;
      ctx.fillStyle = isRed ? '#b91c1c' : '#f8fafc';
      ctx.fillRect(x, buoyY - 6, 11, 12);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, buoyY - 6, 11, 12);
    }

    // Swimmer silhouette in crawl stroke facing left (toward +Z)
    // Back & shoulder
    ctx.fillStyle = '#d99b72';
    ctx.beginPath();
    ctx.ellipse(w * 0.68, h * 0.56, 72, 22, -0.05, 0, Math.PI * 2);
    ctx.fill();
    // Raised right arm reaching forward
    ctx.strokeStyle = '#c8845a';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.60, h * 0.45);
    ctx.quadraticCurveTo(w * 0.72, h * 0.16, w * 0.85, h * 0.32);
    ctx.stroke();

    // Head & white "BDN BELMONTE" swim cap
    ctx.fillStyle = '#d99b72';
    ctx.beginPath();
    ctx.arc(w * 0.48, h * 0.47, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(w * 0.50, h * 0.41, 18, Math.PI * 0.85, Math.PI * 2.05);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.fillText('BDN', w * 0.49, h * 0.40);

    // Goggles
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(w * 0.43, h * 0.45, 10, 5);

    // White splash & foam along lower water
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    for (let x = 0; x <= w; x += 16) {
      ctx.lineTo(x, h * 0.76 + Math.sin(x * 0.08) * 7);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Red heart-style "Mireia Belmonte" signature on the left
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(w * 0.16, h * 0.52, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7f1d1d';
    ctx.font = 'italic 700 11px system-ui, sans-serif';
    ctx.fillText('Mireia', w * 0.13, h * 0.52);
  });
}

function makeSeawardPanelTex(): THREE.CanvasTexture {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1e40af';
    ctx.fillRect(0, 0, w, h * 0.55);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, h * 0.52, w, 6);
  });
}

function makeSignTex(): THREE.CanvasTexture {
  return makeCanvasTex(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, h - 10, w, 10);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(14, 16, 10, h - 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('PISCINA MUNICIPAL', 36, 33);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('MIREIA BELMONTE', 36, 62);
  });
}

function makeSolarTex(): THREE.CanvasTexture {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }, 2, 1);
}

/**
 * Create the 1:1 3D model of Piscina Municipal Mireia Belmonte (Badalona).
 * Oriented in local space matching c_1_-1.json (bld 972 + bld 1361):
 * - Main pool hall: 32.4 m x 25.6 m with monopitch roof sloping up from -Z (sea, 5.4 m) to +Z (street, 8.0 m)
 * - -Z: Seaward / Passeig Marítim facade with 7 tall window bays & perforated beach-terrace parapet
 * - +Z: c/ Eduard Maristany / railway facade with beige brick base & high clerestory band
 * - +X: SW gable facing Estació de Badalona with diagonal concrete frame, Mireia Belmonte mural & blue door
 * - -X: NE 2-story changing-room annex (bld 1361) + 1-story glazed entrance lobby
 */
export function createPiscinaMunicipal(): THREE.Group {
  const g = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({
    map: makeStuccoWallTex(),
    roughness: 0.82,
    metalness: 0.02,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: makeBeigeBrickTex(),
    roughness: 0.88,
  });
  const breezeMat = new THREE.MeshStandardMaterial({
    map: makeBreezeBlockTex(),
    roughness: 0.85,
  });
  const pilasterMat = new THREE.MeshStandardMaterial({ color: '#e5dfd3', roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({
    map: makeRoofMetalTex(),
    roughness: 0.55,
    metalness: 0.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.25 });
  const doorBlueMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.55 });
  const seaGlassMat = new THREE.MeshStandardMaterial({
    map: makeSeawardGlassTex(),
    roughness: 0.18,
    metalness: 0.3,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    map: makePoolGlassTex(),
    roughness: 0.2,
    metalness: 0.25,
  });
  const muralMat = new THREE.MeshStandardMaterial({ map: makeMuralTex(), roughness: 0.75 });
  const panelMat = new THREE.MeshStandardMaterial({ map: makeSeawardPanelTex(), roughness: 0.65 });
  const signMat = new THREE.MeshStandardMaterial({ map: makeSignTex(), roughness: 0.45 });
  const solarMat = new THREE.MeshStandardMaterial({ map: makeSolarTex(), roughness: 0.25, metalness: 0.6 });
  const ductMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.42, metalness: 0.55 });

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

  // Helper: roof height at any local Z across the main pool hall
  const roofYAtZ = (z: number) =>
    SEA_EAVE_H + ((z + HALL_D / 2) / HALL_D) * (STREET_EAVE_H - SEA_EAVE_H);

  // 1. Main Pool Hall monopitch volume (trapezoidal Z-Y cross-section extruded along X)
  const hallShape = new THREE.Shape();
  hallShape.moveTo(-HALL_D / 2, 0);
  hallShape.lineTo(HALL_D / 2, 0);
  hallShape.lineTo(HALL_D / 2, STREET_EAVE_H);
  hallShape.lineTo(-HALL_D / 2, SEA_EAVE_H);
  hallShape.closePath();

  const hallGeo = new THREE.ExtrudeGeometry(hallShape, { depth: HALL_W, bevelEnabled: false });
  hallGeo.rotateY(-Math.PI / 2);
  hallGeo.translate(HALL_CX + HALL_W / 2, 0, 0);
  const hallMesh = new THREE.Mesh(hallGeo, wallMat);
  hallMesh.castShadow = true;
  hallMesh.receiveShadow = true;
  g.add(hallMesh);

  // Monopitch metal roof deck + dark coping fascia
  const roofLenZ = Math.hypot(HALL_D + 0.7, STREET_EAVE_H - SEA_EAVE_H);
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(HALL_W + 0.7, 0.24, roofLenZ), roofMat);
  roofDeck.position.set(HALL_CX, (SEA_EAVE_H + STREET_EAVE_H) / 2 + 0.1, 0);
  roofDeck.rotation.x = -ROOF_SLOPE;
  roofDeck.castShadow = true;
  roofDeck.receiveShadow = true;
  g.add(roofDeck);

  // Dark coping strips along +Z, -Z, and +X eaves
  addBox(HALL_W + 0.75, 0.26, 0.24, HALL_CX, STREET_EAVE_H + 0.05, HALL_D / 2 + 0.25, trimMat);
  addBox(HALL_W + 0.75, 0.26, 0.24, HALL_CX, SEA_EAVE_H + 0.05, -HALL_D / 2 - 0.25, trimMat);
  const swCoping = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, roofLenZ), trimMat);
  swCoping.position.set(HALL_CX + HALL_W / 2 + 0.22, (SEA_EAVE_H + STREET_EAVE_H) / 2 + 0.12, 0);
  swCoping.rotation.x = -ROOF_SLOPE;
  g.add(swCoping);

  // 2. Warm beige brick plinth around +X, +Z, and -X
  const swX = HALL_CX + HALL_W / 2;
  addBox(0.14, 1.25, HALL_D + 0.08, swX + 0.02, 0.625, 0, brickMat, false, true);
  addBox(HALL_W + 0.08, 1.25, 0.14, HALL_CX, 0.625, HALL_D / 2 + 0.02, brickMat, false, true);

  // 3. SW Gable Facade (+X, facing Estació de Badalona): Mireia Belmonte mural + diagonal frame
  // Mireia Belmonte mural (above brick plinth, spanning most of the +X wall)
  addBox(0.1, 3.05, 19.6, swX + 0.04, 2.85, 1.6, muralMat, false, true);
  // Cobalt blue double emergency door on the +Z (left) end of the mural
  addBox(0.14, 2.2, 1.9, swX + 0.06, 2.35, 9.5, doorBlueMat, false, true);
  // Blue-and-white graphic panel on the -Z (seaward) end of the +X wall
  addBox(0.1, 2.8, 4.1, swX + 0.04, 2.75, -10.5, panelMat, false, true);
  // Small square louvered vent above left side of mural
  addBox(0.12, 0.85, 0.85, swX + 0.05, 5.4, 8.8, trimMat, false, false);

  // Vertical structural pilasters on +X wall (matching mural_full.jpg & crop_station_side.jpg)
  for (const pz of [-12.5, -8.2, 0.2, 12.5]) {
    const ph = roofYAtZ(pz);
    addBox(0.24, ph, 0.34, swX + 0.06, ph / 2, pz, pilasterMat);
  }
  // Diagonal concrete structural beam embossed on +X wall sloping down toward sea
  const diagLen = Math.hypot(20.8, 2.3);
  const diagBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, diagLen), pilasterMat);
  diagBeam.position.set(swX + 0.06, 5.65, 2.1);
  diagBeam.rotation.x = -Math.atan2(2.3, 20.8);
  g.add(diagBeam);

  // Large dark-grey HVAC duct wrapping over the seaward-SW corner (+X, -Z)
  addBox(1.4, 3.2, 1.4, swX - 0.3, 4.4, -HALL_D / 2 - 0.4, ductMat);
  addBox(1.4, 1.1, 3.4, swX - 0.3, SEA_EAVE_H + 0.55, -HALL_D / 2 + 1.0, ductMat);

  // 4. Seaward / Passeig Marítim Facade (-Z): 7 tall vertical window bays + beach parapet
  const seaBays = 7;
  const baySpan = (HALL_W - 1.4) / seaBays;
  for (let i = 0; i <= seaBays; i++) {
    const px = HALL_CX - HALL_W / 2 + 0.7 + i * baySpan;
    addBox(0.48, SEA_EAVE_H, 0.36, px, SEA_EAVE_H / 2, -HALL_D / 2 - 0.08, pilasterMat);
    if (i < seaBays) {
      const wx = px + baySpan / 2;
      addBox(baySpan - 0.55, 3.55, 0.14, wx, 2.95, -HALL_D / 2 - 0.03, seaGlassMat, false, false);
      addBox(baySpan - 0.45, 0.16, 0.26, wx, 1.12, -HALL_D / 2 - 0.08, pilasterMat, false, true);
    }
  }

  // White concrete beach-terrace parapet wall with perforated breeze-blocks (-Z)
  addBox(HALL_W + 2.0, 0.9, 0.28, HALL_CX - 0.8, 0.45, -HALL_D / 2 - 1.8, pilasterMat);
  addBox(HALL_W + 2.0, 0.7, 0.26, HALL_CX - 0.8, 1.25, -HALL_D / 2 - 1.8, breezeMat);
  addBox(HALL_W + 2.0, 0.16, 0.34, HALL_CX - 0.8, 1.66, -HALL_D / 2 - 1.8, pilasterMat);
  addBox(HALL_W + 2.0, 0.25, 1.8, HALL_CX - 0.8, 0.125, -HALL_D / 2 - 0.9, pilasterMat, false, true);

  // 5. c/ Eduard Maristany Facade (+Z, higher eave): pilasters, clerestory band & exit doors
  for (let i = 0; i <= 6; i++) {
    const px = HALL_CX - HALL_W / 2 + 0.6 + i * ((HALL_W - 1.2) / 6);
    addBox(0.45, STREET_EAVE_H, 0.35, px, STREET_EAVE_H / 2, HALL_D / 2 + 0.1, pilasterMat);
    if (i < 6) {
      const wx = px + (HALL_W - 1.2) / 12;
      addBox(4.3, 1.35, 0.14, wx, 6.45, HALL_D / 2 + 0.03, glassMat, false, false);
      addBox(4.45, 0.12, 0.24, wx, 5.73, HALL_D / 2 + 0.07, trimMat, false, true);
    }
  }
  // Two emergency exit doors on +Z facade
  addBox(1.8, 2.25, 0.18, HALL_CX - 6.8, 1.15, HALL_D / 2 + 0.06, trimMat);
  addBox(1.5, 2.05, 0.2, HALL_CX - 6.8, 1.1, HALL_D / 2 + 0.07, doorBlueMat);
  addBox(1.8, 2.25, 0.18, HALL_CX + 9.4, 1.15, HALL_D / 2 + 0.06, trimMat);
  addBox(1.5, 2.05, 0.2, HALL_CX + 9.4, 1.1, HALL_D / 2 + 0.07, doorBlueMat);

  // 6. NE 2-Story Annex (bld 1361: X [-18.85, -13.6], Z [-12.8, +2.4], h = 6.6m)
  const annexD = 15.2;
  const annexZ = -5.2;
  const annexH = 6.6;
  addBox(ANNEX_W, annexH, annexD, ANNEX_CX, annexH / 2, annexZ, wallMat);
  addBox(ANNEX_W + 0.2, 0.32, annexD + 0.2, ANNEX_CX, annexH + 0.14, annexZ, trimMat);
  addBox(ANNEX_W + 0.08, 1.25, annexD + 0.08, ANNEX_CX, 0.625, annexZ, brickMat, false, true);
  // Dark-framed upper glazed gallery on seaward (-Z) face + ribbon windows on -X
  addBox(3.8, 2.2, 0.22, ANNEX_CX, 4.9, -HALL_D / 2 - 0.04, trimMat);
  addBox(3.5, 1.9, 0.25, ANNEX_CX, 4.9, -HALL_D / 2 - 0.06, glassMat, false, false);
  addBox(3.6, 0.85, 0.14, ANNEX_CX, 2.4, -HALL_D / 2 - 0.03, glassMat, false, false);
  addBox(0.14, 1.15, 11.5, ANNEX_CX - ANNEX_W / 2 - 0.03, 4.8, annexZ, glassMat, false, false);

  // 7. NE 1-Story Entrance Lobby (X [-18.85, -13.6], Z [+2.4, +12.8], h = 4.0m)
  const lobbyD = 10.4;
  const lobbyZ = 7.6;
  const lobbyH = 4.0;
  addBox(ANNEX_W, lobbyH, lobbyD, ANNEX_CX, lobbyH / 2, lobbyZ, wallMat);
  addBox(ANNEX_W + 0.2, 0.3, lobbyD + 0.2, ANNEX_CX, lobbyH + 0.12, lobbyZ, trimMat);
  addBox(ANNEX_W + 0.08, 1.25, lobbyD + 0.08, ANNEX_CX, 0.625, lobbyZ, brickMat, false, true);
  // Glazed entrance doors & storefront on +Z (Eduard Maristany) and -X
  addBox(3.6, 2.7, 0.16, ANNEX_CX, 1.45, HALL_D / 2 + 0.04, glassMat, false, false);
  addBox(0.16, 2.7, 6.2, ANNEX_CX - ANNEX_W / 2 - 0.04, 1.45, lobbyZ, glassMat, false, false);
  // Entrance cantilevered canopy + steel support posts
  addBox(4.8, 0.22, 2.1, ANNEX_CX, 3.25, HALL_D / 2 + 1.05, trimMat);
  addBox(0.14, 3.15, 0.14, ANNEX_CX - 2.1, 1.6, HALL_D / 2 + 1.9, trimMat);
  addBox(0.14, 3.15, 0.14, ANNEX_CX + 2.1, 1.6, HALL_D / 2 + 1.9, trimMat);
  // Civic fascia sign
  addBox(4.6, 0.9, 0.14, ANNEX_CX, 3.72, HALL_D / 2 + 0.12, signMat, false, false);
  addBox(0.14, 0.9, 4.6, ANNEX_CX - ANNEX_W / 2 - 0.12, 3.72, lobbyZ, signMat, false, false);

  // 8. Rooftop Solar Panels (on upper +Z half of monopitch roof) & Annex HVAC Ducts
  const solarZ = 3.2;
  const solarBaseY = roofYAtZ(solarZ);
  for (let i = 0; i < 4; i++) {
    const sx = HALL_CX - 10 + i * 6.8;
    addBox(4.8, 0.3, 2.0, sx, solarBaseY + 0.22, solarZ, trimMat, true, false);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.1, 3.2), solarMat);
    panel.position.set(sx, solarBaseY + 0.48, solarZ);
    panel.rotation.x = -0.26;
    panel.castShadow = true;
    g.add(panel);
  }
  const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 11.0, 8), ductMat);
  duct.rotation.x = Math.PI / 2;
  duct.position.set(ANNEX_CX, annexH + 0.65, annexZ);
  duct.castShadow = true;
  g.add(duct);
  addBox(2.2, 1.1, 1.8, ANNEX_CX, annexH + 0.7, -1.0, ductMat);

  return g;
}
