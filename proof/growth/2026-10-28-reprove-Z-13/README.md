# Z-13 re-proof, 2026-10-28 (w-reprove)

Row: **Z-13 Release notes and capability contract** - Users see delivered
limits and verified platform support.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip); the run was made at branch
  commit 50193cf4, which differs only by proof files (`srcChanges: ""`).
  Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/z13-capability-contract.mjs`, a copy of
  `proof/growth/2026-10-22-z13-capability-contract/browser/z13-capability-contract.mjs`
  with only its output folder changed. It compares the page with
  `LATEST-VERIFIED-BUILD.md` read from disk. Real clicks: Settings, About this
  build, at 1280x800 and 834x1112.
- Command: `node proof/growth/2026-10-28-reprove-Z-13/browser/z13-capability-contract.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:49; log ends "Z-13 capability-contract acceptance
  passed at desktop-1280x800 and tablet-834x1112."; evidence
  `browser/z13-capability-contract.json` (zero browser errors).

## Results (both sizes)

- Build id on screen `8e14ac427997`, equal to the record's.
- Platform table, 4 rows: Windows desktop (packaged executable) Verified; Web
  app Verified for the declared journeys only; Installed application Not
  verified; macOS and Linux Not tested.
- Known limits, 4 shown, including the record's three (eight-step assistant
  pause; AI rendering web-only; native two-window notice not drivable through
  CDP) and DWG exchange Windows desktop only.
- The page is reachable again after a reload.

## Captures (all 4 opened and inspected)

`runs/<size>/01-about-this-build.png` (build id, what it delivers) and
`02-known-limits.png` (platform table and known limits; at tablet the last
line sits above the assistant bar).

## Code the behaviour depends on

`src/studio/capabilityContract.ts`; `src/studio/AboutBuildSection.tsx`;
`src/studio/SettingsRail.tsx`; `src/studio/workspacePanels.css`;
`src/studio/capabilityContract.test.ts` (the row's own list).

## Proposed register text (append to the Z-13 row)

Code commit `6bdf2f33`. Code: `src/studio/capabilityContract.ts`; `src/studio/AboutBuildSection.tsx`; `src/studio/SettingsRail.tsx`; `src/studio/workspacePanels.css`; `src/studio/capabilityContract.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-Z-13/README.md`.

## Limits

The page restates the build record; this run proves the page matches the
record, not the record's own platform claims. Headless Chrome. No
production, native, hardware or customer-data claim. Jev review pending; not
an approval.
