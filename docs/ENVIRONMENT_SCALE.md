# Echo Realms — Environment Scale Standard

**Phase:** 2.1 — Environment scale  
**Status:** Initial project standard  
**Units:** 1 Three.js world unit = 1 meter  
**Coordinate convention:** Y is vertical; X/Z are the ground plane.  
**Grid:** 1 m base grid; 4 m architectural module.

## Design goals

Environment dimensions must support responsive action-RPG movement. Rooms should provide space to dodge, circle enemies, kite, retreat, and reposition. Architecture establishes visual scale but should not create unnecessary movement friction or narrow combat lanes.

The camera is fixed to the player at the established isometric angle. It does not orbit, pan, or unlock; zoom is the only player-facing camera control. Environment scale must be judged from this locked camera, including visibility behind walls and pillars.

## 1. Character reference

| Property | Standard |
|---|---:|
| Visual standing height | 1.8 m |
| Collision capsule radius | 0.35 m |
| Collision capsule height | 1.8 m |
| Capsule bottom offset | 0 m (feet at floor) |
| Base grid | 1 m |
| Architectural module | 4 m |

The 1.8 m height is the reference for all door, prop, and architectural proportions. The collision capsule is intentionally slightly narrower than the full visual silhouette so movement does not snag on minor decorative geometry. Decorative attachments must not enlarge the movement collider.

## 2. Floors and room dimensions

| Element | Standard |
|---|---:|
| Floor tile footprint | 4 × 4 m |
| Floor slab thickness | 0.25 m |
| Minimum ordinary combat room | 16 × 16 m |
| Preferred combat room | 20 × 20 m or larger |
| Large encounter room | 24–32 m across |
| Standard corridor clear width | 12 m |
| Absolute corridor clear-width floor | 10 m |
| Main doorway clear width | 2.5 m |
| Side doorway clear width | 2 m |

Room dimensions refer to clear, walkable interior space, not outside wall-to-wall dimensions. Procedural outdoor/ruin corridors should target 12 m clear width; 10 m is the minimum for generated exploration routes. Keep the central combat area open. Avoid placing pillars, rubble, or other obstacles where they reduce the primary movement loop. The combat test area's fixed entrance chamber is a deliberate 36 × 36 m prototype exception, authored to contain its three training-dummy formations.

A 4 m tile is the repeatable architectural module, not a restriction that rooms must be square or exactly tile-sized. Rooms should combine modules into varied footprints.

## 3. Walls, openings, and vertical architecture

| Element | Standard |
|---|---:|
| Standard wall height | 4 m |
| Standard wall thickness | 0.5 m |
| Heavy structural wall thickness | 0.75 m |
| Standard doorway width | 2.5 m clear |
| Standard doorway height | 3 m clear |
| Narrow/side doorway width | 2 m clear |
| Pillar footprint | 1 × 1 m |
| Pillar height | 4 m |
| Arch clear width | Match doorway (2.5 m default) |
| Arch clear height | 3 m |

Doorway dimensions are measured after trim and decorative pieces are added. Door frames, rubble, and wall dressing must not intrude into the stated clear opening.

## 4. Stairs and elevation

| Element | Standard |
|---|---:|
| Stair clear width | 3 m |
| Individual riser | 0.2 m |
| Individual tread depth | 0.35 m |
| Typical stair pitch | About 30 degrees |
| Standard landing depth | 3 m minimum |
| Floor-to-floor rise example | 2 m (10 risers) |

Keep stairs broad and readable from the isometric camera. Use landings where a flight changes direction or meets a combat space. Avoid steep decorative stairs as traversable routes. The final movement implementation should use consistent step-height/slope rules rather than relying on mesh appearance alone.

## 5. Combat clearance and obstacle placement

- Preserve a continuous clear route at least 2.5 m wide around major obstacles in combat spaces.
- Keep at least 3.5 m of clear width through primary combat entrances and exits.
- Leave a clear central area in ordinary combat rooms; do not fill the center with pillars or props.
- Keep small props, rubble, vegetation, and debris out of primary movement lanes.
- Decorative geometry should not become collision geometry by default.
- Large pillars and statues may define the room perimeter, but should not create unavoidable narrow gaps.
- Chests and interactable props should have a clear approach area of roughly 1.5 m around the interaction side.
- Validate all dimensions in the fixed isometric camera view, not only in a top-down editor view.

These are level-design clearance rules. Phase 2.5 will define the actual collision and boundary implementation.

## 6. Grid and placement conventions

- Use a 1 m base grid for placement and measurement.
- Use a 4 m module for standard floor and wall segment planning.
- Place standard floor tile origins on 4 m increments where practical.
- Use consistent floor elevation increments; the initial vertical reference is 0.2 m per stair riser.
- Keep architectural pivots predictable: floor and wall modules should use a documented corner or center origin consistently.
- Allow half-module and custom pieces for transitions, intersections, and room variation.
- Record dimensions in meters in asset metadata and source filenames where useful.

## 7. Camera and scale validation

The camera remains locked to the player at the fixed isometric angle; zoom is the only camera control. No orbit, free-pan, or camera-unlock behavior is part of the environment standard.

Validate scale at the normal gameplay zoom and at the minimum and maximum permitted zoom levels. The player should remain visually legible, doorways should read as traversable, and room boundaries should not obscure threats or important floor space unnecessarily.

## 8. Acceptance checklist

- [ ] Player reference height and collision dimensions are documented and used consistently.
- [ ] Floor and architectural modules align to the shared grid.
- [ ] Doorways and corridors preserve their clear dimensions after trim is added.
- [ ] Combat rooms provide space for dodging, circling, retreating, and repositioning.
- [ ] Stairs use consistent riser, tread, width, and landing dimensions.
- [ ] Decorative assets do not silently reduce movement clearance.
- [ ] Dimensions are checked from the fixed isometric camera at gameplay zoom.
- [ ] The scale standard is referenced by modular asset and world-assembly work in Phase 2.

## Phase boundary

This document establishes dimensions and design constraints only. It does not implement player movement, collision, navigation, modular architecture, or world assembly. Those are subsequent Phase 2 and Phase 3 work items.
