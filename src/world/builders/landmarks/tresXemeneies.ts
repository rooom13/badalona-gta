import * as THREE from 'three';
import { makeCanvasTex } from './LandmarkHelpers';

/**
 * Generates a weathered brutalist concrete texture with horizontal slip-form
 * casting seams and subtle vertical rain-streak weathering.
 */
function makeBrutalistConcreteTex(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#b9ae9a';
      ctx.fillRect(0, 0, w, h);

      // Subtle vertical weathering streaks
      for (let x = 0; x < w; x += 4) {
        const n = Math.sin(x * 0.19) * 0.5 + Math.cos(x * 0.43) * 0.5;
        ctx.fillStyle =
          n > 0
            ? `rgba(248, 240, 226, ${(n * 0.055).toFixed(3)})`
            : `rgba(58, 50, 40, ${(-n * 0.065).toFixed(3)})`;
        ctx.fillRect(x, 0, 4, h);
      }

      // Horizontal slip-form lift bands
      const bands = 16;
      const bh = h / bands;
      for (let i = 0; i < bands; i++) {
        const y = i * bh;
        const delta = Math.sin(i * 2.7) * 6.5;
        ctx.fillStyle =
          delta > 0
            ? `rgba(255, 248, 232, ${(delta / 255).toFixed(3)})`
            : `rgba(65, 56, 44, ${(-delta / 255).toFixed(3)})`;
        ctx.fillRect(0, y + 1, w, bh - 2);

        // Formwork joint seam
        ctx.fillStyle = 'rgba(72, 62, 50, 0.25)';
        ctx.fillRect(0, y, w, 1.5);
      }
    },
    2,
    6
  );
}

/**
 * Generates the red-and-white checkered aviation warning crown texture.
 */
function makeAviationCrownTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 64, (ctx, w, h) => {
    const cols = 16;
    const rows = 2;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#dc2626' : '#f1f5f9';
        ctx.fillRect(c * cw, r * rh, cw + 0.5, rh + 0.5);
      }
    }
  });
}

/**
 * Generates horizontal industrial louver / clerestory strip texture for the turbine hall.
 */
function makeIndustrialLouverTex(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#252a32';
      ctx.fillRect(0, 0, w, h);
      for (let y = 4; y < h; y += 8) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(0, y, w, 2);
      }
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = '#1b1f26';
        ctx.fillRect(x, 0, 3, h);
      }
    },
    6,
    1
  );
}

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

/**
 * Builds the smooth hyperbolic-flared chimney shaft geometry from y = 78m to y = 175m.
 */
function makeChimneyShaftGeo(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(9.0, 78.0),
    new THREE.Vector2(7.6, 83.0),
    new THREE.Vector2(6.5, 90.0),
    new THREE.Vector2(5.7, 100.0),
    new THREE.Vector2(5.15, 115.0),
    new THREE.Vector2(4.65, 135.0),
    new THREE.Vector2(4.25, 155.0),
    new THREE.Vector2(3.95, 173.5),
    new THREE.Vector2(4.65, 174.2), // Corbelled observation collar
    new THREE.Vector2(4.65, 175.6),
    new THREE.Vector2(3.85, 175.8),
  ];
  return new THREE.LatheGeometry(pts, 18);
}

/**
 * 9. Les Tres Xemeneies (Central Tèrmica de Sant Adrià de Besòs, 1973)
 * Brutalist reinforced-concrete thermal power station:
 * - Three 78 m twin-drum concrete boiler towers with recessed steel boiler bays,
 *   rust-painted cross-girders, and cantilevered upper control boxes
 * - Three 200 m hyperbolic-flared concrete chimneys with upper observation collars,
 *   light metallic upper flues, and checkered red-and-white aviation crowns
 * - Long brutalist concrete turbine hall (sala de turbines) & auxiliary bay
 */
