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
- Seeded procedural tile topology with a primary route, side branches, walkable clearings, entrance and exit; the entrance begins in a fixed 36 × 36 m training chamber.
- Modular environment geometry, floor chunks, exposed-edge wall runs, portal and biome ground.
- X/Z collision world with walkable regions, solid boundaries, configurable collision profiles, continuous held-cursor movement and collision-aware target approach around generated-map corners. A separate mesh-derived ground-surface sampler resolves floor contact height and normal for the player, training dummies, walls, braziers, doorway/portal fixtures, pointer aiming and grounded presentation without assuming a fixed floor Y.
- Knight GLB player with idle/walk/run/attack animation selection, procedural sword, swing trail and collision-aware movement. Movement input is buffered through committed attack frames; Cleave recovery can be canceled by movement, and a held basic attack can cancel skill recovery after impact so the next action does not wait for an idle transition.
- Basic-attack, Cleave and Whirlwind test loop in a fixed entrance-room layout: one solo dummy, a row of three and an entrance-open half-circle of six, all positioned in side bays outside the clear main-route lane. Basic attacks only damage targets within 2.4 m; Cleave has a 3.0 m forward-arc range and resolves against each target's ground-plane footprint. Each dummy has independent health and hit feedback.
- Character attributes, derived stats, XP/level progression and attribute allocation.
- Developer-only free stat overrides, grouped under Settings > Developer.
- Unified Settings menu with selectable desktop Mouse & Keyboard / Keyboard Only profiles, optional click-to-attack, nested graphics options, fullscreen and camera zoom actions. Playing Mode focuses the game canvas and suppresses cancelable browser/page keyboard defaults plus native canvas context-menu, drag and selection actions; Escape, accessible Tab navigation and browser/OS close or quit commands remain available. Settings > Controls also provides a persistent, optional debug monitor available in both Developer and Playing Mode, showing render metrics and live pointer/keyboard/movement state. While holding left-click to steer, hovering a combat target switches to collision-safe approach and basic attacks until the cursor leaves the target.
- Five active-skill HUD slots with profile-specific Q/W/E/R/T or I/O/J/K/L desktop bindings; Cleave occupies slot 1 and Whirlwind slot 2. Active abilities are classified in `src/world/combat/SkillDefinitions.ts` by gameplay category, targeting style, exclusive/background action priority, device-specific aim input, movement and recovery rules, and combat tuning. Cleave uses held directional aiming with a bright white ground-sector overlay (no direction arrow): mobile players hold the skill button and drag relative to that exact touch-down point (treated as local 0,0), so aim direction is independent of HUD placement; the left joystick remains available. Mouse & Keyboard players hold Q and aim with the mouse while WASD can reposition through the committed hit frame; an already-held left-click movement input remains held and resumes steering after the aim/committed lock ends. Keyboard Only activates immediately toward the nearest combat target. Its 3.0 m, 78-degree half-angle telegraph samples the active walkable mesh and follows that surface's height and normal rather than assuming a fixed floor elevation. The damage query accounts for target-footprint overlap at the sector boundary. Movement can cancel Cleave recovery, and basic attacks can cancel skill recovery after the hit frame. Whirlwind makes one 360° hit within a 3.2 m radius while allowing normal-speed movement and never auto-targeting. Active skills use the same sword-trail renderer as basic attacks, with twice the ribbon half-width and a brighter warm-gold color. No skill-specific impact meshes, particles, ground rings or hit camera impulses are currently rendered. Space basic attack and mobile joystick/touch controls remain available.
- Versioned, serializable level definition with structural and entry-to-exit route validation.
- A non-gameplay asset inspection gallery accessible as the third GameScene world index.

This is a working prototype foundation, not yet a complete action RPG. In particular, the training dummy is not enemy AI; Cleave and Whirlwind are initial skill prototypes, while Dash Strike, background buffs/AoE/DoT skills, skill unlock/equip flow, inventory/equipment, loot, saves, Echo Gate word combinations, encounters and bosses are not implemented in the inspected runtime.

## Visual direction

Stylized fantasy with deliberate silhouettes, warm natural colors, painterly restraint and readable combat space. Floor detail should remain subtle; player, enemies, interactables and hazards must remain legible against the environment. See `docs/art-direction-brief.md` and `docs/PHASE_2_6_STYLIZED_ASSET_LIBRARY.md`.

## Documentation

Start with [the developer documentation index](docs/README.md). It links the project overview, current implementation status, world-generation explanation, player/combat guide, collision system, camera/mobile controls, decisions and deferred work.

The original development roadmap is the long-range plan. It is not a statement that every roadmap feature currently exists. Source code is authoritative for current behavior; update documentation alongside code changes.
