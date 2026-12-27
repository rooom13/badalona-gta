import type { TeleportLocation } from '../types';
// 10 verified metropolitan landmarks across Badalona, Santa Coloma, Sant Adrià & Montgat
// (Origin: 41.44425, 2.23350 — exact user bbox 41.4139..41.4746, 2.1873..2.2797)
export const TELEPORT_SPOTS: Record<string, TeleportLocation> = {
  marti_pujol_dalt: {
    id: 'marti_pujol_dalt',
    label: "Pompeu Fabra · Av. Martí Pujol (hacia el mar)",
    x: 1083.8,
    z: -439.2,
    heading: -2.523,
  },
  badalona_centre: {
    id: 'badalona_centre',
    label: 'Badalona Centre · Plaça de la Vila / Rambla',
    x: 1176.6,
    z: -635.6,
    heading: -0.75,
  },
  pont_petroli: {
    id: 'pont_petroli',
    label: 'Pont del Petroli & Platja (Badalona)',
    x: 1030.0,
    z: 270.0,
    heading: -2.4,
  },
  port_badalona: {
    id: 'port_badalona',
    label: 'Port de Badalona (Marina)',
    x: 687.6,
    z: 1099.8,
    heading: 0.65,
  },
  olimpic_c31: {
    id: 'olimpic_c31',
    label: 'Palau Olímpic / C-31 Gorg',
    x: -113.5,
    z: 204.8,
    heading: -0.6,
  },
  ca_larnus_b20: {
    id: 'ca_larnus_b20',
    label: "Parc de Ca l'Arnús / Dalt la Vila",
    x: 1662.2,
    z: -1354.8,
    heading: 2.5,
  },
  tres_xemeneies: {
    id: 'tres_xemeneies',
    label: 'Les Tres Xemeneies (Sant Adrià)',
    x: 20.0,
    z: 1840.0,
    heading: -1.1,
  },
  sant_adria_besos: {
    id: 'sant_adria_besos',
    label: 'Sant Adrià · Pont del Riu Besòs',
    x: -1268.4,
    z: 1519.5,
    heading: -0.9,
  },
  santa_coloma_centre: {
    id: 'santa_coloma_centre',
    label: 'Santa Coloma de Gramenet · Centre',
    x: -2107.0,
    z: -826.0,
    heading: 1.2,
  },
  can_zam_b20: {
    id: 'can_zam_b20',
    label: 'Parc de Can Zam / B-20 Ronda de Dalt',
    x: -2995.7,
    z: -1308.0,
    heading: -1.4,
  },
  montgat_tunel: {
    id: 'montgat_tunel',
    label: 'Estació & Túnel de Montgat · N-II',
    x: 3221.8,
    z: -2085.0,
    heading: 2.3,
  },
};
