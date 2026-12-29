import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

/**
 * Generates the signature Can Ruti horizontal ribbon-window + terracotta brick spandrel texture.
 */
function makeTowerFacadeTex(floors: number, cols = 28): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  return makeCanvasTex(w, h, (ctx) => {
    // Terracotta-brown brick base
    ctx.fillStyle = '#79483b';
    ctx.fillRect(0, 0, w, h);

    const rowH = h / floors;
    const colW = w / cols;

    for (let r = 0; r < floors; r++) {
      const y = r * rowH;
      // Subtle brick variation per floor
      const shade = ((r * 17) % 7) - 3;
      ctx.fillStyle = `rgb(${121 + shade}, ${72 + shade}, ${59 + shade})`;
      ctx.fillRect(0, y, w, rowH * 0.46);

      // Mortar/course line
      ctx.fillStyle = 'rgba(40, 20, 15, 0.25)';
      ctx.fillRect(0, y + rowH * 0.45, w, 1.5);

      // Continuous horizontal window band (cream frame + varied glass & blinds)
      const winY = y + rowH * 0.47;
      const winH = rowH * 0.48;
      ctx.fillStyle = '#ddd6c8';
      ctx.fillRect(0, winY, w, winH);

      for (let c = 0; c < cols; c++) {
        const x = c * colW;
        // Deterministic mix of dark glass, blue-tinted glass, and cream/beige blinds
        const hash = Math.abs(Math.sin((r + 1) * 19.3 + (c + 1) * 7.7));
        if (hash < 0.38) {
          ctx.fillStyle = '#25313b'; // dark glass
        } else if (hash < 0.52) {
          ctx.fillStyle = '#334d63'; // sky-reflecting glass
        } else if (hash < 0.78) {
          ctx.fillStyle = '#e8e2d5'; // closed cream blind
        } else {
          ctx.fillStyle = '#cfc4b0'; // beige shutter
        }
        ctx.fillRect(x + 2, winY + 2, colW - 4, winH - 4);

        // Window mullion
        ctx.fillStyle = '#736a5e';
        ctx.fillRect(x + colW * 0.5, winY + 2, 1.5, winH - 4);
      }
    }
  });
}

function makePodiumFacadeTex(): THREE.CanvasTexture {
  return makeCanvasTex(512, 128, (ctx, w, h) => {
    // Concrete/limestone horizontal fascia bands + dark brown brick + ribbon glass
    ctx.fillStyle = '#d8d2c5';
    ctx.fillRect(0, 0, w, h);

    // Upper floor dark brick + windows
    ctx.fillStyle = '#5c3c33';
    ctx.fillRect(0, 14, w, 42);
    // Lower floor dark brick + windows
    ctx.fillStyle = '#5c3c33';
    ctx.fillRect(0, 72, w, 42);

    // Ribbon windows
    for (const wy of [22, 80]) {
      for (let x = 8; x < w - 8; x += 28) {
        const hsh = Math.abs(Math.sin(x * 0.13 + wy));
        ctx.fillStyle = hsh < 0.65 ? '#263440' : '#435b6e';
        ctx.fillRect(x, wy, 22, 24);
      }
    }
  }, 12, 1);
}

function makeUrgenciesGlassTex(): THREE.CanvasTexture {
  return makeCanvasTex(512, 192, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#c7dfec');
    grad.addColorStop(1, '#9fc0d4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Vertical & horizontal frosted glass mullions
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // "Urgències" sign in lower-left corner (matching reference photo)
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 42px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Urgències', 28, h - 18);
  });
}

function makeHospitalSignTex(): THREE.CanvasTexture {
  return makeCanvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    // Green top accent bar
    ctx.fillStyle = '#65a30d';
    ctx.fillRect(0, 0, w, 10);
    // Cross/leaf emblem
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(22, 30, 26, 26);
    // Main title
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 32px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Germans Trias i Pujol', 64, 24);
    ctx.fillStyle = '#334155';
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillText('Hospital', 64, 64);
    // CatSalut blue badge on right
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(w - 110, 32, 86, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText('CatSalut', w - 100, 37);
  });
}

function makeHelipadTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    // Outer yellow circle
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, 104, 0, Math.PI * 2);
    ctx.stroke();
    // Inner white dashed ring
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Big white H
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cx - 38, cy - 48, 18, 96);
    ctx.fillRect(cx + 20, cy - 48, 18, 96);
    ctx.fillRect(cx - 20, cy - 10, 40, 20);
  });
}

/**
 * Hospital Universitari Germans Trias i Pujol (Can Ruti), 1:1 scale.
 * Local frame (rotY = -0.2206 at 368, -4100):
 *  +X = ENE (Camí de Can Ruti / main entrance & Urgències)
 *  +Z = SSE (South main tower facing Badalona & sea)
 *  -Z = NNW (North tower facing Serra de Marina)
 */
export function createCanRuti(): THREE.Group {
  const g = new THREE.Group();

  // Materials
  const brickDarkMat = new THREE.MeshStandardMaterial({ color: '#734438', roughness: 0.85 });
  const brickCoreMat = new THREE.MeshStandardMaterial({ color: '#9c5c4c', roughness: 0.82 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#dad4c8', roughness: 0.85 });
  const roofDarkMat = new THREE.MeshStandardMaterial({ color: '#4b4642', roughness: 0.9 });
  const roofRedMat = new THREE.MeshStandardMaterial({ color: '#a15a4a', roughness: 0.85 });
  const hvacMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65, metalness: 0.2 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45, metalness: 0.5 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.6 });

  const southFacadeMat = new THREE.MeshStandardMaterial({
    map: makeTowerFacadeTex(11, 28),
    roughness: 0.72,
  });
  const northFacadeMat = new THREE.MeshStandardMaterial({
    map: makeTowerFacadeTex(5, 24),
    roughness: 0.72,
  });
  const podiumFacadeMat = new THREE.MeshStandardMaterial({
    map: makePodiumFacadeTex(),
    roughness: 0.8,
  });
  const urgenciesMat = new THREE.MeshStandardMaterial({
    map: makeUrgenciesGlassTex(),
    roughness: 0.25,
    metalness: 0.15,
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: makeHospitalSignTex(),
    roughness: 0.4,
  });
  const helipadMat = new THREE.MeshStandardMaterial({
    map: makeHelipadTex(),
    roughness: 0.85,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // =========================================================================
  // 1. STEPPED 2-STORY PODIUM & TERRAIN FOUNDATION SKIRT (y = -6 to +7.6m)
  // =========================================================================
  // Foundation skirt (-6m to 0m) prevents floating on sloped Canyet hillside
  addBox(94, 6.0, 212, 0, -3.0, 3, concreteMat, false);

  // Main central podium (x: -44..+46, z: -102..+108)
  addBox(90, 7.2, 210, 1, 3.6, 3, podiumFacadeMat);
  // Concrete cornice & terracotta roof trim around podium
  addBox(91.2, 0.7, 211.2, 1, 7.35, 3, concreteMat);
  addBox(88, 0.4, 208, 1, 7.8, 3, roofDarkMat, false);
  // Terracotta parapet accents on podium edges (visible in aerial/north views)
  addBox(91.4, 0.8, 4.0, 1, 7.8, 106.5, roofRedMat);
  addBox(91.4, 0.8, 4.0, 1, 7.8, -100.5, roofRedMat);
  addBox(3.5, 0.8, 211.2, 44.5, 7.8, 3, roofRedMat);

  // Stepped 3rd-level podium blocks (under & beside towers)
  addBox(74, 3.6, 48, -1, 9.4, 35, podiumFacadeMat);
  addBox(75, 0.5, 49, -1, 11.4, 35, concreteMat);
  addBox(64, 3.2, 40, -2, 9.2, -53, podiumFacadeMat);
  addBox(65, 0.5, 41, -2, 11.0, -53, concreteMat);

  // Central connecting skybridge / spine between North & South towers
  addBox(18, 4.2, 66, -2, 9.6, -9, podiumFacadeMat);
  addBox(18.6, 0.5, 66, -2, 11.9, -9, concreteMat);

  // =========================================================================
  // 2. SOUTH MAIN TOWER (12 stories, total h = 39.6m + 4.2m end cores)
  //    Center (-2.3, 35.5), footprint 62.8m x 22.3m
  // =========================================================================
  const stX = -2.3;
  const stZ = 35.5;
  const stW = 62.8;
  const stD = 22.3;
  const stBaseY = 7.6;
  const stH = 32.0; // 7.6 + 32.0 = 39.6m

  // Core brick body (provides solid end walls in X)
  addBox(stW, stH, stD, stX, stBaseY + stH / 2, stZ, brickDarkMat);
  // Front (+Z) & Rear (-Z) ribbon-window facade panels
  addBox(stW - 1.2, stH - 0.6, 0.3, stX, stBaseY + stH / 2, stZ + stD / 2 + 0.08, southFacadeMat);
  addBox(stW - 1.2, stH - 0.6, 0.3, stX, stBaseY + stH / 2, stZ - stD / 2 - 0.08, southFacadeMat);
  // Top concrete cornice & dark roof
  addBox(stW + 0.8, 0.8, stD + 0.8, stX, stBaseY + stH + 0.3, stZ, concreteMat);
  addBox(stW - 1.0, 0.3, stD - 1.0, stX, stBaseY + stH + 0.8, stZ, roofDarkMat, false);

  // Two signature salmon-terracotta rooftop elevator/stair penthouses at left & right ends
  // (in real photos, the ribbon-window facade runs full width below, and the cores rise on top & slightly at ends)
  for (const sx of [-1, 1]) {
    const coreX = stX + sx * (stW / 2 - 5.2);
    // Subtle end-wall core projection (flush with ends, narrower in Z so front/back ribbon windows stay continuous)
    addBox(9.2, stH + 0.2, stD - 5.0, coreX + sx * 0.6, stBaseY + stH / 2, stZ, brickDarkMat);
    // Rooftop salmon-terracotta penthouse rising 4.2m above roof
    addBox(10.0, 4.2, stD - 3.6, coreX, stBaseY + stH + 2.1, stZ, brickCoreMat);
    // Vertical stair-slit accent on outer end
    addBox(0.35, stH - 2, 1.4, coreX + sx * 5.25, stBaseY + stH / 2, stZ, darkMetalMat);
    // Core roof cap
    addBox(10.4, 0.4, stD - 3.2, coreX, stBaseY + stH + 4.35, stZ, concreteMat);
  }

  // Rooftop HVAC units & masts on South Tower
  for (let i = -3; i <= 3; i++) {
    addBox(3.4, 1.8, 4.2, stX + i * 6.2, stBaseY + stH + 1.7, stZ + 2, hvacMat);
  }
  const mastGeo = new THREE.CylinderGeometry(0.12, 0.18, 8, 6);
  for (const mx of [-14, 12]) {
    const mast = new THREE.Mesh(mastGeo, steelMat);
    mast.position.set(stX + mx, stBaseY + stH + 4.5, stZ - 3);
    g.add(mast);
  }

  // =========================================================================
  // 3. NORTH TOWER (6 stories, total h = 21.6m + 3.5m end cores)
  //    Center (-2.8, -52.9), footprint 55.9m x 24.6m
  // =========================================================================
  const ntX = -2.8;
  const ntZ = -52.9;
  const ntW = 55.9;
  const ntD = 24.6;
  const ntBaseY = 7.6;
  const ntH = 14.0; // 7.6 + 14.0 = 21.6m

  addBox(ntW, ntH, ntD, ntX, ntBaseY + ntH / 2, ntZ, brickDarkMat);
  addBox(ntW - 1.2, ntH - 0.6, 0.3, ntX, ntBaseY + ntH / 2, ntZ + ntD / 2 + 0.08, northFacadeMat);
  addBox(ntW - 1.2, ntH - 0.6, 0.3, ntX, ntBaseY + ntH / 2, ntZ - ntD / 2 - 0.08, northFacadeMat);
  addBox(ntW + 0.8, 0.7, ntD + 0.8, ntX, ntBaseY + ntH + 0.25, ntZ, concreteMat);
  addBox(ntW - 1.0, 0.3, ntD - 1.0, ntX, ntBaseY + ntH + 0.7, ntZ, roofDarkMat, false);

  // End elevator/stair penthouses on North Tower
  for (const sx of [-1, 1]) {
    const coreX = ntX + sx * (ntW / 2 - 4.8);
    addBox(8.4, ntH + 0.2, ntD - 5.0, coreX + sx * 0.5, ntBaseY + ntH / 2, ntZ, brickDarkMat);
    addBox(9.0, 3.5, ntD - 3.8, coreX, ntBaseY + ntH + 1.75, ntZ, brickCoreMat);
    addBox(9.4, 0.35, ntD - 3.4, coreX, ntBaseY + ntH + 3.65, ntZ, concreteMat);
  }
  for (let i = -2; i <= 2; i++) {
    addBox(3.2, 1.5, 3.8, ntX + i * 7.0, ntBaseY + ntH + 1.5, ntZ, hvacMat);
  }

  // =========================================================================
  // 4. MODERN "URGÈNCIES" FROSTED-GLASS PAVILION (East/+X front)
  // =========================================================================
  addBox(16, 10.6, 36, 42, 5.3, -15, urgenciesMat);
  addBox(16.6, 0.6, 36.6, 42, 10.8, -15, steelMat);

  // =========================================================================
  // 5. MAIN ENTRANCE CANOPY, 5 FLAGPOLES & HOSPITAL SIGN (East/+X front)
  // =========================================================================
  // Canopy projecting toward Camí de Can Ruti (+X)
  addBox(8.0, 0.5, 22.0, 49.5, 4.4, 28, steelMat);
  for (const pz of [19, 28, 37]) {
    addBox(0.45, 4.4, 0.45, 52.8, 2.2, pz, darkMetalMat);
  }

  // 5 tall white flagpoles
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 12, 6);
  for (let i = 0; i < 5; i++) {
    const pole = new THREE.Mesh(poleGeo, steelMat);
    pole.position.set(55.5, 6.0, 19 + i * 3.0);
    pole.castShadow = true;
    g.add(pole);
  }

  // White "Germans Trias i Pujol Hospital" entrance sign
  addBox(0.6, 2.6, 11.0, 56.5, 1.5, 25, steelMat);
  const signFace = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.4, 10.6), signMat);
  signFace.position.set(56.85, 1.5, 25);
  signFace.rotation.y = Math.PI * 0.5;
  // Note: BoxGeometry(0.15, 2.4, 10.6) rotated 90deg -> let's use PlaneGeometry or oriented Box
  g.remove(signFace);
  const signPanel = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.4, 0.15), signMat);
  signPanel.position.set(56.85, 1.5, 25);
  signPanel.rotation.y = Math.PI * 0.5;
  g.add(signPanel);

  // =========================================================================
  // 6. HELIPAD ON NORTH-WEST PODIUM ROOF
  // =========================================================================
  const hx = -22;
  const hz = -85;
  const hy = 8.2;
  addBox(20, 0.6, 20, hx, hy, hz, darkMetalMat);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(18, 0.15, 18), helipadMat);
  pad.position.set(hx, hy + 0.35, hz);
  pad.receiveShadow = true;
  g.add(pad);

  // Perimeter safety net frame
  addBox(21.2, 0.25, 0.4, hx, hy + 0.2, hz + 10.4, steelMat);
  addBox(21.2, 0.25, 0.4, hx, hy + 0.2, hz - 10.4, steelMat);
  addBox(0.4, 0.25, 21.2, hx + 10.4, hy + 0.2, hz, steelMat);
  addBox(0.4, 0.25, 21.2, hx - 10.4, hy + 0.2, hz, steelMat);

  return g;
}
