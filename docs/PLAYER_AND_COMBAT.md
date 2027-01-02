# Player character and combat prototype

## Responsibilities and boundaries

- `PlayerCharacter` owns the player model, animation mixer, sword attachment, sword-trail effect, basic-attack and active-skill timing, the exclusive skill action lock and the player's `CharacterStats`.
- `GameScene` owns movement input, X/Z collision resolution, ground-surface sampling, camera follow, target selection, training-dummy combat resolution, hit feedback and the render loop.
- `GroundSurfaceSystem` resolves mesh-derived ground contact points/normals and active-surface identity for grounded actors and pointer rays.
- `CharacterStats` owns attributes, derived stats, health, XP and developer/equipment-style bonus inputs.
- `SkillCooldowns` is a reusable active-skill timer manager. Basic attacks deliberately use a separate timer owned by `PlayerCharacter`.

Keeping the model/animation lifecycle separate from input and movement allows alternate input sources (keyboard and virtual joystick) without making the GLTF asset class responsible for input devices.

## Player model and animation

`src/world/player/PlayerCharacter.ts` loads `/assets/characters/player/knight.glb` with Three.js `GLTFLoader`. It measures the model bounds and normalizes its visual height to approximately 2 world units, then offsets the model so its feet meet the player root's sampled ground surface. The root is placed from a `GroundSurfaceSystem` sample (world point and normal), not a fixed Y coordinate; subsequent movement resamples the active connected surface. Its contact shadow follows the surface's configured render bias.

Animation clips are selected by name patterns for idle, walk, run, melee attack and (when available) a dedicated Cleave/heavy swing. Cleave falls back to a slowed basic sword clip if no dedicated clip exists. Missing locomotion clips fall back to another available locomotion action where possible. The model is expected to contain a right-hand bone for sword attachment; if no matching bone is found, the sword cannot be attached and a warning is logged.

The sword is currently constructed procedurally and attached to the right hand. A dynamic ribbon samples the sword tip during the attack animation to create the swing trail. Basic attacks use a short, restrained white trail; Cleave and Whirlwind use the same ribbon renderer at exactly twice the basic-attack ribbon half-width, with a brighter warm-gold color. Skill-specific crescent meshes, ground sweeps, rings, blade bands, sparks and confirmed-hit camera impulses are intentionally disabled for now. Critical-hit camera feedback remains unchanged. The skill animation and damage timing continue to run normally; only the additional presentation effects have been removed. Resources and the animation mixer are cleaned up when the player is disposed.

## Movement and orientation

Movement is integrated in `GameScene.updatePlayerMovement`:
- WASD and the virtual joystick are combined into one direction vector.
- Direction is based on the camera's screen-right and screen-up axes projected onto the X/Z plane. This is screen-relative input, not conventional world-axis/isometric-relative mapping.
- The normalized direction is multiplied by a base speed of 9 world units/second and the player's move-speed multiplier.
- CollisionWorld resolves the destination in X/Z; `GroundSurfaceSystem` then samples the player's active walkable mesh and updates the root's world position and orientation from the hit point/normal. If that active surface has no sample at the destination, movement does not snap to another floor layer.
- The character faces the movement direction.
- The player camera follows in Playing Mode. Developer Mode disables player movement and enables camera inspection/pan.

Locomotion playback time scale is refreshed from the same move-speed multiplier while moving. This is intended to keep running/walking cadence visually aligned with movement speed and avoid a skating appearance.

## Basic attack prototype

The current combat targets are training dummies, not autonomous enemies. The player uses a held attack input; desktop input and mobile attack control are routed through GameScene. A Mouse & Keyboard target click explicitly selects that dummy and creates a collision-safe approach route to a point inside the configured attack range. The knight stops there, faces the clicked target and begins one basic attack on arrival. Keeping the target click held repeats attacks; releasing prevents subsequent repeats while preserving the approach and the first attack request. A held left-click that began as ground steering also checks the cursor against combat targets every frame: moving the cursor over a target switches to the same collision-safe approach/attack intent, and moving off the target returns to ground steering. For ordinary basic attacks without an active click-to-attack approach, GameScene re-evaluates the target on every swing and selects only the nearest dummy already inside the actual hit range. A previous soft-lock is never used as a damage fallback, so a target outside range cannot take damage merely because it remains selected. An explicit click-to-attack approach remains authoritative when its chosen target enters range. The player attack animation triggers its impact callback at 24% of the clip duration, where the same strict in-range check is applied again before damage.

