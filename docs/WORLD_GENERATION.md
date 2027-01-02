# Procedural world generation

## Purpose and design intent

Echo Realms generates a continuous outdoor/ruined-realm exploration footprint rather than repeating a grid of same-sized rooms. The player should be able to follow a readable primary route, take side paths, find dead ends and reach a distinct exit.

The generator is split into two stages so topology can be reasoned about independently of Three.js rendering:

1. `TileMapGenerator.ts` creates deterministic grid topology from a seed and options.
2. `WorldGenerator.ts` converts that topology into floor/wall geometry, terrain, props, collision data and a serializable level description.

This separation is intentional: layout rules should be testable and serializable without requiring rendered meshes.

## Topology model

The generated `TileMap` contains:
- `mainPath`: ordered grid cells forming the primary route.
- `branchPaths`: side paths attached to the main route.
- `corridorCells` and `roomCells`: cells used to expand route width and clearing footprints.
- `walkableCells`: the combined set of cells considered walkable.
- `landmarks`: semantic markers such as entry, grove, shrine, storehouse, ruin, sanctum and treasure room.
- `entrance` and `exit`: grid-cell coordinates.

The current generator uses a seeded pseudo-random stream. With the same seed and same options, topology and seeded placement decisions are reproducible. When no seed is passed to `generateWorld`, the world generator chooses a random seed; a new scene can therefore produce a different map.

Current world-generation options include seed, path width, segment length, branch count and biome. The runtime currently calls it with a 4 m cell size, 12 m default path width, 26 m segment length and 12 requested branches.

## Current route construction

The current topology implementation builds an eastbound primary spine one adjacent grid cell at a time. It adds bounded north/south drift to make the route wind while preserving forward progress. Branch paths are then attached at distinct points along the interior of the main route. Path expansion creates wider walkable footprints around the grid paths; clearing/room cells are represented separately so later geometry assembly can style them differently.

The key invariant is connectivity: every primary path step must be adjacent (Manhattan distance one), and the serializable level definition is validated to ensure an unbroken main-route connection from entry to exit. Branches are optional exploration offshoots; they must not be required to reach the exit.

## Geometry assembly

`WorldGenerator.ts` consumes the topology and constructs:
- Chunked `InstancedMesh` floor groups using 4 m cells. Chunks have independent bounding spheres for frustum culling.
- Wall runs derived from exposed walkable-cell edges. A wall is not generated on an edge where the neighboring cell is walkable.
- Entry doorway geometry and a portal at the exit/sanctum.
- A fixed 9 × 9 tile (36 × 36 m) entrance training chamber. Its floor cells are authored in the tile topology, rotated with the generated map, and enclosed by the same exposed-edge wall assembly as every other room.
- Occasional braziers on qualifying straight corridor wall edges.
- A non-walkable surrounding ground plane with a biome-specific appearance. Its elevation is derived from the generated floor mesh bounds, and it is registered as a placement-support surface without becoming walkable.
- A shared `GroundSurfaceSystem` that samples tagged floor/terrain meshes and supplies world contact points/normals for wall runs, braziers, the entrance doorway and exit portal. The player, training dummies and Cleave telegraph reuse the same surface registry in GameScene.
- Environment asset placement records outside walkable tiles; GameScene registers their collision profiles independently of when their visuals are visible.

Static wall/doorway meshes are merged by material in spatial chunks. The current code intentionally keeps several possible landmark architecture families disabled; do not assume every semantic landmark enum currently renders a fully dressed landmark.

## Fixed entrance training chamber

The first room is deliberately set-designed rather than procedurally sized. `TileMapGenerator` adds a 9 × 9 cell rectangle around the entrance (36 × 36 m at the standard 4 m tile size). The rectangle extends two cells behind the entrance and six cells forward, with four cells of clearance on either side. It is rotated together with the rest of the generated topology, so the doorway and the room's forward axis remain aligned.

The primary route stays straight through the chamber and leaves through one deliberate forward opening into the procedural exploration route. Branch attachment starts beyond the chamber so random branches cannot punch unplanned openings through its side walls. `WorldGenerator` creates floor tiles and walkable collision rectangles from this exact cell set, then derives walls from exposed edges. The rear doorway is the room's entrance; the forward route opening is its exit.

`GameScene` places the ten-dummy test pattern in two side bays: the solo dummy and half-circle of six sit on one side of the main route, while the row of three sits on the other. The 12 m-wide main-route corridor remains clear from the entrance through the forward room opening. Every dummy's 0.72 m circular footprint must remain at least 0.75 m beyond the corridor edge and pass `CollisionWorld.canOccupy` before it is added. The dummies still block movement within their side bays, but cannot obstruct the route to the next room. The rest of the realm remains seeded and procedural.

## Level definition and validation

`src/world/level/LevelDefinition.ts` defines a renderer-independent version-1 format:
- Metadata: format version, id, name, seed and units.
- Graph: nodes and connections, each marked as main or branch route.
- Entry and exit node IDs.
- Environment asset placement records.
- Walkable and solid rectangle collision data.

Validation checks required IDs, duplicate IDs, finite coordinates/dimensions, known asset keys, connection references and widths, and entry-to-exit reachability. It separately checks that main-route connections alone provide a continuous entry-to-exit route. The format is intentionally versioned so future schema changes can be handled explicitly.

Important limitation: the current format stores legacy rectangle collision arrays. It does not serialize every runtime CollisionProfile behavior/shape (such as circular slow/damage/interactive profiles) as a general profile schema.

## Biome identity

The current selectable biomes are:
- **Shattered Reach:** generated earth texture with subtle embedded stone marks.
- **Hollow March:** loaded ground texture at `public/assets/terrain/hollow-march-ground.webp`.

The biome option currently selects the ground appearance; it is not yet a full word-driven environment/encounter modifier system.

## Design decisions and rationale

- **Topology before rendering:** keeps layout generation decoupled from meshes and makes deterministic validation possible.
- **One guaranteed spine plus optional branches:** protects navigation to the exit while allowing exploration and dead ends.
- **Adjacent orthogonal grid steps:** avoids diagonal gaps and makes floor/wall edge derivation predictable.
- **Chunked instancing and merged static architecture:** reduces object/draw overhead and enables spatial culling at chunk boundaries.
- **Separate visual and collision representations:** allows footprint tuning without reshaping meshes and prevents decoration from blocking by accident.

## Current gaps / next development

- Add automated seeded topology tests, including connectivity, branch attachment, no self-intersecting main route, and entrance/exit invariants.
- Test many seeds for visual path quality, unwanted wall gaps, route readability and blocked approaches.
- Add encounter and reward placement as data, not hard-coded mesh decoration.
- Expand semantic landmark assembly only when each asset family is ready and reviewed.
- Add word-driven realm configuration as a separate input layer over biome/layout generation.
- Keep vertical terrain deferred until floor transitions, landing validation and 3D collision/navigation are designed together.

## Source files

- `src/world/TileMapGenerator.ts`
- `src/world/WorldGenerator.ts`
- `src/world/GroundSurfaceSystem.ts`
- `src/world/level/LevelDefinition.ts`
- `src/world/GameScene.ts`
