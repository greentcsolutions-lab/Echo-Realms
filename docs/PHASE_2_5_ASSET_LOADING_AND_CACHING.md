# Asset loading and caching

## Purpose

Centralize browser-side GLB/GLTF loading before the project begins replacing procedural geometry with authored models. The renderer remains Three.js; this layer is an asset service used by scene systems, not a second renderer.

## Implementation

`src/assets/AssetManager.ts` provides:

- Semantic key-to-URL registration, keeping world-generation code independent of file paths.
- GLTFLoader-based asynchronous loading.
- Promise caching, so simultaneous requests and later requests share one network/load operation.
- Clone creation for independently positioned/scaled instances while sharing cached geometry, materials, and textures.
- Batch preloading and retry after a failed request.
- An explicit disposal lifecycle owned by the scene.

Place production files under `public/assets/` so Vite serves them as static browser assets. Register public URLs such as `/assets/environment/stone-pillar.glb`. Keep source files, license, attribution, and modification notes in `ASSET_LICENSES.md`.

## Ownership and limitations

The AssetManager owns the loaded source GLTF resources. Scene instances share those GPU resources; do not dispose an individual instance's geometry or materials while the manager is alive. Dispose the manager when its owning GameScene is destroyed.

The current clone path is suitable for static environment props. Skinned/rigged character assets must use Three.js `SkeletonUtils.clone` and have an animation-controller lifecycle before they are introduced. Animation clips are retained on the loaded GLTF and will be exposed to that future controller.

## Integration status

GameScene owns one AssetManager instance and disposes it with the scene. No GLB files are included yet, and the procedural world continues to use its existing mesh constructors. This establishes the loading/cache boundary without inventing placeholder model files or changing current visuals. The next validation step is to add one licensed static GLB prop, register it, instantiate multiple copies, and verify browser loading and cleanup.
