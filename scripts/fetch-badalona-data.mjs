import fs from 'node:fs/promises';
import path from 'node:path';

// Central Badalona bounding box: Pont del Petroli, Platja, Passeig Marítim,
// La Rambla, Centre, Carrer de Mar, Plaça de la Vila, Pompeu Fabra, Dalt la Vila, C-31, Rodalies R1
const ORIGIN = { lat: 41.4480, lon: 2.2485 };
const BBOX = {
  south: 41.4405,
  west: 2.2385,
  north: 41.4555,
  east: 2.2585,
};

const EARTH_RADIUS = 6378137;
const DEG2RAD = Math.PI / 180;
const COS_ORIGIN = Math.cos(ORIGIN.lat * DEG2RAD);

function latLonToXZ(lat, lon) {
  const x = (lon - ORIGIN.lon) * DEG2RAD * EARTH_RADIUS * COS_ORIGIN;
  const z = -(lat - ORIGIN.lat) * DEG2RAD * EARTH_RADIUS;
  return [Number(x.toFixed(2)), Number(z.toFixed(2))];
}

async function fetchOverpass() {
  const bboxStr = `${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east}`;
  const query = `
[out:json][timeout:90];
(
  way["building"](${bboxStr});
  way["building:part"](${bboxStr});
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian|footway|cycleway|motorway_link|primary_link|secondary_link|steps)$"](${bboxStr});
  way["place"="square"](${bboxStr});
  way["railway"="rail"](${bboxStr});
  way["natural"~"^(beach|sand|coastline|water|wood|scrub)$"](${bboxStr});
  way["leisure"~"^(park|garden|pitch|playground|marina)$"](${bboxStr});
  way["landuse"~"^(grass|forest|recreation_ground|meadow|railway)$"](${bboxStr});
  way["man_made"="pier"](${bboxStr});
  node["natural"="tree"](${bboxStr});
  node["highway"~"^(traffic_signals|crossing|bus_stop)$"](${bboxStr});
  node["shop"]["name"](${bboxStr});
  node["amenity"~"^(cafe|restaurant|bar|pharmacy|bank|townhall|library|theatre)$"]["name"](${bboxStr});
  node["railway"~"^(station|subway_entrance)$"](${bboxStr});
  node["tourism"~"^(attraction|viewpoint|museum|artwork)$"](${bboxStr});
  node["place"="square"](${bboxStr});
);
out body;
>;
out skel qt;
`;

  console.log('Fetching full real Badalona dataset (Catastro, streets, plazas, traffic lights, shops, bus stops)...');
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: {
      'User-Agent': 'BadalonaGTA/3.0 (https://localhost)',
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: new URLSearchParams({ data: query }),
  });

  if (!res.ok) {
    throw new Error(`Overpass failed: HTTP ${res.status} ${await res.text()}`);
  }
  const json = await res.json();
  console.log(`Received ${json.elements.length} OSM elements.`);
  return json.elements;
}

function parseLevelsAndHeight(tags) {
  let levels = 0;
  if (tags['building:levels']) {
    const lv = parseFloat(String(tags['building:levels']).replace(',', '.'));
    if (Number.isFinite(lv) && lv >= 1 && lv <= 45) levels = Math.round(lv);
  }
  let minLevel = 0;
  if (tags['building:min_level']) {
    const ml = parseFloat(String(tags['building:min_level']).replace(',', '.'));
    if (Number.isFinite(ml) && ml >= 0 && ml <= 40) minLevel = Math.round(ml);
  }

  let height = 0;
  if (tags.height) {
    const h = parseFloat(String(tags.height).replace(',', '.'));
    if (Number.isFinite(h) && h >= 2.2 && h <= 150) height = Number(h.toFixed(1));
  }

  if (!height) {
    if (levels > 0) {
      height = Number((levels === 1 ? 3.8 : 3.6 + (levels - 1) * 3.0).toFixed(1));
    } else {
      const btype = tags.building || tags['building:part'];
      if (btype === 'church' || btype === 'cathedral') { height = 18; levels = 5; }
      else if (btype === 'industrial' || btype === 'warehouse') { height = 8.0; levels = 2; }
      else if (btype === 'house' || btype === 'detached' || btype === 'terrace') { height = 6.8; levels = 2; }
      else if (btype === 'kiosk' || btype === 'shed' || btype === 'garage' || btype === 'roof') { height = 3.4; levels = 1; }
      else if (btype === 'apartments' || btype === 'residential') { height = 15.6; levels = 5; }
      else if (btype === 'commercial' || btype === 'retail') { height = 10.2; levels = 3; }
      else { height = 12.6; levels = 4; }
    }
  } else if (!levels) {
    levels = Math.max(1, Math.round((height - 0.6) / 3.0));
  }

  const minHeight = minLevel > 0 ? Number((3.6 + Math.max(0, minLevel - 1) * 3.0).toFixed(1)) : 0;
  return { height, levels, minHeight };
}

