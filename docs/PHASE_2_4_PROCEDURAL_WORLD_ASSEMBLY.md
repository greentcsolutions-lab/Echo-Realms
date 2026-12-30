# Echo Realms — Phase 2.4 Procedural World Assembly

**Status:** Initial seeded world generator implemented in Three.js  
**Units:** 1 world unit = 1 meter  
**Layout:** Connected grid of modular rooms and corridors  
**Generation:** Seeded deterministic random generation

## Design goals

Every map should vary between playthroughs while remaining spatially coherent and traversable. Randomness selects and decorates a valid structure; it does not place independent objects without regard for the level graph.

## Generator

Source: `src/world/WorldGenerator.ts`

- Generates a configurable 2–4 room grid per side (default 3 × 3).
- Uses a seeded PRNG. A generated seed reproduces the same layout and prop choices.
- Builds a guaranteed connected backbone: every room has a route to the entry room.
- Adds optional extra links to create loops and alternate routes.
- Chooses room identities from entry, grove, shrine, storehouse, ruin, and sanctum.
- Ensures the final room is a sanctum landmark.
- Assembles room floors, wall runs, door openings, corridors, pillars, and contextual props.
- Returns the generated group, seed, room count, connection count, and room kinds.

## Spatial constraints

- Room sizes are snapped to the 4 m architectural module (16, 20, or 24 m).
- Room spacing is clamped to leave at least a 10 m gap between room boundaries.
- Corridors are 6 m wide and span only the gap between room edges, not through room interiors.
- A connected room edge gets a doorway opening aligned to the corridor centerline.
- Closed edges remain walled.
- Props are positioned away from room entrances and the central traversal space.
- The generator currently uses one elevation plane. It intentionally generates no staircases or vertical transitions yet, so it cannot create a staircase that terminates against a wall. Multi-level generation will require paired, validated landing endpoints before stairs are introduced.

## Variation and identity

Room themes include:
- **Entry:** recognizable starting space with a brazier and supply crate.
- **Grove:** dead trees and foliage.
- **Shrine:** paired braziers and a central altar.
- **Storehouse:** grouped crates and barrels.
- **Ruin:** boulders, fallen timber, and vegetation.
- **Sanctum:** guaranteed destination landmark with a distinct altar.

The layout graph, optional loops, room themes, and prop scale/rotation vary by seed.

## Visual direction

- Preserve the stylized, low-poly, broad-plane look established in Phases 2.2 and 2.3.
- Maintain high contrast between walkable slate floor, pale masonry, organic props, and focal warm accents.
- Keep room centers and doorway approaches readable.
- Decorative clutter must not overwhelm the path network or obscure future enemies and interactables.
- Keep the fixed isometric camera and zoom-only control.

## Runtime integration

`src/world/GameScene.ts` now generates a new world when the scene initializes and logs the seed and topology summary. The previous isolated architecture and prop preview lineups are replaced by the assembled generated map.

## Phase boundary and remaining validation

This is the first coherent single-level generator, not the final procedural dungeon system. It does not yet implement multi-level terrain, stairs, collision-aware placement, enemy/loot spawn logic, biome transitions, or the .hack-inspired word/realm modifier system.

- [x] Seeded procedural layout.
- [x] Guaranteed connected room graph.
- [x] Optional route loops.
- [x] Doorway and corridor assembly.
- [x] Themed rooms and contextual prop placement.
- [x] Runtime scene integration.
- [ ] Browser visual review across multiple seeds and zoom levels.
- [ ] Automated graph/path and geometry validation tests.
- [ ] Multi-level transition constraints before stairs are introduced.
