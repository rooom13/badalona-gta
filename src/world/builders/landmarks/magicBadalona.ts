import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

/**
 * Màgic Badalona (2008) — Commercial, leisure & sports complex next to Palau Olímpic.
 * Features the iconic 35 m-diameter geodesic basketball-orange sphere (~23 m tall)
 * with sawtooth alternating glazed/orange base bays, a curved 3-story "grand piano"
 * glass-and-metal shopping volume, cantilevered entrance canopy, cinema wing,
 * rooftop basketball court & solar arrays, and a pedestrian skybridge.
 */
export function createMagicBadalona(): THREE.Group {
  const g = new THREE.Group();

  // --- Materials ---
  const brickTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7a4238';
    ctx.fillRect(0, 0, w, h);
    const rows = 16;
    const cols = 8;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : cw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const shade = ((r * 13 + c * 7) % 5) * 6 - 12;
        ctx.fillStyle = `rgb(${132 + shade},${72 + Math.floor(shade * 0.5)},${60 + Math.floor(shade * 0.4)})`;
        ctx.fillRect(c * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
      }
    }
  }, 10, 10);

  const signTex = makeCanvasTex(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, h - 8, w, 8);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 46px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MÀGIC BADALONA', w / 2, h / 2 - 2);
  });

  const courtTex = makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c2410c';
    ctx.fillRect(24, 20, w - 48, h - 40);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 20, w - 48, h - 40);
    ctx.beginPath();
    ctx.moveTo(w / 2, 20);
    ctx.lineTo(w / 2, h - 20);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(24, h / 2 - 36, 72, 72);
    ctx.strokeRect(w - 96, h / 2 - 36, 72, 72);
    ctx.beginPath();
    ctx.arc(54, h / 2, 78, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - 54, h / 2, 78, Math.PI * 0.56, Math.PI * 1.44);
    ctx.stroke();
  });

  const plazaMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.88 });
  const grateMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.6 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.8 });
  const claddingLightMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.48, metalness: 0.25 });
  const claddingDarkMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.3 });
  const aluMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.32, metalness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#28527a',
    emissive: '#0f172a',
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.55,
  });
  const warmGlassMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#fb923c',
    emissiveIntensity: 0.32,
    roughness: 0.18,
    metalness: 0.45,
  });
  const orangeDomeMat = new THREE.MeshStandardMaterial({
    color: '#e05822',
    roughness: 0.42,
    metalness: 0.16,
  });
  const accentOrangeMat = new THREE.MeshStandardMaterial({
    color: '#ea580c',
    emissive: '#ea580c',
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });
  const seamMat = new THREE.MeshStandardMaterial({ color: '#1a1d24', roughness: 0.45, metalness: 0.5 });
  const solarMat = new THREE.MeshStandardMaterial({ color: '#172554', roughness: 0.22, metalness: 0.6 });
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.35,
    emissive: '#ffffff',
    emissiveMap: signTex,
    emissiveIntensity: 0.25,
  });
  const courtMat = new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.75 });

  // --- 1. Exact 1:1 OSM Footprint Extrusion (bld 37, 296.7 x 265.3 m, h = 10.2 m) ---
  // Matches c_-1_0.json buildings[37] in local coords around (-312.0, 72.0), rotY = -2.896
  const b37Pts: [number, number][] = [
    [21.4, -118], [24.3, -114.4], [4.3, -97.9], [1.4, -101.4],
    [-175.6, 46.6], [-135.6, 95.6], [-56.5, 29.9], [-53.8, 33.1],
    [-44.1, 27.7], [-34.7, 23.6], [-26.1, 20.7], [-10.1, 17.2],
    [8.1, 16.1], [22.4, 17.3], [39.4, 21.1], [51.4, 25.8],
    [58.7, 29.2], [65.1, 33.1], [68.9, 29.9], [87.4, 52.3],
    [110.4, 32.9], [23.5, -74.3], [40.2, -88.7], [43.1, -91.2],
    [59.8, -70.7], [61.4, -72], [81.4, -88.7], [117.1, -118.4],
    [121.1, -121.5], [83.7, -169.7],
  ];

  const mallShape = new THREE.Shape();
  mallShape.moveTo(b37Pts[0][0], -b37Pts[0][1]);
  for (let i = 1; i < b37Pts.length; i++) {
    mallShape.lineTo(b37Pts[i][0], -b37Pts[i][1]);
  }
  mallShape.closePath();

  // Main 10.2 m volume + -3.0 m foundation skirt so sloped terrain never leaves gaps
  const mallGeo = new THREE.ExtrudeGeometry(mallShape, { depth: 13.2, bevelEnabled: false });
  mallGeo.rotateX(-Math.PI / 2);
  const mallMesh = new THREE.Mesh(mallGeo, claddingLightMat);
  mallMesh.position.y = -3.0;
  mallMesh.castShadow = true;
  mallMesh.receiveShadow = true;
  g.add(mallMesh);

  // Dark slate plinth & aluminum roof cornice band following the exact 30-vertex perimeter
  const plinthGeo = new THREE.ExtrudeGeometry(mallShape, {
    depth: 1.5,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.2,
    bevelSegments: 1,
  });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthBand = new THREE.Mesh(plinthGeo, claddingDarkMat);
  plinthBand.position.y = -0.1;
  g.add(plinthBand);

  const corniceGeo = new THREE.ExtrudeGeometry(mallShape, {
    depth: 0.55,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.25,
    bevelSegments: 1,
  });
  corniceGeo.rotateX(-Math.PI / 2);
  const corniceBand = new THREE.Mesh(corniceGeo, aluMat);
  corniceBand.position.y = 9.9;
  g.add(corniceBand);

  // Upper cinema / leisure box rising behind the Plaça del Centenari bay
  const cinemaBox = new THREE.Mesh(new THREE.BoxGeometry(38, 4.6, 22), claddingDarkMat);
  cinemaBox.position.set(-14, 12.5, -2);
  cinemaBox.castShadow = true;
  cinemaBox.receiveShadow = true;
  g.add(cinemaBox);

  // Cinema vertical orange accent fins facing Plaça del Centenari (+Z)
  for (let i = 0; i < 5; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.8, 0.45), accentOrangeMat);
    fin.position.set(-29 + i * 7.5, 12.5, 9.15);
    g.add(fin);
  }

  // Concave curved glazed curtain wall along the exact Plaça del Centenari bay (b37Pts[7..17])
  for (let i = 7; i < 17; i++) {
    const [x0, z0] = b37Pts[i];
    const [x1, z1] = b37Pts[i + 1];
    const segW = Math.hypot(x1 - x0, z1 - z0);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const ang = -Math.atan2(z1 - z0, x1 - x0);

    const bay = new THREE.Mesh(
      new THREE.BoxGeometry(segW + 0.1, 8.2, 0.45),
      i % 3 === 1 ? warmGlassMat : glassMat
    );
    bay.position.set(mx, 5.4, mz);
    bay.rotation.y = ang;
    g.add(bay);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 9.2, 0.8), claddingDarkMat);
    fin.position.set(x0, 5.2, z0);
    fin.rotation.y = ang;
    g.add(fin);
  }

  // Cantilevered Entrance Canopy, Glazed Vestibule & Sign Fascia centered on Plaça del Centenari
  const vestibule = new THREE.Mesh(new THREE.BoxGeometry(16, 4.4, 3.6), warmGlassMat);
  vestibule.position.set(-8, 2.2, 17.6);
  g.add(vestibule);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(22, 0.52, 6.5), aluMat);
  canopy.position.set(-8, 4.9, 19.6);
  canopy.castShadow = true;
  g.add(canopy);

  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(14.5, 1.95, 0.42), signMat);
  signBoard.position.set(-8, 6.0, 22.7);
  g.add(signBoard);

  for (const cx of [-17.5, -8.0, 1.5]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.8, 8), aluMat);
    col.position.set(cx, 2.4, 21.8);
    g.add(col);
  }

  // --- 3. Iconic Geodesic Basketball Sphere (35 m diameter, ~23 m tall) ---
  const sphereR = 17.5;
  const sphereCenter = new THREE.Vector3(24.0, 6.5, 6.0);

  // Tapered brick plinth berm rising under the sphere base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(15.2, 18.4, 1.8, 24), plazaMat);
  plinth.position.set(sphereCenter.x, 0.8, sphereCenter.z);
  plinth.receiveShadow = true;
  g.add(plinth);

  const ico = new THREE.IcosahedronGeometry(sphereR, 3);
  const posAttr = ico.getAttribute('position');
  const triCount = posAttr.count / 3;

  const orangeVerts: number[] = [];
  const glassVerts: number[] = [];
  const edgeMap = new Map<string, [THREE.Vector3, THREE.Vector3]>();

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const centroid = new THREE.Vector3();

  const edgeKey = (p: THREE.Vector3, q: THREE.Vector3): string => {
    const kp = `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`;
    const kq = `${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)}`;
    return kp < kq ? `${kp}|${kq}` : `${kq}|${kp}`;
  };

  for (let i = 0; i < triCount; i++) {
    vA.fromBufferAttribute(posAttr, i * 3);
    vB.fromBufferAttribute(posAttr, i * 3 + 1);
    vC.fromBufferAttribute(posAttr, i * 3 + 2);

    centroid.copy(vA).add(vB).add(vC).divideScalar(3);
    const worldY = centroid.y + sphereCenter.y;

    if (worldY < 0.25) continue;

    // Sawtooth alternating glazed & orange triangles at base (ref1.jpg):
    // Triangles pointing UP (apex above centroid) are glazed; pointing DOWN are orange.
    const vMaxY = Math.max(vA.y, vB.y, vC.y);
    const vMinY = Math.min(vA.y, vB.y, vC.y);
    const pointsUp = (vMaxY - centroid.y) > (centroid.y - vMinY);
    const isBaseGlazed = worldY < 4.8 && pointsUp;
    const isSideWindowCluster =
      centroid.x < -7.5 && centroid.z > 2.0 && worldY < 14.5 && worldY > 3.5;
    const target = isBaseGlazed || isSideWindowCluster ? glassVerts : orangeVerts;

    target.push(
      vA.x + sphereCenter.x, vA.y + sphereCenter.y, vA.z + sphereCenter.z,
      vB.x + sphereCenter.x, vB.y + sphereCenter.y, vB.z + sphereCenter.z,
      vC.x + sphereCenter.x, vC.y + sphereCenter.y, vC.z + sphereCenter.z
    );

    const pairs: [THREE.Vector3, THREE.Vector3][] = [
      [vA.clone(), vB.clone()],
      [vB.clone(), vC.clone()],
      [vC.clone(), vA.clone()],
    ];
    for (const [p, q] of pairs) {
      const k = edgeKey(p, q);
      if (!edgeMap.has(k)) edgeMap.set(k, [p, q]);
    }
  }
  ico.dispose();

  if (orangeVerts.length > 0) {
    const gOrange = new THREE.BufferGeometry();
    gOrange.setAttribute('position', new THREE.Float32BufferAttribute(orangeVerts, 3));
    gOrange.computeVertexNormals();
    const mOrange = new THREE.Mesh(gOrange, orangeDomeMat);
    mOrange.castShadow = true;
    mOrange.receiveShadow = true;
    g.add(mOrange);
  }

  if (glassVerts.length > 0) {
    const gGlass = new THREE.BufferGeometry();
    gGlass.setAttribute('position', new THREE.Float32BufferAttribute(glassVerts, 3));
    gGlass.computeVertexNormals();
    const mGlass = new THREE.Mesh(gGlass, glassMat);
    mGlass.castShadow = true;
    mGlass.receiveShadow = true;
    g.add(mGlass);
  }

  // Geodesic structural seam ribs between panels
  const strutGeo = new THREE.BoxGeometry(0.11, 0.11, 1);
  const up = new THREE.Vector3(0, 0, 1);
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const norm = new THREE.Vector3();
  for (const [p, q] of edgeMap.values()) {
    mid.copy(p).add(q).multiplyScalar(0.5);
    if (mid.y + sphereCenter.y < 0.35) continue;
    dir.copy(q).sub(p);
    const len = dir.length();
    if (len < 0.1) continue;
    norm.copy(mid).normalize();
    const strut = new THREE.Mesh(strutGeo, seamMat);
    strut.position.copy(mid).addScaledVector(norm, 0.04).add(sphereCenter);
    strut.quaternion.setFromUnitVectors(up, dir.normalize());
    strut.scale.set(1, 1, len);
    g.add(strut);
  }

  // Sleek outer curved tubular steel arch flanking the sphere (ref1.jpg)
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(sphereR + 0.65, 0.14, 6, 28, Math.PI * 0.92),
    aluMat
  );
  arch.position.copy(sphereCenter);
  arch.rotation.y = Math.PI * 0.22;
  g.add(arch);

  // --- 4. Rooftop Basketball Court, Solar Panel Arrays & HVAC ---
  const roofCourt = new THREE.Mesh(new THREE.BoxGeometry(24, 0.12, 13), courtMat);
  roofCourt.position.set(-12, 10.26, -24);
  g.add(roofCourt);

  for (const hx of [-22.8, -1.2]) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.0, 0.18), aluMat);
    pole.position.set(hx, 11.7, -24);
    g.add(pole);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 1.8), aluMat);
    board.position.set(hx + (hx < -12 ? 0.5 : -0.5), 13.0, -24);
    g.add(board);
  }

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 2.2), solarMat);
      panel.position.set(-24 + col * 4.6, 15.0, -6 + row * 3.8);
      panel.rotation.x = 0.32;
      g.add(panel);
    }
  }

  for (let i = 0; i < 3; i++) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 2.4), concreteMat);
    hvac.position.set(-36 + i * 5.2, 10.9, -16);
    g.add(hvac);
  }

  return g;
}
