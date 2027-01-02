# Architectural decisions and rationale

This is the concise decision record for choices that future implementation work should preserve unless a change is explicitly discussed and documented.

## ADR-001 — Browser-first single-player runtime

**Decision:** Keep initial gameplay and simulation client-side in the browser. Use React for UI and Three.js for the game scene.

**Reason:** The current product target is a single-player browser game; a dedicated authoritative game server and multiplayer synchronization would add complexity before the core loop exists.

**Implication:** Persistence should initially use browser-local storage (the roadmap names IndexedDB for character/world saves and localStorage for small preferences). Do not add backend services without a specific requirement.

## ADR-002 — Separate UI and render loop

**Decision:** React owns menus, HUD and panels; GameScene owns Three.js rendering and frame-driven simulation.

**Reason:** React UI updates should not be coupled to the render loop or require rebuilding the scene.

**Implication:** Route state and user input across a clear boundary. Avoid placing per-frame simulation in React components.

## ADR-003 — Topology before rendered geometry

**Decision:** Generate a renderer-independent TileMap before creating Three.js world objects.

**Reason:** Connectivity, route structure and deterministic generation can be validated without mesh inspection.

**Implication:** Keep route rules in TileMapGenerator; keep mesh assembly in WorldGenerator.

## ADR-004 — Guaranteed main route with optional branches

**Decision:** Every generated map must preserve a continuous primary route from entry to exit; branches are optional exploration.

**Reason:** Exploration and dead ends add discovery without risking an unreachable exit.

**Implication:** Any new branch/landmark algorithm must preserve main-route connectivity and should add automated seed-based tests.

## ADR-005 — Collision proxies separate from render meshes

**Decision:** Store X/Z collision data independently of rendered geometry.

**Reason:** Visual assets can change, stream or be culled without changing gameplay boundaries; collision tuning does not require mesh edits.

**Implication:** New props need an explicit collision role and footprint. Decorative objects should remain non-blocking unless gameplay requires otherwise.

## ADR-006 — Fixed isometric camera

**Decision:** Keep the camera orthographic and fixed in isometric orientation during normal play. Zoom is allowed; orbit is not part of the current control contract.

**Reason:** Stable framing supports readable navigation and consistent visual design.

**Implication:** Evaluate room dimensions, assets and controls at the locked view. Developer Mode may pan for inspection without changing the player-facing camera contract.

## ADR-007 — Separate basic attack timing from active skill cooldowns

**Decision:** Attack Speed scales basic-attack animation playback and its next-attack interval. Cooldown Reduction scales active-skill cooldown timers only.

**Reason:** Basic attacks are animation-timed; active skills use explicit cooldown timers. Conflating the two creates unintuitive stat interactions.

**Implication:** Preserve the separation in itemization, UI, combat code and tests. When a skill interrupts an active basic swing, clear that canceled swing's unused basic-attack cooldown so it does not add a second recovery pause after the skill. See [COMBAT-STATS.md](COMBAT-STATS.md).

## ADR-008 — Developer stat overrides are not equipment

**Decision:** Free stat modification is allowed only in Developer Mode and is a testing tool, not an inventory feature.

**Reason:** It enables stat/combat testing before the full itemization loop exists.

**Implication:** Keep both UI visibility and GameScene API gating. Do not treat override values as persistent player progression or equipped items.


## ADR-010 — Plan mouse movement on the walkable tile graph

**Decision:** Mouse click-to-move first uses a direct collision-checked segment. If that segment is blocked, it searches the generated walkable-rectangle graph and follows cardinal tile-center waypoints. Every candidate edge is checked with the same occupancy rules used by runtime collision resolution.

**Reason:** The generated maps contain winding corridors and walls. A direct destination vector makes a valid click on the other side of a corner look like broken input because the player walks into the first wall and stops. The existing walkable floor cells already provide a compact navigation graph, avoiding a separate navmesh asset or duplicated map topology.

**Implication:** Keep `CollisionWorld` authoritative for both route planning and per-frame movement. Do not let a planned route bypass `CollisionWorld.move`. This first implementation is tuned to the generated regular tile grid; authored navigation metadata, terrain costs, moving obstacles and dynamic replanning remain future work.
 