Current prototype behavior visible in source:
- Basic-attack hit range: 2.4 world units (center-to-center); click-to-attack approaches to 2.15 units.
- Soft-lock movement-release threshold: 6.5; hard lock-break range: 7.5. Neither threshold extends the basic-attack damage range.
- Base hit damage: 20 multiplied by the physical-damage multiplier.
- Critical chance: 10%; critical damage is 2× base damage.
- Dummy health is restored when depleted so repeated testing can continue.
- Hit feedback includes an individual dummy reaction/flash, a floating damage number above each hit target and camera shake on critical hits.

This is a combat-sandbox proof of attack timing and feedback. It is not a complete combat loop: no enemy AI, enemy attacks, enemy archetypes, loot drops, boss, full ability system or encounter progression are documented as implemented here.

## Active-skill HUD, Cleave and action priority

**Implemented in source: Cleave and Whirlwind are the first two playable active-skill prototypes.** The Playing Mode HUD retains five slots and the two existing desktop control profiles. Slot 1 is equipped with Cleave and slot 2 with Whirlwind; slots 3–5 remain empty and disabled. Mouse & Keyboard activates slot 1 with Q and slot 2 with W; Keyboard Only activates them with I and O. The remaining slots retain their existing Q/W/E/R/T and I/O/J/K/L profile maps. Space remains the keyboard basic-attack binding in both profiles, and mobile continues to use the touch HUD and virtual joystick.

`src/world/combat/SkillSlots.ts` is the single source of truth for slot indices and profile-specific keys. `src/world/combat/SkillDefinitions.ts` is the shared skill-rule registry: each definition classifies the ability by gameplay category, targeting style, exclusive/background action mode, input/aim mode per device profile, movement permissions, recovery-cancellation rules and combat tuning (cooldown, impact timing, damage multiplier and range). Cooldowns remain keyed by skill ID (for example, `cleave`), not by HUD slot ID, so moving an ability between slots preserves its cooldown identity. React reads slot metadata and routes pointer input; GameScene runs the shared aim/activation controller and resolves targets; PlayerCharacter applies the definition's action, movement and recovery policies while owning animation and cooldown state.

### Cleave behavior

