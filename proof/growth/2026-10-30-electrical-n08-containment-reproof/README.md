# N-08 containment reproof

This package rechecks the integrated N-08 containment-route behavior at `5be54206920077775001420885303a06a025c9ab`. No application source, source-test manifest, register, or coverage file is changed in this branch. N-08 remains partial and unchecked; the chief owns the register.

## Result

- The focused electrical suite passed 81/81 on the integration source. The full source suite passed 5,513 with one skip and no failures; planning/governance passed 34/34; `npx tsc --noEmit` and `npm run build` exited 0. The build ran with a verified 20% CPU hard cap. Its database migration step skipped because `DATABASE_URL` was unset. Default expiry found 18/18 verified rows current; `--register` found all 51/51 ticked rows current, with no expired ticked row.
- Headless real-pointer browser checks passed at 1280x800 and 834x1112. The green scenarios each passed 98/98 and 93/93 operations; the expected-red no-plan-link scenarios each passed 60/60 and 55/55. Each browser result has zero browser errors. All final captures were opened and read.
- A synthetic calibrated PDF is used. The source hash is `c895f828cb4d0c6391a61c57084ac7d06223dee3a6362f34f19782e6081c5198`; the locked calibration is 10 m over 477.2677595628415 source units, or 0.020952599038241357 m/unit.
- The desktop route is 10 m + 9.175502445 m = 19.175502445 m, shown as 19.176 m and rounded up to a 20 m order length. The tablet route is 9.977360850 m + 9.113351099 m = 19.090711949 m, shown as 19.091 m and rounded up to 20 m. Responsive point snapping differs by about 84.8 mm between the two viewports; the calibration is the same.
- Hand check: two 10 mm cables have area `2*pi*10^2/4 = 157.0796 mm2`, shown as 157.08 mm2. Against the supplied 500 mm2 containment area the fill is 31.4159%, shown as 31.42%, below the supplied 50% limit. The supplied 100 mm clearance exceeds the supplied 75 mm criterion by 25 mm.
- The green run refuses an unlocked scale with `Set the scale first`. These results use entered synthetic inputs. No installed obstruction/support-spacing check, bend-radius check, encoded-standard evaluation, qualified engineering review, safety/compliance conclusion, or production/native/hardware claim is made.

## N-08 acceptance coverage

This reproof draws a three-point polyline on the active synthetic plan, binds it to that sheet and its locked scale, recalculates segment lengths, links the route to a circuit, and rounds its order length up to a whole metre. It carries the supplied cable diameter, tray area, maximum fill, and typed clearance values and their source notes into arithmetic and comparisons. The existing typed and CSV route-input calculation paths remain in the integration; the focused suite checks imported and typed inputs produce the same result and issue list. This browser reproof focuses on the plan-drawn route.

The row remains partial because the worksheet does not capture installed obstructions or derive clearance from plan geometry. It also does not check support spacing or bend radius, select cables or containment, encode a standard or approved design criteria, or provide a compliance, safety, or qualified-review finding.

## Viewports and limits

- Desktop: the actual electrical plan and result journey passed at 1280x800. The injected MVA phone and tablet frames rendered the application's exclusive-session read-only screen, so those frames do not show the electrical result. The look-only audit did not take over the editing lease.
- Phone: the actual result journey was separately viewed at 390x844. The document width is 390 px and body width is 400 px, a 10 px horizontal overflow; the fill and clearance values remain visible. The phone MVA frame itself showed the read-only screen.
- Tablet: the actual result journey passed at 834x1112 and the result was visible in the inspected captures. No separate numeric overflow measurement was recorded. The tablet MVA frame itself showed the read-only screen.

The phone and tablet findings are recorded separately because the injected MVA frames were blocked by the existing exclusive-workspace lease. This is browser evidence for a synthetic local scenario only.

## Evidence map

- `h0/`: plan and focused integration test output.
- `h1/`: green and expected-red browser runs, direct responsive readbacks, source-switch receipts, MVA injection evidence, scenarios, and the per-capture visual read log in `capture-review.md`.
- `h2/`: commit-pinned verifier, hand number check, exact test/typecheck/build logs, expiry reports, and final verification.
- `steps/N-08.md`: step record with the requirement, evidence paths, calculations, and limits.

Integration advanced to `b614b730c6094de2b12fa9868b89c87b63eecc19` after the tested N-08 source pin. The recorded comparison in `h2/latest-integration-scope.json` shows no change to the N-08 implementation/test paths or the N-08 register row; wave 25 does add the separate `renderViewTarget.test.ts` manifest entry with the R-07/R-08 work. This branch stays pinned to the code it tested for the chief to re-gate at current integration.

Historical failed harness-start attempts were preserved outside the clone at `C:\repos\xray-engine-codex-b-n13-n08-diagnostics-2026-10-30`. They are not included in the final proof package.
