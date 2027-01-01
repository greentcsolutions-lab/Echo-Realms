# Phase 2.5 — Asset loading, caching and imported model status

## Asset manager

`src/assets/AssetManager.ts` provides a centralized GLB/GLTF loading path. It caches source-load promises and returns independent scene clones so instances can be transformed separately while sharing the loaded source resources. The asset manager owns shared loaded resources and must be disposed through its owning lifecycle, not by arbitrary realm instances.

## Repository assets

The repository contains selected compact Kenney Nature Kit GLB files under `public/assets/nature/`. Their source and CC0 license information is recorded in `ASSET_LICENSES.md` and `assets/asset-manifest.json`.

## Important runtime-usage distinction

A model existing in `public/assets` or being registered in the asset manifest does not prove that the active gameplay scene loads or renders it. The inspected `GameScene.ts` path builds the playable world through `generateWorld()` and registers collision profiles from generated asset-placement records. The asset inspection gallery uses the procedural `createStylizedAsset()` library. Confirm current runtime call sites before claiming the Kenney GLBs are mounted in gameplay; treat their current status as catalog/loader availability unless an explicit runtime call site is verified.

## Validation

- Run `npm run assets:check` for manifest/file/GLB-header checks.
- Verify actual network requests and visible model instances in the browser.
- Check model scale, origin, shadows, collision, route clearance and disposal behavior.
- Profile draw calls and GPU memory before expanding instance density.

The automated asset check does not prove visual quality, model correctness, runtime use, mobile performance or licensing validity. See [ASSET_PIPELINE.md](ASSET_PIPELINE.md) and [PHASE_2_6_STYLIZED_ASSET_LIBRARY.md](PHASE_2_6_STYLIZED_ASSET_LIBRARY.md).
