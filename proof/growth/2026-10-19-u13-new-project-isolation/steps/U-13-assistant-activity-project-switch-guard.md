# U-13 — Assistant and file activity project-switch guard

**Status:** partial requirement evidence; U-13 remains unchecked.

## Change

Project switching and project-library mutations now use one lifecycle lock. Assistant sends hold an activity lease through preflight, provider/tool work and conversation persistence. Assistant-file intake holds a lease while validating and storing files. New-chat, restore, continue and archive history writes use the same boundary. Header New and Project Library actions are disabled while a lease is active; the switch API also refuses a race before project storage can change. The same-origin Web Lock coordinates cooperating tabs, with a synchronous in-tab gate for immediate UI feedback and refusal.

## Source

- `src/studio/projectActivity.ts` and `src/studio/projectActivity.test.ts`
- `src/studio/projectArchive.ts`
- `src/studio/assistant/projectSwitch.ts` and `src/studio/assistant/projectSwitch.test.ts`
- `src/studio/assistant/useAssistantChat.ts`
- `src/studio/LiveAssistant.tsx`, `src/studio/ProjectLibrary.tsx`, `src/studio/Studio.tsx`
- `scripts/src-test-files.json`

The source changes are recorded as a separate checkpoint named `u13-assistant-activity-switch-guard` on branch `codex/automatic-live-plan-trace-20261017`. The resulting commit SHA is added to the completion record after the source checkpoint is created.

## Executed checks

- `npm run typecheck`: exit code 0.
- Focused project activity and project-switch tests: 19 passed, 0 failed.
- `npm run test:src`: seven batches, 2,425 passed, 0 failed, 0 skipped.
- `git diff --check`: exit code 0.
- Fresh isolated Fast CDP scenario `u13-new-project-busy-guard-r4`: 23/23 operations passed, zero browser errors, zero cleanup errors. It held a synthetic activity lease, checked the disabled header and Project Library controls, attempted a direct project switch, verified the active project and project storage remained unchanged, and proved the nested shared leases used by the UI and chat layers release without deadlocking.

## Visual proof

- [Header New disabled during activity](../evidence-header-new-busy-guard-r4/project-switch-blocked-during-activity.png)
- [Project Library create/open/archive controls disabled during activity](../evidence-header-new-busy-guard-r4/project-library-switch-controls-disabled.png)
- [Browser results](../evidence-header-new-busy-guard-r4/browser-results.json)
- [Scenario](../scenario-header-new-busy-guard-r4.json)
- [Focused test output](../checks-activity-guard-r2/focused-tests.log)
- [Full source test output](../checks-activity-guard-r2/full-source-tests.log)
- [Typecheck output and exit code](../checks-activity-guard-r2/typecheck.exit-code.txt)

The screenshots were inspected at 1280 × 800. This proof used an empty sample-only project and a synthetic held lease; it contains no customer plan or derived geometry.

## Limits

This is partial U-13 evidence. The browser scenario uses a deterministic synthetic lease rather than a live provider request or selected file, and does not test a second-tab race. Dedicated onboarding and remaining project-switch workflows still need coverage. No source plan, model geometry, takeoff quantity, compliance conclusion, production build or deployment is claimed.
