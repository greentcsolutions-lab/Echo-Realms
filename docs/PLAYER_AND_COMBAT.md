# Player character and combat prototype

## Responsibilities and boundaries

- `PlayerCharacter` owns the player model, animation mixer, sword attachment, sword-trail effect, attack timing and the player's `CharacterStats`.
- `GameScene` owns movement input, collision-resolved world movement, camera follow, target selection, training-dummy combat resolution, hit feedback and the render loop.
- `CharacterStats` owns attributes, derived stats, health, XP and developer/equipment-style bonus inputs.
- `SkillCooldowns` is a reusable active-skill timer manager. Basic attacks deliberately use a separate timer owned by `PlayerCharacter`.

Keeping the model/animation lifecycle separate from input and movement allows alternate input sources (keyboard and virtual joystick) without making the GLTF asset class responsible for input devices.

## Player model and animation

`src/world/player/PlayerCharacter.ts` loads `/assets/characters/player/knight.glb` with Three.js `GLTFLoader`. It measures the model bounds and normalizes its visual height to approximately 2 world units, then offsets the model so its feet meet the player root's ground plane.

Animation clips are selected by name patterns for idle, walk, run and melee attack. Missing clips fall back to another available locomotion action where possible. The model is expected to contain a right-hand bone for sword attachment; if no matching bone is found, the sword cannot be attached and a warning is logged.

The sword is currently constructed procedurally and attached to the right hand. A dynamic ribbon samples the sword tip during the attack animation to create the swing trail. Resources and the animation mixer are cleaned up when the player is disposed.

## Movement and orientation

Movement is integrated in `GameScene.updatePlayerMovement`:
- WASD and the virtual joystick are combined into one direction vector.
- Direction is based on the camera's screen-right and screen-up axes projected onto the X/Z plane. This is screen-relative input, not conventional world-axis/isometric-relative mapping.
- The normalized direction is multiplied by a base speed of 9 world units/second and the player's move-speed multiplier.
- CollisionWorld resolves the destination; the player root is updated to the resolved X/Z location.
- The character faces the movement direction.
- The player camera follows in Playing Mode. Developer Mode disables player movement and enables camera inspection/pan.

Locomotion playback time scale is refreshed from the same move-speed multiplier while moving. This is intended to keep running/walking cadence visually aligned with movement speed and avoid a skating appearance.

## Basic attack prototype

The current combat target is a training dummy, not an autonomous enemy. The player uses a held attack input; desktop input and mobile attack control are routed through GameScene. The player attack animation triggers its impact callback at 24% of the clip duration. That callback resolves target selection/range and applies damage.

Current prototype behavior visible in source:
- Attack range: 3.9 world units.
- Soft-lock engagement range: 6.5; lock break range: 7.5.
- Base hit damage: 20 multiplied by the physical-damage multiplier.
- Critical chance: 10%; critical damage is 2× base damage.
- Dummy health is restored when depleted so repeated testing can continue.
- Hit feedback includes a dummy reaction/flash, floating damage number and camera shake on critical hits.

This is a combat-sandbox proof of attack timing and feedback. It is not a complete combat loop: no enemy AI, enemy attacks, enemy archetypes, loot drops, boss, full ability system or encounter progression are documented as implemented here.

## Active-skill HUD, Cleave and action priority

**Implemented in source: the first playable skill is Cleave.** The Playing Mode HUD reserves four active-skill positions beside the basic-attack control. Slot 1 is equipped with Cleave and activates from Q or its HUD button. Slots 2–4 remain empty and disabled; their desktop bindings remain E, R and F. W remains reserved for WASD movement.

`src/world/combat/SkillSlots.ts` is the shared source of truth for slot indices, hotkeys, equipped skill IDs and display metadata. `src/world/GameScene.ts` routes keyboard and HUD requests to the equipped skill. Cooldown timers are keyed by the equipped skill ID rather than the HUD slot ID. Moving a skill to another slot therefore preserves the ability's cooldown identity. `SkillCooldowns` applies Cooldown Reduction to the skill timer only; it does not change animation playback speed. Empty slots have no cooldown timer.

### Cleave behavior

Cleave is a forward-facing sword sweep intended to hit multiple targets in a short arc:
- Damage is 1.3× the normal basic-attack base (26 before the physical-damage multiplier), with the existing 10% critical chance and 2× critical damage.
- The hit check uses a 4.35-world-unit range and a 62-degree half-angle from the character's facing direction.
- Its base cooldown is 5 seconds. Cooldown Reduction modifies the timer, not the animation.
- Impact is resolved during the animation, not at activation. The dedicated clip's impact point is 34% of clip duration; the fallback clip uses 31%.
- The character loader prefers an authored clip whose name matches cleave/heavy-swing patterns. If none exists, Cleave uses the basic sword clip at 0.84× playback speed and a wider warm-gold sword trail. This fallback gives the skill a distinct read without assuming the GLB contains a dedicated Cleave animation. Add a dedicated authored clip later if the asset is updated.

`GameScene.resolvePlayerCleave` currently applies the arc to the combat targets available in the scene. At this stage that is the training dummy only; the arc/damage path is ready to iterate over multiple targets, but an enemy roster and enemy AI do not yet exist.

### Action priority and interruption

Skill actions have priority over basic attacks and ordinary movement:
1. Activating an available exclusive skill clears held movement, virtual-stick movement, click-to-move target and held basic-attack input.
2. It interrupts a basic attack immediately, including before the basic attack's normal recovery-cancel window. The basic-attack cooldown already started by that swing is not refunded.
3. While an exclusive skill is active, basic attacks and other exclusive skills are rejected. A second exclusive skill can begin only after the active skill animation finishes and releases the action lock.
4. Movement does not resume automatically after the skill; the player must provide movement input again.

`src/world/combat/SkillActionLock.ts` expresses the distinction between **exclusive** actions and **background** actions. Cleave is exclusive. Future buffs and persistent AoE/DoT effects can use background mode so they do not occupy the exclusive action lock or prevent another exclusive skill from starting. Background skill execution and those future abilities are not yet implemented; this is the shared policy foundation, not a claim that buffs or DoTs are playable.

`PlayerCharacter` owns animation playback, cooldown timers and the exclusive action lock. `GameScene` owns input interruption, target-facing and hit resolution. React renders the equipped slot and forwards button presses; it does not run combat logic or timers.

The existing basic-attack button supports pointer hold on desktop and touch. It is 1.10× the previous 48 px desktop HUD size (53 px) and 1.10× the previous 60 px mobile control size (66 px).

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
- **Attack Speed vs CDR:** basic attacks are animation-timed; active skills are cooldown-timed. One stat must not accidentally change the other action category.
- **Training dummy first:** lets the attack loop and visual feedback be tested before introducing enemy navigation, AI and behavior complexity.
- **Developer overrides are not equipment:** test values can be freely changed without implying inventory/equipment persistence.

## Next steps

1. Replace or complement the training dummy with the first actual enemy archetype and a data-driven enemy interface.
2. Define damage application and mitigation as a shared combat contract before adding more targets.
3. Add enemy detection, approach, telegraph, attack, hit, stagger and death states.
4. Implement Whirlwind and Dash Strike using the exclusive/background action policy; preserve the rule that Dash cannot start while Whirlwind is executing.
5. Add automated tests for stat formulas, XP thresholds, attack timing and cooldown calculations.
6. Add hit/miss/crit feedback and movement/attack interruption tests across keyboard and touch.
