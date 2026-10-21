# AF-02 browser scenario r4 — final project-bound UI acceptance

## Status

**Prepared only. Not yet executed.** The shared X-Ray source tree is still receiving
parallel changes, so running a browser campaign now would bind screenshots and a
runtime report to an intermediate app state. The scenario is ready for the final
quiescent source snapshot on the isolated `8092` preview.

## Privacy boundary

The scenario uses a new browser profile and refuses to start if that profile
already contains an imported plan or active source bytes. It creates only the
following synthetic identifiers in the browser profile:

- `AF-02 Synthetic Project A`
- `AF-02 Synthetic Project B`
- `AF-02 shared synthetic plan.svg`
- deterministic inline SVG bytes and their SHA-256

It does not select a file, read an existing project, use a customer document,
or persist the synthetic source bytes into PlanStore or IndexedDB.

## Real UI route and assertions

The scenario uses the product controls for the transition itself:

1. Start in the current empty project and construct synthetic Project A state.
2. Open **Live assistant → Add to assistant → Projects → New project**.
3. Let the app perform the real project switch, then label the new current
   record as synthetic Project B.
4. Open **Model → Existing building visualisation** while the visible current
   project is B.
5. Return by selecting the actual **Open AF-02 Synthetic Project A** control
   from the assistant project drawer.

It deliberately gives A and B the *same* synthetic document ID and SHA-256.
That makes a document-match-only implementation fail: the scope must also bind
the active project identity.

### Visible checkpoints

| Checkpoint | What it proves in the rendered UI |
| --- | --- |
| `project-a-before-ui-switch.png` | Project A assistant draft and panel are visible before the real switch. |
| `project-b-a-owned-binary-blocked.png` | Project B does not mount a live source model when only A-owned raw bytes are present. |
| `project-b-owned-binary-model.png` | A matching B-owned binary can mount B's live source model. |
| `project-b-foreign-state-hidden.png` | Project B's assistant input and workspace do not visibly expose A's synthetic draft. |
| `project-a-after-ui-return.png` | Project A's own assistant state returns through the real project drawer. |
| `project-a-return-mobile.png` | The same scoped assistant state holds at `390×844`, with a visible panel. |

### Runtime assertions

Beyond the visible snapshots, the scenario rejects a Project B resolution of
Project A's assistant draft or review, model camera, material direction,
component-location note, evidence highlight, or Magic Pencil controller. It
also verifies that B can write its own component location without mutating A,
and that an A → B → A return keeps the two locations separate.

The run ends with Fast CDP's browser-error assertion. The runner records its
source commit, dirty-tree flag, browser result JSON, screenshots and SHA-256
manifest under the requested output directory.

## Explicit coverage limits

This is a synthetic, browser-level regression proof for the visible project
switch boundary. It does **not** prove:

- tenant, account, permission or server-side isolation;
- production-build, native desktop, or deployed-service behavior;
- every delayed download, portable archive, backup, photo-evidence, industry
  draft, or setting operation;
- correctness of real drawings, measurements, takeoff values, or construction
  decisions; or
- that a synthetic test profile represents a customer project.

Those surfaces need their own focused tests and, where they have visible UI,
their own focused browser proof. A successful run is evidence only for the
assertions listed here.

## Run after source is quiescent

Use the existing isolated preview only; do not start, stop, or inspect the
user-owned preview on `8080`:

```powershell
.\scripts\run-fast-cdp.ps1 `
  -Scenario 'proof\growth\2026-10-20-af02-project-scope-repair\scenario-r4-project-switch-final.json' `
  -Output 'proof\growth\2026-10-20-af02-project-scope-repair\browser-r4-final' `
  -Workspace '.' `
  -PreviewPort 8092 `
  -CdpPort 9348 `
  -UseExistingPreview `
  -AllowLocalExecution
```

The output directory must not already exist. On completion, visually inspect
all six screenshots and read `browser-results.json`, `launcher-results.json`,
and `sha256-manifest.json` before relying on the result.