## ADR-011 — Treat held mouse movement and target clicks as continuous intents

**Decision:** In Mouse & Keyboard mode, a held ground click samples the cursor's ground-plane direction every frame and steers continuously until release. A click on a target (when click-to-attack is enabled) creates a persistent target-approach intent: the player follows a collision-safe route to the target's attack-range perimeter, faces it and starts an attack on arrival. Holding the target click repeats attacks; releasing stops subsequent repeats without cancelling the approach or an attack already started.

**Reason:** ARPG mouse controls are cursor-directed rather than one-shot destination selection. Target clicks should express the player's combat intent, not require the player to manually click the ground near each enemy.

**Implication:** Keep pointer sampling and target intent in `GameScene`, use `CollisionWorld.move` as the authority for held steering and `CollisionWorld.findPath` for target approach routes, and keep `PlayerCharacter` responsible for animation and attack timing. The current target registry contains only the training dummy; extend it as enemy and interactable target types are introduced. The target route is planned at click time, so moving targets will require route replanning later.

## ADR-009 — Separate desktop control profiles and centralize skill bindings

**Decision:** Provide two selectable desktop profiles. Mouse & Keyboard uses left-click ground movement, optional left-click-to-attack, Q/W/E/R/T skills and Space as a keyboard basic-attack fallback. Keyboard Only uses WASD movement, I/O/J/K/L skills and Space basic attack. Mobile retains joystick and touch HUD controls. The five skill slots and profile maps are centralized in `src/world/combat/SkillSlots.ts`.

**Reason:** The two desktop styles serve different play preferences. Separate maps avoid assigning W to both movement and a skill, while Space prevents J from colliding with a Keyboard Only skill binding.

**Implication:** Keep settings persistence in `src/world/input/ControlSettings.ts` and runtime input handling in GameScene. Any future remapping must update the central slot definition, settings UI, runtime router, HUD labels and documentation together. Click-to-attack must remain an independent preference that affects target clicks but not ground movement.

## ADR-013 — Register training targets as independent combat actors

**Decision:** Keep the combat sandbox's solo, row and circular dummy formations in one scene-owned target collection. Give each dummy independent stats, collision footprint and hit-feedback state; both basic attacks and Cleave resolve against the shared target collection.

**Reason:** Cleave's multi-target behavior needs a repeatable way to test several simultaneous hit candidates without prematurely introducing enemy AI, navigation or encounter progression. Per-target presentation state prevents one dummy's hit reaction from overwriting another's.

**Implication:** Keep target enumeration centralized in `GameScene.getCombatTargets`. Each combat target must register its ground-plane `combatRadius` alongside its stats and hit-feedback state; Cleave uses that radius to test circle-versus-sector overlap at the telegraph boundary. New real enemy actors should join a well-defined combat-target contract rather than adding more one-off target fields. The current dummy collection is a test harness, not the finished enemy framework.

## ADR-014 — Keep training-target health feedback attached to each dummy

**Decision:** Give every sandbox training dummy its own camera-facing health bar, driven by that dummy's `CharacterStats` snapshot and updated only when its health ratio changes.

**Reason:** Overhead health bars make the grouped targets immediately legible as attackable combat actors and let players see multi-target damage without opening a separate character panel.

**Implication:** Keep the bar lifecycle with the scene-owned dummy actor, refresh it from the existing stats model, and dispose its canvas texture/material when the dummy is removed. This is prototype target feedback; production enemy health UI may need a shared actor/UI contract.

## ADR-012 — Separate exclusive skill actions from background effects

**Decision:** Active skills declare whether they occupy the character's exclusive action lock. Cleave, Whirlwind and Dash Strike are exclusive actions; buffs and persistent AoE/DoT effects may run as background actions. Another exclusive action cannot start during the committed hit phase; after impact, a basic attack may cancel the remaining recovery, and movement may cancel Cleave recovery. Whirlwind remains mobile throughout its animation.

