# Phase 2.5 — Asset loading, caching, and first imported models

## First model integration

The first production asset sample uses seven small GLB models from Kenney's Nature Kit (CC0 1.0). Only selected files are vendored; the full pack is not included.

Models are loaded from `public/assets/nature/` through the existing `AssetManager`. The manager caches each source GLB promise and returns independent scene clones.

The procedural world generator now emits deterministic environment-asset placement records alongside the level geometry. Those placements are distributed around route nodes and in grove clearings, with spacing checks that keep them away from corridor floors, landmark pads, and one another. The old procedural tree, bush, and small-rock scatter has been replaced by instances of the imported GLB library.

The seven available models are reused at varied positions, scales, and rotations. Each instance is normalized to its intended world height, casts/receives shadows, and adds an approximate rectangular collision footprint. Asset-managed meshes are excluded from per-realm procedural geometry disposal; the AssetManager owns their shared GPU resources and releases them when GameScene is disposed.

The HUD now reports the number of generated placements mounted, rather than simply reporting that the seven source files loaded.

## Validation still required

- Verify the Vercel build and browser network requests.
- Confirm generated instances render in both realms and that the placement count is reasonable.
- Check imported model scale/origin and adjust after visual inspection.
- Confirm no imported model blocks the main route or overlaps a portal/landmark.
- Profile draw calls and GPU memory before expanding the catalog.

See `ASSET_LICENSES.md` for per-file provenance and license details.
