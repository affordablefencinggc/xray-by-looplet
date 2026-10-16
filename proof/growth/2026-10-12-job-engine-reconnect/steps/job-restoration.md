# Saved-job restoration and startup failures

## Requirement and exact change boundary

Do not silently create an empty project when saved work can be resumed unambiguously. Under `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery`, changed `src\studio\persistence.ts`, `src\studio\persistence.test.ts`, `src\studio\WorkspaceStartup.tsx`, plus a narrow hydration reset in `src\studio\store.ts` and its test in `src\studio\projectRecoveryStore.test.ts`.

Valid main/legacy records still win, including intentionally empty projects. Only when both are absent is the strict registry consulted. A single nonarchived full-schema shelf with matching ID/revision is recovered through the existing compare-and-swap/readback path; its original shelf is retained. Ambiguous, missing or damaged candidates block rather than guessing. Detached restore-journal rejections now show an error and Retry instead of indefinite loading. Successful rehydration clears old pending points, active tool and area selection.

Exact final source snapshot and hash inventory: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\source-snapshot` and `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\final-source-hashes.json`. The sibling `owned-paths-from-head.diff` also includes earlier work in overlapping dirty files; it is not a clean task-only commit.

## Executed checks

- 86 focused tests passed, zero skips, including 24 new missing-slot cases and actual Python bridge integration. Receipt: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\unit-final.log`.
- Full TypeScript check exit 0: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\typecheck-final2.exit.json`.
- Final development browser run: 49/49 operations, zero browser errors, real Wardoo PDF, isolated profile. Receipt: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\browser-r3\browser-results.json`.
- Separately inspected screenshots: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\browser-r3\wardoo-restored-live.png` (ordinary reload selects job/document/sheet); `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\browser-r3\wardoo-shelf-recovery.png` (missing-slot recovery); `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\browser-r3\startup-error-preserves-job.png` (real damaged IndexedDB journal pointer gives visible error, main project bytes unchanged).

## Limits

A normally active project may have no shelf copy; missing bytes cannot be invented. Multiple candidates still need a dedicated recovery chooser (not implemented). This does not fix the existing journal-before-exclusive-lock ordering or verify the user's ordinary browser storage. Clearing pending gestures on hydration is not a full project-switch confirmation workflow.