**Reason:** Committed attacks and dashes should not overlap or be cancelled by another skill, while long-lived effects should not unnecessarily prevent the player from using an active ability. Skills take priority over basic attacks and clear incompatible target/attack intents when they begin; movement preservation is defined per skill.

**Implication:** Keep action ownership in `src/world/combat/SkillActionLock.ts`; let PlayerCharacter own animation completion, post-impact recovery cancellation and lock release, and let GameScene preserve movement input while clearing incompatible target/attack intents. Keep cooldowns keyed by skill ID rather than HUD slot ID, and keep cooldown time independent of animation playback speed. The policy is implemented for the current Cleave/Whirlwind prototypes; Dash Strike and background-effect execution remain deferred.


## ADR-015 — Prefer the nearest in-range target for ordinary basic attacks

**Decision:** Re-evaluate the basic-attack target on each swing. Unless the player is actively using click-to-attack approach on a specific target, choose the nearest combat target already inside basic-attack range before considering a previous soft-lock or a more distant engagement target.

**Reason:** A sticky soft-lock must not make the character turn away from a nearby target and attack a farther one. Explicit target clicks are intentional player selection and should remain authoritative while their approach/attack intent is active.

**Implication:** Keep target choice in GameScene, apply the same priority rule both when starting the attack and when resolving its animation-timed impact, and regression-test switching from a previously selected dummy to a closer in-range dummy. The current training-dummy positions are also spread farther apart to make the solo, row and open half-circle formations easier to read and enter.


## ADR-016 — Use a fixed authored entrance training chamber

**Decision:** Keep the first room as a deterministic 9 × 9 tile (36 × 36 m) chamber around the entrance, with a fixed ten-dummy pattern. Rotate the chamber with the generated map, but do not procedurally resize or reposition its test formations. Validate every dummy's circular footprint against the room's walkable collision data before adding it to the scene.

**Reason:** Training targets are a controlled combat test fixture. Allowing them to be placed independently of the generated floor caused targets to appear beyond the room walls. A fixed topology footprint makes the floor, wall perimeter and collision bounds agree, while preserving procedural exploration after the first room.

**Implication:** Keep the room footprint in `TileMapGenerator`, derive floor/walls/collision from the same `walkableCells` in `WorldGenerator`, and keep the target layout in `GameScene`. Preserve the rear doorway and single forward route opening, and ensure future changes to target positions or footprint radius remain inside `CollisionWorld.canOccupy`. This is a prototype training space, not a general authored-level editor or encounter-placement system.


## ADR-017 — Keep training targets out of the main-route corridor

**Decision:** Arrange the solo, row and half-circle training formations in two side bays of the fixed entrance chamber. Keep every dummy's full 0.72 m collision footprint outside the 12 m main-route corridor, with an additional 0.75 m clearance buffer. Training dummies remain movement-blocking within their side bays.

**Reason:** The previous centered half-circle and row formations occupied the same narrow corridor the player needs to traverse to reach the next room. Disabling dummy collision entirely would make the test props feel non-solid; moving the formations off the route preserves local collision while keeping progression unobstructed.

**Implication:** Keep the side-bay offsets in `GameScene` tied to the entrance forward/lateral basis. Validate both the corridor clearance and `CollisionWorld.canOccupy` before registering a dummy. If the main route width or room footprint changes, update these constraints and test all supported room orientations.


## ADR-018 — Whirlwind is a mobile, non-targeted circular strike

**Decision:** Implement Whirlwind as a quick single spin that resolves one 360° area hit, deals 1.0× basic-attack base damage to each target within its 3.2 m radius, matching the radius of the entrance-room half-circle dummy formation, and allows the knight to keep moving at normal speed. Do not acquire, face or retain a soft-lock target for this skill. Keep it in the exclusive skill-action category so other exclusive skills cannot overlap its committed hit; movement or basic attack may cancel its post-impact recovery.

**Reason:** Whirlwind is intended as a movement-compatible close-quarters option rather than a second committed directional attack. A full-circle hit and no target assistance make positioning and movement input the player's responsibility.

