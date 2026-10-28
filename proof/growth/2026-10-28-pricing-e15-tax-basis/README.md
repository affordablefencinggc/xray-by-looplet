# E-15 Chrome QA finding: the preliminary tax basis was defaulted (2026-10-28, worker w-quality)

Branch `feature/pricing-e15-tax-basis` in `C:\repos\xray-engine-w-quality`, from integration 6bdf2f33. Code commit `9abca7a11`, test commit `309c673cf`; evidence after them. No register edit; Jev review pending; development browser only.

## Finding (Chrome QA, proof/growth/2026-10-28-chrome-audit-E-14-E-15-current on feature/chrome-checklist-audit)

The untouched tax-basis select in Add a preliminary started on "Tax excluded" (value `exclusive`) while every other field was blank. E-15 states that every figure, tax basis and source is typed and nothing is defaulted. Seen at both sizes. Reproduced here by the red run below.

## Fix

- `preliminaries.ts`: `EMPTY_PRELIMINARY_FORM` (tax basis `""`) and `preliminaryFormComplete`, a single completeness rule. A basis must be chosen. "Tax excluded" also needs its percentage. A percentage typed with no basis is not a basis.
- `PreliminariesSection.tsx`: the select starts on a disabled "Choose tax basis" and Add stays disabled until a basis is chosen. After an item is added, the basis and percentage are cleared again, so the next item does not inherit them. The model already refused an empty basis (schema enum); there is now a test for that.

## Evidence

- Unit: `src/studio/pricing/preliminaries.test.ts` has two new tests, 12/12 (`gates/unit-preliminaries.log`). There are 3 mutations, all red (`gates/mutations.json`). One survived first; I added a test and reran it red.
- Browser: headless Chromium, real clicks and keys, both sizes (`browser/e15-tax-basis.mjs`). The result is `browser/e15.json`: PASS, 10 checks, 4 captures, 0 browser errors.
  - The blank form reads "Choose tax basis" with value "", there is no Tax % field, and Add is disabled.
  - With every other field typed, Add is still disabled.
  - Choosing "Tax included" with the arrow keys and Enter enables Add.
  - The item is listed as "Site establishment: AUD 500.00, Fixed | tax included", and the form is back to "Choose tax basis".
  - I read all four captures (`runs/*/01-*`, `runs/*/02-*`).
- Red: `browser/e15-red-preselected-exclusive.json`. With the old default restored, the blank form reads "Tax excluded" (value `exclusive`) and shows the Tax % field, at both sizes.
- Gates: `gates/gates.txt`.

## Limits

- The Kind select still starts on "Fixed amount". That is a kind of item, not a figure or tax basis, so I left it. If it should also be a typed choice, that is a one-line follow-up. OWNER-QUESTION, with the default left as is.
- The currency stays filled after an item is added (it is shown in the field, as the capture shows). The tax basis does not.
- The row's existing partial boundary (no build-up from measured quantities or percentages) is untouched.

## Proposed register wording

E-15 stays **partial**. Add: "Chrome QA 2026-10-28 found the tax basis preselected as Tax excluded on the blank form. It now starts on Choose tax basis and Add stays disabled until a basis is chosen; the basis clears after each item." Code `9abca7a11`; proof `proof/growth/2026-10-28-pricing-e15-tax-basis/README.md`.
