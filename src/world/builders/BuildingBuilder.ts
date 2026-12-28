import * as THREE from 'three';
import earcut from 'earcut';
import type { WorldChunkData } from '../../types';
import { ElevationService } from '../ElevationService';
import { SpatialGrid } from '../SpatialGrid';
import type { SharedCityMaterials } from '../SharedMaterials';
import { BADALONA_PALETTES } from '../Textures';
// Landmark suppression disabled while models are iterated at /models
// import { shouldSuppressBuildingForLandmark } from './BadalonaLandmarksBuilder';
import {
  bufToGeo,
  hashString,
  makeBuf,
  pushQuad,
  type MeshBuf,
} from './ChunkMeshUtils';

/**
 * Selects authentic metropolitan neighborhood facade palette based on real lat/lon zone
 * (Agent 2 specification across Badalona, Santa Coloma, Sant Adrià, and Montgat).
 */
function pickNeighborhoodPalette(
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
function extrudeRingWalls(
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

export function buildBuildings(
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

    if (!b.mh) {
      collider.addBuilding(pts, chunkKey);
    }

    const minH = b.mh || 0;
    // Deep foundation (-5.0m) ensures buildings on steep Dalt la Vila, Llefià & Santa Coloma hills never float!
    const baseY = minH > 0 ? maxG + minH : minG - 5.0;
    const topY = maxG + b.h;
    if (topY <= baseY + 0.35) continue;

    const palIdx = pickNeighborhoodPalette(cx, cz, b.h, elevation, b.t);
    const ub = upperBufs[palIdx];
    const hasGroundBand =
      minH === 0 && b.h >= 6.4 && b.t !== 'industrial' && b.t !== 'warehouse';
    const groundTopY = hasGroundBand ? maxG + 3.6 : baseY;
    const parapetH = b.h >= 7.0 ? 0.85 : 0.45;

    // Extrude outer walls (outward-facing!)
    extrudeRingWalls(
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
        extrudeRingWalls(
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
