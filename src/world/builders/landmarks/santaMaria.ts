import * as THREE from 'three';
import {
  makeAshlarTexture,
  makeCanvasTex,
  makeClockTexture,
  makeTiledRoofTexture,
} from './LandmarkHelpers';

function makeRoseWindowTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.48;

    // Dark muted stained-glass background
    const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
    bg.addColorStop(0, '#4d5d73');
    bg.addColorStop(0.55, '#2b3645');
    bg.addColorStop(1, '#1b212b');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle colored stained-glass petals around the perimeter
    const petalColors = ['#3b526b', '#6e5c45', '#4c5f54', '#5b4657'];
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      const a1 = ((i + 1) / 12) * Math.PI * 2;
      ctx.fillStyle = petalColors[i % petalColors.length];
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r * 0.92, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Stone-toned radial spokes & concentric circles
    ctx.strokeStyle = '#b9a88d';
    ctx.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r * 0.25), cy + Math.sin(a) * (r * 0.25));
      ctx.lineTo(cx + Math.cos(a) * (r * 0.95), cy + Math.sin(a) * (r * 0.95));
      ctx.stroke();
    }

    // 6-pointed star (two overlapping triangles)
    ctx.strokeStyle = '#cfc0a6';
    ctx.lineWidth = 7;
    for (const rot of [0, Math.PI / 3]) {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = rot + (i * Math.PI * 2) / 3 - Math.PI / 2;
        const px = cx + Math.cos(a) * (r * 0.88);
        const py = cy + Math.sin(a) * (r * 0.88);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // Center & outer rings
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.95, 0, Math.PI * 2);
    ctx.stroke();
  });
}

function makeStainedGlassTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1e242e';
    ctx.fillRect(0, 0, w, h);

    const palette = ['#2d4059', '#52657a', '#7c6b52', '#394b45', '#4c3e4f'];
    const cols = 4;
    const rows = 8;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = (r * 7 + c * 3) % palette.length;
        ctx.fillStyle = palette[idx];
        ctx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
      }
    }

    // Central figure silhouette accent
    ctx.fillStyle = 'rgba(205, 190, 160, 0.35)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.46, w * 0.22, h * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark lead came lines
    ctx.strokeStyle = '#14171c';
    ctx.lineWidth = 3;
    for (let r = 1; r < rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * ch);
      ctx.lineTo(w, r * ch);
      ctx.stroke();
    }
    for (let c = 1; c < cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cw, 0);
      ctx.lineTo(c * cw, h);
      ctx.stroke();
    }
  });
}

function makeDoorTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#3b2b22';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#241913';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    // Center seam
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();

    // Coffered panels on each leaf
    for (const sx of [0, w / 2]) {
      for (const [py, ph] of [
        [14, 48],
        [72, 54],
        [136, 40],
      ]) {
        ctx.fillStyle = '#473429';
        ctx.fillRect(sx + 10, py, w / 2 - 20, ph);
        ctx.strokeStyle = '#2a1d16';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(sx + 10, py, w / 2 - 20, ph);
      }
    }
  });
}

function addCorinthianPilaster(
  parent: THREE.Group,
  x: number,
  baseY: number,
  midY: number,
  topY: number,
  z: number,
  width: number,
  stoneMat: THREE.Material,
  trimMat: THREE.Material
) {
  // Lower pedestal
  const pedH = 1.3;
  const ped = new THREE.Mesh(new THREE.BoxGeometry(width * 1.18, pedH, 0.42), trimMat);
  ped.position.set(x, baseY + pedH * 0.5, z);
  ped.castShadow = true;
  parent.add(ped);

  // Lower shaft
  const lowH = midY - (baseY + pedH);
  const lowShaft = new THREE.Mesh(new THREE.BoxGeometry(width, lowH, 0.3), stoneMat);
  lowShaft.position.set(x, baseY + pedH + lowH * 0.5, z);
  lowShaft.castShadow = true;
  parent.add(lowShaft);

  // Upper shaft
  const capH = 0.72;
  const upH = topY - capH - midY;
  const upShaft = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, upH, 0.3), stoneMat);
  upShaft.position.set(x, midY + upH * 0.5, z);
  upShaft.castShadow = true;
  parent.add(upShaft);

  // Fluted vertical ribs on upper shaft
  for (const fx of [-0.26, 0, 0.26]) {
    const flute = new THREE.Mesh(new THREE.BoxGeometry(0.06, upH - 0.3, 0.04), trimMat);
    flute.position.set(x + fx * width, midY + upH * 0.5, z + 0.15);
    parent.add(flute);
  }

  // Corinthian capital (flared block + abacus)
  const cap = new THREE.Mesh(new THREE.BoxGeometry(width * 1.16, capH * 0.72, 0.38), trimMat);
  cap.position.set(x, topY - capH * 0.64, z + 0.02);
  parent.add(cap);
  const abacus = new THREE.Mesh(new THREE.BoxGeometry(width * 1.32, capH * 0.28, 0.44), trimMat);
  abacus.position.set(x, topY - capH * 0.14, z + 0.04);
  parent.add(abacus);
}

