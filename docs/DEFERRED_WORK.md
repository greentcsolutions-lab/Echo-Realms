# Deferred work and known gaps

This file records work that is intentionally not part of the current implementation, plus issues that must be revisited. It should be updated when a deferred item is implemented or its priority changes.

## Gameplay systems

- Echo Gate and word discovery/combination system.
- Data-driven realm/condition/echo modifiers that materially change environment, enemies, encounters and rewards.
- Real enemy framework, enemy archetypes, AI, navigation, telegraphs, attacks, hit/death states and drops.
- Combat encounter and boss progression; current targets are grouped training dummies only, not autonomous enemies. The sandbox half-circle formation and overhead health bars are test presentation, not production encounter or enemy UI.
- Implement Dash Strike and populate the three still-empty slots. Dash Strike remains an exclusive action and must not overlap another skill's committed hit phase; movement/basic attack may cancel only the post-impact recovery according to its definition. Add background buff/AoE/DoT execution, concrete skill execution handlers, unlock/equip flow, resource costs and slot reassignment. The shared skill classification/aim/action policy registry now exists; it does not by itself implement an ability.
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
- Extend ground-surface sampling into full elevation-aware movement: connected surface transitions, slopes/ramps/stairs, step-height rules, vertical collision and navigation across stacked floors. Keep the surface metadata/query system as the shared source for actor grounding, pointer projection and floor-space telegraphs.

## Combat and character

- Enemy AI and player-versus-enemy encounter loop.
- Shared damage/mitigation contract, status effects, crowd control and damage types.
- Expand ability execution beyond the Cleave and Whirlwind prototypes: per-skill authored animation coverage, damage windows, multi-target enemy hit detection against real enemy actors (the current multi-target query is exercised by grouped training dummies), additional movement/targeting/ground-aim execution handlers, and background buff/AoE/DoT execution. Preserve the shared skill definitions and animation-independent cooldown timing.
- Robust handling for missing/alternate character rigs and animation naming conventions.
- Browser-test that held left-click movement survives Q/Cleave selection: verify the physical mouse hold and pointer tracking remain active while aim owns the pointer, the knight resumes steering from the latest cursor position after the committed hit/recovery lock permits movement, and a real mouse-up/cancel still stops movement. Also test the auto-target Cleave activation path and Whirlwind while holding mouse movement.
- Verify Playing Mode keyboard focus and browser-default suppression in ChromeOS/Chrome and desktop browsers: test canvas focus on entry/click, keyboard movement and skill routing, browser navigation/reload/print shortcuts, context menu, drag/selection behavior, Escape/Tab accessibility, browser/OS close shortcuts, settings-panel focus transfer, fullscreen and window focus loss. Browser-reserved shortcuts that never reach the page remain inherently uncontrollable.
- Browser/device-verify Cleave's 20%-of-clip damage timing, right-thumb touch aiming with simultaneous left-joystick movement, Mouse & Keyboard Q+mouse aiming with simultaneous WASD movement, Keyboard Only nearest-target auto-facing, sector-only white overlay contrast, target-footprint overlap at the sector's radial/angular edges, touch direction stability while the player repositions, desktop mouse-pointer reprojection, release-facing lock, movement buffering through the committed hit frame, Cleave movement recovery cancellation, basic-attack recovery cancellation for both skills and cancellation behavior. Specifically test touch-origin-relative aim from multiple initial press points and all four screen directions, including short drags around the dead-zone threshold; verify direction remains stable while the player moves. Verify the doubled sword ribbon's width and readability for both active skills, exclusive-skill lock release, Whirlwind movement continuity and no-auto-target behavior, background-skill coexistence, both desktop profiles, mouse/joystick interruption and basic-attack interruption tests across device frame rates.

## Mobile and presentation

- Real-device regression testing for pinch zoom, joystick, attack hold/release (including confirmation that a long press does not open native text-selection/touch-callout UI), five-slot skill HUD and portrait/landscape layout.
- Desktop regression testing for both control profiles, held-cursor steering, hover-to-attack transitions while left-click remains held (including leaving a target and returning to ground steering), target approach to the shortened 2.4 m basic-attack range, click-to-attack toggle, attack hold/release and profile persistence. Include held movement through basic/skill hit locks and immediate locomotion/attack response after cancelable recovery. Verify that a previously soft-locked dummy outside hit range never takes damage, the nearest in-range dummy is hit, and explicit click-to-attack still honors its chosen target after approaching.
- Mobile browser fullscreen behavior is browser-controlled and cannot be guaranteed.
- Camera obstruction/occlusion handling.
- Expand target approach beyond the generated regular tile graph: weighted terrain costs, moving-obstacle replanning, diagonal shortcuts where safe, and reusable navigation metadata for authored levels. Target routes are planned at selection time rather than continuously replanned for moving targets. Held mouse steering is directional and collision-resolved but does not yet auto-route around walls.
- Texture shimmer/vibration at tile-type or architecture transitions remains a known visual issue to revisit; do not silently mark resolved.
- Automated visual capture, performance budgets and repeatable mobile profiling.

## Performance / quality

- Measure representative frame time, draw calls, triangle count and texture memory on target desktop/mobile devices.
- Expand automated asset checks beyond manifest/file/GLB-header validation.
- Add runtime screenshot/contact-sheet workflow and GLB structural inspection.
- Test many world seeds for route quality, collision integrity, wall gaps and spawn/exit accessibility, and add surface-sampling tests for instanced floor chunks, non-walkable terrain underlays, transformed/sloped meshes, active-surface continuity and overlapping floor layers. Verify the fixed 9 × 9 entrance chamber remains enclosed, all ten training-dummy footprints remain inside its walkable floor for every cardinal room orientation, and the 12 m main-route corridor stays clear between the entrance and forward exit opening.

## How to maintain this list

When an item is completed:
1. Verify the implementation in source.
2. Run the relevant automated checks.
3. Perform browser/device verification where needed.
4. Move it to the implemented section of `IMPLEMENTATION_STATUS.md`.
5. Remove or annotate it here with the commit/PR and remaining caveats.

Do not turn an unverified issue into a completed item just because a code change was made.
