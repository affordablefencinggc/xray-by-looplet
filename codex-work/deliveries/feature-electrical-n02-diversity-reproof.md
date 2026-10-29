# N-02 current-integration diversity reproof

## Delivery status

N-02 remains partial and unchecked. This branch submits fresh proof for the current integration implementation; it does not change application code or the chief-owned register, coverage, test manifest, or package files. The register continues to say `Jev review pending`.

- Branch: `feature/electrical-n02-diversity-reproof`.
- Application-code pin: `b614b730c6094de2b12fa9868b89c87b63eecc19`.
- H0 commit: `ba4ee0a4f507e8d8b74a094ec9adc386f7e75d7c`.
- H1 commit: `dcc15b84fb2e6c2e9eca8646a6c0e1d345d56478`.
- H2 gate and verifier commit: `21ed51fa9eac1d7471a28cb1d610fa2434c34f75`.
- Proof package: `proof/growth/2026-10-30-electrical-n02-diversity-reproof/`.

## Current behavior and hand check

On the pinned integration code, supplied load schedule inputs retain phase totals, blank diversity produces `Demand Unknown`, and a supplied threshold can produce a sourced breach finding. The synthetic browser record totals 18 kW (`9 + 3 + 6`). Phase imbalance is `(9 - 3) / 9 * 100 = 66.666...%`, displayed as 66.7%; L1 is the heaviest and L2 is the lightest. The 66.7% imbalance exceeds the synthetic supplied 20% threshold. CSV source and line references survive reload.

This checks the current application behavior against synthetic inputs. It does not read or independently verify an electrical drawing, apply a wiring standard, validate actual phase loading, or provide a qualified electrical review.

## Tests and browser proof

- Historical focused expected-red baseline: 19 passed, 12 failed as expected. Current focused N-02 suites: 110/110 passed. Logs and exit codes are in `h0/`.
- Green browser run: 53/53 at desktop 1280x800 and 53/53 at tablet 834x1112; no browser errors.
- Expected-red browser run: 28/28 checks at desktop 1280x800 and 28/28 at tablet 834x1112; no browser errors.
- All final browser captures and the multi-view audit captures were opened and read. Hashes and dimensions are recorded in `h1/capture-review.md` and verified by `h2/verify.mjs`. Earlier superseded diagnostic captures are preserved in the external archive described in the proof README.
- Multi-view audit, reported separately: desktop 1280x800 showed the page; phone frame 390x844 showed the same-session `Read-Only Mode`; tablet frame 820x1180 showed the same-session `Read-Only Mode`. Neither frame's N-02 feature state could be inspected, and no takeover was attempted. The separate direct tablet run at 834x1112 passed.

## Gates

- `npx tsc --noEmit`: exit 0, no compiler diagnostics; exact log `h2/gates/tsc-exact.log`.
- `node scripts/run-src-tests.mjs`: exit 0; 5,518 passed, 1 skipped, 0 failed across 14 batches; `h2/gates/source-tests.log`.
- Planning and governance suites: 34/34 passed; `h2/gates/planning-governance.log`.
- `npm run build`: exit 0 under a verified 20 percent CPU cap; database migration skipped because `DATABASE_URL` was absent. Build logs and process record are in `h2/gates/`.
- Default proof expiry: 18 verified rows current, 0 expired; 40 partial rows remain partial. Register expiry: 51 ticked rows current, 0 expired. No ticked row expired. Logs are `h2/gates/proof-expiry-default.log` and `h2/gates/proof-expiry-register.log`.
- H2 verifier: 34/34 checks passed; `h2/verification.log`.
- No package was installed.

The browser fixtures are synthetic, and the phone/tablet multi-view frames remained read-only. No design, safety, compliance, production, native, hardware, or customer-acceptance claim is made. The chief re-gates, updates the register, and merges.