Cleave is a directional sword sweep intended to hit multiple targets in a short arc:
- Damage is 1.5× the normal basic-attack base (30 before physical-damage modifiers), with the existing 10% critical chance and 2× critical damage.
- Hit range is 3.0 world units, with a widened 78-degree half-angle from the character's facing direction (156 degrees total).
- On touch, hold the Cleave HUD button with the right thumb and drag that same thumb to aim. The exact touch-down point on the HUD button is the local `(0, 0)` origin; aim direction is derived from the thumb's displacement from that origin and projected through the camera's screen-right/screen-up basis onto the ground plane. The player can aim in any direction without dragging toward the center of the screen or across the character. A small dead zone filters touch jitter. Pointer capture keeps the drag active beyond the button, and the left-thumb movement joystick remains independent. Release the HUD button to commit the direction and start the animation.
- In Mouse & Keyboard, hold Q and move the mouse to aim; WASD movement is enabled during the aiming phase and remains buffered through the committed hit frame so the player can keep repositioning independently of the cursor. Releasing Q commits the direction. The HUD button supports the same hold/drag/release interaction.
- Keyboard Only does not enter an aiming phase: pressing I immediately faces the nearest valid combat target and activates Cleave. If no target exists, the knight keeps its current facing.
- The bright white translucent ground-sector overlay is the only Cleave aim indicator; it has no direction arrow. Its transform comes from a raycast sample of the player's active walkable mesh, including that surface's point and normal; the only extra offset is the surface metadata's small render-only bias. The indicator therefore does not assume a tile thickness, floor type or fixed world Y. Its 3.0-unit range and 78-degree half-angle use the same constants as damage resolution. Damage tests each target's ground-plane footprint against the sector, so an edge overlap is not missed merely because the target center lies just outside the visible boundary. The sector follows the player's position while aiming. Touch aim keeps the direction derived from the fixed activation-origin displacement as the player moves; Mouse & Keyboard aim reprojects the stationary screen-space mouse pointer against the updated camera/player position. Releasing commits the facing for the attack's hit frame.
- Starting the aiming phase interrupts any in-progress basic attack and clears target-approach/attack intent, but preserves WASD, joystick and any already-held left-click movement input. In Mouse & Keyboard mode the held mouse pointer is temporarily shared with directional aiming: the scene retains the physical pointer ID and held-button state, tracks its latest coordinates for both aim and steering, and pauses movement updates while the aim/committed skill lock owns the character. When the aim and applicable movement lock end, held mouse steering resumes from the latest pointer position without requiring the player to release and press the mouse again. An actual pointer-up/cancel still releases it normally. The optional cross-mode debug monitor exposes raw pointer activity, retained held state and measured player movement. The player can move with collision resolution while aiming; the ground sector continues to follow the player and pointer. Pointer cancellation or focus loss cancels the aim without spending the Cleave cooldown. The interrupted basic attack's unused cooldown is cleared so it does not create an additional pause after the skill.
- Base cooldown is 5 seconds. Cooldown Reduction modifies the timer only, not animation playback speed.
- Damage is resolved during the animation: at 20% of either the dedicated Cleave clip or the fallback clip, aligning the hit event earlier with the knight's sword-contact pose. The committed swing remains movement-locked until this hit frame; after damage resolves, movement or a held basic-attack input can cancel the remaining recovery. Basic attacks buffered during the committed skill begin at this first cancelable frame rather than waiting for the full clip or an idle-animation transition.
- The character loader prefers an authored clip whose name matches Cleave/heavy-swing patterns. If none exists, it uses the basic sword clip at 0.84× playback speed and a warm-gold sword trail with twice the basic-attack ribbon half-width. This fallback distinguishes the skill without assuming the current GLB contains a dedicated Cleave animation.
- The combat sandbox begins in a fixed 36 × 36 m (9 × 9 tile) entrance chamber. Its ten training dummies use a fixed pattern in two side bays: the solo target and entrance-open half-circle of six sit on one side, and the wider-spaced row of three sits on the other. All dummy footprints are kept outside the 12 m main-route corridor with a 0.75 m buffer, leaving the route to the next room clear. The chamber is authored in the tile topology and rotates with the generated map; the remaining realm stays procedural. The half-circle's curved line faces away from the entrance, leaving a clear approach opening for the player from its side bay. Every dummy is registered as an independent combat target with its own health bar, health, hit flash/reaction and damage-number origin. Health bars billboard above each dummy and update as its health changes. Cleave evaluates each target independently using its registered ground-plane combat radius, so a target can be hit when its footprint overlaps the 3.0 m / 156-degree sector even if its center lies just beyond the boundary. These remain test dummies, not an enemy roster or enemy AI.

### Whirlwind behavior

Whirlwind is a quick, single 360° spin with one damage-resolution event per activation. It checks every combat target within a 3.2-world-unit radius around the knight (matching the 3.2 m radius used by the entrance-room half-circle dummy formation) at the impact frame; each qualifying target can be damaged only once by that activation. Damage uses the normal 20-point basic-attack base (1.0×), the physical-damage multiplier, and the existing 10% critical chance / 2× critical multiplier. It has a 4-second base cooldown, modified by Cooldown Reduction.

Whirlwind does not query, acquire, face or retain a soft-lock target. It leaves the knight's facing and movement intent alone. Keyboard, joystick and held-mouse movement continue through the skill at the normal move-speed calculation, with collision resolution unchanged. While the skill is active, mouse clicks on targets do not start click-to-attack approach; ground clicks can still steer movement. A dedicated Whirlwind/spin animation is used when the GLB provides one; otherwise the available sword attack clip is paired with one procedural 360° model rotation over 0.72 seconds. The sword trail continues to sample during the animation. The committed spin cannot be interrupted before its hit frame; after impact, a held basic attack can cancel the remaining recovery and release the exclusive lock. Movement remains available throughout the spin without canceling its animation. Other exclusive skills remain blocked until the action finishes or its recovery is canceled.

### Action priority and interruption

