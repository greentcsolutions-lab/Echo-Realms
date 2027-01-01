# Repository instructions for AI coding agents

These instructions apply to every task in Echo Realms.

## Before changing code

1. Read `README.md` and `docs/README.md`.
2. Read the documentation for the system being changed (world generation, player/combat, collision, camera/mobile, assets, UI, etc.).
3. Inspect the current implementation and its call sites. Source code is authoritative for current behavior; documentation and the original roadmap may be stale.
4. Identify related systems, data contracts, tests and known deferred work before editing.
5. Do not assume a feature is implemented because it appears in a roadmap, phase checklist, asset manifest or old note.

## Documentation is part of the task

When a task adds, changes, fixes, removes or materially alters a system or its behavior:

- Update the relevant system guide in `docs/` in the same change.
- Update `docs/IMPLEMENTATION_STATUS.md` if the feature's status, scope or limitations changed.
- Update `docs/DEFERRED_WORK.md` when work is completed, newly deferred or its priority/meaning changes.
- Add or amend an entry in `docs/ARCHITECTURAL_DECISIONS.md` when a meaningful design choice or trade-off is introduced or changed.
- Update `README.md` only when the top-level project description, current feature summary, setup or primary entry points change.
- Update asset provenance in `ASSET_LICENSES.md` and `assets/asset-manifest.json` whenever assets are added, replaced, modified or removed.

Documentation must explain:
- What the system is for.
- How it works and how it interacts with other systems.
- Which source files own its behavior and data.
- Why important decisions were made and what constraints future work must preserve.
- What is implemented, partial/prototype, planned, deferred or still needs verification.
- What the next logical development steps are.

Do not create documentation filler for a trivial change that has no lasting system impact. If no documentation change is appropriate, explicitly state why in the task summary.

## Accuracy and evidence

- Never invent source paths, functions, APIs, formulas, runtime behavior, test results or completion status.
- Verify implementation details directly in the current branch before documenting them.
- Clearly distinguish code presence from a feature being integrated, visible, tested or production-ready.
- Do not mark browser, mobile, visual, performance or licensing checks complete unless they were actually performed.
- Keep known bugs and unresolved visual issues visible in the relevant docs and deferred-work list.
- When documentation and code disagree, resolve the discrepancy based on the current source and update the docs in the same change.
- Preserve the project's existing design decisions unless the user explicitly approves changing them.

## Validation and handoff

- Run the relevant checks when possible: `npm run typecheck`, `npm run build`, and `npm run assets:check` for asset changes.
- Perform browser/device verification for changes to gameplay, camera, input, animation, collision, UI or visual rendering when an appropriate runtime is available.
- State exactly which checks were run and which manual checks remain.
- Summarize code changes, documentation changes, known limitations and next steps.
- Do not claim a change was pushed, merged, deployed or tested unless the corresponding action actually succeeded.
- Do not trigger or request a Vercel/production deployment unless the user explicitly asks for it.
