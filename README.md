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
- Phase 2.2 authored modular stone architecture kit, previewed in-engine.
- React HUD shell and realm label.

## Phase 2.2 architecture kit

Reusable Three.js mesh constructors are in `src/world/environment/ModularArchitecture.ts`. The first kit includes floor tiles, straight/corner/end-cap/damaged walls, square/fluted pillars, doorways, arches, stairs, and landings. Dimensions follow `docs/ENVIRONMENT_SCALE.md`.

The visual direction prioritizes high gameplay readability: cool mid-value walkable floor, lighter structural stone, dark edge definition, and restrained warm accents. Gameplay objects and enemy units will also use distinct silhouettes and value separation rather than relying on color alone.

See `docs/PHASE_2_2_MODULAR_ARCHITECTURE.md` for the module catalog, design rules, and phase boundary.

## Architecture direction

All gameplay runs in the browser. Keep game state and simulation client-side; use Vercel for static hosting and optional serverless services only if later systems require them. World architecture should support word-defined realm/zone identifiers. Future realm content should be data-driven rather than hard-coded into the renderer.

## Current limitations

The current scene is an architecture-kit preview, not a complete playable environment. Environmental props, world assembly, collision, player character, enemies, combat, inventory, save systems, and the Echo Gate word-combination system remain unimplemented.

## Next Phase 2 work

1. Add environmental props with strong silhouette and material separation.
2. Assemble modular pieces into a recognizable ruined-stone environment.
3. Implement collision boundaries and movement clearance.
4. Establish the consistent asset-loading and caching pipeline.
