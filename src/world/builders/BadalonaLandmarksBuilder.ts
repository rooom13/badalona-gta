import * as THREE from 'three';

export interface LandmarkModelSpec {
  id: string;
  name: string;
  city: string;
  location: string;
  description: string;
  cameraDist: number;
  cameraHeight: number;
  /** Pure standalone builder centered at (0, 0, 0) with ground base at y = 0 */
  build: () => THREE.Group;
  /** Real-world map placement info (used when enabled on the main map) */
  placement: {
    cx: number;
    cz: number;
    x: number;
    z: number;
    rotY: number;
    suppressRadius?: number;
  };
}

function makeCanvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = 4;
  return tex;
}

function makeAshlarTexture(baseHex: string, mortarHex: string, rx = 2, ry = 2): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const offset = r % 2 === 0 ? 0 : 32;
      for (let x = -32; x < w + 32; x += 64) {
        const shade = (Math.sin(r * 13.7 + x * 0.17) * 0.5 + 0.5) * 14 - 7;
        ctx.fillStyle = shade > 0 ? `rgba(255,248,230,${(shade / 255).toFixed(3)})` : `rgba(80,60,40,${(-shade / 255).toFixed(3)})`;
        ctx.fillRect(x + offset + 1, y + 1, 62, rh - 2);
      }
      ctx.fillStyle = mortarHex;
      ctx.fillRect(0, y, w, 2);
      for (let x = -32; x < w + 32; x += 64) {
        ctx.fillRect(x + offset, y, 2, rh);
      }
    }
  }, rx, ry);
}

function makeClockTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.46;
    ctx.fillStyle = '#faf6e8';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#3f382e';
    ctx.stroke();
    // Hour marks
    ctx.strokeStyle = '#1f1c18';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.lineWidth = i % 3 === 0 ? 7 : 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r * 0.72), cy + Math.sin(a) * (r * 0.72));
      ctx.lineTo(cx + Math.cos(a) * (r * 0.88), cy + Math.sin(a) * (r * 0.88));
      ctx.stroke();
    }
    // Hands (10:10)
    ctx.lineCap = 'round';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 44, cy - 34); ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 62, cy - 42); ctx.stroke();
    ctx.fillStyle = '#1f1c18';
    ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
  });
}

function makeSenyeraTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 80, (ctx, w, h) => {
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#dc2626';
      ctx.fillRect(0, (i * h) / 9, w, h / 9 + 1);
    }
  });
}

function makeRodaliesSignTexture(text: string): THREE.CanvasTexture {
  return makeCanvasTex(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#d62828';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(14, 14, 68, 68, 12); ctx.fill();
    ctx.fillStyle = '#d62828';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('R', 48, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 42px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(text, 102, 50);
  });
}

function makeTiledRoofTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9c4f37';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 24) {
        const s = Math.sin(x * 0.21 + y * 0.37) * 18;
        ctx.fillStyle = `rgb(${Math.round(162 + s)}, ${Math.round(80 + s * 0.5)}, ${Math.round(54 + s * 0.4)})`;
        ctx.fillRect(x + 1, y + 1, 22, 13);
        ctx.fillStyle = 'rgba(45,18,10,0.28)';
        ctx.fillRect(x, y + 14, 24, 2);
      }
    }
  }, 3, 2);
}

/**
 * Adds a Rundbogenstil round-arched window with stone hood-moulding, recessed dark glass,
 * mullions, and optional wrought-iron balcony.
 */
function addArchedWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  stoneMat: THREE.Material,
  glassMat: THREE.Material,
  ironMat: THREE.Material,
  withBalcony = false
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const rectH = h - w * 0.5;
  // Recessed glass body + arch top
  const glassRect = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, rectH, 0.16), glassMat);
  glassRect.position.set(0, -w * 0.25, 0.02);
  g.add(glassRect);

  const glassArch = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.42, w * 0.42, 0.16, 12, 1, false, 0, Math.PI),
    glassMat
  );
  glassArch.rotation.x = Math.PI * 0.5;
  glassArch.rotation.z = Math.PI * 0.5;
  glassArch.position.set(0, rectH * 0.5 - w * 0.25, 0.02);
  g.add(glassArch);

  // Stone surround pilasters + hood moulding (guardapols)
  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.16, rectH + 0.1, 0.28), stoneMat);
    jamb.position.set(sx * (w * 0.48), -w * 0.25, 0.06);
    g.add(jamb);
  }
  const hood = new THREE.Mesh(
    new THREE.TorusGeometry(w * 0.48, 0.11, 6, 14, Math.PI),
    stoneMat
  );
  hood.position.set(0, rectH * 0.5 - w * 0.25, 0.12);
  g.add(hood);

  // Window mullions
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, rectH + w * 0.35, 0.2), ironMat);
  vBar.position.set(0, -0.05, 0.05);
  g.add(vBar);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.06, 0.2), ironMat);
  hBar.position.set(0, 0, 0.05);
  g.add(hBar);

  if (withBalcony) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.72, 0.22, 0.82), stoneMat);
    slab.position.set(0, -h * 0.5 - 0.06, 0.42);
    g.add(slab);
    const railFront = new THREE.Mesh(new THREE.BoxGeometry(w + 0.68, 0.08, 0.08), ironMat);
    railFront.position.set(0, -h * 0.5 + 0.82, 0.78);
    g.add(railFront);
    for (let bx = -3; bx <= 3; bx++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.05), ironMat);
      post.position.set(bx * ((w + 0.5) / 6), -h * 0.5 + 0.4, 0.78);
      g.add(post);
    }
    for (const sx of [-1, 1]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.74), ironMat);
      sideRail.position.set(sx * (w * 0.5 + 0.31), -h * 0.5 + 0.82, 0.42);
      g.add(sideRail);
    }
  }

  parent.add(g);
}

/**
 * 1. Ajuntament de Badalona (Casa de la Vila, 1859–1877, Francesc de Paula del Villar)
 * Historicist Rundbogenstil: warm stone/ochre stucco, rusticated corner pilasters,
 * round-arched windows, central balcony, 83.5cm facade clock, stone balustrade & recessed 2003 remunta.
 */
