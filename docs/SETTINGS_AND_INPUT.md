# Settings and input architecture

## Purpose and player-facing behavior

The Settings panel is the single entry point for player configuration while a realm is active. Preferences are loaded before scene creation, so the selected controls and graphics are already applied when entering a realm. It is owned by the React UI and groups configuration into Controls, Graphics, Display and Developer sections. Graphics is intentionally a subsection of Settings rather than a separate top-level menu. Settings are saved in browser local storage on the current device.

The Controls section exposes two desktop profiles:

- **Mouse & Keyboard (default):** holding left-click on walkable ground continuously steers the knight toward the cursor's current ground position; moving the cursor while held updates the direction during play. Releasing stops the live movement input. The skill slots use Q, W, E, R and T. Clicking a combat target when **Left-click to attack** is enabled selects it, routes the knight to a collision-safe point within attack range, and starts a basic attack on arrival. Holding the target click repeats attacks; releasing stops further repeats but does not cancel the approach or the first attack already requested. Space and the on-screen attack control remain available as explicit basic-attack alternatives.
- **Keyboard Only:** WASD moves the player; I, O, J, K and L activate skill slots 1–5. Space performs the basic attack. The player does not need a mouse for gameplay.

The optional click-to-attack preference applies only to the Mouse & Keyboard profile. It defaults to enabled. Turning it off means a click on a target is treated as a ground-movement command rather than an attack.

Mobile input remains touch-first: the virtual joystick moves the player and on-screen skill/basic-attack controls remain available. The desktop profile preference does not disable touch input.

## Implementation structure and data flow

- `src/world/input/ControlSettings.ts` defines the desktop profile, click-to-attack preference, the optional debug-monitor visibility preference, defaults and safe local-storage loading under `echo-realms-controls`.
- `src/world/combat/SkillSlots.ts` is the five-slot source of truth. It stores separate key maps and labels for each desktop profile; the React HUD reads the active profile to show the corresponding label. `src/world/combat/SkillDefinitions.ts` classifies each equipped skill's targeting, action mode, per-profile aim input and movement/recovery policy so the HUD and runtime use the same rules.
- `src/ui/App.tsx` owns the Settings panel, profile selection, graphics controls, display actions, debug-monitor visibility and persistence. The **Show debug monitor** toggle is in Settings > Controls, defaults on, and works independently of Developer/Playing Mode. Changing only this UI preference does not clear held inputs or cancel an active skill aim. React polls the active scene for diagnostic snapshots while the realm is running.
- `src/world/GameScene.ts` owns runtime input. It receives the control preferences at construction and through `setControlSettings`, clears stale held input when settings change, routes skill keys and basic-attack input, and processes mouse clicks. The renderer canvas is keyboard-focusable: entering Playing Mode focuses it, and clicking the game canvas restores focus. While that canvas owns focus in Playing Mode, a capture-phase key handler prevents cancelable browser/page defaults without stopping game key handlers; Escape and Tab remain available, as do common browser/OS close and quit shortcuts. Canvas context-menu, drag-start and text-selection defaults are also suppressed. This is page-level protection only: browser chrome and operating-system shortcuts that never reach the page remain outside the game's control. It also exposes `getInputDebugState()` for the optional monitor: recent keyboard and raw pointer events with ages/coordinates, held mouse-steer state and vector magnitude, whether the scene is still tracking the mouse-steer pointer, held keys, joystick magnitude, move-target presence, Cleave aim/lock state, measured player displacement speed and the most recent movement-reset reason.
- The GameScene canvas pointer handler raycasts against registered combat targets. If click-to-attack is enabled and a target is hit, it selects the target, plans an approach point around the target's attack-range perimeter, and starts the attack when the knight arrives. Holding the target click repeats basic attacks; releasing stops the repeat input. Otherwise, a held ground click stores the pointer position and re-raycasts it against the ground plane every frame. GameScene derives a fresh player-to-cursor direction each frame, so pointer movement immediately changes the knight's steering direction rather than leaving the knight committed to the initial click.
- `GameScene.updatePlayerMovement` combines the sampled mouse-steer direction with the existing keyboard/joystick movement vector and resolves every movement step through `CollisionWorld.move`. Target approach follows tile-graph waypoints and ends at the configured attack range; the knight then faces the selected target. WASD is the normal movement scheme in Keyboard Only mode. Mouse & Keyboard also accepts WASD during Cleave aim and its committed phase so the player can reposition independently of the mouse aim pointer. Virtual joystick movement remains supported for touch devices regardless of the selected desktop profile.
- The Developer section contains the existing free player-stat overrides and a Developer Mode toggle; stat editing remains gated by GameScene and is not available while Playing Mode is active. Rendering diagnostics are no longer restricted to Developer Mode: when enabled, the overlay shows FPS, draw calls, triangles, visible tile/floor/decoration counts, asset status and live input/movement state in either mode.

The existing `GraphicsSettings` model remains owned by GameScene. React persists the settings under `echo-realms-graphics` and applies them through `applyGraphicsSettings`.
- Display actions include browser fullscreen request/exit and resetting the orthographic camera zoom.

## Why the profiles are separate

The profiles avoid overloaded keys. In Mouse & Keyboard mode, W is a skill key and must not simultaneously move the character. In Keyboard Only mode, WASD is reserved for movement and the I/O/J/K/L cluster is reserved for skills. Space is the consistent keyboard basic-attack fallback in both profiles; this also prevents J from colliding with the Keyboard Only skill map.