function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % pts.length];
    a += x0 * z1 - x1 * z0;
  }
  return Math.abs(a) * 0.5;
}

function processOSM(elements) {
  const nodes = new Map();
  for (const el of elements) {
    if (el.type === 'node') nodes.set(el.id, el);
  }

  const rawBuildings = [];
  const rawParts = [];
  const roads = [];
  const plazas = [];
  const railways = [];
  const parks = [];
  const beaches = [];
  const piers = [];
  const coastlines = [];
  const trees = [];
  const signals = [];
  const crossings = [];
  const busStops = [];
  const venues = [];
  const pois = [];

  for (const el of elements) {
    const tags = el.tags || {};
    if (el.type === 'node') {
      if (tags.natural === 'tree') {
        trees.push(latLonToXZ(el.lat, el.lon));
      } else if (tags.highway === 'traffic_signals') {
        signals.push(latLonToXZ(el.lat, el.lon));
      } else if (tags.highway === 'crossing') {
        crossings.push(latLonToXZ(el.lat, el.lon));
      } else if (tags.highway === 'bus_stop') {
        const [x, z] = latLonToXZ(el.lat, el.lon);
        busStops.push({ x, z, n: tags.name || 'Parada Bus' });
      } else if ((tags.shop || tags.amenity) && tags.name) {
        const [x, z] = latLonToXZ(el.lat, el.lon);
        const kind = tags.amenity || tags.shop;
        venues.push({ x, z, n: tags.name, k: kind });
      }
      if (tags.name && (tags.railway || tags.tourism || tags.place === 'square' || tags.amenity === 'townhall')) {
        const [x, z] = latLonToXZ(el.lat, el.lon);
        pois.push({
          name: tags.name,
          kind: tags.railway || tags.tourism || tags.place || tags.amenity,
          x,
          z,
        });
      }
      continue;
    }

    if (el.type !== 'way' || !el.nodes || el.nodes.length < 2) continue;
    const pts = [];
    for (const nid of el.nodes) {
      const n = nodes.get(nid);
      if (n) pts.push(latLonToXZ(n.lat, n.lon));
    }
    if (pts.length < 2) continue;

    if (tags['building:part'] || tags.building) {
      if (pts.length >= 4 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
        pts.pop();
      }
      if (pts.length >= 3) {
        const area = polygonArea(pts);
        if (area < 4) continue;
        const { height, levels, minHeight } = parseLevelsAndHeight(tags);
        const item = {
          p: pts,
          h: height,
          lv: levels,
          mh: minHeight > 0 ? minHeight : undefined,
          t: (tags.building && tags.building !== 'yes')
            ? tags.building
            : (tags['building:part'] && tags['building:part'] !== 'yes' ? tags['building:part'] : undefined),
          rs: tags['roof:shape'] || undefined,
          c: tags['building:colour'] || undefined,
          n: tags.name || undefined,
          isPart: Boolean(tags['building:part']),
        };
        if (item.isPart) rawParts.push(item);
        else rawBuildings.push(item);
      }
    } else if (tags.railway === 'rail') {
      const layer = tags.layer ? parseInt(tags.layer, 10) : 0;
      railways.push({
        p: pts,
        br: tags.bridge === 'yes' ? 1 : undefined,
        tu: tags.tunnel === 'yes' ? 1 : undefined,
        ly: Number.isFinite(layer) && layer !== 0 ? layer : undefined,
      });
    } else if (tags.man_made === 'pier') {
      piers.push({ p: pts, n: tags.name || 'Pier' });
    } else if ((tags.highway === 'pedestrian' && tags.area === 'yes') || tags.place === 'square') {
      if (pts.length >= 4 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
        pts.pop();
      }
      if (pts.length >= 3 && polygonArea(pts) >= 25) {
        plazas.push({ p: pts, n: tags.name || undefined, s: tags.surface || undefined });
      }
    } else if (tags.highway) {
      const lanes = tags.lanes ? parseInt(tags.lanes, 10) : undefined;
      const layer = tags.layer ? parseInt(tags.layer, 10) : 0;
      roads.push({
        p: pts,
        t: tags.highway,
        n: tags.name || undefined,
        l: Number.isFinite(lanes) ? lanes : undefined,
        o: tags.oneway === 'yes' ? 1 : undefined,
        s: tags.surface || undefined,
        br: tags.bridge === 'yes' ? 1 : undefined,
        tu: tags.tunnel === 'yes' ? 1 : undefined,
        ly: Number.isFinite(layer) && layer !== 0 ? layer : undefined,
      });
    } else if (tags.natural === 'coastline') {
      coastlines.push(pts);
    } else if (tags.natural === 'beach' || tags.natural === 'sand') {
      if (pts.length >= 3) beaches.push(pts);
    } else if (
      tags.leisure === 'park' ||
      tags.leisure === 'garden' ||
      tags.leisure === 'playground' ||
      tags.landuse === 'grass' ||
      tags.landuse === 'forest' ||
      tags.landuse === 'recreation_ground'
    ) {
      if (pts.length >= 3) parks.push({ p: pts, n: tags.name || undefined });
    }
  }

  // Replace coarse parent building outlines with detailed Catastro building:part volumes
  const partBuckets = new Map();
  for (const b of rawParts) {
    let sx = 0, sz = 0;
    for (const [x, z] of b.p) { sx += x; sz += z; }
    const cx = sx / b.p.length, cz = sz / b.p.length;
    const k = `${Math.floor(cx / 18)},${Math.floor(cz / 18)}`;
    let arr = partBuckets.get(k);
    if (!arr) { arr = []; partBuckets.set(k, arr); }
    arr.push([cx, cz]);
  }

  function pointInPoly(x, z, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, zi] = pts[i], [xj, zj] = pts[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }

  const buildings = [];
  for (const b of rawBuildings) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of b.p) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    let hasParts = false;
    const x0 = Math.floor(minX / 18), x1 = Math.floor(maxX / 18);
    const z0 = Math.floor(minZ / 18), z1 = Math.floor(maxZ / 18);
    outer: for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const arr = partBuckets.get(`${gx},${gz}`);
        if (!arr) continue;
        for (const [px, pz] of arr) {
          if (px >= minX && px <= maxX && pz >= minZ && pz <= maxZ && pointInPoly(px, pz, b.p)) {
            hasParts = true;
            break outer;
          }
        }
      }
    }
    if (!hasParts) {
      const { isPart, ...clean } = b;
      buildings.push(clean);
    }
  }
  for (const p of rawParts) {
    const { isPart, ...clean } = p;
    buildings.push(clean);
  }

  return {
    origin: ORIGIN,
    bbox: BBOX,
    stats: {
      buildings: buildings.length,
      roads: roads.length,
      plazas: plazas.length,
      railways: railways.length,
      bridges: roads.filter((r) => r.br).length,
      tunnels: roads.filter((r) => r.tu).length,
      signals: signals.length,
      crossings: crossings.length,
      busStops: busStops.length,
      venues: venues.length,
      parks: parks.length,
      beaches: beaches.length,
      piers: piers.length,
      trees: trees.length,
      pois: pois.length,
    },
    buildings,
    roads,
    plazas,
    railways,
    signals,
    crossings,
    busStops,
    venues,
    parks,
    beaches,
    piers,
    coastlines,
    trees,
    pois,
  };
}

async function main() {
  const outDir = path.resolve('public/data');
  await fs.mkdir(outDir, { recursive: true });

  const osmElements = await fetchOverpass();
  const osmProcessed = processOSM(osmElements);
  console.log('Processed real Badalona landmark & street dataset:', osmProcessed.stats);

  await fs.writeFile(
    path.join(outDir, 'badalona-osm.json'),
    JSON.stringify(osmProcessed)
  );
  console.log('Updated public/data/badalona-osm.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
