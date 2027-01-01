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

The current combat target is a training dummy, not an autonomous enemy. The player uses a held attack input; desktop input and mobile attack control are routed through GameScene. A Mouse & Keyboard target click selects the target and creates a collision-safe approach route to a point inside the configured attack range. The knight stops there, faces the target and begins one basic attack on arrival. Keeping the target click held repeats attacks; releasing prevents subsequent repeats while preserving the approach and the first attack request. The player attack animation triggers its impact callback at 24% of the clip duration. That callback resolves target selection/range and applies damage.

Current prototype behavior visible in source:
- Attack range: 3.9 world units.
- Soft-lock engagement range: 6.5; lock break range: 7.5.
- Base hit damage: 20 multiplied by the physical-damage multiplier.
- Critical chance: 10%; critical damage is 2× base damage.
- Dummy health is restored when depleted so repeated testing can continue.
- Hit feedback includes a dummy reaction/flash, floating damage number and camera shake on critical hits.

This is a combat-sandbox proof of attack timing and feedback. It is not a complete combat loop: no enemy AI, enemy attacks, enemy archetypes, loot drops, boss, full ability system or encounter progression are documented as implemented here.

## Active-skill HUD and input slots

**Implemented in source: HUD and keyboard bindings only.** The Playing Mode HUD reserves five active-skill positions beside the basic-attack control. The slots are intentionally empty and disabled in this stage; no Whirlwind, Cleave, Dash Strike or other skill activation is implemented by the placeholder UI.

`src/world/combat/SkillSlots.ts` is the shared source of truth for the five slot indices and the two desktop key maps. Mouse & Keyboard uses Q/W/E/R/T; Keyboard Only uses I/O/J/K/L. The UI displays the active profile's key beneath each slot on desktop and hides those labels on touch-first layouts.

`src/world/GameScene.ts` routes these keys through `requestSkillSlot`; the method currently returns without activating anything because the slots are not equipped yet. This is an intentional extension point for later skill stages, not a claim that abilities are playable. Each binding also has a stable slot cooldown ID. GameScene exposes the five timers to React, and the HUD can display a dark numeric cooldown overlay when a slot timer is active. No timer is started by the empty placeholders. The existing `SkillCooldowns` manager applies CDR to timer duration only; it does not scale animation playback. The same React HUD renders the five slots and the basic attack button. Space is the keyboard basic-attack binding in both desktop profiles; Mouse & Keyboard can additionally use left-click when its click-to-attack setting is enabled. The basic-attack button supports pointer hold on desktop and touch; it is 1.10× the previous 48 px desktop HUD size (53 px) and 1.10× the previous 60 px mobile control size (66 px).

The existing `SkillCooldowns` manager remains the timer foundation for later skills. Preserve the rule in [COMBAT-STATS.md](COMBAT-STATS.md): CDR changes cooldown duration only and must not alter skill animation playback speed. Skill-specific animation, damage windows and cooldown behavior will be added with each ability, not inferred from the HUD slot.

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
4. Add skill definitions that use `SkillCooldowns`, while keeping animation timing an explicit separate concern.
5. Add automated tests for stat formulas, XP thresholds, attack timing and cooldown calculations.
6. Add hit/miss/crit feedback and movement/attack interruption tests across keyboard and touch.
