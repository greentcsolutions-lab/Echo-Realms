/**
 * Player-facing input preferences.
 *
 * Desktop control profiles are mutually exclusive. Mobile input remains
 * touch-first and continues to use the virtual joystick and on-screen buttons.
 */
export type DesktopControlProfile = 'keyboard-only' | 'mouse-keyboard';

export type ControlSettings = {
  desktopProfile: DesktopControlProfile;
  clickToAttack: boolean;
  showDebugMonitor: boolean;
};

export const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  desktopProfile: 'mouse-keyboard',
  clickToAttack: true,
  showDebugMonitor: true
};

export const CONTROL_SETTINGS_STORAGE_KEY = 'echo-realms-controls';

export function loadControlSettings(): ControlSettings {
  try {
    const saved = window.localStorage.getItem(CONTROL_SETTINGS_STORAGE_KEY);
    if (!saved) return { ...DEFAULT_CONTROL_SETTINGS };
    const parsed = JSON.parse(saved) as Partial<ControlSettings>;
    return {
      desktopProfile: parsed.desktopProfile === 'keyboard-only' ? 'keyboard-only' : 'mouse-keyboard',
      clickToAttack: typeof parsed.clickToAttack === 'boolean'
        ? parsed.clickToAttack
        : DEFAULT_CONTROL_SETTINGS.clickToAttack,
      showDebugMonitor: typeof parsed.showDebugMonitor === 'boolean'
        ? parsed.showDebugMonitor
        : DEFAULT_CONTROL_SETTINGS.showDebugMonitor
    };
  } catch {
    return { ...DEFAULT_CONTROL_SETTINGS };
  }
}
