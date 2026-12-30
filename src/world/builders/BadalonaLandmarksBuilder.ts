import * as THREE from 'three';
import { ElevationService } from '../ElevationService';
import { SpatialGrid } from '../SpatialGrid';
import { createAjuntamentBadalona } from './landmarks/ajuntament';
import { createAnisDelMonoMonument } from './landmarks/anisDelMono';
import { createCaci } from './landmarks/caci';
import { createCaLarnusCanSolei } from './landmarks/caLarnusCanSolei';
import { createCanCanyado } from './landmarks/canCanyado';
import { createCanCasacuberta } from './landmarks/canCasacuberta';
import { createCanMiravitges } from './landmarks/canMiravitges';
import { createCanRuti } from './landmarks/canRuti';
import { createCasaEnricPavillard } from './landmarks/casaEnricPavillard';
import { createCasaPereBusquets } from './landmarks/casaPereBusquets';
import { createCentreCulturalElCarme } from './landmarks/centreCulturalElCarme';
import { createCasesModernistesRambla } from './landmarks/casesModernistesRambla';
import { createCastellGodmar } from './landmarks/castellGodmar';
import { createConservatoriBadalona } from './landmarks/conservatori';
import { createElCircol } from './landmarks/elCircol';
import { createEscorxador } from './landmarks/escorxador';
import { createEstacioRenfeBadalona } from './landmarks/estacioRenfe';
import { createFabricaAnisMono } from './landmarks/fabricaAnisMono';
import { createLaLlauna } from './landmarks/laLlauna';
import { optimizeLandmarkGroup } from './landmarks/LandmarkHelpers';
import { createMagicBadalona } from './landmarks/magicBadalona';
import { createMaristes } from './landmarks/maristes';
import { createMaristesPlana } from './landmarks/maristesPlana';
import { createMercatMaignon } from './landmarks/mercatMaignon';
import { createMercatMaignonNou } from './landmarks/mercatMaignonNou';
import { createMuseuBadalona } from './landmarks/museuBadalona';
import { createPalauOlimpic } from './landmarks/palauOlimpic';
import { createPiscinaMunicipal } from './landmarks/piscinaMunicipal';
import { createPontDelPetroli } from './landmarks/pontDelPetroli';
import { createPortCapitania } from './landmarks/portCapitania';
import { createSantJeroniMurtra } from './landmarks/santJeroniMurtra';
import { createSantJosep } from './landmarks/santJosep';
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
    suppressAnyVertex?: boolean;
    /** Optional ground-level [width, depth] collider override (avoids overhanging balconies/eaves) */
    colliderSize?: [number, number];
    /** Optional multi-box collider decomposition in local landmark space for L/U/complex volumes */
    colliderBoxes?: { x: number; z: number; w: number; d: number; rotY?: number }[];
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
    placement: { x: 1178.4, z: -649.8, rotY: -0.8223, suppressRadius: 16.0, colliderSize: [20.9, 18.7] },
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
    placement: { x: 1275.4, z: -809.6, rotY: -0.76, suppressRadius: 15.0 },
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
    name: 'Edifici de Capitania i Far',
    city: 'Badalona',
    location: 'Port de Badalona',
    description:
      'Edifici de Capitania Marítima (2005) junto a la torre faro cilíndrica blanca con franja y cúpula rojas.',
    cameraDist: 42,
    cameraHeight: 16,
    referenceImages: [
      {
        url: commonsImg('Puerto de Badalona - 2012 - panoramio (5).jpg'),
        sourceUrl: commonsPage('Puerto de Badalona - 2012 - panoramio (5).jpg'),
        label: 'Edifici de Capitania i moll',
      },
      {
        url: commonsImg('Port de Badalona - 20241117 164256.jpg'),
        sourceUrl: commonsPage('Port de Badalona - 20241117 164256.jpg'),
        label: 'Port de Badalona y bocana',
      },
    ],
    build: batched(createPortCapitania),
    placement: { x: 730.3, z: 1164.9, rotY: 2.881, suppressRadius: 18.0 },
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
  {
    id: 'sant_josep',
    name: 'Església de Sant Josep',
    city: 'Badalona',
    location: 'Plaça de Sant Josep · Centre',
    description:
      'Iglesia parroquial de Sant Josep (1920–1945, Joan Amigó i Barriga), templo historicista de obra vista con campanario y aguja.',
    cameraDist: 56,
    cameraHeight: 22,
    referenceImages: [
      {
        url: commonsImg('Badalona - Church of Sant Josep - Joan Amigó i Barriga.jpg'),
        sourceUrl: commonsPage('Badalona - Church of Sant Josep - Joan Amigó i Barriga.jpg'),
        label: 'Església de Sant Josep · Fachada principal',
      },
      {
        url: commonsImg('024 Església de Sant Josep (Badalona), façana av. Sant Ignasi de Loiola.jpg'),
        sourceUrl: commonsPage('024 Església de Sant Josep (Badalona), façana av. Sant Ignasi de Loiola.jpg'),
        label: 'Façana av. Sant Ignasi de Loiola',
      },
      {
        url: commonsImg('025 Església de Sant Josep (Badalona), campanar.jpg'),
        sourceUrl: commonsPage('025 Església de Sant Josep (Badalona), campanar.jpg'),
        label: 'Campanar de Sant Josep',
      },
    ],
    build: batched(createSantJosep),
    placement: { x: 986.9, z: -122.6, rotY: -2.254, suppressRadius: 32.0 },
  },
  {
    id: 'piscina_municipal',
    name: 'Piscina Municipal Mireia Belmonte',
    city: 'Badalona',
    location: 'Passeig Marítim / Estació',
    description:
      'Piscina Municipal de Badalona Mireia Belmonte: complejo acuático cubierto frente al mar junto a la estación.',
    cameraDist: 62,
    cameraHeight: 22,
    referenceImages: [
      {
        url: commonsImg('District 1, Badalona.jpg'),
        sourceUrl: commonsPage('District 1, Badalona.jpg'),
        label: 'Piscina Municipal · Façana mural',
      },
      {
        url: commonsImg('CN Badalona.jpg'),
        sourceUrl: commonsPage('CN Badalona.jpg'),
        label: 'Piscina Municipal · Façana marítima',
      },
    ],
    build: batched(createPiscinaMunicipal),
    placement: { x: 1372.6, z: -186.7, rotY: -2.255, suppressRadius: 28.0 },
  },
  {
    id: 'la_llauna',
    name: 'Institut La Llauna',
    city: 'Badalona',
    location: 'c/ de Sagunt, 5 / Indústria / Eduard Maristany',
    description:
      'Antigua fábrica de envases metálicos ("La Llauna", 1906, Joan Amigó i Barriga) rehabilitada en instituto por Pinós y Miralles.',
    cameraDist: 78,
    cameraHeight: 24,
    referenceImages: [
      {
        url: commonsImg('Badalona - La Llauna, Fàbrica Gottardo de Andreis - Joan Amigó Barriga - 1909.jpg'),
        sourceUrl: commonsPage('Badalona - La Llauna, Fàbrica Gottardo de Andreis - Joan Amigó Barriga - 1909.jpg'),
        label: 'La Llauna · Fàbrica Gottardo de Andreis',
      },
    ],
    build: batched(createLaLlauna),
    placement: { x: 961.5, z: 171.2, rotY: -0.731, suppressRadius: 16.0 },
  },
  {
    id: 'maristes',
    name: 'Col·legi Maristes (Dalt la Vila)',
    city: 'Badalona',
    location: 'c/ del Pare Claret / Guillem de Montcada',
    description:
      'Histórico colegio en el Centre / Dalt la Vila con patio escolar y fachada clásica de ladrillo y estuco.',
    cameraDist: 64,
    cameraHeight: 22,
    referenceImages: [
      {
        url: commonsImg('Col·legi del Sagrat Cor.jpg'),
        sourceUrl: commonsPage('Col·legi del Sagrat Cor.jpg'),
        label: 'Fachada clásica',
      },
      {
        url: commonsImg('Col·legi del Sagrat Cor-2.jpg'),
        sourceUrl: commonsPage('Col·legi del Sagrat Cor-2.jpg'),
        label: 'Vista lateral',
      },
    ],
    build: batched(createMaristes),
    placement: { x: 1239.6, z: -782.8, rotY: -0.812, suppressRadius: 28.0 },
  },
  {
    id: 'maristes_plana',
    name: 'Col·legi Maristes Champagnat (La Plana)',
    city: 'Badalona',
    location: 'c/ del Dos de Maig, 67 / Plaça de la Plana',
    description:
      'Edificio escolar histórico de los Maristes Champagnat junto a la Plaça de la Plana en el Centre de Badalona.',
    cameraDist: 56,
    cameraHeight: 20,
    referenceImages: [
      {
        url: commonsImg('Badalona - looking on Carrer del Dos de Maig toward Plaça de Pompeu Fabra.jpg'),
        sourceUrl: commonsPage('Badalona - looking on Carrer del Dos de Maig toward Plaça de Pompeu Fabra.jpg'),
        label: 'Carrer del Dos de Maig',
      },
    ],
    build: batched(createMaristesPlana),
    placement: { x: 915.3, z: -369.9, rotY: 2.2669, suppressRadius: 24.0 },
  },
  {
    id: 'fabrica_anis_mono',
    name: 'Fàbrica d’Anís del Mono',
    city: 'Badalona',
    location: 'c/ d’Eduard Maristany, 115',
    description:
      'Conjunto fabril modernista (1868–1870, Bosch i Grau): fachada de obra vista roja, patio con alambiques y alta chimenea industrial.',
    cameraDist: 58,
    cameraHeight: 22,
    referenceImages: [
      {
        url: commonsImg("33 Fàbrica d'Anís del Mono (Badalona), des del pont del Petroli.jpg"),
        sourceUrl: commonsPage("33 Fàbrica d'Anís del Mono (Badalona), des del pont del Petroli.jpg"),
        label: "Fàbrica d'Anís del Mono · Vista desde el Pont del Petroli",
      },
      {
        url: commonsImg("52 Fàbrica d'Anís del Mono (Badalona), façana de l'av. Eduard Maristany 115.jpg"),
        sourceUrl: commonsPage("52 Fàbrica d'Anís del Mono (Badalona), façana de l'av. Eduard Maristany 115.jpg"),
        label: "Façana de l'av. Eduard Maristany, 115",
      },
    ],
    build: batched(createFabricaAnisMono),
    placement: { x: 1083.7, z: 202.4, rotY: -2.166, suppressRadius: 30.0 },
  },
  {
    id: 'pont_del_petroli',
    name: 'Pont del Petroli',
    city: 'Badalona',
    location: 'Platja del Pont del Petroli',
    description:
      'Icónico pantalán de hormigón de 250 m sobre pilotes adentrándose en el Mediterráneo con plataforma mirador en T.',
    cameraDist: 170,
    cameraHeight: 45,
    referenceImages: [
      {
        url: commonsImg('Pont del Petroli, Badalona.JPG'),
        sourceUrl: commonsPage('Pont del Petroli, Badalona.JPG'),
        label: 'Pont del Petroli · Vista general',
      },
      {
        url: commonsImg('El Pont del petroli, Badalona.JPG'),
        sourceUrl: commonsPage('El Pont del petroli, Badalona.JPG'),
        label: 'Pont del Petroli · Plataforma mirador',
      },
    ],
    build: batched(createPontDelPetroli),
    placement: { x: 1087.9, z: 323.6, rotY: -0.57 },
  },
  {
    id: 'museu_badalona',
    name: 'Museu de Badalona (Baetulo)',
    city: 'Badalona',
    location: 'Plaça de l’Assemblea de Catalunya',
    description:
      'Edificio del Museu de Badalona sobre los restos arqueológicos de la ciudad romana de Baetulo (termas y decumanus).',
    cameraDist: 48,
    cameraHeight: 18,
    referenceImages: [
      {
        url: commonsImg('Badalona_-_Edifici_del_Museu_de_Badalona_(Dalt_de_la_Vila).jpg'),
        sourceUrl: commonsPage('Badalona_-_Edifici_del_Museu_de_Badalona_(Dalt_de_la_Vila).jpg'),
        label: 'Museu de Badalona · Plaça de l’Assemblea',
      },
    ],
    build: batched(createMuseuBadalona),
    placement: { x: 1186.4, z: -881.9, rotY: 1.622, suppressRadius: 18.0 },
  },
  {
    id: 'can_casacuberta',
    name: 'Biblioteca Can Casacuberta',
    city: 'Badalona',
    location: 'c/ de Mossèn Anton Romeu',
    description:
      'Antigua fábrica textil modernista (1907, Joan Amigó i Barriga) con naves en diente de sierra, fachada de obra vista y biblioteca.',
    cameraDist: 72,
    cameraHeight: 26,
    referenceImages: [
      {
        url: commonsImg('012 Biblioteca Can Casacuberta, c. Enric Borràs 47 (Badalona), façana c. Colom.jpg'),
        sourceUrl: commonsPage('012 Biblioteca Can Casacuberta, c. Enric Borràs 47 (Badalona), façana c. Colom.jpg'),
        label: 'Biblioteca Can Casacuberta · Façana c. Colom',
      },
      {
        url: commonsImg('Badalona - Can Casacuberta.JPG'),
        sourceUrl: commonsPage('Badalona - Can Casacuberta.JPG'),
        label: 'Can Casacuberta · Naves diente de sierra',
      },
    ],
    build: batched(createCanCasacuberta),
    placement: { x: 1078.66, z: -168.88, rotY: -0.8285, suppressRadius: 22.0 },
  },
  {
    id: 'mercat_maignon',
    name: 'Mercat Maignon',
    city: 'Badalona',
    location: 'Plaça de Maignon · Centre',
    description:
      'Mercado municipal modernista (1899, Pere Falqués / Joan Amigó) de ladrillo visto, hierro y cerchas acristaladas.',
    cameraDist: 56,
    cameraHeight: 20,
    referenceImages: [
      {
        url: commonsImg('06 Antic Mercat Maignon (Badalona), façana de la plaça de Maignon.jpg'),
        sourceUrl: commonsPage('06 Antic Mercat Maignon (Badalona), façana de la plaça de Maignon.jpg'),
        label: 'Mercat Maignon · Plaça de Maignon',
      },
      {
        url: commonsImg('08 Antic Mercat Maignon (Badalona), angle c. Arnús - pl. Maignon.jpg'),
        sourceUrl: commonsPage('08 Antic Mercat Maignon (Badalona), angle c. Arnús - pl. Maignon.jpg'),
        label: 'Angle c. Arnús - pl. Maignon',
      },
      {
        url: commonsImg("07 Antic Mercat Maignon (Badalona), entrada al carrer d'Arnús 41.jpg"),
        sourceUrl: commonsPage("07 Antic Mercat Maignon (Badalona), entrada al carrer d'Arnús 41.jpg"),
        label: "Entrada c/ d'Arnús, 41",
      },
    ],
    build: batched(createMercatMaignon),
    placement: { x: 1169.8, z: -453.0, rotY: 0.616, suppressRadius: 14.5 },
  },
  {
    id: 'mercat_maignon_nou',
    name: 'Nou Mercat Maignon',
    city: 'Badalona',
    location: 'Plaça de les Puntaires · c/ d’Arnús',
    description:
      'Mercado municipal contemporáneo de fachada azul metálica y cubierta textil blanca junto al antiguo Mercat Maignon.',
    cameraDist: 48,
    cameraHeight: 18,
    referenceImages: [
      {
        url: commonsImg('Mercat Maignon nou.JPG'),
        sourceUrl: commonsPage('Mercat Maignon nou.JPG'),
        label: 'Nou Mercat Maignon · Façana blava',
      },
      {
        url: commonsImg('09 Nou Mercat Maignon, c. Arnús - pge. Maignon (Badalona).jpg'),
        sourceUrl: commonsPage('09 Nou Mercat Maignon, c. Arnús - pge. Maignon (Badalona).jpg'),
        label: 'Nou Mercat Maignon · c. Arnús',
      },
    ],
    build: batched(createMercatMaignonNou),
    placement: { x: 1147.03, z: -403.55, rotY: 0.6206, suppressRadius: 12.0, colliderSize: [35.6, 23.6] },
  },
  {
    id: 'escorxador',
    name: 'Antic Escorxador Municipal',
    city: 'Badalona',
    location: 'La Salut · c/ Arquitecte Fradera',
    description:
      'Recinto noucentista (años 20, Josep Fradera i Botey) con naves simétricas, ladrillo/estuco y característica torre del reloj.',
    cameraDist: 58,
    cameraHeight: 22,
    referenceImages: [
      {
        url: commonsImg('Escorxador municipal de Badalona 3.jpg'),
        sourceUrl: commonsPage('Escorxador municipal de Badalona 3.jpg'),
        label: 'Antic Escorxador Municipal',
      },
    ],
    build: batched(createEscorxador),
    placement: { x: -472.6, z: 209.4, rotY: -0.611, suppressRadius: 22.0 },
  },
  {
    id: 'caci',
    name: 'Fàbrica CACI',
    city: 'Badalona',
    location: 'Av. d’Eduard Maristany · Mora',
    description:
      'Antigua fábrica CACI (1899) de ladrillo visto rojo con grandes ventanales arqueados junto al frente marítimo y el Port.',
    cameraDist: 68,
    cameraHeight: 24,
    referenceImages: [
      {
        url: commonsImg('Fàbrica CACI.jpg'),
        sourceUrl: commonsPage('Fàbrica CACI.jpg'),
        label: 'Fàbrica CACI · Av. Eduard Maristany',
      },
    ],
    build: batched(createCaci),
    placement: { x: 816.2, z: 599.9, rotY: 1.0081, suppressRadius: 34.0 },
  },
  {
    id: 'magic_badalona',
    name: 'Màgic Badalona',
    city: 'Badalona',
    location: 'Plaça del Centenari · c/ de la Concòrdia · Gorg',
    description:
      'Centro comercial y de ocio (2008) junto al Palau Olímpic, reconocible por su gran esfera geodésica central.',
    cameraDist: 96,
    cameraHeight: 36,
    referenceImages: [
      {
        url: commonsImg('Badalona Shopping Center.jpg'),
        sourceUrl: commonsPage('Badalona Shopping Center.jpg'),
        label: 'Màgic Badalona · Esfera geodésica',
      },
    ],
    build: batched(createMagicBadalona),
    placement: {
      x: -312.0,
      z: 72.0,
      rotY: -2.896,
      suppressRadius: 65.0,
      suppressAnyVertex: true,
      colliderBoxes: [
        { x: -116.26, z: 38.29, w: 102.5, d: 63.4, rotY: 0.6964 },
        { x: -53.76, z: -7.78, w: 52.5, d: 72.9, rotY: 0.6964 },
        { x: -7.63, z: -27.44, w: 43.5, d: 101.9, rotY: 0.6964 },
        { x: 51.87, z: -8.11, w: 38.0, d: 138.1, rotY: 0.6964 },
        { x: 71.44, z: -119.95, w: 80.5, d: 61.0, rotY: 0.6964 },
        { x: 22.32, z: -96.22, w: 26.3, d: 34.8, rotY: 0.6964 },
      ],
    },
  },
  {
    id: 'can_ruti',
    name: 'Hospital Germans Trias i Pujol (Can Ruti)',
    city: 'Badalona',
    location: 'Canyet · Serra de Marina',
    description:
      'Gran complejo hospitalario en lo alto de la montaña de Canyet, visible desde toda la ciudad.',
    cameraDist: 160,
    cameraHeight: 55,
    referenceImages: [
      {
        url: commonsImg('040 Hospital Germans Trias i Pujol, Can Ruti (Canyet, Badalona).jpg'),
        sourceUrl: commonsPage('040 Hospital Germans Trias i Pujol, Can Ruti (Canyet, Badalona).jpg'),
        label: 'Torre principal y complejo Can Ruti',
      },
      {
        url: commonsImg('HUGTiP.jpg'),
        sourceUrl: commonsPage('HUGTiP.jpg'),
        label: 'Vista aérea del complejo',
      },
      {
        url: commonsImg('Hospital Trias i Pujol.JPG'),
        sourceUrl: commonsPage('Hospital Trias i Pujol.JPG'),
        label: 'Entrada principal y Urgències',
      },
    ],
    build: batched(createCanRuti),
    placement: { x: 368, z: -4100, rotY: -0.2206, suppressRadius: 108, suppressAnyVertex: true },
  },
  {
    id: 'casa_enric_pavillard',
    name: 'Casa Enric Pavillard',
    city: 'Badalona',
    location: 'Av. Martí Pujol, 23 (BCIN)',
    description:
      'Joya del modernismo badalonés (1906, Joan Amigó i Barriga) con tribuna acristalada y esgrafiados florales.',
    cameraDist: 28,
    cameraHeight: 12,
    referenceImages: [
      {
        url: commonsImg('Casa Enric Pavillard 01.jpg'),
        sourceUrl: commonsPage('Casa Enric Pavillard 01.jpg'),
        label: 'Casa Enric Pavillard · Fachada principal',
      },
      {
        url: commonsImg('Casa Enric Pavillard 02.jpg'),
        sourceUrl: commonsPage('Casa Enric Pavillard 02.jpg'),
        label: 'Casa Enric Pavillard · Tribuna modernista',
      },
      {
        url: commonsImg('Casa Enric Pavillard 03.jpg'),
        sourceUrl: commonsPage('Casa Enric Pavillard 03.jpg'),
        label: 'Casa Enric Pavillard · Detalle coronamiento',
      },
    ],
    build: batched(createCasaEnricPavillard),
    placement: { x: 1221.5, z: -259.5, rotY: 2.411, suppressRadius: 12.0 },
  },
  {
    id: 'el_circol',
    name: 'El Círcol de Badalona',
    city: 'Badalona',
    location: 'c/ de Sant Anastasi, 2',
    description:
      'Histórico edificio cultural y social del Centre de Badalona con fachada terracota y teatro anexo con esgrafiados musicales.',
    cameraDist: 38,
    cameraHeight: 15,
    referenceImages: [
      {
        url: commonsImg('Badalona_Centre_Círcol_Catòlic1.jpg'),
        sourceUrl: commonsPage('Badalona_Centre_Círcol_Catòlic1.jpg'),
        label: 'El Círcol · Esquina Francesc Layret',
      },
      {
        url: commonsImg('Badalona_Centre_Círcol_Catòlic3.jpg'),
        sourceUrl: commonsPage('Badalona_Centre_Círcol_Catòlic3.jpg'),
        label: 'El Círcol · Façana del teatre',
      },
    ],
    build: batched(createElCircol),
    placement: { x: 1157.49, z: -673.42, rotY: 0.7411, suppressRadius: 18.0 },
  },
  {
    id: 'cases_modernistes_rambla',
    name: 'Cases Modernistes de la Rambla i c/ de Mar',
    city: 'Badalona',
    location: 'La Rambla / c/ de Mar',
    description:
      'Conjunto modernista del Centre: Casa Clarós, Casa Pau Rodon, Casa Bosch, Drogueria Boter y Farmàcia Serentill.',
    cameraDist: 48,
    cameraHeight: 16,
    referenceImages: [
      {
        url: commonsImg('Casa_Andreu_Clarós_i_Creixell_(Badalona).jpg'),
        sourceUrl: commonsPage('Casa_Andreu_Clarós_i_Creixell_(Badalona).jpg'),
        label: 'Casa Andreu Clarós (Can Tanet)',
      },
      {
        url: commonsImg('Casa_Pau_Rodon.jpg'),
        sourceUrl: commonsPage('Casa_Pau_Rodon.jpg'),
        label: 'Casa Pau Rodon',
      },
      {
        url: commonsImg('Casa_Francesc_Prat_i_Bosch.JPG'),
        sourceUrl: commonsPage('Casa_Francesc_Prat_i_Bosch.JPG'),
        label: 'Casa Francesc Prat i Bosch',
      },
      {
        url: commonsImg('Drogueria_Boter.jpg'),
        sourceUrl: commonsPage('Drogueria_Boter.jpg'),
        label: 'Drogueria Boter',
      },
      {
        url: commonsImg('03_Farmàcia_Serentill,_c._de_Mar_23_(Badalona).jpg'),
        sourceUrl: commonsPage('03_Farmàcia_Serentill,_c._de_Mar_23_(Badalona).jpg'),
        label: 'Farmàcia Serentill',
      },
    ],
    build: batched(createCasesModernistesRambla),
    placement: { x: 1486.34, z: -440.79, rotY: 0.8755, suppressRadius: 19.5 },
  },
  {
    id: 'sant_jeroni_murtra',
    name: 'Monestir de Sant Jeroni de la Murtra',
    city: 'Badalona',
    location: 'Vall de Betlem · Serra de Marina',
    description:
      'Monasterio gótico-renacentista (s. XV–XVI) en la Vall de Betlem donde los Reyes Católicos recibieron a Colón.',
    cameraDist: 72,
    cameraHeight: 26,
    referenceImages: [
      {
        url: commonsImg('Sant_Jeroni_de_la_Murtra_panoramica.jpg'),
        sourceUrl: commonsPage('Sant_Jeroni_de_la_Murtra_panoramica.jpg'),
        label: 'Panorámica del monasterio',
      },
      {
        url: commonsImg('010_Sant_Jeroni_de_la_Murtra,_façana_sud_i_torre_prioral.JPG'),
        sourceUrl: commonsPage('010_Sant_Jeroni_de_la_Murtra,_façana_sud_i_torre_prioral.JPG'),
        label: 'Façana sud i Torre Prioral',
      },
      {
        url: commonsImg('040_Sant_Jeroni_de_la_Murtra,_galeria_sud_del_claustre_i_campanar.JPG'),
        sourceUrl: commonsPage('040_Sant_Jeroni_de_la_Murtra,_galeria_sud_del_claustre_i_campanar.JPG'),
        label: 'Claustre i campanar',
      },
    ],
    build: batched(createSantJeroniMurtra),
    placement: { x: -1062.0, z: -2860.0, rotY: 0.5224, suppressRadius: 48.0 },
  },
  {
    id: 'ca_larnus_can_solei',
    name: 'Torre Vella / Ca l’Arnús / Can Solei',
    city: 'Badalona',
    location: 'Parc de Can Solei i Ca l’Arnús',
    description:
      'Antiguo conjunto señorial y jardín romántico: Torre Arnús, Castell del Llac, Torre de l’Aigua y Torre del Rellotge.',
    cameraDist: 68,
    cameraHeight: 24,
    referenceImages: [
      {
        url: commonsImg("Ca l'Arnus Badalona.jpg"),
        sourceUrl: commonsPage("Ca l'Arnus Badalona.jpg"),
        label: 'Torre Arnús',
      },
      {
        url: commonsImg("Castell de Ca l'Arnús.jpg"),
        sourceUrl: commonsPage("Castell de Ca l'Arnús.jpg"),
        label: 'Castell del Llac',
      },
      {
        url: commonsImg('00 Badalona - Parc de Can Solei i Ca l’Arnús 13.JPG'),
        sourceUrl: commonsPage('00 Badalona - Parc de Can Solei i Ca l’Arnús 13.JPG'),
        label: 'Torre de l’Aigua',
      },
    ],
    build: batched(createCaLarnusCanSolei),
    placement: { x: 1603.7, z: -1309.8, rotY: 0.785, suppressRadius: 24.0, suppressAnyVertex: true },
  },
  {
    id: 'castell_godmar',
    name: 'Castell de Godmar (Cal Comte)',
    city: 'Badalona',
    location: 'Pomar de Dalt / Canyet',
    description:
      'Masía fortificada gótica/historicista con torre almenada y galería de arcos cerca de Pomar y Canyet.',
    cameraDist: 48,
    cameraHeight: 20,
    referenceImages: [
      {
        url: commonsImg('091 Cal Comte, o castell de Gotmar (Pomar de Dalt, Badalona).jpg'),
        sourceUrl: commonsPage('091 Cal Comte, o castell de Gotmar (Pomar de Dalt, Badalona).jpg'),
        label: 'Vista general · Galeria i torre',
      },
      {
        url: commonsImg('109 Cal Comte, o castell de Gotmar (Pomar de Dalt, Badalona).jpg'),
        sourceUrl: commonsPage('109 Cal Comte, o castell de Gotmar (Pomar de Dalt, Badalona).jpg'),
        label: 'Façana principal del pati',
      },
      {
        url: commonsImg('Castell de Godmar - Superior.jpg'),
        sourceUrl: commonsPage('Castell de Godmar - Superior.jpg'),
        label: 'Torre del Homenatge',
      },
    ],
    build: batched(createCastellGodmar),
    placement: { x: 937.0, z: -3362.0, rotY: -0.44, suppressRadius: 24.0 },
  },
  {
    id: 'can_canyado',
    name: 'Masia de Can Canyadó',
    city: 'Badalona',
    location: 'Canyadó (BCIN)',
    description:
      'Masía fortificada del s. XVI–XVII (BCIN) con torre de defensa cuadrada, matacanes y portal adovelado.',
    cameraDist: 42,
    cameraHeight: 16,
    referenceImages: [
      {
        url: commonsImg('Can Canyadó - Vista general.jpg'),
        sourceUrl: commonsPage('Can Canyadó - Vista general.jpg'),
        label: 'Masia de Can Canyadó · Vista general',
      },
      {
        url: commonsImg('Can Canyadó - Torre - General.jpg'),
        sourceUrl: commonsPage('Can Canyadó - Torre - General.jpg'),
        label: 'Torre de defensa',
      },
    ],
    build: batched(createCanCanyado),
    placement: { x: 1959.8, z: -1554.5, rotY: 0.5594, suppressRadius: 19.0 },
  },
  {
    id: 'can_miravitges',
    name: 'Masia de Can Miravitges',
    city: 'Badalona',
    location: 'Pomar de Dalt · Serra de Marina',
    description:
      'Masía histórica catalana en la sierra de Marina con torratxa, reloj de sol y capilla anexa.',
    cameraDist: 48,
    cameraHeight: 18,
    referenceImages: [
      {
        url: commonsImg('Badalona - Can Miravitges 01.jpg'),
        sourceUrl: commonsPage('Badalona - Can Miravitges 01.jpg'),
        label: 'Vista general desde Pomar de Dalt',
      },
      {
        url: commonsImg('113 Can Miravitges (Pomar de Dalt, Badalona).jpg'),
        sourceUrl: commonsPage('113 Can Miravitges (Pomar de Dalt, Badalona).jpg'),
        label: 'Façana principal i torratxa',
      },
    ],
    build: batched(createCanMiravitges),
    placement: { x: -550.0, z: -3004.0, rotY: 0.836, suppressRadius: 36.0 },
  },
  {
    id: 'casa_pere_busquets',
    name: 'Casa Pere Busquets (Can Giralt)',
    city: 'Badalona',
    location: 'c/ del Temple, 25 / Via Augusta (BCIL)',
    description:
      'Torre modernista (1914, Joan Amigó i Barriga) en esquina achaflanada con capcer escalonado y tejas verdes, balcón corrido de forja, reixes curvas y torre-mirador de obra vista.',
    cameraDist: 34,
    cameraHeight: 14,
    referenceImages: [
      {
        url: commonsImg('(Badalona) Casa Pere Busquets.jpg'),
        sourceUrl: commonsPage('(Badalona) Casa Pere Busquets.jpg'),
        label: 'Vista general · Torre i capcer',
      },
      {
        url: commonsImg('09 Casa Pere Busquets, c. Temple 25 - via Augusta (Badalona).jpg'),
        sourceUrl: commonsPage('09 Casa Pere Busquets, c. Temple 25 - via Augusta (Badalona).jpg'),
        label: 'Façana en xamfrà · c/ Temple / Via Augusta',
      },
      {
        url: commonsImg('107 Casa Pere Busquets, c. Temple 25 - Via Augusta (Badalona).jpg'),
        sourceUrl: commonsPage('107 Casa Pere Busquets, c. Temple 25 - Via Augusta (Badalona).jpg'),
        label: 'Terrat posterior i baranes de forja',
      },
    ],
    build: batched(createCasaPereBusquets),
    placement: { x: 1159.0, z: -802.0, rotY: Math.PI, suppressRadius: 12.0, colliderSize: [14.0, 14.0] },
  },
  {
    id: 'centre_cultural_el_carme',
    name: 'Centre Cultural El Carme',
    city: 'Badalona',
    location: 'c/ de Francesc Layret, 78-82',
    description:
      'Equipamiento cultural contemporáneo (2012) formado por volúmenes apilados en voladizo revestidos de lamas horizontales de aluminio anodizado, con Oficina de Turisme en la planta baja.',
    cameraDist: 44,
    cameraHeight: 16,
    referenceImages: [
      {
        url: commonsImg('Centre Cultural el Carme (Badalona) - 20261023 105115.jpg'),
        sourceUrl: commonsPage('Centre Cultural el Carme (Badalona) - 20261023 105115.jpg'),
        label: 'Entrada Oficina de Turisme i voladissos',
      },
      {
        url: commonsImg('Centre Cultural el Carme (Badalona) - 20261023 105330.jpg'),
        sourceUrl: commonsPage('Centre Cultural el Carme (Badalona) - 20261023 105330.jpg'),
        label: 'Volums superiors amb lamel·les',
      },
      {
        url: commonsImg('Centre Cultural el Carme (Badalona) - 20261023 105357.jpg'),
        sourceUrl: commonsPage('Centre Cultural el Carme (Badalona) - 20261023 105357.jpg'),
        label: 'Vista des de c/ de Francesc Layret',
      },
    ],
    build: batched(createCentreCulturalElCarme),
    placement: { x: 1267.7, z: -726.3, rotY: -0.799, colliderSize: [39.6, 21.8] },
  },
];

