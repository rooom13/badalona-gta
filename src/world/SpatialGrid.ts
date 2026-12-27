export interface BuildingCollider {
  chunkKey: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  pts: [number, number][];
}

export interface CircleCollider {
  chunkKey: string;
  x: number;
  z: number;
  radius: number;
}

/**
 * Chunk-aware spatial hash grid indexing building polygons & tree trunks for O(1) collision resolution
 * and clean unloading when streaming across the 52 km² metropolitan area.
 */
export class SpatialGrid {
  private cellSize = 40;
  private cells = new Map<string, BuildingCollider[]>();
  private circleCells = new Map<string, CircleCollider[]>();
  private chunkCells = new Map<string, Set<string>>();

  private key(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  public addBuilding(pts: [number, number][], chunkKey = 'global'): void {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const collider: BuildingCollider = { chunkKey, minX, maxX, minZ, maxZ, pts };
    const cx0 = Math.floor(minX / this.cellSize);
    const cx1 = Math.floor(maxX / this.cellSize);
    const cz0 = Math.floor(minZ / this.cellSize);
    const cz1 = Math.floor(maxZ / this.cellSize);

    let touched = this.chunkCells.get(chunkKey);
    if (!touched) {
      touched = new Set();
      this.chunkCells.set(chunkKey, touched);
    }

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = this.key(cx, cz);
        let list = this.cells.get(k);
        if (!list) {
          list = [];
          this.cells.set(k, list);
        }
        list.push(collider);
        touched.add(k);
      }
    }
  }

  public addCircle(x: number, z: number, radius: number, chunkKey = 'global'): void {
    const collider: CircleCollider = { chunkKey, x, z, radius };
    const cx0 = Math.floor((x - radius) / this.cellSize);
    const cx1 = Math.floor((x + radius) / this.cellSize);
    const cz0 = Math.floor((z - radius) / this.cellSize);
    const cz1 = Math.floor((z + radius) / this.cellSize);

    let touched = this.chunkCells.get(chunkKey);
    if (!touched) {
      touched = new Set();
      this.chunkCells.set(chunkKey, touched);
    }

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = this.key(cx, cz);
        let list = this.circleCells.get(k);
        if (!list) {
          list = [];
          this.circleCells.set(k, list);
        }
        list.push(collider);
        touched.add(k);
      }
    }
  }

  public removeChunk(chunkKey: string): void {
    const touched = this.chunkCells.get(chunkKey);
    if (!touched) return;
    for (const k of touched) {
      const list = this.cells.get(k);
      if (list) {
        const filtered = list.filter((c) => c.chunkKey !== chunkKey);
        if (filtered.length === 0) this.cells.delete(k);
        else this.cells.set(k, filtered);
      }
      const cList = this.circleCells.get(k);
      if (cList) {
        const filteredC = cList.filter((c) => c.chunkKey !== chunkKey);
        if (filteredC.length === 0) this.circleCells.delete(k);
        else this.circleCells.set(k, filteredC);
      }
    }
    this.chunkCells.delete(chunkKey);
  }

  public resolveCircle(
    x: number,
    z: number,
    radius: number
  ): { x: number; z: number; hit: boolean; nx: number; nz: number } {
    const cx0 = Math.floor((x - radius) / this.cellSize);
    const cx1 = Math.floor((x + radius) / this.cellSize);
    const cz0 = Math.floor((z - radius) / this.cellSize);
    const cz1 = Math.floor((z + radius) / this.cellSize);

    let outX = x;
    let outZ = z;
    let hit = false;
    let nx = 0;
    let nz = 0;
    const checked = new Set<BuildingCollider>();
    const checkedCircles = new Set<CircleCollider>();

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = this.key(cx, cz);
        const cList = this.circleCells.get(k);
        if (cList) {
          for (const c of cList) {
            if (checkedCircles.has(c)) continue;
            checkedCircles.add(c);
            const dx = outX - c.x;
            const dz = outZ - c.z;
            const minR = radius + c.radius;
            const dSq = dx * dx + dz * dz;
            if (dSq < minR * minR) {
              const dist = Math.sqrt(dSq) || 0.001;
              const cnx = dx / dist;
              const cnz = dz / dist;
              outX = c.x + cnx * minR;
              outZ = c.z + cnz * minR;
              hit = true;
              nx = cnx;
              nz = cnz;
            }
          }
        }

        const list = this.cells.get(k);
        if (!list) continue;
        for (const b of list) {
          if (checked.has(b)) continue;
          checked.add(b);

          if (
            outX + radius < b.minX ||
            outX - radius > b.maxX ||
            outZ + radius < b.minZ ||
            outZ - radius > b.maxZ
          ) {
            continue;
          }

          const pts = b.pts;
          const n = pts.length;
          let bestDistSq = Infinity;
          let bestPx = outX;
          let bestPz = outZ;

          for (let i = 0; i < n; i++) {
            const [ax, az] = pts[i];
            const [bx, bz] = pts[(i + 1) % n];
            const abx = bx - ax;
            const abz = bz - az;
            const lenSq = abx * abx + abz * abz;
            let t = 0;
            if (lenSq > 1e-6) {
              t = ((outX - ax) * abx + (outZ - az) * abz) / lenSq;
              t = Math.max(0, Math.min(1, t));
            }
            const px = ax + t * abx;
            const pz = az + t * abz;
            const dx = outX - px;
            const dz = outZ - pz;
            const dSq = dx * dx + dz * dz;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestPx = px;
              bestPz = pz;
            }
          }

          const inside = this.pointInPolygon(outX, outZ, pts);
          if (inside || bestDistSq < radius * radius) {
            const dist = Math.sqrt(bestDistSq);
            let dx = outX - bestPx;
            let dz = outZ - bestPz;
            if (dist < 1e-5) {
              dx = outX - (b.minX + b.maxX) * 0.5;
              dz = outZ - (b.minZ + b.maxZ) * 0.5;
              const l = Math.hypot(dx, dz) || 1;
              dx /= l;
              dz /= l;
            } else {
              dx /= dist;
              dz /= dist;
            }

            if (inside) {
              outX = bestPx - dx * radius;
              outZ = bestPz - dz * radius;
              nx = -dx;
              nz = -dz;
            } else {
              const push = radius - dist;
              outX += dx * push;
              outZ += dz * push;
              nx = dx;
              nz = dz;
            }
            hit = true;
          }
        }
      }
    }

    return { x: outX, z: outZ, hit, nx, nz };
  }

  private pointInPolygon(x: number, z: number, pts: [number, number][]): boolean {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0];
      const zi = pts[i][1];
      const xj = pts[j][0];
      const zj = pts[j][1];
      const intersect =
        zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }
}
