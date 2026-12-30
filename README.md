# Echo Realms

A browser-native 3D isometric action RPG foundation. Built with React, TypeScript, Vite, and Three.js; designed for static hosting on Vercel.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Local development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run typecheck
npm run build
npm run preview
```

## Current foundation

- Full-viewport WebGL scene with orthographic isometric camera.
- Fixed player-facing camera direction; zoom is the only camera control (no orbit, pan, or unlock).
- Responsive renderer and resize handling.
- Phase 2.2 modular stone architecture kit, previewed in-engine.
- Phase 2.3 stylized environmental prop kit.
- Phase 2.4 seeded procedural exploration maps with winding trails, branching dead ends, landmark clearings, and a portal exit.
- React HUD shell and realm label.

## Visual direction

The art direction is stylized, low-poly, and graphic, with broad color planes and readable silhouettes. Walkable floor, structural stone, organic props, and focal accents use distinct value/material families. Gameplay objects and enemy units must remain identifiable by silhouette as well as color; environmental decoration should never obscure combat readability.

## Phase 2.2 architecture kit

Reusable Three.js mesh constructors are in `src/world/environment/ModularArchitecture.ts`. The kit includes floor tiles, straight/corner/end-cap/damaged walls, square/fluted pillars, doorways, arches, stairs, and landings. Dimensions follow `docs/ENVIRONMENT_SCALE.md`.

See `docs/PHASE_2_2_MODULAR_ARCHITECTURE.md` for module details.

## Phase 2.3 environmental props

Reusable constructors are in `src/world/environment/EnvironmentalProps.ts`: dead trees, boulders, shrubs, crates, barrels, braziers, and fallen logs. The current lineup is an inspection preview, not final level placement. See `docs/PHASE_2_3_ENVIRONMENTAL_PROPS.md`.

## Phase 2.4 procedural world assembly\n\n`src/world/WorldGenerator.ts` generates a new seeded 3×3 room layout at scene startup. A guaranteed connected backbone links every room, optional links create loops, and room themes control contextual prop placement. Door openings align with 6 m corridors; corridors occupy only the gap between room edges. The current generator is single-level by design: it does not create stairs until paired landing and elevation constraints are implemented. See `docs/PHASE_2_4_PROCEDURAL_WORLD_ASSEMBLY.md`.\n\n## Architecture direction

All gameplay runs in the browser. Keep game state and simulation client-side; use Vercel for static hosting and optional serverless services only if later systems require them. World architecture should support word-defined realm/zone identifiers. Future realm content should be data-driven rather than hard-coded into the renderer.

## Current limitations

The current scene renders a procedurally assembled single-level environment, not a complete playable environment. Environmental props are decorative and do not yet have collision. Collision boundaries, player character, enemies, combat, inventory, save systems, and the Echo Gate word-combination system remain unimplemented.

## Next Phase 2 work

1. Assemble modular architecture and props into a coherent environment.
2. Implement collision boundaries and movement clearance.
3. Establish the consistent asset-loading and caching pipeline.
