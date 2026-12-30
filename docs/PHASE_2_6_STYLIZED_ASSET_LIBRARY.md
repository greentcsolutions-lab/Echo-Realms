# Phase 2.6 — Stylized environment asset library

**Status:** Baseline library established; individual assets remain subject to per-asset review gates.
**Runtime implementation:** Native Three.js procedural geometry and compact procedural CanvasTextures.
**Scale:** 1 world unit = 1 metre; Y-up.

## Purpose

This is the reusable environment asset baseline for Echo Realms. Future assets should extend this visual language rather than invent a new one for each object. The project reference is the clarity, warmth, and painterly restraint of stylized fantasy games; do not copy protected game models or textures.

## Locked visual principles

- Readable, intentional silhouettes at normal isometric gameplay zoom.
- Moderate, defined geometry: not crude primitives and not dense photorealistic sculpts.
- Warm natural palette with controlled color variation.
- Painterly surfaces with restrained grain; avoid noisy, high-contrast procedural marks.
- Geometry establishes identity; texture reinforces it.
- Consistent soft/warm lighting response and believable ground contact.
- Detail is selective. Add detail only when it improves recognition at gameplay scale.
- Preserve approved assets unless a change is explicitly requested and reviewed.

## Existing reference families

| Family | Current references | Reuse guidance |
|---|---|---|
| Vegetation | Oak, pine, bush, stump | Match canopy massing, foliage color range, trunk proportions, and shared bark treatment. |
| Natural stone | Large/small mossy rocks, cliff rock | Use coherent irregular silhouettes and restrained vertex-color variation. |
| Wood props | Dead tree, fallen log, barrel, crate | Use the shared stylized bark texture from `StylizedAssets.ts`; don't add separate high-contrast grain overlays or decorative geometry without approval. |
| Architecture | Floor tiles, walls, wall runs, pillars, doorways, arches, stairs, landings | Use the shared stone kit and 4 m architectural module. |
| Lighting/decor | Brazier and emissive flame | Keep emissive effects readable and economical. |

The current in-engine reference gallery is `createAssetLibraryWorld()` in `src/world/environment/AssetLibrary.ts`. It is a visual inspection space, not a gameplay level.

## Technical conventions

- Native procedural Three.js is preferred for modular/repeated geometry and simple props.
- Use GLB/glTF 2.0 for authored organic models, rigged assets, or assets that benefit from a DCC workflow.
- Y-up; metres; ground-contact origin for freestanding props unless a documented module convention says otherwise.
- Separate render meshes from collision proxies. Decorative geometry is non-colliding by default.
- Use shared material and texture families. Module-level texture caches own shared textures; realm instances must not dispose shared resources.
- Per-instance transforms should not require cloning geometry or materials unless an instance needs unique material state.
- Color textures use sRGB. Data textures use linear color space.
- Keep ordinary procedural textures at 256×256; increase to 512×512 only when visible screen coverage justifies it.
- Prefer rough, matte material response. Avoid shiny plastic or unnecessary metalness.
- Use deterministic seeds for generated variations.
- Record dimensions, pivot, collision role, source, license, and runtime usage in `assets/asset-manifest.json`.

## Asset production workflow

1. Inspect the current in-game reference asset and art-direction brief.
2. Write a small asset ticket: role, silhouette, dimensions, material family, instance count, collision role, exclusions, and performance target.
3. Prototype one representative asset before making variants.
4. Apply existing material families before creating new textures.
5. Add it to the Archive of Forms / asset library for review at gameplay scale.
6. Check normal, minimum, and maximum zoom; inspect silhouette, ground contact, lighting, overlap, and mobile rendering.
7. Run `npm run typecheck`, `npm run build`, and `npm run assets:check`.
8. Update the manifest with source/provenance and evidence-based verification flags.
9. Mark an asset `approved` only when its relevant technical, visual, performance, and rights gates have actually passed.

## Performance and ownership

- Cache source GLB load promises and return independently transformable clones through `src/assets/AssetManager.ts`.
- Cache procedural textures by family and reuse them across assets and realms.
- Reuse materials and geometries where practical; avoid creating a unique material for every placed instance.
- Shared resources are owned by their cache/library. Individual realm teardown must not dispose resources still used elsewhere.
- Profile draw calls, geometry counts, texture memory, and frame time before substantially increasing asset density.
- The current asset validation script checks manifest structure, file presence/size, and GLB headers. It is not visual QA or a mobile performance benchmark.

## Acceptance gate for each new asset

- [ ] Clear silhouette at normal gameplay zoom.
- [ ] Matches an approved family reference and palette.
- [ ] Correct scale, pivot, orientation, and ground contact.
- [ ] Material detail is restrained and consistent.
- [ ] No visible geometry, UV, normal, or texture artifacts.
- [ ] Collision proxy is separate and documented if needed.
- [ ] Reuses shared resources where appropriate.
- [ ] Source and license are documented and rights are reviewed.
- [ ] In-engine and target-device checks are recorded.
- [ ] Manifest status and verification fields reflect actual evidence.

## Current scope and remaining gates

The current library provides a stable starting set for environment production. It does not, by itself, certify all Phase 2 work as complete. Before Phase 2 is closed, the project still needs its collision/boundary representation, a stable level-construction format, a recognizable assembled environment, and a final browser performance pass. Vertical terrain remains deferred by the current single-plane requirement.

See also:
- `docs/ASSET_PIPELINE.md` — production and provenance workflow.
- `docs/ASSET_PROMPT_TEMPLATES.md` — concept, model, texture, and correction briefs.
- `docs/ENVIRONMENT_SCALE.md` — dimensions and gameplay clearances.
- `assets/asset-manifest.json` — source-of-truth asset registry.
- `ASSET_LICENSES.md` — third-party asset provenance and licenses.
