export type AttributeName = 'power' | 'toughness' | 'agility';

export type ItemStatBonuses = {
  maxHealth: number;
  armor: number;
  hpRegen: number;
  /** Fractional increase to basic-attack speed; 0.20 means +20%. */
  attackSpeed: number;
  /** Fractional reduction to active-skill cooldowns; 0.15 means 15% CDR. */
  cooldownReduction: number;
  moveSpeed: number;
};

export type CharacterStatsSnapshot = {
  level: number;
  experience: number;
  experienceToNextLevel: number;
  experienceProgress: number;
  attributes: Record<AttributeName, number>;
  unspentAttributePoints: number;
  currentHealth: number;
  maxHealth: number;
  armor: number;
  physicalDamageMultiplier: number;
  /** Final basic-attack speed multiplier. 1.0 = normal, 1.2 = 20% faster. */
  attackSpeedMultiplier: number;
  evadeChance: number;
  hpRegen: number;
  /** Active-skill cooldown reduction as a fraction from 0 to 0.75. */
  cooldownReduction: number;
  moveSpeedMultiplier: number;
};

const STARTING_ATTRIBUTES: Record<AttributeName, number> = {
  power: 10,
  toughness: 10,
  agility: 10
};

const EMPTY_ITEM_BONUSES: ItemStatBonuses = {
  maxHealth: 0,
  armor: 0,
  hpRegen: 0,
  attackSpeed: 0,
  cooldownReduction: 0,
  moveSpeed: 0
};

/** Shared stat/progression model for every combat-capable character. */
export class CharacterStats {
  private level = 1;
  private experience = 0;
  private unspentAttributePoints = 0;
  private attributes: Record<AttributeName, number> = { ...STARTING_ATTRIBUTES };
  private itemBonuses: ItemStatBonuses = { ...EMPTY_ITEM_BONUSES };
  private currentHealth = 0;

  constructor(
    attributes: Partial<Record<AttributeName, number>> = {},
    readonly infiniteHealth = false
  ) {
    this.attributes = { ...STARTING_ATTRIBUTES, ...attributes };
    this.currentHealth = this.calculateMaxHealth();
  }

  /** XP required to advance from the supplied level; level 100 is the cap. */
  static experienceRequired(level: number) {
    if (level >= 100) return 0;
    const rank = Math.max(0, level - 1);
    return Math.floor(100 + rank * 35 + rank * rank * 7);
  }

  private calculateMaxHealth() {
    return this.infiniteHealth ? Number.POSITIVE_INFINITY : 100 + this.attributes.toughness * 10 + this.itemBonuses.maxHealth;
  }

  getSnapshot(): CharacterStatsSnapshot {
    const maxHealth = this.calculateMaxHealth();
    const experienceToNextLevel = CharacterStats.experienceRequired(this.level);
    return {
      level: this.level,
      experience: this.experience,
      experienceToNextLevel,
      experienceProgress: experienceToNextLevel > 0 ? this.experience / experienceToNextLevel : 1,
      attributes: { ...this.attributes },
      unspentAttributePoints: this.unspentAttributePoints,
      currentHealth: Math.min(this.currentHealth, maxHealth),
      maxHealth,
      armor: this.attributes.toughness + this.itemBonuses.armor,
      physicalDamageMultiplier: Math.max(0.1, 1 + (this.attributes.power - 10) * 0.02),
      attackSpeedMultiplier: Math.max(0.25, 1 + (this.attributes.agility - 10) * 0.01 + this.itemBonuses.attackSpeed),
      evadeChance: Math.min(0.35, this.attributes.agility * 0.0025),
      hpRegen: this.itemBonuses.hpRegen,
      cooldownReduction: Math.min(0.75, Math.max(0, this.itemBonuses.cooldownReduction)),
      moveSpeedMultiplier: Math.max(0.25, 1 + this.itemBonuses.moveSpeed)
    };
  }

  /** Award XP and automatically process every level crossed, up to level 100. */
  awardExperience(amount: number) {
    if (!Number.isFinite(amount) || amount <= 0 || this.level >= 100) return 0;
    let remaining = Math.floor(amount);
    let levelsGained = 0;
    while (remaining > 0 && this.level < 100) {
      const required = CharacterStats.experienceRequired(this.level);
      const needed = required - this.experience;
      if (remaining < needed) {
        this.experience += remaining;
        remaining = 0;
      } else {
        remaining -= needed;
        this.level += 1;
        this.experience = 0;
        this.unspentAttributePoints += 3;
        levelsGained += 1;
      }
    }
    if (this.level >= 100) this.experience = 0;
    return levelsGained;
  }

  /** Apply incoming damage and return the amount actually dealt. */
  takeDamage(amount: number) {
    if (!Number.isFinite(amount) || amount <= 0 || this.infiniteHealth) return 0;
    const dealt = Math.min(this.currentHealth, Math.max(0, Math.floor(amount)));
    this.currentHealth = Math.max(0, this.currentHealth - dealt);
    return dealt;
  }

  /** Restore a training target after its health is depleted. */
  restoreFullHealth() {
    this.currentHealth = this.calculateMaxHealth();
  }

  /** Spend one earned point on one of the three core attributes. */
  allocateAttribute(attribute: AttributeName) {
    if (this.unspentAttributePoints <= 0) return false;
    const oldMaxHealth = this.calculateMaxHealth();
    this.attributes[attribute] += 1;
    this.unspentAttributePoints -= 1;
    const newMaxHealth = this.calculateMaxHealth();
    if (newMaxHealth > oldMaxHealth) this.currentHealth += newMaxHealth - oldMaxHealth;
    return true;
  }

  /**
   * Developer-only override entry point, called through GameScene's mode gate.
   * Attributes are absolute values; equipment-style bonuses replace the current
   * bonus set so test values never accumulate across edits.
   */
  setDeveloperOverrides(
    attributes: Partial<Record<AttributeName, number>>,
    bonuses: Partial<ItemStatBonuses>
  ) {
    const oldMaxHealth = this.calculateMaxHealth();
    for (const attribute of Object.keys(STARTING_ATTRIBUTES) as AttributeName[]) {
      const value = attributes[attribute];
      if (value !== undefined && Number.isFinite(value)) {
        this.attributes[attribute] = Math.max(1, Math.min(999, Math.round(value)));
      }
    }
    this.itemBonuses = {
      maxHealth: Math.max(0, finiteOrZero(bonuses.maxHealth)),
      armor: Math.max(0, finiteOrZero(bonuses.armor)),
      hpRegen: Math.max(0, finiteOrZero(bonuses.hpRegen)),
      attackSpeed: finiteOrZero(bonuses.attackSpeed),
      cooldownReduction: Math.max(0, Math.min(0.75, finiteOrZero(bonuses.cooldownReduction))),
      moveSpeed: finiteOrZero(bonuses.moveSpeed)
    };
    const newMaxHealth = this.calculateMaxHealth();
    this.currentHealth = Math.min(newMaxHealth, this.currentHealth + Math.max(0, newMaxHealth - oldMaxHealth));
  }

  /** Equipment is the only source of these secondary/survival bonuses. */
  setItemBonuses(bonuses: Partial<ItemStatBonuses>) {
    const oldMaxHealth = this.calculateMaxHealth();
    this.itemBonuses = { ...this.itemBonuses, ...bonuses };
    const newMaxHealth = this.calculateMaxHealth();
    this.currentHealth = Math.min(newMaxHealth, this.currentHealth + Math.max(0, newMaxHealth - oldMaxHealth));
  }
}

function finiteOrZero(value: number | undefined) {
  return value !== undefined && Number.isFinite(value) ? value : 0;
}
