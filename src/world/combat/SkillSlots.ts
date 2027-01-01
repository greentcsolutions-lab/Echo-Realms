/**
 * Keyboard bindings and stable indices for the four active-skill HUD slots.
 *
 * W is intentionally not assigned: WASD remains the desktop movement scheme.
 * The slots are empty in this HUD-foundation stage and will be populated when
 * individual active abilities are implemented.
 */
export const SKILL_SLOT_BINDINGS = [
  { index: 0, key: 'q', label: 'Q' },
  { index: 1, key: 'e', label: 'E' },
  { index: 2, key: 'r', label: 'R' },
  { index: 3, key: 'f', label: 'F' }
] as const;

export type SkillSlotIndex = typeof SKILL_SLOT_BINDINGS[number]['index'];