**Implication:** `PlayerCharacter` must distinguish movement lock from exclusive-action lock. `GameScene` must preserve movement input and collision resolution while Whirlwind runs, while bypassing soft-lock/target-approach logic for its activation and hit resolution. Keep one animation-timed damage pass per activation; do not convert it into repeated ticks. Prefer an authored spin clip when available and retain the procedural one-turn fallback. Dash Strike must still wait for the exclusive action lock to release.

## ADR-019 — Keep active-skill presentation focused on the sword ribbon

**Decision:** Keep basic-attack feedback restrained and make Cleave/Whirlwind readable through the weapon trail alone. Both active skills use the existing sword-tip ribbon renderer with exactly twice the basic-attack ribbon half-width and a brighter warm-gold color. Do not render skill-specific crescent meshes, ground sweeps, rings, blade bands, particles or confirmed-hit camera impulses for now. Preserve critical-hit feedback.

**Reason:** The additional skill shapes have not been visually reliable in the current isometric presentation and have made it harder to tune the sword animation. A single trail tied directly to the weapon motion is easier to read and remains spatially consistent with the knight's actual swing.

**Implication:** Keep trail sampling and geometry in `PlayerCharacter`; do not add separate skill VFX meshes unless a future visual pass is explicitly requested. Keep skill damage callbacks, animation timing, range, damage, cooldown, movement and action-lock behavior independent from presentation. The doubled ribbon width is a presentation multiplier, not a gameplay change. Verify the trail at normal desktop and mobile zoom before treating its visual quality as accepted.

## ADR-020 — Make Cleave directional for pointer input and automatic for Keyboard Only

**Decision:** Cleave enters a held aiming phase for touch and Mouse & Keyboard. Touch users hold the HUD skill button with the right thumb; the initial press is the local `(0, 0)` origin and thumb displacement determines direction. Mouse & Keyboard users hold Q and aim with the mouse's world-pointer position. Releasing commits the preview direction and starts the skill. Keyboard Only remains immediate: I selects the nearest valid combat target and faces it, or preserves current facing when no target exists.

**Reason:** Pointer input provides precise directional control without slowing down the keyboard-only combat loop. Keeping mobile aiming on a second, right-side pointer preserves independent left-thumb movement.

**Implication:** GameScene owns the aiming lifecycle, input-coordinate conversion, telegraph and facing lock; PlayerCharacter continues to own animation timing, cooldown and attack execution. The bright white translucent ground sector (without a direction arrow) follows the active walkable surface point/normal; its only separation from the surface is its render-only bias. The sector and damage query must share the same range and half-angle constants, and the hit query must account for each target's registered ground-plane footprint so visible edge overlap is not silently missed. Touch direction is calculated from the activation-origin displacement and remains stable as the player moves; desktop mouse aim reprojects the stationary screen-space pointer relative to the updated player/camera position. Preserve WASD/left-joystick movement during aim while clearing attack/target-approach intent. The facing committed at release stays fixed through the hit frame; the committed swing locks movement until impact, then movement or basic attack may cancel recovery and turn the knight. Pointer cancellation and focus loss cancel without spending cooldown. Browser/device verification remains required before treating the controls as accepted.



## ADR-021 — Derive grounded placement from registered world surfaces

**Decision:** Grounded actors and floor-space indicators must obtain their world position/orientation from a shared mesh-based surface sampler. Walkable meshes opt in through metadata that identifies their connected surface and descriptive surface type. Sampling returns the actual world-space hit point and transformed normal. Queries for a moving actor prefer its current connected surface and fail rather than silently snapping it onto an unrelated overlapping floor. A small per-surface render offset may prevent z-fighting, but must never encode the floor's world elevation.

**Reason:** Hard-coded Y values only work for one particular floor mesh thickness and break when floor geometry, elevation, slope or surface family changes. Collision, visual placement and pointer projection also need a common definition of which geometry is walkable.

