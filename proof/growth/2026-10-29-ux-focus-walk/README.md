# U-05 keyboard focus to the end of every screen (w-services, 2026-10-29)

Branch `feature/ux-focus-walk`, on top of `feature/ux-import-progress` (c31a1550c).
Code commits: `592a657e5` (the closed Live assistant launcher shows focus) and `ce4b96962` (the
assistant's message frame shows focus).

## What the walk found

Tab was pressed from the page edge until focus came back round (or 400 presses) on Drawings,
Takeoff > Measure, Takeoff > Quantities & components, Design, Visualise, Estimate, the Checks panel,
the Settings panel and the open Live assistant, with a synthetic plan open, at both sizes. Every
stop was checked for an accessible name, a visible focus indicator (the element, or its frame up to
64 px larger, captured focused then blurred must differ in pixels) and not being wholly hidden (at
least one of 25 points over it must hit it).

Two defects, both in the assistant:
1. The closed Live assistant launcher drew its outline 2 px outside itself inside a bar with
   overflow hidden, so keyboard focus on it could not be seen at all (at either size). Its outline
   colour, rgb(117,141,171) on the pale bar, would also have been under 3:1.
2. The open assistant's message box showed focus only as a pale border change on its frame (to
   rgb(156,170,189), about 2.3:1 on white).

Everything else passed: no unnamed control, no focus stop wholly hidden by the header, the side rails,
the Diagnostics bar or the Live assistant bar.

## What changed

`assistantPanel.css`: the closed launcher's focus ring is drawn inside it (offset -4px) in the
assistant's dark ink; the message frame takes the same 2 px dark ring while its box has keyboard
focus. Tests: 2 in the registered `gettingStarted.test.ts`.

## Evidence

- `tests/red-before-code.log` (both new tests red before each fix); `tests/red-fix-broken.log`
  (each fix removed: its test red).
- `browser/focus-walk.mjs`, `.json`, `runs/`, `tests/browser-green.log`: PASS at both sizes, 0
  problems, 0 browser errors. Stops: desktop 56, 53, 45, 45, 36, 72, 36, 14, 16 (screen order
  above); tablet 50, 46, 36, 39, 36, 54, 27, 14, 20. The JSON lists every problem (none) and the
  first stops of each screen.
- `tests/browser-red.log`, `runs-red-old-css/`: with assistantPanel.css as it was, red at both sizes
  on 'no visible focus: BUTTON "Live assistant"'.
- `tests/browser-red-stripped.log`, `runs-red-stripped/`: with every focus indicator stripped by an
  injected stylesheet (`--strip-focus`), red at both sizes on the first screen's first buttons, so
  the pixel test is not vacuous.
- Captures read: the end-of-walk capture of Drawings, Estimate, Settings and the open assistant at
  desktop, and Takeoff > Measure and the open assistant at tablet; each shows a focus ring.
- Gates on cb4438d08: run-src-tests 4869 tests, 4868 pass, 0 fail, 1 skipped; tsc 0; build 0;
  planning 34/34. No ticked row lists assistantPanel.css; the partial row X-12 does (stale already).

## Limits (U-05 stays partial)

- Not walked: inside the plan canvas, the 3D viewer and the Design drawing surface, which need a
  pointer to pick points, orbit or draw; the measuring tools themselves have keys (L, A, C, K and so
  on) but picking a point does not.
- Dialogs (Commands, Project) and the worksheets inside Estimate's sub-sections were walked only as
  far as the Estimate screen's own stops.
- Remaining boundary: point picking, orbiting and drawing need a pointer; there is no keyboard way to
  place a measured point.

## Proposed register wording (U-05, append)

"Focus walk 2026-10-29 (w-services): Tab walked to the end of nine screens and panels at both sizes
(Drawings, both Takeoff screens, Design, Visualise, Estimate, Checks, Settings, the open Live
assistant); every stop is named, visibly focused (checked by pixels, focused against blurred) and
never wholly hidden. Two assistant defects were found and fixed: the closed launcher's focus ring was
clipped out of sight, and the message box's focus was a faint border change; both now draw a dark 2 px
ring. Red at both sizes with the old stylesheet and with focus stripped. Code commits `592a657e5`,
`ce4b96962`. Proof: `proof/growth/2026-10-29-ux-focus-walk/README.md`. Remaining: placing measured
points, orbiting and drawing need a pointer."
