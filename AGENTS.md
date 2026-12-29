# badalona-gta

1:1 3D driving & exploration simulator (Barcelona, Badalona, Santa Coloma, Sant Adrià, Montgat; 333 1 km chunks) built with Three.js, TypeScript, Vite, OSM + Catastro, and ICGC 2 m LiDAR + aerial orthophotos.

## Commands (keep output quiet)
- **Build check:** `npm run build -- --logLevel warn` (runs `tsc && vite build` without flooding output)
- **Typecheck only:** `npx tsc --noEmit`
- **Dev server (HTTPS `:5173`):** `npm run dev` (run as daemon when asked to serve locally; `/models` rewrites to `models.html`)
- **Deploy:** Never commit or push unless explicitly asked. When asked, read `.agents/skills/deploy-gh/SKILL.md` first.

## Project Map
- `index.html`, `src/style.css`, `src/main.ts` — App shell, loading screen, bootstrap, main loop, fullscreen, settings modal.
- `models.html`, `src/models-viewer.ts` — Standalone `/models` 3D landmark inspector.
- `src/world/` — `ChunkManager.ts`, `ChunkBuilder.ts`, `SkyDome.ts`, `TrafficSignLoader.ts`; `builders/`: `TerrainBuilder.ts`, `RoadBuilder.ts`, `RoadElevationSolver.ts`, `ParkedCarBuilder.ts`, `UnderpassHelper.ts`, `BuildingBuilder.ts`, `StreetFurnitureBuilder.ts`, `ChunkMeshUtils.ts`.
- `src/world/builders/BadalonaLandmarksBuilder.ts` — 8 procedural Badalona landmarks (kept disabled on the main map, only shown in `/models` until approved).
- `src/entities/` — `Vehicle.ts`, `Drone.ts`, `TrafficSystem.ts`, pedestrian/character logic.
- `src/ui/` — `HUD.ts`, `MobileControls.ts`.
- `src/settings/GraphicsSettings.ts` — Presets (`chusta`, `mobile`, `balanced`, `ultra`) & `localStorage` persistence.
- `src/audio/SoundEngine.ts` — Web Audio synthesizer (`setVolume`, `setMuted`).
- `scripts/` — Offline chunk/data fetchers (e.g., `fetch-badalona-data.mjs`, `fetch-metro-chunks.mjs`).

## Key Invariants & Gotchas
- **1:1 metric scale:** World coordinates are in meters; keep vehicle, road, and landmark dimensions physically accurate.
- **Timing:** Use unclamped `rawDt` for FPS/ms metrics and `Math.min(rawDt, 0.05)` for physics so FPS readouts never clamp to 20 FPS.
- **SkyDome scaling:** `SkyDome` radius scales with `drawDistance * 0.85` so low-visibility presets don't clip the sky.
- **Draw-call & GPU disposal:** Keep AI traffic (`TrafficSystem`), direction signs (`TrafficSignLoader`), street plaques (`StreetFurnitureBuilder`), and parked cars (`ParkedCarBuilder`) instanced/atlas-batched and low-poly. Track per-chunk textures/materials in `ownTextures`/`ownMaterials` and mark cached cross-chunk geometries `geo.userData.shared = true` so `ChunkManager.disposeChunk` skips them.
- **Mobile & Loading UI:** Avoid white FOUC (`index.html` has critical inline `<style>`); keep mobile toolbar single-line and PC key hints hidden on mobile.