**Implication:** `GroundSurfaceSystem` owns surface registration/query and grounded transform placement. `WorldGenerator` tags walkable floor chunks, marks the biome underlay as placement-support but non-walkable, and uses samples for walls and realm fixtures. `GameScene` uses samples for player movement, training-dummy placement, pointer-to-ground projection, Cleave aiming and entity feedback anchors; `PlayerCharacter` aligns its root/contact shadow to the sampled surface and derives camera focus from model bounds. Future stairs, ramps, bridges and floors must register their connected-surface metadata. This does not yet make movement collision 3D: `CollisionWorld` and pathfinding still operate in X/Z, so vertical transitions and slope-aware navigation remain deferred.


## ADR-022 — Promote held cursor movement to attack intent when hovering a target

**Decision:** In Mouse & Keyboard mode with click-to-attack enabled, keep left-click as one continuous pointer intent. While the button is held, ground cursor positions steer the knight; when the cursor moves over a combat target, the intent switches to collision-safe target approach and repeated basic attacks once in range. Moving the cursor off the target returns to ground steering. Direct target clicks retain their existing target-approach behavior.

**Reason:** An ARPG cursor should be able to move seamlessly between navigation and combat without requiring a new click. The previous implementation only checked for targets on pointer-down, so a player who began holding on the ground would continue walking through a target when the cursor moved over it.

**Implication:** Keep hover picking and intent transitions in GameScene; keep CollisionWorld authoritative for approach routes and movement collision, and PlayerCharacter authoritative for attack animation/cooldown. The behavior is gated by the existing click-to-attack setting. Regression-test cursor entry/exit, target approach, attack range, release, and both desktop profiles.


## ADR-023 — Preserve movement during skill aiming and cancel post-impact recovery

**Decision:** Cleave aiming is a mobile state, not a movement lock. Touch aiming retains the independent left joystick; Mouse & Keyboard aiming allows WASD alongside the mouse and keeps that movement active until the keys are released, even across the committed hit frame. The ground-sector telegraph follows the player. Touch direction remains the camera-projected displacement from the original HUD press point, while desktop mouse direction reprojects the stationary screen-space pointer relative to the player's current position. The committed Cleave swing remains locked until its hit frame; after impact, movement or a held basic attack may cancel recovery. Whirlwind remains mobile throughout its animation, and a held basic-attack input may cancel its recovery after impact. A held basic-attack input may buffer during either committed skill and starts at the first valid recovery frame.

**Reason:** ARPG combat depends on continuous repositioning, flanking and kiting. Requiring the player to stop while aiming, discard movement during an animation lock, or wait for an idle transition creates avoidable input latency. The hit itself remains committed, but unused recovery should not be a hidden movement/attack lock.

**Implication:** GameScene preserves movement input through aim and pre-impact lock phases, while PlayerCharacter owns hit timing, recovery cancelability and exclusive action release. Movement cancellation selects locomotion from the current input in the same frame; a buffered basic attack transitions directly from the skill action without an intermediate idle state. The exclusive lock still prevents overlapping skills until the hit has occurred and recovery is canceled or the animation completes. Verify touch and desktop input, movement collision, hit timing, buffered attacks and both dedicated/fallback animation clips.


## ADR-024 — Make runtime diagnostics independently available in both game modes

**Decision:** Expose rendering and live input/movement diagnostics through an optional setting in Settings > Controls rather than tying visibility to Developer Mode. The preference is persisted with the other control settings and defaults on during this debugging phase. The monitor distinguishes raw pointer/keyboard event activity from movement intent and measured player displacement, including an explanation when Cleave aim temporarily pauses held mouse steering without releasing it.

**Reason:** Gameplay debugging must remain observable under the same Playing Mode and control profile where the issue occurs. Switching to Developer Mode changes input behavior, so a monitor that disappears in Playing Mode cannot diagnose mode-specific input transitions.

**Implication:** `App.tsx` owns the preference and overlay; `ControlSettings.ts` persists it; `GameScene.ts` exposes a read-only diagnostic snapshot. Keep the monitor observational and lightweight. It reports the latest events/state at a 100 ms UI polling interval; it is not a persistent event recorder, and it must not change input routing. Changing monitor visibility alone must not clear held input, cancel an aim or otherwise call the input-reset path. The monitor makes the retained held state and temporary steering pause observable without changing input routing.


## ADR-025 — Preserve held mouse movement across skill activation

