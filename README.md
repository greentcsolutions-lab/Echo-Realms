# Echo Realms

A browser-native 3D isometric action-RPG prototype built with React, TypeScript, Vite and Three.js. The project is designed for client-side single-player gameplay and static hosting on Vercel.

## Requirements and local development

- Node.js 20.19+ or 22.12+
- npm

```bash
npm install
npm run dev
```

## Validation

```bash
npm run typecheck
npm run build
npm run assets:check
npm run preview
```

`assets:check` validates the asset manifest, local file presence/size and GLB container headers. It does not replace visual, licensing, runtime or device QA.

## What exists today

- Orthographic fixed-isometric camera with player follow in Playing Mode and inspection pan in Developer Mode.
- Two selectable realm environments: Shattered Reach and Hollow March.
- Seeded procedural tile topology with a primary route, side branches, walkable clearings, entrance and exit.
- Modular environment geometry, floor chunks, exposed-edge wall runs, portal and biome ground.
- X/Z collision world with walkable regions, solid boundaries and configurable collision profiles.
- Knight GLB player with idle/walk/run/attack animation selection, procedural sword, swing trail and collision-aware movement.
- Basic-attack test loop against a training dummy, including hit response, damage numbers and critical feedback.
- Character attributes, derived stats, XP/level progression and attribute allocation.
- Developer-only free stat overrides.
- Mobile virtual joystick, enlarged shared basic-attack control, four active-skill HUD slots, desktop Q/E/R/F slot bindings, zoom UI and pinch-zoom support in the scene input layer.
- Versioned, serializable level definition with structural and entry-to-exit route validation.
- A non-gameplay asset inspection gallery accessible as the third GameScene world index.

This is a working prototype foundation, not yet a complete action RPG. In particular, the training dummy is not enemy AI; Cleave is the first playable active skill; the remaining mapped skills, skill unlock/equip flow, inventory/equipment, loot, saves, Echo Gate word combinations, encounters and bosses are not implemented in the inspected runtime.

## Visual direction

Stylized fantasy with deliberate silhouettes, warm natural colors, painterly restraint and readable combat space. Floor detail should remain subtle; player, enemies, interactables and hazards must remain legible against the environment. See `docs/art-direction-brief.md` and `docs/PHASE_2_6_STYLIZED_ASSET_LIBRARY.md`.

## Documentation

Start with [the developer documentation index](docs/README.md). It links the project overview, current implementation status, world-generation explanation, player/combat guide, collision system, camera/mobile controls, decisions and deferred work.

The original development roadmap is the long-range plan. It is not a statement that every roadmap feature currently exists. Source code is authoritative for current behavior; update documentation alongside code changes.
