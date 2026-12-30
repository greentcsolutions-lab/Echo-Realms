# Echo Realms — Phase 2.2 Modular Architecture Kit

**Status:** Initial authored kit implemented in Three.js  
**Units:** 1 world unit = 1 meter  
**Grid:** 1 m placement grid; 4 m architectural module  
**Runtime format:** Procedural Three.js meshes (no external asset dependency)

## Objective

Create reusable, dimensionally consistent architectural pieces that can be composed into rooms and corridors in later Phase 2 work. These are actual runtime 3D meshes, not concept images or placeholder boxes standing in for the kit. The initial source is procedural TypeScript so dimensions, variants, and materials remain editable and version-controlled.

## Implemented modules

| Module | Variants / dimensions |
|---|---|
| Floor tile | 4 × 4 m, 0.25 m slab; plain, inset, cross |
| Straight wall | 4 m long × 4 m high × 0.5 m thick |
| Wall end cap | 4 m module with terminating end detail |
| Damaged wall | Broken crown and fracture detail |
| 90-degree wall corner | Reusable corner composition |
| Pillar | 1 × 1 m shaft, 4 m high; square and fluted |
| Doorway | 2.5 m clear width × 3 m clear height |
| Arch | 2.5 m clear width × 3 m clear height |
| Stair flight | 3 m clear width; 0.2 m risers; 0.35 m treads |
| Landing | 3 × 3 m |

## Visual readability standard

Echo Realms uses a high-contrast visual language so players can parse floor space, architecture, interactables, and combat units without hesitation.

- **Walkable floor:** mid-value cool slate, with restrained tile borders and inset patterns.
- **Structural architecture:** significantly lighter stone than the floor, with dark trim defining edges and openings.
- **Architectural accents:** warm amber/orange, used sparingly for keystones, borders, and focal details.
- **Openings:** doorways retain an unmistakable dark/empty central silhouette and preserve their stated clear dimensions after trim.
- **Damage variants:** broken crowns and dark fracture details must read as damage without changing the movement footprint.
- **Silhouette first:** key gameplay objects and future enemy units must remain distinguishable by outline as well as color. Do not rely on hue alone.
- **Low visual noise:** avoid busy floor patterns, excessive small rubble, or high-frequency texture where combat and movement need to be read.
- **Camera validation:** evaluate at the locked isometric angle at normal zoom and both zoom limits. Camera orbit, pan, and unlock are not supported; zoom remains the only camera control.

Enemy units, player characters, hazards, loot, and interactables will receive their own distinct silhouette/value standards when those systems are implemented. This architecture kit establishes the environmental baseline and should not pre-empt those gameplay palettes.

## Source

- `src/world/environment/ModularArchitecture.ts` — material palette and reusable mesh constructors.
- `src/world/GameScene.ts` — renders a compact architecture-kit preview for visual inspection.

## Phase boundary

This phase creates the first modular architectural asset library and displays a kit preview. It does not yet build a complete dungeon, add environmental props, implement collision, or establish the final level-construction format. Those remain later Phase 2 work items.

## Acceptance checklist

- [x] Reusable floor, wall, corner, end-cap, pillar, doorway, arch, stair, and landing constructors exist.
- [x] Standard dimensions follow `docs/ENVIRONMENT_SCALE.md`.
- [x] Multiple floor and wall/pillar variants are available.
- [x] Material values separate walkable floor from structural stone.
- [x] Kit preview is rendered in the existing Three.js scene.
- [x] Fixed isometric camera and zoom-only controls are preserved.
- [ ] Browser visual review at normal, minimum, and maximum zoom.
- [ ] Refine proportions and contrast based on in-browser review.
