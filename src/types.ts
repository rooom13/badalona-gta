export interface LatLon {
  lat: number;
  lon: number;
}

export interface OSMBuilding {
  p: [number, number][];
  holes?: [number, number][][];
  h: number;
  lv?: number;
  mh?: number;
  t?: string;
  rs?: string;
  c?: string;
  rc?: string;
  n?: string;
}

export interface OSMRoad {
  p: [number, number][];
  t: string;
  n?: string;
  l?: number;
  o?: number;
  rb?: number;
  s?: string;
  br?: number;
  tu?: number;
  ly?: number;
}

export interface OSMRailway {
  p: [number, number][];
  k?: string; // rail | tram | light_rail
  br?: number;
  tu?: number;
  ly?: number;
}

export interface OSMWaterway {
  p: [number, number][];
  a: number; // 1 = area polygon, 0 = river polyline
  w?: number;
  n?: string;
}

export interface OSMPlaza {
  p: [number, number][];
  n?: string;
  s?: string;
}

export interface OSMBusStop {
  x: number;
  z: number;
  n: string;
}

export interface OSMVenue {
  x: number;
  z: number;
  n: string;
  k: string;
}

export interface OSMPark {
  p: [number, number][];
  n?: string;
}

export interface OSMPier {
  p: [number, number][];
  n?: string;
}

export interface WorldChunkData {
  cx: number;
  cz: number;
  buildings: OSMBuilding[];
  roads: OSMRoad[];
  plazas: OSMPlaza[];
  railways: OSMRailway[];
  waterways: OSMWaterway[];
  parks: OSMPark[];
  piers: OSMPier[];
  trees: [number, number][];
  signals: [number, number][];
  busStops: OSMBusStop[];
  venues: OSMVenue[];
}

export interface WorldManifestChunkInfo {
  cx: number;
  cz: number;
  file: string;
  buildings: number;
  roads: number;
  bytes: number;
}

export interface WorldManifest {
  origin: LatLon;
  bbox: {
    south: number;
    west: number;
    north: number;
    east: number;
  };
  boundsXZ: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  chunkSize: number;
  stats: {
    chunks: number;
    buildings: number;
    roads: number;
    plazas: number;
    railways: number;
    waterways: number;
    signals: number;
    busStops: number;
    venues: number;
    trees: number;
    totalMB: number;
  };
  chunks: Record<string, WorldManifestChunkInfo>;
  highways: { p: [number, number][]; t: string; br?: number; tu?: number }[];
  waterways: OSMWaterway[];
}

export interface BadalonaElevationData {
  source: string;
  origin: LatLon;
  boundsXZ: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  boundsLatLon: {
    minLat: number;
    maxLat: number;
    minLon: number;
    maxLon: number;
  };
  cols: number;
  rows: number;
  minElev: number;
  maxElev: number;
  values?: number[];
  pngFile?: string;
  scale?: number;
}

export type TimeOfDay = 'day' | 'sunset' | 'night';
export type CameraMode = 'chase' | 'cockpit' | 'eagle';

export interface TeleportLocation {
  id: string;
  label: string;
  x: number;
  z: number;
  heading: number;
}
