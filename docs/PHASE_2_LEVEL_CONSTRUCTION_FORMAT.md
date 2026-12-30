# Phase 2 — Level Construction Format

**Status:** Implemented  
**Format version:** 1  
**Units:** 1 world unit = 1 meter

## Purpose

A level is now represented by a serializable TypeScript data structure, separate from Three.js meshes and materials. The procedural generator emits this definition alongside the rendered group and collision world.

## Format

Source: `src/world/level/LevelDefinition.ts`

A `LevelDefinition` contains:

- `formatVersion`: explicit schema version for future migrations.
- `id`, `name`, and `seed`: stable identity and deterministic generation input.
- `units`: currently meters.
- `entryNodeId` and `exitNodeId`: explicit traversal endpoints.
- `nodes`: X/Z positions, main-route or branch classification, and optional landmark kind.
- `connections`: node references, route classification, and corridor width.

The format is JSON-serializable and contains no Three.js objects. It describes the current single-level route graph and landmark anchors; it does not yet describe arbitrary hand-authored room meshes, vertical floors, encounter placements, loot, or word modifiers.

## Validation

`validateLevelDefinition()` checks:

- Supported format version and required metadata.
- Unique node and connection IDs.
- Finite node coordinates and positive connection widths.
- Valid entry/exit references and connection endpoints.
- No self-loop connections.
- Reachability of the exit from the entry.

The procedural generator validates its output before building the Three.js environment. Invalid generated topology fails with a descriptive error instead of silently creating an unusable level.

## Runtime integration

`generateWorld()` now returns:

- `group`: rendered Three.js environment.
- `collision`: collision representation.
- `definition`: serializable level layout and topology.
- Existing generation metadata and entrance/exit positions.

This establishes a boundary between level data and rendering. Future hand-authored levels, save data, realm modifiers, spawn points, and encounter systems can extend or consume the definition without embedding gameplay data in React or mesh constructors.

## Acceptance checklist

- [x] Define a versioned, serializable level format.
- [x] Represent route nodes, branches, landmark anchors, and corridor connections.
- [x] Store explicit entry and exit node references.
- [x] Validate references, dimensions, IDs, and entry-to-exit connectivity.
- [x] Return the definition from procedural world generation.
- [ ] Add hand-authored level loading and a level registry.
- [ ] Extend the schema when vertical levels, encounter placements, spawn points, loot, and word-driven modifiers are implemented.
