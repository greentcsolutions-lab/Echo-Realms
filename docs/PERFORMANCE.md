# Runtime performance and interaction responsiveness

## Purpose

This guide records the main-thread responsibilities relevant to input responsiveness and the current investigation of the basic-attack HUD interaction on `/`. It distinguishes source-level findings from performance measurements: the Vercel Interaction Timing panel reports an interaction's delay, but does not identify which earlier task occupied the main thread.

## Interaction timing evidence

The reported basic-attack HUD interaction measured 507.0 ms total:

- Input delay: 504.6 ms.
- Context-menu phase: 2.3 ms.
- Render phase: 0.1 ms.

The button's own dispatch/render work is therefore not the dominant cost. The browser was waiting to dispatch the interaction because the main thread was busy beforehand. This is consistent with a long task, but the interaction panel alone does not reveal its call stack.

## Source-level investigation

The basic-attack button in `src/ui/App.tsx` has a small pointer handler: it prevents the default pointer action, captures the pointer and calls `GameScene.setAttackHeld`. That call only updates a boolean. No synchronous route search, mesh creation or React state update is performed by this handler.

A concrete, avoidable source of recurring main-thread work was the scene-stat polling effect in `App`:

- It ran every 100 ms in both Developer Mode and Playing Mode.
- Every poll passed a newly created debug-stat object, a newly created character-stat snapshot and a newly created skill-cooldown array to React state setters.
- Character stats and the five empty skill cooldowns are normally unchanged between polls, but new object/array references still caused React to render the large `App` tree.
- Render diagnostics are hidden in Playing Mode, yet they were polled there too.

This is an identified source-level inefficiency, not proof that it alone caused the specific 504.6 ms delay.

## Implemented optimization

`src/ui/App.tsx` now:

1. Samples presentation snapshots every 250 ms rather than every 100 ms.
2. Compares character-stat fields, cooldown entries and debug-stat fields before updating React state. Unchanged snapshots preserve the existing state reference and do not trigger a render.
3. Polls render diagnostics only while Developer Mode is active; Playing Mode does not spend time collecting hidden diagnostic values.

The HUD remains event/state-driven: health, progression, attributes and cooldown presentation update when their underlying values actually change. Game simulation and rendering remain owned by `GameScene`; this change does not move per-frame work into React or change attack behavior.

## Remaining possible main-thread costs

The inspected source also contains synchronous work that may contribute to long tasks under some conditions, but has not been tied to this specific interaction without a browser trace:

- `GameScene` constructs the world synchronously in its constructor.
- `WorldGenerator.generateWorld` builds tile/collision data, creates environment geometry and merges static architecture before returning.
- Three.js performs rendering on every animation frame. Initial shader/program compilation and GPU resource upload can make early frames more expensive.
- `PlayerCharacter` processes the loaded GLTF scene in its loader callback, including bounds calculations, traversal, equipment attachment and animation setup.

These are candidates for profiling and incremental/deferred work if traces show they overlap the interaction. Do not assume the 504.6 ms is caused by any one of them based on the interaction timing breakdown alone.

## How to verify

1. Open the deployed preview in Chrome DevTools and record the Performance panel while reproducing the slow basic-attack interaction.
2. Inspect the Main track immediately before the pointer event. Identify any long task (50 ms or longer), its call stack and whether it is React work, world generation, Three.js rendering/compilation, asset processing or another browser task.
3. Repeat after the HUD polling optimization, using the same device, realm, browser and interaction sequence.
4. Compare input delay, not only total interaction duration. The target for the basic-attack control is comfortably below 200 ms.
5. Check that health/progression values, skill cooldown overlays, Developer diagnostics and basic-attack hold/release behavior still update correctly.

Do not mark the performance target as met until a browser trace or repeatable interaction measurement confirms it. No browser performance test is claimed as completed by the source change alone.
