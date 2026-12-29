import * as THREE from 'three';
import { ElevationService } from '../ElevationService';
import { SpatialGrid } from '../SpatialGrid';
import { createAjuntamentBadalona } from './landmarks/ajuntament';
import { createAnisDelMonoMonument } from './landmarks/anisDelMono';
import { createConservatoriBadalona } from './landmarks/conservatori';
import { createEstacioRenfeBadalona } from './landmarks/estacioRenfe';
import { optimizeLandmarkGroup } from './landmarks/LandmarkHelpers';
import { createPalauOlimpic } from './landmarks/palauOlimpic';
import { createPortCapitania } from './landmarks/portCapitania';
import { createSantaMariaChurch } from './landmarks/santaMaria';
import { createTresXemeneies } from './landmarks/tresXemeneies';
import { createEscolaVentosMir } from './landmarks/ventosMir';

const batched = (fn: () => THREE.Group) => () => optimizeLandmarkGroup(fn());

export interface LandmarkReferenceImage {
  url: string;
  label: string;
  sourceUrl?: string;
}

export interface LandmarkModelSpec {
  id: string;
  name: string;
  city: string;
  location: string;
  description: string;
  cameraDist: number;
  cameraHeight: number;
  referenceImages: LandmarkReferenceImage[];
  /** Pure standalone builder centered at (0, 0, 0) with ground base at y = 0 */
  build: () => THREE.Group;
  /** Real-world map placement info (chunk cx/cz is derived from x, z automatically) */
  placement: {
    x: number;
    z: number;
    rotY: number;
    suppressRadius?: number;
  };
}

