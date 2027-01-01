# Combat stats: Attack Speed and Cooldown Reduction

This document defines the player-facing and code-level rules for the two timing stats in Echo Realms. They are intentionally separate and must not be applied to the same action.

## Basic attacks: Attack Speed

**Attack Speed controls both basic-attack animation playback and the interval between basic attacks.**

- 1.0x Attack Speed = 1.0x animation playback and the normal attack interval.
- 1.2x Attack Speed = 1.2x animation playback and an interval that is 1 / 1.2 (about 83.3%) of normal.
- 1.5x Attack Speed = 1.5x animation playback and an interval that is 1 / 1.5 (about 66.7%) of normal.
- 2.0x Attack Speed = 2.0x animation playback and half the normal interval.

Formula:

`effectiveAttackInterval = baseAttackAnimationDuration / attackSpeedMultiplier`

`animationPlaybackSpeed = attackSpeedMultiplier`

The basic attack's cooldown/next-attack gate is derived from the same effective animation duration. It is not reduced by Cooldown Reduction.

### Sources of Attack Speed

- Agility contributes 1% Attack Speed per point above the starting value of 10.
- Equipment can add a fractional Attack Speed bonus. For example, `attackSpeed: 0.20` grants +20%.
- The final multiplier is the baseline 1.0 plus the Agility contribution and additive equipment bonuses, with a minimum of 0.25x.

Example: a character with 10 Agility and a sword granting +20% Attack Speed has a 1.2x Attack Speed multiplier. The attack animation plays at 1.2x and the next attack becomes available after 83.3% of the base interval.

## Active skills: Cooldown Reduction (CDR)

**Cooldown Reduction shortens active-skill cooldown timers. It does not speed up skill animations.**

CDR is stored as a fraction in code and displayed to players as a percentage:

- 0% CDR = 100% of the base cooldown remains.
- 15% CDR = 85% of the base cooldown remains.
- 25% CDR = 75% of the base cooldown remains.
- 50% CDR = 50% of the base cooldown remains.

Formula:

`effectiveSkillCooldown = baseSkillCooldown * skillCooldownScale * (1 - cooldownReduction)`

CDR is currently capped at 75%. Per-skill cooldown scales allow individual abilities to have different tuning without changing their source animation.

A skill's animation playback is independent of its cooldown unless that skill explicitly implements a separate animation-speed rule.

## Itemization rules

- Weapons, especially swords, may roll **increased Attack Speed** (for example, +20%).
- Armor and accessories may roll **Cooldown Reduction**.
- Items may grant both stats, but each stat affects only its designated action category.
- Basic attacks read Attack Speed and ignore CDR.
- Active skills read CDR and ignore Attack Speed unless a future skill explicitly opts into it.
- UI should show both as readable percentages: `+20% Attack Speed`, `15% Cooldown Reduction`.

## Code ownership

- `CharacterStats.attackSpeedMultiplier` is the final multiplier used by basic attacks.
- `CharacterStats.cooldownReduction` is the fractional CDR used by active skills.
- `ItemStatBonuses.attackSpeed` and `ItemStatBonuses.cooldownReduction` are equipment inputs expressed as fractions (0.20 = +20%, 0.15 = 15% CDR).
- `PlayerCharacter.attack()` applies Attack Speed to both the attack animation and basic-attack interval.
- `PlayerCharacter.startSkillCooldown()` starts a skill timer using CDR.
- `SkillCooldowns` tracks active-skill timers and per-skill cooldown scales; it is not the basic-attack timer.

When inventory/equipment is implemented, route item affixes through `CharacterStats.setItemBonuses()`. Do not add a second independent basic-attack cooldown modifier.
