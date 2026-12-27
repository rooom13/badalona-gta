import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CHUNKS_DIR = path.join(ROOT_DIR, 'public', 'data', 'chunks');
const OUT_FILE = path.join(ROOT_DIR, 'public', 'data', 'minimap-roads.json');

const MIN_DIST_SQ = 4 * 4; // 4 meters minimum spacing between consecutive points

function simplifyAndQuantize(pts) {
  if (!Array.isArray(pts) || pts.length < 2) return null;

  const flat = [];
  let lastX = Math.round(pts[0][0]);
  let lastZ = Math.round(pts[0][1]);
  flat.push(lastX, lastZ);

  const lastIdx = pts.length - 1;
  for (let i = 1; i < lastIdx; i++) {
    const qx = Math.round(pts[i][0]);
    const qz = Math.round(pts[i][1]);
    const dx = qx - lastX;
    const dz = qz - lastZ;
    if (dx * dx + dz * dz >= MIN_DIST_SQ) {
      flat.push(qx, qz);
      lastX = qx;
      lastZ = qz;
    }
  }

  // Always preserve endpoint if distinct from last kept point
  const endX = Math.round(pts[lastIdx][0]);
  const endZ = Math.round(pts[lastIdx][1]);
  if (endX !== lastX || endZ !== lastZ) {
    flat.push(endX, endZ);
  }

  return flat.length >= 4 ? flat : null;
}

function main() {
  if (!fs.existsSync(CHUNKS_DIR)) {
    console.error(`Chunks directory not found: ${CHUNKS_DIR}`);
    process.exit(1);
  }

  const chunkFiles = fs
    .readdirSync(CHUNKS_DIR)
    .filter((f) => f.startsWith('c_') && f.endsWith('.json'))
    .sort();

  const roads = [];
  let rawPoints = 0;
  let keptPoints = 0;

  for (const file of chunkFiles) {
    const fullPath = path.join(CHUNKS_DIR, file);
    const chunk = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    if (!Array.isArray(chunk.roads)) continue;

    for (const r of chunk.roads) {
      if (!r || !Array.isArray(r.p) || r.p.length < 2) continue;
      rawPoints += r.p.length;

      const p = simplifyAndQuantize(r.p);
      if (!p) continue;

      keptPoints += p.length / 2;
      const entry = { t: r.t || 'unclassified', p };
      if (r.br) entry.br = 1;
      if (r.tu) entry.tu = 1;
      roads.push(entry);
    }
  }

  const payload = { roads };
  const json = JSON.stringify(payload);
  fs.writeFileSync(OUT_FILE, json, 'utf8');

  const sizeKB = (Buffer.byteLength(json, 'utf8') / 1024).toFixed(1);
  console.log(
    `Baked ${roads.length} roads from ${chunkFiles.length} chunks ` +
      `(${rawPoints} -> ${keptPoints} pts) -> ${path.relative(ROOT_DIR, OUT_FILE)} (${sizeKB} KB)`
  );
}

main();
