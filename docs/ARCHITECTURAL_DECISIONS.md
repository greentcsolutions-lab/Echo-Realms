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

**Implication:** Preserve the separation in itemization, UI, combat code and tests. See [COMBAT-STATS.md](COMBAT-STATS.md).

## ADR-008 — Developer stat overrides are not equipment

**Decision:** Free stat modification is allowed only in Developer Mode and is a testing tool, not an inventory feature.

**Reason:** It enables stat/combat testing before the full itemization loop exists.

**Implication:** Keep both UI visibility and GameScene API gating. Do not treat override values as persistent player progression or equipped items.


## ADR-009 — Preserve WASD movement when assigning active-skill hotkeys

**Decision:** The four active-skill slots use Q, E, R and F on desktop. W is not assigned to a skill because WASD remains the Playing Mode movement scheme. The basic attack remains on J and the on-screen HUD button.

**Reason:** Assigning W to both movement and a skill would create ambiguous simultaneous input and make ordinary movement unreliable. The chosen keys provide four dedicated slot bindings without changing the established movement contract.

**Implication:** Keep slot indices and key labels centralized in `src/world/combat/SkillSlots.ts`. If the movement scheme changes later, revisit the mapping deliberately and update the UI, input routing and documentation together. Slot 1 is now equipped with Cleave; slots 2–4 remain placeholders until their abilities are implemented.

## ADR-010 — Exclusive skill actions take priority over basic attacks

**Decision:** Activating an exclusive active skill interrupts ordinary movement and any basic attack immediately. Only one exclusive skill may execute at a time. Buffs and persistent AoE/DoT skills are classified as background actions and do not occupy the exclusive action lock.

**Reason:** Skills should feel deliberate and responsive, with a clear action hierarchy. A player should not be able to overlap two committed attacks/dashes, while passive or persistent effects should not unnecessarily prevent active combat choices.

**Implication:** Keep action ownership in `SkillActionLock` rather than scattering skill-specific checks through input handlers. Character animation completion releases the exclusive lock. Skill cooldowns remain independent from animation playback. GameScene must stop held movement/basic-attack input when an exclusive skill is accepted. Background mode is a policy extension point; individual buff/AoE/DoT execution still needs to be implemented and tested.
