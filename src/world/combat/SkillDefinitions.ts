/** Shared skill classification and input/action policy used by HUD, scene and player runtime. */
export type SkillCategory = 'attack' | 'movement' | 'buff' | 'persistent-effect';
export type SkillTargeting = 'directional-area' | 'self-centered-area' | 'single-target' | 'ground-targeted' | 'self';
export type SkillActionMode = 'exclusive' | 'background';
export type SkillAimInput = 'relative-drag' | 'world-pointer' | 'auto-target' | 'none';
export type SkillDefinition = {
  id: string; name: string; category: SkillCategory; targeting: SkillTargeting; actionMode: SkillActionMode;
  aim: { touch: SkillAimInput; mouseKeyboard: SkillAimInput; keyboardOnly: SkillAimInput };
  movement: { allowInputWhileAiming: boolean; allowInputDuringCommit: boolean; allowMovementDuringCommit: boolean; allowMovementAfterImpact: boolean; cancelRecoveryOnMovement: boolean; cancelRecoveryOnBasicAttack: boolean };
  cooldownSeconds: number; impactFraction: number; damageMultiplier: number; range: number; halfAngleDegrees?: number;
};
export const SKILL_DEFINITIONS = {
  cleave: {
    id: 'cleave', name: 'Cleave', category: 'attack', targeting: 'directional-area', actionMode: 'exclusive',
    aim: { touch: 'relative-drag', mouseKeyboard: 'world-pointer', keyboardOnly: 'auto-target' },
    movement: { allowInputWhileAiming: true, allowInputDuringCommit: true, allowMovementDuringCommit: false, allowMovementAfterImpact: true, cancelRecoveryOnMovement: true, cancelRecoveryOnBasicAttack: true },
    cooldownSeconds: 5, impactFraction: 0.20, damageMultiplier: 1.5, range: 3.0, halfAngleDegrees: 78
  },
  whirlwind: {
    id: 'whirlwind', name: 'Whirlwind', category: 'attack', targeting: 'self-centered-area', actionMode: 'exclusive',
    aim: { touch: 'none', mouseKeyboard: 'none', keyboardOnly: 'none' },
    movement: { allowInputWhileAiming: false, allowInputDuringCommit: false, allowMovementDuringCommit: true, allowMovementAfterImpact: true, cancelRecoveryOnMovement: false, cancelRecoveryOnBasicAttack: true },
    cooldownSeconds: 4, impactFraction: 0.48, damageMultiplier: 1.0, range: 3.2
  }
} as const satisfies Record<string, SkillDefinition>;
export type SkillId = keyof typeof SKILL_DEFINITIONS;
export function getSkillDefinition(skillId: string | null | undefined): SkillDefinition | null {
  if (!skillId || !Object.prototype.hasOwnProperty.call(SKILL_DEFINITIONS, skillId)) return null;
  return SKILL_DEFINITIONS[skillId as SkillId];
}