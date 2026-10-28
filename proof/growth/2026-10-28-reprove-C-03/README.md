# C-03 re-proof, 2026-10-28 (w-reprove)

Row: **C-03 Object snaps and tracking** - Endpoint, midpoint, perpendicular
and intersection picks are correct.

Why: the ticked row named no code commit (`no-pin`). Its 10-21 proof used
the raw-CDP fast runner with its own preview server. Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip); runs made at branch commit
  e20c73b1, which differs only by proof files. Own vite dev server on
  127.0.0.1:8137.
- Harness: `browser/c03-object-snaps.mjs`, NEW: a Playwright port of the
  10-21 scenario, the same synthetic fixture
  (`proof/growth/2026-10-21-c03-live-object-snaps/fixture/c03-synthetic-project.template.json`:
  a horizontal line (-3000,0)-(3000,0) and a vertical line (1500,-2000)-(1500,3000))
  and the same four lines. Real mouse move, press and release
  (CDP Input.dispatchMouseEvent). Each snap pick is made 3 px right and 2 px
  down of the exact target, so the snap, not the aim, gives the exact point;
  the screen position of every pick is computed just before it is made.
- Command: `node proof/growth/2026-10-28-reprove-C-03/browser/c03-object-snaps.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:28; log ends "C-03 acceptance passed at
  desktop-1280x800 and tablet-834x1112."

## Numbers checked by hand

On screen the 6000 mm line spans about 325 px at desktop, about 18 mm per px,
so the 3 px offset alone would put each pick about 55 mm off.

| Snap | Status line shown (both sizes) | Expected |
|---|---|---|
| midpoint | X 0.0, Y 0.0 mm, midpoint | middle of (-3000,0)-(3000,0) = (0,0) |
| intersection | X 1500.0, Y 0.0 mm, intersection, L 1118.0 mm | lines cross at (1500,0); from (1000,1000): sqrt(500^2 + 1000^2) = 1118.03 |
| endpoint | X -3000.0, Y 0.0 mm, endpoint | (-3000,0) |
| perpendicular | X 2500.0, Y 0.0 mm, perpendicular, L 1000.0 mm | foot from (2500,1000) to y = 0 is (2500,0), 1000 mm |

Stored lines after the run (both sizes, revision 5, 6 lines):
(0,0)-(0,1500); (1000,1000)-(1500,0); (-3000,0)-(-3000,1500);
(2500,1000)-(2500,0), each within 1.5 mm of the expected (exact here). Zero
browser errors.

## Captures (all 10 opened and inspected)

`runs/<size>/01-midpoint.png`, `02-intersection.png`, `03-endpoint.png`,
`04-perpendicular.png` (snap marker on the target and the status line), and
`05-saved.png` (four drawn lines; the inspector shows the last line
2500,1000 to 2500,0).

Observation outside the row: at 834x1112 the hint under the tool bar changes
from "Pick a start point" to "Pick the next point or type an entry, then
Enter - Esc finishes" after the first pick and wraps to a second line, which
moves the plan down by about 26 px between the first and second click (the
C-14 harness measured 26.5 px). A user aiming at a point after the first
click sees the plan jump.

## Code the behaviour depends on

`src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`;
`src/studio/architect/architect.test.ts` (the row's own list).

## Proposed register text (append to the C-03 row)

Code commit `6bdf2f33`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/architect.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-C-03/README.md`.

## Limits

Four of the seven snap kinds driven in the browser (the row's acceptance);
extension, centre and tangent rest on the unit tests. Headless Chrome. No
production, native, hardware or customer-data claim. Jev review pending;
not an approval.
