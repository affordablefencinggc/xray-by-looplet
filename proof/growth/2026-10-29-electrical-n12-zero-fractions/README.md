# N-12 sourced zero fractions

This package records a narrow N-12 correction: a zero battery usable fraction and a zero EV charger simultaneity are valid when the person supplies source references. The calculation then reports 0 kWh and 0 kW. A missing simultaneity remains Unknown. The row remains partial and unchecked.

## Pins

- Integration base when the feature was written: `51e2de37ea6f673bd87337d223a98fd49bdef172`.
- H0 tests: `f7f09bb056681c42c1319fe967a19b0689eaf783`.
- H1 code fix and underflow boundary: `80cc2d67ff8867ea0ce2e30d7be125cc9ecbda0c`.
- H0 rebroken focused run: `h0/rebroken-focused-tests.log` (79 pass, 2 fail, exit 1 as expected).
- H0 browser run against the no-fix source: `h0/browser-expected-red/desktop-1280x800.json` and `tablet-834x1112.json`.
- H1 browser run: `h1/browser-green/desktop-1280x800.json` and `tablet-834x1112.json`.
- H2 gate logs: `h2/`.

The code accepts an explicit zero only when the fraction operand itself is zero. Negative and greater-than-one fractions remain invalid. Positive products that underflow to zero remain refused. Missing source references remain refused.

## Hand calculation

- Battery: 10 kWh nominal capacity x 0 usable fraction = 0 kWh usable energy.
- Charger: 7.4 kW rating x 0 simultaneity = 0 kW coincident load.
- Range guard: 1e-200 x 1e-200 underflows to zero in JavaScript and is refused because neither input fraction is zero.

## Visible proof

Headless Playwright dispatched real pointer and input events in fresh contexts at 1280x800 and 834x1112. The expected-red run rejects each sourced zero at both sizes. The green run shows both zero results and preserves Unknown for a missing simultaneity. Each screenshot is named in its JSON result and was opened for inspection. The H1 desktop captures also show the multi-view-audit phone and tablet frames.

The direct tablet run at 834x1112 was editable and passed. The multi-view-audit phone and tablet frames displayed Read-Only Mode because the project was already open in the desktop window. Those frames prove the visible page state only; they do not prove editing in those frames.

## Limits

N-12 stays partial and unchecked. This change does not add an equipment or manufacturer library, yield, shading, orientation, temperature, battery-life or grid-connection model, protection or earthing review, a wiring rule, or a qualified electrical review. Inputs remain typed and source-bound. No standards data was added. No production, native, hardware, safety or compliance claim is made.

The register, coverage data, generated catalogue and test manifest are not changed by this package. Any final delivery wording belongs in `codex-work/deliveries/feature-electrical-n12-zero-fractions.md`; the chief owns the register.
