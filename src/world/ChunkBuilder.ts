import * as THREE from 'three';
import earcut from 'earcut';
import type { OSMRoad, WorldChunkData } from '../types';
import { ElevationService } from './ElevationService';
import { SpatialGrid } from './SpatialGrid';
import type { SharedCityMaterials } from './SharedMaterials';
import { BADALONA_PALETTES, createChunkICGCOrthophotoTexture } from './Textures';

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

export interface BuiltChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  ownTextures: THREE.Texture[];
  drivableRoads: OSMRoad[];
  namedSegments: RoadSegment[];
  drivableSurfaces: THREE.Mesh[]; // 3D bridge decks & underground tunnel floors for multi-layer wheel raycast!
  dynamicContainers: DynamicContainer[];
}

const ROAD_WIDTHS: Record<string, number> = {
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
  primary_link: 7.2,
  secondary_link: 6.8,
};

const DRIVABLE_TYPES = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'living_street',
]);

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

interface MeshBuf {
  pos: number[];
  norm: number[];
  uv: number[];
}

function makeBuf(): MeshBuf {
  return { pos: [], norm: [], uv: [] };
}

function pushQuad(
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

function bufToGeo(buf: MeshBuf): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  return geo;
}

/**
 * Recursively subdivides any large terrain-draped polygon triangle (plazas, parks, waterways)
 * whose longest edge exceeds maxEdgeLen so it hugs ICGC 2m LiDAR hills accurately everywhere
 * and NEVER bridges above the real terrain (fixing cars sinking into sloped plazas like Pompeu Fabra!).
 */