Exclusive skills take priority over basic attacks, but each skill defines whether it interrupts movement:
1. Activating a ready exclusive skill interrupts a basic attack immediately, including its recovery. The interrupted swing's remaining basic-attack cooldown is cleared; the skill's own cooldown remains independent.
2. Cleave aiming preserves WASD and joystick movement while clearing attack and target-approach intents. Mouse & Keyboard can use WASD alongside Q+mouse aim; touch uses the independent left joystick and right-thumb aim. On release it commits the selected facing. The committed swing is locked until its damage frame; after impact, movement or a held basic attack can cancel recovery. Keyboard Only skips aiming and immediately faces the nearest valid target.
3. Whirlwind is an exclusive action that permits normal-speed movement. It preserves ordinary movement input and ground-click steering, but clears target-approach/attack intents and never acquires or retains a soft-lock target. Target clicks do not start click-to-attack approach while Whirlwind is active.
4. Another exclusive skill remains rejected while an exclusive skill owns the action lock. The lock releases when the animation finishes or when post-impact recovery is canceled by a basic attack, or by movement for Cleave. Locomotion is selected from the current movement input in the same frame, avoiding a forced idle handoff. Dash Strike therefore cannot overlap the committed hit phase of Whirlwind or Cleave.
5. Background skills (buffs and persistent AoE/DoT effects) are intended not to occupy the exclusive action lock, allowing them to coexist with an exclusive action. Their actual gameplay execution is future work.

`src/world/combat/SkillDefinitions.ts` records gameplay classification and per-skill rules; `SkillActionLock.ts` enforces the exclusive/background concurrency rule. Current classifications are: Cleave = attack / directional-area / exclusive / relative touch drag + world-pointer desktop aim + Keyboard Only auto-target; Whirlwind = attack / self-centered-area / exclusive / no aim. Cleave permits movement input while aiming, blocks movement during its committed swing until impact, and allows movement or basic-attack recovery cancellation. Whirlwind allows movement throughout and only basic attack cancels post-impact recovery. The registry supports future movement, buff and persistent-effect categories, but those future skills and their execution systems are not implemented yet.

`PlayerCharacter` owns animation playback, cooldown timers and the exclusive action lock. `GameScene` owns input interruption, target-facing and hit resolution while preserving both current desktop control profiles and mouse-navigation behavior. Cooldown duration remains independent of animation playback speed.

The basic-attack HUD button remains separate from the five skill slots and supports pointer hold on desktop and touch. Its existing profile-specific Space/left-click behavior is preserved.

## Stat model

The canonical formulas and the separation between Attack Speed and Cooldown Reduction are documented in [COMBAT-STATS.md](COMBAT-STATS.md). Key current attributes:
- **Power:** physical damage multiplier.
- **Toughness:** maximum health and armor.
- **Agility:** basic attack speed and evade chance.

The stats model also exposes equipment-style bonuses for maximum health, armor, HP regeneration, attack speed, cooldown reduction and movement speed. Those are inputs for testing/future itemization; their existence does not mean an inventory/equipment system is complete.

XP progression is implemented in the stats model up to level 100, awarding three attribute points per level. Attribute allocation is available from the Character panel.

## Developer controls

Free stat overrides are gated by Developer Mode both in the UI and in `GameScene.setDeveloperPlayerStats`. See [DEVELOPER-STAT-CONTROLS.md](DEVELOPER-STAT-CONTROLS.md) for the user workflow and exact editable fields.

## Deliberate decisions

- **Animation model separate from movement:** supports keyboard and touch input through a common controller boundary.
- **Cancelable recovery:** the committed hit must complete, but the unused recovery is not a hidden movement or attack lock. Movement and buffered basic attacks can take over after impact.
- **Attack Speed vs CDR:** basic attacks are animation-timed; active skills are cooldown-timed. One stat must not accidentally change the other action category.
- **Training dummy first:** lets the attack loop and visual feedback be tested before introducing enemy navigation, AI and behavior complexity.
- **Developer overrides are not equipment:** test values can be freely changed without implying inventory/equipment persistence.

## Next steps

1. Replace or complement the grouped training dummies with the first actual enemy archetype and a data-driven enemy interface.
2. Define damage application and mitigation as a shared combat contract before adding more targets.
3. Add enemy detection, approach, telegraph, attack, hit, stagger and death states.
4. Implement Dash Strike as an exclusive skill using `SkillActionLock`; preserve the rule that Dash cannot start until Whirlwind finishes. Add buffs and persistent AoE/DoT as background skills.
5. Add automated tests for stat formulas, XP thresholds, attack timing and cooldown calculations.
6. Add hit/miss/crit feedback and movement/attack interruption tests across keyboard and touch, including movement during Cleave aim, joystick/WASD buffering through the committed swing, basic-attack recovery cancellation and the intended behavior of held left-click movement when Q begins mouse aiming.
