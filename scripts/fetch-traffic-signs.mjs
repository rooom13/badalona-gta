import fs from 'node:fs/promises';
import path from 'node:path';

const ORIGIN_LAT = 41.44425;
const ORIGIN_LON = 2.2335;
const BBOX = '41.4139,2.1873,41.4746,2.2797';
const METERS_PER_DEG_LAT = 111320;
const METERS_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

function toXZ(lat, lon) {
  return [
    Number(((lon - ORIGIN_LON) * METERS_PER_DEG_LON).toFixed(1)),
    Number((-(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT).toFixed(1)),
  ];
}

const QUERY = `
[out:json][timeout:90];
(
  node["highway"="stop"](${BBOX});
  node["highway"="give_way"](${BBOX});
  node["highway"="crossing"](${BBOX});
  node["highway"="motorway_junction"](${BBOX});
  way["junction"="roundabout"](${BBOX});
  way["maxspeed"~"^(20|30|40|50|60|80|100)$"]["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified)$"](${BBOX});
  way["destination"]["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|secondary)$"](${BBOX});
);
out center geom;
`;

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

async function fetchOverpass() {
  for (const url of ENDPOINTS) {
    try {
      console.log(`Querying ${url}...`);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': 'BadalonaGTA/4.0 (educational 3D simulator)',
        },
        body: `data=${encodeURIComponent(QUERY)}`,
      });
      if (!res.ok) {
        console.warn(`HTTP ${res.status} from ${url}`);
        continue;
      }
      return await res.json();
    } catch (err) {
      console.warn(`Failed ${url}:`, err.message);
    }
  }
  throw new Error('All Overpass endpoints failed');
}

function dedupePoints(list, minDist) {
  const out = [];
  const minSq = minDist * minDist;
  for (const item of list) {
    const x = Array.isArray(item) ? item[0] : item.x;
    const z = Array.isArray(item) ? item[1] : item.z;
    if (out.some((o) => {
      const ox = Array.isArray(o) ? o[0] : o.x;
      const oz = Array.isArray(o) ? o[1] : o.z;
      return (ox - x) ** 2 + (oz - z) ** 2 < minSq;
    })) continue;
    out.push(item);
  }
  return out;
}

async function main() {
  const data = await fetchOverpass();
  const stops = [];
  const giveWays = [];
  const crossings = [];
  const exits = [];
  const roundabouts = [];
  const speedLimits = [];
  const destinations = [];

  for (const el of data.elements || []) {
    const tags = el.tags || {};
    if (el.type === 'node' && el.lat != null && el.lon != null) {
      const [x, z] = toXZ(el.lat, el.lon);
      if (tags.highway === 'stop') stops.push([x, z]);
      else if (tags.highway === 'give_way') giveWays.push([x, z]);
      else if (tags.highway === 'crossing') crossings.push([x, z]);
      else if (tags.highway === 'motorway_junction') {
        exits.push({
          x,
          z,
          ref: tags.ref || '',
          name: tags.name || tags.destination || '',
        });
      }
    } else if (el.type === 'way') {
      if (tags.junction === 'roundabout' && el.center) {
        const [x, z] = toXZ(el.center.lat, el.center.lon);
        roundabouts.push([x, z]);
      }
      if (tags.maxspeed && el.geometry && el.geometry.length >= 2) {
        const spd = parseInt(tags.maxspeed, 10);
        if (!Number.isNaN(spd)) {
          const g0 = el.geometry[0];
          const g1 = el.geometry[1];
          const [x0, z0] = toXZ(g0.lat, g0.lon);
          const [x1, z1] = toXZ(g1.lat, g1.lon);
          const h = Number(Math.atan2(x1 - x0, z1 - z0).toFixed(2));
          speedLimits.push({ x: x0, z: z0, s: spd, h });
        }
      }
      if (tags.destination && el.geometry && el.geometry.length >= 2) {
        const g0 = el.geometry[0];
        const g1 = el.geometry[1];
        const [x0, z0] = toXZ(g0.lat, g0.lon);
        const [x1, z1] = toXZ(g1.lat, g1.lon);
        const h = Number(Math.atan2(x1 - x0, z1 - z0).toFixed(2));
        destinations.push({
          x: x0,
          z: z0,
          t: tags.destination.replace(/;/g, ' · ').slice(0, 48),
          ref: tags['destination:ref'] || tags.ref || '',
          h,
        });
      }
    }
  }

  const result = {
    stops: dedupePoints(stops, 12),
    giveWays: dedupePoints(giveWays, 12),
    crossings: dedupePoints(crossings, 38),
    roundabouts: dedupePoints(roundabouts, 22),
    speedLimits: dedupePoints(speedLimits, 95),
    exits: dedupePoints(exits, 30),
    destinations: dedupePoints(destinations, 65),
  };

  const outPath = path.resolve('public/data/traffic-signs.json');
  await fs.writeFile(outPath, JSON.stringify(result));
  console.log('Saved traffic-signs.json:', {
    stops: result.stops.length,
    giveWays: result.giveWays.length,
    crossings: result.crossings.length,
    roundabouts: result.roundabouts.length,
    speedLimits: result.speedLimits.length,
    exits: result.exits.length,
    destinations: result.destinations.length,
    kb: Math.round((await fs.stat(outPath)).size / 1024),
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
