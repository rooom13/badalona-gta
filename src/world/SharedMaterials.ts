import * as THREE from 'three';
import {
  BADALONA_PALETTES,
  createAsphaltTexture,
  createCoastalConcreteTexture,
  createCobbleTexture,
  createCrosswalkTexture,
  createCyclewayTexture,
  createDgtCrossingTexture,
  createDgtGiveWayTexture,
  createDgtSpeedLimitTexture,
  createDgtStopTexture,
  createFacadeTextures,
  createGroundFloorTextures,
  createMultiLaneAsphaltTexture,
  createOneWayAsphaltTexture,
  createPanotPavingTexture,
  createPlazaPanotTexture,
  createRoadDirectionSignTexture,
  createRoofTexture,
  createSauloTexture,
  createSidewalkTexture,
  createSpeedBumpTexture,
  createWoodBoardwalkTexture,
} from './Textures';

export interface SharedCityMaterials {
  groundFloor: THREE.MeshStandardMaterial;
  facades: THREE.MeshStandardMaterial[];
  allEmissiveBuildings: THREE.MeshStandardMaterial[];
  parapet: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  asphaltPlain: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  asphaltOneWay: THREE.MeshStandardMaterial;
  asphaltMulti: THREE.MeshStandardMaterial;
  panot: THREE.MeshStandardMaterial;
  plaza: THREE.MeshStandardMaterial;
  saulo: THREE.MeshStandardMaterial;
  cobble: THREE.MeshStandardMaterial;
  tramGrass: THREE.MeshStandardMaterial;
  speedBump: THREE.MeshStandardMaterial;
  highwaySignBlue: THREE.MeshStandardMaterial;
  cycleway: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  curb: THREE.MeshStandardMaterial;
  crosswalk: THREE.MeshStandardMaterial;
  structure: THREE.MeshStandardMaterial;
  tunnelLight: THREE.MeshStandardMaterial;
  park: THREE.MeshStandardMaterial;
  river: THREE.MeshStandardMaterial;
  ballast: THREE.MeshStandardMaterial;
  rail: THREE.MeshStandardMaterial;
  catenaryPole: THREE.MeshStandardMaterial;
  lampPole: THREE.MeshStandardMaterial;
  lampBulb: THREE.MeshStandardMaterial;
  bollard: THREE.MeshStandardMaterial;
  bollardBand: THREE.MeshStandardMaterial;
  treeTrunk: THREE.MeshStandardMaterial;
  treeCanopy: THREE.MeshStandardMaterial;
  palmTrunk: THREE.MeshStandardMaterial;
  palmCrown: THREE.MeshStandardMaterial;
  trafficPole: THREE.MeshStandardMaterial;
  trafficBox: THREE.MeshStandardMaterial;
  trafficRed: THREE.MeshStandardMaterial;
  trafficAmber: THREE.MeshStandardMaterial;
  trafficGreen: THREE.MeshStandardMaterial;
  busFrame: THREE.MeshStandardMaterial;
  busGlass: THREE.MeshStandardMaterial;
  busTotem: THREE.MeshStandardMaterial;
  pharmacyCross: THREE.MeshStandardMaterial;
  benchWood: THREE.MeshStandardMaterial;
  benchIron: THREE.MeshStandardMaterial;
  trashBin: THREE.MeshStandardMaterial;
  binYellow: THREE.MeshStandardMaterial;
  binBlue: THREE.MeshStandardMaterial;
  binGreen: THREE.MeshStandardMaterial;
  binGrey: THREE.MeshStandardMaterial;
  tunnelPortalDark: THREE.MeshStandardMaterial;
  treeGrate: THREE.MeshStandardMaterial;
  umbrellaCream: THREE.MeshStandardMaterial;
  umbrellaTerracotta: THREE.MeshStandardMaterial;
  parkedCarGlass: THREE.MeshStandardMaterial;
  parkedCarTaillight: THREE.MeshStandardMaterial;
  parkedCarColors: THREE.MeshStandardMaterial[];
  retainingWall: THREE.MeshStandardMaterial;
  stairsConcrete: THREE.MeshStandardMaterial;
  pitchedRoof: THREE.MeshStandardMaterial;
  signStop: THREE.MeshStandardMaterial;
  signGiveWay: THREE.MeshStandardMaterial;
  signCrossing: THREE.MeshStandardMaterial;
  signSpeed30: THREE.MeshStandardMaterial;
  signSpeed50: THREE.MeshStandardMaterial;
  signSpeed80: THREE.MeshStandardMaterial;
  gantryC31Bcn: THREE.MeshStandardMaterial;
  gantryC31Mataro: THREE.MeshStandardMaterial;
  gantryB20Bcn: THREE.MeshStandardMaterial;
  gantryB20Mataro: THREE.MeshStandardMaterial;
  gantryB10Bcn: THREE.MeshStandardMaterial;
  gantryB10Besos: THREE.MeshStandardMaterial;
}

