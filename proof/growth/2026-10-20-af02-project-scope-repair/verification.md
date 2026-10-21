# AF-02 — copied-project scope collision guard

**Topic:** AF-02a project scope collision guard
**Recorded:** 2026-10-20
**Working baseline before this topic commit:** `bea1d054656d4237dcea63f2d4d8522414d8ebc2`

## Boundary being proved

Two projects may deliberately contain a drawing with the same document ID and
source SHA-256. That shared source identity must not make either project's
runtime, stored, or transient state available to the other project.

The guard now includes the project identity everywhere this topic touches:

- model camera snapshots and viewer-session options;
- per-part component-location annotations;
- assistant drafts, NCC references, review requests, voice context and canvas
  references;
- render appearance direction and material state;
- Magic Pencil controller registration, commands and post-await callbacks;
- CAD evidence highlights and quantity/evidence transitions;
- source-component loading and material scans, including their persistence;
- legacy unscoped plan-content promotion.

Incomplete or ambiguous legacy state fails closed rather than being assigned to
the active project.

## Automated verification

The following focused command completed successfully against the uncommitted
AF-02 worktree:

```text
node --experimental-strip-types --test \
  src/studio/modelViewSnapshot.test.ts \
  src/studio/workspacePanels.test.ts \
  src/studio/liveAssistantState.test.ts \
  src/studio/assistant/canvasReference.test.ts \
  src/studio/assistant/renderTool.test.ts \
  src/studio/evidenceHighlight.test.ts \
  src/studio/documents.test.ts \
  src/studio/canvasContextMenu.test.ts \
  src/studio/CanvasContextMenu.scope.test.ts \
  src/studio/assistant/draftsmanBridge.test.ts \
  src/studio/ProjectMaterialsPanel.scope.test.ts \
  src/studio/SourceComponents.scope.test.ts
```

Result: **117 passed, 0 failed, 0 skipped**.

Additional gates completed successfully:

```text
npm run typecheck
npm run build:dev
git diff --check -- <the AF-02 source and test paths>
```

The build emitted existing chunk-size and Node deprecation warnings, but exited
successfully. The scoped diff check found no whitespace errors; Git printed its
existing CRLF-to-LF notice for `src/studio/LiveAssistant.tsx`.

## Isolated browser proof

`browser-r2` ran on an isolated local browser profile against the current
working tree at `http://127.0.0.1:8092`. Its result is:

- [browser result](browser-r2/browser-results.json): **PASS**, 17 of 17
  operations, 0 browser errors;
- desktop viewport: 1280 × 800;
- mobile viewport: 390 × 844;
- [foreign project state hidden — desktop](browser-r2/assistant-foreign-state-hidden-desktop.png);
- [current-project state retained — desktop](browser-r2/assistant-current-project-desktop.png);
- [current-project state retained — mobile](browser-r2/assistant-current-project-mobile.png).

The scenario uses synthetic Project A/B identifiers, synthetic hashes and
synthetic assistant text only. It opens a blank `New project` workspace. No
customer drawing, customer name, plan binary, or customer-specific content is
used in the test or shown in these screenshots.

The scenario checks that a copied Project B cannot receive Project A's camera,
component note, assistant draft/review, render direction, CAD highlight or
Magic Pencil controller, while its own current-project assistant draft remains
visible on desktop and mobile.

## Evidence limits

The browser run reports `sourceTreeClean: false` because it intentionally
validated the AF-02 changes before they were committed; `bea1d054` is the base
commit, not a claim that the tested code had already been committed. No AF-02
source file changed after the successful browser run and before this record was
written. This is an isolated synthetic regression proof. It does not claim a
deployment check or test customer data.

`browser-r1` is an earlier infrastructure failure and is deliberately excluded
from this checkpoint.