**Decision:** Selecting or aiming a skill must not synthesize a left-mouse release. If ground steering is held when Cleave begins, `GameScene` retains `mouseMoveHeld` and the captured pointer ID. Mouse Cleave aim temporarily shares the pointer coordinates with the aiming telegraph; steering updates pause while aim/committed action locks apply, then resume from the latest pointer position when movement is permitted. Only a real pointer-up/cancel or explicit input reset ends the hold. Auto-target Cleave activation also preserves the held mouse input.

**Reason:** Skill selection is an action-layer transition, not a physical mouse-button release. Clearing the held pointer state makes the character stop unexpectedly and forces an unnecessary release/re-press cycle, which feels unresponsive in an ARPG.

**Implication:** `clearCleaveMovementIntents` can clear target/attack navigation while independently preserving mouse steering. `canvasPointerMove` must continue updating the retained steering coordinates during mouse-directed aim. `updateHeldMouseMovement` may pause steering during an aim or movement lock, but must not clear the held-button/pointer identity. Regression-test Cleave, Whirlwind, auto-target activation, pointer cancellation and focus loss.

## ADR-026 — Scope browser-default suppression to focused gameplay

**Decision:** Make the Three.js canvas keyboard-focusable and focus it when Playing Mode begins or the player clicks the world. While that canvas owns focus in Playing Mode, a capture-phase keyboard handler prevents cancelable browser/page defaults without stopping the game's own keyboard listeners. Preserve Escape, Tab navigation and common browser/OS close or quit shortcuts. Suppress native canvas context-menu, drag-start and text-selection actions. When a settings or character control receives focus, normal UI keyboard behavior takes precedence.

**Reason:** Gameplay input should not accidentally trigger page/browser actions such as reload, history navigation, printing, saving or browser UI commands while the player is controlling the character. Scoping suppression to the focused canvas avoids disabling normal keyboard operation in settings and other UI.

**Implication:** Keep focus and keyboard-default policy in `GameScene`, with the canvas as the explicit gameplay focus target. Do not call `stopPropagation` from the suppression handler: game input and the App's existing mode shortcuts must still receive their events. Browser chrome and operating-system shortcuts handled before page events (including some reserved close/quit commands) cannot be reliably intercepted by a web application; preserve the user's ability to close the tab/window or quit the browser. Verify shortcut behavior in supported browsers rather than claiming a web page can lock the browser.
## ADR-027 — Use touch-down-relative aiming and shared skill definitions

**Decision:** For touch-aimed skills, treat the pointer-down position on the HUD skill control as the local `(0, 0)` origin. Aim direction comes from the thumb's displacement from that origin, projected through the camera's screen-right/screen-up basis onto the ground plane. Do not raycast the absolute HUD button position to derive touch aim. Keep desktop mouse aiming as a world-pointer raycast and Keyboard Only activation as the skill's configured immediate/auto-target behavior. Define skill category, targeting style, action mode, per-profile aim input, movement permissions, recovery-cancellation rules and combat tuning in a shared `SkillDefinitions` registry consumed by the HUD, GameScene and PlayerCharacter.

**Reason:** A mobile skill button can be located anywhere in the HUD. Using its absolute screen position as the world-aim point forces the player to drag toward the center of the screen to reverse direction and makes controls depend on HUD layout. A local origin makes the gesture direction relative to the player's actual thumb movement. Central definitions prevent each future skill from inventing its own input, action-priority and movement rules.

**Implication:** Preserve pointer capture on the HUD control and keep the left movement joystick independent. Use a small touch dead zone to reject jitter; if the thumb does not move beyond it, retain the character's current facing. Keep world-pointer and relative-drag aim modes distinct. Directional-area telegraphs are built from the active skill definition's range and half-angle. Add future skills by defining their classification and policies first, then implementing their execution handler; do not assume the classification registry alone makes an ability playable. Current definitions: Cleave is an exclusive directional-area attack with relative touch drag, world-pointer mouse aim and Keyboard Only auto-target; Whirlwind is an exclusive self-centered-area attack with no aim and movement throughout its committed action.