const commonsImg = (file: string, width = 800) =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${width}`;

const commonsPage = (file: string) =>
  `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`;

export const BADALONA_MODEL_SPECS: LandmarkModelSpec[] = [
  {
    id: 'ajuntament_badalona',
    name: 'Ajuntament de Badalona',
    city: 'Badalona',
    location: 'Plaça de la Vila',
    description:
      'Casa de la Vila (1859–1877, Francesc de Paula del Villar). Estilo Rundbogenstil en piedra ocre con pilastras almohadilladas, arcos de mig punt, balcones, reloj de 83,5 cm, banderas y remunta moderna (2003).',
    cameraDist: 42,
    cameraHeight: 16,
    referenceImages: [
      {
        url: commonsImg('Badalona - Casa Consistorial - Ajuntament - Francisco de Paula del Villar y Lozano - Facade.jpg'),
        sourceUrl: commonsPage('Badalona - Casa Consistorial - Ajuntament - Francisco de Paula del Villar y Lozano - Facade.jpg'),
        label: 'Fachada principal · Plaça de la Vila',
      },
      {
        url: commonsImg('19 Ajuntament de Badalona, pl. de la Vila.jpg'),
        sourceUrl: commonsPage('19 Ajuntament de Badalona, pl. de la Vila.jpg'),
        label: 'Vista de la Casa de la Vila',
      },
    ],
    build: batched(createAjuntamentBadalona),
    placement: { x: 1148.5, z: -625.2, rotY: 2.25, suppressRadius: 18.0 },
  },
  {
    id: 'estacio_renfe_badalona',
    name: 'Estació de Badalona (Renfe R1)',
    city: 'Badalona',
    location: 'Plaça Roca i Pi / Passeig Marítim',
    description:
      'Estación histórica MZA (1899, Salvador Soteras i Taberner). Tres cuerpos en obra vista de ladrillo rojo con zócalo y carreus de piedra clara, capcer con reloj, marquesina de hierro y andén Rodalies R1.',
    cameraDist: 46,
    cameraHeight: 15,
    referenceImages: [
      {
        url: commonsImg('10 Estació de Badalona, des del c. Eduard Maristany.jpg'),
        sourceUrl: commonsPage('10 Estació de Badalona, des del c. Eduard Maristany.jpg'),
        label: 'Fachada principal desde c/ Eduard Maristany',
      },
      {
        url: commonsImg('Badalona - Estación de tren.JPG'),
        sourceUrl: commonsPage('Badalona - Estación de tren.JPG'),
        label: 'Lado andenes y marquesina metálica',
      },
    ],
    build: batched(createEstacioRenfeBadalona),
    placement: { x: 1287.9, z: -181.8, rotY: -2.32, suppressRadius: 24.0 },
  },
  {
    id: 'conservatori_badalona',
    name: 'Conservatori de Música',
    city: 'Badalona',
    location: 'Pare Claret, 2 / Francesc Layret',
    description:
      'Antigua Escola d’Arts i Oficis (1927, Adolf Ruiz i Casamitjana). Fachada novecentista con esgrafiados crema, zócalo de piedra, lucernario acristalado central y torre en esquina.',
    cameraDist: 48,
    cameraHeight: 20,
    referenceImages: [
      {
        url: commonsImg('Conservatori de Música de Badalona.jpg'),
        sourceUrl: commonsPage('Conservatori de Música de Badalona.jpg'),
        label: 'Fachada en chaflán · Pare Claret',
      },
      {
        url: commonsImg('Badalona Centre Conservatori1.jpg'),
        sourceUrl: commonsPage('Badalona Centre Conservatori1.jpg'),
        label: 'Vista lateral · Antiga Escola del Treball',
      },
    ],
    build: batched(createConservatoriBadalona),
    placement: { x: 1275.4, z: -809.6, rotY: -0.76, suppressRadius: 22.0 },
  },
  {
    id: 'escola_ventos_mir',
    name: 'Grup Escolar Ventós Mir',
    city: 'Badalona',
    location: 'Passatge de Ventós Mir (BCIL)',
    description:
      'Edificio escolar novecentista (1924–1926, Adolf Ruiz i Casamitjana). Dos alas simétricas con pabellón central saliente, contraventanas verdes, arcos y tejado de teja cerámica.',
    cameraDist: 52,
    cameraHeight: 18,
    referenceImages: [
      {
        url: commonsImg('020 Grup escolar Ventós Mir, pge. Ventós Mir 27-29 (Badalona), façana av. Sant Ignasi de Loiola.jpg'),
        sourceUrl: commonsPage('020 Grup escolar Ventós Mir, pge. Ventós Mir 27-29 (Badalona), façana av. Sant Ignasi de Loiola.jpg'),
        label: 'Façana av. Sant Ignasi de Loiola',
      },
      {
        url: commonsImg('Escola Ventós Mir.JPG'),
        sourceUrl: commonsPage('Escola Ventós Mir.JPG'),
        label: 'Grup Escolar Ventós Mir',
      },
    ],
    build: batched(createEscolaVentosMir),
    placement: { x: 1018.0, z: -74.0, rotY: -2.2416, suppressRadius: 22.0 },
  },
  {
    id: 'santa_maria_badalona',
    name: 'Església de Santa Maria',
    city: 'Badalona',
    location: 'Dalt la Vila',
    description:
      'Iglesia histórica en lo alto de Dalt la Vila: sillares de piedra, contrafuertes, rosetón, tejado de teja cerámica y campanario cuadrado.',
    cameraDist: 52,
    cameraHeight: 22,
    referenceImages: [
      {
        url: commonsImg('Badalona - Església de Santa Maria i catifa de Corpus.jpg'),
        sourceUrl: commonsPage('Badalona - Església de Santa Maria i catifa de Corpus.jpg'),
        label: 'Fachada y campanario · Dalt la Vila',
      },
      {
        url: commonsImg('Badalona - Iglesia de Santa María 10.JPG'),
        sourceUrl: commonsPage('Badalona - Iglesia de Santa María 10.JPG'),
        label: 'Vista exterior de Santa Maria',
      },
    ],
    build: batched(createSantaMariaChurch),
    placement: { x: 1071.0, z: -936.0, rotY: 0.60, suppressRadius: 20.0 },
  },
  {
    id: 'palau_olimpic',
    name: 'Palau Municipal d’Esports',
    city: 'Badalona',
    location: 'Gorg · C-31',
    description:
      'Palau Olímpic (1991, Bonell & Rius): cuenco ovalado blanco con 28 costillas verticales de hormigón, planta baja acristalada y anillo azul olímpico superior.',
    cameraDist: 148,
    cameraHeight: 54,
    referenceImages: [
      {
        url: commonsImg('Olímpic de Badalona.jpg'),
        sourceUrl: commonsPage('Olímpic de Badalona.jpg'),
        label: 'Vista exterior · Palau Olímpic',
      },
      {
        url: commonsImg("Palau Municipal d'Esports P1100640.JPG"),
        sourceUrl: commonsPage("Palau Municipal d'Esports P1100640.JPG"),
        label: 'Fachada con costillas y anillo azul',
      },
    ],
    build: batched(createPalauOlimpic),
    placement: { x: -129.7, z: 196.0, rotY: 2.31, suppressRadius: 72.0 },
  },
  {
    id: 'anis_del_mono',
    name: 'Estàtua del Mico (Anís del Mono)',
    city: 'Badalona',
    location: 'Entrada Pont del Petroli',
    description:
      'Escultura en bronce sobre pedestal escalonado de piedra sosteniendo la botella clásica de Anís del Mono.',
    cameraDist: 8,
    cameraHeight: 3.8,
    referenceImages: [
      {
        url: commonsImg('Estatua Anis del Mono al Pont del Petroli de Badalona.jpg'),
        sourceUrl: commonsPage('Estatua Anis del Mono al Pont del Petroli de Badalona.jpg'),
        label: 'Estàtua del Mico · Pont del Petroli',
      },
      {
        url: commonsImg('32 Escultura Anís del Mono, de Susana Ruiz, vora el pont del Petroli (Badalona).jpg'),
        sourceUrl: commonsPage('32 Escultura Anís del Mono, de Susana Ruiz, vora el pont del Petroli (Badalona).jpg'),
        label: 'Escultura de Susana Ruiz',
      },
    ],
    build: batched(createAnisDelMonoMonument),
    placement: { x: 1083.5, z: 320.8, rotY: -0.96 },
  },
  {
    id: 'port_capitania',
    name: 'Far de Capitania',
    city: 'Badalona',
    location: 'Port de Badalona',
    description:
      'Torre faro cilíndrica blanca con franja y cúpula rojas y linterna amarilla iluminada.',
    cameraDist: 30,
    cameraHeight: 14,
    referenceImages: [
      {
        url: commonsImg('Port de Badalona - 20241117 164256.jpg'),
        sourceUrl: commonsPage('Port de Badalona - 20241117 164256.jpg'),
        label: 'Port de Badalona y bocana',
      },
    ],
    build: batched(createPortCapitania),
    placement: { x: 730.3, z: 1164.9, rotY: 2.881, suppressRadius: 15.0 },
  },
  {
    id: 'tres_xemeneies',
    name: 'Les Tres Xemeneies',
    city: 'Sant Adrià de Besòs',
    location: 'Platja del Litoral · Besòs',
    description:
      'Central Tèrmica de Sant Adrià (1973). Edificio brutalista de hormigón con tres torres-chimenea de 200 m de altura, plataformas anulares y franjas rojas y blancas de señalización aérea.',
    cameraDist: 230,
    cameraHeight: 105,
    referenceImages: [
      {
        url: commonsImg('Central Termica Badalona.jpg'),
        sourceUrl: commonsPage('Central Termica Badalona.jpg'),
        label: 'Vista litoral · Les Tres Xemeneies',
      },
      {
        url: commonsImg('Central Tèrmica de Sant Adrià P1420773.jpg'),
        sourceUrl: commonsPage('Central Tèrmica de Sant Adrià P1420773.jpg'),
        label: 'Fachada y chimeneas desde la playa',
      },
      {
        url: commonsImg('06 Central Tèrmica de Sant Adrià de Besòs, c. Eduard Maristany.jpg'),
        sourceUrl: commonsPage('06 Central Tèrmica de Sant Adrià de Besòs, c. Eduard Maristany.jpg'),
        label: 'Detalle desde c/ Eduard Maristany',
      },
    ],
    build: batched(createTresXemeneies),
    placement: { x: 130.0, z: 1932.5, rotY: 0.744, suppressRadius: 85.0 },
  },
];

/**
 * Returns true if a generic OSM/Catastro extruded building centered at (x, z)
 * falls inside a custom landmark's suppression footprint so the default box is removed.
 */
export function shouldSuppressBuildingForLandmark(x: number, z: number): boolean {
  for (const spec of BADALONA_MODEL_SPECS) {
    const r = spec.placement.suppressRadius;
    if (!r) continue;
    const dx = x - spec.placement.x;
    const dz = z - spec.placement.z;
    if (dx * dx + dz * dz <= r * r) return true;
  }
  return false;
}

/**
 * Spawns all 1:1 Badalona landmarks belonging to chunk (cx, cz), registers their
 * collision footprints in SpatialGrid, and tracks materials/textures for chunk disposal.
 */
export function buildBadalonaLandmarks(
  cx: number,
  cz: number,
  chunkKey: string,
  elevation: ElevationService,
  collider: SpatialGrid,
  group: THREE.Group,
  ownTextures: THREE.Texture[],
  ownMaterials: THREE.Material[]
): void {
  const seenMats = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  for (const spec of BADALONA_MODEL_SPECS) {
    const { x, z, rotY } = spec.placement;
    if (Math.floor(x / 1000) !== cx || Math.floor(z / 1000) !== cz) continue;
    const y = elevation.getHeight(x, z);

    const model = spec.build();
    const localBox = new THREE.Box3().setFromObject(model);
    model.position.set(x, y, z);
    model.rotation.y = rotY;
    group.add(model);

    // Register solid collision footprint in world XZ
    if (spec.id === 'anis_del_mono') {
      collider.addCircle(x, z, 1.4, chunkKey);
    } else if (!localBox.isEmpty()) {
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const localCorners: [number, number][] = [
        [localBox.min.x, localBox.min.z],
        [localBox.max.x, localBox.min.z],
        [localBox.max.x, localBox.max.z],
        [localBox.min.x, localBox.max.z],
      ];
      const worldPts: [number, number][] = localCorners.map(([lx, lz]) => [
        x + lx * cosR + lz * sinR,
        z - lx * sinR + lz * cosR,
      ]);
      collider.addBuilding(worldPts, chunkKey);
    }

    // Track per-chunk materials & textures for clean disposal on chunk unload
    model.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!seenMats.has(m)) {
          seenMats.add(m);
          ownMaterials.push(m);
        }
        const std = m as THREE.MeshStandardMaterial;
        for (const tex of [std.map, std.emissiveMap]) {
          if (tex && !seenTex.has(tex)) {
            seenTex.add(tex);
            ownTextures.push(tex);
          }
        }
      }
    });
  }
}
