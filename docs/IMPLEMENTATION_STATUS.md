# Echo Realms — implementation status

**Purpose:** Current repository handoff snapshot. Verify source and browser behavior again before making implementation decisions; this document is not a test report.

Status labels:
- **Implemented in source:** corresponding code is present.
- **Prototype:** a narrow test implementation exists; it is not a complete player-facing system.
- **Planned:** part of the intended design but not implemented in the inspected source.
- **Needs verification:** code exists but visual/browser/device acceptance has not been established here.

## Runtime and application

| Area | Status | Notes |
|---|---|---|
| React + TypeScript + Vite + Three.js application | Implemented in source | `src/main.tsx`, `src/ui/App.tsx`, `src/world/GameScene.ts`. |
| Orthographic isometric camera | Implemented in source | Fixed camera offset; player follow in Playing Mode. |
| Developer camera inspection | Implemented in source | WASD screen-plane pan is enabled in Developer Mode. |
| Browser resize handling | Implemented in source | GameScene observes host size. |
| Graphics settings | Implemented in source | Pixel ratio, antialiasing, shadows, tone mapping, exposure, fog/render distance and texture filtering settings are defined. |
| Fullscreen request | Implemented in source | Uses browser Fullscreen API when available; browser controls permission/support. |

## World and environment

| Area | Status | Notes |
|---|---|---|
| Seeded tile topology | Implemented in source | Main route, side branches, walkable cells, clearings and landmarks are produced before Three.js meshes. |
| World geometry assembly | Implemented in source | Floor tiles, exposed-edge walls, entrance doorway, exit portal, braziers and surrounding terrain. |
| Two realm biomes | Implemented in source | Shattered Reach and Hollow March. The UI offers these two realm selections. |
| Asset inspection gallery | Implemented in source | Third GameScene world index is a non-gameplay asset library. |
| Serializable level definition | Implemented in source | Version 1 graph, asset placements and legacy rectangle collision data; validation checks IDs, dimensions and entry-to-exit connectivity. |
| Vertical/multi-floor terrain | Deferred | Current floor system is one horizontal plane. |
| Word-driven realm generation | Planned | No Echo Gate/word selection or modifier pipeline in current inspected runtime. |
| Encounter and reward placement | Planned | Not part of current level generator output. |

## Player and combat

| Area | Status | Notes |
|---|---|---|
| Knight GLB character | Implemented in source | Loaded directly by PlayerCharacter through GLTFLoader. |
| Idle/walk/run/basic attack animation selection | Implemented in source | Clips are found by name patterns; fallbacks are used when clips are absent. |
| WASD and virtual joystick movement | Implemented in source | Screen-relative movement; movement is collision-resolved. |
| Move-speed stat and locomotion animation scaling | Implemented in source | Movement speed and locomotion playback time scale use the same multiplier. |
| Sword attachment and swing trail | Implemented in source | Sword attaches to a detected right-hand bone; dynamic ribbon samples sword-tip movement. |
| Basic attack against training dummy | Prototype | Damage, hit feedback, floating damage number, critical chance and camera shake exist for the training target. |
| Character attributes and XP model | Implemented in source | Power, Toughness, Agility; level cap 100; three attribute points per level. |
| Active-skill cooldown manager | Implemented in source | Reusable timer manager; cooldowns remain independent from skill animation playback. |
| Skill action-priority policy | Implemented in source | `SkillActionLock` distinguishes exclusive actions from non-locking background actions. Only exclusive Cleave is currently wired to execution. |
| Cleave | Prototype | First playable active skill in slot 1 (Q/HUD button): forward 4.35-unit, 62-degree arc; 1.3× basic base damage; 5-second base cooldown; dedicated clip preferred, slower basic-clip/gold-trail fallback. Training dummy is the only current target. Browser/gameplay acceptance needs verification. |
| Four-slot active-skill HUD | Implemented in source | Four slots are shown in Playing Mode. Cleave is equipped in slot 1 (Q); slots 2–4 remain empty. Slot data and desktop hotkeys are defined in `src/world/combat/SkillSlots.ts`. Cooldowns are keyed by skill ID, not slot ID; React displays a numeric overlay for an equipped skill while its cooldown is active. |
| Active-skill keyboard routing | Implemented in source | Q/E/R/F route to slots 1–4 in Playing Mode. Q activates Cleave; E/R/F remain inert because those slots are empty. W remains reserved for WASD movement. |
| Enlarged shared basic-attack HUD control | Implemented in source | The React HUD attack button is 1.10× the previous desktop and mobile dimensions and supports pointer hold. Visual/device behavior needs verification. |
| Enemy framework and AI | Planned | Training dummy is not an enemy archetype or enemy AI. |
| Inventory/equipment/loot | Planned | Item bonus inputs exist in stats model; inventory/equipment loop is not implemented by that fact alone. |
| Persistent saves | Planned | Not part of the inspected current runtime. |

## Collision and mobile

| Area | Status | Notes |
|---|---|---|
| X/Z collision world | Implemented in source | Walkable rectangles, legacy solid rectangles and configurable profiles. |
| Collision profile shapes/behaviors | Implemented in source | Rectangle/circle; none, solid, slow, damage, restricted, interactive. |
| Player collision-aware movement | Implemented in source | Uses radius 0.35 and substepped movement resolution. |
| Mobile joystick | Implemented in source | Pointer-captured virtual stick. |
| Mobile pinch zoom | Implemented in source | Touch gesture state exists in GameScene; verify on target devices after changes. |
| Mobile basic-attack HUD control | Implemented in source | Shared HUD button supports held pointer input in Playing Mode; touch-device sizing is enlarged 1.10×. |
| Mobile layout / landscape controls | Needs verification | Four skill slots (Cleave equipped in slot 1) and enlarged attack button are positioned bottom-right; verify portrait/landscape and small screens on real devices. |

## Quality and verification

- Build scripts: `npm run typecheck`, `npm run build`.
- Asset validation: `npm run assets:check`; this validates manifest/file metadata and GLB container headers, not 3D visual quality.
- No claim is made here that every realm seed, zoom level, mobile device, combat edge case or performance target has passed QA. Cleave and action-priority behavior have not yet been browser/device verified in this task.