/**
 * Creates a single shared set of WebGL materials reused across all streaming 1km x 1km chunks.
 * Guarantees zero redundant shader compilations and instant Day/Sunset/Night updates!
 */
export function createSharedCityMaterials(): SharedCityMaterials {
  const gfTex = createGroundFloorTextures();
  const groundFloor = new THREE.MeshStandardMaterial({
    map: gfTex.map,
    emissiveMap: gfTex.emissiveMap,
    emissive: new THREE.Color('#ffcf86'),
    emissiveIntensity: 0.08,
    roughnessMap: gfTex.roughnessMap,
    bumpMap: gfTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.78,
    metalness: 0.12,
  });

  const facades = BADALONA_PALETTES.map((pal, idx) => {
    const tex = createFacadeTextures(pal, idx);
    return new THREE.MeshStandardMaterial({
      map: tex.map,
      emissiveMap: tex.emissiveMap,
      emissive: new THREE.Color('#ffcf86'),
      emissiveIntensity: 0.04,
      roughnessMap: tex.roughnessMap,
      bumpMap: tex.bumpMap,
      bumpScale: 0.18,
      roughness: 0.82,
      metalness: 0.08,
    });
  });

  const panotTex = createPanotPavingTexture();

  return {
    groundFloor,
    facades,
    allEmissiveBuildings: [groundFloor, ...facades],
    // Bug #2 fix: DoubleSide on parapets so inner rooftop walls are always visible from above!
    parapet: new THREE.MeshStandardMaterial({
      color: '#b8afa2',
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    roof: new THREE.MeshStandardMaterial({
      map: createRoofTexture(),
      roughness: 0.9,
      metalness: 0.04,
    }),
    asphaltPlain: new THREE.MeshStandardMaterial({
      color: '#343b45',
      roughness: 0.84,
      metalness: 0.07,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      map: createAsphaltTexture(),
      roughness: 0.82,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    asphaltOneWay: new THREE.MeshStandardMaterial({
      map: createOneWayAsphaltTexture(),
      roughness: 0.84,
      metalness: 0.07,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    asphaltMulti: new THREE.MeshStandardMaterial({
      map: createMultiLaneAsphaltTexture(),
      roughness: 0.8,
      metalness: 0.09,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    panot: new THREE.MeshStandardMaterial({
      map: panotTex,
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    plaza: new THREE.MeshStandardMaterial({
      map: createPlazaPanotTexture(),
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    saulo: new THREE.MeshStandardMaterial({
      map: createSauloTexture(),
      roughness: 0.94,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    cobble: new THREE.MeshStandardMaterial({
      map: createCobbleTexture(),
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    tramGrass: new THREE.MeshStandardMaterial({
      color: '#4a7c3f',
      roughness: 0.94,
      metalness: 0.02,
    }),
    speedBump: new THREE.MeshStandardMaterial({
      map: createSpeedBumpTexture(),
      roughness: 0.72,
      metalness: 0.08,
    }),
    highwaySignBlue: new THREE.MeshStandardMaterial({
      color: '#0055a5',
      roughness: 0.4,
      metalness: 0.25,
    }),
    cycleway: new THREE.MeshStandardMaterial({
      map: createCyclewayTexture(),
      roughness: 0.85,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    concrete: new THREE.MeshStandardMaterial({
      map: createCoastalConcreteTexture(),
      roughness: 0.86,
      metalness: 0.04,
    }),
    wood: new THREE.MeshStandardMaterial({
      map: createWoodBoardwalkTexture(),
      roughness: 0.88,
      metalness: 0.03,
    }),
    sidewalk: new THREE.MeshStandardMaterial({
      map: createSidewalkTexture(),
      roughness: 0.9,
      metalness: 0.02,
    }),
    curb: new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.82,
    }),
    crosswalk: new THREE.MeshStandardMaterial({
      map: createCrosswalkTexture(),
      transparent: true,
      roughness: 0.75,
      depthWrite: false,
    }),
    structure: new THREE.MeshStandardMaterial({
      color: '#9ca3af',
      roughness: 0.88,
      metalness: 0.08,
    }),
    tunnelLight: new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: new THREE.Color('#fbbf24'),
      emissiveIntensity: 2.2,
    }),
    park: new THREE.MeshStandardMaterial({
      color: '#5ea84f',
      roughness: 0.92,
      metalness: 0.02,
      transparent: true,
      opacity: 0.78,
    }),
    river: new THREE.MeshStandardMaterial({
      color: '#1b6d85',
      roughness: 0.22,
      metalness: 0.35,
      transparent: true,
      opacity: 0.88,
    }),
    ballast: new THREE.MeshStandardMaterial({ color: '#6b655e', roughness: 0.95 }),
    rail: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.85 }),
    catenaryPole: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.55, metalness: 0.65 }),
    lampPole: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6, metalness: 0.5 }),
    lampBulb: new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: new THREE.Color('#ffaa44'),
      emissiveIntensity: 0.1,
    }),
    bollard: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.6 }),
    bollardBand: new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: new THREE.Color('#facc15'),
      emissiveIntensity: 0.35,
    }),
    treeTrunk: new THREE.MeshStandardMaterial({ color: '#6b513e', roughness: 0.94 }),
    treeCanopy: new THREE.MeshStandardMaterial({ color: '#4a9b40', roughness: 0.84 }),
    palmTrunk: new THREE.MeshStandardMaterial({ color: '#8a7058', roughness: 0.94 }),
    palmCrown: new THREE.MeshStandardMaterial({ color: '#58a83e', roughness: 0.82 }),
    trafficPole: new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.5, metalness: 0.65 }),
    trafficBox: new THREE.MeshStandardMaterial({ color: '#181c22', roughness: 0.6 }),
    trafficRed: new THREE.MeshStandardMaterial({
      color: '#450a0a',
      emissive: new THREE.Color('#ef4444'),
      emissiveIntensity: 0.1,
    }),
    trafficAmber: new THREE.MeshStandardMaterial({
      color: '#451a03',
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 0.1,
    }),
    trafficGreen: new THREE.MeshStandardMaterial({
      color: '#052e16',
      emissive: new THREE.Color('#22c55e'),
      emissiveIntensity: 2.5,
    }),
    busFrame: new THREE.MeshStandardMaterial({ color: '#24303f', roughness: 0.34, metalness: 0.76 }),
    busGlass: new THREE.MeshPhysicalMaterial({
      color: '#c4ecff',
      transparent: true,
      opacity: 0.48,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    busTotem: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.34, metalness: 0.16 }),
    pharmacyCross: new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: new THREE.Color('#22c55e'),
      emissiveIntensity: 2.2,
    }),
    benchWood: new THREE.MeshStandardMaterial({ color: '#8c5832', roughness: 0.82 }),
    benchIron: new THREE.MeshStandardMaterial({ color: '#1e242b', roughness: 0.5, metalness: 0.65 }),
    trashBin: new THREE.MeshStandardMaterial({ color: '#27303a', roughness: 0.55, metalness: 0.4 }),
    binYellow: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.5 }),
    binBlue: new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.5 }),
    binGreen: new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.5 }),
    binGrey: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.6 }),
    tunnelPortalDark: new THREE.MeshStandardMaterial({ color: '#090d14', roughness: 0.95 }),
    treeGrate: new THREE.MeshStandardMaterial({ color: '#272c33', roughness: 0.8, metalness: 0.45 }),
    umbrellaCream: new THREE.MeshStandardMaterial({ color: '#f4ece0', roughness: 0.85, side: THREE.DoubleSide }),
    umbrellaTerracotta: new THREE.MeshStandardMaterial({ color: '#a84a38', roughness: 0.85, side: THREE.DoubleSide }),
    parkedCarGlass: new THREE.MeshStandardMaterial({ color: '#111b28', roughness: 0.12, metalness: 0.78 }),
    parkedCarTaillight: new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.34, metalness: 0.15 }),
    parkedCarColors: [
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.55 }),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.28, metalness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.25, metalness: 0.65 }),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.3, metalness: 0.58 }),
      new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.28, metalness: 0.55 }),
      new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.28, metalness: 0.55 }),
    ],
    retainingWall: new THREE.MeshStandardMaterial({
      color: '#8e8b82',
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    stairsConcrete: new THREE.MeshStandardMaterial({
      color: '#c2bdb4',
      roughness: 0.88,
      metalness: 0.04,
    }),
    pitchedRoof: new THREE.MeshStandardMaterial({
      color: '#a65338',
      roughness: 0.86,
      metalness: 0.04,
    }),
    signStop: new THREE.MeshStandardMaterial({
      map: createDgtStopTexture(),
      transparent: true,
      alphaTest: 0.45,
      roughness: 0.32,
      metalness: 0.15,
      side: THREE.FrontSide,
    }),
    signGiveWay: new THREE.MeshStandardMaterial({
      map: createDgtGiveWayTexture(),
      transparent: true,
      alphaTest: 0.45,
      roughness: 0.32,
      metalness: 0.15,
      side: THREE.FrontSide,
    }),
    signCrossing: new THREE.MeshStandardMaterial({
      map: createDgtCrossingTexture(),
      roughness: 0.32,
      metalness: 0.15,
      side: THREE.FrontSide,
    }),
    signSpeed30: new THREE.MeshStandardMaterial({
      map: createDgtSpeedLimitTexture(30),
      transparent: true,
      alphaTest: 0.45,
      roughness: 0.32,
      metalness: 0.15,
      side: THREE.FrontSide,
    }),
    signSpeed50: new THREE.MeshStandardMaterial({
      map: createDgtSpeedLimitTexture(50),
      transparent: true,
      alphaTest: 0.45,
      roughness: 0.32,
      metalness: 0.15,
      side: THREE.FrontSide,
    }),
    signSpeed80: new THREE.MeshStandardMaterial({
      map: createDgtSpeedLimitTexture(80),
      transparent: true,
      alphaTest: 0.45,
      roughness: 0.32,
      metalness: 0.15,
      side: THREE.FrontSide,
    }),
    gantryC31Bcn: (() => {
      const tex = createRoadDirectionSignTexture('C-31', 'Barcelona · Sant Adrià', true, 'down');
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.12,
      });
    })(),
    gantryC31Mataro: (() => {
      const tex = createRoadDirectionSignTexture('C-31', 'Badalona Centre · Mataró', true, 'down');
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.12,
      });
    })(),
    gantryB20Bcn: (() => {
      const tex = createRoadDirectionSignTexture('B-20', 'Ronda de Dalt · Barcelona', true, 'down');
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.12,
      });
    })(),
    gantryB20Mataro: (() => {
      const tex = createRoadDirectionSignTexture('B-20', 'Montigalà · Can Ruti · Mataró', true, 'down');
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.12,
      });
    })(),
    gantryB10Bcn: (() => {
      const tex = createRoadDirectionSignTexture('B-10', 'Ronda Litoral · Barcelona · Fòrum', true, 'down');
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.12,
      });
    })(),
    gantryB10Besos: (() => {
      const tex = createRoadDirectionSignTexture('B-10', 'Ronda Litoral · Sant Adrià · C-31', true, 'down');
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.12,
      });
    })(),
  };
}
