import * as THREE from 'three';
import type { OSMRoad } from '../../types';
import { ElevationService } from '../ElevationService';

export interface RoadSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  name: string;
  type: string;
  width: number;
  length: number;
}

export interface DynamicContainer {
  mesh: THREE.InstancedMesh;
  index: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  angX: number;
  angY: number;
  angZ: number;
  awake: boolean;
  hitCooldown: number;
}

export interface DynamicBusStop {
  frameMesh: THREE.InstancedMesh;
  glassMesh: THREE.InstancedMesh;
  totemMesh: THREE.InstancedMesh;
  index: number;
  x: number;
  y: number;
  z: number;
  baseRotY: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  angX: number;
  angY: number;
  angZ: number;
  glassBroken: boolean;
  collapsed: boolean;
  awake: boolean;
  hitCooldown: number;
}

export interface DynamicTree {
  meshes: THREE.InstancedMesh[];
  index: number;
  x: number;
  y: number;
  z: number;
  baseRotY: number;
  scale: number;
  radius: number;
  isPalm: boolean;
  shakeX: number;
  shakeZ: number;
  velX: number;
  velZ: number;
  awake: boolean;
  hitCooldown: number;
}

export interface DynamicBench {
  seats: THREE.InstancedMesh;
  backs: THREE.InstancedMesh;
  legs: THREE.InstancedMesh | null;
  index: number;
  x: number;
  y: number;
  z: number;
  baseRotY: number;
  broken: boolean;
}

export interface DynamicPole {
  meshes?: THREE.InstancedMesh[];
  index?: number;
  group?: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  baseRotY: number;
  radius: number;
  massFactor: number;
  fallDirX: number;
  fallDirZ: number;
  fallAngle: number;
  fallVel: number;
  bounces: number;
  knocked: boolean;
  awake: boolean;
}

export interface StaticParkedCar {
  meshes: THREE.InstancedMesh[];
  indices: number[];
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  vx: number;
  vy: number;
  vz: number;
  yawVel: number;
  colorHex: string;
  awake: boolean;
  hitCooldown: number;
}

export interface BuiltChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  ownTextures: THREE.Texture[];
  ownMaterials: THREE.Material[];
  drivableRoads: OSMRoad[];
  namedSegments: RoadSegment[];
  drivableSurfaces: THREE.Mesh[]; // 3D bridge decks & underground tunnel floors for multi-layer wheel raycast!
  dynamicContainers: DynamicContainer[];
  dynamicBusStops: DynamicBusStop[];
  dynamicTrees: DynamicTree[];
  dynamicBenches: DynamicBench[];
  dynamicPoles: DynamicPole[];
  staticParkedCars: StaticParkedCar[];
}

export const ROAD_WIDTHS: Record<string, number> = {
  motorway: 13.5,
  trunk: 11.5,
  primary: 10.6,
  secondary: 9.0,
  tertiary: 8.0,
  unclassified: 6.6,
  residential: 6.0,
  living_street: 5.2,
  service: 4.4,
  pedestrian: 6.2,
  footway: 3.0,
  cycleway: 2.8,
  steps: 3.0,
  motorway_link: 7.5,
  trunk_link: 7.2,
  primary_link: 7.2,
  secondary_link: 6.8,
  tertiary_link: 6.2,
};

export const DRIVABLE_TYPES = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'living_street',
  'motorway_link',
  'trunk_link',
  'primary_link',
  'secondary_link',
  'tertiary_link',
]);

export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export interface MeshBuf {
  pos: number[];
  norm: number[];
  uv: number[];
}

export function makeBuf(): MeshBuf {
  return { pos: [], norm: [], uv: [] };
}

export function pushQuad(
  buf: MeshBuf,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  x2: number, y2: number, z2: number,
  x3: number, y3: number, z3: number,
  nx: number, ny: number, nz: number,
  u0: number, v0: number, u1: number, v1: number
) {
  buf.pos.push(
    x0, y0, z0, x1, y1, z1, x2, y2, z2,
    x0, y0, z0, x2, y2, z2, x3, y3, z3
  );
  buf.norm.push(
    nx, ny, nz, nx, ny, nz, nx, ny, nz,
    nx, ny, nz, nx, ny, nz, nx, ny, nz
  );
  buf.uv.push(
    u0, v0, u1, v0, u1, v1,
    u0, v0, u1, v1, u0, v1
  );
}

export function bufToGeo(buf: MeshBuf): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  return geo;
}

export function addBoxToBuf(
  buf: MeshBuf,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number
) {
  const box = new THREE.BoxGeometry(sx, sy, sz);
  box.translate(cx, cy, cz);
  const nonIdx = box.toNonIndexed();
  const p = nonIdx.getAttribute('position');
  const n = nonIdx.getAttribute('normal');
  const u = nonIdx.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    buf.pos.push(p.getX(i), p.getY(i), p.getZ(i));
    buf.norm.push(n.getX(i), n.getY(i), n.getZ(i));
    buf.uv.push(u.getX(i), u.getY(i));
  }
  box.dispose();
  nonIdx.dispose();
}

/**
 * Recursively subdivides any large terrain-draped polygon triangle (plazas, parks, waterways)
 * whose longest edge exceeds maxEdgeLen so it hugs ICGC 2m LiDAR hills accurately everywhere
 * and NEVER bridges above the real terrain (fixing cars sinking into sloped plazas like Pompeu Fabra!).
 */
