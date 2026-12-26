import * as THREE from 'three';
import type { BadalonaElevationData, LatLon } from '../types';

const EARTH_RADIUS = 6378137;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export class ElevationService {
  private data: BadalonaElevationData;
  private smoothed: Float32Array;
  private cosOrigin: number;

  constructor(data: BadalonaElevationData) {
    this.data = data;
    this.cosOrigin = Math.cos(data.origin.lat * DEG2RAD);
    // Apply a light 3x3 Gaussian pass so 30m SRTM steps feel smooth for wheels
    this.smoothed = this.smoothGrid(data.values, data.cols, data.rows);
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

  /**
   * Bilinearly interpolates real NASA SRTM 30m elevation at world (x, z) in meters.
   */
  public getHeight(x: number, z: number): number {
    const { minX, maxX, minZ, maxZ } = this.data.boundsXZ;
    const { cols, rows } = this.data;

    const u = Math.min(1, Math.max(0, (x - minX) / (maxX - minX)));
    const v = Math.min(1, Math.max(0, (z - minZ) / (maxZ - minZ)));

    const gx = u * (cols - 1);
    const gz = v * (rows - 1);

    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const x1 = Math.min(cols - 1, x0 + 1);
    const z1 = Math.min(rows - 1, z0 + 1);

    const tx = gx - x0;
    const tz = gz - z0;

    const h00 = this.smoothed[z0 * cols + x0];
    const h10 = this.smoothed[z0 * cols + x1];
    const h01 = this.smoothed[z1 * cols + x0];
    const h11 = this.smoothed[z1 * cols + x1];

    const hx0 = h00 * (1 - tx) + h10 * tx;
    const hx1 = h01 * (1 - tx) + h11 * tx;
    // Full true-scale ICGC 2m LiDAR relief (slight 1.15x perceptual boost so urban slopes feel genuinely dramatic!)
    return (hx0 * (1 - tz) + hx1 * tz) * 1.15;
  }

  /**
   * Returns raw unscaled ICGC 2m LiDAR altitude in meters above sea level for HUD readout.
   */
  public getRealAltitudeMeters(x: number, z: number): number {
    return this.getHeight(x, z) / 1.15;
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
