---
name: landmark-modeling
description: >-
  Iterative 1:1 3D landmark modeling, photo comparison, polygon/draw-call
  optimization, and verified map placement workflow for badalona-gta.
---

# 1:1 Landmark Modeling & Map Placement Workflow

Use this workflow when creating, refining, or placing a 3D landmark in `badalona-gta`.

## 1. Reference Photos (No Repo Downloads)
- Fetch real reference photo URLs from Wikimedia Commons (`https://commons.wikimedia.org/wiki/Special:FilePath/<FileName>?width=800`) and register them in `BADALONA_MODEL_SPECS[i].referenceImages` in `src/world/builders/BadalonaLandmarksBuilder.ts` so `/models` displays them live.
- For offline visual comparison during iteration, download temporary copies ONLY to `<appDataDir>/brain/<conversation-id>/scratch/` (never inside the git repo).

## 2. Isolated Module & 1:1 Scale
- Place each landmark in its own module under `src/world/builders/landmarks/<id>.ts`, exporting `create<Name>(): THREE.Group` centered at `(0, 0, 0)` with ground base at `y = 0` in 1:1 metric scale.
- Wire it in `BadalonaLandmarksBuilder.ts` wrapped with `batched(...)` (`optimizeLandmarkGroup`).

## 3. Visual Iteration Loop (`/models`)
1. Inspect the reference photos with `read_file`.
2. Render `https://localhost:5173/models#<id>` in headless Chrome (pass a unique `--user-data-dir=/tmp/chrome-<id>` when running in parallel):
   ```bash
   google-chrome --headless --no-sandbox --disable-gpu --ignore-certificate-errors \
     --user-data-dir=/tmp/chrome-<id> --window-size=1440,900 --virtual-time-budget=3500 \
     --screenshot=/path/to/scratch/v1.png "https://localhost:5173/models#<id>"
   ```
3. Compare `v1.png` against the reference photos: check silhouette, roof/parapet type, floor count, bay rhythm, window/arch typology, colors/textures, and front/rear/side differences.
4. Refine `src/world/builders/landmarks/<id>.ts`, re-render (`v2.png`, `v3.png`, ...), and repeat until faithful.

## 4. Polygon & Draw-Call Simplification
- **Always** batch static sub-meshes per material via `optimizeLandmarkGroup()` in `src/world/builders/landmarks/LandmarkHelpers.ts` (merges meshes sharing `(material, castShadow, receiveShadow)` with `mergeGeometries`, cutting ~100–700 draw calls down to ~6–22).
- Keep curved/repetitive trim low-poly (`CylinderGeometry` 6–10 segs, `TorusGeometry` 4×8 segs, concise balcony bars).
- Ensure `buildBadalonaLandmarks()` registers all unique materials & textures in `ownMaterials` / `ownTextures` for `ChunkManager.disposeChunk()`.

## 5. Exact Map Placement & Verification
### A. Find the Exact Plot (Never Guess from Street Name Alone)
- Convert verified GPS `(lat, lon)` with `ElevationService.latLonToXZ` (chunk `cx/cz` is computed automatically from `Math.floor(x / 1000)`).
- Inspect `public/data/chunks/c_<cx>_<cz>.json` (`buildings`, `roads`, `plazas`, `railways`, `piers`) and `public/data/badalona-osm.json` (`n`, `t`) around that point:
  - Confirm **which side of the street** the plot sits on (e.g. NE vs SW block) and check its exact polygon dimensions and edge vectors.
  - Check **all** neighboring buildings within `50 m` (including large merged U-shaped city blocks or multi-part footprints like chimneys/canopies).

### B. Compute `rotY` Without 90° / 180° Sign Errors
In Three.js, `model.rotation.y = rotY` maps:
- **local `+X`** → `(cos(rotY), -sin(rotY))`
- **local `+Z`** (typical front facade) → `(sin(rotY), cos(rotY))`

Use the formula matching which local axis you are orienting:
- Align **local `+X`** (building width/length) along street/edge vector `(dx, dz)`:
  `rotY = -Math.atan2(dz, dx)`
- Point **local `+Z`** (front facade/doors) toward a plaza or street point `(dx, dz)` = `(targetX - x, targetZ - z)`:
  `rotY = Math.atan2(dx, dz)`
- Always check which local face (`+Z`, `-Z`, `+X`, `-X`) holds the main entrance, tower, or canopy, and add `±Math.PI` if mirrored 180°.

### C. Suppression, Cleanup & Teleport Menu
- Set `suppressRadius` large enough to remove **all** default OSM/Catastro sub-parts of the landmark (e.g. station + canopy, or 3 chimneys + boiler blocks) while keeping neighboring houses/blocks intact.
- Remove any legacy placeholder meshes in `src/world/SkylineLandmarks.ts` (keep only floating banners if desired, updated to the exact `(x, z)`).
- Add/update the landmark's pin in `src/data/TeleportSpots.ts` and `index.html` (`#teleport-select`) pointing to the street/plaza in front of the building.

### D. Mandatory Live In-Game Visual Verification
- Render the live map via CDP (`?s={"x":...,"z":...,"y":...,"h":...,"p":...,"m":"drone","t":780}`), waiting until `#loading-screen` has `.hidden` / `display: none` + `2000 ms` so all chunks stream in:
  1. **Plaza/street-facing view:** confirm the front facade/doors face the intended plaza or street and sit flush on the ground without floating.
  2. **Overhead view:** confirm footprint alignment with the orthophoto and zero clipping into adjacent buildings or roads.
- Run `npm run build -- --logLevel warn` to verify zero TypeScript/Vite errors.
