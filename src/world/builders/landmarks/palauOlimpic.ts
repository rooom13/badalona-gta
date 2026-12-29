import * as THREE from 'three';

/**
 * 6. Palau Municipal d'Esports (Palau Olímpic, 1991, Bonell & Rius)
 * 1:1 metric scale (~130 x 114 x 24 m), centered at (0, 0, 0), ground at y = 0.
 * Monumental entrance & plaza face +Z (Av. d'Alfons XIII).
 */
export function createPalauOlimpic(): THREE.Group {
  const g = new THREE.Group();

  const whiteStoneMat = new THREE.MeshStandardMaterial({ color: '#e6e8eb', roughness: 0.68 });
  const plazaMat = new THREE.MeshStandardMaterial({ color: '#dcdfe3', roughness: 0.78 });
  const darkBaseMat = new THREE.MeshStandardMaterial({ color: '#25292e', roughness: 0.55, metalness: 0.15 });
  const greenPatinaMat = new THREE.MeshStandardMaterial({ color: '#83a695', roughness: 0.46, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1f364d', roughness: 0.16, metalness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#9ca5af', roughness: 0.56, metalness: 0.38 });
  const trussMat = new THREE.MeshStandardMaterial({ color: '#d0d7df', roughness: 0.45, metalness: 0.55 });
  const skylightMat = new THREE.MeshStandardMaterial({ color: '#b8d0dc', roughness: 0.2, metalness: 0.4 });

  // ─── 1. Stepped Plaza Podium & Monumental Front Stairs (+Z) ─────────────────
  // Main elliptical podium terrace (y = 0 to 1.8)
  const podium = new THREE.Mesh(new THREE.CylinderGeometry(64, 66, 1.8, 48), plazaMat);
  podium.scale.set(1.06, 1, 0.88);
  podium.position.y = 0.9;
  podium.receiveShadow = true;
  g.add(podium);

  // Broad front plaza steps (+Z) aligned with the twin-wing frontage
  for (let s = 0; s < 4; s++) {
    const stepW = 96 - s * 1.8;
    const stepD = 16 - s * 2.2;
    const step = new THREE.Mesh(new THREE.BoxGeometry(stepW, 0.45, stepD), plazaMat);
    step.position.set(0, 0.225 + s * 0.45, 53.5 - s * 1.1);
    step.receiveShadow = true;
    g.add(step);
  }

  // Monumental central staircase rising from plaza (y=1.8, z=51) up to foyer (y=4.0, z=36)
  const numStairs = 9;
  for (let s = 0; s < numStairs; s++) {
    const t = s / (numStairs - 1);
    const stairW = 36 - t * 1.5;
    const stairD = 16 - t * 13.5;
    const stair = new THREE.Mesh(new THREE.BoxGeometry(stairW, 0.28, stairD), plazaMat);
    stair.position.set(0, 1.94 + s * 0.26, 44.5 - t * 6.8);
    stair.receiveShadow = true;
    g.add(stair);
  }

  // ─── 2. Elliptical Core (Open-Front Arc) ───────────────────────────────────
  // Three.js CylinderGeometry: theta=0 is +Z. Skip front court |theta| < 0.54 rad.
  const openHalfAngle = 0.54;
  const arcStart = openHalfAngle;
  const arcLength = Math.PI * 2 - openHalfAngle * 2;

  // Dark lower concourse (y = 1.8 to 6.0)
  const lowerConcourse = new THREE.Mesh(
    new THREE.CylinderGeometry(55.5, 56.5, 4.2, 44, 1, false, arcStart, arcLength),
    darkBaseMat,
  );
  lowerConcourse.scale.set(1.05, 1, 0.85);
  lowerConcourse.position.y = 3.9;
  lowerConcourse.castShadow = true;
  lowerConcourse.receiveShadow = true;
  g.add(lowerConcourse);

  // Projecting dark-metal horizontal canopy band at y = 6.05
  const lowerCornice = new THREE.Mesh(
    new THREE.CylinderGeometry(58.2, 58.2, 0.45, 44, 1, false, arcStart, arcLength),
    darkBaseMat,
  );
  lowerCornice.scale.set(1.05, 1, 0.85);
  lowerCornice.position.y = 6.05;
  g.add(lowerCornice);

  // Recessed upper gallery glass/shadow wall (y = 6.2 to 16.8)
  const upperGallery = new THREE.Mesh(
    new THREE.CylinderGeometry(53.5, 53.5, 10.6, 44, 1, false, arcStart, arcLength),
    glassMat,
  );
  upperGallery.scale.set(1.05, 1, 0.85);
  upperGallery.position.y = 11.5;
  g.add(upperGallery);

  // White structural spandrel/eaves ring at top of colonnade (y = 16.7 to 17.6)
  const upperCornice = new THREE.Mesh(
    new THREE.CylinderGeometry(59.2, 58.8, 0.9, 44, 1, false, arcStart, arcLength),
    whiteStoneMat,
  );
  upperCornice.scale.set(1.05, 1, 0.85);
  upperCornice.position.y = 17.15;
  upperCornice.castShadow = true;
  g.add(upperCornice);

  // ─── 3. Radial White Concrete Fins / Buttresses (Flanks & Rear) ─────────────
  const finCount = 32;
  for (let i = 0; i < finCount; i++) {
    const a = (i / finCount) * Math.PI * 2;
    const dFront = Math.abs(Math.atan2(Math.sin(a - Math.PI * 0.5), Math.cos(a - Math.PI * 0.5)));
    if (dFront < 0.56) continue;

    const rx = 58.2 * 1.05;
    const rz = 58.2 * 0.85;
    const fx = Math.cos(a) * rx;
    const fz = Math.sin(a) * rz;

    // Upper white fin (y = 6.1 to 17.3)
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.05, 11.2, 4.4), whiteStoneMat);
    fin.position.set(fx, 11.7, fz);
    fin.rotation.y = -a + Math.PI * 0.5;
    fin.castShadow = true;
    fin.receiveShadow = true;
    g.add(fin);

    // Lower dark granite pier beneath each fin (y = 1.8 to 6.1)
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.3, 3.6), darkBaseMat);
    pier.position.set(Math.cos(a) * 57.6 * 1.05, 3.95, Math.sin(a) * 57.6 * 0.85);
    pier.rotation.y = -a + Math.PI * 0.5;
    pier.castShadow = true;
    g.add(pier);
  }

  // ─── 4. Twin Angled Monumental Entrance Wings (+Z Front) ────────────────────
  for (const side of [-1, 1] as const) {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(side * 18, -33);
    wingShape.lineTo(side * 31, -53);
    wingShape.lineTo(side * 57, -25);
    wingShape.lineTo(side * 44, -22);
    wingShape.closePath();

    // Dark granite base of wing (y = 1.8 to 6.2)
    const baseGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 4.4, bevelEnabled: false });
    baseGeo.rotateX(-Math.PI / 2);
    const wingBase = new THREE.Mesh(baseGeo, darkBaseMat);
    wingBase.position.y = 1.8;
    wingBase.castShadow = true;
    wingBase.receiveShadow = true;
    g.add(wingBase);

    // White stone upper body of wing (y = 6.2 to 18.6)
    const upperGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 12.4, bevelEnabled: false });
    upperGeo.rotateX(-Math.PI / 2);
    const wingUpper = new THREE.Mesh(upperGeo, whiteStoneMat);
    wingUpper.position.y = 6.2;
    wingUpper.castShadow = true;
    wingUpper.receiveShadow = true;
    g.add(wingUpper);

    // Horizontal ribbon window band on outer flank of wing
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.8, 30), glassMat);
    winBand.position.set(side * 44.5, 7.6, 38.5);
    winBand.rotation.y = side * -0.74;
    g.add(winBand);

    // Thin projecting dark-metal canopy ledge at top of dark granite base (y = 6.2)
    const wingLedge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 36), darkBaseMat);
    wingLedge.position.set(side * 44.5, 6.2, 38.8);
    wingLedge.rotation.y = side * -0.74;
    g.add(wingLedge);

    // Inner-face portal recess near the prow
    const portal = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.2, 4.2), darkBaseMat);
    portal.position.set(side * 24.4, 8.8, 43.4);
    portal.rotation.y = side * 0.57;
    g.add(portal);

    // Flagpoles just in front of inner face of each wing
    for (let p = 0; p < 3; p++) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 10.5, 6), trussMat);
      pole.position.set(side * (20.5 + p * 3.4), 7.2, 41.2 + p * 4.2);
      g.add(pole);
    }
  }

  // ─── 5. Recessed Central Glazed Foyer & Pale-Green Tambour/Canopy ──────────
  // Glazed curtain wall at top of stairs (z = 34.5, y = 4.0 to 13.8)
  const foyerGlass = new THREE.Mesh(new THREE.BoxGeometry(38, 9.8, 1.2), glassMat);
  foyerGlass.position.set(0, 8.9, 34.5);
  g.add(foyerGlass);

  // Vertical mullions & horizontal mezzanine rail on foyer glass
  for (let m = -3; m <= 3; m++) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.28, 9.8, 1.5), trussMat);
    mullion.position.set(m * 5.2, 8.9, 34.6);
    g.add(mullion);
  }
  const foyerRail = new THREE.Mesh(new THREE.BoxGeometry(38, 0.45, 1.6), trussMat);
  foyerRail.position.set(0, 11.4, 34.7);
  g.add(foyerRail);

  const centerPier = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 9.8, 10), darkBaseMat);
  centerPier.position.set(0, 8.9, 38.2);
  g.add(centerPier);

  // Projecting pale-green entrance canopy (y = 13.8 to 14.7)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(39, 0.9, 12.5), greenPatinaMat);
  canopy.position.set(0, 14.25, 40.2);
  canopy.castShadow = true;
  g.add(canopy);

  // Pale-green upper wall behind canopy (y = 14.7 to 20.6)
  const frontAtticWall = new THREE.Mesh(new THREE.BoxGeometry(38, 5.9, 1.2), greenPatinaMat);
  frontAtticWall.position.set(0, 17.65, 34.5);
  g.add(frontAtticWall);

  // Central cylindrical pale-green tambour/drum proud in front of attic (y = 14.7 to 18.2)
  const tambour = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 3.5, 24), greenPatinaMat);
  tambour.position.set(0, 16.45, 43.2);
  tambour.castShadow = true;
  g.add(tambour);

  // Elliptical disc canopy atop the tambour
  const tambourDisc = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 8.8, 0.38, 24), greenPatinaMat);
  tambourDisc.scale.set(1.2, 1, 0.58);
  tambourDisc.position.set(0, 18.25, 43.2);
  g.add(tambourDisc);

  // Central antenna / mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 9.5, 6), trussMat);
  mast.position.set(0, 23.0, 43.2);
  g.add(mast);

  // ─── 6. Upper Pale-Green Attic Drum & Trussed Roof ─────────────────────────
  const atticDrum = new THREE.Mesh(new THREE.CylinderGeometry(52.5, 53.0, 3.2, 48), greenPatinaMat);
  atticDrum.scale.set(1.05, 1, 0.85);
  atticDrum.position.y = 19.1;
  atticDrum.castShadow = true;
  g.add(atticDrum);

  // Slightly domed metallic roof deck (y = 20.7 to 21.8)
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(46.0, 52.8, 1.3, 48), roofMat);
  roof.scale.set(1.05, 1, 0.85);
  roof.position.y = 21.3;
  roof.receiveShadow = true;
  g.add(roof);

  // 6 exposed steel roof trusses (3 pairs) spanning across Z + skylight strips
  const trussXs = [-26, -21, -2.5, 2.5, 21, 26];
  for (const tx of trussXs) {
    const chord = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.6, 74), trussMat);
    chord.position.set(tx, 22.3, 0);
    chord.castShadow = true;
    g.add(chord);
  }
  for (const sx of [-23.5, 0, 23.5]) {
    const skylight = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.5, 70), skylightMat);
    skylight.position.set(sx, 22.0, 0);
    g.add(skylight);
  }
  const spine = new THREE.Mesh(new THREE.BoxGeometry(58, 1.8, 1.6), trussMat);
  spine.position.set(0, 22.4, 0);
  g.add(spine);

  return g;
}
