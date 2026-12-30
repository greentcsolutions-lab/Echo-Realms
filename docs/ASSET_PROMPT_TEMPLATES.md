# Echo Realms — Asset Prompt Templates

Use these as starting templates for image generation, concept briefs, commissioned work or DCC handoff. Replace bracketed fields. Keep the shared art-direction block intact within a family.

## Shared art-direction block

> Stylized painterly fantasy action-RPG asset for Echo Realms. Warm natural palette, broad readable silhouette, defined but simplified forms, moderate geometry, restrained painterly surface variation, soft warm key light with cool fill, coherent ground contact and shadow direction. Fixed orthographic isometric gameplay camera. One world unit equals one metre. The result must read clearly at normal gameplay zoom and feel like it belongs beside our existing layered foliage, coherent mossy stone, warm wood and substantial masonry. Avoid generic crude low-poly primitives, photorealism, excessive microdetail, noisy textures, random spikes, glossy plastic, black cartoon outlines, text, logos and watermarks.

## 3D concept / model family

```text
ROLE: production concept for [gameplay role]
SUBJECT: [specific object, character or creature]
VIEW: orthographic three-quarter/isometric-compatible view; show front, side and useful silhouette cues
ART DIRECTION: [shared block] plus [family-specific palette/material rules]
GAME-SCALE READ: [primary silhouette and details that must survive at normal zoom]
SCALE: [dimensions in metres] relative to 1.8 m player reference
TECHNICAL INTENT: eventual clean GLB/glTF 2.0 model; Y-up; documented pivot; separate simple collision proxy
LOCKS: preserve [proportions, silhouette, palette, material cues, light direction]
EXCLUDE: text, labels, mockup frames, environment scenery, cropped edges, hidden critical parts, duplicate objects
```

## Texture / material

```text
ROLE: seamless [material] base-colour texture for a Three.js PBR material
SURFACE: [stone/wood/foliage/etc.] with broad hand-finished tonal variation and restrained grain
VIEW: flat orthographic material sample; no perspective, cast shadow or lighting gradient
PALETTE: [explicit swatches and roles]
TILING: seamless on all four edges; no central focal mark or directional composition
TECHNICAL OUTPUT: [256x256 or 512x512], opaque RGB unless alpha is explicitly required
LOCKS: consistent scale, grain density and palette with [approved reference]
EXCLUDE: text, logos, objects, borders, baked highlights, baked shadows, checkerboard
```

## Character consistency / state

```text
ROLE: [idle/run/dodge/attack/hit/death] state for the approved Echo Realms character
SUBJECT: same character as [approved reference ID]
VIEW: same camera, facing convention and orthographic projection as reference
LOCKS: exact identity, head/body ratio, limb thickness, costume layers, palette, weapon, proportions and light direction
ACTION: [specific readable pose and motion]
GAME-SCALE READ: silhouette and action must read at [target on-screen height]
TECHNICAL OUTPUT: [single concept pose / fixed frame sheet]; consistent canvas and baseline
EXCLUDE: redesign, alternate costume, extra equipment, text, labels, background props, cropped limbs
```

## Environment family batch

```text
Create a coherent family of [3–5] related [asset type] variants.
Use [approved seed/reference ID] as the invariant visual target.
Keep identical camera, scale convention, palette roles, material response, light direction and detail density.
Vary only: [one controlled variable, e.g. canopy spread / damage / stone hue].
Each asset must have a distinct readable silhouette and grounded footprint.
Do not create a contact sheet with merged objects unless explicitly requested; deliver separate clean assets.
```

## Edit / correction

```text
EDIT: change only [specific feature].
PRESERVE: exact silhouette outside the edit, proportions, palette, camera, lighting, material language, scale and all unaffected details.
REASON: [what failed at gameplay scale].
SUCCESS TEST: [observable result in the game viewport].
DO NOT: redesign the object, add unrelated detail, alter neighboring assets, add text or change the background.
```

## Review questions

- Does the silhouette read at normal gameplay zoom?
- Is the material identifiable without relying on noise?
- Does the asset fit the 1 m grid / 4 m module / 1.8 m character scale?
- Does it match the warm-key/cool-fill lighting?
- Does it preserve the approved family proportions and palette?
- Is the pivot/anchor and ground contact unambiguous?
- Can the runtime use shared materials/geometry or instancing?
- Are topology, UVs, alpha, license and source records independently verifiable?
