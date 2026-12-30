# Echo Realms — Art Direction Brief

**Status:** Working production contract, 2026-12-30  
**Applies to:** Environment, characters, props, materials, VFX, UI art and future realm themes.

## Game frame

- **Genre / fantasy:** Stylized fantasy action-RPG. Explore mysterious realms, fight, dodge, discover landmarks and interact with objects.
- **Engine / renderer:** Three.js 0.171, WebGLRenderer, React + Vite + TypeScript.
- **Platforms:** Desktop browser and mobile browser. Mobile GPU, memory and download budgets are first-class constraints.
- **Camera:** Fixed orthographic isometric camera; player-relative framing; no free orbit. Current camera position is approximately (22, 25, 22), looking toward the play area. Zoom is constrained.
- **World scale:** 1 world unit = 1 metre. Y is vertical; X/Z are the ground plane.
- **Character scale reference:** 1.8 m standing height; 0.35 m collision radius.
- **Grid:** 1 m base grid; 4 m architectural module. Floor modules are 4 × 4 m and 0.25 m thick.
- **Gameplay read:** Main silhouette, path boundaries, hazards, interactables and enemy states must remain legible at normal gameplay zoom.

## Visual identity

Echo Realms is a warm, painterly, stylized fantasy world. The Wind Waker is a loose reference for clarity, warmth, readable silhouettes and confident simplification—not a request to copy its assets, characters, shapes or exact rendering.

### Shape language
- Environment: broad, intentional silhouettes; organic but controlled irregularity; layered natural forms; chunky, readable masonry.
- Architecture: substantial stone masses, clear openings, bevels/capstones, occasional asymmetry and restrained ornament.
- Nature: connected canopies with visible trunks/branches; rocks with coherent mass and grounded contact; foliage in grouped clusters rather than scattered noise.
- Props: recognizable at game scale; primary form first, secondary construction details second.
- Avoid primitive-looking stacks of perfect spheres, random spikes, paper-thin geometry, excessive faceting and generic low-poly placeholder appearance.

### Silhouette and detail hierarchy
1. Gameplay-critical silhouette and footprint.
2. Large form breaks, material boundaries and construction logic.
3. Secondary details that survive at normal zoom.
4. Fine surface grain only where it adds material identity.

Do not use high-frequency detail to compensate for a weak silhouette. Details that disappear at game scale are optional and should not cost meaningful geometry or draw calls.

### Palette roles
Use these as starting anchors, not rigid per-pixel limits. Tune under the actual scene lighting.

| Role | Anchor | Use |
|---|---|---|
| Deep foliage | `#315B49` | Shadowed leaves, pine mass |
| Mid foliage | `#47734B` | Main leaf body |
| Sunlit foliage | `#8CAE61` | Selective canopy highlights |
| Bark | `#805638` | Trunks, wood structure |
| Warm wood | `#BD8954` | Cut wood, trim and prop accents |
| Stone mid | `#858B7E` | Neutral stone body |
| Stone light | `#B1AA96` | Lit blocks, edges and capstones |
| Stone shadow | `#56666A` | Recesses and cool shadow planes |
| Moss | `#657C4D` | Restrained organic stone accents |
| Warm focal accent | `#C78B4E` | Metal/ritual accents; use sparingly |

Keep environment values distinguishable from the dark blue-grey scene background. Reserve the strongest saturation and emissive contrast for gameplay-relevant magic, rewards, hazards and interactables.

### Materials and surface cues
- **Stone:** matte, rough, subtly warm/cool variation, broad mineral washes and restrained grain. Blocks should read as stone through form, seams and value—not just a noisy texture.
- **Wood/bark:** warm brown base, directional grain, broad tonal variation; avoid tiny repeated stripes.
- **Foliage:** grouped masses with 2–4 related greens and selective sun-facing highlights. Avoid uniformly glossy or neon foliage.
- **Metal:** limited, darker/cooler base with controlled highlights; not chrome by default.
- **Magic/emissive:** deliberate focal color, readable silhouette, restrained bloom/brightness.
- Prefer material variation through vertex color, procedural texture and shared materials when practical.

### Lighting and edges
- Current scene uses a warm key light from upper-left/front, cool blue fill and hemisphere light. Keep highlight direction coherent with this setup.
- Use soft but legible shadows. Avoid baking a different lighting direction into base-color textures.
- Prefer clean stylized edges and softly varied surfaces over thick black outlines or photorealistic microdetail.
- Geometry may be faceted where it reinforces form, but not so coarse that organic assets become crude primitives.

### Motion
- Character and creature motion should feel weighty, responsive and readable.
- Preserve proportions, costume, palette, facing conventions and silhouette across animation states.
- VFX must communicate timing, area and gameplay state without obscuring the player or threats.

## Technical contract

- **Runtime format:** GLB/glTF 2.0 for authored 3D models; native Three.js geometry/materials for procedural assets; PNG/WebP only when raster textures or sprites are appropriate.
- **Transforms:** metres, Y-up, predictable origin/pivot, applied scale/rotation before export where possible.
- **Pivots:** props and vegetation normally at ground-contact centre; doors at hinge; modular architecture at documented module centre or connection point. Record exceptions in manifest.
- **Collision:** simple gameplay proxy, never detailed render mesh by default. Decorative assets are non-colliding unless explicitly required.
- **Texture sizes:** start at 256×256 for small repeated procedural surfaces; 512×512 only when screen coverage justifies it. Larger sizes require a documented reason and mobile budget review.
- **Geometry:** moderate subdivision and clean silhouettes; repeated assets should share geometry/materials where possible. Use instancing/LOD where profiling justifies it.
- **Color space:** color/base-color textures are sRGB; normal, roughness, metallic, AO and other data maps are linear.
- **Filtering:** mipmaps for ordinary 3D textures where appropriate; test seams and texture bleeding at all zoom levels.
- **Performance:** record triangle count, material slots, texture dimensions/bytes and expected instance count for imported models. Profile draw calls and GPU memory in the browser before scaling up a family.
- **Naming:** lowercase kebab-case IDs and filenames; stable semantic IDs in manifest; no opaque export names.
- **Licensing:** no asset is accepted without a source/tool record and compatible license/permission. “Free” is not a license.

## Approval gates

An asset is not production-ready because a prompt, preview render or successful import looks promising.

1. **Concept gate:** matches this brief and an approved family reference.
2. **Technical gate:** valid geometry/UVs/materials/texture dimensions/pivot/scale/format and documented budget.
3. **Runtime gate:** renders in the actual Three.js scene without missing materials, incorrect orientation, clipping, z-fighting or broken alpha.
4. **Gameplay gate:** readable at normal zoom; collision/footprint and occlusion are appropriate.
5. **Performance gate:** acceptable on a representative mobile browser/device.
6. **Rights gate:** provenance and license recorded.

The manifest must reflect each gate separately. Keep status as review-required until the checks have actually been performed.

## Current limitations / open decisions

- The approved visual target is currently represented by in-game procedural assets and screenshots, not one formally approved style-board image. Capture and approve a representative gameplay board before producing large batches.
- No player character model, rig or animation standard has been approved yet. Do not invent character proportions beyond the 1.8 m scale reference.
- Current runtime uses procedural environment geometry. The vendored Kenney GLBs are catalogued assets, but should not be assumed active in the scene without confirming their current call sites.
- Exact mobile device baseline, draw-call budget, GPU memory budget and download budget need measurement on target hardware.
- Vertical terrain is intentionally deferred; current walkable surfaces remain on one plane.
