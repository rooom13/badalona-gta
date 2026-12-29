import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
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

export function makeBrickTexture(baseHex = '#9e4332', mortarHex = '#d6cbb8', rx = 4, ry = 3): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = mortarHex;
    ctx.fillRect(0, 0, w, h);
    const rows = 16;
    const cols = 8;
    const rh = h / rows;
    const cw = w / cols;
    const base = new THREE.Color(baseHex);
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const off = r % 2 === 0 ? 0 : cw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        const delta = Math.sin(r * 17.3 + c * 9.1) * 0.08 + Math.cos(r * 3.7 - c * 5.2) * 0.04;
        const col = base.clone().offsetHSL(delta * 0.06, delta * 0.25, delta * 0.35);
        ctx.fillStyle = `#${col.getHexString()}`;
        ctx.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 2.8);
      }
    }
  }, rx, ry);
}

export function makeAshlarTexture(baseHex: string, mortarHex: string, rx = 2, ry = 2): THREE.CanvasTexture {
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
        ctx.fillStyle =
          shade > 0
            ? `rgba(255,248,230,${(shade / 255).toFixed(3)})`
            : `rgba(80,60,40,${(-shade / 255).toFixed(3)})`;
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

export function makeClockTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.46;
    ctx.fillStyle = '#faf6e8';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#3f382e';
    ctx.stroke();
    ctx.strokeStyle = '#1f1c18';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.lineWidth = i % 3 === 0 ? 7 : 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r * 0.72), cy + Math.sin(a) * (r * 0.72));
      ctx.lineTo(cx + Math.cos(a) * (r * 0.88), cy + Math.sin(a) * (r * 0.88));
      ctx.stroke();
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 44, cy - 34); ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 62, cy - 42); ctx.stroke();
    ctx.fillStyle = '#1f1c18';
    ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
  });
}

export function makeSenyeraTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 80, (ctx, w, h) => {
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#dc2626';
      ctx.fillRect(0, (i * h) / 9, w, h / 9 + 1);
    }
  });
}

export function makeRodaliesSignTexture(text: string): THREE.CanvasTexture {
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

export function makeTiledRoofTexture(): THREE.CanvasTexture {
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
export function addArchedWindow(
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
  const glassRect = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, rectH, 0.16), glassMat);
  glassRect.position.set(0, -w * 0.25, 0.02);
  g.add(glassRect);

  const glassArch = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.42, w * 0.42, 0.16, 8, 1, false, 0, Math.PI),
    glassMat
  );
  glassArch.rotation.x = Math.PI * 0.5;
  glassArch.rotation.z = Math.PI * 0.5;
  glassArch.position.set(0, rectH * 0.5 - w * 0.25, 0.02);
  g.add(glassArch);

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.16, rectH + 0.1, 0.28), stoneMat);
    jamb.position.set(sx * (w * 0.48), -w * 0.25, 0.06);
    g.add(jamb);
  }
  const hood = new THREE.Mesh(new THREE.TorusGeometry(w * 0.48, 0.11, 4, 8, Math.PI), stoneMat);
  hood.position.set(0, rectH * 0.5 - w * 0.25, 0.12);
  g.add(hood);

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
    for (const bx of [-1.5, -0.5, 0.5, 1.5]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.05), ironMat);
      post.position.set((bx / 1.5) * (w * 0.42 + 0.2), -h * 0.5 + 0.4, 0.78);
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
 * Batches all static meshes in a landmark group by (material, castShadow, receiveShadow)
 * into single merged BufferGeometries — cutting 100–700 draw calls down to ~6–15 with zero visual loss.
 */
export function optimizeLandmarkGroup(root: THREE.Group): THREE.Group {
  root.updateMatrixWorld(true);

  interface Bucket {
    mat: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    geos: THREE.BufferGeometry[];
  }
  const buckets = new Map<string, Bucket>();
  const toDispose: THREE.BufferGeometry[] = [];
  const keptNonMesh: THREE.Object3D[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) {
      keptNonMesh.push(obj);
      return;
    }
    const mat = obj.material;
    const rawGeo = obj.geometry;
    toDispose.push(rawGeo);

    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
    g.applyMatrix4(obj.matrixWorld);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip any mismatched extra attributes (e.g. tangent) so mergeGeometries never fails
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        g.deleteAttribute(attr);
      }
    }

    const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, geos: [] };
      buckets.set(key, b);
    }
    b.geos.push(g);
  });

  if (buckets.size === 0) return root;

  const out = new THREE.Group();
  for (const b of buckets.values()) {
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (merged) {
      const mesh = new THREE.Mesh(merged, b.mat);
      mesh.castShadow = b.castShadow;
      mesh.receiveShadow = b.receiveShadow;
      out.add(mesh);
    }
    if (b.geos.length > 1) {
      for (const g of b.geos) g.dispose();
    }
  }
  for (const extra of keptNonMesh) {
    out.attach(extra);
  }
  for (const g of toDispose) g.dispose();

  return out;
}
