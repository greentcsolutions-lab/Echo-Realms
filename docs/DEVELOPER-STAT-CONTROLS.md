# Developer player-stat controls

The unified Settings panel includes a Developer tab with a developer-only section for freely changing player stats during testing.

## Access

1. Enter a realm.
2. Switch to **Developer Mode** using the mode toggle (or the backtick key on desktop).
3. Open **Settings**.
4. Select the **Developer** tab and use **Developer Stat Overrides**.

The Developer tab is always available. When Playing Mode is active it offers a Developer Mode entry action; stat inputs appear only after Developer Mode is enabled.

The override section is not rendered in Playing Mode. The GameScene API also rejects stat-edit requests unless Developer Mode is active; hiding the controls is not the only protection.

## Editable values

| Control | Meaning | Input |
|---|---|---|
| Power | Core attribute; affects physical damage | Absolute attribute value |
| Toughness | Core attribute; affects max health and armor | Absolute attribute value |
| Agility | Core attribute; affects attack speed and evasion | Absolute attribute value |
| Max Health Bonus | Flat addition to maximum health | Number of health points |
| Armor Bonus | Flat addition to armor | Number of armor points |
| Attack Speed | Equipment-style basic-attack speed bonus | Percentage; +20 means +20% |
| Cooldown Reduction | Active-skill cooldown reduction | Percentage; capped at 75% |
| HP Regen | Health regeneration bonus | Health points per second |
| Move Speed | Movement speed bonus | Percentage; +20 means +20% |

Values update immediately and the character sheet's derived stats refresh with them. Increasing maximum health also increases current health by the same amount, up to the new maximum.

## Reset

The **Reset** button restores the test values to the normal starting baseline:

- Power, Toughness, and Agility: 10
- All equipment-style bonuses: 0

This is a developer test override, not an inventory/equipment feature. It does not award experience, levels, attribute points, or items. Leaving Developer Mode preserves the currently applied test values so they can be exercised in Playing Mode; further edits are blocked until Developer Mode is active again.

## Implementation notes

- UI: `src/ui/App.tsx` (Settings > Developer tab)
- Mode enforcement: `GameScene.setDeveloperPlayerStats()`
- Stat override application: `CharacterStats.setDeveloperOverrides()`
- Styling: `src/ui/styles.css`

Attack Speed remains separate from CDR: Attack Speed affects basic-attack animation playback and interval; CDR affects active-skill cooldown timers only.
