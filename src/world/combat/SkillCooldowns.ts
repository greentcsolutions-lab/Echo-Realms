/**
 * Reusable cooldown tracking for active skills.
 * Base durations may come from animation clips; modifiers are applied at cast time.
 */
export class SkillCooldowns {
  private readonly remaining = new Map<string, number>();
  private readonly durations = new Map<string, number>();
  private readonly cooldownScales = new Map<string, number>();

  /** Tune an individual skill's cooldown without changing its source animation. */
  setCooldownScale(skillId: string, scale: number) {
    if (!skillId || !Number.isFinite(scale) || scale <= 0) return;
    this.cooldownScales.set(skillId, scale);
  }

  start(skillId: string, baseDurationSeconds: number, speedMultiplier = 1, cooldownReduction = 0, minimumDurationSeconds = 0.05) {
    if (!skillId || !Number.isFinite(baseDurationSeconds) || baseDurationSeconds <= 0) return 0;
    const speed = Math.max(0.05, Number.isFinite(speedMultiplier) ? speedMultiplier : 1);
    const reduction = THREEClamp(cooldownReduction, 0, 0.75);
    const scale = this.cooldownScales.get(skillId) ?? 1;
    const minimumDuration = Math.max(0.05, Number.isFinite(minimumDurationSeconds) ? minimumDurationSeconds : 0.05);
    const duration = Math.max(minimumDuration, (baseDurationSeconds / speed) * scale * (1 - reduction));
    this.remaining.set(skillId, duration);
    this.durations.set(skillId, duration);
    return duration;
  }

  update(deltaSeconds: number) {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
    for (const [skillId, remaining] of this.remaining) {
      const next = Math.max(0, remaining - deltaSeconds);
      if (next === 0) this.remaining.delete(skillId);
      else this.remaining.set(skillId, next);
    }
  }

  isReady(skillId: string) {
    return (this.remaining.get(skillId) ?? 0) <= 0;
  }

  getRemaining(skillId: string) {
    return this.remaining.get(skillId) ?? 0;
  }

  getDuration(skillId: string) {
    return this.durations.get(skillId) ?? 0;
  }
}

function THREEClamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : 0));
}
