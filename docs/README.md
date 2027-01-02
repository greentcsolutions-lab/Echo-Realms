# Echo Realms developer documentation

Start here when joining the project or picking up an existing task.

## Read first

1. [Project overview](PROJECT_OVERVIEW.md) — game vision, technical boundaries, design principles.
2. [Implementation status](IMPLEMENTATION_STATUS.md) — what the repository currently implements and what is still a prototype.
3. [Architectural decisions](ARCHITECTURAL_DECISIONS.md) — important decisions and the reasoning behind them.
4. [Deferred work and known gaps](DEFERRED_WORK.md) — explicit non-goals, limitations, and next areas to investigate.

## System guides

| System | Documentation | Main implementation |
|---|---|---|
| Procedural world generation | [WORLD_GENERATION.md](WORLD_GENERATION.md) | `src/world/TileMapGenerator.ts`, `src/world/WorldGenerator.ts` |
| Player, combat and stats | [PLAYER_AND_COMBAT.md](PLAYER_AND_COMBAT.md), [COMBAT-STATS.md](COMBAT-STATS.md) | `src/world/player/PlayerCharacter.ts`, `src/world/combat/`, `src/world/GameScene.ts` |
| Skill definitions, classification and action priority | [PLAYER_AND_COMBAT.md](PLAYER_AND_COMBAT.md), [ARCHITECTURAL_DECISIONS.md](ARCHITECTURAL_DECISIONS.md) | `src/world/combat/SkillDefinitions.ts`, `src/world/combat/SkillActionLock.ts`, `src/world/player/PlayerCharacter.ts` |
| Settings and input profiles | [SETTINGS_AND_INPUT.md](SETTINGS_AND_INPUT.md), [CAMERA_AND_MOBILE_CONTROLS.md](CAMERA_AND_MOBILE_CONTROLS.md) | `src/world/input/ControlSettings.ts`, `src/world/combat/SkillSlots.ts`, `src/ui/App.tsx`, `src/world/GameScene.ts` |
| Active skill HUD and slot bindings | [PLAYER_AND_COMBAT.md](PLAYER_AND_COMBAT.md), [SETTINGS_AND_INPUT.md](SETTINGS_AND_INPUT.md) | `src/world/combat/SkillSlots.ts`, `src/ui/App.tsx`, `src/ui/styles.css`, `src/world/GameScene.ts` |
| Collision and ground surfaces | [COLLISION_SYSTEM.md](COLLISION_SYSTEM.md) | `src/world/CollisionWorld.ts`, `src/world/GroundSurfaceSystem.ts` |
| Camera and mobile controls | [CAMERA_AND_MOBILE_CONTROLS.md](CAMERA_AND_MOBILE_CONTROLS.md) | `src/world/GameScene.ts`, `src/ui/App.tsx` |
| Developer stat controls | [DEVELOPER-STAT-CONTROLS.md](DEVELOPER-STAT-CONTROLS.md) | `src/ui/App.tsx`, `src/world/GameScene.ts` |
| Environment scale | [ENVIRONMENT_SCALE.md](ENVIRONMENT_SCALE.md) | shared world-unit and clearance standard |
| Asset production | [ASSET_PIPELINE.md](ASSET_PIPELINE.md), [PHASE_2_6_STYLIZED_ASSET_LIBRARY.md](PHASE_2_6_STYLIZED_ASSET_LIBRARY.md) | `src/world/environment/`, `src/assets/` |
| Level data format | [PHASE_2_LEVEL_CONSTRUCTION_FORMAT.md](PHASE_2_LEVEL_CONSTRUCTION_FORMAT.md) | `src/world/level/LevelDefinition.ts` |

Phase-specific environment notes remain available below this index. Treat them as historical implementation records and check the current source before assuming every statement is still current.

## Documentation rules

- Source code is authoritative for current behavior. If code and docs disagree, verify the code and update the docs in the same task.
- Label statements as **implemented**, **partially implemented/prototype**, **planned**, **deferred**, or **needs verification**.
- Explain the purpose of a system, its responsibilities, how data flows through it, why important decisions were made, and what future work must preserve.
- Link to actual source paths. Do not invent files, APIs, tests, or runtime behavior.
- Record meaningful design decisions and trade-offs in [ARCHITECTURAL_DECISIONS.md](ARCHITECTURAL_DECISIONS.md).
- Update [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) when a feature changes status.
- Keep the roadmap as intent, not proof that a feature exists.
- Never mark browser, mobile, performance, or visual acceptance checks complete unless they were actually run and observed.