/**
 * Returns true if a generic OSM/Catastro extruded building centered at (x, z)
 * falls inside a custom landmark's suppression footprint so the default box is removed.
 */
export function shouldSuppressBuildingForLandmark(
  x: number,
  z: number,
  pts?: [number, number][]
): boolean {
  for (const spec of BADALONA_MODEL_SPECS) {
    const r = spec.placement.suppressRadius;
    if (!r) continue;
    const r2 = r * r;
    const dx = x - spec.placement.x;
    const dz = z - spec.placement.z;
    if (dx * dx + dz * dz <= r2) return true;
    if (spec.placement.suppressAnyVertex && pts) {
      for (const [px, pz] of pts) {
        const vx = px - spec.placement.x;
        const vz = pz - spec.placement.z;
        if (vx * vx + vz * vz <= r2) return true;
      }
    }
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
    } else if (spec.placement.colliderBoxes && spec.placement.colliderBoxes.length > 0) {
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      for (const box of spec.placement.colliderBoxes) {
        const hw = box.w * 0.5;
        const hd = box.d * 0.5;
        const bRot = box.rotY ?? 0;
        const cosB = Math.cos(bRot);
        const sinB = Math.sin(bRot);
        const boxCorners: [number, number][] = [
          [-hw, -hd],
          [hw, -hd],
          [hw, hd],
          [-hw, hd],
        ];
        const worldPts: [number, number][] = boxCorners.map(([bx, bz]) => {
          const lx = box.x + bx * cosB + bz * sinB;
          const lz = box.z - bx * sinB + bz * cosB;
          return [x + lx * cosR + lz * sinR, z - lx * sinR + lz * cosR];
        });
        collider.addBuilding(worldPts, chunkKey);
      }
    } else if (spec.placement.colliderSize || !localBox.isEmpty()) {
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const [minX, maxX, minZ, maxZ] = spec.placement.colliderSize
        ? [
            -spec.placement.colliderSize[0] * 0.5,
            spec.placement.colliderSize[0] * 0.5,
            -spec.placement.colliderSize[1] * 0.5,
            spec.placement.colliderSize[1] * 0.5,
          ]
        : [localBox.min.x, localBox.max.x, localBox.min.z, localBox.max.z];
      const localCorners: [number, number][] = [
        [minX, minZ],
        [maxX, minZ],
        [maxX, maxZ],
        [minX, maxZ],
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
