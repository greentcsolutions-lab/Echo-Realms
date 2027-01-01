# Deferred work and known gaps

This file records work that is intentionally not part of the current implementation, plus issues that must be revisited. It should be updated when a deferred item is implemented or its priority changes.

## Gameplay systems

- Echo Gate and word discovery/combination system.
- Data-driven realm/condition/echo modifiers that materially change environment, enemies, encounters and rewards.
- Real enemy framework, enemy archetypes, AI, navigation, telegraphs, attacks, hit/death states and drops.
- Combat encounter and boss progression; current target is a training dummy.
- Implement the remaining mapped active skills (Whirlwind and Dash Strike), then fill the three still-empty active-skill HUD slots as the skill roster grows. Add skill unlock/equip flow, resource costs and slot reassignment. Cleave currently occupies slot 1; E/R/F still point to empty placeholders.
- Inventory, equipment slots, item affixes, loot tables, pickups and reward flow.
- Enemy/loot rewards and return-to-hub loop.
- Local character/world persistence, save versioning, import/export.

## World and level systems

- Multi-floor worlds, vertical traversal, stairs/ramps/bridges, slopes and floor-to-floor collision.
- General authored level loading and a production-ready level editor workflow.
- Encounter, chest, pickup and quest-object placement in the serializable level data.
- Full semantic landmark dressing; some landmark types exist in topology enums but are not all assembled as finished visual landmarks.
- Complete serialization of runtime CollisionProfile shapes and behaviors in LevelDefinition.
- Automated topology and collision tests across large seed sets.

## Combat and character

- Enemy AI and player-versus-enemy encounter loop.
- Shared damage/mitigation contract, status effects, crowd control and damage types.
- Expand production ability execution beyond the Cleave prototype: per-skill authored animation coverage, damage windows, multi-target hit detection, interruption/cancellation rules, and background buff/AoE/DoT execution. Preserve animation-independent cooldown timing.
- Robust handling for missing/alternate character rigs and animation naming conventions.
- Combat animation timing, Cleave hit windows, exclusive-skill lock release, background-skill coexistence, and basic-attack interruption tests across device frame rates.

## Mobile and presentation

- Real-device regression testing for pinch zoom, joystick, attack hold/release and portrait/landscape layout.
- Mobile browser fullscreen behavior is browser-controlled and cannot be guaranteed.
- Camera obstruction/occlusion handling.
- Texture shimmer/vibration at tile-type or architecture transitions remains a known visual issue to revisit; do not silently mark resolved.
- Automated visual capture, performance budgets and repeatable mobile profiling.

## Performance / quality

- Measure representative frame time, draw calls, triangle count and texture memory on target desktop/mobile devices.
- Expand automated asset checks beyond manifest/file/GLB-header validation.
- Add runtime screenshot/contact-sheet workflow and GLB structural inspection.
- Test many world seeds for route quality, collision integrity, wall gaps and spawn/exit accessibility.

## How to maintain this list

When an item is completed:
1. Verify the implementation in source.
2. Run the relevant automated checks.
3. Perform browser/device verification where needed.
4. Move it to the implemented section of `IMPLEMENTATION_STATUS.md`.
5. Remove or annotate it here with the commit/PR and remaining caveats.

Do not turn an unverified issue into a completed item just because a code change was made.
