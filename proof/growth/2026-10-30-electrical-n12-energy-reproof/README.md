# N-12 current-integration reproof

This package re-proves the existing N-12 solar, battery and EV-charging checks after integration wave 26. It makes no application-source change. N-12 stays partial and unchecked: equipment and assumptions are typed, no equipment library or connection rule is encoded, no standard is represented, and no qualified electrical review has been done.

## Pins

- Integrated application source: `9253473d2b570ab3967c586dda5c71c037280211`.
- Current proof and gate run: `19ee645067289a553ddfc9fd1d1abbae9447a329`.
- The merge from the integration tip contains no changes under `src/studio/industries/electrical`.
- The earlier b614b730 evidence remains as the initial baseline record. Current-pin expected-red, green, browser and MVA evidence is in `h2/reproof/` and `h1/*-r2/g2`.

## Measured checks

- Expected-red: two calculation assertions and one N-12 issue-wording assertion fail when the pre-fix source is loaded; both source files restore byte-for-byte.
- Focused green: 30/30.
- Browser: six passing checks at each of 1280x800 and 834x1112 in both red and green runs; eight direct current-pin screenshots opened and read; zero browser errors.
- MVA: desktop shows the N-12 result. Phone 390x844 and tablet 820x1180 frames show the read-only session boundary; no takeover used. Both settled MVA screenshots opened and read; zero browser errors.
- Full source suite: 5,530 tests, 5,529 pass, 1 skip, 0 fail.
- Planning and governance: 34/34. Exact `npx tsc --noEmit`: exit 0. Web build: exit 0 under the verified 20 percent CPU cap.
- Expiry: 18 default-checked rows current, zero expired; 52 register-ticked rows current, zero expired. No ticked row expired.

Hand calculations and per-capture observations are in `h2/reproof/steps/N-12-current-integration.md` and `h1/capture-review.md`. Raw current-pin gate logs are preserved in the local diagnostics archive; the committed logs are ASCII-normalized with hashes in `h2/reproof/gates/log-normalization.json`.

## Limits and handoff

The green issue text preserves precise fractional comparisons. The summary line formats calculated charger load to one decimal place. Equipment values are synthetic and manually supplied; there is no equipment selection, connection-rule evaluation, yield estimate, standard encoding or qualified review. No package was installed. No production, native or hardware claim is made. The register remains Jev review pending; this delivery receipt does not change that status.

The chief owns the register, coverage and manifest and will re-gate before merging. See `codex-work/deliveries/feature-electrical-n12-energy-reproof.md` for the row-specific handoff.