function addStatue(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
  stoneMat: THREE.Material
) {
  const sg = new THREE.Group();
  sg.position.set(x, y, z);

  // Pedestal
  const ped = new THREE.Mesh(new THREE.BoxGeometry(0.54 * scale, 0.42 * scale, 0.48 * scale), stoneMat);
  ped.position.y = 0.21 * scale;
  sg.add(ped);

  // Robed body
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.24 * scale, 1.15 * scale, 8),
    stoneMat
  );
  body.position.y = (0.42 + 0.575) * scale;
  sg.add(body);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 8, 8), stoneMat);
  head.position.y = (0.42 + 1.24) * scale;
  sg.add(head);

  parent.add(sg);
}

/**
 * 5. Església de Santa Maria de Badalona (Dalt la Vila)
 */
export function createSantaMariaChurch(): THREE.Group {
  const g = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: makeAshlarTexture('#cfc0a6', 'rgba(90,74,54,0.34)', 3, 2),
    roughness: 0.86,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#bca989', roughness: 0.82 });
  const recessMat = new THREE.MeshStandardMaterial({ color: '#9c896d', roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeTiledRoofTexture(), roughness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#211c18', roughness: 0.72 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1b1e23', roughness: 0.48, metalness: 0.75 });
  const bellMat = new THREE.MeshStandardMaterial({ color: '#6b5539', roughness: 0.42, metalness: 0.72 });
  const doorMat = new THREE.MeshStandardMaterial({ map: makeDoorTexture(), roughness: 0.78 });
  const roseMat = new THREE.MeshStandardMaterial({ map: makeRoseWindowTexture(), roughness: 0.55 });
  const stainedMat = new THREE.MeshStandardMaterial({ map: makeStainedGlassTexture(), roughness: 0.5 });
  const clockMat = new THREE.MeshStandardMaterial({ map: makeClockTexture(), roughness: 0.5 });
  const plaqueMat = new THREE.MeshStandardMaterial({ color: '#ded6c6', roughness: 0.75 });

  // Dimensions (1:1 metric scale, centered at (0,0,0), ground at y=0)
  const podiumH = 0.7;
  const naveW = 19.6;
  const naveD = 22.0;
  const facadeZ = naveD * 0.5; // +11.0
  const naveH = 14.2;
  const facadeTopY = podiumH + naveH; // 14.9

  // 1. Stone podium / terrace & front staircase
  const podium = new THREE.Mesh(new THREE.BoxGeometry(naveW + 0.8, podiumH, naveD + 2.2), trimMat);
  podium.position.set(0, podiumH * 0.5, 0.9);
  podium.receiveShadow = true;
  podium.castShadow = true;
  g.add(podium);

  // Front steps centered in front of the portal
  for (let s = 0; s < 4; s++) {
    const stepH = podiumH / 4;
    const step = new THREE.Mesh(new THREE.BoxGeometry(6.8, stepH, 0.45 + (3 - s) * 0.38), trimMat);
    step.position.set(0, stepH * (s + 0.5), facadeZ + 2.0 + (3 - s) * 0.19);
    step.receiveShadow = true;
    g.add(step);
  }
  // Iron terrace railings flanking the stairs
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.06, 0.06), ironMat);
    rail.position.set(sx * 6.7, podiumH + 0.85, facadeZ + 1.85);
    g.add(rail);
    for (let i = 0; i < 6; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.85, 0.05), ironMat);
      post.position.set(sx * (3.7 + i * 1.18), podiumH + 0.425, facadeZ + 1.85);
      g.add(post);
    }
  }

  // 2. Main Nave & Side Buttresses
  const nave = new THREE.Mesh(new THREE.BoxGeometry(naveW, naveH, naveD), stoneMat);
  nave.position.set(0, podiumH + naveH * 0.5, 0);
  nave.castShadow = true;
  nave.receiveShadow = true;
  g.add(nave);

  for (const sx of [-1, 1]) {
    for (const wz of [-8.0, -3.0, 2.0, 7.0]) {
      const but = new THREE.Mesh(new THREE.BoxGeometry(0.95, naveH - 1.2, 1.15), trimMat);
      but.position.set(sx * (naveW * 0.5 + 0.35), podiumH + (naveH - 1.2) * 0.5, wz);
      but.castShadow = true;
      g.add(but);
    }
  }

  // Proper Gable Roof over the nave (two sloped tiled planes + rear gable wall + ridge cap)
  const roofOverhang = 0.45;
  const roofRise = 3.5;
  const halfSpan = naveW * 0.5 + roofOverhang;
  const slopeW = Math.hypot(halfSpan, roofRise);
  const roofAng = Math.atan2(roofRise, halfSpan);
  for (const sx of [-1, 1]) {
    const slope = new THREE.Mesh(
      new THREE.BoxGeometry(slopeW, 0.28, naveD + 0.3),
      roofMat
    );
    slope.position.set(sx * (halfSpan * 0.5), facadeTopY + roofRise * 0.5 - 0.15, 0);
    slope.rotation.z = -sx * roofAng;
    slope.castShadow = true;
    slope.receiveShadow = true;
    g.add(slope);
  }
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, naveD + 0.35), trimMat);
  ridgeCap.position.set(0, facadeTopY + roofRise - 0.1, 0);
  g.add(ridgeCap);

  // Front & rear gable walls enclosing the nave roof
  const gableEndShape = new THREE.Shape();
  gableEndShape.moveTo(-naveW * 0.5, 0);
  gableEndShape.lineTo(naveW * 0.5, 0);
  gableEndShape.lineTo(0, roofRise);
  gableEndShape.closePath();
  const gableEndGeo = new THREE.ExtrudeGeometry(gableEndShape, { depth: 0.4, bevelEnabled: false });
  for (const gz of [-naveD * 0.5, facadeZ - 0.55]) {
    const gableWall = new THREE.Mesh(gableEndGeo, stoneMat);
    gableWall.position.set(0, facadeTopY - 0.15, gz);
    g.add(gableWall);
  }

  // 3. Facade Cornices, Pilasters & Central Triangular Pediment
  const midCorniceY = podiumH + 6.4; // 7.1
  const midCornice = new THREE.Mesh(new THREE.BoxGeometry(naveW + 1.0, 0.42, 0.52), trimMat);
  midCornice.position.set(0, midCorniceY, facadeZ + 0.14);
  midCornice.castShadow = true;
  g.add(midCornice);

  // Upper entablature (architrave + frieze + projecting cornice)
  const architrave = new THREE.Mesh(new THREE.BoxGeometry(naveW + 0.6, 0.35, 0.36), trimMat);
  architrave.position.set(0, facadeTopY - 0.55, facadeZ + 0.12);
  g.add(architrave);

  const upperCornice = new THREE.Mesh(new THREE.BoxGeometry(naveW + 1.3, 0.48, 0.72), trimMat);
  upperCornice.position.set(0, facadeTopY + 0.12, facadeZ + 0.26);
  upperCornice.castShadow = true;
  g.add(upperCornice);

  // Dentil / modillion band under the upper cornice
  for (let dx = -9.4; dx <= 9.41; dx += 0.65) {
    const dentil = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.26), trimMat);
    dentil.position.set(dx, facadeTopY - 0.22, facadeZ + 0.22);
    g.add(dentil);
  }

  // Parapet coping on left and right side bays
  for (const sx of [-1, 1]) {
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.65, 0.45), stoneMat);
    parapet.position.set(sx * 7.25, facadeTopY + 0.65, facadeZ - 0.05);
    g.add(parapet);
  }

  // 4 Corinthian Pilasters
  for (const px of [-9.25, -4.45, 4.45, 9.25]) {
    addCorinthianPilaster(
      g,
      px,
      podiumH,
      midCorniceY + 0.21,
      facadeTopY - 0.55,
      facadeZ + 0.12,
      0.92,
      stoneMat,
      trimMat
    );
  }

  // Central Triangular Pediment (spanning central bay + inner pilasters)
  const pedW = 11.2;
  const pedH = 3.2;
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-pedW * 0.5, 0);
  pedShape.lineTo(pedW * 0.5, 0);
  pedShape.lineTo(0, pedH);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.36, bevelEnabled: false });
  const pediment = new THREE.Mesh(pedGeo, stoneMat);
  pediment.position.set(0, facadeTopY + 0.35, facadeZ - 0.22);
  pediment.castShadow = true;
  g.add(pediment);

  // Raking cornice beams on the pediment (projecting forward for tympanum relief)
  const slopeLen = Math.hypot(pedW * 0.5 + 0.35, pedH + 0.2);
  const slopeAng = Math.atan2(pedH, pedW * 0.5);
  for (const sx of [-1, 1]) {
    const rake = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.34, 0.72), trimMat);
    rake.position.set(sx * (pedW * 0.25), facadeTopY + 0.35 + pedH * 0.5 + 0.08, facadeZ + 0.22);
    rake.rotation.z = -sx * slopeAng;
    rake.castShadow = true;
    g.add(rake);
  }

  // 4. Baroque Portal (Lower Central Bay)
  const doorW = 2.6;
  const doorH = 3.7;
  const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.18), doorMat);
  door.position.set(0, podiumH + doorH * 0.5, facadeZ + 0.06);
  g.add(door);

  // Stone door surround + segmental arch lintel
  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.32, doorH, 0.28), trimMat);
    jamb.position.set(sx * (doorW * 0.5 + 0.14), podiumH + doorH * 0.5, facadeZ + 0.12);
    g.add(jamb);
    // Flanking portal pilasters
    const pPil = new THREE.Mesh(new THREE.BoxGeometry(0.48, doorH + 0.8, 0.38), trimMat);
    pPil.position.set(sx * 1.95, podiumH + (doorH + 0.8) * 0.5, facadeZ + 0.18);
    g.add(pPil);
  }
  const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.7, 0.38, 0.3), trimMat);
  doorLintel.position.set(0, podiumH + doorH + 0.15, facadeZ + 0.14);
  g.add(doorLintel);

  // Keystone cartouche on the door lintel
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.38), trimMat);
  keystone.position.set(0, podiumH + doorH + 0.22, facadeZ + 0.18);
  g.add(keystone);

  // Portal entablature + curved baroque pediment
  const portalEnt = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.34, 0.52), trimMat);
  portalEnt.position.set(0, podiumH + doorH + 0.95, facadeZ + 0.24);
  g.add(portalEnt);

  const curvedPed = new THREE.Mesh(
    new THREE.TorusGeometry(1.25, 0.17, 6, 16, Math.PI),
    trimMat
  );
  curvedPed.position.set(0, podiumH + doorH + 1.1, facadeZ + 0.26);
  g.add(curvedPed);

  // Medallion inside the curved pediment
  const escut = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.18, 12), plaqueMat);
  escut.rotation.x = Math.PI * 0.5;
  escut.position.set(0, podiumH + doorH + 1.58, facadeZ + 0.2);
  g.add(escut);

  // Three statues above the portal (central Virgin prominent above flanking saints)
  const centerPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.38, 0.56), trimMat);
  centerPlinth.position.set(0, podiumH + doorH + 2.22, facadeZ + 0.26);
  g.add(centerPlinth);
  addStatue(g, 0, podiumH + doorH + 2.41, facadeZ + 0.26, 1.16, trimMat);
  addStatue(g, -1.95, podiumH + doorH + 1.12, facadeZ + 0.24, 0.78, trimMat);
  addStatue(g, 1.95, podiumH + doorH + 1.12, facadeZ + 0.24, 0.78, trimMat);

  // Two small wall plaques flanking the portal
  for (const sx of [-1, 1]) {
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.9, 0.1), plaqueMat);
    plaque.position.set(sx * 3.2, podiumH + 2.1, facadeZ + 0.05);
    g.add(plaque);
  }

  // 5. Rose Window (Upper Central Bay)
  const roseY = midCorniceY + 3.9; // 11.0
  const roseR = 2.05;
  const roseGlass = new THREE.Mesh(new THREE.CylinderGeometry(roseR, roseR, 0.16, 24), roseMat);
  roseGlass.rotation.x = Math.PI * 0.5;
  roseGlass.position.set(0, roseY, facadeZ - 0.02);
  g.add(roseGlass);

  // Concentric molded stone rings around rose window for deep oculus relief
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(roseR + 0.14, 0.26, 8, 28), trimMat);
  outerRing.position.set(0, roseY, facadeZ + 0.16);
  g.add(outerRing);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(roseR - 0.12, 0.12, 6, 24), recessMat);
  innerRing.position.set(0, roseY, facadeZ + 0.11);
  g.add(innerRing);

  // 6. Side-Bay Stained-Glass Windows
  for (const sx of [-1, 1]) {
    const wx = sx * 6.85;
    const wy = midCorniceY + 3.6;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.05, 3.25, 0.22), trimMat);
    frame.position.set(wx, wy, facadeZ + 0.05);
    g.add(frame);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 0.36), trimMat);
    sill.position.set(wx, wy - 1.65, facadeZ + 0.12);
    g.add(sill);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.24, 0.34), trimMat);
    cap.position.set(wx, wy + 1.66, facadeZ + 0.12);
    g.add(cap);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.85, 0.26), stainedMat);
    glass.position.set(wx, wy, facadeZ + 0.06);
    g.add(glass);
  }

  // 7. Octagonal Bell Tower (Campanar) on the LEFT (-X) side
  const towerX = -6.85;
  const towerZ = facadeZ - 2.6; // +8.4, rising right behind the left bay
  const sqTopY = facadeTopY + 1.2; // 16.1

  // Square lower tower base
  const sqBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, sqTopY - podiumH, 5.2), stoneMat);
  sqBase.position.set(towerX, podiumH + (sqTopY - podiumH) * 0.5, towerZ);
  sqBase.castShadow = true;
  g.add(sqBase);

  // Square-to-octagon transition collar
  const transH = 1.4;
  const trans = new THREE.Mesh(new THREE.CylinderGeometry(2.54, 3.3, transH, 8), trimMat);
  trans.rotation.y = Math.PI / 8;
  trans.position.set(towerX, sqTopY + transH * 0.5, towerZ);
  g.add(trans);

  // Octagonal shaft (clock tier + lower shaft)
  const shaftBotY = sqTopY + transH; // 17.5
  const belfryBotY = 26.0;
  const shaftH = belfryBotY - shaftBotY;
  const octRadius = 2.48;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(octRadius, octRadius, shaftH, 8), stoneMat);
  shaft.rotation.y = Math.PI / 8;
  shaft.position.set(towerX, shaftBotY + shaftH * 0.5, towerZ);
  shaft.castShadow = true;
  g.add(shaft);

  // Lower clock-tier stringcourse
  const clockLowerCornice = new THREE.Mesh(new THREE.CylinderGeometry(2.62, 2.56, 0.28, 8), trimMat);
  clockLowerCornice.rotation.y = Math.PI / 8;
  clockLowerCornice.position.set(towerX, 22.6, towerZ);
  g.add(clockLowerCornice);

  // Clock faces (around y = 24.3) on front (+Z), right-front (+45 deg), and side (-X)
  const clockY = 24.3;
  const clockDist = octRadius * Math.cos(Math.PI / 8) + 0.06;
  for (const ang of [0, Math.PI / 4, -Math.PI / 2]) {
    const cx = towerX + Math.sin(ang) * clockDist;
    const cz = towerZ + Math.cos(ang) * clockDist;
    const clk = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.12, 20), clockMat);
    clk.rotation.x = Math.PI * 0.5;
    clk.rotation.z = -ang;
    clk.position.set(cx, clockY, cz);
    g.add(clk);

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.055, 6, 20), trimMat);
    bezel.rotation.y = ang;
    bezel.position.set(cx, clockY, cz);
    g.add(bezel);
  }

  // Cornice separating clock tier and belfry
  const belfryCornice = new THREE.Mesh(new THREE.CylinderGeometry(2.74, 2.6, 0.42, 8), trimMat);
  belfryCornice.rotation.y = Math.PI / 8;
  belfryCornice.position.set(towerX, belfryBotY, towerZ);
  g.add(belfryCornice);

  // Belfry tier (y = 26.21..30.81)
  const belfryH = 4.6;
  const belfryTopY = belfryBotY + 0.21 + belfryH; // 30.81
  const belfryCore = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.42, belfryH, 8), stoneMat);
  belfryCore.rotation.y = Math.PI / 8;
  belfryCore.position.set(towerX, belfryBotY + 0.21 + belfryH * 0.5, towerZ);
  belfryCore.castShadow = true;
  g.add(belfryCore);

  // Belfry sill stringcourse under the arched openings
  const belfrySill = new THREE.Mesh(new THREE.CylinderGeometry(2.52, 2.48, 0.2, 8), trimMat);
  belfrySill.rotation.y = Math.PI / 8;
  belfrySill.position.set(towerX, belfryBotY + 0.21 + 1.05, towerZ);
  g.add(belfrySill);

  // Corner pilaster strips on the 8 octagon vertices of the belfry
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.28, belfryH, 0.28), trimMat);
    pil.position.set(
      towerX + Math.cos(a) * 2.38,
      belfryBotY + 0.21 + belfryH * 0.5,
      towerZ + Math.sin(a) * 2.38
    );
    pil.rotation.y = -a;
    g.add(pil);
  }

  // Arched belfry openings on all 8 octagonal faces
  const faceDist = 2.42 * Math.cos(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const og = new THREE.Group();
    og.position.set(
      towerX + Math.sin(ang) * (faceDist + 0.02),
      belfryBotY + 0.21 + belfryH * 0.5,
      towerZ + Math.cos(ang) * (faceDist + 0.02)
    );
    og.rotation.y = ang;

    const archRect = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.05, 0.24), darkMat);
    archRect.position.y = -0.22;
    og.add(archRect);

    const archTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.24, 12, 1, false, 0, Math.PI),
      darkMat
    );
    archTop.rotation.x = Math.PI * 0.5;
    archTop.rotation.z = Math.PI * 0.5;
    archTop.position.y = 0.805;
    og.add(archTop);

    // Bronze bell & timber/iron yoke inside the cardinal openings
    if (i % 2 === 0) {
      const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.14), darkMat);
      yoke.position.set(0, 0.58, 0.05);
      og.add(yoke);
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.6, 10), bellMat);
      bell.position.set(0, 0.22, 0.05);
      og.add(bell);
    }

    g.add(og);
  }

  // Top projecting octagonal cornice & parapet
  const topCornice = new THREE.Mesh(new THREE.CylinderGeometry(2.84, 2.54, 0.45, 8), trimMat);
  topCornice.rotation.y = Math.PI / 8;
  topCornice.position.set(towerX, belfryTopY + 0.22, towerZ);
  g.add(topCornice);

  const parapetRing = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.42, 0.55, 8), stoneMat);
  parapetRing.rotation.y = Math.PI / 8;
  parapetRing.position.set(towerX, belfryTopY + 0.72, towerZ);
  g.add(parapetRing);

  // 8. Ornate Wrought-Iron Crown / Bell Cage (Coronament de ferro forjat)
  const crownBaseY = belfryTopY + 1.0; // ~31.8
  // 4 arched iron ribs meeting at the apex
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 4;
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(1.88, 0.075, 6, 16, Math.PI),
      ironMat
    );
    rib.position.set(towerX, crownBaseY, towerZ);
    rib.rotation.y = ang;
    g.add(rib);
  }
  // Iron perimeter rail & ornate corner finials
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const nextA = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
    const px = towerX + Math.cos(a) * 2.08;
    const pz = towerZ + Math.sin(a) * 2.08;
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.065, 1.5, 6), ironMat);
    finial.position.set(px, crownBaseY + 0.72, pz);
    g.add(finial);

    // Ornate scroll/wing accent on each corner standard
    const scroll = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.07), ironMat);
    scroll.position.set(px, crownBaseY + 1.25, pz);
    scroll.rotation.y = -a;
    g.add(scroll);

    // Perimeter rail segment
    const nx = towerX + Math.cos(nextA) * 2.08;
    const nz = towerZ + Math.sin(nextA) * 2.08;
    const segLen = Math.hypot(nx - px, nz - pz);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.06, 0.06), ironMat);
    rail.position.set((px + nx) * 0.5, crownBaseY + 0.55, (pz + nz) * 0.5);
    rail.rotation.y = -Math.atan2(nz - pz, nx - px);
    g.add(rail);
  }
  // Central iron cross/finial & small top bell
  const topBell = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.45, 8), bellMat);
  topBell.position.set(towerX, crownBaseY + 1.05, towerZ);
  g.add(topBell);
  const spirePost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.25, 6), ironMat);
  spirePost.position.set(towerX, crownBaseY + 2.2, towerZ);
  g.add(spirePost);
  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.06), ironMat);
  crossArm.position.set(towerX, crownBaseY + 2.52, towerZ);
  g.add(crossArm);

  return g;
}