export function createTresXemeneies(): THREE.Group {
  const g = new THREE.Group();

  const concTex = makeBrutalistConcreteTex();
  const crownTex = makeAviationCrownTex();
  const louverTex = makeIndustrialLouverTex();

  const concMat = new THREE.MeshStandardMaterial({
    map: concTex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const darkConcMat = new THREE.MeshStandardMaterial({
    color: '#827768',
    roughness: 0.92,
    metalness: 0.04,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#343a42',
    roughness: 0.68,
    metalness: 0.45,
  });
  const upperFlueMat = new THREE.MeshStandardMaterial({
    color: '#9aa0a8',
    roughness: 0.48,
    metalness: 0.55,
  });
  const rustMat = new THREE.MeshStandardMaterial({
    color: '#823f33',
    roughness: 0.82,
    metalness: 0.25,
  });
  const voidMat = new THREE.MeshStandardMaterial({
    color: '#14171c',
    roughness: 0.96,
  });
  const crownMat = new THREE.MeshStandardMaterial({
    map: crownTex,
    roughness: 0.62,
  });
  const louverMat = new THREE.MeshStandardMaterial({
    map: louverTex,
    roughness: 0.75,
    metalness: 0.2,
  });

  const sharedShaftGeo = makeChimneyShaftGeo();
  const towerOffsets = [-38, 0, 38];
  const towerZ = -10;

  for (const cx of towerOffsets) {
    const unit = new THREE.Group();
    unit.position.set(cx, 0, towerZ);

    // 1. Twin vertical cylindrical concrete service/stair drums (front & rear)
    for (const sz of [-10.5, 10.5]) {
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(9.2, 9.4, 78, 16),
        concMat
      );
      drum.position.set(0, 39, sz);
      drum.castShadow = true;
      drum.receiveShadow = true;
      unit.add(drum);

      // Subtle roof safety parapet ring atop each drum
      const drumRail = new THREE.Mesh(
        new THREE.CylinderGeometry(9.05, 9.05, 1.1, 16, 1, true),
        steelMat
      );
      drumRail.position.set(0, 78.55, sz);
      unit.add(drumRail);
    }

    // 2. Central boiler core (deeply recessed between the twin drums)
    addBox(unit, 8.5, 76, 15.0, 0, 38, 0, voidMat, false, true);

    // Narrow concrete pilasters flanking the open boiler slot (leaving z in [-4.3, +4.3] open)
    for (const sx of [-8.0, 8.0]) {
      for (const pz of [-5.6, 5.6]) {
        addBox(unit, 2.4, 78, 2.6, sx, 39, pz, darkConcMat);
      }
    }

    // Exposed internal steel boiler grating, catwalks & vertical risers visible inside the open slot
    for (let by = 8; by <= 48; by += 6.5) {
      addBox(unit, 16.8, 0.55, 9.2, 0, by, 0, steelMat, false, true);
    }
    for (const bx of [-6.4, -2.2, 2.2, 6.4]) {
      for (const bz of [-3.2, 3.2]) {
        addBox(unit, 0.65, 50, 0.65, bx, 25, bz, steelMat, false, true);
      }
    }

    // Upper louvered control room bay just under the cantilevered box
    addBox(unit, 15.2, 5.2, 12.6, 0, 50.0, 0, louverMat, false, true);

    // Prominent rust-red horizontal steel girder below the cantilevered box
    addBox(unit, 18.6, 3.4, 13.0, 0, 54.4, 0, rustMat);

    // 3. Cantilevered upper concrete control/hopper box (y = 57..72m)
    addBox(unit, 26.5, 14.2, 14.8, 0, 64.5, 0, concMat);
    // Deep dark rectangular opening on both +X and -X faces
    addBox(unit, 26.9, 8.8, 9.8, 0, 64.8, 0, voidMat, false, false);

    // 4. Flat roof deck connecting the two drums at y = 78m (no overhang past drums)
    addBox(unit, 18.0, 1.6, 21.0, 0, 77.2, 0, concMat);
    for (const sx of [-8.9, 8.9]) {
      addBox(unit, 0.25, 1.1, 21.0, sx, 78.55, 0, steelMat, false, false);
    }
    // Small rooftop equipment boxes & light masts
    addBox(unit, 3.6, 2.2, 2.8, 4.2, 79.1, 11.2, darkConcMat);
    addBox(unit, 2.8, 1.6, 2.2, -4.5, 78.8, -11.4, steelMat);

    // 5. 200m Chimney Shaft rising smoothly from the roof deck (y = 78..200m)
    const shaft = new THREE.Mesh(sharedShaftGeo, concMat);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    unit.add(shaft);

    // Grouped vertical dark louver slots just below the upper collar (y = 166..170m)
    for (let a = 0; a < 4; a++) {
      const ang = (a * Math.PI) / 2 + Math.PI / 4;
      for (const sOff of [-0.65, 0.65]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.4, 0.45), voidMat);
        const tangentX = Math.cos(ang) * sOff;
        const tangentZ = -Math.sin(ang) * sOff;
        slot.position.set(
          Math.sin(ang) * 4.02 + tangentX,
          168.5,
          Math.cos(ang) * 4.02 + tangentZ
        );
        slot.rotation.y = ang;
        unit.add(slot);
      }
    }

    // Catwalk handrail ring on top of the observation collar (y = 175.6m)
    const railRing = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 4.6, 1.0, 16, 1, true),
      steelMat
    );
    railRing.position.set(0, 176.1, 0);
    unit.add(railRing);

    // Narrower upper metallic/light-grey flue (y = 175.5..196.2m)
    const upperFlue = new THREE.Mesh(
      new THREE.CylinderGeometry(2.85, 3.0, 20.7, 14),
      upperFlueMat
    );
    upperFlue.position.set(0, 185.85, 0);
    upperFlue.castShadow = true;
    unit.add(upperFlue);

    // Checkered red-and-white aviation warning crown (y = 196.2..200m)
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(2.96, 2.96, 3.8, 14),
      crownMat
    );
    crown.position.set(0, 198.1, 0);
    unit.add(crown);

    // Dark flue rim cap at y = 200m
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.4, 0.6, 12),
      voidMat
    );
    rim.position.set(0, 200.1, 0);
    unit.add(rim);

    g.add(unit);
  }

  // 6. Turbine Hall (Sala de Turbines) running parallel along +Z side
  const hallZ = 20;
  addBox(g, 114, 24.5, 26, 0, 12.25, hallZ, concMat);
  addBox(g, 114.6, 1.0, 26.6, 0, 24.9, hallZ, darkConcMat);

  // Clerestory industrial louver strip wrapping the turbine hall
  addBox(g, 114.3, 3.4, 26.3, 0, 19.2, hallZ, louverMat, false, false);

  // Vertical concrete structural pilasters along the turbine hall
  for (let px = -52; px <= 52; px += 13) {
    addBox(g, 1.4, 24.6, 26.5, px, 12.3, hallZ, darkConcMat);
  }

  // Rooftop HVAC monitors & auxiliary vent stack on the turbine hall
  addBox(g, 28, 3.0, 8, -22, 26.2, hallZ, darkConcMat);
  addBox(g, 22, 2.4, 7, 24, 25.9, hallZ, steelMat);
  const auxStack = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 1.5, 11, 10),
    rustMat
  );
  auxStack.position.set(36, 30.5, hallZ - 4);
  auxStack.castShadow = true;
  g.add(auxStack);

  // Lower front switchgear / machinery annex
  addBox(g, 106, 10.0, 11, 0, 5.0, hallZ + 18.5, darkConcMat);
  addBox(g, 104, 2.4, 11.3, 0, 7.8, hallZ + 18.5, louverMat, false, false);

  return g;
}
