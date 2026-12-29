import * as THREE from 'three';

function createMarbleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c8ccd0';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle cloudy patches
  for (let i = 0; i < 45; i++) {
    const x = (i * 97) % 512;
    const y = (i * 151) % 512;
    const r = 40 + (i % 5) * 22;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const shade = i % 2 === 0 ? 'rgba(160,166,174,0.18)' : 'rgba(235,238,242,0.22)';
    grad.addColorStop(0, shade);
    grad.addColorStop(1, 'rgba(200,204,208,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }

  // Organic marble veins
  ctx.lineCap = 'round';
  for (let v = 0; v < 18; v++) {
    ctx.beginPath();
    let x = (v * 73) % 512;
    let y = (v * 41) % 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += Math.sin(v * 1.7 + s * 0.9) * 36 + 18;
      y += Math.cos(v * 1.3 + s * 1.1) * 24 + 14;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(95,102,110,0.28)' : 'rgba(125,132,140,0.18)';
    ctx.lineWidth = 1 + (v % 3) * 0.9;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBronzePatinaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#685239';
  ctx.fillRect(0, 0, 256, 256);

  // Greenish verdigris patina & warm golden-bronze highlights
  for (let i = 0; i < 110; i++) {
    const x = (i * 53) % 256;
    const y = (i * 89) % 256;
    const r = 14 + (i % 6) * 9;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
    if (i % 2 === 0) {
      grad.addColorStop(0, 'rgba(78, 120, 96, 0.38)');
      grad.addColorStop(1, 'rgba(78, 120, 96, 0)');
    } else {
      grad.addColorStop(0, 'rgba(156, 118, 66, 0.30)');
      grad.addColorStop(1, 'rgba(156, 118, 66, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }

  // Fine fur-like directional striations
  ctx.strokeStyle = 'rgba(42, 32, 20, 0.32)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 260; i++) {
    const x = (i * 37) % 256;
    const y = (i * 61) % 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 5) - 2) * 3.5, y + 12 + (i % 8));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBottleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b48746';
  ctx.fillRect(0, 0, 256, 256);

  // Diamond-faceted pattern in mid/lower section (y: 82..224)
  ctx.strokeStyle = '#4e3518';
  ctx.lineWidth = 2.6;
  const step = 24;
  for (let x = -256; x < 512; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 82);
    ctx.lineTo(x + 140, 224);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + 140, 82);
    ctx.lineTo(x, 224);
    ctx.stroke();
  }

  // Brighter highlight inside diamonds
  ctx.fillStyle = 'rgba(224, 180, 104, 0.35)';
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 10; col++) {
      const cx = col * 24 + (row % 2) * 12;
      const cy = 96 + row * 26;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Smooth embossed collar band above diamonds
  ctx.fillStyle = '#966d34';
  ctx.fillRect(0, 62, 256, 20);
  ctx.strokeStyle = '#d4a660';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(0, 63, 256, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlaqueTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d2318';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#8b6d43';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.fillStyle = '#a88958';
  ctx.fillRect(36, 36, 184, 8);
  ctx.fillRect(52, 58, 152, 6);
  ctx.fillRect(68, 78, 120, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addLimb(
  parent: THREE.Group,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  r0: number,
  r1: number,
  mat: THREE.Material,
  radialSegments = 12,
): void {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  if (len < 1e-4) return;

  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(r1, r0, len, radialSegments),
    mat,
  );
  cyl.position.copy(p0).addScaledVector(dir, 0.5);
  cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  cyl.castShadow = true;
  cyl.receiveShadow = true;
  parent.add(cyl);

  const cap0 = new THREE.Mesh(new THREE.SphereGeometry(r0 * 0.98, 10, 8), mat);
  cap0.position.copy(p0);
  cap0.castShadow = true;
  parent.add(cap0);

  const cap1 = new THREE.Mesh(new THREE.SphereGeometry(r1 * 0.98, 10, 8), mat);
  cap1.position.copy(p1);
  cap1.castShadow = true;
  parent.add(cap1);
}

/**
 * 7. Estàtua del Mico d'Anís del Mono (Pont del Petroli)
 */
export function createAnisDelMonoMonument(): THREE.Group {
  const g = new THREE.Group();

  const marbleTex = createMarbleTexture();
  const bronzeTex = createBronzePatinaTexture();
  const bottleTex = createBottleTexture();
  const plaqueTex = createPlaqueTexture();

  const marbleMat = new THREE.MeshStandardMaterial({
    map: marbleTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const baseTrimMat = new THREE.MeshStandardMaterial({
    color: '#4a4742',
    roughness: 0.88,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    map: bronzeTex,
    roughness: 0.48,
    metalness: 0.56,
  });
  const highlightBronzeMat = new THREE.MeshStandardMaterial({
    color: '#9c7844',
    roughness: 0.34,
    metalness: 0.64,
  });
  const bottleMat = new THREE.MeshStandardMaterial({
    map: bottleTex,
    roughness: 0.28,
    metalness: 0.72,
  });
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    roughness: 0.45,
    metalness: 0.65,
  });

  // 1. Rectangular marble bench pedestal (centered at x=0, z=0, y=0..0.55m)
  const plinthBase = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.07, 0.88), baseTrimMat);
  plinthBase.position.set(0, 0.035, 0);
  plinthBase.receiveShadow = true;
  g.add(plinthBase);

  const benchBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.41, 0.84), marbleMat);
  benchBody.position.set(0, 0.275, 0);
  benchBody.castShadow = true;
  benchBody.receiveShadow = true;
  g.add(benchBody);

  const benchCap = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.08, 0.92), marbleMat);
  benchCap.position.set(0, 0.51, 0);
  benchCap.castShadow = true;
  benchCap.receiveShadow = true;
  g.add(benchCap);

  // Small bronze plaque on the right side face of the bench
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.24), plaqueMat);
  plaque.position.set(1.06, 0.34, 0.16);
  g.add(plaque);

  // 2. Seated monkey figure (facing +Z, seated on bench top y = 0.55)
  const monkey = new THREE.Group();
  g.add(monkey);

  // Pelvis / hips seated on the bench
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), bronzeMat);
  pelvis.scale.set(1.05, 0.78, 0.95);
  pelvis.position.set(0, 0.68, -0.02);
  pelvis.castShadow = true;
  monkey.add(pelvis);

  // Waist & ribcage / torso
  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.34, 14), bronzeMat);
  abdomen.position.set(0, 0.9, 0.0);
  abdomen.rotation.x = 0.06;
  abdomen.castShadow = true;
  monkey.add(abdomen);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), bronzeMat);
  chest.scale.set(1.12, 1.05, 0.85);
  chest.position.set(0, 1.18, 0.02);
  chest.castShadow = true;
  monkey.add(chest);

  // Broad, natural pectoral/chest contour
  for (const sx of [-1, 1]) {
    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), bronzeMat);
    pec.scale.set(1.15, 0.72, 0.48);
    pec.position.set(sx * 0.11, 1.22, 0.145);
    monkey.add(pec);
  }

  // Shoulders
  const lShoulder = new THREE.Vector3(0.31, 1.31, 0.02);
  const rShoulder = new THREE.Vector3(-0.31, 1.31, 0.02);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.16, 12), bronzeMat);
  neck.position.set(0, 1.44, 0.03);
  monkey.add(neck);

  // Head group (turned slightly toward the bottle on its left / +X)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.59, 0.05);
  headGroup.rotation.y = 0.38;
  headGroup.rotation.x = -0.04;
  monkey.add(headGroup);

  // Cranium (with smooth high receding forehead)
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), highlightBronzeMat);
  cranium.scale.set(0.90, 1.14, 1.04);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Back/top hair cap
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.188, 14, 12), bronzeMat);
  hairCap.scale.set(0.96, 1.02, 1.02);
  hairCap.position.set(0, 0.01, -0.045);
  headGroup.add(hairCap);

  // Curved human-like brow arches
  for (const sx of [-1, 1]) {
    const browArch = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.065, 6, 8), highlightBronzeMat);
    browArch.rotation.z = Math.PI * 0.5 - sx * 0.12;
    browArch.position.set(sx * 0.052, 0.052, 0.156);
    headGroup.add(browArch);
  }

  // Eye sockets & eyes
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), highlightBronzeMat);
    eye.position.set(sx * 0.055, 0.022, 0.165);
    headGroup.add(eye);
  }

  // Human-like nose bridge
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 6), highlightBronzeMat);
  nose.rotation.x = Math.PI * 0.40;
  nose.position.set(0, -0.008, 0.19);
  headGroup.add(nose);

  // Muzzle / human jaw & lips
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), highlightBronzeMat);
  jaw.scale.set(0.88, 0.86, 0.92);
  jaw.position.set(0, -0.072, 0.112);
  headGroup.add(jaw);

  // Full sculpted layered beard & sideburns framing the face
  for (let b = -2; b <= 2; b++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.21, 8), bronzeMat);
    tuft.rotation.x = Math.PI - 0.12;
    tuft.rotation.z = b * 0.14;
    tuft.position.set(b * 0.042, -0.155 + Math.abs(b) * 0.014, 0.105 - Math.abs(b) * 0.015);
    headGroup.add(tuft);
  }

  for (const sx of [-1, 1]) {
    const sideburn = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), bronzeMat);
    sideburn.scale.set(0.72, 1.5, 0.92);
    sideburn.position.set(sx * 0.132, -0.05, 0.045);
    headGroup.add(sideburn);
  }

  // Human-like ears
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), highlightBronzeMat);
    ear.scale.set(0.38, 1.15, 0.85);
    ear.position.set(sx * 0.168, 0.0, -0.01);
    headGroup.add(ear);
  }

  // 3. Left Arm (viewer's right, +X) extended outward and raised to hold the Anís del Mono bottle
  const lElbow = new THREE.Vector3(0.52, 0.99, 0.06);
  const lWrist = new THREE.Vector3(0.71, 1.43, 0.20);
  addLimb(monkey, lShoulder, lElbow, 0.105, 0.082, bronzeMat);
  addLimb(monkey, lElbow, lWrist, 0.082, 0.062, bronzeMat);

  // Left Hand & curled fingers gripping the bottle
  const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.115, 0.095), highlightBronzeMat);
  lPalm.position.set(0.74, 1.47, 0.21);
  monkey.add(lPalm);

  for (let f = 0; f < 4; f++) {
    const fy = 1.43 + f * 0.027;
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.012, 0.115, 8), highlightBronzeMat);
    finger.rotation.z = Math.PI * 0.5;
    finger.rotation.y = 0.22;
    finger.position.set(0.675, fy, 0.27);
    monkey.add(finger);
  }
  const lThumb = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.013, 0.09, 8), highlightBronzeMat);
  lThumb.rotation.z = -0.32;
  lThumb.position.set(0.73, 1.525, 0.165);
  monkey.add(lThumb);

  // 4. Anís del Mono Bottle (held clearly out to the side in left hand)
  const bottleProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.070, 0.020),
    new THREE.Vector2(0.068, 0.225),
    new THREE.Vector2(0.072, 0.242), // collar band
    new THREE.Vector2(0.066, 0.264),
    new THREE.Vector2(0.042, 0.308), // rounded shoulder
    new THREE.Vector2(0.024, 0.330), // neck base
    new THREE.Vector2(0.023, 0.382), // neck
    new THREE.Vector2(0.027, 0.394), // cap lip
    new THREE.Vector2(0.024, 0.418), // cap top
    new THREE.Vector2(0.0, 0.418),
  ];
  const bottleGeo = new THREE.LatheGeometry(bottleProfile, 16);
  const bottle = new THREE.Mesh(bottleGeo, bottleMat);
  bottle.position.set(0.665, 1.35, 0.215);
  bottle.rotation.z = -0.04;
  bottle.castShadow = true;
  monkey.add(bottle);

  // 5. Right Arm (viewer's left, -X) resting on right knee, hand hanging over edge
  const rElbow = new THREE.Vector3(-0.44, 0.99, 0.07);
  const rWrist = new THREE.Vector3(-0.43, 0.69, 0.41);
  addLimb(monkey, rShoulder, rElbow, 0.105, 0.082, bronzeMat);
  addLimb(monkey, rElbow, rWrist, 0.082, 0.06, bronzeMat);

  // Right Hand hanging down over the front edge of the stone bench
  const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.1, 0.055), highlightBronzeMat);
  rPalm.position.set(-0.43, 0.62, 0.43);
  rPalm.rotation.x = 0.12;
  monkey.add(rPalm);

  for (let f = 0; f < 4; f++) {
    const fx = -0.465 + f * 0.023;
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.01, 0.085, 8), highlightBronzeMat);
    finger.position.set(fx, 0.545, 0.44);
    finger.rotation.x = 0.15;
    monkey.add(finger);
  }

  // 6. Right Leg (viewer's left, -X): bent cross-legged on top of the stone bench
  const rHip = new THREE.Vector3(-0.15, 0.66, 0.02);
  const rKnee = new THREE.Vector3(-0.38, 0.67, 0.26);
  const rAnkle = new THREE.Vector3(0.11, 0.61, 0.34);
  addLimb(monkey, rHip, rKnee, 0.125, 0.095, bronzeMat);
  addLimb(monkey, rKnee, rAnkle, 0.095, 0.065, bronzeMat);

  // Right foot tucked at front edge of bench
  const rFoot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.15), highlightBronzeMat);
  rFoot.position.set(0.13, 0.585, 0.39);
  monkey.add(rFoot);
  for (let t = 0; t < 4; t++) {
    const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.055, 7), highlightBronzeMat);
    toe.rotation.x = Math.PI * 0.42;
    toe.position.set(0.095 + t * 0.023, 0.568, 0.465);
    monkey.add(toe);
  }

  // 7. Left Leg (viewer's right hip -> center knee -> hanging down to y=0 ground)
  const lHip = new THREE.Vector3(0.06, 0.66, 0.05);
  const lKnee = new THREE.Vector3(-0.04, 0.65, 0.41);
  const lAnkle = new THREE.Vector3(-0.18, 0.10, 0.56);
  addLimb(monkey, lHip, lKnee, 0.125, 0.092, bronzeMat);
  addLimb(monkey, lKnee, lAnkle, 0.092, 0.062, bronzeMat);

  // Left foot resting on the ground (y=0..0.06)
  const lFoot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.17), highlightBronzeMat);
  lFoot.position.set(-0.20, 0.04, 0.62);
  lFoot.rotation.y = -0.18;
  lFoot.castShadow = true;
  monkey.add(lFoot);
  for (let t = 0; t < 5; t++) {
    const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.06, 7), highlightBronzeMat);
    toe.rotation.x = Math.PI * 0.46;
    toe.rotation.z = 0.15;
    toe.position.set(-0.245 + t * 0.021, 0.022, 0.71);
    monkey.add(toe);
  }

  // 8. Curled Tail looping from behind the hip over the left thigh
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 0.63, -0.18),
    new THREE.Vector3(0.24, 0.62, -0.08),
    new THREE.Vector3(0.28, 0.64, 0.16),
    new THREE.Vector3(0.12, 0.73, 0.29),
    new THREE.Vector3(-0.06, 0.74, 0.28),
    new THREE.Vector3(-0.10, 0.68, 0.19),
    new THREE.Vector3(0.01, 0.66, 0.16),
  ]);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 28, 0.032, 8, false);
  const tail = new THREE.Mesh(tailGeo, bronzeMat);
  tail.castShadow = true;
  monkey.add(tail);

  return g;
}
