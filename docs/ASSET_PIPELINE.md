# Echo Realms — Asset Production Pipeline

This document adapts the `create-game-assets` workflow from gamedev-skills/awesome-gamedev-agent-skills to our Three.js project. It covers asset planning, creation, sourcing, validation and release records. It does not replace Three.js runtime implementation or profiling.

## 1. Inspect before creating

Before producing an asset family:
- Read `docs/art-direction-brief.md` and `docs/ENVIRONMENT_SCALE.md`.
- Inspect current in-game screenshots and existing assets in the same family.
- Check current runtime call sites; distinguish active assets from catalogued or unused files.
- Identify target screen size, camera angle, world scale, expected instance count and gameplay role.
- Reuse an approved reference and preserve existing visual identity unless a redesign is explicitly approved.

## 2. Define the asset ticket

Every asset or family needs:
- Stable manifest ID and role.
- Runtime path/type: procedural Three.js, GLB, texture, sprite, SVG, etc.
- Required dimensions, world scale, pivot/anchor and collision role.
- Visual invariants: silhouette, palette, material, lighting and detail density.
- Exclusions: text, logos, baked shadows, background, unnecessary geometry, etc.
- Expected instance count and performance budget.
- Source/tool, generation prompt or source URL, license and attribution requirements.
- Review owner and acceptance status.

Use the prompt templates in `docs/ASSET_PROMPT_TEMPLATES.md`. For image generation, generate one representative first, inspect it in context, then use it as the reference for a small coherent family. Do not batch a full catalogue before the representative passes review.

## 3. Choose the correct production path

| Asset need | Preferred path |
|---|---|
| Modular geometry, simple props, repeated world forms | Native Three.js geometry and shared materials |
| Organic authored models, complex silhouettes, rigged characters | Blender or another DCC → clean GLB/glTF 2.0 |
| Small repeated surface variation | Procedural CanvasTexture or compact raster texture |
| Detailed unique surface or hand-painted material | Authored texture set; keep dimensions justified by screen coverage |
| UI icon / simple symbol | SVG or code-native vector; keep text in UI code |
| Character concept / visual target | Image generation or commissioned concept, followed by model/rig authoring |
| Licensed third-party pack | Source original vendor page and license; import only selected files |

Image generation is a concept/texture/sprite production tool, not proof of clean topology, UVs, rigging, alpha, tiling, or licensing. A generated 3D preview is not a runtime model.

## 4. Author and normalize

### Procedural Three.js
- Use deterministic seeds for generated variation.
- Reuse geometry and materials where practical; avoid per-instance material duplication.
- Set names and userData for semantic identity and resource ownership.
- Ensure ground contact, useful origin and stable bounds.
- Keep render geometry separate from collision proxies.
- Dispose shared resources only through their owning cache/system.

### GLB/glTF
- Apply transforms and use metres/Y-up.
- Check normals, topology, UVs, material slots, texture references and embedded resources.
- Set gameplay pivot and origin; remove cameras/lights/test objects unless intentionally needed.
- Build simple collision proxies separately.
- Record triangle count, material count, texture sizes and expected instance count.
- Export GLB/glTF 2.0 and validate in the real Three.js GLTFLoader path.

### Textures and raster
- Confirm actual alpha; a painted checkerboard is not transparency.
- Check edge halos over contrasting backgrounds.
- Check tile seams with a 3×3 repeat at game zoom.
- Use sRGB for color maps and linear color space for data maps.
- Use dimensions compatible with target compression and mipmaps; test texture bleeding.
- Do not bake scene lighting into base color unless the art direction explicitly calls for it.

## 5. Validate before integration

Run:

```bash
npm run assets:check
```

This checks manifest structure, unique IDs, local file existence, file sizes, and the GLB container header/declared length. It does not prove visual quality, topology, UV correctness, mobile performance, or licensing validity.

For raster assets, use the upstream skill's Pillow-based `asset_report.py` and `build_preview_sheet.py` when raster batches become part of the project. Those tools are not installed in this repository yet; use an isolated Python environment rather than adding Pillow to the browser runtime.

For every new family:
1. Review a contact sheet or model turntable.
2. Inspect at native/gameplay scale.
3. Place it in a real scene with the fixed isometric camera and current lighting.
4. Check worst-case background, overlap, silhouette, collision, seams and material response.
5. Test both realm seeds and mobile hardware where relevant.
6. Update the manifest gate fields only after the corresponding checks pass.

## 6. Record provenance and approvals

Every shipped asset needs:
- Stable ID and repository path.
- Creator/source URL/vendor or generation tool/model/version.
- Creation/acquisition date where known.
- Prompt/reference IDs for generated content where available.
- License name/version, saved terms link and attribution requirements.
- Commercial use, modification and redistribution restrictions.
- Derivative/edit history.
- Approval status and reviewer.

Keep purchase receipts and private account information outside the public repository. Never infer a license from “free”, a repost, or a search result. If terms are unclear, block release pending review.

## 7. Asset status lifecycle

Use these statuses:
- `planned`: required but not produced.
- `concept`: concept exists; not technically authored.
- `in-production`: currently being authored or integrated.
- `implemented-review-required`: present in project but one or more approval gates remain.
- `approved`: all relevant gates passed and reviewer recorded.
- `deprecated`: superseded; retain provenance and migration note.

Keep `runtime_usage` separate from status: `active`, `catalog-only`, or `planned`. A file can exist in the repository without being used by the current scene.

## 8. Current asset-family priorities

1. **Environment visual target:** approve a representative gameplay capture showing floor, wall, vegetation, rock, prop and lighting together.
2. **Environment completion:** modular floor variants, masonry, arches/pillars/doorways, vegetation and prop family. Resolve obvious shape/material inconsistencies before adding variety.
3. **Player character:** concept, turnaround, scale/pivot, rig, idle/run/dodge/attack/hit/death states and animation review.
4. **Enemies and interactables:** silhouette language, faction/realm readability, hit/attack telegraphs, pickups and doors/chests.
5. **VFX:** realm transition, magic, damage, impact, pickup and hazard language.
6. **Realm variation:** controlled palette/material/prop variants while preserving the common visual identity.

## 9. Known gaps that this pipeline does not solve by itself

- The current automated check is metadata/file/container validation, not a 3D visual QA system.
- We do not yet have automated GLB inspection for mesh counts, UVs, texture references, normals or animation clips.
- We do not yet have a screenshot/contact-sheet pipeline from the live Three.js scene.
- No fixed mobile test-device matrix or measured frame-time/draw-call/texture-memory budgets exist.
- Character rigging and animation conventions are not defined.
- Existing GLB assets are licensed and recorded in `ASSET_LICENSES.md`, but the current scene uses the procedural `StylizedAssets` library; GLBs should be treated as catalog-only until runtime call sites change.
- Vertical terrain is intentionally deferred by the current single-plane world constraint.
