import * as THREE from 'three';
import type { WorldChunkData } from '../types';
import { ElevationService } from './ElevationService';
import { SpatialGrid } from './SpatialGrid';
import type { SharedCityMaterials } from './SharedMaterials';
import {
  type BuiltChunk,
  type DynamicBench,
  type DynamicBusStop,
  type DynamicContainer,
  type DynamicPole,
  type DynamicTree,
  type RoadSegment,
  type StaticParkedCar,
} from './builders/ChunkMeshUtils';
import { buildBuildings } from './builders/BuildingBuilder';
import { buildRoads } from './builders/RoadBuilder';
import { buildChunkTerrain } from './builders/TerrainBuilder';
import { buildUnderpassIndex } from './builders/UnderpassHelper';
import {
  buildParksAndPlazas,
  buildPiers,
  buildRailways,
  buildTrees,
  buildWaterways,
} from './builders/NatureAndRailBuilder';
import { buildFurniture } from './builders/StreetFurnitureBuilder';
import { buildBadalonaLandmarks } from './builders/BadalonaLandmarksBuilder';

export type {
  RoadSegment,
  DynamicContainer,
  DynamicBusStop,
  DynamicTree,
  DynamicBench,
  DynamicPole,
  StaticParkedCar,
  BuiltChunk,
};

/**
 * Orchestrates building a single 1km x 1km metropolitan chunk using shared WebGL materials,
 * ICGC 2m LiDAR terrain + ICGC z=16 orthophoto, and modularized builders for buildings,
 * multi-level roads/bridges/tunnels, parks/waterways/railways/trees, and destructible street furniture.
 */
export class ChunkBuilder {
  public static build(
    data: WorldChunkData,
    chunkSize: number,
    elevation: ElevationService,
    collider: SpatialGrid,
    mats: SharedCityMaterials,
    terrainSegs = 224
  ): BuiltChunk {
    const key = `${data.cx}_${data.cz}`;
    const group = new THREE.Group();
    const ownTextures: THREE.Texture[] = [];
    const ownMaterials: THREE.Material[] = [];

    // 0. Precompute generic underpass corridors (removes 2.5D LiDAR bridge contamination under ALL overpasses!)
    const underpass = buildUnderpassIndex(data.roads, data.railways, elevation);

    // 1. Per-chunk 1km x 1km ICGC 2m LiDAR terrain patch + z=18 ICGC Orthophoto
    // Carves real open portals under highway/rail bridges AND sunken ramps for tunnels!
    const { terrainMesh, orthoTex, terrainMat } = buildChunkTerrain(
      data.cx,
      data.cz,
      chunkSize,
      elevation,
      data.roads,
      underpass,
      terrainSegs
    );
    ownTextures.push(orthoTex);
    ownMaterials.push(terrainMat);
    group.add(terrainMesh);

    // 2. Parks, Plazas & Waterways (Riu Besòs / Port de Badalona)
    buildParksAndPlazas(data, elevation, mats, group);
    buildWaterways(data, elevation, mats, group);

    // 3. Solid, mathematically outward-facing 3D Buildings (with multipolygon courtyard holes!)
    buildBuildings(data, key, elevation, collider, mats, group);

    // 4. Streets, Sidewalks, Curbs, Crosswalks, Bollards, Drivable 3D Bridges & Underground Tunnels
    const {
      drivableRoads,
      namedSegments,
      drivableSurfaces,
      dynamicContainers,
      dynamicBenches,
      dynamicPoles: roadPoles,
      staticParkedCars,
    } = buildRoads(data, key, elevation, collider, mats, group, underpass);

    // 5. Rodalies R1 & Trambesòs Railways
    buildRailways(data, elevation, mats, group);

    // 6. Piers (Pont del Petroli)
    buildPiers(data, elevation, mats, group);

    // 7. Trees (Coastal Palms + Urban Shade Trees with solid trunk colliders & shake physics)
    const dynamicTrees = buildTrees(data, key, elevation, collider, mats, group);

    // 8. Street Furniture (Traffic Lights, Glass Bus Shelters, Streetlamps, Street & Shop Signs)
    const { dynamicBusStops, dynamicPoles: furniturePoles } = buildFurniture(
      data,
      drivableRoads,
      elevation,
      collider,
      mats,
      group,
      ownTextures,
      ownMaterials
    );

    // 9. 1:1 Badalona Architectural Landmarks
    buildBadalonaLandmarks(
      data.cx,
      data.cz,
      key,
      elevation,
      collider,
      group,
      ownTextures,
      ownMaterials
    );

    return {
      key,
      cx: data.cx,
      cz: data.cz,
      group,
      ownTextures,
      ownMaterials,
      drivableRoads,
      namedSegments,
      drivableSurfaces,
      dynamicContainers,
      dynamicBusStops,
      dynamicTrees,
      dynamicBenches,
      dynamicPoles: [...roadPoles, ...furniturePoles],
      staticParkedCars,
    };
  }
}