function createAjuntamentBadalona(): THREE.Group {
  const g = new THREE.Group();
  const W = 21.2;
  const D = 18.4;

  const stuccoTex = makeAshlarTexture('#e3cfa8', 'rgba(130,104,74,0.34)', 3, 2);
  const stuccoMat = new THREE.MeshStandardMaterial({ map: stuccoTex, roughness: 0.84 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#cbb48a', roughness: 0.78 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#8b7f6e', roughness: 0.88 });
  const remuntaMat = new THREE.MeshStandardMaterial({ color: '#6e7681', roughness: 0.55, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2836', roughness: 0.16, metalness: 0.7 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.45, metalness: 0.75 });
  const clockMat = new THREE.MeshStandardMaterial({ map: makeClockTexture(), emissive: '#fef3c7', emissiveIntensity: 0.25, roughness: 0.3 });

  // Stone base plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 1.1, D + 0.4), plinthMat);
  plinth.position.y = 0.55;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Historic 3-story Rundbogenstil body (PB + 2 upper floors = 13.0m total facade)
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, 12.2, D), stuccoMat);
  body.position.y = 1.1 + 6.1;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Rusticated corner pilasters (Corinthian-inspired columns)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.15, 12.4, 1.15), stoneMat);
      pil.position.set(sx * (W * 0.5 - 0.18), 7.25, sz * (D * 0.5 - 0.18));
      pil.castShadow = true;
      g.add(pil);
      // Capital
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.55, 1.45), stoneMat);
      cap.position.set(sx * (W * 0.5 - 0.18), 13.0, sz * (D * 0.5 - 0.18));
      g.add(cap);
    }
  }

  // Horizontal stringcourses & dentil cornice
  for (const cy of [5.2, 9.2, 13.35]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(W + 0.75, 0.38, D + 0.75), stoneMat);
    band.position.y = cy;
    g.add(band);
  }

  // Top parapet balustrade along perimeter
  const parapetH = 1.1;
  for (const sz of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, parapetH, 0.45), stoneMat);
    bar.position.set(0, 13.55 + parapetH * 0.5, sz * (D * 0.5 + 0.02));
    g.add(bar);
  }
  for (const sx of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.45, parapetH, D + 0.5), stoneMat);
    bar.position.set(sx * (W * 0.5 + 0.02), 13.55 + parapetH * 0.5, 0);
    g.add(bar);
  }

  // Front (+Z) & Back (-Z) Rundbogenstil windows & ground-floor arched entrance
  const xs = [-7.2, -3.6, 0, 3.6, 7.2];
  for (const side of [1, -1]) {
    const fz = side * (D * 0.5);
    const rotY = side === 1 ? 0 : Math.PI;
    for (let i = 0; i < xs.length; i++) {
      const wx = xs[i];
      // Ground floor: center is tall monumental portal
      if (i === 2) {
        addArchedWindow(g, wx, 2.95, fz, 2.6, 4.1, rotY, stoneMat, glassMat, ironMat, false);
      } else {
        addArchedWindow(g, wx, 3.1, fz, 1.55, 2.8, rotY, stoneMat, glassMat, ironMat, false);
      }
      // 1st floor (piano nobile with continuous/central balcony)
      addArchedWindow(g, wx, 7.2, fz, 1.65, 2.95, rotY, stoneMat, glassMat, ironMat, true);
      // 2nd floor
      addArchedWindow(g, wx, 11.15, fz, 1.55, 2.65, rotY, stoneMat, glassMat, ironMat, i === 2);
    }
  }
  // Side faces (±X) windows
  const zs = [-5.4, -1.8, 1.8, 5.4];
  for (const sx of [1, -1]) {
    const fx = sx * (W * 0.5);
    const rotY = sx === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (const wz of zs) {
      addArchedWindow(g, fx, 3.1, wz, 1.45, 2.6, rotY, stoneMat, glassMat, ironMat, false);
      addArchedWindow(g, fx, 7.2, wz, 1.45, 2.7, rotY, stoneMat, glassMat, ironMat, false);
      addArchedWindow(g, fx, 11.15, wz, 1.4, 2.45, rotY, stoneMat, glassMat, ironMat, false);
    }
  }

  // Real 2002 clock crest (83.5cm dial scaled gently for legibility) mounted above central parapet
  const clockCrest = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 0.8), stoneMat);
  clockCrest.position.set(0, 15.1, D * 0.5 - 0.1);
  g.add(clockCrest);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.18, 24), clockMat);
  dial.rotation.x = Math.PI * 0.5;
  dial.position.set(0, 15.15, D * 0.5 + 0.32);
  g.add(dial);

  // Recessed modern 2-story glass/zinc rooftop extension (2003 remunta)
  const remunta = new THREE.Mesh(new THREE.BoxGeometry(W - 5.2, 4.0, D - 5.6), remuntaMat);
  remunta.position.set(0, 15.4, -1.2);
  remunta.castShadow = true;
  g.add(remunta);
  const remWin = new THREE.Mesh(new THREE.BoxGeometry(W - 6.0, 2.2, D - 5.4), glassMat);
  remWin.position.set(0, 15.5, -1.2);
  g.add(remWin);

  // Institutional flagpoles on front balcony (Senyera + Badalona + Spain)
  const senyeraTex = makeSenyeraTexture();
  const flagDefs: { x: number; tex?: THREE.Texture; col?: string }[] = [
    { x: -1.8, col: '#2563eb' }, // Badalona
    { x: 0, tex: senyeraTex },   // Catalunya
    { x: 1.8, col: '#dc2626' },  // España
  ];
  for (const fd of flagDefs) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.8, 8), ironMat);
    pole.position.set(fd.x, 7.6, D * 0.5 + 0.95);
    pole.rotation.x = 0.45;
    g.add(pole);
    const fMat = fd.tex
      ? new THREE.MeshStandardMaterial({ map: fd.tex, roughness: 0.7, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color: fd.col!, roughness: 0.7, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.04), fMat);
    flag.position.set(fd.x + 0.48, 8.95, D * 0.5 + 1.5);
    g.add(flag);
  }

  return g;
}

