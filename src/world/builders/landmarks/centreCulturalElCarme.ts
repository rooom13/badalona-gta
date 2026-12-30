import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

/**
 * Centre Cultural El Carme (Carrer de Francesc Layret, 78-82, Badalona).
 * 1:1 metric scale (~40 m along rear party wall × ~22 m deep × ~19.8 m high).
 * Stacked cantilevered volumes wrapped in horizontal silver-white aluminum louvers
 * with glazed curtain-wall bands, white soffits, and Oficina de Turisme corner entrance.
 */
export function createCentreCulturalElCarme(): THREE.Group {
  const g = new THREE.Group();

  const makeLouverTex = (hasWindows: boolean) =>
    makeCanvasTex(512, 512, (ctx, w, h) => {
      // Base backing: dark glazing or light grey spandrel
      ctx.fillStyle = hasWindows ? '#16212b' : '#b8c0c8';
      ctx.fillRect(0, 0, w, h);

      if (hasWindows) {
        // Subtle vertical curtain-wall mullions behind louvers
        ctx.fillStyle = '#090f14';
        for (let x = 0; x < w; x += 64) {
          ctx.fillRect(x, 0, 5, h);
        }
        // Solid opaque spandrel bands at bottom/top of floor
        ctx.fillStyle = '#a5aeb6';
        ctx.fillRect(0, 0, w, 72);
        ctx.fillRect(0, h - 64, w, 64);
      }

      // Horizontal anodized aluminum louver slats
      const step = 16;
      for (let y = 0; y < h; y += step) {
        const inWindowZone = hasWindows && y >= 72 && y < h - 64;
        // Shadow gap below slat (wider/darker in glazed bands so windows read clearly)
        const gap = inWindowZone ? 9 : 5;
        ctx.fillStyle = inWindowZone ? '#0f1922' : '#717a84';
        ctx.fillRect(0, y + step - gap, w, gap);
        // Main slat face
        ctx.fillStyle = '#e2e6ea';
        ctx.fillRect(0, y, w, step - gap);
        // Crisp top highlight
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, y, w, 2);
      }

      // Vertical panel joints (as seen in close-up facade photo)
      ctx.fillStyle = 'rgba(60, 68, 76, 0.32)';
      for (let x = 128; x < w; x += 128) {
        ctx.fillRect(x, 0, 2, h);
      }
    });

  const makeTurismeSignTex = () =>
    makeCanvasTex(512, 96, (ctx, w, h) => {
      ctx.fillStyle = '#173a6e';
      ctx.fillRect(0, 0, w, h);
      // White 'i' info square
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(28, 20, 48, 56);
      ctx.fillStyle = '#173a6e';
      ctx.font = 'bold 42px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('i', 52, 50);
      // Text
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 38px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Oficina de Turisme', 98, 50);
    });

  const makePosterFinTex = () =>
    makeCanvasTex(128, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
      const colors = ['#be185d', '#0284c7', '#4f46e5', '#0f766e', '#d97706'];
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(8, 12 + i * 40, w - 16, 26);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(14, 18 + i * 40, w * 0.65, 6);
      }
    });

  const louverWinTex = makeLouverTex(true);
  louverWinTex.repeat.set(2.5, 1);
  const louverSolidTex = makeLouverTex(false);
  louverSolidTex.repeat.set(2.5, 1);

  const louverWinMat = new THREE.MeshStandardMaterial({ map: louverWinTex, roughness: 0.42, metalness: 0.35 });
  const louverSolidMat = new THREE.MeshStandardMaterial({ map: louverSolidTex, roughness: 0.45, metalness: 0.32 });
  const soffitMat = new THREE.MeshStandardMaterial({ color: '#e5e9ed', roughness: 0.65, metalness: 0.1 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#3b4248', roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2d38', roughness: 0.15, metalness: 0.7 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#222a33', roughness: 0.45, metalness: 0.65 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#cbd2d9', roughness: 0.4, metalness: 0.55 });
  const signMat = new THREE.MeshStandardMaterial({ map: makeTurismeSignTex(), roughness: 0.4 });
  const posterMat = new THREE.MeshStandardMaterial({ map: makePosterFinTex(), roughness: 0.5 });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    ry = 0,
    cast = true,
    recv = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (ry !== 0) m.rotation.y = ry;
    m.castShadow = cast;
    m.receiveShadow = recv;
    g.add(m);
    return m;
  };

  const addRoofRailing = (w: number, d: number, x: number, baseY: number, z: number, ry = 0) => {
    const rg = new THREE.Group();
    rg.position.set(x, baseY, z);
    rg.rotation.y = ry;
    const h = 1.02;
    const mkBar = (bw: number, bh: number, bd: number, bx: number, by: number, bz: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), railMat);
      m.position.set(bx, by, bz);
      rg.add(m);
    };
    // Top & mid rails on all 4 sides
    for (const ryOff of [h, h * 0.52]) {
      mkBar(w, 0.05, 0.05, 0, ryOff, d * 0.5);
      mkBar(w, 0.05, 0.05, 0, ryOff, -d * 0.5);
      mkBar(0.05, 0.05, d, -w * 0.5, ryOff, 0);
      mkBar(0.05, 0.05, d, w * 0.5, ryOff, 0);
    }
    // Corner & mid posts
    for (const px of [-w * 0.5, 0, w * 0.5]) {
      for (const pz of [-d * 0.5, d * 0.5]) {
        mkBar(0.05, h, 0.05, px, h * 0.5, pz);
      }
    }
    g.add(rg);
  };

  // --- 1. Base Podium (y = 0..5.2 m) matching OSM way 382755022 faceted footprint ---
  const podiumPts: [number, number][] = [
    [-19.9, -11.0],
    [19.9, -11.0],
    [21.6, 10.6],
    [8.6, 10.8],
    [5.0, 9.9],
    [-5.0, 10.6],
    [-6.9, 9.3],
    [-12.3, 9.5],
    [-17.5, 5.1],
    [-18.8, -4.8],
  ];
  const podiumShape = new THREE.Shape();
  podiumShape.moveTo(podiumPts[0][0], -podiumPts[0][1]);
  for (let i = 1; i < podiumPts.length; i++) {
    podiumShape.lineTo(podiumPts[i][0], -podiumPts[i][1]);
  }
  podiumShape.closePath();

  // Dark plinth base (y = 0..0.38)
  const plinthGeo = new THREE.ExtrudeGeometry(podiumShape, { depth: 0.38, bevelEnabled: false });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Main podium body (y = 0.38..5.2)
  const podGeo = new THREE.ExtrudeGeometry(podiumShape, { depth: 4.82, bevelEnabled: false });
  podGeo.rotateX(-Math.PI / 2);
  podGeo.translate(0, 0.38, 0);
  // Normalize UVs for horizontal louver stripes on vertical faces
  const uv = podGeo.attributes.uv;
  const pos = podGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    uv.setXY(i, (px + pz) * 0.08, py * 0.28);
  }
  const podium = new THREE.Mesh(podGeo, louverWinMat);
  podium.castShadow = true;
  podium.receiveShadow = true;
  g.add(podium);

  // Podium roof slab
  const podRoofGeo = new THREE.ExtrudeGeometry(podiumShape, { depth: 0.16, bevelEnabled: false });
  podRoofGeo.rotateX(-Math.PI / 2);
  podRoofGeo.translate(0, 5.2, 0);
  const podRoof = new THREE.Mesh(podRoofGeo, soffitMat);
  podRoof.receiveShadow = true;
  g.add(podRoof);

  // --- 2. Corner Entrance ("i Oficina de Turisme") at chamfer (-17.5, 5.1) -> (-12.3, 9.5) ---
  const entX = -15.0;
  const entZ = 7.35;
  const entRot = -Math.atan2(9.5 - 5.1, -12.3 - -17.5); // ~ -0.70 rad
  const entGrp = new THREE.Group();
  entGrp.position.set(entX, 0, entZ);
  entGrp.rotation.y = entRot;

  const mkEntBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (ry !== 0) m.rotation.y = ry;
    entGrp.add(m);
  };
  // Recessed glass doorway & dark frame
  mkEntBox(4.0, 3.05, 0.35, 0, 1.525, 0.05, darkMetalMat);
  mkEntBox(3.5, 2.85, 0.15, 0, 1.45, 0.18, glassMat);
  mkEntBox(0.08, 2.85, 0.18, 0, 1.45, 0.2, darkMetalMat);
  // Blue "i Oficina de Turisme" sign header
  mkEntBox(4.8, 0.46, 0.28, 0, 3.28, 0.22, signMat);
  // Angled poster display fins flanking entrance
  mkEntBox(1.15, 2.95, 0.16, -2.55, 1.48, 0.38, posterMat, 0.28);
  mkEntBox(1.15, 2.95, 0.16, 2.55, 1.48, 0.38, posterMat, -0.28);
  g.add(entGrp);

  // --- 3. Mid-Level Volumes (y = 5.2..9.5 m) ---
  // Bold cantilever projecting over the entrance corner
  addBox(16.2, 4.3, 14.6, -11.4, 7.35, 4.8, louverWinMat, -0.12);
  addBox(16.2, 0.14, 14.6, -11.4, 5.27, 4.8, soffitMat, -0.12, false, true);
  // Right mid-level wing (set back from Francesc Layret for terrace)
  addBox(22.5, 4.3, 15.8, 7.2, 7.35, -1.8, louverWinMat, 0);

  // --- 4. Upper-Left Dramatic Cantilever (y = 9.5..15.1 m) ---
  addBox(16.4, 5.6, 15.2, -13.0, 12.3, 2.8, louverWinMat, 0.1);
  addBox(16.4, 0.16, 15.2, -13.0, 9.58, 2.8, soffitMat, 0.1, false, true);
  addRoofRailing(15.8, 14.6, -13.0, 15.1, 2.8, 0.1);

  // --- 5. Upper-Right Stepped Tower (y = 9.5..19.2 m) ---
  // Tier 3 (y = 9.5..14.3 m)
  addBox(15.5, 4.8, 14.8, 5.2, 11.9, -2.8, louverWinMat, -0.06);
  addBox(15.5, 0.14, 14.8, 5.2, 9.57, -2.8, soffitMat, -0.06, false, true);
  // Tier 4 cantilevered crown (y = 14.3..19.1 m)
  addBox(13.6, 4.8, 15.2, 7.8, 16.7, -1.2, louverWinMat, 0.08);
  addBox(13.6, 0.16, 15.2, 7.8, 14.38, -1.2, soffitMat, 0.08, false, true);
  addRoofRailing(13.0, 14.6, 7.8, 19.1, -1.2, 0.08);

  // --- 6. Rooftop terrace railings on podium & mid-right setback ---
  addRoofRailing(15.0, 3.2, 10.5, 9.5, 4.6, 0);
  addRoofRailing(18.0, 2.8, 8.5, 5.36, 8.4, 0);

  return g;
}
