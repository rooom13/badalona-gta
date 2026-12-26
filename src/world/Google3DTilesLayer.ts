import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer';
import type { LatLon } from '../types';

const WGS84_A = 6378137.0;
const WGS84_E2 = 0.00669437999014;

/**
 * Computes the ECEF -> local ENU (Three.js Y-up, +X East, -Z North) transformation matrix
 * so Google Photorealistic 3D Tiles align 1:1 with our Badalona metric coordinate system!
 */
function createECEFToLocalENUMatrix(origin: LatLon, altOffset = 0): THREE.Matrix4 {
  const lat = THREE.MathUtils.degToRad(origin.lat);
  const lon = THREE.MathUtils.degToRad(origin.lon);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);

  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  const x0 = (N + altOffset) * cosLat * cosLon;
  const y0 = (N + altOffset) * cosLat * sinLon;
  const z0 = (N * (1 - WGS84_E2) + altOffset) * sinLat;

  // ENU basis vectors in ECEF:
  // East (+X in Three.js)
  const east = new THREE.Vector3(-sinLon, cosLon, 0);
  // Up (+Y in Three.js)
  const up = new THREE.Vector3(cosLat * cosLon, cosLat * sinLon, sinLat);
  // South (+Z in Three.js, since North is -Z!)
  const south = new THREE.Vector3(sinLat * cosLon, sinLat * sinLon, -cosLat);

  const rot = new THREE.Matrix4().makeBasis(east, up, south).transpose();
  const trans = new THREE.Matrix4().makeTranslation(-x0, -y0, -z0);
  return rot.multiply(trans);
}

/**
 * Optional Google Photorealistic 3D Tiles layer powered by `3d-tiles-renderer`.
 * Streams real 3D photogrammetric buildings & terrain of Badalona, Santa Coloma,
 * Sant Adrià & Montgat directly over our physics engine when a Google Maps API key is provided.
 */
export class Google3DTilesLayer {
  public readonly group = new THREE.Group();
  public active = false;
  private tilesRenderer: TilesRenderer | null = null;
  private origin: LatLon;

  constructor(origin: LatLon) {
    this.origin = origin;
    this.group.visible = false;
  }

  public enable(apiKey: string, camera: THREE.Camera, renderer: THREE.WebGLRenderer) {
    if (this.tilesRenderer) {
      this.active = true;
      this.group.visible = true;
      return;
    }

    const url = `https://tile.googleapis.com/v1/3dtiles/root.json?key=${encodeURIComponent(apiKey)}`;
    const tiles = new TilesRenderer(url);
    tiles.setCamera(camera);
    tiles.setResolutionFromRenderer(camera, renderer);
    tiles.errorTarget = 8;

    // Align Google's WGS84 ECEF globe tiles to our local Badalona (0, 0, 0) ENU origin!
    // Geoid undulation in Barcelona/Badalona is ~+49m ellipsoidal vs orthometric sea level
    const ecefToEnu = createECEFToLocalENUMatrix(this.origin, 49.0);
    tiles.group.matrixAutoUpdate = false;
    tiles.group.matrix.copy(ecefToEnu);
    tiles.group.matrixWorldNeedsUpdate = true;

    this.tilesRenderer = tiles;
    this.group.add(tiles.group);
    this.active = true;
    this.group.visible = true;
  }

  public disable() {
    this.active = false;
    this.group.visible = false;
  }

  public update(camera: THREE.Camera, renderer: THREE.WebGLRenderer) {
    if (!this.active || !this.tilesRenderer) return;
    this.tilesRenderer.setCamera(camera);
    this.tilesRenderer.setResolutionFromRenderer(camera, renderer);
    camera.updateMatrixWorld();
    this.tilesRenderer.update();
  }
}
