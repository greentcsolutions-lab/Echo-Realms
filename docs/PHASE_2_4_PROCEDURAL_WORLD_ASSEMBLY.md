# Echo Realms — Phase 2.4 Procedural Exploration Maps

**Status:** Winding, seeded trail-network generator implemented; browser review pending  
**Units:** 1 world unit = 1 meter  
**Layout model:** Continuous navigable trail spine with optional branches, dead ends, landmark clearings, and a portal exit

## Design intent

Phase 2.4 generates an explorable outdoor/ruined-realm footprint rather than a grid of similarly sized connected rooms. A map should feel like a place to explore: the player follows a winding route, discovers side trails, encounters dead ends, and eventually locates the exit.

Every generated level has:
- A recognizable entrance.
- A guaranteed continuous primary route.
- A guaranteed reachable exit landmark with a portal returning to town.
- Branching side paths, including intentional dead ends.
- Seed-controlled route shape, branches, landmark placement, and environmental scatter.

## Generation pipeline

Source: `src/world/WorldGenerator.ts`

1. Create a deterministic random stream from the supplied seed.
2. Build a winding, forward-progressing primary route from the entrance.
3. Use orthogonal elbows so trails turn cleanly instead of cutting diagonal corners.
4. Place optional landmark clearings along the main route.
5. Grow side branches from multiple spine locations; branches terminate naturally as dead ends.
6. Assemble trail surfaces, broken low stone edging, clearings, and themed props.
7. Place a distinct exit portal at the final sanctum clearing.
8. Return topology metadata and the entrance/exit world positions.

## Layout and traversal rules

- The primary spine is a connected sequence; its last node is always the exit sanctum.
- Side branches attach to existing primary-route nodes and cannot become disconnected.
- Branches use multiple segments and terminate as dead ends unless they happen to meet an existing route boundary (duplicate positions are rejected).
- Paths are 10–16 m wide (default 12 m), with wider clearings (20–26 m) to give the environment a more substantial exploration scale.
- Segment lengths are 20–34 m (default 26 m).
- Landmark clearings widen the trail to 10–14 m.
- No stairs or elevation changes are generated in this phase. Vertical traversal remains deferred until paired landing and collision validation exist.
- The entrance and exit are distinct; the exit is always at the far end of the primary spine.

## Environment identity

The generator uses the Phase 2.2/2.3 reusable architecture and prop constructors:
- Entry: recognizable stone threshold and brazier.
- Grove: dead trees and undergrowth.
- Shrine: paired braziers and altar.
- Storehouse: crates and barrels.
- Ruin: broken masonry, boulders, and fallen timber.
- Sanctum: focal altar and emissive portal ring.

The terrain uses a dark slate/earth base with broad stone trail surfaces, raised ruin walls along corridor edges, and visibly closed branch termini backed by dark chasm-like drops. Scatter is kept beyond the wall line so props do not intrude into walkable space.

## Determinism and debugging

- The same seed and options reproduce the same topology and prop choices.
- Omitting the seed creates a new layout at scene initialization.
- The generated group is named with its seed.
- Returned metadata includes path count, branch count, landmark count, entrance, exit, and primary-route length.

## Runtime integration

`src/world/GameScene.ts` creates one of two deterministic generated maps at scene startup. The Change Realm control swaps the active world group between two fixed generation seeds (1101 and 2202), disposes the previous realm's geometry/materials, and updates the HUD realm name. The camera remains fixed at its isometric angle; zoom is the only camera control.

## Acceptance checklist

- [x] Replace the uniform 3×3 room grid with a winding trail network.
- [x] Every level has an entrance and a distinct portal exit.
- [x] Main route is connected from entrance to exit.
- [x] Branching trails and dead ends are generated.
- [x] Landmarks and themed environmental props break up the route.
- [x] Generation is deterministic from a seed.
- [x] Change Realm switches between two distinct deterministic map generations.
- [ ] Browser visual review across multiple seeds and zoom levels.
- [ ] Add automated topology and geometry validation tests.
- [ ] Later connect generated paths to collision/navigation data and encounter placement.

## Explicit phase boundary

This phase creates the environment layout and visual assembly only. It does not yet implement player collision, navigation agents, combat encounter placement, reward placement in dead ends, multi-level terrain, or word-driven biome/condition modifiers. Those systems can consume the route graph in later phases.

## Collision boundaries

Generated worlds now return a separate `CollisionWorld` alongside their visual Three.js group.

- Corridor floors and landmark clearings are registered as walkable rectangles.
- Corridor side walls and branch dead-end walls are registered as solid rectangles.
- Landmark props with meaningful footprints (trees, shrubs, braziers, altar, crates, barrel, boulder, fallen log, pillar) register solid footprints.
- `CollisionWorld.canOccupy(x, z, radius)` checks that a player-sized footprint remains on walkable ground and avoids solid obstacles.
- `CollisionWorld.move(fromX, fromZ, toX, toZ, radius)` resolves movement and permits axis sliding along boundaries.
- `GameScene.canPlayerOccupy()` and `GameScene.resolvePlayerMovement()` expose these operations for the upcoming player controller.

Collision is deliberately independent of rendered meshes. This keeps decorative geometry from automatically becoming a blocker and allows later refinement of collision footprints without changing visuals.

Current limitation: collision uses axis-aligned rectangles in the X/Z plane. Sloped terrain, vertical clearance, ramps, dynamic objects, and capsule-vs-mesh collision are not implemented yet.
