# Phase 2.5 — Asset loading, caching, and first imported models

## First model integration

The first production asset sample uses seven small GLB models from Kenney's Nature Kit (CC0 1.0). Only selected files are vendored; the full pack is not included.

Models are loaded from `public/assets/nature/` through the existing `AssetManager`. The manager caches each source GLB promise and returns independent scene clones. `GameScene` mounts sample props in the entrance and sanctum clearings after a realm is generated.

The current sample includes two trees, a bush, two rocks, a stump, and a cliff rock. Imported models are scaled for the project's meter-based world, cast/receive shadows, and add approximate rectangular collision footprints. Asset-managed meshes are excluded from per-realm procedural geometry disposal; the AssetManager owns their shared GPU resources and releases them when GameScene is disposed.

## Validation still required

- Verify the Vercel build and browser network requests.
- Confirm all seven GLBs load, render, and cache correctly in both generated realms.
- Check imported model scale/origin and adjust placements after visual inspection.
- Confirm no imported model blocks the main route or overlaps a portal/landmark.
- Profile draw calls and GPU memory before expanding the catalog.

See `ASSET_LICENSES.md` for per-file provenance and license details.
