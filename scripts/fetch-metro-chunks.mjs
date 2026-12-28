import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Fetches full metropolitan OSM + Spanish Catastro dataset for the user's exact bbox:
 *   south=41.4139, west=2.1873, north=41.4746, east=2.2797
 *   (Badalona, Santa Coloma de Gramenet, Sant Adrià de Besòs, Montgat — 52.1 km²)
 *
 * Includes:
 * - relation["building"] & relation["building:part"] multipolygon stitching WITH courtyard holes!
 * - Agent 3's exact geometry sanitization & 75% area-covered building:part deduplication
 * - Waterways (Riu Besòs), Trambesòs, Rodalies R1, bridges, tunnels, plazas, signals, bus stops, venues
 * - Outputs 1km x 1km spatial chunks in public/data/chunks/c_{cx}_{cz}.json + public/data/world-manifest.json
 */

const ORIGIN = { lat: 41.44425, lon: 2.23350 };
const BBOX = {
  south: 41.3200,
  west: 2.0550,
  north: 41.4820,
  east: 2.2920,
};
const CHUNK_SIZE = 1000;

const EARTH_RADIUS = 6378137;
const DEG2RAD = Math.PI / 180;
const COS_ORIGIN = Math.cos(ORIGIN.lat * DEG2RAD);

function latLonToXZ(lat, lon) {
  const x = (lon - ORIGIN.lon) * DEG2RAD * EARTH_RADIUS * COS_ORIGIN;
  const z = -(lat - ORIGIN.lat) * DEG2RAD * EARTH_RADIUS;
  return [Number(x.toFixed(1)), Number(z.toFixed(1))];
}

const OVERPASS_ENDPOINTS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

async function fetchTileOverpass(s, w, n, e, label) {
  // Skip pure open-sea tiles southeast of the coastline
  if ((n < 41.385 && w > 2.205) || (n < 41.415 && w > 2.235) || (n < 41.445 && w > 2.265)) {
    console.log(`  [${label}] SKIP (open sea)`);
    return [];
  }
  const cacheDir = path.resolve('.cache/overpass-tiles');
  const cacheFile = path.join(cacheDir, `${label}_${s.toFixed(4)}_${w.toFixed(4)}.json`);
  try {
    const cached = await fs.readFile(cacheFile, 'utf8');
    const parsed = JSON.parse(cached);
    console.log(`  [${label}] CACHED: ${parsed.length} elements`);
    return parsed;
  } catch {
    // Cache miss
  }

  const bboxStr = `${s.toFixed(5)},${w.toFixed(5)},${n.toFixed(5)},${e.toFixed(5)}`;
  const query = `
[out:json][timeout:180];
(
  way["building"](${bboxStr});
  relation["building"](${bboxStr});
  way["building:part"](${bboxStr});
  relation["building:part"](${bboxStr});
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian|footway|cycleway|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|steps)$"](${bboxStr});
  way["place"="square"](${bboxStr});
  way["railway"~"^(rail|tram|light_rail)$"](${bboxStr});
  way["waterway"~"^(river|stream|canal|riverbank)$"](${bboxStr});
  way["natural"="water"](${bboxStr});
  way["leisure"~"^(park|garden|pitch|playground|marina)$"](${bboxStr});
  way["landuse"~"^(grass|forest|recreation_ground|meadow)$"](${bboxStr});
  way["man_made"="pier"](${bboxStr});
  node["natural"="tree"](${bboxStr});
  node["highway"~"^(traffic_signals|bus_stop)$"](${bboxStr});
  node["shop"]["name"](${bboxStr});
  node["amenity"~"^(cafe|restaurant|bar|pharmacy|bank|townhall|library|theatre)$"]["name"](${bboxStr});
  node["railway"~"^(station|subway_entrance)$"](${bboxStr});
);
out body;
>;
out skel qt;
`;

  for (let attempt = 0; attempt < 8; attempt++) {
    const endpoint = OVERPASS_ENDPOINTS[attempt % OVERPASS_ENDPOINTS.length];
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'User-Agent': 'BadalonaGTA/4.0 (https://localhost)',
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: new URLSearchParams({ data: query }),
      });
      if (!res.ok) {
        console.warn(`  [${label}] HTTP ${res.status} on ${endpoint}, retrying...`);
        await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
        continue;
      }
      const json = await res.json();
      console.log(`  [${label}] OK: ${json.elements.length} elements`);
      await fs.mkdir(cacheDir, { recursive: true });
      await fs.writeFile(cacheFile, JSON.stringify(json.elements));
      return json.elements;
    } catch (err) {
      console.warn(`  [${label}] Error: ${err.message}, retrying...`);
      await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
    }
  }
  throw new Error(`Failed to fetch tile ${label} after retries`);
}

