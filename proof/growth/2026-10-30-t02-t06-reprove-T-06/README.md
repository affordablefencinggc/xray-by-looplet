# T-06 journey re-run on the final T-02 and T-06 tip (2026-10-30, w-field)

Row: **T-06 Trade and work-package classification** (partial; the register status is the chief's call).

Why: T-06 was proved at `7ca1f639` (`proof/growth/2026-10-29-t06-trade-packages/README.md`). It is delivered together with T-02,
which is stacked on it, and the branch has since merged integration waves 12, 13a and 14. This runs the same journey on the final
tip, in its own folder, so the `7ca1f639` package stays as it was recorded.

Result: **PASS**, 23 of 23 steps at desktop 1280x800 and at tablet 834x1112, 18 captures, 0 browser errors.

## What was run

- Code commit `1f08d79a` on `feature/takeoff-t02-axes`: integration `8ed455d9` (wave 14) plus T-06, T-02 and the review finding 13
  fix. The source tree was clean. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless; real pointer and keyboard
  input.
- Harness: `browser/t06-trade-packages.mjs`, copied unchanged from `proof/growth/2026-10-29-t06-trade-packages/browser`.
- Command: `node proof/growth/2026-10-30-t02-t06-reprove-T-06/browser/t06-trade-packages.mjs http://127.0.0.1:8137/`. Exit 0 at the
  first attempt. Log: `browser/run.log`. Evidence: `browser/t06.json`. Captures: `runs/`.

## Results

Compared with `proof/growth/2026-10-29-t06-trade-packages/browser/t06.json` after removing hashes, every step has the same id,
result and text at both sizes (0 differences). The only differences are times, record ids and the commit. The runs and the
measurement list equal the start after every step, as before.

## Captures

Opened: desktop `03-move-preview.png`. The preview reads:
- "Move 2 items to work package "WP-3 Walls": 2 changes", with each item, each total before and after, and "All work packages
  together: 9.00 m -> 9.00 m";
- "Measurements counted: 2 -> 2. Moving items adds no measurement and removes none."

## Limits

As in the T-06 package. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev
review pending; not an approval.