/**
 * 2. Estació de Badalona (Renfe / Rodalies R1, 1848 / eclectic 19th c.)
 * Classic Catalan "estación-vivienda": cream stucco, red Rodalies R1 fascia & platform canopy.
 */
function createEstacioRenfeBadalona(): THREE.Group {
  const g = new THREE.Group();
  const W = 28.0;
  const D = 11.4;

  const wallMat = new THREE.MeshStandardMaterial({ map: makeAshlarTexture('#efe2c8', 'rgba(140,120,90,0.22)', 4, 2), roughness: 0.82 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#d4c0a1', roughness: 0.76 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeTiledRoofTexture(), roughness: 0.8 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#d62828', roughness: 0.5 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#263038', roughness: 0.5, metalness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#20303f', roughness: 0.2, metalness: 0.65 });
  const signMat = new THREE.MeshStandardMaterial({ map: makeRodaliesSignTexture('Badalona · R1'), roughness: 0.4 });
  const clockMat = new THREE.MeshStandardMaterial({ map: makeClockTexture(), roughness: 0.3 });

  // Main 2-story station house
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, 9.4, D), wallMat);
  body.position.y = 4.7;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Horizontal stringcourse
  const midBand = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 0.32, D + 0.5), trimMat);
  midBand.position.y = 4.65;
  g.add(midBand);

  // Classic pitched terracotta roof (prism)
  const roofGeo = new THREE.ConeGeometry(16, 3.8, 4);
  roofGeo.rotateY(Math.PI * 0.25);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set(1.26, 1.0, 0.56);
  roof.position.y = 11.3;
  roof.castShadow = true;
  g.add(roof);

  // Symmetrical arched entrances & upstairs residential windows
  for (const side of [1, -1]) {
    const fz = side * (D * 0.5);
    const rotY = side === 1 ? 0 : Math.PI;
    for (let i = -3; i <= 3; i++) {
      const wx = i * 3.6;
      addArchedWindow(g, wx, 2.1, fz, 1.65, 3.1, rotY, trimMat, glassMat, ironMat, false);
      addArchedWindow(g, wx, 6.95, fz, 1.35, 2.35, rotY, trimMat, glassMat, ironMat, i === 0 || i === -2 || i === 2);
    }
  }

  // Red Rodalies R1 canopy & fascia facing street (+Z) and platform (-Z)
  for (const side of [1, -1]) {
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(W + 2.0, 0.24, 3.8), ironMat);
    canopy.position.set(0, 3.85, side * (D * 0.5 + 1.85));
    canopy.castShadow = true;
    g.add(canopy);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(W + 2.1, 0.58, 0.16), redMat);
    fascia.position.set(0, 3.88, side * (D * 0.5 + 3.75));
    g.add(fascia);
    for (let i = -3; i <= 3; i += 2) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.85, 8), ironMat);
      col.position.set(i * 4.2, 1.92, side * (D * 0.5 + 3.45));
      g.add(col);
    }
  }

  // Rodalies sign board on front canopy + station clock
  const sign = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.35, 0.22), signMat);
  sign.position.set(0, 4.95, D * 0.5 + 3.65);
  g.add(sign);

  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.22, 24), clockMat);
  dial.rotation.x = Math.PI * 0.5;
  dial.position.set(0, 9.75, D * 0.5 + 0.35);
  g.add(dial);

  return g;
}

/**
 * 3. Conservatori Professional de Música de Badalona (1927, Adolf Ruiz i Casamitjana)
 * Noucentista corner building (Pare Claret / Francesc Layret) with esgrafiados,
 * stone plinth, glazed atrium skylight, and iconic corner tower.
 */
