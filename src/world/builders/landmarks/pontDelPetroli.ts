import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

function makeBoardwalkTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#5e4c40';
      ctx.fillRect(0, 0, w, h);
      const planks = 16;
      const pw = w / planks;
      for (let i = 0; i < planks; i++) {
        const shade = Math.sin(i * 2.7) * 10;
        const r = Math.round(108 + shade);
        const g = Math.round(88 + shade * 0.8);
        const b = Math.round(74 + shade * 0.7);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(i * pw + 1, 0, pw - 2, h);
        ctx.fillStyle = 'rgba(28, 20, 16, 0.55)';
        ctx.fillRect(i * pw, 0, 1.5, h);
      }
    },
    repeatX,
    repeatY
  );
}

function addRailingSegment(
  parent: THREE.Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  deckY: number,
  inwardX: number,
  inwardZ: number,
  steelMat: THREE.Material,
  wireMat: THREE.Material,
  shoeMat: THREE.Material,
  postSpacing = 4.0
) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;
  const angle = Math.atan2(dx, dz);
  const steps = Math.max(1, Math.round(len / postSpacing));

  // Continuous brushed-steel top handrail + 3 horizontal tension cables
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, len + 0.06), steelMat);
  topRail.position.set((x1 + x2) * 0.5 + inwardX * 0.08, deckY + 1.08, (z1 + z2) * 0.5 + inwardZ * 0.08);
  topRail.rotation.y = angle;
  parent.add(topRail);

  for (const hy of [0.28, 0.54, 0.8]) {
    const wire = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, len), wireMat);
    wire.position.set((x1 + x2) * 0.5, deckY + hy, (z1 + z2) * 0.5);
    wire.rotation.y = angle;
    parent.add(wire);
  }

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const pz = z1 + dz * t;

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.11), shoeMat);
    shoe.position.set(px, deckY + 0.02, pz);
    parent.add(shoe);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.74, 0.055), steelMat);
    lower.position.set(px, deckY + 0.39, pz);
    parent.add(lower);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.05), steelMat);
    upper.position.set(px + inwardX * 0.04, deckY + 0.91, pz + inwardZ * 0.04);
    upper.rotation.z = -inwardX * 0.22;
    upper.rotation.x = inwardZ * 0.22;
    parent.add(upper);
  }
}

/**
 * Pont del Petroli (Badalona): 1:1 247 m concrete & timber pier extending along +X
 * from beach level (y = 0) with deck at y = 4.5 m, 16 splayed pile bents,
 * T-shaped end viewing platform, and yellow oceanographic mast.
 */
