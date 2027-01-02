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
| Unified Settings menu | Implemented in source | Controls, Graphics, Display and Developer sections are grouped in one React settings panel; Graphics is no longer a separate top-level menu. Control and graphics preferences are stored in browser local storage. Settings > Controls includes a persistent Show debug monitor toggle, independent of game mode and enabled by default. |
| Graphics settings | Implemented in source | Render scale, antialiasing, shadow enable/resolution/filtering, tone mapping, exposure, fog and render distance are exposed and applied. Legacy `textureFiltering` is not currently applied to textures. |
| Display settings | Implemented in source | Fullscreen request/exit and camera zoom reset are available from Settings; fullscreen remains browser-controlled. |
| Playing Mode browser-default suppression | Implemented in source; needs browser verification | The game canvas receives keyboard focus on entry and mouse interaction. While focused in Playing Mode, a capture-phase handler suppresses cancelable browser/page keyboard defaults without stopping game input; Escape, Tab and common browser/OS close or quit shortcuts remain available. Canvas context-menu, drag and selection defaults are suppressed. Browser-chrome and OS shortcuts intercepted outside the page cannot be overridden. |
| Developer stat overrides | Implemented in source | Located under Settings > Developer; editing remains gated to Developer Mode. |
| Live debug monitor | Implemented in source; needs browser verification | Optional overlay available in Developer and Playing Mode. Shows rendering counts and asset status plus latest keyboard/pointer events and ages, pointer coordinates, mouse-steer state/vector, whether the scene still tracks the mouse-steer pointer, held keys, joystick magnitude, movement target, Cleave/lock state, measured player displacement speed and movement-reset reason. Preference is stored with control settings. It is a latest-state monitor, not a persistent event log. |
| Fullscreen request | Implemented in source | Uses browser Fullscreen API when available; browser controls permission/support. |

## World and environment

| Area | Status | Notes |
|---|---|---|
| Seeded tile topology | Implemented in source | Main route, side branches, walkable cells, clearings and landmarks are produced before Three.js meshes. |
| World geometry assembly | Implemented in source | Floor tiles, exposed-edge walls, entrance doorway, exit portal, braziers and surrounding terrain. |
| Two realm biomes | Implemented in source | Shattered Reach and Hollow March. The UI offers these two realm selections. |
| Asset inspection gallery | Implemented in source | Third GameScene world index is a non-gameplay asset library. |
| Serializable level definition | Implemented in source | Version 1 graph, asset placements and legacy rectangle collision data; validation checks IDs, dimensions and entry-to-exit connectivity. |
| Ground-surface sampling | Implemented in source | `GroundSurfaceSystem` raycasts tagged walkable and placement-support meshes and returns world point, normal, surface type and identity; player, training dummies, generated walls, braziers, doorway/portal fixtures, pointer projection and Cleave telegraph use samples rather than fixed floor Y values. |
| Vertical/multi-floor terrain and elevation-aware collision | Deferred | Surface sampling can resolve mesh elevation/normal, but movement collision and navigation remain X/Z-only; stairs, slope rules and floor transitions are not implemented. |
| Word-driven realm generation | Planned | No Echo Gate/word selection or modifier pipeline in current inspected runtime. |
| Encounter and reward placement | Planned | Not part of current level generator output. |

## Player and combat

