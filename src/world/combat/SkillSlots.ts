/**
 * Five active-skill slots with separate keyboard maps for the two desktop
 * control profiles. Mobile activation remains button-driven.
 */
export const SKILL_SLOT_BINDINGS = [
  { index: 0, id: 'skill-slot-1', keyboardOnlyKey: 'i', keyboardOnlyLabel: 'I', mouseKeyboardKey: 'q', mouseKeyboardLabel: 'Q', skillId: 'cleave', name: 'Cleave', icon: '⚔' },
  { index: 1, id: 'skill-slot-2', keyboardOnlyKey: 'o', keyboardOnlyLabel: 'O', mouseKeyboardKey: 'w', mouseKeyboardLabel: 'W', skillId: 'whirlwind', name: 'Whirlwind', icon: '🌀' },
  { index: 2, id: 'skill-slot-3', keyboardOnlyKey: 'j', keyboardOnlyLabel: 'J', mouseKeyboardKey: 'e', mouseKeyboardLabel: 'E', skillId: null, name: null, icon: null },
  { index: 3, id: 'skill-slot-4', keyboardOnlyKey: 'k', keyboardOnlyLabel: 'K', mouseKeyboardKey: 'r', mouseKeyboardLabel: 'R', skillId: null, name: null, icon: null },
  { index: 4, id: 'skill-slot-5', keyboardOnlyKey: 'l', keyboardOnlyLabel: 'L', mouseKeyboardKey: 't', mouseKeyboardLabel: 'T', skillId: null, name: null, icon: null }
] as const;

export type SkillSlotIndex = typeof SKILL_SLOT_BINDINGS[number]['index'];
