# Phase 2 — Level and asset pipeline

## Level definition format (version 1)

A level is renderer-independent JSON in meters. It records graph nodes, connections and corridor widths; deterministic environment asset placements; and collision rectangles for walkable regions and solid obstacles.

Use `parseLevelDefinition(input)` for imported JSON. It checks the required structure and semantic constraints, including duplicate IDs, finite transforms, positive dimensions, valid asset keys, and entry-to-exit graph reachability. Use `serializeLevelDefinition(level)` to produce formatted JSON only after validation succeeds.

The generator exports this complete definition as `GeneratedWorld.definition`. Collision data is captured after static obstacles and environment asset footprints have been registered, so it does not depend on which visual assets are currently streamed into the scene.

## Collision conventions

Collision is a 2D X/Z representation independent of Three.js meshes. Rectangles store center coordinates and full width/depth in saved level data; runtime `CollisionWorld` stores half extents. Visual asset streaming must never add or remove collision. Add collision when the level is built, then stream visuals independently.

## Asset resource ownership

`createStylizedAsset(key)` returns a transform-independent group clone. Clones share cached immutable geometries and module-owned materials/textures. Callers may position, rotate, and scale the returned group, but must not mutate or dispose shared resources.

Per-instance groups are removed from the scene when outside the streaming region. Shared geometry/material resources remain cached for subsequent instances and realms. Scene disposal skips resources marked `sharedAssetGeometry` or `sharedAssetMaterial`.

When adding an asset family: add its key to both asset-key unions; implement its template; mark geometry/materials as shared; add collision footprint and placement rules; and include it in the asset-library preview. Never dispose shared template resources from a streamed instance.

## Deferred issue

Floor and architecture texture vibration during camera pans remains tracked separately. This pipeline work does not claim to resolve it.