export function pushTerrainTriangle(
  buf: MeshBuf,
  x0: number, z0: number,
  x1: number, z1: number,
  x2: number, z2: number,
  lift: number,
  uvScale: number,
  elevation: ElevationService,
  maxEdgeLen = 10,
  depth = 0
) {
  const d01 = Math.hypot(x1 - x0, z1 - z0);
  const d12 = Math.hypot(x2 - x1, z2 - z1);
  const d20 = Math.hypot(x0 - x2, z0 - z2);
  const maxD = Math.max(d01, d12, d20);

  if (maxD > maxEdgeLen && depth < 5) {
    if (d01 >= d12 && d01 >= d20) {
      const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
      pushTerrainTriangle(buf, x0, z0, mx, mz, x2, z2, lift, uvScale, elevation, maxEdgeLen, depth + 1);
      pushTerrainTriangle(buf, mx, mz, x1, z1, x2, z2, lift, uvScale, elevation, maxEdgeLen, depth + 1);
    } else if (d12 >= d01 && d12 >= d20) {
      const mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5;
      pushTerrainTriangle(buf, x0, z0, x1, z1, mx, mz, lift, uvScale, elevation, maxEdgeLen, depth + 1);
      pushTerrainTriangle(buf, x0, z0, mx, mz, x2, z2, lift, uvScale, elevation, maxEdgeLen, depth + 1);
    } else {
      const mx = (x2 + x0) * 0.5, mz = (z2 + z0) * 0.5;
      pushTerrainTriangle(buf, x0, z0, x1, z1, mx, mz, lift, uvScale, elevation, maxEdgeLen, depth + 1);
      pushTerrainTriangle(buf, mx, mz, x1, z1, x2, z2, lift, uvScale, elevation, maxEdgeLen, depth + 1);
    }
    return;
  }

  const y0 = elevation.getHeight(x0, z0) + lift;
  const y1 = elevation.getHeight(x1, z1) + lift;
  const y2 = elevation.getHeight(x2, z2) + lift;
  const crossY = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0);
  if (crossY >= 0) {
    buf.pos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
    buf.uv.push(x0 * uvScale, z0 * uvScale, x1 * uvScale, z1 * uvScale, x2 * uvScale, z2 * uvScale);
  } else {
    buf.pos.push(x0, y0, z0, x2, y2, z2, x1, y1, z1);
    buf.uv.push(x0 * uvScale, z0 * uvScale, x2 * uvScale, z2 * uvScale, x1 * uvScale, z1 * uvScale);
  }
  buf.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
}

export function makeSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  fgColor: string,
  accentColor: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 22, canvas.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
  ctx.fillStyle = fgColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cleanTitle = title.length > 26 ? `${title.slice(0, 25)}…` : title;
  ctx.font = 'bold 38px Inter, system-ui, sans-serif';
  ctx.fillText(cleanTitle, canvas.width * 0.5 + 8, subtitle ? 54 : 72);
  if (subtitle) {
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.globalAlpha = 0.85;
    ctx.fillText(subtitle, canvas.width * 0.5 + 8, 104);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Authentic Ajuntament de Badalona municipal street corner plaque:
 * Deep royal blue enamel (#0b3d91), crisp white double border, Badalona crest accent,
 * and bold white uppercase street name (auto-wraps onto 2 lines if long).
 */
export function makeBadalonaStreetPlaqueTexture(streetName: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d')!;

  // Deep Badalona municipal blue enamel background
  ctx.fillStyle = '#0b3d91';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top enamel sheen
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, 'rgba(255,255,255,0.12)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Crisp classic white enamel double border
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

  // Left heraldic Badalona shield badge (blue wave + Catalan yellow/red bars)
  const bx = 34, by = 52, bw = 42, bh = 54;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(bx, by, bw, bh * 0.52);
  ctx.fillStyle = '#dc2626';
  for (let s = 0; s < 4; s++) {
    ctx.fillRect(bx + 4 + s * 10, by, 5, bh * 0.52);
  }
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(bx, by + bh * 0.52, bw, bh * 0.48);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(bx, by + bh * 0.68, bw, 5);
  ctx.fillRect(bx, by + bh * 0.84, bw, 5);

  // Header label
  const textCenterX = 286;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 17px Inter, system-ui, sans-serif';
  ctx.fillText('BADALONA', textCenterX, 42);

  // Bold white uppercase street name (auto-wraps cleanly onto 2 lines if long)
  const upper = streetName.toUpperCase();
  ctx.fillStyle = '#ffffff';
  const maxW = 385;
  ctx.font = '900 34px Inter, system-ui, sans-serif';
  if (ctx.measureText(upper).width <= maxW) {
    ctx.fillText(upper, textCenterX, 104);
  } else {
    const words = upper.split(/\s+/);
    let line1 = '';
    let line2 = '';
    for (const w of words) {
      const test = line1 ? `${line1} ${w}` : w;
      if (ctx.measureText(test).width <= maxW || !line1) {
        line1 = test;
      } else {
        line2 = line2 ? `${line2} ${w}` : w;
      }
    }
    ctx.font = '900 28px Inter, system-ui, sans-serif';
    if (line2.length > 26) line2 = `${line2.slice(0, 25)}…`;
    ctx.fillText(line1, textCenterX, 86);
    ctx.fillText(line2, textCenterX, 124);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
