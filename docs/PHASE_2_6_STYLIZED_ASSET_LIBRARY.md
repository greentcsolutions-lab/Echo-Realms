# Phase 2.6 — Stylized environment asset library

## Art direction

Echo Realms uses a painterly, stylized fantasy look: readable silhouettes, layered natural forms, softly varied stone colors, restrained surface grain, and moderate geometry. It is not intended to mimic Wind Waker assets directly; the reference is the clarity and warmth of its art direction.

## First game-ready asset set

Implemented in `src/world/environment/StylizedAssets.ts` as native Three.js geometry and small procedural CanvasTextures:

- **Oak tree:** tapered trunk, visible branch structure, layered multi-tone canopy, small leaf clusters.
- **Pine tree:** four overlapping foliage tiers and a tapered trunk.
- **Mossy boulders:** irregular faceted body, shaded shoulder and moss cap; multiple size variants.
- **Layered shrub:** six overlapping foliage lobes with three greens.
- **Cut stump:** faceted bark cylinder and exposed wood top.
- **Modular masonry wall run:** staggered stone courses, varied stone tones, subtle surface grain, and individual capstones.

The corridor wall system now uses modular masonry runs instead of single plain box meshes. Generated vegetation and rock placements now instantiate the native stylized asset library instead of downloading one GLB per placement.

## Performance approach

- No large image files or high-resolution texture downloads are required for this first set.
- Procedural CanvasTextures are 256×256 and shared by material.
- Materials are cached and shared across instances; each instance has its own geometry transforms.
- Geometry is moderate and uses low-to-mid subdivision rather than dense sculpted meshes.
- Existing deterministic placement seeds and collision footprints are retained.
- Shared materials are not disposed when an individual realm is replaced.

## Validation checklist

- Confirm TypeScript/Vite build on Vercel.
- Inspect tree silhouettes, canopy scale, bark texture and stone color under the current lighting.
- Test both realm seeds and mobile GPU performance.
- Tune asset scale and density after visual review.
- Next asset families: arches, pillars, broken wall ends, floor tiles, cliff transitions, and ground/path surface materials.