function createConservatoriBadalona(): THREE.Group {
  const g = new THREE.Group();
  const W = 26.0;
  const D = 22.0;

  const esgrafMat = new THREE.MeshStandardMaterial({ map: makeAshlarTexture('#e8dcc4', 'rgba(180,152,118,0.28)', 3, 2), roughness: 0.8 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#c4b49a', roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeTiledRoofTexture(), roughness: 0.78 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#2b475e', roughness: 0.18, metalness: 0.65 });
  const atriumGlassMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.75 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.7 });

  // Stone base plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 1.8, D + 0.5), stoneMat);
  plinth.position.y = 0.9;
  plinth.castShadow = true;
  g.add(plinth);

  // Main noucentista block
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, 10.6, D), esgrafMat);
  body.position.y = 1.8 + 5.3;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Molded cornice
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(W + 0.9, 0.55, D + 0.9), stoneMat);
  cornice.position.y = 12.6;
  g.add(cornice);

  // Windows along street faces
  for (const side of [1, -1]) {
    const fz = side * (D * 0.5);
    const rotY = side === 1 ? 0 : Math.PI;
    for (let i = -3; i <= 3; i++) {
      addArchedWindow(g, i * 3.3, 4.4, fz, 1.5, 2.8, rotY, stoneMat, glassMat, ironMat, false);
      addArchedWindow(g, i * 3.3, 9.2, fz, 1.5, 2.8, rotY, stoneMat, glassMat, ironMat, i === 0);
    }
  }
  for (const sx of [1, -1]) {
    const fx = sx * (W * 0.5);
    const rotY = sx === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (let i = -2; i <= 2; i++) {
      addArchedWindow(g, fx, 4.4, i * 3.6, 1.5, 2.8, rotY, stoneMat, glassMat, ironMat, false);
      addArchedWindow(g, fx, 9.2, i * 3.6, 1.5, 2.8, rotY, stoneMat, glassMat, ironMat, false);
    }
  }

  // Glazed central atrium skylight on the roof
  const skylight = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 6.2, 2.4, 4), atriumGlassMat);
  skylight.rotation.y = Math.PI * 0.25;
  skylight.position.set(0, 14.0, 0);
  g.add(skylight);

  // Iconic corner tower (Pare Claret / Francesc Layret corner)
  const tower = new THREE.Mesh(new THREE.BoxGeometry(6.2, 19.5, 6.2), esgrafMat);
  tower.position.set(W * 0.5 - 2.6, 9.75, D * 0.5 - 2.6);
  tower.castShadow = true;
  g.add(tower);

  const tCornice = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.55, 7.0), stoneMat);
  tCornice.position.set(W * 0.5 - 2.6, 19.6, D * 0.5 - 2.6);
  g.add(tCornice);

  const tRoof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 3.2, 4), roofMat);
  tRoof.rotation.y = Math.PI * 0.25;
  tRoof.position.set(W * 0.5 - 2.6, 21.4, D * 0.5 - 2.6);
  tRoof.castShadow = true;
  g.add(tRoof);

  return g;
}

/**
 * 4. Grup Escolar Ventós Mir (1924–1926, Adolf Ruiz i Casamitjana, BCIL)
 * Noucentista twin-wing school with central projecting gable, terracotta roof & arched windows.
 */