export function createPontDelPetroli(): THREE.Group {
  const g = new THREE.Group();

  const concMat = new THREE.MeshStandardMaterial({ color: '#c8c4bc', roughness: 0.88 });
  const concDarkMat = new THREE.MeshStandardMaterial({ color: '#9c9890', roughness: 0.9 });
  const pileMat = new THREE.MeshStandardMaterial({ color: '#3b3d3e', roughness: 0.78, metalness: 0.35 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#a8b0b8', roughness: 0.38, metalness: 0.78 });
  const wireMat = new THREE.MeshStandardMaterial({ color: '#788088', roughness: 0.45, metalness: 0.75 });
  const mastMat = new THREE.MeshStandardMaterial({ color: '#e59400', roughness: 0.45, metalness: 0.25 });
  const woodBenchMat = new THREE.MeshStandardMaterial({ color: '#5c4332', roughness: 0.85 });

  const walkwayTex = makeBoardwalkTexture(32, 1);
  const walkwayWoodMat = new THREE.MeshStandardMaterial({ map: walkwayTex, roughness: 0.86 });
  const platTex = makeBoardwalkTexture(4, 3);
  const platWoodMat = new THREE.MeshStandardMaterial({ map: platTex, roughness: 0.86 });

  const deckY = 4.5;
  const walkwayLen = 236;
  const walkwayW = 3.4;

  // 1. Landward concrete abutment & stepped beach approach at x = -1.5..4 m
  const abutment = new THREE.Mesh(new THREE.BoxGeometry(3.6, 5.2, walkwayW + 0.5), concDarkMat);
  abutment.position.set(1.8, 1.9, 0);
  abutment.castShadow = true;
  abutment.receiveShadow = true;
  g.add(abutment);

  for (let s = 0; s < 4; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, walkwayW + 0.3), concMat);
    step.position.set(-0.4 - s * 0.9, 3.95 - s * 1.05, 0);
    step.receiveShadow = true;
    g.add(step);
  }

  // 2. Main walkway deck slab + wood boardwalk inlay
  const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(walkwayLen, 0.38, walkwayW), concMat);
  deckSlab.position.set(walkwayLen * 0.5, deckY - 0.19, 0);
  deckSlab.castShadow = true;
  deckSlab.receiveShadow = true;
  g.add(deckSlab);

  const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(walkwayLen, 0.04, 2.66), walkwayWoodMat);
  boardwalk.position.set(walkwayLen * 0.5, deckY + 0.015, 0);
  boardwalk.receiveShadow = true;
  g.add(boardwalk);

  // Two continuous longitudinal concrete T/I-beams under the deck
  for (const bz of [-0.95, 0.95]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(walkwayLen, 0.62, 0.42), concDarkMat);
    beam.position.set(walkwayLen * 0.5, deckY - 0.69, bz);
    beam.castShadow = true;
    g.add(beam);
  }

  // 3. 16 pile bents (trapezoidal crossbeam + 4 splayed dark steel piles)
  const bentCount = 16;
  const firstBentX = 12;
  const bentStep = (228 - firstBentX) / (bentCount - 1);
  const pileGeo = new THREE.CylinderGeometry(0.18, 0.2, 6.2, 6);

  for (let i = 0; i < bentCount; i++) {
    const bx = firstBentX + i * bentStep;

    const capUpper = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.46, 4.45), concMat);
    capUpper.position.set(bx, deckY - 1.22, 0);
    capUpper.castShadow = true;
    g.add(capUpper);

    const capLower = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 3.55), concDarkMat);
    capLower.position.set(bx, deckY - 1.58, 0);
    g.add(capLower);

    for (const sz of [-1.15, 1.15]) {
      for (const sx of [-1, 1]) {
        const pile = new THREE.Mesh(pileGeo, pileMat);
        pile.position.set(bx + sx * 0.72, deckY - 4.42, sz);
        pile.rotation.z = sx * 0.21;
        pile.castShadow = true;
        g.add(pile);
      }
    }
  }

  // 4. T-shaped end platform (x = 236..247, z = -6.5..+6.5 -> 11 m x 13 m)
  const platX0 = 236;
  const platLen = 11.0;
  const platW = 13.0;
  const platCx = platX0 + platLen * 0.5;

  const platSlab = new THREE.Mesh(new THREE.BoxGeometry(platLen, 0.42, platW), concMat);
  platSlab.position.set(platCx, deckY - 0.21, 0);
  platSlab.castShadow = true;
  platSlab.receiveShadow = true;
  g.add(platSlab);

  const platWood = new THREE.Mesh(new THREE.BoxGeometry(platLen - 0.8, 0.04, platW - 0.8), platWoodMat);
  platWood.position.set(platCx, deckY + 0.015, 0);
  platWood.receiveShadow = true;
  g.add(platWood);

  // Under-platform concrete crossbeams & 6 heavy vertical piles
  for (const px of [238.0, 245.0]) {
    const pBeam = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, platW - 0.6), concDarkMat);
    pBeam.position.set(px, deckY - 0.78, 0);
    g.add(pBeam);

    for (const pz of [-5.0, 0, 5.0]) {
      const pPile = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 7.2, 8), pileMat);
      pPile.position.set(px, deckY - 4.5, pz);
      pPile.castShadow = true;
      g.add(pPile);
    }
  }

  // 5. Railings along walkway & T-platform perimeter
  addRailingSegment(g, 0.2, -1.56, platX0, -1.56, deckY, 0, 1, steelMat, wireMat, mastMat, 4.0);
  addRailingSegment(g, 0.2, 1.56, platX0, 1.56, deckY, 0, -1, steelMat, wireMat, mastMat, 4.0);

  const px1 = platX0 + platLen - 0.16;
  const pzMax = platW * 0.5 - 0.16;
  // Back wings of T-platform
  addRailingSegment(g, platX0 + 0.16, -1.56, platX0 + 0.16, -pzMax, deckY, 1, 0, steelMat, wireMat, mastMat, 2.4);
  addRailingSegment(g, platX0 + 0.16, 1.56, platX0 + 0.16, pzMax, deckY, 1, 0, steelMat, wireMat, mastMat, 2.4);
  // Side wings of T-platform
  addRailingSegment(g, platX0 + 0.16, -pzMax, px1, -pzMax, deckY, 0, 1, steelMat, wireMat, mastMat, 2.6);
  addRailingSegment(g, platX0 + 0.16, pzMax, px1, pzMax, deckY, 0, -1, steelMat, wireMat, mastMat, 2.6);
  // Seaward front edge of T-platform
  addRailingSegment(g, px1, -pzMax, px1, pzMax, deckY, -1, 0, steelMat, wireMat, mastMat, 2.6);

  // 6. Yellow oceanographic / weather mast on right wing (x = 242.5, z = 4.4)
  const mx = 242.5;
  const mz = 4.4;
  const mastBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.6, 8), mastMat);
  mastBase.position.set(mx, deckY + 1.8, mz);
  mastBase.castShadow = true;
  g.add(mastBase);

  const basketFloor = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.68, 0.1, 8), steelMat);
  basketFloor.position.set(mx, deckY + 3.6, mz);
  g.add(basketFloor);

  const instrBox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.65), concMat);
  instrBox.position.set(mx, deckY + 4.05, mz);
  g.add(instrBox);

  const basketRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.03, 4, 8), steelMat);
  basketRing.rotation.x = Math.PI * 0.5;
  basketRing.position.set(mx, deckY + 4.65, mz);
  g.add(basketRing);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bPost = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.08, 0.03), steelMat);
    bPost.position.set(mx + Math.cos(a) * 1.06, deckY + 4.12, mz + Math.sin(a) * 1.06);
    bPost.rotation.z = -Math.cos(a) * 0.1;
    bPost.rotation.x = Math.sin(a) * 0.1;
    g.add(bPost);
  }

  const mastTop = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.8, 6), mastMat);
  mastTop.position.set(mx, deckY + 5.8, mz);
  g.add(mastTop);

  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.9), steelMat);
  crossArm.position.set(mx, deckY + 6.95, mz);
  g.add(crossArm);

  // 7. Bench & info lectern on left wing (x = 242.5, z = -4.8)
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 2.2), woodBenchMat);
  bench.position.set(242.5, deckY + 0.35, -4.8);
  g.add(bench);

  return g;
}
