# N-01 fresh review: label fit round 2

Date: 2026-10-26
Branch: feature/electrical-n01-label-fit-2
Reviewed base: e1f9ec5a0c35f365501610685a0763a3a5136910
Label-estimator baseline: 819f79558d740ca03122a06b36583f60bdcfac9c

## Acceptance and current state

N-01 remains partial and unchecked. Its acceptance is that circuit identity is consistent across drawings and schedules. The diagram already renders typed circuit, board, way, and load records, keeps complete titles, and has separate proof for rename propagation and schedule-only records. It does not read identities from a source drawing or CAD file, reconcile an installed design, or establish qualified electrical review. This label-fit follow-up cannot complete those boundaries, so it must not tick the row.

The N-01 row summary in `codex-work/TOPIC-2-electrical.md` still said that no diagram was drawn. That was stale against the source and earlier N-01 proof. The table now describes the existing structured-record diagram and names the source-drawing, CAD, alias, and qualified-review gaps that keep the row partial.

The current defect is narrower: the SVG shortened text using a single 0.53-em average. That estimate treats narrow letters, wide letters, digits, and spaces alike. On the walk-38 fixture it cut the load quantity to `7....`, cut the way context to `Way 3 on...`, and allowed multiple wide labels and details to exceed the usable node text width. Existing SVG titles still retained the original text.

## Baseline evidence

- `h0/red-focused-tests-final.log`: the new quantity, label-priority, identity-tail, and textLength regressions fail against the unchanged baseline source.
- `h0/browser-red-verified/labels.json`: the expected-red run on baseline 819f7955 records 82 measured SVG text lines at each viewport, 22 text-area overruns across desktop 1280x800 and tablet 834x1112, and zero browser or HTTP errors.
- `codex-work/NEXT-LOT.md` requires labels to fit at the reviewed widths, keep the full title, and preserve the N-01 row's honest partial boundary.

## Review decision

Fix the SVG label fitter only: use per-character 1/1000-em Helvetica-compatible advances for the Arial SVG text, retain quantity or way number before identity and board context, shorten long identities in the middle so their head and tail remain visible, and clamp any remaining overrun with SVG textLength while retaining clip paths. Add direct regression coverage and the two-viewport browser walk. Keep N-01 partial and unchecked because the full acceptance still lacks source drawing reconciliation and qualified review.

No standard values, code-compliance claim, or construction claim is in scope. The browser fixture uses synthetic records.
