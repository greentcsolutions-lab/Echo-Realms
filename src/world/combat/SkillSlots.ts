/**
 * Four active-skill HUD slots and their desktop bindings.
 * W is intentionally not assigned: WASD remains the desktop movement scheme.
 * A null skillId marks a reserved but currently unequipped slot.
 */
export const SKILL_SLOT_BINDINGS = [
  { index: 0, id: 'skill-slot-1', key: 'q', label: 'Q', skillId: 'cleave', name: 'Cleave', icon: '⚔' },
  { index: 1, id: 'skill-slot-2', key: 'e', label: 'E', skillId: null, name: null, icon: null },
  { index: 2, id: 'skill-slot-3', key: 'r', label: 'R', skillId: null, name: null, icon: null },
  { index: 3, id: 'skill-slot-4', key: 'f', label: 'F', skillId: null, name: null, icon: null }
] as const;

export type SkillSlotIndex = typeof SKILL_SLOT_BINDINGS[number]['index'];