The five slot bindings are centralized so the HUD and input router cannot silently drift apart. When real abilities are added, preserve the slot index as the stable identity and keep cooldown timing separate from animation playback.

## Graphics settings currently exposed

The Graphics tab exposes render scale, antialiasing, dynamic shadows, shadow-map resolution, shadow filtering, tone mapping, exposure, distance fog and render distance. Display exposes fullscreen and camera zoom reset. Graphics settings continue to use the existing renderer application path.

Developer stat overrides remain test-only character controls and do not persist as player progression. They are grouped here so all configuration and testing controls have one menu entry point.

The `GraphicsSettings` type also contains a legacy `textureFiltering` value; the inspected scene does not currently apply that value to loaded textures, so it is not presented as a working user-facing option.

## Current limitations and future work

- The debug monitor is observational, not an input recorder or profiler. It samples current state every 100 ms and retains only the latest keyboard event, latest raw pointer event and latest movement-reset explanation; it does not persist logs or capture browser-level events that never reach the page.
- Gameplay browser-default suppression only applies while the game canvas owns keyboard focus in Playing Mode. Clicking a settings or character control transfers focus to that control, preserving normal form/button keyboard operation; click the world again to return keyboard focus to gameplay. Escape and Tab are intentionally not suppressed. Browser/OS close and quit shortcuts remain available. Browser-reserved commands that are intercepted before a page event is delivered cannot be reliably blocked by a web game.
- Touch directional skill aiming uses the initial HUD pointer-down coordinate as a local `(0, 0)` origin. Thumb displacement is projected through the camera's screen basis onto the ground plane; the absolute HUD/button position is never used as the aim point. Mouse & Keyboard aim continues to use the world point under the mouse. These coordinate modes are selected by the skill's input policy in `SkillDefinitions.ts`.
- Mouse & Keyboard skill aim temporarily shares the pointer with held left-click steering. Skill activation preserves `mouseMoveHeld` and the captured `mousePointerId`; `canvasPointerMove` updates both aim and steering coordinates while aim is active. `updateHeldMouseMovement` pauses steering while the aim/committed skill lock owns the character but does not synthesize a mouse release. Once the relevant lock ends, held steering resumes from the latest cursor position. Only a real pointer-up/cancel or an explicit input reset releases it. The same preservation applies to directional-skill auto-target activation. The debug monitor shows raw pointer events separately from retained held state and measured player speed.

- Held mouse steering samples the cursor's ground-plane direction every frame and moves continuously while the button remains down; it is directional steering rather than a one-shot world destination. Collision resolution still prevents movement through walls and solid props, but the steering input does not autonomously route around obstacles. Target approach separately evaluates candidate points around the target's attack-range perimeter and chooses the shortest collision-safe route through the generated tile graph. The graph is cardinal and tuned to the generated regular tile grid; it is not a general navmesh. Moving obstacles, weighted terrain and dynamic route replanning remain future work.
- Mouse target detection currently covers the training dummy because it is the only combat target in the prototype. Expand target resolution when the real enemy framework is introduced.
- Cleave and Whirlwind are the only currently defined and playable abilities. The shared classification model supports attack, movement, buff and persistent-effect categories plus directional-area, self-centered-area, single-target, ground-targeted and self targeting styles. Additional skill definitions still need concrete animation/execution handlers, unlock/equip flow, resource costs and slot reassignment.
- Browser fullscreen is subject to browser support and permission.
- Real-device testing is still required for touch layouts, pointer cancellation, mobile joystick behavior and desktop mouse targeting.

## Verification checklist

- [ ] Switch between both desktop profiles and verify the HUD labels update.
- [ ] In Keyboard Only, verify WASD movement, I/O/J/K/L slot routing and Space basic attack; mouse clicks must not move or attack.
- [ ] With the debug monitor enabled, verify it remains visible in both Developer and Playing Mode and can be hidden/shown from Settings > Controls.
- [ ] In Playing Mode, verify the game canvas receives focus on entry and after clicking the world; confirm cancelable browser/page shortcuts and native canvas context-menu/drag/selection actions are suppressed while Escape, Tab and close/quit shortcuts remain available.
- [ ] In Mouse & Keyboard, verify held left-click ground steering follows cursor movement in real time and Q/W/E/R/T slot routing still works.
- [ ] While holding left-click to move, press Q and observe raw pointer event age, mouse-steer held/vector state, movement-reset reason and measured player speed; confirm whether pointer events continue after mouse steering is cleared.
- [ ] Move the cursor around corridor corners while holding left-click and verify the knight steers in the updated direction and collision prevents crossing walls; release and verify movement stops.
- [ ] With click-to-attack enabled, click the training dummy from outside range and verify the knight routes to the attack-range perimeter, faces it and attacks on arrival. Hold to repeat attacks, then release to stop further repeats.
- [ ] With click-to-attack disabled, verify clicking the training dummy is treated as ground-directed movement and does not select/attack it.
- [ ] Verify Space and the on-screen basic-attack button work in both desktop profiles.
- [ ] Reload and verify control and graphics preferences persist.
- [ ] Verify graphics controls update the scene and fullscreen/zoom display actions work.
- [ ] Verify mobile joystick, pinch zoom, skill buttons and attack hold still work after desktop profile changes.
- [ ] For each touch-aimed skill, press at different points within its HUD button and verify that point behaves as local `(0, 0)`: short drags in all screen directions should aim correctly without moving the thumb to the screen center. Confirm camera projection and left-thumb joystick remain independent.
