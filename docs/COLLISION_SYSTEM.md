# Collision and environmental profiles

## Purpose

Collision is a gameplay representation of the world, separate from rendered Three.js meshes. This separation allows collision footprints and environmental behavior to be adjusted without changing visual geometry, and prevents every decorative mesh from becoming a movement blocker.

Movement collision remains a 2D X/Z system, but rendered ground contact is now resolved separately by `GroundSurfaceSystem`. This is not a general 3D physics engine: the surface sampler can read mesh height and normal, while the collision/navigation layer still lacks vertical layers, slope traversal rules and 3D obstacle resolution.

## Data model

`src/world/CollisionWorld.ts` exposes:
- Walkable rectangles: regions the player must remain inside.
- Legacy solid rectangles: axis-aligned blockers retained for generated architecture.
- Collision profiles: configurable objects with an ID, X/Z position, shape, behavior and optional metadata.

Supported profile shapes:
- Rectangle: width and depth.
- Circle: radius.

Optional profile offsets shift the collision footprint relative to the object's anchor.

Supported behaviors:
- `none`: no collision/effect behavior.
- `solid`: blocks movement.
- `slow`: contributes a movement speed multiplier.
- `damage`: reports damage per second for another system to consume.
- `restricted`: blocks movement.
- `interactive`: blocks movement by default unless `blocksMovement: false`.

Profiles can be disabled without deleting them. Slow effects combine by taking the minimum speed multiplier; damage effects sum. `getEffectsAt` reports overlapping profiles/effects; the caller is responsible for applying damage to health.

## Mesh-derived ground surfaces

`src/world/GroundSurfaceSystem.ts` resolves ground contact independently from movement collision. World meshes opt in through `userData.groundSurface` metadata containing a stable connected-surface ID, a descriptive surface type, a walkable flag, an optional placement-support flag and a small render-only offset. The sampler collects walkable meshes plus non-walkable surfaces explicitly marked to support decorative placement, computes world bounds (including instance transforms), and raycasts against their actual geometry.

A sample returns the world-space contact point, transformed surface normal, surface ID/type, walkable state, render offset and source mesh/instance. Queries can prefer the actor's current surface ID; if that connected surface is absent at the destination, the query fails instead of silently snapping the actor to a different floor layer. Pointer rays use the same registered surfaces, so Cleave aiming and mouse ground projection share the world geometry's actual elevation.

The generated stone floor chunks are tagged as one connected walkable surface. The biome ground underlay is explicitly non-walkable for actors and pointer aiming, but is registered as a placement-support surface for decorative props and fixtures outside walkable tiles. Its vertical placement is derived from the generated floor bounds and floor geometry thickness. Future floors, ramps, bridges or other surface families should register their meshes with appropriate metadata; the sampler does not need a hard-coded list of floor names or elevations. Surface normals are used to orient grounded actors and align floor-space indicators. The optional render offset is only a tiny anti-z-fighting bias along the detected normal, not a substitute for surface height.

`WorldGenerator` uses samples to ground wall runs, braziers, the entrance doorway and exit portal. `PlayerCharacter` is spawned from a sampled walkable surface and resampled after each collision-resolved X/Z move. Training dummies are also placed from the player's connected surface; their health-bar, hit-lift and damage-number anchors derive from their model bounds. Cleave's arrow/sector and pointer projection use the active player's surface sample. The player camera's vertical focus derives from the normalized character model height.

## Movement resolution

The player movement controller requests a move from current to desired X/Z coordinates. `CollisionWorld.move`:
1. Divides longer movement requests into smaller steps based on the player radius.
2. Checks whether the player's sampled footprint remains inside walkable rectangles and avoids solids.
3. Accepts valid steps.
4. When a diagonal step is blocked, tries X-only and Z-only movement so the player can slide along a wall.
5. Stops when no valid axis step remains.

The current player controller uses a radius of 0.35 world units. This corresponds to the environment scale standard's approximate character capsule radius, but collision is evaluated in the ground plane rather than as a full 3D capsule.

## Held mouse steering and target approach

Held mouse movement is directional steering, not a fixed click destination. While the left button is held on a walkable surface, GameScene reprojects the cursor onto the registered ground meshes every frame and derives a normalized X/Z direction from the player toward that sampled point. The player moves continuously in that direction until the button is released or the cursor points back toward the player. Moving the cursor changes the direction immediately, while the camera can continue following the player without dragging a world destination along with it. Every movement step passes through `CollisionWorld.move`, which resolves wall/prop contact and sliding; this steering mode does not automatically path around an obstacle.

Target approach uses the walkable tile rectangles as a navigation graph. Each walkable rectangle contributes a node at its center; cardinally adjacent tile centers form candidate graph edges. When a target is clicked, GameScene evaluates candidate approach points around the target's attack-range perimeter and uses breadth-first search to find the shortest collision-safe route. Candidate edges and the final approach are sampled against `canOccupy`, so the same walkable bounds, wall rectangles and solid collision profiles used by movement also constrain route planning. The selected route ends outside the target's collision footprint. The collision resolver remains authoritative for actual movement.

The current navigation graph is appropriate for the generated world, whose walkable cells are regular 4-by-4 tiles. It uses cardinal tile transitions, not diagonal shortcuts. It is not a general-purpose navmesh and does not yet provide weighted terrain costs, moving-obstacle replanning, enemy navigation, or authored-level graph metadata.

## Current integration

- Generated floor cells register walkable rectangles.
- Generated wall runs and selected placed props register legacy solid rectangles.
- GameScene registers circular `solid` profiles for generated nature asset placements.
- Each training dummy registers an `interactive` circular profile with `blocksMovement: true`. Before registration, GameScene verifies that its full 0.72 m footprint is outside the 12 m main-route corridor with a 0.75 m buffer, then checks `canOccupy`. Dummies remain solid within their side bays, while the main route to the next room stays unobstructed.
- The player movement controller calls `CollisionWorld.move` for X/Z resolution, then samples the destination on the player's active ground surface before updating its full world transform.
- `GroundSurfaceSystem` supplies mesh-derived placement for the player, training dummies, Cleave telegraph and pointer-to-ground projection; entity UI anchors derive from rendered model bounds.

The first room is a fixed 9 × 9 tile (36 × 36 m) entrance chamber. Its floor and perimeter walls are generated from the same walkable-cell set used by collision, and training-dummy placement is validated against that set rather than trusting manually chosen world coordinates. The remaining exploration map continues to use procedural topology.

## Design decisions

- **Visual mesh and collision proxy are separate:** gameplay footprints can be tuned independently and remain available even if a model is culled or streamed.
- **Rectangles and circles first:** these cover the current modular walls and organic props without introducing expensive mesh collision.
- **Environmental effects are reported, not applied:** collision stays independent of health/gameplay policy; a future hazard system can consume damage/slow results.
- **Legacy rectangles remain supported:** generated architecture continues to use its existing walkable/solid registration while profile adoption expands.

## Known limitations / next steps

- Ground sampling and normal alignment are implemented, but the collision/navigation model remains X/Z-only. Vertical floor transitions, stacked-level routing, slope-aware movement speed/step limits, capsule-vs-mesh collision and stair traversal are not implemented.
- No dynamic rigid-body simulation or physics response.
- Collision profile data is not fully serialized in the current version-1 level format; only walkable/solid rectangle arrays are serialized.
- Environmental damage/slow profiles are data-supported but not yet wired into player health/movement in the inspected gameplay loop.
- Add visual collision-debug overlays and automated tests for edge sliding, corner cases, overlapping profiles, narrow passages and click-navigation routes across turns.