| Area | Status | Notes |
|---|---|---|
| Knight GLB character | Implemented in source | Loaded directly by PlayerCharacter through GLTFLoader. |
| Idle/walk/run/basic attack animation selection | Implemented in source | Clips are found by name patterns; fallbacks are used when clips are absent. |
| Cleave animation, directional aiming and hit resolution | Prototype in source; needs browser/device verification | Touch and Mouse & Keyboard use hold-to-aim with a bright white translucent 3.0-unit/78-degree ground-sector overlay only (no arrow), positioned from the player's sampled active walkable surface point/normal. Touch aim uses the HUD press as local `(0, 0)` and projects thumb displacement through the camera basis, independent of the button's screen location. Aim preserves left-joystick movement on touch and enables WASD alongside Q+mouse aim on desktop, retaining held WASD until released through the committed hit frame; the sector follows the player; touch keeps its activation-origin drag direction stable while desktop mouse aim reprojects the stationary pointer against the moving player/camera. Release commits facing. Skill activation preserves an already-held left-click movement pointer; Cleave aim temporarily reuses its coordinates and pauses steering without releasing the held state, then steering resumes from the latest pointer position when movement is permitted. Actual pointer-up/cancel releases it. The committed swing locks movement only until its hit frame; after impact, movement or a buffered basic attack can cancel recovery. The debug monitor exposes raw pointer activity, retained mouse state and measured movement. Keyboard Only activates immediately toward the nearest valid target, falling back to current facing. Damage checks each registered target's ground-plane footprint, including overlap at the sector edge. The doubled warm-gold sword ribbon remains the only skill-specific weapon presentation; extra impact meshes, particles and hit camera impulses remain disabled. |
| Skill definitions and classification | Implemented in source for current abilities | `SkillDefinitions.ts` classifies abilities by category, targeting style, action mode, per-profile aim input, movement policy, recovery cancellation and combat tuning. Cleave is a directional-area exclusive attack with relative touch drag, world-pointer desktop aim and Keyboard Only auto-target; Whirlwind is a self-centered-area exclusive attack with no aim. The registry supports future movement, buff and persistent-effect categories, but no such additional playable skills are defined. |
| Whirlwind animation and hit resolution | Prototype | Slot 2 performs one 360° hit in a 3.2-unit radius (matching the training-dummy half-circle radius) for 1.0× basic-attack base damage. It never auto-targets or faces a selected dummy and allows normal-speed collision-resolved movement during its 0.72-second spin; it prefers a named GLB spin clip and otherwise rotates the model procedurally while playing an attack clip. The sword ribbon uses twice the basic-attack half-width and a brighter warm-gold color. Skill-specific rings, blade bands, sparks and confirmed-hit camera impulses are disabled. Movement or a buffered basic attack can cancel post-impact recovery; one animation-timed damage pass still resolves per activation. Visual/gameplay acceptance needs verification. |
| Desktop Keyboard Only controls | Implemented in source | WASD movement, I/O/J/K/L skill-slot routing and Space basic attack. |
| Desktop Mouse & Keyboard controls | Implemented in source; needs browser verification | Holding left-click on ground continuously steers toward the cursor's current ground position. While held, hovering a combat target switches to collision-safe target approach and basic attacks when in range; moving off the target returns to ground steering. Direct target clicks retain their existing approach/attack behavior. Q/W/E/R/T skill-slot routing and Space basic attack remain available. |
| Mobile controls | Implemented in source; Cleave movement during aim needs device verification | Virtual joystick movement and touch HUD controls remain available regardless of selected desktop profile. Cleave uses a held HUD button and same-thumb drag with the right thumb while preserving left-joystick movement; movement input is retained through the committed hit lock and resumes at the first cancelable recovery frame. |
| Move-speed stat and locomotion animation scaling | Implemented in source | Movement speed and locomotion playback time scale use the same multiplier. |
| Sword attachment and swing trail | Implemented in source | Sword attaches to a detected right-hand bone; dynamic ribbon samples sword-tip movement. |
| Basic attack against training dummies | Prototype | Ten independent test targets are arranged in a fixed 36 × 36 m (9 × 9 tile) entrance chamber: the solo dummy and entrance-open half-circle of six occupy one side bay, while the row of three occupies the opposite side bay. Every 0.72 m dummy footprint is validated against walkable floor bounds and held at least 0.75 m beyond the 12 m main-route corridor. Each has an overhead health bar; ordinary basic attacks re-evaluate every swing and only damage the nearest target within 2.4 m, while an explicit click-to-attack approach remains authoritative once its target enters range. Needs browser/gameplay verification. |
| Character attributes and XP model | Implemented in source | Power, Toughness, Agility; level cap 100; three attribute points per level. |
| Active-skill cooldown manager | Implemented in source | Reusable timer manager; cooldowns are keyed by skill ID and remain independent from skill animation playback. |
| Skill action-priority policy | Implemented in source | `SkillActionLock` distinguishes exclusive actions from non-locking background actions. Cleave and Whirlwind use exclusive mode; Whirlwind permits movement throughout. Cleave permits movement while aiming and unlocks movement/basic attacks after its hit frame; either movement or a buffered basic attack can cancel post-impact recovery. Other exclusive skills remain blocked until the current action releases its lock. |
| Five-slot active-skill HUD | Implemented in source | Five slots are shown in Playing Mode. Cleave is equipped in slot 1 and Whirlwind in slot 2; slots 3–5 remain empty. Profile-specific desktop hotkeys remain defined in `src/world/combat/SkillSlots.ts`; cooldowns are keyed by skill ID. |
| Active-skill keyboard routing | Implemented in source | Keyboard Only maps I/O/J/K/L; I activates Cleave immediately toward the nearest target. Mouse & Keyboard maps Q/W/E/R/T; holding Q aims Cleave with the mouse and release commits. O/W activates Whirlwind; slots 3–5 remain inert. |
| Enlarged shared basic-attack HUD control | Implemented in source | The React HUD attack button is 1.10× the previous desktop and mobile dimensions and supports pointer hold. Visual/device behavior needs verification. |
| Enemy framework and AI | Planned | Training dummy is not an enemy archetype or enemy AI. |
| Inventory/equipment/loot | Planned | Item bonus inputs exist in stats model; inventory/equipment loop is not implemented by that fact alone. |
| Persistent saves | Planned | Not part of the inspected current runtime. |

