import * as THREE from 'three';
import {
  makeAshlarTexture,
  makeCanvasTex,
  makeTiledRoofTexture,
} from './LandmarkHelpers';

/**
 * Col·legi Maristes Champagnat (La Plana — Carrer del Dos de Maig, 67 / c/ d'Ignasi Iglésias / c/ de Colom).
 * 1:1 metric scale, centered at (0, 0, 0), ground base at y = 0.
 * Local +Z faces NE (Carrer del Dos de Maig, 67 — main entrance);
 * Local +X faces NW (Carrer d'Ignasi Iglésias — long classroom wing);
 * Local -Z faces SW (Carrer de Colom, 79 — courtyard gate & patio);
 * Local -X faces SE (Oficina Municipal de Districte party wall).
 */
export function createMaristesPlana(): THREE.Group {
  const g = new THREE.Group();

  // --- Procedural Textures ---
  const stuccoTex = makeAshlarTexture('#e2d2b5', 'rgba(165, 142, 110, 0.22)', 4, 3);
  const plinthTex = makeCanvasTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#92513e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(55, 25, 18, 0.16)';
    for (let y = 0; y < h; y += 16) {
      ctx.fillRect(0, y, w, 2);
      const off = (y / 16) % 2 === 0 ? 0 : 24;
      for (let x = off; x < w; x += 48) {
        ctx.fillRect(x, y, 2, 16);
      }
    }
  }, 4, 2);

  const roofTex = makeTiledRoofTexture();

  const courtTex = makeCanvasTex(512, 768, (ctx, w, h) => {
    // Paved courtyard border
    ctx.fillStyle = '#b9b4a8';
    ctx.fillRect(0, 0, w, h);
    // Blue multi-sport court
    const pad = 28;
    ctx.fillStyle = '#2c5f8d';
    ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

    // Subtle court texture
    for (let i = 0; i < 600; i++) {
      const x = (Math.sin(i * 47.3) * 0.5 + 0.5) * w;
      const y = (Math.cos(i * 83.1) * 0.5 + 0.5) * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(x, y, 4, 4);
    }

    // Crisp white court markings
    ctx.strokeStyle = '#f4f6f8';
    ctx.lineWidth = 5;
    ctx.strokeRect(pad + 6, pad + 6, w - (pad + 6) * 2, h - (pad + 6) * 2);

    // Halfway line
    ctx.beginPath();
    ctx.moveTo(pad + 6, h / 2);
    ctx.lineTo(w - pad - 6, h / 2);
    ctx.stroke();

    // Pink/terracotta center circle (matches ICGC orthophoto)
    ctx.fillStyle = '#d48787';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Top & bottom basketball keys + 3-point arcs
    for (const isTop of [true, false]) {
      const endY = isTop ? pad + 6 : h - pad - 6;
      const dir = isTop ? 1 : -1;
      ctx.strokeRect(w / 2 - 54, isTop ? endY : endY - 108, 108, 108);
      ctx.beginPath();
      ctx.arc(w / 2, endY + dir * 24, 138, isTop ? 0.15 : Math.PI + 0.15, isTop ? Math.PI - 0.15 : Math.PI * 2 - 0.15);
      ctx.stroke();
    }
  });

  const signTex = makeCanvasTex(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#1b3a5c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MARISTES CHAMPAGNAT', w / 2, h / 2 + 2);
  });

  const glassTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#3a556a');
    grad.addColorStop(0.55, '#223342');
    grad.addColorStop(1, '#18242e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(210, 225, 240, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h * 0.45);
    ctx.lineTo(w, h * 0.45);
    ctx.stroke();
  });

  // --- Shared Materials ---
  const stuccoMat = new THREE.MeshStandardMaterial({ map: stuccoTex, roughness: 0.85, metalness: 0.02 });
  const plinthMat = new THREE.MeshStandardMaterial({ map: plinthTex, roughness: 0.88, metalness: 0.02 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#cbb799', roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.86, metalness: 0.04 });
  const glassMat = new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.22, metalness: 0.35 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#3b3733', roughness: 0.55, metalness: 0.35 });
  const patioMat = new THREE.MeshStandardMaterial({ color: '#b5afa2', roughness: 0.92 });
  const courtMat = new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.82 });
  const pergolaMat = new THREE.MeshStandardMaterial({ color: '#2b4538', roughness: 0.75 });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, metalness: 0.1 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f2f2ef', roughness: 0.5 });
  const hoopMat = new THREE.MeshStandardMaterial({ color: '#d95d24', roughness: 0.45, metalness: 0.3 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4433', roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#3d6b35', roughness: 0.85 });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    cast = true,
    receive = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    g.add(m);
    return m;
  };

  // --- 1. Courtyard Base & Blue Multi-Sport Court ---
  addBox(34.0, 0.16, 48.0, 0, 0.08, 0, patioMat, false, true);

  // Blue sport court (matches ICGC orthophoto position in the SW/SE patio)
  const courtMesh = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.04, 24.6), courtMat);
  courtMesh.position.set(-2.2, 0.18, -3.5);
  courtMesh.receiveShadow = true;
  g.add(courtMesh);

  // Basketball hoops at both ends of the court
  for (const dir of [-1, 1]) {
    const hz = -3.5 + dir * 11.4;
    addBox(0.14, 3.3, 0.14, -2.2, 1.85, hz + dir * 0.65, frameMat);
    addBox(0.12, 0.12, 0.75, -2.2, 3.25, hz + dir * 0.28, frameMat);
    addBox(1.5, 0.95, 0.06, -2.2, 3.25, hz - dir * 0.08, whiteMat);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 12), hoopMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(-2.2, 2.98, hz - dir * 0.34);
    g.add(rim);
  }

  // Courtyard tree (SE side of the patio, visible in ICGC orthophoto)
  const treeTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 3.6, 7), trunkMat);
  treeTrunk.position.set(-12.8, 1.9, 3.5);
  treeTrunk.castShadow = true;
  g.add(treeTrunk);
  for (const [ox, oy, oz, r] of [
    [0, 4.4, 0, 2.8],
    [-1.4, 3.9, 0.9, 2.1],
    [1.3, 4.0, -0.8, 2.2],
  ] as const) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
    crown.position.set(-12.8 + ox, oy, 3.5 + oz);
    crown.castShadow = true;
    crown.receiveShadow = true;
    g.add(crown);
  }

  // Dark-green shaded pergola / porch on SW corner (Ignasi Iglésias / Colom)
  addBox(6.6, 0.2, 9.6, 10.2, 3.3, -15.2, pergolaMat);
  for (const px of [7.2, 13.2]) {
    for (const pz of [-19.6, -15.2, -10.8]) {
      addBox(0.22, 3.2, 0.22, px, 1.7, pz, frameMat);
    }
  }

  // Helper for a proper pitched gable/hipped roof sitting flush on y = 0
  const makePitchedRoof = (lenX: number, widZ: number, height: number, x: number, y: number, z: number) => {
    const hw = widZ / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.lineTo(hw, 0);
    shape.lineTo(0, height);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: lenX, bevelEnabled: false });
    geo.translate(0, 0, -lenX / 2);
    geo.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, roofMat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  // --- 2. Main L-Shaped School Building (1956, Dos de Maig 67 & Ignasi Iglésias) ---
  // Corner Tower / Main Hall Volume (at Dos de Maig + Ignasi Iglésias intersection)
  addBox(12.2, 2.6, 12.2, 10.6, 1.3, 17.6, plinthMat);
  addBox(12.0, 12.6, 12.0, 10.6, 8.9, 17.6, stuccoMat);
  addBox(12.6, 0.45, 12.6, 10.6, 15.3, 17.6, trimMat);
  // Hipped terracotta roof on corner volume
  const cornerRoof = new THREE.Mesh(new THREE.ConeGeometry(8.8, 2.2, 4), roofMat);
  cornerRoof.rotation.y = Math.PI / 4;
  cornerRoof.position.set(10.6, 16.6, 17.6);
  cornerRoof.castShadow = true;
  g.add(cornerRoof);

  // NE Wing (along Carrer del Dos de Maig, 67 — faces +Z)
  addBox(21.4, 2.6, 10.6, -5.8, 1.3, 18.2, plinthMat);
  addBox(21.2, 10.6, 10.4, -5.8, 7.9, 18.2, stuccoMat);
  addBox(21.8, 0.35, 11.0, -5.8, 13.35, 18.2, trimMat);
  makePitchedRoof(21.6, 10.8, 1.9, -5.8, 13.52, 18.2);

  // NW Wing (along Carrer d'Ignasi Iglésias — faces +X)
  addBox(10.6, 2.6, 27.2, 11.4, 1.3, -1.8, plinthMat);
  addBox(10.4, 10.6, 27.0, 11.4, 7.9, -1.8, stuccoMat);
  addBox(11.0, 0.35, 27.6, 11.4, 13.35, -1.8, trimMat);
  const nwRoof = makePitchedRoof(27.4, 10.8, 1.9, 11.4, 13.52, -1.8);
  nwRoof.rotation.y = Math.PI / 2;

  // Horizontal stringcourses on main wings
  for (const sy of [3.9, 7.1, 10.2]) {
    addBox(21.5, 0.16, 10.6, -5.8, sy, 18.2, trimMat, false, true);
    addBox(10.6, 0.16, 27.3, 11.4, sy, -1.8, trimMat, false, true);
    addBox(12.2, 0.18, 12.2, 10.6, sy, 17.6, trimMat, false, true);
  }

  // --- 3. Main Entrance Portico on Carrer del Dos de Maig, 67 (+Z) ---
  // Granite steps & flanking pilasters
  addBox(5.6, 0.22, 1.2, -3.2, 0.11, 23.9, trimMat);
  addBox(0.85, 3.6, 0.9, -5.7, 1.8, 23.45, trimMat);
  addBox(0.85, 3.6, 0.9, -0.7, 1.8, 23.45, trimMat);
  addBox(5.8, 0.55, 0.9, -3.2, 3.55, 23.45, trimMat);
  // Recessed glass double doors & mullions
  addBox(4.1, 3.0, 0.16, -3.2, 1.72, 23.42, glassMat, false, false);
  addBox(0.16, 3.0, 0.22, -3.2, 1.72, 23.45, frameMat, false, false);
  addBox(4.1, 0.14, 0.22, -3.2, 2.55, 23.45, frameMat, false, false);
  // Entrance canopy & "MARISTES CHAMPAGNAT" sign
  addBox(6.8, 0.26, 1.8, -3.2, 3.85, 24.0, trimMat);
  addBox(5.4, 0.95, 0.14, -3.2, 4.55, 23.55, signMat, false, false);

  // --- 4. Classroom Windows (Dos de Maig +Z, Courtyard -Z, Ignasi Iglésias +X & -X) ---
  const addWindow = (x: number, y: number, z: number, rotY: number, w = 1.65, h = 1.95) => {
    const winGroup = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, h + 0.22, 0.14), trimMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), glassMat);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.12, 0.28), trimMat);
    sill.position.y = -h / 2 - 0.1;
    winGroup.add(frame, pane, sill);
    winGroup.position.set(x, y, z);
    winGroup.rotation.y = rotY;
    g.add(winGroup);
  };

  // NE Wing windows (Dos de Maig +Z & Courtyard -Z)
  const neXs = [-13.8, -10.4, -7.0, -3.2, 0.2, 3.4];
  for (const wx of neXs) {
    for (const wy of [5.4, 8.6, 11.6]) {
      addWindow(wx, wy, 23.45, 0);
      addWindow(wx, wy, 12.95, Math.PI);
    }
    // Ground floor windows (skip entrance bay at -3.2)
    if (Math.abs(wx + 3.2) > 1.0) {
      addWindow(wx, 2.0, 23.45, 0, 1.5, 1.7);
      addWindow(wx, 2.0, 12.95, Math.PI, 1.5, 1.7);
    }
  }

  // NW Wing windows (Ignasi Iglésias +X & Courtyard -X)
  const nwZs = [-13.2, -9.6, -6.0, -2.4, 1.2, 4.8, 8.4];
  for (const wz of nwZs) {
    for (const wy of [2.0, 5.4, 8.6, 11.6]) {
      addWindow(16.65, wy, wz, Math.PI / 2);
      addWindow(6.15, wy, wz, -Math.PI / 2);
    }
  }

  // Corner Tower windows (4 floors on +Z and +X)
  for (const wy of [2.2, 5.4, 8.6, 11.6, 14.0]) {
    addWindow(8.4, wy, 23.65, 0, 1.6, 1.8);
    addWindow(12.8, wy, 23.65, 0, 1.6, 1.8);
    addWindow(16.65, wy, 15.4, Math.PI / 2, 1.6, 1.8);
    addWindow(16.65, wy, 19.8, Math.PI / 2, 1.6, 1.8);
  }

  // --- 5. SE 2-Story Annex & SW Colom Perimeter Wall / Gate ---
  // SE 2-story annex bridging toward Oficina Municipal
  addBox(7.2, 7.4, 7.6, -13.0, 3.7, 9.6, stuccoMat);
  addBox(7.5, 0.3, 7.9, -13.0, 7.5, 9.6, trimMat);
  addBox(7.0, 0.4, 7.4, -13.0, 7.8, 9.6, roofMat);

  // SW Low Annex on Carrer de Colom (-Z)
  addBox(11.6, 6.0, 5.8, -10.8, 3.0, -20.8, stuccoMat);
  addBox(12.0, 0.3, 6.2, -10.8, 6.1, -20.8, roofMat);

  // Perimeter wall along Carrer de Colom (-Z) and SE boundary (-X)
  addBox(18.0, 2.6, 0.45, 7.5, 1.3, -23.6, stuccoMat);
  addBox(18.2, 0.22, 0.6, 7.5, 2.7, -23.6, trimMat);
  // Courtyard gate on Carrer de Colom
  addBox(4.4, 2.4, 0.16, 1.5, 1.2, -23.6, frameMat);
  // SE party wall along courtyard
  addBox(0.45, 3.2, 24.0, -16.7, 1.6, -6.0, stuccoMat);

  return g;
}
