# Echo Realms — project overview

## Vision

Echo Realms is a browser-based, single-player 3D isometric action RPG. Its long-term identity combines action-RPG combat, exploration, loot and character progression with a word-combination mechanic: words discovered by the player are combined at the Echo Gate to open distinct realms. A word combination is intended to influence environment, conditions, threats, encounters and rewards—not merely rename a map.

The intended first major milestone is a complete vertical slice: hub → choose/combine words → enter a generated realm → fight enemies and defeat a boss → collect rewards → return to the hub.

The word/Echo Gate system, full enemy roster, inventory, loot loop, save system and vertical-slice loop are future goals, not current implemented features.

## Platform and runtime

- Browser-native client; current stack is React, TypeScript, Vite and Three.js.
- React owns application UI. Three.js owns the 3D scene and frame loop.
- No dedicated game server or multiplayer architecture is required for the initial single-player scope.
- Vercel is the intended static hosting/deployment platform.
- Runtime models use GLB/glTF where appropriate; procedural Three.js geometry is preferred for modular geometry and stylized repeated props.
- Asset provenance and rights must be recorded in `ASSET_LICENSES.md` and the asset manifest.

## Core design constraints

- Camera: orthographic, fixed isometric direction, following the player in Playing Mode. Developer Mode has camera pan for inspection. Zoom is supported; normal player-facing orbit is not part of the design.
- Coordinate system: Y-up; X/Z are the ground plane; 1 world unit represents 1 metre.
- Visual direction: stylized fantasy with deliberate silhouettes, warm natural colors, restrained painterly surface detail and clear combat readability.
- Walkable floor, structural architecture, environment props and gameplay units must be visually distinguishable. Ground detail must not compete with combat.
- Prefer reusable, data-driven systems over one-off hard-coded content.
- Keep render meshes separate from collision proxies.
- Use original or clearly licensed assets only.

## Current application composition

- `src/main.tsx` mounts `src/ui/App.tsx`.
- `src/ui/App.tsx` owns realm selection, HUD/panels, developer/playing mode UI, mobile controls and graphics settings.
- `src/world/GameScene.ts` owns the Three.js renderer, camera, world lifecycle, player instance, input-to-movement integration, collision integration, training target and render loop.
- `src/world/TileMapGenerator.ts` generates renderer-independent grid topology.
- `src/world/WorldGenerator.ts` turns topology into Three.js environment geometry, collision data and a serializable level definition.
- `src/world/CollisionWorld.ts` owns X/Z movement boundaries and environmental collision/effect profiles.
- `src/world/player/PlayerCharacter.ts` owns the Knight model, animation mixer, sword, basic attack timing and character stats.
- `src/world/combat/CharacterStats.ts` owns shared attributes, derived stats, health and XP progression.
- `src/world/combat/SkillCooldowns.ts` owns active-skill cooldown timers; it is not the basic-attack timer.

## Development workflow

Use the repository's actual scripts:
```bash
npm install
npm run dev
npm run typecheck
npm run build
npm run assets:check
```

A successful typecheck/build is not a substitute for in-browser gameplay testing. For UI, input, animation, camera, collision, mobile and visual changes, test the affected experience in the browser and record any remaining manual verification.

## Roadmap relationship

The original development roadmap remains the long-range intent document. The current source and [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) describe what exists today. Do not treat an item in the roadmap as implemented solely because it appears in a phase definition.