## Collision and mobile

| Area | Status | Notes |
|---|---|---|
| X/Z collision world | Implemented in source | Walkable rectangles, legacy solid rectangles and configurable profiles. |
| Collision profile shapes/behaviors | Implemented in source | Rectangle/circle; none, solid, slow, damage, restricted, interactive. |
| Player collision-aware movement | Implemented in source | Uses radius 0.35 and substepped X/Z movement resolution. After collision, the destination is sampled on the player's active ground surface to update world height and orientation. Mouse path waypoints are still planned against X/Z walkable rectangles and solid profiles. |
| Mobile joystick | Implemented in source | Pointer-captured virtual stick. |
| Mobile pinch zoom | Implemented in source | Touch gesture state exists in GameScene; verify on target devices after changes. |
| Mobile basic-attack HUD control | Implemented in source; needs device verification | Shared HUD button supports held pointer input in Playing Mode, suppresses native text selection/touch callouts, and uses touch-action suppression while held; confirm on iOS Safari and Android Chrome. |
| Mouse steering / target approach | Implemented in source; needs browser verification | Held ground pointer is re-raycast every frame and supplies a continuous direction vector resolved through collision movement; target clicks optionally route to an attack-range point and attack on arrival using the generated tile graph. Verify cursor tracking, wall contact, target approach and attack/release behavior in browser. |
| Mobile layout / landscape controls | Needs verification | Five skill slots (Cleave equipped in slot 1) and enlarged attack button are positioned bottom-right; verify portrait/landscape and small screens on real devices. |

## Quality and verification

- Build scripts: `npm run typecheck`, `npm run build`.
- Asset validation: `npm run assets:check`; this validates manifest/file metadata and GLB container headers, not 3D visual quality.
- No claim is made here that every realm seed, zoom level, mobile device, combat edge case or performance target has passed QA. Cleave movement during aim, buffered basic attacks, recovery cancellation and skill interruption behavior still require browser/device verification.