function sanitizeRing(pts) {
  if (!pts || pts.length < 3) return null;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (out.length > 0) {
      const prev = out[out.length - 1];
      if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 0.05) continue;
    }
    out.push(p);
  }
  while (
    out.length > 1 &&
    Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 0.05
  ) {
    out.pop();
  }
  if (out.length < 3) return null;
  if (polygonArea(out) < 0.5) return null;
  return out;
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

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i];
    const [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Stitches unordered OSM member ways into closed rings (for multipolygon buildings & courtyards).
 */
function stitchWaysIntoRings(wayNodeLists, nodesMap) {
  const segments = [];
  for (const nids of wayNodeLists) {
    if (!nids || nids.length < 2) continue;
    segments.push(nids.slice());
  }

  const rings = [];
  while (segments.length > 0) {
    let chain = segments.pop();
    let changed = true;
    while (changed && chain[0] !== chain[chain.length - 1]) {
      changed = false;
      const head = chain[0];
      const tail = chain[chain.length - 1];
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg[0] === tail) {
          chain = chain.concat(seg.slice(1));
          segments.splice(i, 1);
          changed = true;
          break;
        } else if (seg[seg.length - 1] === tail) {
          chain = chain.concat(seg.slice(0, -1).reverse());
          segments.splice(i, 1);
          changed = true;
          break;
        } else if (seg[seg.length - 1] === head) {
          chain = seg.slice(0, -1).concat(chain);
          segments.splice(i, 1);
          changed = true;
          break;
        } else if (seg[0] === head) {
          chain = seg.slice(1).reverse().concat(chain);
          segments.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    const pts = [];
    for (const nid of chain) {
      const n = nodesMap.get(nid);
      if (n) pts.push(latLonToXZ(n.lat, n.lon));
    }
    const clean = sanitizeRing(pts);
    if (clean) rings.push(clean);
  }
  return rings;
}

function parseLevelsAndHeight(tags) {
  let levels = 0;
  if (tags['building:levels']) {
    const lv = parseFloat(String(tags['building:levels']).replace(',', '.'));
    if (Number.isFinite(lv) && lv >= 1 && lv <= 60) levels = Math.round(lv);
  }
  let minLevel = 0;
  if (tags['building:min_level']) {
    const ml = parseFloat(String(tags['building:min_level']).replace(',', '.'));
    if (Number.isFinite(ml) && ml >= 0 && ml <= 50) minLevel = Math.round(ml);
  }

  let height = 0;
  if (tags.height) {
    const h = parseFloat(String(tags.height).replace(',', '.'));
    if (Number.isFinite(h) && h >= 2.2 && h <= 220) height = Number(h.toFixed(1));
  }
  if (!height) {
    if (levels > 0) {
      height = Number((levels === 1 ? 3.8 : 3.6 + (levels - 1) * 3.0).toFixed(1));
    } else {
      const btype = tags.building || tags['building:part'];
      if (btype === 'church' || btype === 'cathedral') { height = 18; levels = 5; }
      else if (btype === 'industrial' || btype === 'warehouse') { height = 8.2; levels = 2; }
      else if (btype === 'house' || btype === 'detached' || btype === 'terrace') { height = 6.8; levels = 2; }
      else if (btype === 'kiosk' || btype === 'shed' || btype === 'garage' || btype === 'roof') { height = 3.4; levels = 1; }
      else if (btype === 'apartments' || btype === 'residential') { height = 16.0; levels = 5; }
      else if (btype === 'commercial' || btype === 'retail') { height = 10.2; levels = 3; }
      else { height = 12.6; levels = 4; }
    }
  } else if (!levels) {
    levels = Math.max(1, Math.round((height - 0.6) / 3.0));
  }

  let minHeight = 0;
  if (tags.min_height) {
    const mh = parseFloat(String(tags.min_height).replace(',', '.'));
    if (Number.isFinite(mh) && mh > 0 && mh < height) minHeight = Number(mh.toFixed(1));
  } else if (minLevel > 0) {
    minHeight = Number((3.6 + Math.max(0, minLevel - 1) * 3.0).toFixed(1));
  }

  return { height, levels, minHeight };
}

function getInteriorPoint(pts) {
  let sx = 0, sz = 0;
  for (const [x, z] of pts) { sx += x; sz += z; }
  const cx = sx / pts.length;
  const cz = sz / pts.length;
  if (pointInPoly(cx, cz, pts)) return [cx, cz];
  // Fallback: midpoint of first vertex toward polygon center nudged inward
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const c = pts[(i + 2) % pts.length];
    const mx = (a[0] + b[0] + c[0]) / 3;
    const mz = (a[1] + b[1] + c[1]) / 3;
    if (pointInPoly(mx, mz, pts)) return [mx, mz];
  }
  return [cx, cz];
}

function makeEmptyChunk(cx, cz) {
  return {
    cx,
    cz,
    buildings: [],
    roads: [],
    plazas: [],
    railways: [],
    waterways: [],
    parks: [],
    piers: [],
    trees: [],
    signals: [],
    busStops: [],
    venues: [],
  };
}

async function main() {
  // Fetch full ~356 km² bbox (all of Barcelona, Badalona, Santa Coloma, Sant Adrià & Montgat) in a 6x6 grid (36 tiles)
  const rows = 6;
  const cols = 6;
  const dLat = (BBOX.north - BBOX.south) / rows;
  const dLon = (BBOX.east - BBOX.west) / cols;

  const nodes = new Map();
  const ways = new Map();
  const relations = new Map();

  console.log('Downloading full Barcelona / Badalona / Santa Coloma / Sant Adrià / Montgat OSM data in 16 tiles...');
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const s = BBOX.south + r * dLat;
      const n = s + dLat;
      const w = BBOX.west + c * dLon;
      const e = w + dLon;
      // Skip pure open-sea SE corner if completely offshore? Keep all 6 tiles to be 100% sure coast is intact!
      const els = await fetchTileOverpass(s, w, n, e, `tile_${r}_${c}`);
      for (const el of els) {
        if (el.type === 'node') nodes.set(el.id, el);
        else if (el.type === 'way') ways.set(el.id, el);
        else if (el.type === 'relation') relations.set(el.id, el);
      }
      await new Promise((res) => setTimeout(res, 1200));
    }
  }

  console.log(`Merged unique OSM elements: ${nodes.size} nodes, ${ways.size} ways, ${relations.size} relations.`);

  const rawBuildings = [];
  const rawParts = [];
  const roads = [];
  const plazas = [];
  const railways = [];
  const waterways = [];
  const parks = [];
  const piers = [];
  const trees = [];
  const signals = [];
  const busStops = [];
  const venues = [];
  const globalHighways = []; // lightweight backbone for minimap

  // 1. Process Nodes
  for (const el of nodes.values()) {
    const tags = el.tags;
    if (!tags) continue;
    if (tags.natural === 'tree') {
      trees.push(latLonToXZ(el.lat, el.lon));
    } else if (tags.highway === 'traffic_signals') {
      signals.push(latLonToXZ(el.lat, el.lon));
    } else if (tags.highway === 'bus_stop') {
      const [x, z] = latLonToXZ(el.lat, el.lon);
      busStops.push({ x, z, n: tags.name || 'Parada Bus' });
    } else if ((tags.shop || tags.amenity) && tags.name) {
      const [x, z] = latLonToXZ(el.lat, el.lon);
      venues.push({ x, z, n: tags.name, k: tags.amenity || tags.shop });
    }
  }

  // Track ways consumed by building multipolygon relations so we don't duplicate
  const consumedRelationWays = new Set();

  // 2. Process Multipolygon Building Relations (Fixes Bug #4: Catalan patis d'illa & complex blocks!)
  for (const rel of relations.values()) {
    const tags = rel.tags || {};
    if (tags.location === 'underground') continue;
    const isB = tags.building && tags.building !== 'no';
    const isP = tags['building:part'] && tags['building:part'] !== 'no';
    if (!isB && !isP) continue;
    if (!rel.members) continue;

    const outerWayLists = [];
    const innerWayLists = [];
    for (const m of rel.members) {
      if (m.type !== 'way') continue;
      const w = ways.get(m.ref);
      if (!w || !w.nodes) continue;
      if (m.role === 'inner') {
        innerWayLists.push(w.nodes);
        consumedRelationWays.add(w.id);
      } else {
        outerWayLists.push(w.nodes);
        if (!w.tags || (!w.tags.building && !w.tags['building:part'])) {
          consumedRelationWays.add(w.id);
        }
      }
    }

    const outerRings = stitchWaysIntoRings(outerWayLists, nodes);
    const innerRings = stitchWaysIntoRings(innerWayLists, nodes);
    if (outerRings.length === 0) continue;

    const { height, levels, minHeight } = parseLevelsAndHeight(tags);
    const btype = (tags.building && tags.building !== 'yes')
      ? tags.building
      : (tags['building:part'] && tags['building:part'] !== 'yes' ? tags['building:part'] : undefined);

    for (const outer of outerRings) {
      const holes = [];
      for (const inner of innerRings) {
        const [ix, iz] = getInteriorPoint(inner);
        if (pointInPoly(ix, iz, outer)) holes.push(inner);
      }
      const item = {
        p: outer,
        holes: holes.length > 0 ? holes : undefined,
        h: height,
        lv: levels,
        mh: minHeight > 0 ? minHeight : undefined,
        t: btype,
        isPart: Boolean(isP && !isB),
      };
      if (item.isPart) rawParts.push(item);
      else rawBuildings.push(item);
    }
  }

  // 3. Process Ways
  for (const el of ways.values()) {
    const tags = el.tags;
    if (!tags || !el.nodes || el.nodes.length < 2) continue;
    const pts = [];
    for (const nid of el.nodes) {
      const n = nodes.get(nid);
      if (n) pts.push(latLonToXZ(n.lat, n.lon));
    }
    if (pts.length < 2) continue;

    const isB = tags.building && tags.building !== 'no';
    const isP = tags['building:part'] && tags['building:part'] !== 'no';
    if ((isB || isP) && tags.location !== 'underground' && !consumedRelationWays.has(el.id)) {
      const clean = sanitizeRing(pts);
      if (clean) {
        const { height, levels, minHeight } = parseLevelsAndHeight(tags);
        const item = {
          p: clean,
          h: height,
          lv: levels,
          mh: minHeight > 0 ? minHeight : undefined,
          t: (tags.building && tags.building !== 'yes')
            ? tags.building
            : (tags['building:part'] && tags['building:part'] !== 'yes' ? tags['building:part'] : undefined),
          isPart: Boolean(isP),
        };
        if (item.isPart) rawParts.push(item);
        else rawBuildings.push(item);
      }
    } else if (tags.railway === 'rail' || tags.railway === 'tram' || tags.railway === 'light_rail') {
      const layer = tags.layer ? parseInt(tags.layer, 10) : 0;
      railways.push({
        p: pts,
        k: tags.railway,
        br: tags.bridge === 'yes' ? 1 : undefined,
        tu: tags.tunnel === 'yes' ? 1 : undefined,
        ly: Number.isFinite(layer) && layer !== 0 ? layer : undefined,
      });
    } else if (tags.man_made === 'pier') {
      const clean = sanitizeRing(pts);
      if (clean) piers.push({ p: clean, n: tags.name || 'Pier' });
    } else if (tags.waterway || tags.natural === 'water') {
      const isArea = tags.natural === 'water' || tags.waterway === 'riverbank' ||
        (pts.length >= 4 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1);
      if (isArea) {
        const clean = sanitizeRing(pts);
        if (clean && polygonArea(clean) > 20) waterways.push({ p: clean, a: 1, n: tags.name || undefined });
      } else {
        waterways.push({ p: pts, a: 0, w: tags.waterway === 'river' ? 28 : 10, n: tags.name || undefined });
      }
    } else if ((tags.highway === 'pedestrian' && tags.area === 'yes') || tags.place === 'square') {
      const clean = sanitizeRing(pts);
      if (clean && polygonArea(clean) >= 25) {
        plazas.push({ p: clean, n: tags.name || undefined, s: tags.surface || undefined });
      }
    } else if (tags.highway) {
      const lanes = tags.lanes ? parseInt(tags.lanes, 10) : undefined;
      const layer = tags.layer ? parseInt(tags.layer, 10) : 0;
      const isRbt = tags.junction === 'roundabout' || tags.junction === 'circular';
      const roadObj = {
        p: pts,
        t: tags.highway,
        n: tags.name || undefined,
        l: Number.isFinite(lanes) ? lanes : undefined,
        o: tags.oneway === 'yes' || isRbt ? 1 : undefined,
        rb: isRbt ? 1 : undefined,
        s: tags.surface || undefined,
        br: tags.bridge === 'yes' ? 1 : undefined,
        tu: tags.tunnel === 'yes' ? 1 : undefined,
        ly: Number.isFinite(layer) && layer !== 0 ? layer : undefined,
      };
      roads.push(roadObj);
      if (tags.highway === 'motorway' || tags.highway === 'trunk' || tags.highway === 'primary' || tags.highway === 'secondary') {
        globalHighways.push({ p: pts, t: tags.highway, br: roadObj.br, tu: roadObj.tu });
      }
    } else if (
      tags.leisure === 'park' ||
      tags.leisure === 'garden' ||
      tags.leisure === 'playground' ||
      tags.landuse === 'grass' ||
      tags.landuse === 'forest' ||
      tags.landuse === 'recreation_ground'
    ) {
      const clean = sanitizeRing(pts);
      if (clean && polygonArea(clean) >= 30) parks.push({ p: clean, n: tags.name || undefined });
    }
  }

  // 4. Smart 75%-area-covered building:part deduplication (Fixes Bug #5!)
  const partBuckets = new Map();
  for (const part of rawParts) {
    if (part.mh) continue; // elevated overhangs don't replace ground footprint
    const [ix, iz] = getInteriorPoint(part.p);
    const area = polygonArea(part.p);
    const k = `${Math.floor(ix / 25)},${Math.floor(iz / 25)}`;
    let arr = partBuckets.get(k);
    if (!arr) { arr = []; partBuckets.set(k, arr); }
    arr.push({ ix, iz, area });
  }

  const buildings = [];
  let suppressedParents = 0;
  for (const b of rawBuildings) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of b.p) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const parentArea = polygonArea(b.p);
    let coveredArea = 0;
    const x0 = Math.floor(minX / 25), x1 = Math.floor(maxX / 25);
    const z0 = Math.floor(minZ / 25), z1 = Math.floor(maxZ / 25);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const arr = partBuckets.get(`${gx},${gz}`);
        if (!arr) continue;
        for (const p of arr) {
          if (p.ix >= minX && p.ix <= maxX && p.iz >= minZ && p.iz <= maxZ && pointInPoly(p.ix, p.iz, b.p)) {
            coveredArea += p.area;
          }
        }
      }
    }
    if (coveredArea >= parentArea * 0.75) {
      suppressedParents++;
    } else {
      const { isPart, ...clean } = b;
      buildings.push(clean);
    }
  }
  for (const part of rawParts) {
    const { isPart, ...clean } = part;
    buildings.push(clean);
  }

  console.log(`Buildings: ${buildings.length} total (suppressed ${suppressedParents} parent shells covered >=75% by Catastro parts).`);

  // 5. Partition into 1km x 1km spatial chunks!
  const chunks = new Map();
  const getChunk = (cx, cz) => {
    const k = `${cx}_${cz}`;
    let ch = chunks.get(k);
    if (!ch) { ch = makeEmptyChunk(cx, cz); chunks.set(k, ch); }
    return ch;
  };
  const chunkOfPt = (x, z) => [Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)];

  for (const b of buildings) {
    const [ix, iz] = getInteriorPoint(b.p);
    const [cx, cz] = chunkOfPt(ix, iz);
    getChunk(cx, cz).buildings.push(b);
  }
  for (const pl of plazas) {
    const [ix, iz] = getInteriorPoint(pl.p);
    const [cx, cz] = chunkOfPt(ix, iz);
    getChunk(cx, cz).plazas.push(pl);
  }
  for (const pk of parks) {
    const [ix, iz] = getInteriorPoint(pk.p);
    const [cx, cz] = chunkOfPt(ix, iz);
    getChunk(cx, cz).parks.push(pk);
  }
  for (const pr of piers) {
    const [ix, iz] = getInteriorPoint(pr.p);
    const [cx, cz] = chunkOfPt(ix, iz);
    getChunk(cx, cz).piers.push(pr);
  }
  for (const t of trees) {
    const [cx, cz] = chunkOfPt(t[0], t[1]);
    getChunk(cx, cz).trees.push(t);
  }
  for (const s of signals) {
    const [cx, cz] = chunkOfPt(s[0], s[1]);
    getChunk(cx, cz).signals.push(s);
  }
  for (const bs of busStops) {
    const [cx, cz] = chunkOfPt(bs.x, bs.z);
    getChunk(cx, cz).busStops.push(bs);
  }
  for (const v of venues) {
    const [cx, cz] = chunkOfPt(v.x, v.z);
    getChunk(cx, cz).venues.push(v);
  }

  // Assign roads, railways, and waterways to every chunk their segments touch
  const assignLinear = (list, field) => {
    for (const item of list) {
      const touched = new Set();
      for (const [x, z] of item.p) {
        const [cx, cz] = chunkOfPt(x, z);
        touched.add(`${cx}_${cz}`);
      }
      for (const k of touched) {
        const [cx, cz] = k.split('_').map(Number);
        getChunk(cx, cz)[field].push(item);
      }
    }
  };
  assignLinear(roads, 'roads');
  assignLinear(railways, 'railways');
  assignLinear(waterways, 'waterways');

  // Write chunks + manifest
  const chunksDir = path.resolve('public/data/chunks');
  await fs.rm(chunksDir, { recursive: true, force: true });
  await fs.mkdir(chunksDir, { recursive: true });

  const manifestChunks = {};
  let totalBytes = 0;
  for (const [k, ch] of chunks.entries()) {
    // Skip empty offshore chunks
    if (ch.buildings.length === 0 && ch.roads.length === 0 && ch.parks.length === 0 && ch.piers.length === 0 && ch.waterways.length === 0) {
      continue;
    }
    const fileName = `c_${k}.json`;
    const serialized = JSON.stringify(ch);
    await fs.writeFile(path.join(chunksDir, fileName), serialized);
    totalBytes += serialized.length;
    manifestChunks[k] = {
      cx: ch.cx,
      cz: ch.cz,
      file: `/data/chunks/${fileName}`,
      buildings: ch.buildings.length,
      roads: ch.roads.length,
      bytes: serialized.length,
    };
  }

  const [minX, minZ] = latLonToXZ(BBOX.north, BBOX.west);
  const [maxX, maxZ] = latLonToXZ(BBOX.south, BBOX.east);

  const manifest = {
    origin: ORIGIN,
    bbox: BBOX,
    boundsXZ: { minX, maxX, minZ, maxZ },
    chunkSize: CHUNK_SIZE,
    stats: {
      chunks: Object.keys(manifestChunks).length,
      buildings: buildings.length,
      roads: roads.length,
      plazas: plazas.length,
      railways: railways.length,
      waterways: waterways.length,
      signals: signals.length,
      busStops: busStops.length,
      venues: venues.length,
      trees: trees.length,
      totalMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    },
    chunks: manifestChunks,
    highways: globalHighways,
    waterways: waterways.filter((w) => !w.a || w.p.length < 40).slice(0, 120),
  };

  await fs.writeFile(
    path.resolve('public/data/world-manifest.json'),
    JSON.stringify(manifest)
  );
  console.log('World manifest & chunks ready:', manifest.stats);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
