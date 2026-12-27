import * as THREE from 'three';
import type { BadalonaElevationData, LatLon } from '../types';

const EARTH_RADIUS = 6378137;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export class ElevationService {
  private data: BadalonaElevationData;
  private smoothed: Float32Array;
  private cosOrigin: number;

  constructor(data: BadalonaElevationData, predecoded?: Float32Array) {
    this.data = data;
    this.cosOrigin = Math.cos(data.origin.lat * DEG2RAD);
    if (predecoded) {
      // High-res ICGC 2m LiDAR PNG (~6.5m spacing): preserve exact sharp embankments & cliffs (no blur!)
      this.smoothed = predecoded;
    } else if (data.values && data.values.length > 0) {
      // Coarse JSON grid fallback: apply light 3x3 Gaussian pass
      this.smoothed = this.smoothGrid(data.values, data.cols, data.rows);
    } else {
      this.smoothed = new Float32Array(data.cols * data.rows);
    }
  }

  public static async load(baseUrl: string): Promise<ElevationService> {
    const metaRes = await fetch(`${baseUrl}data/world-elevation.json`);
    if (!metaRes.ok) {
      throw new Error(`HTTP ${metaRes.status} loading world-elevation.json`);
    }
    const data: BadalonaElevationData = await metaRes.json();
    if (!data.pngFile) {
      return new ElevationService(data);
    }

    const pngUrl = `${baseUrl}${data.pngFile.replace(/^\//, '')}`;
    const pngRes = await fetch(pngUrl);
    if (!pngRes.ok) {
      throw new Error(`HTTP ${pngRes.status} loading ${data.pngFile}`);
    }
    const blob = await pngRes.blob();
    const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
    const canvas = document.createElement('canvas');
    canvas.width = data.cols;
    canvas.height = data.rows;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0, data.cols, data.rows);
    bmp.close();

    const rgba = ctx.getImageData(0, 0, data.cols, data.rows).data;
    const total = data.cols * data.rows;
    const heights = new Float32Array(total);
    const scale = data.scale ?? 0.02;
    for (let i = 0; i < total; i++) {
      const o = i * 4;
      heights[i] = ((rgba[o] << 8) | rgba[o + 1]) * scale;
    }
    return new ElevationService(data, heights);
  }

  private smoothGrid(values: number[], cols: number, rows: number): Float32Array {
    const out = new Float32Array(values.length);
    // Light slope-preserving kernel (center weight 10 vs neighbors 1) keeps real street inclines crisp!
    const kernel = [
      [0, 1, 0],
      [1, 10, 1],
      [0, 1, 0],
    ];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const center = values[r * cols + c];
        if (center <= 0.1) {
          out[r * cols + c] = 0;
          continue;
        }
        let sum = 0;
        let weight = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const w = kernel[dr + 1][dc + 1];
            if (w === 0) continue;
            const rr = Math.min(rows - 1, Math.max(0, r + dr));
            const cc = Math.min(cols - 1, Math.max(0, c + dc));
            sum += values[rr * cols + cc] * w;
            weight += w;
          }
        }
        out[r * cols + c] = sum / weight;
      }
    }
    return out;
  }

  public getBounds() {
    return this.data.boundsXZ;
  }

  public getOrigin(): LatLon {
    return this.data.origin;
  }

  public getSource(): string {
    return this.data.source;
  }

  public xzToLatLon(x: number, z: number): LatLon {
    const lon = this.data.origin.lon + (x / (EARTH_RADIUS * this.cosOrigin)) * RAD2DEG;
    const lat = this.data.origin.lat + (-z / EARTH_RADIUS) * RAD2DEG;
    return { lat, lon };
  }

  private catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
    );
  }

  /**
   * Bicubic Catmull-Rom interpolation over real ICGC 2m LiDAR elevation at world (x, z) in meters.
   * Produces C1-smooth hills and road grade transitions with zero bilinear grid-facet creases.
   */
  public getHeight(x: number, z: number): number {
    const { minX, maxX, minZ, maxZ } = this.data.boundsXZ;
    const { cols, rows } = this.data;

    const u = Math.min(1, Math.max(0, (x - minX) / (maxX - minX)));
    const v = Math.min(1, Math.max(0, (z - minZ) / (maxZ - minZ)));

    const gx = u * (cols - 1);
    const gz = v * (rows - 1);

    const x1 = Math.floor(gx);
    const z1 = Math.floor(gz);
    const x2 = Math.min(cols - 1, x1 + 1);
    const z2 = Math.min(rows - 1, z1 + 1);

    const h11 = this.smoothed[z1 * cols + x1];
    const h21 = this.smoothed[z1 * cols + x2];
    const h12 = this.smoothed[z2 * cols + x1];
    const h22 = this.smoothed[z2 * cols + x2];
    if (h11 <= 0 && h21 <= 0 && h12 <= 0 && h22 <= 0) return 0;

    const x0 = Math.max(0, x1 - 1);
    const x3 = Math.min(cols - 1, x2 + 1);
    const z0 = Math.max(0, z1 - 1);
    const z3 = Math.min(rows - 1, z2 + 1);

    const tx = gx - x1;
    const tz = gz - z1;

    const row0 = this.catmullRom(
      this.smoothed[z0 * cols + x0],
      this.smoothed[z0 * cols + x1],
      this.smoothed[z0 * cols + x2],
      this.smoothed[z0 * cols + x3],
      tx
    );
    const row1 = this.catmullRom(
      this.smoothed[z1 * cols + x0],
      h11,
      h21,
      this.smoothed[z1 * cols + x3],
      tx
    );
    const row2 = this.catmullRom(
      this.smoothed[z2 * cols + x0],
      h12,
      h22,
      this.smoothed[z2 * cols + x3],
      tx
    );
    const row3 = this.catmullRom(
      this.smoothed[z3 * cols + x0],
      this.smoothed[z3 * cols + x1],
      this.smoothed[z3 * cols + x2],
      this.smoothed[z3 * cols + x3],
      tx
    );

    const val = Math.max(0, this.catmullRom(row0, row1, row2, row3, tz));
    // True 1:1 real-world ICGC 2m LiDAR altitude in meters (zero vertical exaggeration!)
    return val;
  }

  /**
   * Returns raw unscaled ICGC 2m LiDAR altitude in meters above sea level for HUD readout.
   */
  public getRealAltitudeMeters(x: number, z: number): number {
    return this.getHeight(x, z);
  }

  /**
   * Computes terrain surface normal via central finite differences for realistic car suspension pitch/roll.
   */
  public getNormal(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    const eps = 2.0;
    const hL = this.getHeight(x - eps, z);
    const hR = this.getHeight(x + eps, z);
    const hD = this.getHeight(x, z - eps);
    const hU = this.getHeight(x, z + eps);
    out.set(hL - hR, 2 * eps, hD - hU).normalize();
    return out;
  }
}
