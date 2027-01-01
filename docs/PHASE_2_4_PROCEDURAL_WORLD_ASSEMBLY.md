# Phase 2.4 — Procedural exploration world assembly

**Current implementation:** See [WORLD_GENERATION.md](WORLD_GENERATION.md) for the maintained conceptual explanation and source references.

## Purpose

Generate a continuous outdoor/ruined-realm footprint rather than a repeated grid of same-sized rooms. The map should provide a readable entrance-to-exit route, optional exploration branches, clearings and a distinct portal landmark.

## Current implementation

The implementation is split across:

- `src/world/TileMapGenerator.ts` — seeded, renderer-independent grid topology.
- `src/world/WorldGenerator.ts` — Three.js geometry assembly, collision registration and level-definition construction.
- `src/world/level/LevelDefinition.ts` — versioned serializable graph and validation.
- `src/world/GameScene.ts` — world lifecycle, player spawn, collision profile registration and scene integration.

The current runtime requests a 4 m grid cell size, 12 m path width, 26 m segment length and 12 branches by default. A seed is generated when a realm is built unless one is explicitly supplied. The same seed and options are intended to reproduce the same topology.

## Geometry and collision layers

- Walkable cells are rendered as 4 m floor tiles grouped into spatially chunked InstancedMesh objects.
- Wall runs are derived from exposed walkable-cell edges; edges adjoining another walkable cell should not receive a wall.
- Static architecture is merged by material within spatial chunks.
- The entrance uses doorway geometry; the exit/sanctum receives a portal.
- Occasional braziers are placed along qualifying straight corridor wall edges.
- A biome-specific surrounding ground plane is rendered below the walkable footprint.
- Collision is returned separately from visual geometry. GameScene adds circular solid profiles for generated nature-asset placement records and a blocking interactive profile for the training dummy.

The topology/level-definition layer and the runtime collision layer are related but not identical: the version-1 serialized format currently records walkable and solid rectangles, not every runtime profile shape and behavior.

## Biomes and inspection scene

The application exposes Shattered Reach and Hollow March as its two selectable realms. The third GameScene world index is the asset inspection gallery created by `createAssetLibraryWorld()`; it is not a third playable realm.

## Status and caveats

Implemented in source:
- Seeded primary route and branch topology.
- Walkable cells and landmark metadata.
- Entry and exit locations.
- Floor, exposed-edge walls, entry doorway and exit portal geometry.
- Separate collision representation.
- Version-1 level definition and connectivity validation.

Still requiring verification or follow-up:
- Browser review across many seeds and zoom levels.
- Automated topology and collision tests.
- Visual confirmation that all intended environment asset placements are actually mounted/rendered in the current scene path; placement metadata and collision profiles alone do not prove that an asset mesh is visible.
- Encounter, loot, quest and reward placement.
- Word-driven realm/condition/echo modifiers.
- Multi-level terrain and vertical traversal.

Do not use the older checklist or phase-boundary statements as proof that all of these later integrations exist. Current source and [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) are the status references.
