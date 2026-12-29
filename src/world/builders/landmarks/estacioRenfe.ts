import * as THREE from 'three';
import { addArchedWindow, makeCanvasTex, makeRodaliesSignTexture } from './LandmarkHelpers';

export function createEstacioRenfeBadalona(): THREE.Group {
  const g = new THREE.Group();
  const W = 28.4;
  const D = 11.2;
  const centerW = 10.4;
  const centerStep = 0.42;
  const H = 11.8;
  const plinthH = 0.62;

  // Fine, dense carmine-red brick (subtle thin mortar like real obra vista in estacio1/estacio2)
  const makeFineBrick = (rx: number, ry: number) =>
    makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#8b3e49';
      ctx.fillRect(0, 0, w, h);
      const rows = 32;
      const cols = 12;
      const rh = h / rows;
      const cw = w / cols;
      const base = new THREE.Color('#7a2232');
      for (let r = 0; r < rows; r++) {
        const y = r * rh;
        const off = r % 2 === 0 ? 0 : cw * 0.5;
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + off;
          const delta = Math.sin(r * 19.3 + c * 11.1) * 0.05 + Math.cos(r * 5.7 - c * 3.2) * 0.03;
          const col = base.clone().offsetHSL(delta * 0.04, delta * 0.15, delta * 0.25);
          ctx.fillStyle = `#${col.getHexString()}`;
          ctx.fillRect(x + 0.9, y + 0.9, cw - 1.8, rh - 1.7);
        }
      }
    }, rx, ry);

  const brickMat = new THREE.MeshStandardMaterial({ map: makeFineBrick(6, 4), roughness: 0.84 });
  const endBrickMat = new THREE.MeshStandardMaterial({ map: makeFineBrick(3, 4), roughness: 0.84 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#e6dcc6', roughness: 0.76 });
  const friezeTex = makeCanvasTex(256, 32, (ctx, w, h) => {
    ctx.fillStyle = '#e6dcc6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#bfb297';
    for (let x = 0; x < w; x += 16) {
      ctx.fillRect(x + 2, 6, 10, 4);
      ctx.fillRect(x + 2, 22, 10, 4);
      ctx.fillRect(x + 2, 6, 4, 14);
      ctx.fillRect(x + 8, 12, 4, 14);
    }
  }, 12, 1);
  const dentilTex = makeCanvasTex(256, 24, (ctx, w, h) => {
    ctx.fillStyle = '#e6dcc6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c4b89f';
    for (let x = 4; x < w; x += 20) {
      ctx.fillRect(x, 5, 11, h - 10);
    }
  }, 10, 1);
  const friezeMat = new THREE.MeshStandardMaterial({ map: friezeTex, roughness: 0.76 });
  const dentilMat = new THREE.MeshStandardMaterial({ map: dentilTex, roughness: 0.76 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#393e44', roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#4c5259', roughness: 0.9 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.55, metalness: 0.62 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1f252d', roughness: 0.5, metalness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#213542', roughness: 0.18, metalness: 0.65 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#3f765c', roughness: 0.76 });
  const platformMat = new THREE.MeshStandardMaterial({ color: '#a3a8b0', roughness: 0.9 });
  const yellowStripMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.6 });
  const signMat = new THREE.MeshStandardMaterial({ map: makeRodaliesSignTexture('Badalona · R1'), roughness: 0.4 });
  const adifMat = new THREE.MeshStandardMaterial({ color: '#0ea5a4', roughness: 0.4 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: '#8f3038', roughness: 0.8 });

  // Helper: segmental-arched (arc escarser) 1st floor window with glass + subtle shutters & corbelled sill
  const addSegmentalWindow = (x: number, y: number, z: number, w: number, h: number, rotY: number, useShutters: boolean) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const outer = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, h + 0.24, 0.2), stoneMat);
    wg.add(outer);
    const fill = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.23), useShutters ? shutterMat : glassMat);
    wg.add(fill);
    if (!useShutters) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.25), stoneMat);
      bar.position.y = 0.08;
      wg.add(bar);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.52, 0.15, 0.36), stoneMat);
    sill.position.set(0, -h * 0.5 - 0.1, 0.08);
    wg.add(sill);
    for (const cx of [-w * 0.36, w * 0.36]) {
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.24), stoneMat);
      corbel.position.set(cx, -h * 0.5 - 0.22, 0.05);
      wg.add(corbel);
    }
    // Curved segmental arch hood (arc escarser)
    const archHood = new THREE.Mesh(
      new THREE.TorusGeometry(w * 0.62, 0.11, 6, 12, Math.PI * 0.56),
      stoneMat
    );
    archHood.rotation.z = Math.PI * 0.22;
    archHood.position.set(0, h * 0.5 - w * 0.38, 0.1);
    wg.add(archHood);
    g.add(wg);
  };

  // Helper: square 2nd floor attic window
  const addSquareWindow = (x: number, y: number, z: number, w: number, h: number, rotY: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, h + 0.3, 0.2), stoneMat);
    wg.add(frame);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.23), glassMat);
    wg.add(pane);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.25), ironMat);
    wg.add(bar);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.42, 0.13, 0.3), stoneMat);
    sill.position.set(0, -h * 0.5 - 0.08, 0.06);
    wg.add(sill);
    g.add(wg);
  };

  // Main 3-story body + slightly projecting central pavilion
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(W, H - plinthH, D), brickMat);
  mainBody.position.y = plinthH + (H - plinthH) * 0.5;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  g.add(mainBody);

  const centerProj = new THREE.Mesh(
    new THREE.BoxGeometry(centerW, H - plinthH, D + centerStep * 2),
    endBrickMat
  );
  centerProj.position.y = plinthH + (H - plinthH) * 0.5;
  centerProj.castShadow = true;
  centerProj.receiveShadow = true;
  g.add(centerProj);

  // Dark charcoal plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.18, plinthH, D + 0.18), plinthMat);
  plinth.position.y = plinthH * 0.5;
  g.add(plinth);
  const cPlinth = new THREE.Mesh(
    new THREE.BoxGeometry(centerW + 0.18, plinthH, D + centerStep * 2 + 0.18),
    plinthMat
  );
  cPlinth.position.y = plinthH * 0.5;
  g.add(cPlinth);

  // Flat roof slab recessed inside cream parapet
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, 0.22, D - 0.5), roofMat);
  roof.position.y = H - 0.2;
  g.add(roof);

  // Continuous horizontal cream stone stringcourses + dentil & Greek-key friezes
  for (const [by, bh, extra, bandMat] of [
    [4.45, 0.42, 0.34, stoneMat],
    [8.25, 0.38, 0.32, dentilMat],
    [11.05, 0.52, 0.26, friezeMat],
    [11.65, 0.46, 0.52, stoneMat],
  ] as [number, number, number, THREE.Material][]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(W + extra, bh, D + extra), bandMat);
    band.position.y = by;
    g.add(band);
    const cBand = new THREE.Mesh(
      new THREE.BoxGeometry(centerW + extra, bh, D + centerStep * 2 + extra),
      bandMat
    );
    cBand.position.y = by;
    g.add(cBand);
  }

  // Top parapet + stepped acroteria at corners & central pavilion joints (matches estacio1 & estacio2!)
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(W + 0.32, 0.55, D + 0.32), stoneMat);
  parapet.position.y = H + 0.25;
  g.add(parapet);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const acro = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 0.95), stoneMat);
      acro.position.set(sx * (W * 0.5 - 0.22), H + 0.68, sz * (D * 0.5 - 0.22));
      g.add(acro);
      const cAcro = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.48, 0.4), stoneMat);
      cAcro.position.set(sx * (centerW * 0.5 - 0.32), H + 0.68, sz * (D * 0.5 + centerStep - 0.05));
      g.add(cAcro);
    }
  }

  // Decorative terracotta rooftop chimney + flagpole (as seen in estacio1 & estacio2)
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.55), terracottaMat);
  chimney.position.set(-W * 0.36, H + 0.65, 0);
  g.add(chimney);
  const flagpole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 4.2, 6), steelMat);
  flagpole.position.set(0, H + 3.6, 0);
  g.add(flagpole);

  // Corner stone quoins (carreus) + Central Pavilion pilasters
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.72, H - plinthH, 0.72), stoneMat);
      col.position.set(sx * (W * 0.5 - 0.2), plinthH + (H - plinthH) * 0.5, sz * (D * 0.5 - 0.2));
      g.add(col);
    }
    for (const sz of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.72, H - plinthH, 0.32), stoneMat);
      pil.position.set(
        sx * (centerW * 0.5 - 0.32),
        plinthH + (H - plinthH) * 0.5,
        sz * (D * 0.5 + centerStep)
      );
      g.add(pil);
    }
  }

  // ADIF corner badge (seen on upper right corner pilaster in estacio2.jpg)
  const adifBadge = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.72, 3), adifMat);
  adifBadge.rotation.y = Math.PI * 0.25;
  adifBadge.position.set(W * 0.5 + 0.08, 7.6, D * 0.5 - 0.5);
  g.add(adifBadge);

  // Main Facades (+Z street / Plaça Roca i Pi, -Z platform / Eduard Maristany):
  // Left wing (2 bays) + Center pavilion (3 bays) + Right wing (2 bays)
  for (const side of [1, -1]) {
    const fzWing = side * (D * 0.5);
    const fzCenter = side * (D * 0.5 + centerStep);
    const rotY = side === 1 ? 0 : Math.PI;
    const useShutters = side === 1;

    for (const bx of [-2.85, 0, 2.85]) {
      addArchedWindow(g, bx, 2.25, fzCenter, 1.55, 3.05, rotY, stoneMat, glassMat, ironMat, false);
      addSegmentalWindow(bx, 6.25, fzCenter, 1.35, 2.1, rotY, useShutters);
      addSquareWindow(bx, 9.55, fzCenter, 1.12, 1.12, rotY);
    }

    for (const sx of [-1, 1]) {
      for (const wx of [sx * 7.6, sx * 11.45]) {
        addArchedWindow(g, wx, 2.25, fzWing, 1.55, 3.0, rotY, stoneMat, glassMat, ironMat, false);
        addSegmentalWindow(wx, 6.25, fzWing, 1.35, 2.1, rotY, useShutters);
        addSquareWindow(wx, 9.55, fzWing, 1.15, 1.15, rotY);
      }
    }

    // Solid cream stone Capcer Pediment with carved medallion & volute finials
    const capShape = new THREE.Shape();
    capShape.moveTo(-3.4, 0);
    capShape.lineTo(-3.4, 0.72);
    capShape.quadraticCurveTo(-2.1, 0.88, -1.75, 1.72);
    capShape.absarc(0, 1.52, 1.75, Math.PI * 0.92, Math.PI * 0.08, true);
    capShape.quadraticCurveTo(2.1, 0.88, 3.4, 0.72);
    capShape.lineTo(3.4, 0);
    capShape.closePath();
    const capGeo = new THREE.ExtrudeGeometry(capShape, { depth: 0.42, bevelEnabled: false });
    capGeo.translate(0, 0, -0.21);
    const capcer = new THREE.Mesh(capGeo, stoneMat);
    capcer.position.set(0, H + 0.48, fzCenter - side * 0.22);
    capcer.castShadow = true;
    g.add(capcer);

    const medalRim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 8, 24), dentilMat);
    medalRim.position.set(0, H + 2.0, fzCenter + side * 0.01);
    g.add(medalRim);

    for (const fx of [-3.3, 3.3]) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.65, 8), stoneMat);
      fin.position.set(fx, H + 1.45, fzCenter - side * 0.22);
      g.add(fin);
    }
  }

  // Short Side Facades (+X and -X, 3 bays wide as in estacio2.jpg!)
  for (const sx of [1, -1]) {
    const fx = sx * (W * 0.5);
    const rotY = sx === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (const bz of [-3.25, 0, 3.25]) {
      addArchedWindow(g, fx, 2.25, bz, 1.5, 2.95, rotY, stoneMat, glassMat, ironMat, false);
      addSegmentalWindow(fx, 6.25, bz, 1.3, 2.05, rotY, true);
      addSquareWindow(fx, 9.55, bz, 1.05, 1.05, rotY);
    }
  }

  // Platform side (-Z): concrete platform (andana) + yellow safety strip + steel-grey marquesina
  const platform = new THREE.Mesh(new THREE.BoxGeometry(W + 10, 0.68, 5.4), platformMat);
  platform.position.set(0, 0.34, -(D * 0.5 + 2.7));
  platform.receiveShadow = true;
  g.add(platform);

  const safetyStrip = new THREE.Mesh(new THREE.BoxGeometry(W + 10, 0.03, 0.28), yellowStripMat);
  safetyStrip.position.set(0, 0.69, -(D * 0.5 + 5.15));
  g.add(safetyStrip);

  const platCanopy = new THREE.Mesh(new THREE.BoxGeometry(W + 2.6, 0.22, 4.6), steelMat);
  platCanopy.position.set(0, 4.35, -(D * 0.5 + 2.35));
  platCanopy.rotation.x = 0.05;
  platCanopy.castShadow = true;
  g.add(platCanopy);

  for (let i = -3; i <= 3; i++) {
    const cx = i * 4.5;
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.7, 0.24), steelMat);
    col.position.set(cx, 2.5, -(D * 0.5 + 3.9));
    col.castShadow = true;
    g.add(col);
  }

  // Rodalies station signboard on platform canopy & street entrance
  const platSign = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.95, 0.16), signMat);
  platSign.position.set(0, 4.35, -(D * 0.5 + 4.68));
  g.add(platSign);

  const streetSign = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.95, 0.18), signMat);
  streetSign.position.set(0, 4.68, D * 0.5 + centerStep + 0.14);
  g.add(streetSign);

  return g;
}
