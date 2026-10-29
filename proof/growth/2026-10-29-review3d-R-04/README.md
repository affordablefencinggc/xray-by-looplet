# R-04 Visibility by discipline and phase: re-run on current integration (w-services, 2026-10-29)

Acceptance: "Saved views reproduce selected object sets."

Base: integration e36bd114, branch `feature/review3d-rows`; source identical to e36bd114 at the time of the runs. Feature: codex-b's Topic 3
work (`src/studio/modelVisibility.ts`, `src/studio/ModelVisibilityControls.tsx`, `src/studio/modelViewSnapshot.ts`), merged in b38cd18c.
Harness `browser/r04-visibility.mjs` is codex-b's (proof/growth/2026-10-28-r04-visibility), unchanged; outputs go here.

## Runs

Headless Playwright Chromium (walk-lib), dev server 127.0.0.1:8131.

- plan trace, desktop and tablet: 12 visible object IDs, 11 after hiding the roof kind, 3 after hiding walls; the exact set restored after
  reload (`browser/green-plan.log`).
- prepared reconstruction (Ruffles), desktop and tablet: 272 IDs, 262 after hiding kind:column; exact set restored after reload.
- authored design, desktop only (the harness's design walk is desktop-only): 3 phase facets from two lifecycle records assigned in the UI,
  10 IDs, 9 after hiding "proposed"; assignments and exact set restored after reload.
- expected red: plan with the controls hidden, and reconstruction with the controls made unresponsive; both fail as expected at both sizes
  (`browser/red-*.log`, `runs-red/`).

Captures read: all under `runs/` and `runs-red/`.

## Limits (unchanged)

- Object sets are defined by kind, layer or phase filters, not by picking individual objects.
- The authored viewer restores its filters from per-revision storage; it has no saved-view record (a designed model cannot record a view).
- Source layers are raw labels and catalogue categories, not disciplines; phase filtering does not rebuild separate geometry.
- The design walk was not run at tablet size.

## Final re-run on the branch code

Re-run at aecf38d9b (branch tip with the R-06, R-07 and R-11 code; clean source tree), dev server 127.0.0.1:8131: plan, reconstruction and design all PASS at both sizes (`browser/green-*.log`). All captures in `runs/`
read again (three of them differ in bytes from the committed ones; they show the same states).

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. plan, reconstruction and design all PASS at both sizes (`browser/green-*.log`: plan 12, 11 after hiding the roof, 3 after hiding
walls; Ruffles 272 and 262; design phases restored). Captures read again. The design walk now runs at both sizes (desktop and tablet `design-phase-restored`
captures: Existing 1, New 1, Unassigned 8, "hidden: 1 kind" with Proposed off); the earlier note that it was desktop only no longer holds.

## Proposed register wording (R-04)

partial. "On the plan trace and the prepared reconstruction at desktop 1280x800 and tablet 834x1112, hiding object kinds or layers changes
the visible object set (12 to 11 to 3; 272 to 262) and a saved view brings back exactly that set after reload; on the authored design
phase filters from lifecycle tags assigned in the UI hide the proposed set and come back after reload (both sizes at 1d8b7ab31). Re-run at
1d8b7ab31: proof/growth/2026-10-29-review3d-R-04/README.md. Remaining: sets are filter-defined, not hand-picked; the authored viewer has no
saved-view record; layers are not disciplines."