function createEscolaVentosMir(): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ map: makeAshlarTexture('#f2e6cf', 'rgba(160,130,90,0.22)', 4, 2), roughness: 0.8 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#d4b48a', roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeTiledRoofTexture(), roughness: 0.8 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#2f5d47', roughness: 0.75 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1f3344', roughness: 0.22, metalness: 0.55 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#222831', roughness: 0.5, metalness: 0.7 });

  // Main long noucentista wing
  const main = new THREE.Mesh(new THREE.BoxGeometry(36, 9.6, 12.5), wallMat);
  main.position.y = 4.8;
  main.castShadow = true;
  main.receiveShadow = true;
  g.add(main);

  // Projecting central pavilion
  const center = new THREE.Mesh(new THREE.BoxGeometry(10.5, 11.4, 14.5), wallMat);
  center.position.y = 5.7;
  center.castShadow = true;
  g.add(center);

  // Pitched terracotta roofs
  const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(20, 3.6, 4), roofMat);
  mainRoof.rotation.y = Math.PI * 0.25;
  mainRoof.scale.set(1.32, 1.0, 0.48);
  mainRoof.position.y = 11.4;
  g.add(mainRoof);

  const centerRoof = new THREE.Mesh(new THREE.ConeGeometry(7.8, 3.2, 4), roofMat);
  centerRoof.rotation.y = Math.PI * 0.25;
  centerRoof.scale.set(0.95, 1.0, 1.32);
  centerRoof.position.y = 13.0;
  g.add(centerRoof);

  // Arched classroom windows + green shutters
  for (const side of [1, -1]) {
    const fz = side * 6.25;
    const rotY = side === 1 ? 0 : Math.PI;
    for (const wx of [-14.2, -10.4, -7.2, 7.2, 10.4, 14.2]) {
      addArchedWindow(g, wx, 2.7, fz, 1.6, 2.6, rotY, trimMat, glassMat, ironMat, false);
      addArchedWindow(g, wx, 7.0, fz, 1.6, 2.6, rotY, trimMat, glassMat, ironMat, false);
      const sh = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.2, 0.12), shutterMat);
      sh.position.set(wx, 7.0, fz + side * 0.04);
      g.add(sh);
    }
    // Central grand entry & arched upper triple window
    const cfz = side * 7.25;
    addArchedWindow(g, 0, 2.8, cfz, 2.8, 4.0, rotY, trimMat, glassMat, ironMat, false);
    addArchedWindow(g, 0, 7.8, cfz, 2.0, 3.0, rotY, trimMat, glassMat, ironMat, true);
  }

  return g;
}

/**
 * 5. Església de Santa Maria de Badalona (Dalt la Vila)
 */
function createSantaMariaChurch(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ map: makeAshlarTexture('#d8c4a0', 'rgba(95,78,56,0.38)', 3, 2), roughness: 0.86 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#c4ab82', roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeTiledRoofTexture(), roughness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#2b2520', roughness: 0.65 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.5, metalness: 0.7 });

  const nave = new THREE.Mesh(new THREE.BoxGeometry(19.6, 13.0, 20.6), stoneMat);
  nave.position.y = 6.5;
  nave.castShadow = true;
  nave.receiveShadow = true;
  g.add(nave);

  // Side buttresses
  for (const sx of [-1, 1]) {
    for (const wz of [-7.5, -2.5, 2.5, 7.5]) {
      const but = new THREE.Mesh(new THREE.BoxGeometry(1.1, 12.2, 1.3), trimMat);
      but.position.set(sx * 10.1, 6.1, wz);
      but.castShadow = true;
      g.add(but);
    }
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(14.6, 4.8, 4), roofMat);
  roof.rotation.y = Math.PI * 0.25;
  roof.scale.set(1.0, 1.0, 1.04);
  roof.position.y = 15.4;
  g.add(roof);

  // Portal & rose window
  addArchedWindow(g, 0, 2.9, 10.35, 3.0, 4.6, 0, trimMat, darkMat, ironMat, false);
  const rose = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.2, 0.35, 20),
    new THREE.MeshStandardMaterial({ color: '#3b5998', emissive: '#1e3a6e', emissiveIntensity: 0.35 })
  );
  rose.rotation.x = Math.PI * 0.5;
  rose.position.set(0, 9.5, 10.38);
  g.add(rose);

  // Bell tower
  const tower = new THREE.Mesh(new THREE.BoxGeometry(5.6, 24.5, 5.6), stoneMat);
  tower.position.set(7.2, 12.25, 7.2);
  tower.castShadow = true;
  g.add(tower);

  const belfry = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 5.8), darkMat);
  belfry.position.set(7.2, 21.0, 7.2);
  g.add(belfry);
  const belfry2 = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.2, 3.2), darkMat);
  belfry2.position.set(7.2, 21.0, 7.2);
  g.add(belfry2);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(4.0, 5.6, 4), roofMat);
  spire.rotation.y = Math.PI * 0.25;
  spire.position.set(7.2, 27.2, 7.2);
  g.add(spire);

  return g;
}

