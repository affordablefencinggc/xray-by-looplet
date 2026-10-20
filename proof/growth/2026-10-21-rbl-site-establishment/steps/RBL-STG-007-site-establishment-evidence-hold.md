# RBL-STG-007 — Site establishment and set-out evidence (HOLD)

**Industry / topic / stage:** `RBL` / `RBL.TOP.003` / `RBL.STG.007`
**Checkpoint commit:** `7039dc9e` — `feat(rbl): add RBL.TOP.003 site establishment evidence hold register`
**Proof correction commit:** see §7
**Recorded:** 2026-10-21
**Status:** implemented, tested, browser-proven. **Not** an A–Z completion, and **not** a
set-out, engineering, approval or release result.

---

## 1. Requirement

Continue `RBL.TOP.003` by adding source-bound **site establishment / set-out evidence**
from the active project source, keeping the established evidence-first boundary: no
generated construction geometry, cut/fill calculation, engineering decision, approval,
inspection outcome, release, sequencing or project completion.

`public/industry-coverage/workflows.json` records `RBL.STG.007` as:

> Sequence clearing or demolition only where scoped; preserve retained objects and
> document isolation/hazard evidence.

### Why `RBL.STG.007` and not `RBL.STG.006`

Set-out binding (`RBL.STG.006`, "Bind proposed house/deck footprint and levels to
approved survey control; record the responsible setout evidence") belongs to
**`RBL.TOP.002`**, not `RBL.TOP.003`. `RBL.TOP.003` owns stages `007`, `008`, `009`.

This slice therefore targets `RBL.STG.007` and treats survey control and datum as
**recorded pointers only**. The review emits an explicit finding per record:

> Recorded survey control and datum dependencies are pointers only; this register does
> not bind a footprint or level and does not discharge RBL.STG.006 set-out evidence.

This avoids claiming another topic's acceptance.

## 2. Source and data contract

| Property | Value |
|---|---|
| Source identity | current project-document `id` + exact `sha256`, **or** an explicit declared reference |
| Cross-project source | rejected at record time and withheld at review time |
| Changed source hash | explicit hold finding |
| Record state | `reviewState: "unreviewed"`, `reviewResult: "hold-only"` — **no** completed/released/approved variant exists in the schema |
| Project scope | records filtered to the active project; mismatched records withheld from the view and counted |
| Privacy | synthetic fixtures only; no customer plan, address, model or imagery |

## 3. Exact source diff (`7039dc9e`)

New:

- `src/studio/industries/residential-building/siteEstablishmentEvidence.ts` (446 lines)
- `src/studio/industries/residential-building/siteEstablishmentEvidence.test.ts` (243 lines)
- `src/studio/industries/residential-building/ResidentialSiteEstablishmentEvidencePanel.tsx` (237 lines)
- `screenshots/industry-rbl-site-establishment-evidence-hold-desktop.png`
- `screenshots/industry-rbl-site-establishment-evidence-hold-mobile.png` *(replaced by the
  tablet capture — see §7)*

Updated:

- `src/studio/industries/residential-building/residentialBuildingForm.ts` — new
  `siteEstablishmentEvidence` section, **defaulted** to the empty hold-only section so
  drafts saved before this slice reopen with explicit unresolved values and no invented data
- `src/studio/industries/residential-building/ResidentialBuildingDraftPanel.tsx` — panel
  mounted ahead of the excavation register, because establishment precedes excavation
- `src/studio/industries/residential-building/surveyEvidence.test.ts` — legacy-form
  migration assertion
- `scripts/src-test-files.json` — new test registered
- `walkthrough.md` — checkpoint entry

## 4. Executed checks

```powershell
node --experimental-strip-types --test `
  src/studio/industries/residential-building/siteEstablishmentEvidence.test.ts `
  src/studio/industries/residential-building/excavationEvidence.test.ts `
  src/studio/industries/residential-building/surveyEvidence.test.ts `
  src/studio/industries/residential-building/residentialBuildingForm.test.ts
# tests 29, pass 29, fail 0, skipped 0

npm run test:src          # 2686 / 2686 across 8 batches, exit 0
node --test scripts/industry-topic-proof.test.mjs   # 33 / 33
npx tsc --noEmit          # exit 0
npx eslint src/studio/industries/residential-building/   # exit 0
npm run build             # exit 0
git diff --check          # exit 0
```

`npm run test:src` now passes the `sourceDrawingRegisterLayout` Playwright test that the
previous checkpoint recorded as environment-blocked. The Chromium dependency is present in
this environment, so the broad suite is clean rather than "clean except the known failure".

## 5. Browser proof

Raw evidence: `.temp/rbl-site-establishment-evidence/fast-cdp-r4/browser-results.json`

| Property | Value |
|---|---|
| Verdict | **PASS** |
| Operations | **49 / 49** planned and completed |
| Browser errors | **0** |
| Cleanup errors | **0** |
| Declared startup cancellation | 1 expected, 1 observed (`/api/pricing-research`, unrelated to this panel) |
| Viewports | desktop **1280×800**, tablet **834×1112** |

Exercised: empty-source permanent hold; record control disabled until a current source or
declared reference exists, then enabled after the draft saves; declared-reference save into
the active project; granular hold findings; the `RBL.STG.006` boundary finding; the
no-inference finding; entry and review toggles in both directions; no horizontal overflow;
all visible panel buttons ≥ 44 px; survival of the pre-existing excavation, underground
services and survey panels.

Tablet interactions used real pointer events (`Input.dispatchMouseEvent`) rather than
`tap`. `scripts/fast-cdp.mjs:878` reserves `tap` for an explicitly emulated `mobile`
viewport, so touch-event interaction evidence is not claimed at tablet size.

### Screenshots (inspected)

| File | Viewport | What it demonstrates |
|---|---|---|
| `screenshots/industry-rbl-site-establishment-evidence-hold-desktop.png` | 1280×800 | The saved declared-reference record and the full hold finding list, including the no-inference boundary. |
| `screenshots/industry-rbl-site-establishment-evidence-hold-tablet.png` | 834×1112 | Panel header, `Evidence register · HOLD` badge, the boundary note that "binding a footprint or level stays with RBL.STG.006", active project scope, save status, and no horizontal overflow. |

## 6. What this slice explicitly does **not** do

- It never sets out a building or derives coordinates, offsets, levels, geometry,
  quantities, clearances or sequencing.
- It never produces an engineering decision, approval, inspection outcome, release or
  project completion.
- It never verifies source contents; a recorded SHA-256 proves *which* revision was
  recorded, not that its contents are correct.
- It never binds a footprint or level and does not discharge `RBL.STG.006`.
- It does not advance any A–Z row.

## 7. Proof correction — device scope

The original `7039dc9e` proof used a **390×844** phone viewport for its responsive
evidence. That is outside the supported device scope:

- `AGENTS.project.md`: *"disregard mobile use full stop ! tablet, laptop. pc. mac.linux
  thats it!!"*
- `MASTER-HANDOVER-2026-10-21.md` §11: *"Preserve historical phone proof; do not use new
  phone proof to claim current device coverage."*

Correction: the responsive evidence was re-run at the repository's canonical proof pair
(desktop `1280×800`, tablet `834×1112`, matching
`scripts/industry-topic-proof.test.mjs`), the tablet capture replaced the phone capture,
and this record was added — `7039dc9e` had no named `steps/` record, which the master
handover protocol §11 step 9 requires.

The superseded phone capture and its Fast CDP run are preserved untracked under
`.temp/rbl-site-establishment-evidence/` for diagnosis. Nothing was deleted from history;
`7039dc9e` is unchanged.

## 8. Remaining limits

- The stage is permanently **HOLD**. It is evidence capture, not a decision.
- Recorded survey control and datum remain unvalidated pointers.
- Source contents are never read, parsed or verified by this register.
- No A–Z row was promoted. Verified app completion is unchanged at **10 / 375 (2.7%)**.
- Jev review for this checkpoint is **pending**: no Jev tooling is available to this
  session, and `AGENTS.md` — contrary to `MASTER-HANDOVER-2026-10-21.md` §12 — contains no
  Jev process definition. No Jev approval is claimed.