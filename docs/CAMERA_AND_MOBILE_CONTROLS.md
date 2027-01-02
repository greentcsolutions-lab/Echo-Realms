# Camera, input and mobile controls

## Camera contract

`GameScene` uses a Three.js orthographic camera with a fixed isometric offset. In normal Playing Mode the camera target follows the player. The camera is not orbit-controlled by the player. Camera shake is a short-lived combat feedback effect, not a camera movement mode.

Developer Mode is an inspection mode: player movement is disabled and WASD pans the camera target along the camera's screen-right/screen-up axes. This distinction matters when testing movement: developer WASD moves the view, while Playing Mode WASD moves the character.

## Zoom

Zoom changes the orthographic frustum, not the camera's viewing angle. Current zoom is clamped to 0.6–3.5, with reset at 1.0. Desktop wheel input and on-screen +/- / reset controls call the same GameScene zoom API.

The current GameScene source contains two-touch pinch state (`pinchStartDistance`, `pinchStartZoom`) and touch-control binding. Verify pinch behavior on a real mobile device after changes; source presence alone is not a device acceptance test.

## Input mapping

Desktop input is selected in the unified Settings panel. The preference is stored locally on the device.

**Mouse & Keyboard**
- Left-click walkable ground: move toward the clicked ground position. If a wall blocks the straight route, GameScene searches the generated walkable tile graph and follows collision-checked waypoints around the corner.
- Hold left-click on a combat target: repeat basic attacks when the independent **Left-click to attack** setting is enabled.
- Q/W/E/R/T: active skill slots 1–5. In Mouse & Keyboard, hold Q to aim Cleave with the mouse and release Q to commit.
- Space: basic-attack fallback.
- When click-to-attack is disabled, clicking a target requests movement instead of attacking.

**Keyboard Only**
- WASD: screen-relative player movement.
- I/O/J/K/L: active skill slots 1–5. I activates Cleave immediately toward the nearest valid target; no directional aiming phase is shown.
- Space: basic attack.
- Mouse clicks on the game world do not move or attack.

**Shared / developer input**
- Mobile movement: pointer-captured virtual joystick; normalized stick values feed the same movement vector as keyboard input.
- Cleave: hold its HUD button with the right thumb; the initial press is the local `(0, 0)` origin, and dragging away from it sets aim direction (there is no direction arrow). Pointer capture keeps aiming active outside the button. Release to commit; the left-thumb joystick remains independent.
- Character panel: C key or UI button.
- Developer/Playing Mode: backtick on desktop and a mobile mode toggle. Developer Mode keeps WASD camera inspection controls.
- Fullscreen and reset camera zoom: available from Settings > Display.

`src/world/combat/SkillSlots.ts` owns slot indices and desktop key maps. `src/world/combat/SkillDefinitions.ts` supplies the skill category, targeting, action mode, per-device aim input and movement/recovery rules. `GameScene` runs the shared aim controller: touch-relative vectors are projected through the camera basis, while desktop mouse aim raycasts the pointer against registered walkable surfaces via `GroundSurfaceSystem`.

## Playing Mode browser input focus

The game canvas is keyboard-focusable and receives focus when Playing Mode begins or when the player clicks the world. While the canvas owns focus, GameScene suppresses cancelable browser/page keyboard defaults in the capture phase without stopping game key handlers. This prevents page-level actions such as reload, history navigation, browser search, printing and browser UI shortcuts when the game has keyboard focus. Escape and ordinary Tab/Shift+Tab navigation remain available, as do common browser/OS close and quit shortcuts. The canvas also suppresses native context menus, drag-start and text-selection actions. Clicking a settings or character control transfers focus to that UI, so normal keyboard operation in those controls is retained; click the world again to return focus to gameplay.

This is not kiosk mode: browser chrome and operating-system shortcuts handled before a page event is delivered cannot be reliably blocked by a web application. The player can still close the tab/window or quit the browser, and fullscreen remains browser-controlled.

## Mobile layout

The React UI renders a mobile joystick and zoom controls in Developer Mode. In Playing Mode, the joystick remains at bottom-left and the combat HUD's five circular skill placeholders plus enlarged basic-attack button sit at bottom-right. Desktop shows the active profile's five key labels beneath skill slots; touch-first layouts hide these labels. Pointer hold on the basic-attack HUD button uses the same held-attack input path on desktop and mobile. The attack button suppresses browser text selection and touch callouts while pressed so a sustained touch remains a game input rather than invoking the browser's text-selection UI.

Mobile browser chrome cannot be forcibly hidden by ordinary page code. Fullscreen can be requested by user action where the browser supports it; the browser decides whether to honor the request. Keep touch controls reachable and avoid relying on hover-only interactions.

## Verification checklist

- [ ] Test pinch zoom on iOS Safari and Android Chrome.
- [ ] Test joystick pointer capture, cancel and finger-lift reset.
- [ ] Test Space and basic-attack HUD pointer hold/release on desktop and touch, including pointer cancellation; confirm a long mobile hold does not open text-selection or touch-callout UI.
- [ ] Test Cleave hold/aim/release with the right thumb on mobile and Q + mouse on Mouse & Keyboard; verify the translucent white sector renders above the floor, matches the damage arc and release locks facing throughout the animation. On mobile, press different points on the skill button and verify each press becomes local `(0, 0)`, with aim determined only by drag displacement and no need to drag toward screen center.
- [ ] Verify Keyboard Only I immediately faces the nearest valid target, falls back to current facing with no target, and never shows the directional indicator.
- [ ] Test mouse ground click-to-move on direct routes and around multiple corridor corners; confirm walls and solid props remain blocking.
- [ ] Test both states of the click-to-attack setting, including hold/release.
- [ ] Verify Q/W/E/R/T in Mouse & Keyboard and I/O/J/K/L in Keyboard Only route to the matching empty slots.
- [ ] Verify WASD moves only in Keyboard Only mode and remains camera inspection input in Developer Mode.
- [ ] In Playing Mode, verify the canvas takes focus on entry and world click; page-level browser shortcuts and native canvas context-menu/drag/selection actions are suppressed while Escape, Tab navigation and browser/OS close shortcuts remain available. Confirm settings controls still accept keyboard focus and input.
- [ ] Test portrait and landscape layouts, including the mode toggle and HUD.
- [ ] Test fullscreen request/exit behavior on supported browsers.
- [ ] Confirm zoom min/max and UI controls remain reachable at small viewports.
- [ ] Verify that playing-mode camera follow remains locked to the player after resize and zoom.