/**
 * 6. Palau Municipal d'Esports (Palau Olímpic, 1991, Bonell & Rius)
 * Monumental white ribbed oval bowl with dark-blue crown ribbon & glazed concourse.
 */
function createPalauOlimpic(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#e8edf2', roughness: 0.62 });
  const ribMat = new THREE.MeshStandardMaterial({ color: '#cfd8e3', roughness: 0.7 });
  const blueMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.48 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.65, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.18, metalness: 0.7 });

  // Lower glazed concourse plinth
  const base = new THREE.Mesh(new THREE.CylinderGeometry(52, 54, 4.5, 40), glassMat);
  base.scale.set(1.14, 1, 0.92);
  base.position.y = 2.25;
  g.add(base);

  // Main sloped oval white bowl
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(55, 50, 15, 40), whiteMat);
  bowl.scale.set(1.14, 1, 0.92);
  bowl.position.y = 11.8;
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  g.add(bowl);

  // 28 radial architectural concrete fins/ribs
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 18.8, 3.4), ribMat);
    fin.position.set(Math.cos(a) * 53.5 * 1.14, 10.0, Math.sin(a) * 53.5 * 0.92);
    fin.rotation.y = -a + Math.PI * 0.5;
    g.add(fin);
  }

  // Blue Olympic upper fascia band
  const band = new THREE.Mesh(new THREE.CylinderGeometry(55.6, 55.6, 2.2, 40, 1, true), blueMat);
  band.scale.set(1.14, 1, 0.92);
  band.position.y = 18.4;
  g.add(band);

  // Slightly domed metallic roof
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(48, 55, 2.8, 40), roofMat);
  roof.scale.set(1.14, 1, 0.92);
  roof.position.y = 20.6;
  g.add(roof);

  return g;
}

/**
 * 7. Estàtua del Mico d'Anís del Mono (Pont del Petroli)
 */
function createAnisDelMonoMonument(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#b8b0a4', roughness: 0.85 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#5c4328', roughness: 0.35, metalness: 0.78 });

  const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.0, 0.45, 16), stoneMat);
  plinth1.position.y = 0.22;
  g.add(plinth1);
  const plinth2 = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 1.45, 16), stoneMat);
  plinth2.position.y = 1.15;
  plinth2.castShadow = true;
  g.add(plinth2);

  // Stylized seated monkey holding bottle
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 14), bronzeMat);
  body.scale.set(0.9, 1.3, 0.85);
  body.position.set(0, 2.55, 0);
  body.castShadow = true;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), bronzeMat);
  head.position.set(0, 3.45, 0.14);
  g.add(head);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bronzeMat);
    ear.position.set(sx * 0.36, 3.52, 0.08);
    g.add(ear);
  }
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.55, 10), bronzeMat);
  bottle.position.set(0.36, 2.8, 0.42);
  bottle.rotation.z = -0.35;
  g.add(bottle);

  return g;
}

/**
 * 8. Port de Badalona: Far de Capitania
 */
function createPortCapitania(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 });
  const lightMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#facc15', emissiveIntensity: 1.4 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 10, 20), whiteMat);
  base.position.y = 5;
  base.castShadow = true;
  g.add(base);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.6, 2.4, 20), redMat);
  band.position.y = 11.2;
  g.add(band);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 2.2, 16), lightMat);
  lantern.position.y = 13.5;
  g.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.8, 16), redMat);
  cap.position.y = 15.5;
  g.add(cap);

  return g;
}

