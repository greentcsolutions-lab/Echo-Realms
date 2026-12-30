# Echo Realms — Phase 2.3 Environmental Props

**Status:** Initial prop library implemented in Three.js  
**Units:** 1 world unit = 1 meter  
**Style:** Stylized low-poly forms, broad color planes, readable silhouettes

## Objective

Create reusable environmental props that give future spaces scale, identity, and visual storytelling without obscuring movement or combat readability. The current scene presents the props as a separated inspection lineup; it is not a finished level composition.

## Implemented prop families

| Prop | Design intent |
|---|---|
| Dead tree | Tall, branching silhouette for landmarks and framing |
| Boulder | Angular large/small rock forms |
| Shrub | Chunky three-lobed foliage |
| Supply crate | Reinforced wooden storage prop |
| Barrel | Faceted wooden barrel with dark metal hoops |
| Brazier | Stone pedestal and emissive warm flame focal point |
| Fallen log | Horizontal organic silhouette; potential future obstacle |

## Visual readability rules

- Keep props visually distinct from the cool slate walkable floor and light structural stone.
- Prefer clear, chunky silhouettes over noisy micro-detail.
- Use warm wood and foliage colors to separate organic props from masonry.
- Use emissive orange only for deliberate focal points such as flames; do not spread it across ordinary scenery.
- Avoid placing dense props in primary combat lanes, door approaches, or the 2.5 m clear routes established in Phase 2.1.
- Decorative props have no collision behavior in this phase. Their collision and gameplay classification will be handled during Phase 2.5.
- Future interactables, loot, hazards, and enemy units must remain distinguishable from ordinary scenery by silhouette and value contrast, not color alone.
- Maintain the locked isometric camera. Validate the read at normal zoom and both zoom limits; zoom remains the only camera control.

## Source

- `src/world/environment/EnvironmentalProps.ts` — material palette and prop constructors.
- `src/world/GameScene.ts` — renders the inspection lineup alongside the Phase 2.2 architecture preview.

## Phase boundary

This phase creates the first reusable environmental prop library. It does not yet place props into a finished world, define collision, create interactive containers, or implement gameplay logic. Contextual placement belongs to Phase 2.4 world assembly; collision and boundaries belong to Phase 2.5.

## Acceptance checklist

- [x] Dead tree, boulder, shrub, crate, barrel, brazier, and fallen log constructors exist.
- [x] Stylized material palette supports clear silhouette/value separation.
- [x] Props are previewed in the Three.js scene.
- [x] Existing fixed isometric, zoom-only camera is preserved.
- [ ] Browser visual review at normal, minimum, and maximum zoom.
- [ ] Refine scale and readability after in-browser review.
- [ ] Contextual placement in a coherent world during Phase 2.4.