function pushTerrainTriangle(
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

function makeSignTexture(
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
function makeBadalonaStreetPlaqueTexture(streetName: string): THREE.CanvasTexture {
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

/**
 * Builds a single 1km x 1km metropolitan chunk using shared WebGL materials,
 * ICGC 2m LiDAR terrain + ICGC z=16 orthophoto, and mathematically verified outward-facing building geometry.
 */
export class ChunkBuilder {
  public static build(
    data: WorldChunkData,
    chunkSize: number,
    elevation: ElevationService,
    collider: SpatialGrid,
    mats: SharedCityMaterials
  ): BuiltChunk {
    const key = `${data.cx}_${data.cz}`;
    const group = new THREE.Group();
    const ownTextures: THREE.Texture[] = [];

    // 1. Per-chunk 1km x 1km ICGC 2m LiDAR terrain patch + z=16 ICGC Orthophoto
    // Carves real sunken trenches along underpasses (e.g. Martí Pujol / Rodalies R1) so cars & pedestrians pass UNDER the tracks!
    const { terrainMesh, orthoTex } = this.buildChunkTerrain(
      data.cx,
      data.cz,
      chunkSize,
      elevation,
      data.roads
    );
    ownTextures.push(orthoTex);
    group.add(terrainMesh);

    // 2. Parks, Plazas & Waterways (Riu Besòs / Port de Badalona)
    this.buildParksAndPlazas(data, elevation, mats, group);
    this.buildWaterways(data, elevation, mats, group);

    // 3. Solid, mathematically outward-facing 3D Buildings (with multipolygon courtyard holes!)
    this.buildBuildings(data, key, elevation, collider, mats, group);

    // 4. Streets, Sidewalks, Curbs, Crosswalks, Bollards, Drivable 3D Bridges & Underground Tunnels
    const { drivableRoads, namedSegments, drivableSurfaces, dynamicContainers } = this.buildRoads(
      data,
      elevation,
      mats,
      group
    );

    // 5. Rodalies R1 & Trambesòs Railways
    this.buildRailways(data, elevation, mats, group);

    // 6. Piers (Pont del Petroli)
    this.buildPiers(data, elevation, mats, group);

    // 7. Trees (Coastal Palms + Urban Shade Trees)
    this.buildTrees(data, elevation, mats, group);

    // 8. Street Furniture (Traffic Lights, Bus Stops, Pharmacy Crosses, Street & Shop Signs)
    this.buildFurniture(data, drivableRoads, elevation, mats, group, ownTextures);

    return {
      key,
      cx: data.cx,
      cz: data.cz,
      group,
      ownTextures,
      drivableRoads,
      namedSegments,
      drivableSurfaces,
      dynamicContainers,
    };
  }

  private static buildChunkTerrain(
    cx: number,
    cz: number,
    chunkSize: number,
    elevation: ElevationService,
    roads: OSMRoad[]
  ) {
    const minX = cx * chunkSize;
    const maxX = minX + chunkSize;
    const minZ = cz * chunkSize;
    const maxZ = minZ + chunkSize;
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;

    // Precompute underpass corridors in this chunk so the terrain mesh carves open sunken ramps under railways!
    interface TunnelCarveSeg {
      ax: number;
      az: number;
      bx: number;
      bz: number;
      uStart: number;
      uEnd: number;
      halfW: number;
    }
    const carveSegs: TunnelCarveSeg[] = [];
    for (const r of roads) {
      if (r.tu !== 1 || r.p.length < 2) continue;
      let totalLen = 0;
      for (let i = 0; i < r.p.length - 1; i++) {
        totalLen += Math.hypot(r.p[i + 1][0] - r.p[i][0], r.p[i + 1][1] - r.p[i][1]);
      }
      if (totalLen < 6) continue;
      const halfW = DRIVABLE_TYPES.has(r.t) ? 5.0 : 3.2;
      let acc = 0;
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i];
        const [bx, bz] = r.p[i + 1];
        const segLen = Math.hypot(bx - ax, bz - az);
        if (segLen < 0.2) continue;
        carveSegs.push({
          ax,
          az,
          bx,
          bz,
          uStart: acc / totalLen,
          uEnd: (acc + segLen) / totalLen,
          halfW,
        });
        acc += segLen;
      }
    }

    // High-resolution 96x96 (~10.4m vertex spacing) terrain patch to capture sharp ravines, hills & Besòs banks!
    const segs = 96;
    const geo = new THREE.PlaneGeometry(chunkSize, chunkSize, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + midX;
      const wz = pos.getZ(i) + midZ;
      let h = elevation.getHeight(wx, wz);
      if (h <= 0.08) {
        pos.setY(i, -0.9);
        continue;
      }
      if (carveSegs.length > 0) {
        let maxCarve = 0;
        for (let c = 0; c < carveSegs.length; c++) {
          const s = carveSegs[c];
          const minSx = (s.ax < s.bx ? s.ax : s.bx) - 18;
          const maxSx = (s.ax > s.bx ? s.ax : s.bx) + 18;
          if (wx < minSx || wx > maxSx) continue;
          const minSz = (s.az < s.bz ? s.az : s.bz) - 18;
          const maxSz = (s.az > s.bz ? s.az : s.bz) + 18;
          if (wz < minSz || wz > maxSz) continue;

          const abx = s.bx - s.ax, abz = s.bz - s.az;
          const lenSq = abx * abx + abz * abz;
          let t = lenSq > 1e-4 ? ((wx - s.ax) * abx + (wz - s.az) * abz) / lenSq : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dist = Math.hypot(wx - (s.ax + t * abx), wz - (s.az + t * abz));
          const outerR = s.halfW + 11.5;
          if (dist < outerR) {
            const u = s.uStart + t * (s.uEnd - s.uStart);
            const depth = 4.6 * Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
            const latFalloff = dist <= s.halfW + 2.5 ? 1.0 : Math.max(0, 1 - (dist - (s.halfW + 2.5)) / 9.0);
            const carve = depth * latFalloff;
            if (carve > maxCarve) maxCarve = carve;
          }
        }
        h -= maxCarve;
      }
      pos.setY(i, h);
    }
    geo.computeVertexNormals();

    const nw = elevation.xzToLatLon(minX, minZ);
    const se = elevation.xzToLatLon(maxX, maxZ);
    const orthoTex = createChunkICGCOrthophotoTexture(se.lat, nw.lat, nw.lon, se.lon);

    const mat = new THREE.MeshStandardMaterial({
      map: orthoTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(geo, mat);
    terrainMesh.position.set(midX, 0, midZ);
    terrainMesh.receiveShadow = true;
    return { terrainMesh, orthoTex };
  }

  private static buildParksAndPlazas(
    data: WorldChunkData,
    elevation: ElevationService,
    mats: SharedCityMaterials,
    group: THREE.Group
  ) {
    if (data.parks.length > 0) {
      const parkBuf = makeBuf();
      for (const park of data.parks) {
        const pts = park.p;
        if (pts.length < 3) continue;
        const flat: number[] = [];
        for (const [x, z] of pts) flat.push(x, z);
        const indices = earcut(flat);
        for (let i = 0; i < indices.length; i += 3) {
          const [x0, z0] = pts[indices[i]];
          const [x1, z1] = pts[indices[i + 1]];
          const [x2, z2] = pts[indices[i + 2]];
          pushTerrainTriangle(parkBuf, x0, z0, x1, z1, x2, z2, 0.16, 0.05, elevation, 14);
        }
      }
      if (parkBuf.pos.length > 0) {
        const m = new THREE.Mesh(bufToGeo(parkBuf), mats.park);
        m.receiveShadow = true;
        group.add(m);
      }
    }

    if (data.plazas.length > 0) {
      const plazaBuf = makeBuf();
      for (const plaza of data.plazas) {
        const pts = plaza.p;
        if (pts.length < 3) continue;
        const flat: number[] = [];
        for (const [x, z] of pts) flat.push(x, z);
        const indices = earcut(flat);
        for (let i = 0; i < indices.length; i += 3) {
          const [x0, z0] = pts[indices[i]];
          const [x1, z1] = pts[indices[i + 1]];
          const [x2, z2] = pts[indices[i + 2]];
          pushTerrainTriangle(plazaBuf, x0, z0, x1, z1, x2, z2, 0.38, 0.22, elevation, 9);
        }
      }
      if (plazaBuf.pos.length > 0) {
        const m = new THREE.Mesh(bufToGeo(plazaBuf), mats.plaza);
        m.receiveShadow = true;
        group.add(m);
      }
    }
  }

  private static buildWaterways(
    data: WorldChunkData,
    elevation: ElevationService,
    mats: SharedCityMaterials,
    group: THREE.Group
  ) {
    if (data.waterways.length === 0) return;
    const waterBuf = makeBuf();
    for (const ww of data.waterways) {
      // Only render true open water bodies & wide rivers (skip narrow underground urban rieres!)
      if (ww.a === 0 && (ww.w || 10) < 20) continue;
      if (ww.a === 1 && ww.p.length >= 3) {
        const flat: number[] = [];
        for (const [x, z] of ww.p) flat.push(x, z);
        const indices = earcut(flat);
        for (let i = 0; i < indices.length; i += 3) {
          const [x0, z0] = ww.p[indices[i]];
          const [x1, z1] = ww.p[indices[i + 1]];
          const [x2, z2] = ww.p[indices[i + 2]];
          pushTerrainTriangle(waterBuf, x0, z0, x1, z1, x2, z2, 0.12, 0.05, elevation, 16);
        }
      } else if (ww.a === 0 && ww.p.length >= 2) {
        const halfW = (ww.w || 24) * 0.5;
        for (let i = 0; i < ww.p.length - 1; i++) {
          const [ax, az] = ww.p[i];
          const [bx, bz] = ww.p[i + 1];
          const dx = bx - ax;
          const dz = bz - az;
          const len = Math.hypot(dx, dz);
          if (len < 0.5) continue;
          const px = (-dz / len) * halfW;
          const pz = (dx / len) * halfW;
          const y0 = elevation.getHeight(ax, az) + 0.12;
          const y1 = elevation.getHeight(bx, bz) + 0.12;
          pushQuad(
            waterBuf,
            ax - px, y0, az - pz,
            ax + px, y0, az + pz,
            bx + px, y1, bz + pz,
            bx - px, y1, bz - pz,
            0, 1, 0,
            0, 0, 1, 1
          );
        }
      }
    }
    if (waterBuf.pos.length > 0) {
      const m = new THREE.Mesh(bufToGeo(waterBuf), mats.river);
      group.add(m);
    }
  }

  /**
   * Selects authentic metropolitan neighborhood facade palette based on real lat/lon zone
   * (Agent 2 specification across Badalona, Santa Coloma, Sant Adrià, and Montgat).
   */
  private static pickNeighborhoodPalette(
    cx: number,
    cz: number,
    height: number,
    elevation: ElevationService,
    btype?: string
  ): number {
    // 0: obra_vista_roja, 1: obra_vista_ocre, 2: finca_regia_crema, 3: finca_regia_salmon,
    // 4: casa_cos_blanca, 5: bloque_arenisca, 6: maritim_moderno, 7: industrial_badalona
    if (btype === 'industrial' || btype === 'warehouse') return 7;
    if (btype === 'church' || btype === 'public') return 2;

    const { lat, lon } = elevation.xzToLatLon(cx, cz);
    const h = hashString(`${Math.round(cx / 6)},${Math.round(cz / 6)}`);

    // Low 1-3 story houses anywhere (Dalt la Vila, Montgat, Serra de Marina)
    if (height <= 8.5) {
      const choices = [4, 2, 3, 5];
      return choices[h % choices.length];
    }
    // Zone 7: Montgat Coast
    if (lat >= 41.460 && lon >= 2.264) {
      const choices = [4, 2, 3, 6];
      return choices[h % choices.length];
    }
    // Zone 3: Gorg / Port de Badalona modern coastal towers
    if (lat >= 41.434 && lat <= 41.446 && lon >= 2.231 && lon <= 2.252 && height >= 14) {
      const choices = [6, 6, 4, 1, 2];
      return choices[h % choices.length];
    }
    // Zone 2: Badalona Centre / Rambla / Casagemes finca regia
    if (lat >= 41.442 && lat <= 41.458 && lon >= 2.244 && lon <= 2.263) {
      const choices = [2, 3, 5, 0, 1, 4];
      return choices[h % choices.length];
    }
    // Zone 6: Sant Adrià / Tres Xemeneies industrial-coastal corridor
    if (lat <= 41.438 && lon >= 2.215 && lon <= 2.242) {
      const choices = [7, 6, 5, 0, 1];
      return choices[h % choices.length];
    }
    // Zone 4 & 5: Llefià / Sant Roc / Artigues / Santa Coloma de Gramenet dense obra vista!
    const choices = [0, 0, 1, 1, 3, 5, 2];
    return choices[h % choices.length];
  }

  /**
   * Extrudes a ring's walls with mathematically verified outward-facing triangle winding!
   * - For outer building rings: outward = true -> flip = signedArea < 0, normal = (-dz/len, 0, dx/len)
   * - For inner courtyard hole rings: outward = false -> flip = signedArea > 0, normal points into courtyard!
   */
  private static extrudeRingWalls(
    pts: [number, number][],
    outward: boolean,
    baseY: number,
    groundTopY: number,
    topY: number,
    parapetH: number,
    hasGroundBand: boolean,
    groundBuf: MeshBuf,
    upperBuf: MeshBuf,
    parapetBuf: MeshBuf
  ) {
    let signedArea = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[(i + 1) % pts.length];
      signedArea += (x1 - x0) * (z1 + z0);
    }

    // Bug #1 EXACT MATHEMATICAL FIX:
    // pushQuad(P0, P1, P2, P3) has face normal (P1-P0)x(P2-P0) = (-dz*H, 0, +dx*H).
    // For signedArea > 0 (CW in XZ-down), (-dz, +dx) points strictly OUTWARD!
    // So outer rings want signedArea > 0 (flip when signedArea < 0);
    // inner courtyard holes want signedArea < 0 (flip when signedArea > 0).
    const flip = outward ? signedArea < 0 : signedArea > 0;
    const upperHeight = topY - groundTopY;
    const vRepeatUpper = Math.max(0.25, upperHeight / 12.0);

    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const c = pts[(i + 1) % pts.length];
      const [x0, z0] = flip ? c : a;
      const [x1, z1] = flip ? a : c;

      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      // Bug #3 FIX: never skip 15cm Catastro step-in edges!
      if (len < 1e-4) continue;

      const nx = -dz / len;
      const nz = dx / len;

      if (hasGroundBand) {
        const uRepG = len / 21.0;
        pushQuad(
          groundBuf,
          x0, baseY, z0,
          x1, baseY, z1,
          x1, groundTopY, z1,
          x0, groundTopY, z0,
          nx, 0, nz,
          0, 0, uRepG, 1
        );
      }

      if (upperHeight > 0.2) {
        const uRepU = len / 12.0;
        pushQuad(
          upperBuf,
          x0, groundTopY, z0,
          x1, groundTopY, z1,
          x1, topY, z1,
          x0, topY, z0,
          nx, 0, nz,
          0, 0, uRepU, vRepeatUpper
        );
      }

      pushQuad(
        parapetBuf,
        x0, topY, z0,
        x1, topY, z1,
        x1, topY + parapetH, z1,
        x0, topY + parapetH, z0,
        nx, 0, nz,
        0, 0, len * 0.25, 0.25
      );
    }
  }

  private static buildBuildings(
    data: WorldChunkData,
    chunkKey: string,
    elevation: ElevationService,
    collider: SpatialGrid,
    mats: SharedCityMaterials,
    group: THREE.Group
  ) {
    if (data.buildings.length === 0) return;
    const paletteCount = BADALONA_PALETTES.length;
    const upperBufs: MeshBuf[] = Array.from({ length: paletteCount }, () => makeBuf());
    const groundBuf = makeBuf();
    const roofBuf = makeBuf();
    const parapetBuf = makeBuf();

    for (const b of data.buildings) {
      const pts = b.p;
      if (pts.length < 3) continue;

      if (!b.mh) {
        collider.addBuilding(pts, chunkKey);
      }

      let sumX = 0, sumZ = 0, minG = Infinity, maxG = -Infinity;
      for (const [x, z] of pts) {
        sumX += x;
        sumZ += z;
        const g = elevation.getHeight(x, z);
        if (g < minG) minG = g;
        if (g > maxG) maxG = g;
      }
      const cx = sumX / pts.length;
      const cz = sumZ / pts.length;

      const minH = b.mh || 0;
      // Deep foundation (-5.0m) ensures buildings on steep Dalt la Vila, Llefià & Santa Coloma hills never float!
      const baseY = minH > 0 ? maxG + minH : minG - 5.0;
      const topY = maxG + b.h;
      if (topY <= baseY + 0.35) continue;

      const palIdx = this.pickNeighborhoodPalette(cx, cz, b.h, elevation, b.t);
      const ub = upperBufs[palIdx];
      const hasGroundBand =
        minH === 0 && b.h >= 6.4 && b.t !== 'industrial' && b.t !== 'warehouse';
      const groundTopY = hasGroundBand ? maxG + 3.6 : baseY;
      const parapetH = b.h >= 7.0 ? 0.85 : 0.45;

      // Extrude outer walls (outward-facing!)
      this.extrudeRingWalls(
        pts,
        true,
        baseY,
        groundTopY,
        topY,
        parapetH,
        hasGroundBand,
        groundBuf,
        ub,
        parapetBuf
      );

      // Bug #4 FIX: Extrude inner courtyard hole walls (facing into the courtyard!)
      const allPts: [number, number][] = pts.slice();
      const holeIndices: number[] = [];
      if (b.holes && b.holes.length > 0) {
        for (const hole of b.holes) {
          if (hole.length < 3) continue;
          holeIndices.push(allPts.length);
          for (const hp of hole) allPts.push(hp);
          this.extrudeRingWalls(
            hole,
            false,
            baseY,
            groundTopY,
            topY,
            parapetH,
            false,
            groundBuf,
            ub,
            parapetBuf
          );
        }
      }

      // Triangulate roof (with courtyard holes!) via earcut
      const flatCoords: number[] = [];
      for (const [x, z] of allPts) flatCoords.push(x, z);
      const indices = earcut(flatCoords, holeIndices.length > 0 ? holeIndices : undefined);

      for (let i = 0; i < indices.length; i += 3) {
        const [x0, z0] = allPts[indices[i]];
        const [x1, z1] = allPts[indices[i + 1]];
        const [x2, z2] = allPts[indices[i + 2]];

        const crossY = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0);
        if (crossY >= 0) {
          roofBuf.pos.push(x0, topY + 0.05, z0, x1, topY + 0.05, z1, x2, topY + 0.05, z2);
          roofBuf.uv.push(x0 * 0.09, z0 * 0.09, x1 * 0.09, z1 * 0.09, x2 * 0.09, z2 * 0.09);
        } else {
          roofBuf.pos.push(x0, topY + 0.05, z0, x2, topY + 0.05, z2, x1, topY + 0.05, z1);
          roofBuf.uv.push(x0 * 0.09, z0 * 0.09, x2 * 0.09, z2 * 0.09, x1 * 0.09, z1 * 0.09);
        }
        roofBuf.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);

        // Bug #2 FIX: Underside bottom cap for elevated building:parts (mh > 0) so no hole from below!
        if (minH > 0) {
          if (crossY <= 0) {
            roofBuf.pos.push(x0, baseY, z0, x1, baseY, z1, x2, baseY, z2);
          } else {
            roofBuf.pos.push(x0, baseY, z0, x2, baseY, z2, x1, baseY, z1);
          }
          roofBuf.norm.push(0, -1, 0, 0, -1, 0, 0, -1, 0);
          roofBuf.uv.push(0, 0, 1, 0, 1, 1);
        }
      }
    }

    if (groundBuf.pos.length > 0) {
      const m = new THREE.Mesh(bufToGeo(groundBuf), mats.groundFloor);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
    for (let p = 0; p < paletteCount; p++) {
      if (upperBufs[p].pos.length === 0) continue;
      const m = new THREE.Mesh(bufToGeo(upperBufs[p]), mats.facades[p]);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
    if (parapetBuf.pos.length > 0) {
      const m = new THREE.Mesh(bufToGeo(parapetBuf), mats.parapet);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
    if (roofBuf.pos.length > 0) {
      const m = new THREE.Mesh(bufToGeo(roofBuf), mats.roof);
      m.receiveShadow = true;
      group.add(m);
    }
  }

  private static buildRoads(
    data: WorldChunkData,
    elevation: ElevationService,
    mats: SharedCityMaterials,
    group: THREE.Group
  ) {
    const asphaltBuf = makeBuf();
    const asphaltOneWayBuf = makeBuf();
    const asphaltMultiBuf = makeBuf();
    const panotBuf = makeBuf();
    const sauloBuf = makeBuf();
    const cobbleBuf = makeBuf();
    const concreteBuf = makeBuf();
    const cycleBuf = makeBuf();
    const woodBuf = makeBuf();
    const sidewalkBuf = makeBuf();
    const curbBuf = makeBuf();
    const crosswalkBuf = makeBuf();
    const structureBuf = makeBuf();
    const bridgeDeckBuf = makeBuf(); // Dedicated raycastable drivable bridge decks
    const tunnelFloorBuf = makeBuf(); // Dedicated raycastable underground tunnel floors
    const tunnelLightBuf = makeBuf(); // Glowing 24/7 underground tunnel ceiling LEDs

    const drivableRoads: OSMRoad[] = [];
    const namedSegments: RoadSegment[] = [];
    const drivableSurfaces: THREE.Mesh[] = [];
    const dynamicContainers: DynamicContainer[] = [];
    const pillarPositions: { x: number; y: number; z: number; h: number }[] = [];
    const bollardPositions: [number, number, number][] = [];
    const benchTransforms: [number, number, number, number][] = [];
    const trashBinPositions: [number, number, number][] = [];
    const containerBays: [number, number, number, number][] = [];
    const parkedCars: [number, number, number, number][] = []; // x, y, z, heading
    const gantryPositions: [number, number, number, number, number][] = []; // x, y, z, heading, width

    // Pre-index all car-road & cycleway segments into a fast spatial hash so raised sidewalks
    // NEVER overlap parallel carriageways, bike lanes, or perpendicular intersections!
    interface SegBox {
      roadIdx: number;
      ax: number; az: number; bx: number; bz: number;
      halfW: number;
    }
    const segBuckets = new Map<string, SegBox[]>();
    const cellSz = 24;
    const roadWidthsComputed: number[] = new Array(data.roads.length).fill(0);

    for (let rIdx = 0; rIdx < data.roads.length; rIdx++) {
      const road = data.roads[rIdx];
      let w = ROAD_WIDTHS[road.t];
      if (!w || road.p.length < 2 || road.tu === 1) continue;
      const isCar = DRIVABLE_TYPES.has(road.t);
      if (road.l && road.l >= 1 && isCar) {
        w = Math.min(13.5, Math.max(4.4, road.l * 3.25));
      } else if (road.o === 1 && (road.t === 'residential' || road.t === 'unclassified')) {
        w = 4.6;
      }
      roadWidthsComputed[rIdx] = w;
      if (!isCar && road.t !== 'cycleway') continue;

      const hw = w * 0.5;
      for (let i = 0; i < road.p.length - 1; i++) {
        const [ax, az] = road.p[i];
        const [bx, bz] = road.p[i + 1];
        const sb: SegBox = { roadIdx: rIdx, ax, az, bx, bz, halfW: hw };
        const x0 = Math.floor((Math.min(ax, bx) - hw - 3) / cellSz);
        const x1 = Math.floor((Math.max(ax, bx) + hw + 3) / cellSz);
        const z0 = Math.floor((Math.min(az, bz) - hw - 3) / cellSz);
        const z1 = Math.floor((Math.max(az, bz) + hw + 3) / cellSz);
        for (let gx = x0; gx <= x1; gx++) {
          for (let gz = z0; gz <= z1; gz++) {
            const k = `${gx},${gz}`;
            let arr = segBuckets.get(k);
            if (!arr) { arr = []; segBuckets.set(k, arr); }
            arr.push(sb);
          }
        }
      }
    }

    const overlapsOtherRoad = (x: number, z: number, ownRoadIdx: number, margin: number): boolean => {
      const gx = Math.floor(x / cellSz);
      const gz = Math.floor(z / cellSz);
      const arr = segBuckets.get(`${gx},${gz}`);
      if (!arr) return false;
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        if (s.roadIdx === ownRoadIdx) continue;
        const abx = s.bx - s.ax, abz = s.bz - s.az;
        const lenSq = abx * abx + abz * abz;
        let t = 0;
        if (lenSq > 1e-4) {
          t = ((x - s.ax) * abx + (z - s.az) * abz) / lenSq;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
        }
        const d = Math.hypot(x - (s.ax + t * abx), z - (s.az + t * abz));
        if (d < s.halfW + margin) return true;
      }
      return false;
    };

    for (let rIdx = 0; rIdx < data.roads.length; rIdx++) {
      const road = data.roads[rIdx];
      const width = roadWidthsComputed[rIdx];
      if (!width || road.p.length < 2) continue;

      const isCarRoad = DRIVABLE_TYPES.has(road.t);
      const isBridge = road.br === 1;
      const isTunnel = road.tu === 1;
      const layer = road.ly || 0;
      const isPedestrian =
        road.t === 'pedestrian' || road.t === 'footway' || road.t === 'steps';
      const isCycleway = road.t === 'cycleway';

      // True UNDERGROUND drivable & walkable underpasses (e.g. Martí Pujol under Rodalies R1 tracks!)
      // Terrain is carved open along the corridor; retaining walls & ceiling stay STRICTLY below surface level!
      if (isTunnel) {
        if ((isCarRoad || isPedestrian || isCycleway) && road.p.length >= 2) {
          let totalLen = 0;
          for (let i = 0; i < road.p.length - 1; i++) {
            totalLen += Math.hypot(road.p[i + 1][0] - road.p[i][0], road.p[i + 1][1] - road.p[i][1]);
          }
          if (totalLen >= 6) {
            const halfW = width * 0.5;
            const tunH = 3.6;
            const floorBuf = isCarRoad ? tunnelFloorBuf : isCycleway ? cycleBuf : panotBuf;
            let acc = 0;
            for (let i = 0; i < road.p.length - 1; i++) {
              const [ax, az] = road.p[i];
              const [bx, bz] = road.p[i + 1];
              const dx = bx - ax, dz = bz - az;
              const segLen = Math.hypot(dx, dz);
              if (segLen < 0.2) continue;
              const nxU = -dz / segLen, nzU = dx / segLen;
              const px = nxU * halfW, pz = nzU * halfW;
              const steps = Math.max(2, Math.ceil(segLen / 4));
              for (let s = 0; s < steps; s++) {
                const t0 = s / steps, t1 = (s + 1) / steps;
                const u0 = (acc + segLen * t0) / totalLen;
                const u1 = (acc + segLen * t1) / totalLen;
                // Smooth underground dip: 0m at portals -> -4.2m underground right under the railway tracks!
                const dip0 = -4.2 * Math.sin(Math.min(1, Math.max(0, u0)) * Math.PI);
                const dip1 = -4.2 * Math.sin(Math.min(1, Math.max(0, u1)) * Math.PI);
                const x0 = ax + dx * t0, z0 = az + dz * t0;
                const x1 = ax + dx * t1, z1 = az + dz * t1;
                const surf0 = elevation.getHeight(x0, z0) + 0.46;
                const surf1 = elevation.getHeight(x1, z1) + 0.46;
                const y0 = surf0 + dip0;
                const y1 = surf1 + dip1;
                const l0x = x0 + px, l0z = z0 + pz, r0x = x0 - px, r0z = z0 - pz;
                const l1x = x1 + px, l1z = z1 + pz, r1x = x1 - px, r1z = z1 - pz;

                // Drivable/walkable sunken floor (+Y upward)
                pushQuad(floorBuf, r0x, y0, r0z, l0x, y0, l0z, l1x, y1, l1z, r1x, y1, r1z, 0, 1, 0, 0, u0 * 4, 1, u1 * 4);

                // Retaining walls strictly capped AT OR BELOW surface height (NEVER poking out as grey walls!)
                if (dip0 < -0.25 || dip1 < -0.25) {
                  const top0 = Math.min(y0 + tunH, surf0 - 0.05);
                  const top1 = Math.min(y1 + tunH, surf1 - 0.05);
                  if (top0 > y0 + 0.15 && top1 > y1 + 0.15) {
                    pushQuad(structureBuf, l1x, y1, l1z, l0x, y0, l0z, l0x, top0, l0z, l1x, top1, l1z, -nxU, 0, -nzU, 0, 0, 1, 1);
                    pushQuad(structureBuf, r0x, y0, r0z, r1x, y1, r1z, r1x, top1, r1z, r0x, top0, r0z, nxU, 0, nzU, 0, 0, 1, 1);
                  }
                }

                // Concrete underpass ceiling + LED lighting strip ONLY deep under the tracks (strictly below surface!)
                if (dip0 < -2.4 && dip1 < -2.4) {
                  const ceil0 = Math.min(y0 + tunH, surf0 - 0.08);
                  const ceil1 = Math.min(y1 + tunH, surf1 - 0.08);
                  pushQuad(structureBuf, r0x, ceil0, r0z, l0x, ceil0, l0z, l1x, ceil1, l1z, r1x, ceil1, r1z, 0, -1, 0, 0, 0, 1, 1);
                  // Glowing LED strip along underground ceiling
                  pushQuad(
                    tunnelLightBuf,
                    x0 - nxU * 0.35, ceil0 - 0.08, z0 - nzU * 0.35,
                    x0 + nxU * 0.35, ceil0 - 0.08, z0 + nzU * 0.35,
                    x1 + nxU * 0.35, ceil1 - 0.08, z1 + nzU * 0.35,
                    x1 - nxU * 0.35, ceil1 - 0.08, z1 - nzU * 0.35,
                    0, -1, 0, 0, 0, 1, 1
                  );
                }
              }
              acc += segLen;
            }
          }
        }
        continue;
      }

      if (isCarRoad && !isBridge) {
        drivableRoads.push(road);
      }

      let targetBuf = asphaltBuf;
      const surf = road.s || '';
      const rName = (road.n || '').toLowerCase();
      if (surf === 'wood') targetBuf = woodBuf;
      else if (isCycleway) targetBuf = cycleBuf;
      else if (rName.includes('rambla') && isPedestrian) targetBuf = sauloBuf;
      else if (surf === 'compacted' || surf === 'gravel' || surf === 'sand') targetBuf = sauloBuf;
      else if (
        surf === 'cobblestone' ||
        rName.includes('carrer de mar') ||
        rName.includes('carrer de la costa') ||
        rName.includes('carrer de dalt') ||
        rName.includes('carrer del temple')
      ) {
        targetBuf = cobbleBuf;
      } else if (isPedestrian) {
        targetBuf = surf === 'concrete:plates' ? concreteBuf : panotBuf;
      } else if (surf === 'concrete:plates' && !isCarRoad) {
        targetBuf = concreteBuf;
      } else if (isCarRoad) {
        if (road.t === 'motorway' || road.t === 'trunk' || road.t === 'primary' || (road.l && road.l >= 3)) {
          targetBuf = asphaltMultiBuf;
        } else if (road.o === 1 && (road.t === 'residential' || road.t === 'unclassified')) {
          targetBuf = asphaltOneWayBuf;
        } else {
          targetBuf = asphaltBuf;
        }
      }

      const halfW = width * 0.5;
      const hasSidewalks =
        !isBridge &&
        (road.t === 'primary' ||
          road.t === 'secondary' ||
          road.t === 'tertiary' ||
          road.t === 'residential' ||
          road.t === 'unclassified');
      const sidewalkW = road.t === 'primary' || road.t === 'secondary' ? 2.6 : 1.9;

      const bridgeElev = isBridge ? Math.max(1, layer) * 5.2 : 0;
      // Strict non-overlapping vertical layering:
      // footway/pedestrian (0.42) < cycleway (0.45) < residential (0.48) < secondary/tertiary (0.50) < primary/motorway (0.52) < crosswalks (0.55)
      const baseLift = isBridge
        ? bridgeElev
        : road.t === 'primary' || road.t === 'motorway' || road.t === 'trunk'
          ? 0.52
          : road.t === 'secondary' || road.t === 'tertiary'
            ? 0.50
            : isCarRoad
              ? 0.48
              : isCycleway
                ? 0.45
                : 0.42;

      // Compute total road length so bridges smoothly ramp up from 0m at both ends to full viaduct height!
      let totalRoadLen = 0;
      if (isBridge) {
        for (let i = 0; i < road.p.length - 1; i++) {
          totalRoadLen += Math.hypot(road.p[i + 1][0] - road.p[i][0], road.p[i + 1][1] - road.p[i][1]);
        }
      }

      let accumLen = 0;
      for (let i = 0; i < road.p.length - 1; i++) {
        const [ax, az] = road.p[i];
        const [bx, bz] = road.p[i + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 0.2) continue;

        if (road.n) {
          namedSegments.push({ ax, az, bx, bz, name: road.n, type: road.t, width, length: segLen });
        }

        const steps = Math.max(1, Math.ceil(segLen / 7));
        const px = (-dz / segLen) * halfW;
        const pz = (dx / segLen) * halfW;
        const nxUnit = -dz / segLen;
        const nzUnit = dx / segLen;
        const segHeading = Math.atan2(-dx, -dz);

        if (isPedestrian && !isBridge && segLen > 10 && bollardPositions.length < 90) {
          const offset = halfW * 0.85;
          const bxL = ax + dx * 0.15 + nxUnit * offset;
          const bzL = az + dz * 0.15 + nzUnit * offset;
          const bxR = ax + dx * 0.15 - nxUnit * offset;
          const bzR = az + dz * 0.15 - nzUnit * offset;
          bollardPositions.push([bxL, elevation.getHeight(bxL, bzL) + baseLift, bzL]);
          bollardPositions.push([bxR, elevation.getHeight(bxR, bzR) + baseLift, bzR]);
        }

        if (
          isCarRoad &&
          !isBridge &&
          road.t !== 'motorway' &&
          road.t !== 'trunk' &&
          segLen >= 16 &&
          i === 0
        ) {
          const cwStart = 2.2 / segLen;
          const cwEnd = 5.4 / segLen;
          const cx0 = ax + dx * cwStart;
          const cz0 = az + dz * cwStart;
          const cx1 = ax + dx * cwEnd;
          const cz1 = az + dz * cwEnd;
          const cwHalf = halfW * 0.86;
          const cwy0 = elevation.getHeight(cx0, cz0) + baseLift + 0.03;
          const cwy1 = elevation.getHeight(cx1, cz1) + baseLift + 0.03;
          pushQuad(
            crosswalkBuf,
            cx0 - nxUnit * cwHalf, cwy0, cz0 - nzUnit * cwHalf,
            cx0 + nxUnit * cwHalf, cwy0, cz0 + nzUnit * cwHalf,
            cx1 + nxUnit * cwHalf, cwy1, cz1 + nzUnit * cwHalf,
            cx1 - nxUnit * cwHalf, cwy1, cz1 - nzUnit * cwHalf,
            0, 1, 0,
            0, 0, 1, 1
          );
        }

        // Raised 3D Sidewalks (+18cm ABOVE asphalt!) trimmed back from intersections so they NEVER cross roads!
        const trimDist = Math.min(segLen * 0.22, halfW + 1.4);
        const canPlaceSidewalk = hasSidewalks && segLen > trimDist * 2 + 2.5;
        const swMinT = canPlaceSidewalk ? trimDist / segLen : 1;
        const swMaxT = canPlaceSidewalk ? 1 - trimDist / segLen : 0;

        // Place authentic Catalan benches, trash bins (papeleras), and recycling containers ON the raised sidewalk!
        if (canPlaceSidewalk && segLen >= 22) {
          const midX = (ax + bx) * 0.5;
          const midZ = (az + bz) * 0.5;
          const baseM = Math.max(
            elevation.getHeight(midX, midZ),
            elevation.getHeight(midX + px, midZ + pz),
            elevation.getHeight(midX - px, midZ - pz)
          );
          const swTopY = baseM + baseLift + 0.18;

          if (benchTransforms.length < 65) {
            const side = i % 2 === 0 ? 1 : -1;
            const bDist = halfW + sidewalkW * 0.58;
            const bxPos = midX + nxUnit * bDist * side;
            const bzPos = midZ + nzUnit * bDist * side;
            if (!overlapsOtherRoad(bxPos, bzPos, rIdx, 1.4)) {
              benchTransforms.push([bxPos, swTopY, bzPos, segHeading + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5)]);
              if (trashBinPositions.length < 85) {
                const txPos = bxPos + (dx / segLen) * 2.0;
                const tzPos = bzPos + (dz / segLen) * 2.0;
                if (!overlapsOtherRoad(txPos, tzPos, rIdx, 1.2)) {
                  trashBinPositions.push([txPos, swTopY, tzPos]);
                }
              }
            }
          }
          if (segLen >= 38 && containerBays.length < 18 && i % 3 === 1) {
            const side = -1;
            const cDist = halfW + 0.85;
            const cxPos = ax + dx * 0.32 + nxUnit * cDist * side;
            const czPos = az + dz * 0.32 + nzUnit * cDist * side;
            if (!overlapsOtherRoad(cxPos, czPos, rIdx, 1.6)) {
              const cy = elevation.getHeight(cxPos, czPos) + baseLift + 0.12;
              containerBays.push([cxPos, cy, czPos, segHeading]);
            }
          }
          // Parallel-parked cars tucked along curb edge (only where clear of adjacent lanes!)
          if (width >= 6.4 && segLen >= 26 && parkedCars.length < 38) {
            const pDist = halfW - 1.15;
            const pxPos = ax + dx * 0.65 - nxUnit * pDist;
            const pzPos = az + dz * 0.65 - nzUnit * pDist;
            if (!overlapsOtherRoad(pxPos, pzPos, rIdx, 1.2)) {
              const py = elevation.getHeight(pxPos, pzPos) + baseLift;
              parkedCars.push([pxPos, py, pzPos, segHeading]);
            }
          }
        }

        // Blue overhead highway gantries on C-31 & B-20 motorways!
        if ((road.t === 'motorway' || road.t === 'trunk') && segLen >= 30 && i === 0 && gantryPositions.length < 4) {
          const mx = (ax + bx) * 0.5;
          const mz = (az + bz) * 0.5;
          const my = elevation.getHeight(mx, mz) + baseLift;
          gantryPositions.push([mx, my, mz, segHeading, width + 1.5]);
        }

        for (let s = 0; s < steps; s++) {
          const t0 = s / steps;
          const t1 = (s + 1) / steps;
          const x0 = ax + dx * t0;
          const z0 = az + dz * t0;
          const x1 = ax + dx * t1;
          const z1 = az + dz * t1;

          const l0x = x0 + px, l0z = z0 + pz;
          const r0x = x0 - px, r0z = z0 - pz;
          const l1x = x1 + px, l1z = z1 + pz;
          const r1x = x1 - px, r1z = z1 - pz;

          const g0 = elevation.getHeight(x0, z0);
          const g1 = elevation.getHeight(x1, z1);
          const base0 = Math.max(g0, elevation.getHeight(l0x, l0z), elevation.getHeight(r0x, r0z));
          const base1 = Math.max(g1, elevation.getHeight(l1x, l1z), elevation.getHeight(r1x, r1z));

          // Smooth bridge approach ramps so cars can drive onto & off every 3D bridge/viaduct!
          let lift0 = baseLift;
          let lift1 = baseLift;
          if (isBridge && totalRoadLen > 8) {
            const u0 = (accumLen + segLen * t0) / totalRoadLen;
            const u1 = (accumLen + segLen * t1) / totalRoadLen;
            const ramp0 = Math.min(1, Math.min(u0, 1 - u0) / 0.22);
            const ramp1 = Math.min(1, Math.min(u1, 1 - u1) / 0.22);
            const smooth0 = ramp0 * ramp0 * (3 - 2 * ramp0);
            const smooth1 = ramp1 * ramp1 * (3 - 2 * ramp1);
            lift0 = 0.52 + (baseLift - 0.52) * smooth0;
            lift1 = 0.52 + (baseLift - 0.52) * smooth1;
          }

          const yl0 = isBridge ? g0 + lift0 : base0 + baseLift;
          const yr0 = yl0;
          const yl1 = isBridge ? g1 + lift1 : base1 + baseLift;
          const yr1 = yl1;

          // Sharper UV repeat (8m per tile on asphalt -> crisp markings & grain!)
          const vScale = targetBuf === asphaltBuf ? 8.5 : 4.0;
          const v0 = (accumLen + segLen * t0) / vScale;
          const v1 = (accumLen + segLen * t1) / vScale;

          // Upward-facing (+Y) road deck quad (bridges go into dedicated raycastable bridgeDeckBuf!)
          pushQuad(
            isBridge ? bridgeDeckBuf : targetBuf,
            r0x, yr0, r0z, l0x, yl0, l0z, l1x, yl1, l1z, r1x, yr1, r1z,
            0, 1, 0, 0, v0, 1, v1
          );

          // Physically RAISED 3D Sidewalks (+0.12m ABOVE asphalt) ONLY where completely clear of
          // parallel lanes, bike lanes, and perpendicular intersections!
          if (canPlaceSidewalk && t1 > swMinT && t0 < swMaxT) {
            const ct0 = Math.max(t0, swMinT);
            const ct1 = Math.min(t1, swMaxT);
            const sx0 = ax + dx * ct0, sz0 = az + dz * ct0;
            const sx1 = ax + dx * ct1, sz1 = az + dz * ct1;

            const slIn0x = sx0 + px, slIn0z = sz0 + pz;
            const slIn1x = sx1 + px, slIn1z = sz1 + pz;
            const srIn0x = sx0 - px, srIn0z = sz0 - pz;
            const srIn1x = sx1 - px, srIn1z = sz1 - pz;

            const slOut0x = slIn0x + nxUnit * sidewalkW, slOut0z = slIn0z + nzUnit * sidewalkW;
            const slOut1x = slIn1x + nxUnit * sidewalkW, slOut1z = slIn1z + nzUnit * sidewalkW;
            const srOut0x = srIn0x - nxUnit * sidewalkW, srOut0z = srIn0z - nzUnit * sidewalkW;
            const srOut1x = srIn1x - nxUnit * sidewalkW, srOut1z = srIn1z - nzUnit * sidewalkW;

            const roadY0 = base0 + baseLift;
            const roadY1 = base1 + baseLift;
            const swY0 = roadY0 + 0.12;
            const swY1 = roadY1 + 0.12;
            const swV0 = (accumLen + segLen * ct0) / 3.2;
            const swV1 = (accumLen + segLen * ct1) / 3.2;

            // Check left sidewalk midpoint & endpoints against ALL other roads/cycleways
            const lMidX = (slIn0x + slOut1x) * 0.5;
            const lMidZ = (slIn0z + slOut1z) * 0.5;
            if (
              !overlapsOtherRoad(lMidX, lMidZ, rIdx, sidewalkW * 0.65) &&
              !overlapsOtherRoad(slOut0x, slOut0z, rIdx, 0.8) &&
              !overlapsOtherRoad(slOut1x, slOut1z, rIdx, 0.8)
            ) {
              pushQuad(
                sidewalkBuf,
                slIn0x, swY0, slIn0z, slOut0x, swY0, slOut0z, slOut1x, swY1, slOut1z, slIn1x, swY1, slIn1z,
                0, 1, 0, 0, swV0, 1, swV1
              );
              pushQuad(
                curbBuf,
                slIn1x, roadY1, slIn1z, slIn0x, roadY0, slIn0z, slIn0x, swY0, slIn0z, slIn1x, swY1, slIn1z,
                -nxUnit, 0, -nzUnit, 0, 0, 1, 1
              );
              pushQuad(
                curbBuf,
                slOut0x, base0 + 0.12, slOut0z, slOut1x, base1 + 0.12, slOut1z, slOut1x, swY1, slOut1z, slOut0x, swY0, slOut0z,
                nxUnit, 0, nzUnit, 0, 0, 1, 1
              );
            }

            // Check right sidewalk midpoint & endpoints against ALL other roads/cycleways
            const rMidX = (srIn0x + srOut1x) * 0.5;
            const rMidZ = (srIn0z + srOut1z) * 0.5;
            if (
              !overlapsOtherRoad(rMidX, rMidZ, rIdx, sidewalkW * 0.65) &&
              !overlapsOtherRoad(srOut0x, srOut0z, rIdx, 0.8) &&
              !overlapsOtherRoad(srOut1x, srOut1z, rIdx, 0.8)
            ) {
              pushQuad(
                sidewalkBuf,
                srOut0x, swY0, srOut0z, srIn0x, swY0, srIn0z, srIn1x, swY1, srIn1z, srOut1x, swY1, srOut1z,
                0, 1, 0, 0, swV0, 1, swV1
              );
              pushQuad(
                curbBuf,
                srIn0x, roadY0, srIn0z, srIn1x, roadY1, srIn1z, srIn1x, swY1, srIn1z, srIn0x, swY0, srIn0z,
                nxUnit, 0, nzUnit, 0, 0, 1, 1
              );
              pushQuad(
                curbBuf,
                srOut1x, base1 + 0.12, srOut1z, srOut0x, base0 + 0.12, srOut0z, srOut0x, swY0, srOut0z, srOut1x, swY1, srOut1z,
                -nxUnit, 0, -nzUnit, 0, 0, 1, 1
              );
            }
          }

          if (isBridge) {
            const guardH = 1.05;
            const deckThick = 0.85;
            pushQuad(
              structureBuf,
              l0x, yl0 - deckThick, l0z, l1x, yl1 - deckThick, l1z, l1x, yl1 + guardH, l1z, l0x, yl0 + guardH, l0z,
              nxUnit, 0, nzUnit, 0, 0, 1, 1
            );
            pushQuad(
              structureBuf,
              r1x, yr1 - deckThick, r1z, r0x, yr0 - deckThick, r0z, r0x, yr0 + guardH, r0z, r1x, yr1 + guardH, r1z,
              -nxUnit, 0, -nzUnit, 0, 0, 1, 1
            );
            pushQuad(
              structureBuf,
              r0x, yr0 - deckThick, r0z, l0x, yl0 - deckThick, l0z, l1x, yl1 - deckThick, l1z, r1x, yr1 - deckThick, r1z,
              0, -1, 0, 0, 0, 1, 1
            );
            if (s === 0 && pillarPositions.length < 60) {
              const mx = (x0 + x1) * 0.5;
              const mz = (z0 + z1) * 0.5;
              const groundY = elevation.getHeight(mx, mz);
              const deckY = (yl0 + yl1) * 0.5 - deckThick;
              if (deckY - groundY > 1.5) {
                pillarPositions.push({ x: mx, y: groundY, z: mz, h: deckY - groundY });
              }
            }
          }
        }
        accumLen += segLen;
      }
    }

    const addMesh = (buf: MeshBuf, mat: THREE.Material, cast = false, drivable = false) => {
      if (buf.pos.length === 0) return;
      const m = new THREE.Mesh(bufToGeo(buf), mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      group.add(m);
      if (drivable) drivableSurfaces.push(m);
    };

    // Mark all actual road, sidewalk & pedestrian meshes as raycastable drivableSurfaces
    // so all 4 tires sit 100% flush on the EXACT rendered asphalt/sidewalk surface (never sinking on cross-slopes!)
    addMesh(asphaltBuf, mats.asphalt, false, true);
    addMesh(asphaltOneWayBuf, mats.asphaltOneWay, false, true);
    addMesh(asphaltMultiBuf, mats.asphaltMulti, false, true);
    addMesh(panotBuf, mats.panot, false, true);
    addMesh(sauloBuf, mats.saulo, false, true);
    addMesh(cobbleBuf, mats.cobble, false, true);
    addMesh(cycleBuf, mats.cycleway, false, true);
    addMesh(concreteBuf, mats.concrete, false, true);
    addMesh(woodBuf, mats.wood, false, true);
    addMesh(sidewalkBuf, mats.sidewalk, false, true);
    addMesh(curbBuf, mats.curb);
    addMesh(crosswalkBuf, mats.crosswalk);
    addMesh(structureBuf, mats.structure, true);

    if (bridgeDeckBuf.pos.length > 0) {
      const bm = new THREE.Mesh(bufToGeo(bridgeDeckBuf), mats.asphaltMulti);
      bm.castShadow = true;
      bm.receiveShadow = true;
      group.add(bm);
      drivableSurfaces.push(bm);
    }
    if (tunnelFloorBuf.pos.length > 0) {
      const tm = new THREE.Mesh(bufToGeo(tunnelFloorBuf), mats.asphalt);
      tm.receiveShadow = true;
      group.add(tm);
      drivableSurfaces.push(tm);
    }
    if (tunnelLightBuf.pos.length > 0) {
      group.add(new THREE.Mesh(bufToGeo(tunnelLightBuf), mats.tunnelLight));
    }

    // Instanced Catalan Wooden & Iron Benches (Bancs de Badalona) on raised sidewalks!
    if (benchTransforms.length > 0) {
      const seatGeo = new THREE.BoxGeometry(1.75, 0.08, 0.48);
      seatGeo.translate(0, 0.46, 0);
      const backGeo = new THREE.BoxGeometry(1.75, 0.42, 0.07);
      backGeo.translate(0, 0.74, -0.22);
      const legGeo = new THREE.BoxGeometry(1.62, 0.44, 0.42);
      legGeo.translate(0, 0.22, 0);

      const seats = new THREE.InstancedMesh(seatGeo, mats.benchWood, benchTransforms.length);
      const backs = new THREE.InstancedMesh(backGeo, mats.benchWood, benchTransforms.length);
      const legs = new THREE.InstancedMesh(legGeo, mats.benchIron, benchTransforms.length);
      seats.castShadow = true;
      backs.castShadow = true;

      const dummy = new THREE.Object3D();
      for (let i = 0; i < benchTransforms.length; i++) {
        const [x, y, z, h] = benchTransforms[i];
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, h, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        seats.setMatrixAt(i, dummy.matrix);
        backs.setMatrixAt(i, dummy.matrix);
        legs.setMatrixAt(i, dummy.matrix);
      }
      seats.instanceMatrix.needsUpdate = true;
      backs.instanceMatrix.needsUpdate = true;
      legs.instanceMatrix.needsUpdate = true;
      group.add(seats, backs, legs);
    }

    // Instanced Badalona Street Trash Bins (Papeleras municipales)
    if (trashBinPositions.length > 0) {
      const binGeo = new THREE.CylinderGeometry(0.18, 0.16, 0.72, 7);
      binGeo.translate(0, 0.62, 0);
      const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.05, 5);
      postGeo.translate(0, 0.525, 0);
      const bins = new THREE.InstancedMesh(binGeo, mats.trashBin, trashBinPositions.length);
      const posts = new THREE.InstancedMesh(postGeo, mats.benchIron, trashBinPositions.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < trashBinPositions.length; i++) {
        const [x, y, z] = trashBinPositions[i];
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bins.setMatrixAt(i, dummy.matrix);
        posts.setMatrixAt(i, dummy.matrix);
      }
      bins.instanceMatrix.needsUpdate = true;
      posts.instanceMatrix.needsUpdate = true;
      group.add(bins, posts);
    }

    // Instanced 4-Color Catalan Recycling Containers (Contenedores: Amarillo, Azul, Verde, Gris) — physically knockable!
    if (containerBays.length > 0) {
      const cGeo = new THREE.BoxGeometry(1.15, 1.45, 1.05);
      const binMats = [mats.binYellow, mats.binBlue, mats.binGreen, mats.binGrey];
      const dummy = new THREE.Object3D();
      for (let mIdx = 0; mIdx < 4; mIdx++) {
        const inst = new THREE.InstancedMesh(cGeo, binMats[mIdx], containerBays.length);
        inst.castShadow = true;
        for (let i = 0; i < containerBays.length; i++) {
          const [x, y, z, h] = containerBays[i];
          const along = (mIdx - 1.5) * 1.35;
          const fx = -Math.sin(h);
          const fz = -Math.cos(h);
          const cx = x + fx * along;
          const cy = y + 0.725;
          const cz = z + fz * along;
          dummy.position.set(cx, cy, cz);
          dummy.rotation.set(0, h, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          dynamicContainers.push({
            mesh: inst,
            index: i,
            x: cx,
            y: cy,
            z: cz,
            vx: 0,
            vy: 0,
            vz: 0,
            rotX: 0,
            rotY: h,
            rotZ: 0,
            angX: 0,
            angY: 0,
            angZ: 0,
            awake: false,
            hitCooldown: 0,
          });
        }
        inst.instanceMatrix.needsUpdate = true;
        group.add(inst);
      }
    }

    if (bollardPositions.length > 0) {
      const bGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.85, 6);
      bGeo.translate(0, 0.425, 0);
      const bandGeo = new THREE.CylinderGeometry(0.086, 0.086, 0.12, 6);
      bandGeo.translate(0, 0.68, 0);
      const bollards = new THREE.InstancedMesh(bGeo, mats.bollard, bollardPositions.length);
      const bands = new THREE.InstancedMesh(bandGeo, mats.bollardBand, bollardPositions.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < bollardPositions.length; i++) {
        const [x, y, z] = bollardPositions[i];
        dummy.position.set(x, y, z);
        dummy.updateMatrix();
        bollards.setMatrixAt(i, dummy.matrix);
        bands.setMatrixAt(i, dummy.matrix);
      }
      bollards.instanceMatrix.needsUpdate = true;
      bands.instanceMatrix.needsUpdate = true;
      group.add(bollards, bands);
    }

    if (pillarPositions.length > 0) {
      const pilGeo = new THREE.CylinderGeometry(0.65, 0.78, 1, 8);
      pilGeo.translate(0, 0.5, 0);
      const pillars = new THREE.InstancedMesh(pilGeo, mats.structure, pillarPositions.length);
      pillars.castShadow = true;
      pillars.receiveShadow = true;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < pillarPositions.length; i++) {
        const p = pillarPositions[i];
        dummy.position.set(p.x, p.y - 0.5, p.z);
        dummy.scale.set(1, p.h + 0.6, 1);
        dummy.updateMatrix();
        pillars.setMatrixAt(i, dummy.matrix);
      }
      pillars.instanceMatrix.needsUpdate = true;
      group.add(pillars);
    }

    // Parallel-parked cars along curbs (compact European proportions!)
    if (parkedCars.length > 0) {
      const bodyGeo = new THREE.BoxGeometry(1.52, 0.44, 3.55);
      bodyGeo.translate(0, 0.44, 0);
      const cabGeo = new THREE.BoxGeometry(1.28, 0.4, 1.75);
      cabGeo.translate(0, 0.84, 0.1);
      const cabInst = new THREE.InstancedMesh(cabGeo, mats.parkedCarGlass, parkedCars.length);
      const dummy = new THREE.Object3D();
      const buckets: [number, number, number, number][][] = mats.parkedCarColors.map(() => []);
      for (let i = 0; i < parkedCars.length; i++) {
        const [x, y, z, h] = parkedCars[i];
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, h, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cabInst.setMatrixAt(i, dummy.matrix);
        buckets[i % buckets.length].push(parkedCars[i]);
      }
      cabInst.instanceMatrix.needsUpdate = true;
      group.add(cabInst);

      for (let b = 0; b < buckets.length; b++) {
        const list = buckets[b];
        if (list.length === 0) continue;
        const inst = new THREE.InstancedMesh(bodyGeo, mats.parkedCarColors[b], list.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        for (let i = 0; i < list.length; i++) {
          const [x, y, z, h] = list[i];
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, h, 0);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        group.add(inst);
      }
    }

    // Overhead Blue Highway Sign Gantries on C-31 & B-20 (pòrtics d'autopista)
    for (const [gx, gy, gz, heading, spanW] of gantryPositions) {
      const gantry = new THREE.Group();
      gantry.position.set(gx, gy, gz);
      gantry.rotation.y = heading;
      const postGeo = new THREE.CylinderGeometry(0.18, 0.22, 6.4, 6);
      const leftP = new THREE.Mesh(postGeo, mats.catenaryPole);
      leftP.position.set(-spanW * 0.5, 3.2, 0);
      const rightP = new THREE.Mesh(postGeo, mats.catenaryPole);
      rightP.position.set(spanW * 0.5, 3.2, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.4, 0.35, 0.35), mats.catenaryPole);
      beam.position.set(0, 6.3, 0);
      const board = new THREE.Mesh(new THREE.BoxGeometry(spanW * 0.62, 1.75, 0.16), mats.highwaySignBlue);
      board.position.set(0, 6.1, 0.22);
      gantry.add(leftP, rightP, beam, board);
      group.add(gantry);
    }

    return { drivableRoads, namedSegments, drivableSurfaces, dynamicContainers };
  }

  private static buildRailways(
    data: WorldChunkData,
    elevation: ElevationService,
    mats: SharedCityMaterials,
    group: THREE.Group
  ) {
    if (data.railways.length === 0) return;
    const ballastBuf = makeBuf();
    const tramGrassBuf = makeBuf();
    const railBuf = makeBuf();
    const mastPositions: [number, number, number, number][] = [];

    for (const rw of data.railways) {
      if (rw.tu) continue;
      const isTram = rw.k === 'tram' || rw.k === 'light_rail';
      const bedBuf = isTram ? tramGrassBuf : ballastBuf;
      for (let i = 0; i < rw.p.length - 1; i++) {
        const [ax, az] = rw.p[i];
        const [bx, bz] = rw.p[i + 1];
        const dx = bx - ax, dz = bz - az;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 0.5) continue;
        const nx = -dz / segLen, nz = dx / segLen;
        const lift = rw.br ? (rw.ly || 1) * 5.0 : 0.38;
        const y0 = elevation.getHeight(ax, az) + lift;
        const y1 = elevation.getHeight(bx, bz) + lift;
        const bw = isTram ? 1.35 : 1.45;
        pushQuad(
          bedBuf,
          ax - nx * bw, y0, az - nz * bw, ax + nx * bw, y0, az + nz * bw,
          bx + nx * bw, y1, bz + nz * bw, bx - nx * bw, y1, bz - nz * bw,
          0, 1, 0, 0, 0, 1, 1
        );
        for (const offset of [-0.75, 0.75]) {
          const rwHalf = 0.08;
          pushQuad(
            railBuf,
            ax + nx * (offset - rwHalf), y0 + 0.14, az + nz * (offset - rwHalf),
            ax + nx * (offset + rwHalf), y0 + 0.14, az + nz * (offset + rwHalf),
            bx + nx * (offset + rwHalf), y1 + 0.14, bz + nz * (offset + rwHalf),
            bx + nx * (offset - rwHalf), y1 + 0.14, bz + nz * (offset - rwHalf),
            0, 1, 0, 0, 0, 1, 1
          );
        }
        if (segLen > 20 && mastPositions.length < 36) {
          const mx = (ax + bx) * 0.5 + nx * 2.0;
          const mz = (az + bz) * 0.5 + nz * 2.0;
          mastPositions.push([mx, elevation.getHeight(mx, mz), mz, Math.atan2(-dx, -dz)]);
        }
      }
    }
    if (ballastBuf.pos.length > 0) group.add(new THREE.Mesh(bufToGeo(ballastBuf), mats.ballast));
    if (tramGrassBuf.pos.length > 0) group.add(new THREE.Mesh(bufToGeo(tramGrassBuf), mats.tramGrass));
    if (railBuf.pos.length > 0) group.add(new THREE.Mesh(bufToGeo(railBuf), mats.rail));
    if (mastPositions.length > 0) {
      const poleGeo = new THREE.BoxGeometry(0.18, 6.8, 0.18);
      poleGeo.translate(0, 3.4, 0);
      const masts = new THREE.InstancedMesh(poleGeo, mats.catenaryPole, mastPositions.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < mastPositions.length; i++) {
        const [x, y, z, h] = mastPositions[i];
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, h, 0);
        dummy.updateMatrix();
        masts.setMatrixAt(i, dummy.matrix);
      }
      masts.instanceMatrix.needsUpdate = true;
      group.add(masts);
    }
  }

  private static buildPiers(
    data: WorldChunkData,
    elevation: ElevationService,
    mats: SharedCityMaterials,
    group: THREE.Group
  ) {
    for (const pier of data.piers) {
      const pts = pier.p;
      if (pts.length < 3) continue;
      const shape = new THREE.Shape();
      shape.moveTo(pts[0][0], -pts[0][1]);
      for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.65, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const deck = new THREE.Mesh(geo, mats.wood);
      deck.position.y = 2.6;
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      const pilGeo = new THREE.CylinderGeometry(0.4, 0.48, 4.2, 8);
      const pilings = new THREE.InstancedMesh(pilGeo, mats.structure, pts.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < pts.length; i++) {
        dummy.position.set(pts[i][0], 0.8, pts[i][1]);
        dummy.updateMatrix();
        pilings.setMatrixAt(i, dummy.matrix);
      }
      pilings.instanceMatrix.needsUpdate = true;
      group.add(pilings);
    }
  }

  private static buildTrees(
    data: WorldChunkData,
    elevation: ElevationService,
    mats: SharedCityMaterials,
    group: THREE.Group
  ) {
    if (data.trees.length === 0) return;
    // Cap per-chunk trees to 420 for 60 FPS across 9 loaded chunks
    const step = Math.max(1, Math.floor(data.trees.length / 420));
    const palms: [number, number][] = [];
    const urban: [number, number][] = [];
    for (let i = 0; i < data.trees.length; i += step) {
      const pt = data.trees[i];
      const elev = elevation.getHeight(pt[0], pt[1]);
      if (elev < 6.5) palms.push(pt);
      else urban.push(pt);
    }

    const dummy = new THREE.Object3D();
    // 1. Organic Urban Plane Trees (Plataners) with dark iron tree grate (alcorque) & multi-cluster canopy!
    if (urban.length > 0) {
      const grateGeo = new THREE.BoxGeometry(1.15, 0.06, 1.15);
      grateGeo.translate(0, 0.46, 0);
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.25, 3.3, 6);
      trunkGeo.translate(0, 2.0, 0);
      const mainCanopyGeo = new THREE.IcosahedronGeometry(2.05, 1);
      mainCanopyGeo.translate(0, 4.7, 0);
      const sideCanopyGeo = new THREE.IcosahedronGeometry(1.45, 1);
      sideCanopyGeo.translate(1.05, 4.15, 0.45);

      const grates = new THREE.InstancedMesh(grateGeo, mats.treeGrate, urban.length);
      const trunks = new THREE.InstancedMesh(trunkGeo, mats.treeTrunk, urban.length);
      const canopies = new THREE.InstancedMesh(mainCanopyGeo, mats.treeCanopy, urban.length);
      const sideCanopies = new THREE.InstancedMesh(sideCanopyGeo, mats.treeCanopy, urban.length);
      canopies.castShadow = true;

      for (let i = 0; i < urban.length; i++) {
        const [x, z] = urban[i];
        const y = elevation.getHeight(x, z);
        const sc = 0.78 + ((i * 37) % 100) / 210;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, (i * 1.618) % 6.28, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        grates.setMatrixAt(i, dummy.matrix);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        canopies.setMatrixAt(i, dummy.matrix);
        sideCanopies.setMatrixAt(i, dummy.matrix);
      }
      grates.instanceMatrix.needsUpdate = true;
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      sideCanopies.instanceMatrix.needsUpdate = true;
      group.add(grates, trunks, canopies, sideCanopies);
    }

    // 2. Real Coastal Palm Trees (Palmeres) with 6 arching 3D fronds instead of flat cones!
    if (palms.length > 0) {
      const pTrunkGeo = new THREE.CylinderGeometry(0.13, 0.24, 6.4, 6);
      pTrunkGeo.translate(0, 3.4, 0);
      const pTrunks = new THREE.InstancedMesh(pTrunkGeo, mats.palmTrunk, palms.length);

      // Build 6 radiating arching palm fronds via 6 instanced meshes (6 draw calls total for all palms!)
      const frondGeo = new THREE.BoxGeometry(0.42, 0.08, 2.65);
      frondGeo.rotateX(0.32);
      frondGeo.translate(0, 6.35, 1.25);

      const frondMeshes: THREE.InstancedMesh[] = [];
      for (let f = 0; f < 6; f++) {
        frondMeshes.push(new THREE.InstancedMesh(frondGeo, mats.palmCrown, palms.length));
      }

      for (let i = 0; i < palms.length; i++) {
        const [x, z] = palms[i];
        const y = elevation.getHeight(x, z);
        const sc = 0.85 + ((i * 23) % 50) / 140;
        const baseRot = (i * 2.1) % 6.28;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, baseRot, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        pTrunks.setMatrixAt(i, dummy.matrix);

        for (let f = 0; f < 6; f++) {
          dummy.rotation.set(0, baseRot + (f * Math.PI) / 3, 0);
          dummy.updateMatrix();
          frondMeshes[f].setMatrixAt(i, dummy.matrix);
        }
      }
      pTrunks.instanceMatrix.needsUpdate = true;
      group.add(pTrunks);
      for (const fm of frondMeshes) {
        fm.instanceMatrix.needsUpdate = true;
        group.add(fm);
      }
    }
  }

  private static buildFurniture(
    data: WorldChunkData,
    drivableRoads: OSMRoad[],
    elevation: ElevationService,
    mats: SharedCityMaterials,
    group: THREE.Group,
    ownTextures: THREE.Texture[]
  ) {
    const dummy = new THREE.Object3D();

    // 1. Traffic lights
    if (data.signals.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6);
      poleGeo.translate(0, 2.3, 0);
      const boxGeo = new THREE.BoxGeometry(0.34, 0.96, 0.28);
      boxGeo.translate(0, 4.35, 0);
      const lampGeo = new THREE.SphereGeometry(0.11, 5, 5);
      const poles = new THREE.InstancedMesh(poleGeo, mats.trafficPole, data.signals.length);
      const boxes = new THREE.InstancedMesh(boxGeo, mats.trafficBox, data.signals.length);
      const reds = new THREE.InstancedMesh(lampGeo, mats.trafficRed, data.signals.length);
      const ambers = new THREE.InstancedMesh(lampGeo, mats.trafficAmber, data.signals.length);
      const greens = new THREE.InstancedMesh(lampGeo, mats.trafficGreen, data.signals.length);
      for (let i = 0; i < data.signals.length; i++) {
        const [x, z] = data.signals[i];
        const y = elevation.getHeight(x, z) + 0.36;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, (i * 1.1) % 6.28, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
        boxes.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, y + 4.62, z); dummy.updateMatrix(); reds.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, y + 4.35, z); dummy.updateMatrix(); ambers.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, y + 4.08, z); dummy.updateMatrix(); greens.setMatrixAt(i, dummy.matrix);
      }
      poles.instanceMatrix.needsUpdate = true;
      boxes.instanceMatrix.needsUpdate = true;
      reds.instanceMatrix.needsUpdate = true;
      ambers.instanceMatrix.needsUpdate = true;
      greens.instanceMatrix.needsUpdate = true;
      group.add(poles, boxes, reds, ambers, greens);
    }

    // 2. Bus stops (marquesinas TUSGSAL / TMB / AMB)
    if (data.busStops.length > 0) {
      const roofGeo = new THREE.BoxGeometry(3.2, 0.12, 1.45);
      roofGeo.translate(0, 2.55, 0);
      const backGeo = new THREE.BoxGeometry(3.1, 2.45, 0.08);
      backGeo.translate(0, 1.25, -0.65);
      const totemGeo = new THREE.BoxGeometry(0.32, 2.75, 0.14);
      totemGeo.translate(1.85, 1.38, 0);
      const roofs = new THREE.InstancedMesh(roofGeo, mats.busFrame, data.busStops.length);
      const backs = new THREE.InstancedMesh(backGeo, mats.busGlass, data.busStops.length);
      const totems = new THREE.InstancedMesh(totemGeo, mats.busTotem, data.busStops.length);
      for (let i = 0; i < data.busStops.length; i++) {
        const s = data.busStops[i];
        dummy.position.set(s.x, elevation.getHeight(s.x, s.z) + 0.36, s.z);
        dummy.rotation.set(0, (i * 1.57) % Math.PI, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        roofs.setMatrixAt(i, dummy.matrix);
        backs.setMatrixAt(i, dummy.matrix);
        totems.setMatrixAt(i, dummy.matrix);
      }
      roofs.instanceMatrix.needsUpdate = true;
      backs.instanceMatrix.needsUpdate = true;
      totems.instanceMatrix.needsUpdate = true;
      group.add(roofs, backs, totems);
    }

    // 3. Glowing green Catalan Pharmacy Crosses (+)
    const pharmacies = data.venues.filter((v) => v.k === 'pharmacy');
    if (pharmacies.length > 0) {
      const vBar = new THREE.BoxGeometry(0.24, 0.92, 0.12);
      const hBar = new THREE.BoxGeometry(0.92, 0.24, 0.12);
      const vInst = new THREE.InstancedMesh(vBar, mats.pharmacyCross, pharmacies.length);
      const hInst = new THREE.InstancedMesh(hBar, mats.pharmacyCross, pharmacies.length);
      for (let i = 0; i < pharmacies.length; i++) {
        const p = pharmacies[i];
        dummy.position.set(p.x, elevation.getHeight(p.x, p.z) + 4.3, p.z);
        dummy.rotation.set(0, (i * 0.8) % Math.PI, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        vInst.setMatrixAt(i, dummy.matrix);
        hInst.setMatrixAt(i, dummy.matrix);
      }
      vInst.instanceMatrix.needsUpdate = true;
      hInst.instanceMatrix.needsUpdate = true;
      group.add(vInst, hInst);
    }

    // 4. Curved-arm urban streetlamps on primary/secondary roads (up to 45 per chunk)
    const lampPos: [number, number, number, number][] = [];
    for (const r of drivableRoads) {
      if (r.t !== 'primary' && r.t !== 'secondary') continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i];
        const [bx, bz] = r.p[i + 1];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 22) continue;
        const nx = -(bz - az) / len, nz = (bx - ax) / len;
        const mx = (ax + bx) * 0.5 + nx * 5.2;
        const mz = (az + bz) * 0.5 + nz * 5.2;
        const my = elevation.getHeight(mx, mz);
        if (my > 0.2) lampPos.push([mx, my, mz, Math.atan2(-nx, -nz)]);
        if (lampPos.length >= 45) break;
      }
      if (lampPos.length >= 45) break;
    }
    if (lampPos.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.07, 0.12, 6.8, 6);
      poleGeo.translate(0, 3.4, 0);
      const armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.55);
      armGeo.translate(0, 6.72, -0.75);
      const bulbGeo = new THREE.BoxGeometry(0.28, 0.12, 0.55);
      bulbGeo.translate(0, 6.66, -1.42);
      const poles = new THREE.InstancedMesh(poleGeo, mats.lampPole, lampPos.length);
      const arms = new THREE.InstancedMesh(armGeo, mats.lampPole, lampPos.length);
      const bulbs = new THREE.InstancedMesh(bulbGeo, mats.lampBulb, lampPos.length);
      for (let i = 0; i < lampPos.length; i++) {
        dummy.position.set(lampPos[i][0], lampPos[i][1], lampPos[i][2]);
        dummy.rotation.set(0, lampPos[i][3], 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
        arms.setMatrixAt(i, dummy.matrix);
        bulbs.setMatrixAt(i, dummy.matrix);
      }
      poles.instanceMatrix.needsUpdate = true;
      arms.instanceMatrix.needsUpdate = true;
      bulbs.instanceMatrix.needsUpdate = true;
      group.add(poles, arms, bulbs);
    }

    // 4b. Catalan Café Terraces (parasols + tables) at real cafes/bars/restaurants!
    const cafes = data.venues.filter((v) => v.k === 'cafe' || v.k === 'bar' || v.k === 'restaurant').slice(0, 16);
    if (cafes.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.35, 5);
      poleGeo.translate(0, 1.18, 0);
      const topGeo = new THREE.ConeGeometry(1.35, 0.42, 6);
      topGeo.translate(0, 2.38, 0);
      const poles = new THREE.InstancedMesh(poleGeo, mats.benchIron, cafes.length);
      const creamCount = Math.ceil(cafes.length / 2);
      const terraCount = cafes.length - creamCount;
      const creams = new THREE.InstancedMesh(topGeo, mats.umbrellaCream, creamCount);
      const terras = terraCount > 0 ? new THREE.InstancedMesh(topGeo, mats.umbrellaTerracotta, terraCount) : null;
      let ci = 0, ti = 0;
      for (let i = 0; i < cafes.length; i++) {
        const c = cafes[i];
        dummy.position.set(c.x, elevation.getHeight(c.x, c.z) + 0.48, c.z);
        dummy.rotation.set(0, i * 0.6, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
        if (i % 2 === 0) creams.setMatrixAt(ci++, dummy.matrix);
        else if (terras) terras.setMatrixAt(ti++, dummy.matrix);
      }
      poles.instanceMatrix.needsUpdate = true;
      creams.instanceMatrix.needsUpdate = true;
      group.add(poles, creams);
      if (terras) {
        terras.instanceMatrix.needsUpdate = true;
        group.add(terras);
      }
    }

    // 5. Authentic Badalona Blue-and-White Enamel Street Plaques mounted directly on CORNER BUILDING FACADES!
    // Group named road nodes into 6m intersection cells to detect real street corners where 2+ streets meet
    const cellRoads = new Map<string, { x: number; z: number; streets: Map<string, { dx: number; dz: number }> }>();
    for (const r of data.roads) {
      if (!r.n || r.tu || r.p.length < 2) continue;
      if (
        r.t !== 'primary' &&
        r.t !== 'secondary' &&
        r.t !== 'tertiary' &&
        r.t !== 'residential' &&
        r.t !== 'unclassified' &&
        r.t !== 'living_street' &&
        r.t !== 'pedestrian'
      ) {
        continue;
      }
      for (let i = 0; i < r.p.length; i++) {
        const [x, z] = r.p[i];
        const j = i < r.p.length - 1 ? i + 1 : i - 1;
        const [nx, nz] = r.p[j];
        const segLen = Math.hypot(nx - x, nz - z);
        if (segLen < 0.2) continue;
        const key = `${Math.round(x / 6)}_${Math.round(z / 6)}`;
        let cell = cellRoads.get(key);
        if (!cell) {
          cell = { x, z, streets: new Map() };
          cellRoads.set(key, cell);
        }
        if (!cell.streets.has(r.n)) {
          cell.streets.set(r.n, { dx: (nx - x) / segLen, dz: (nz - z) / segLen });
        }
      }
    }

    // Build a fast spatial hash of tall-enough building corners (24m cells) to snap plaques onto real corner facades!
    interface CornerWallCandidate {
      vx: number;
      vz: number;
      // Adjacent wall A (from corner along edge 1) & wall B (from corner along edge 2)
      aDirX: number;
      aDirZ: number;
      aLen: number;
      aNormX: number;
      aNormZ: number;
      bDirX: number;
      bDirZ: number;
      bLen: number;
      bNormX: number;
      bNormZ: number;
    }
    const cornerGrid = new Map<string, CornerWallCandidate[]>();
    for (const b of data.buildings) {
      if (b.h < 4.5 || !b.p || b.p.length < 3) continue;
      const pts = b.p;
      const nPts = pts.length;
      // Compute polygon signed area in (x, z) to know exact outward wall normal
      let area2 = 0;
      for (let i = 0; i < nPts; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[(i + 1) % nPts];
        area2 += x0 * z1 - x1 * z0;
      }
      const outSign = area2 >= 0 ? 1 : -1;

      for (let i = 0; i < nPts; i++) {
        const [px, pz] = pts[(i - 1 + nPts) % nPts];
        const [vx, vz] = pts[i];
        const [nx, nz] = pts[(i + 1) % nPts];

        // Wall A: edge from prev -> corner (dir going away from corner is prev - v)
        const e1x = vx - px, e1z = vz - pz;
        const len1 = Math.hypot(e1x, e1z);
        // Wall B: edge from corner -> next (dir going away from corner is next - v)
        const e2x = nx - vx, e2z = nz - vz;
        const len2 = Math.hypot(e2x, e2z);
        if (len1 < 2.2 || len2 < 2.2) continue;

        // Only true building corners (where the two walls meet at an angle, not collinear mid-wall points!)
        const dotDir = (e1x * e2x + e1z * e2z) / (len1 * len2);
        if (Math.abs(dotDir) > 0.82) continue;

        const n1x = (e1z / len1) * outSign;
        const n1z = (-e1x / len1) * outSign;
        const n2x = (e2z / len2) * outSign;
        const n2z = (-e2x / len2) * outSign;

        const cand: CornerWallCandidate = {
          vx,
          vz,
          aDirX: -e1x / len1,
          aDirZ: -e1z / len1,
          aLen: len1,
          aNormX: n1x,
          aNormZ: n1z,
          bDirX: e2x / len2,
          bDirZ: e2z / len2,
          bLen: len2,
          bNormX: n2x,
          bNormZ: n2z,
        };
        const gx = Math.floor(vx / 24);
        const gz = Math.floor(vz / 24);
        const gKey = `${gx}_${gz}`;
        let list = cornerGrid.get(gKey);
        if (!list) {
          list = [];
          cornerGrid.set(gKey, list);
        }
        list.push(cand);
      }
    }

    const placedCorners: [number, number][] = [];
    const plaqueTexCache = new Map<string, THREE.CanvasTexture>();
    const plaqueEdgeMat = new THREE.MeshStandardMaterial({ color: '#0a2e6d', roughness: 0.35, metalness: 0.4 });
    const plaqueGeo = new THREE.BoxGeometry(1.36, 0.45, 0.04);

    const getPlaqueMaterials = (name: string): THREE.Material[] => {
      let tex = plaqueTexCache.get(name);
      if (!tex) {
        tex = makeBadalonaStreetPlaqueTexture(name);
        plaqueTexCache.set(name, tex);
        ownTextures.push(tex);
      }
      const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.12 });
      return [plaqueEdgeMat, plaqueEdgeMat, plaqueEdgeMat, plaqueEdgeMat, faceMat, faceMat];
    };

    let mountedCorners = 0;
    for (const cell of cellRoads.values()) {
      if (cell.streets.size < 2 || mountedCorners >= 45) continue;
      const entries = Array.from(cell.streets.entries()).slice(0, 2);
      const [nameA, dirA] = entries[0];
      const [nameB, dirB] = entries[1];

      // Find the nearest real building corner facing this intersection (within 4m..22m)
      const cxGrid = Math.floor(cell.x / 24);
      const czGrid = Math.floor(cell.z / 24);
      let bestCorner: CornerWallCandidate | null = null;
      let bestDistSq = 22 * 22;

      for (let gx = cxGrid - 1; gx <= cxGrid + 1; gx++) {
        for (let gz = czGrid - 1; gz <= czGrid + 1; gz++) {
          const list = cornerGrid.get(`${gx}_${gz}`);
          if (!list) continue;
          for (const c of list) {
            const dx = cell.x - c.vx;
            const dz = cell.z - c.vz;
            const dSq = dx * dx + dz * dz;
            if (dSq < 3.5 * 3.5 || dSq >= bestDistSq) continue;
            // Ensure at least one corner wall actually faces toward the street intersection
            const invD = 1 / Math.sqrt(dSq);
            const toIx = dx * invD, toIz = dz * invD;
            const faceScoreA = c.aNormX * toIx + c.aNormZ * toIz;
            const faceScoreB = c.bNormX * toIx + c.bNormZ * toIz;
            if (faceScoreA < 0.1 && faceScoreB < 0.1) continue;
            bestDistSq = dSq;
            bestCorner = c;
          }
        }
      }

      if (!bestCorner) continue;
      if (placedCorners.some(([px, pz]) => (px - bestCorner!.vx) ** 2 + (pz - bestCorner!.vz) ** 2 < 30 * 30)) {
        continue;
      }

      const groundY = elevation.getHeight(bestCorner.vx, bestCorner.vz) + 0.50;
      if (groundY < 0.6) continue;
      placedCorners.push([bestCorner.vx, bestCorner.vz]);
      mountedCorners++;

      // Match each corner wall face to the intersecting street that runs most parallel to that facade!
      const alignWall1ToA = Math.abs(bestCorner.aDirX * dirA.dx + bestCorner.aDirZ * dirA.dz);
      const alignWall1ToB = Math.abs(bestCorner.aDirX * dirB.dx + bestCorner.aDirZ * dirB.dz);
      const wall1Name = alignWall1ToA >= alignWall1ToB ? nameA : nameB;
      const wall2Name = alignWall1ToA >= alignWall1ToB ? nameB : nameA;

      // Mount plaque #1 flush on facade wall A right next to the building corner (~3.65m height)
      const inset1 = Math.min(1.05, bestCorner.aLen * 0.36);
      const p1x = bestCorner.vx + bestCorner.aDirX * inset1 + bestCorner.aNormX * 0.06;
      const p1z = bestCorner.vz + bestCorner.aDirZ * inset1 + bestCorner.aNormZ * 0.06;
      const plaque1 = new THREE.Mesh(plaqueGeo, getPlaqueMaterials(wall1Name));
      plaque1.position.set(p1x, groundY + 3.65, p1z);
      plaque1.rotation.y = Math.atan2(bestCorner.aNormX, bestCorner.aNormZ);
      group.add(plaque1);

      // Mount plaque #2 flush on facade wall B right next to the building corner (~3.65m height)
      const inset2 = Math.min(1.05, bestCorner.bLen * 0.36);
      const p2x = bestCorner.vx + bestCorner.bDirX * inset2 + bestCorner.bNormX * 0.06;
      const p2z = bestCorner.vz + bestCorner.bDirZ * inset2 + bestCorner.bNormZ * 0.06;
      const plaque2 = new THREE.Mesh(plaqueGeo, getPlaqueMaterials(wall2Name));
      plaque2.position.set(p2x, groundY + 3.65, p2z);
      plaque2.rotation.y = Math.atan2(bestCorner.bNormX, bestCorner.bNormZ);
      group.add(plaque2);
    }

    const placedVenues: [number, number][] = [];
    for (const v of data.venues) {
      if (placedVenues.length >= 8) break;
      if (placedVenues.some(([px, pz]) => (px - v.x) ** 2 + (pz - v.z) ** 2 < 85 * 85)) continue;
      placedVenues.push([v.x, v.z]);
      const tex = makeSignTexture(v.n, v.k.toUpperCase(), '#1e293b', '#ffffff', '#f59e0b');
      ownTextures.push(tex);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sp.position.set(v.x, elevation.getHeight(v.x, v.z) + 4.9, v.z);
      sp.scale.set(4.5, 1.25, 1);
      group.add(sp);
    }
  }
}
