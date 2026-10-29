# Delivery: N-02 sourced zero diversity factor

Branch: `feature/electrical-n02-zero-diversity-factor`.

The N-02 work began after the N-03/N-09 small-fixes tip `7b6a107202ebedd2f3a2a0c2e6a23cbc6a66a99a`. The latest shared integration `51e2de37ea6f673bd87337d223a98fd49bdef172` is merged into the branch at `c846282d81b31cf6bce567233c114cc52b48735e`. That merged tree is the reviewed and tested source pin. The final delivery commit adds only this note, proof and review receipt; the final branch tip is recorded in the DELIVERED line.

## Row and change

N-02 remains partial and unticked. Circuit and child-board feed diversity factors now accept a sourced value from 0 through 1, including zero. Missing factors remain Unknown; negative and greater-than-one inputs remain invalid. No default factor or diversity standard was added.

The code change is commit `8adbbf907176fd3043b9d3c5a2b8d96afa32f10a`. The register, coverage output, package files and test manifest were not changed by this branch after integration tip `51e2de37`.

N-02 remains partial because the schedule still does not read from an independently checked calculation or diagram, no sourced diversity rule or wiring standard is applied, and no qualified electrical review has been completed.

## Test-first and browser evidence

- H0 direct engine tests: 17 total, 15 pass and 2 expected failures for the sourced-zero cases. H0 form tests: 85 total, 81 pass and 4 expected failures. These are recorded in `proof/growth/2026-10-29-electrical-n02-zero-diversity/h0/`.
- H0 expected-red browser run: 2/2 checks across 1280x800 and 834x1112; the baseline rejects the displayed zero-to-one range. Evidence: `h0/browser-expected-red-pinned/results.json`.
- Current merged-tree focused tests: 85/85 pass. Log: `proof/growth/2026-10-29-electrical-n02-zero-diversity/delivery/merged-tip/n02-focused-tests.log`.
- Current merged-tree green browser run at source commit `c846282d`: 6/6 behavior checks across 1280x800 and 834x1112. A sourced zero yields 2 kW connected and 0 kW demand; removing the factor and source returns Demand Unknown; the sourced value survives reload. Document widths match both viewports and the schedule region has no horizontal overflow. Result: `delivery/merged-tip/browser-green-clean/results.json`.
- All seven current green captures were opened and inspected: four desktop captures and three direct tablet captures. The desktop capture includes the multi-view tablet frame; the frame showed the Read-Only Mode guard. No takeover was attempted.
- A separate look-only phone-frame check at 390x844 is in `delivery/merged-tip/phone-audit/results.json`. Its frame also showed Read-Only Mode, so this delivery makes no N-02 phone-interaction claim. The desktop-plus-phone capture was opened. Console, page and HTTP error lists are empty.
- Hand check: `2 kW x 0 = 0 kW demand`. With no factor, demand is Unknown.

## Merged-tree gates

- Full source tests: 5,390 passed, 1 skipped, 0 failed, 5,391 total. Log: `delivery/merged-tip/run-src-tests.log`.
- Real `npx tsc --noEmit`: exit 0. Log: `delivery/merged-tip/tsc-noEmit.log`.
- Planning test files: 34/34 passed. Log: `delivery/merged-tip/planning-tests.log`.
- `node scripts/proof-expiry.mjs --register`: exit 0; 45/45 ticked rows current, 0 expired; 19/19 verified rows current. No ticked row expired. The separate partial-proof report lists 36 stale pinned partial rows; their register states remain partial. Log: `delivery/merged-tip/proof-expiry-register.log`.
- Executable assertions and capture hash checks: `delivery/merged-tip/verify.mjs`; result: `delivery/merged-tip/verification.log`.

No package was installed. `@pdf-lib/fontkit` and Vite were already present in this clone. The full build was not run because the configured build worker is restricted to DANS1 and this host is Daniels. No production, native or hardware claim is made.

The browser harness records `trackedTreeClean: true` for the merged-tree green run and also records pre-existing untracked exploratory proof artifacts in this clone. Those unrelated artifacts were left unstaged. The verifier confirms the register, coverage and manifest paths are unchanged relative to the integration base.

Jev's receipt is a content review only. The chief-owned register remains `Jev review pending` until Daniel says a model review receipt counts.