export const BADALONA_MODEL_SPECS: LandmarkModelSpec[] = [
  {
    id: 'ajuntament_badalona',
    name: 'Ajuntament de Badalona',
    city: 'Badalona',
    location: 'Plaça de la Vila',
    description:
      'Casa de la Vila (1859–1877, Francesc de Paula del Villar). Estilo Rundbogenstil en piedra ocre con pilastras almohadilladas, arcos de mig punt, balcones, reloj de 83,5 cm, banderas y remunta moderna (2003).',
    cameraDist: 42,
    cameraHeight: 16,
    build: createAjuntamentBadalona,
    placement: { cx: 1, cz: -1, x: 1147.1, z: -625.8, rotY: -2.532, suppressRadius: 13.0 },
  },
  {
    id: 'estacio_renfe_badalona',
    name: 'Estació de Badalona (Renfe R1)',
    city: 'Badalona',
    location: 'Plaça Roca i Pi / Passeig Marítim',
    description:
      'Estación histórica (1848 / ecléctica s. XIX). Tipología estación-vivienda en estuco crema, tejado de teja a cuatro aguas, marquesina con franja roja Rodalies R1 y reloj de estación.',
    cameraDist: 44,
    cameraHeight: 15,
    build: createEstacioRenfeBadalona,
    placement: { cx: 1, cz: 0, x: 1090.0, z: -120.0, rotY: -0.78 },
  },
  {
    id: 'conservatori_badalona',
    name: 'Conservatori de Música',
    city: 'Badalona',
    location: 'Pare Claret, 2 / Francesc Layret',
    description:
      'Antigua Escola d’Arts i Oficis (1927, Adolf Ruiz i Casamitjana). Fachada novecentista con esgrafiados crema, zócalo de piedra, lucernario acristalado central y torre en esquina.',
    cameraDist: 48,
    cameraHeight: 20,
    build: createConservatoriBadalona,
    placement: { cx: 1, cz: -1, x: 1055.0, z: -545.0, rotY: -0.78 },
  },
  {
    id: 'escola_ventos_mir',
    name: 'Grup Escolar Ventós Mir',
    city: 'Badalona',
    location: 'Passatge de Ventós Mir (BCIL)',
    description:
      'Edificio escolar novecentista (1924–1926, Adolf Ruiz i Casamitjana). Dos alas simétricas con pabellón central saliente, contraventanas verdes, arcos y tejado de teja cerámica.',
    cameraDist: 52,
    cameraHeight: 18,
    build: createEscolaVentosMir,
    placement: { cx: 1, cz: -1, x: 1020.0, z: -480.0, rotY: 0.72 },
  },
  {
    id: 'santa_maria_badalona',
    name: 'Església de Santa Maria',
    city: 'Badalona',
    location: 'Dalt la Vila',
    description:
      'Iglesia histórica en lo alto de Dalt la Vila: sillares de piedra, contrafuertes, rosetón, tejado de teja cerámica y campanario cuadrado.',
    cameraDist: 52,
    cameraHeight: 22,
    build: createSantaMariaChurch,
    placement: { cx: 1, cz: -1, x: 1184.1, z: -880.1, rotY: 2.332, suppressRadius: 14.5 },
  },
  {
    id: 'palau_olimpic',
    name: 'Palau Municipal d’Esports',
    city: 'Badalona',
    location: 'Gorg · C-31',
    description:
      'Palau Olímpic (1991, Bonell & Rius): cuenco ovalado blanco con 28 costillas verticales de hormigón, planta baja acristalada y anillo azul olímpico superior.',
    cameraDist: 148,
    cameraHeight: 54,
    build: createPalauOlimpic,
    placement: { cx: -1, cz: 0, x: -129.4, z: 191.9, rotY: 0, suppressRadius: 66.0 },
  },
  {
    id: 'anis_del_mono',
    name: 'Estàtua del Mico (Anís del Mono)',
    city: 'Badalona',
    location: 'Entrada Pont del Petroli',
    description:
      'Escultura en bronce sobre pedestal escalonado de piedra sosteniendo la botella clásica de Anís del Mono.',
    cameraDist: 8,
    cameraHeight: 3.8,
    build: createAnisDelMonoMonument,
    placement: { cx: 1, cz: 0, x: 1013.9, z: 336.2, rotY: 0 },
  },
  {
    id: 'port_capitania',
    name: 'Far de Capitania',
    city: 'Badalona',
    location: 'Port de Badalona',
    description:
      'Torre faro cilíndrica blanca con franja y cúpula rojas y linterna amarilla iluminada.',
    cameraDist: 30,
    cameraHeight: 14,
    build: createPortCapitania,
    placement: { cx: 0, cz: 1, x: 661.7, z: 1116.5, rotY: 0 },
  },
];
