# Handover — Residential Building excavation evidence

## Take-over location

```powershell
Set-Location 'C:\repos\xray-engine'
git switch codex/automatic-live-plan-trace-20261017
git log -1 --oneline
git status --short
```

This checkpoint contains this handover. Use `git rev-parse HEAD` after switching to obtain its exact commit SHA.

## Completed checkpoint

**Name:** `rbl-excavation-evidence-hold-20261021`
**Topic/stage:** `RBL.TOP.003` / `RBL.STG.009` — site establishment and excavation evidence.

The Residential Building worksheet now has a project-scoped evidence register for source-stated site establishment and excavation facts. It is deliberately permanent **HOLD** workflow:

- Records only a current project-document SHA-256 reference or a declared reference.
- Keeps missing, changed, foreign, or incomplete evidence on hold.
- Never creates geometry, quantities, cut/fill quantities, clearances, engineering, approvals, inspection outcomes, release, sequencing, or project completion.
- Filters records to the active project, including migrated draft storage.
- Provides explicit entry/review controls, record traceability, and a visible status message after saving.

## Files in this checkpoint

### New

- `src/studio/industries/residential-building/excavationEvidence.ts`
- `src/studio/industries/residential-building/excavationEvidence.test.ts`
- `src/studio/industries/residential-building/ResidentialExcavationEvidencePanel.tsx`
- `screenshots/industry-rbl-excavation-evidence-hold-desktop.png`
- `screenshots/industry-rbl-excavation-evidence-hold-mobile.png`

### Updated

- `src/studio/industries/residential-building/residentialBuildingForm.ts`
- `src/studio/industries/residential-building/surveyEvidence.test.ts`
- `src/studio/industries/residential-building/ResidentialBuildingDraftPanel.tsx`
- `src/studio/industries/IndustryDraftWorkbench.tsx`
- `scripts/src-test-files.json`
- `walkthrough.md`

## Verification evidence

### Source checks

```powershell
npx tsc --noEmit --pretty false
node --experimental-strip-types --test src/studio/industries/residential-building/excavationEvidence.test.ts src/studio/industries/residential-building/surveyEvidence.test.ts src/studio/industries/residential-building/residentialBuildingForm.test.ts
```

At checkpoint preparation these returned TypeScript success and **21 passed, 0 failed, 0 skipped**.

`npm run build` also passed. The broader `npm run test:src` run reached 382 passing tests and one unrelated environment failure in `src/studio/sourceDrawingRegisterLayout.test.ts`: its Playwright Chromium executable is absent from this checkout's configured browser cache. Do not mark that broad suite clean until its browser dependency is restored and the same test is rerun; the focused excavation checks and Fast CDP browser proof below both passed.

### Browser proof

- Fast CDP run: `.temp/rbl-excavation-evidence/fast-cdp-r4/browser-results.json`
- Verdict: **PASS**, 39/39 planned desktop and mobile operations, zero browser errors, zero cleanup errors.
- The run used a fresh project with no customer document. It exercised the permanent HOLD state, declared-reference record, review persistence, entry/review toggles, touch interactions, and mobile no-overflow condition.
- The two inspected synthetic screenshots are committed in `screenshots/` above.

The scenario records one expected `/api/pricing-research` startup cancellation. It is explicitly declared as unrelated to this panel and did not produce a browser error.

## Do not mix into this checkpoint

These are pre-existing, unrelated dirty files and untracked proof collections. Preserve them unless separately audited and committed:

- `LEDGER.json`
- `LEDGER.md`
- `proof/master-plan.json`
- pre-existing untracked `proof/growth/` collections and other root files.

No A–Z row has been ticked for this checkpoint.

## Recommended next bounded slice

Continue `RBL.TOP.003` by adding source-bound **site establishment / set-out evidence** from the active project source. Keep the same evidence-first boundary: no generated construction geometry, cut/fill calculation, engineering decision, approval, or release until those facts are present and explicitly reviewed.

Before changing an A–Z row, complete the target row's own acceptance criteria, browser proof, source checks, screenshots, and a separate explicit commit.
