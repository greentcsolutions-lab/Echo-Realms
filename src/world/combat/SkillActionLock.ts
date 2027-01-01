/**
 * Coordinates mutually exclusive character actions without conflating every
 * skill with an animation lock. Exclusive skills (attacks/dashes) own the
 * character action until completion. Background skills (buffs and persistent
 * AoE/DoT effects) may coexist with an exclusive action and with each other.
 */
export type SkillActionMode = 'exclusive' | 'background';

export class SkillActionLock {
  private exclusiveSkillId: string | null = null;

  get isExclusiveActive() {
    return this.exclusiveSkillId !== null;
  }

  canStart(mode: SkillActionMode) {
    return mode === 'background' || this.exclusiveSkillId === null;
  }

  acquire(skillId: string, mode: SkillActionMode) {
    if (!skillId || !this.canStart(mode)) return false;
    if (mode === 'exclusive') this.exclusiveSkillId = skillId;
    return true;
  }

  release(skillId: string) {
    if (this.exclusiveSkillId !== skillId) return false;
    this.exclusiveSkillId = null;
    return true;
  }

  reset() {
    this.exclusiveSkillId = null;
  }
}
