# Camera, input and mobile controls

## Camera contract

`GameScene` uses a Three.js orthographic camera with a fixed isometric offset. In normal Playing Mode the camera target follows the player. The camera is not orbit-controlled by the player. Camera shake is a short-lived combat feedback effect, not a camera movement mode.

Developer Mode is an inspection mode: player movement is disabled and WASD pans the camera target along the camera's screen-right/screen-up axes. This distinction matters when testing movement: developer WASD moves the view, while Playing Mode WASD moves the character.

## Zoom

Zoom changes the orthographic frustum, not the camera's viewing angle. Current zoom is clamped to 0.6–3.5, with reset at 1.0. Desktop wheel input and on-screen +/- / reset controls call the same GameScene zoom API.

The current GameScene source contains two-touch pinch state (`pinchStartDistance`, `pinchStartZoom`) and touch-control binding. Verify pinch behavior on a real mobile device after changes; source presence alone is not a device acceptance test.

## Input mapping

- Desktop movement: WASD in Playing Mode.
- Mobile movement: pointer-captured virtual joystick; normalized stick values feed the same movement vector as keyboard input.
- Basic attack: held desktop/mobile attack input; mobile uses a dedicated attack button in Playing Mode.
- Character panel: C key or UI button.
- Developer/Playing Mode: backtick on desktop and a mobile mode toggle.
- Fullscreen: UI button requests browser fullscreen; support and permission are browser-dependent.

## Mobile layout

The React UI renders a mobile joystick and zoom controls in Developer Mode, and a joystick plus attack button in Playing Mode. The HUD and character/graphics panels are responsive UI elements.

Mobile browser chrome cannot be forcibly hidden by ordinary page code. Fullscreen can be requested by user action where the browser supports it; the browser decides whether to honor the request. Keep touch controls reachable and avoid relying on hover-only interactions.

## Verification checklist

- [ ] Test pinch zoom on iOS Safari and Android Chrome.
- [ ] Test joystick pointer capture, cancel and finger-lift reset.
- [ ] Test attack hold/release and interruption.
- [ ] Test portrait and landscape layouts, including the mode toggle and HUD.
- [ ] Test fullscreen request/exit behavior on supported browsers.
- [ ] Confirm zoom min/max and UI controls remain reachable at small viewports.
- [ ] Verify that playing-mode camera follow remains locked to the player after resize and zoom.
