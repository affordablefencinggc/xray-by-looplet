# Assistant rail containment — SC-19

## Purpose

Prevent the Live assistant from drawing a full-height seam through the Design canvas or using a generic right-column width when the Architectural workspace has its own narrower inspector.

## Behaviour verified

- The Design inspector is measured as the authoritative right rail.
- A closed assistant is a 45 px strip inside that measured rail.
- An opened assistant starts at the same measured seam and stays inside the viewport.
- A closed assistant with no native inspector cannot create a synthetic full-height divider.
- The right divider has only a local 44 px grab cue; the old full-height line is limited to the left rail.
- The mobile assistant remains inside the mobile viewport and has no desktop rail resizer.

## Privacy-safe browser evidence

`scenario-r1.json` starts in the runner's isolated browser profile and stops unless the project has no imported source. It creates no source drawing, loads no demonstration, and uses the empty Architectural workspace.

`browser-r5/browser-results.json` reports **PASS**, all 17 operations completed, and zero browser errors. It captures:

- `browser-r5/design-assistant-closed-desktop.png`
- `browser-r5/design-assistant-open-desktop.png`
- `browser-r5/design-assistant-open-mobile.png`

The measured desktop result records an Architectural inspector seam at 1253 px, a closed assistant from 1253 px to the viewport edge at 45 px high, and an open assistant from 1253 px to the viewport edge. The mobile result records a 390 px-wide panel fully inside a 390 px viewport with no resizer.

`scenario-r2.json` adds the regression that matches the reported failure: it inserts a hidden stale generic `.studio-right-rail` at 794 px before the real Design inspector, dispatches a resize, and then asserts that the resizer, closed strip, and open assistant still use the real 1253 px inspector seam. `browser-r7/browser-results.json` reports **PASS** for all 19 operations with zero browser errors. The r7 capture set is:

- `browser-r7/design-assistant-generic-rail-closed-desktop.png`
- `browser-r7/design-assistant-open-desktop.png`
- `browser-r7/design-assistant-open-mobile.png`

The proof uses an empty, isolated project and contains no imported customer drawing or derived project geometry.

## Local gates

```text
node --experimental-strip-types --test src/studio/assistantRailMode.test.ts src/studio/assistantRailBounds.test.ts
14 passed, 0 failed

npm run typecheck
passed

npm run build:dev
passed

git diff --check -- [SC-19 source and proof paths]
passed
```
