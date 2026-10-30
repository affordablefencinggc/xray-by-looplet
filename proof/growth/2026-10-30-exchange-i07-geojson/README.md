# I-07 GeoJSON reference-line subset

## Row disposition

I-07 was gap and remains unchecked. Proposed state: partial. This branch implements and independently checks only the X-Ray anchored GeoJSON reference-line profile. LAS, E57, point clouds, general GIS features, and rotated plan axes remain unsupported. No checklist or coverage file was changed.

## What changed

- `src/studio/architect/geoJsonExchange.ts` exports authored reference lines to an RFC 7946 FeatureCollection using `LineString` positions and the explicit `xray.reference-lines/v1` profile. It declares millimetre units, a user-entered WGS84 anchor, and a local tangent-plane coordinate model where plan +X is east and +Y is north.
- `src/studio/architect/geoJsonExchange.ts` imports only that profile. It requires the exact profile, units, transform declaration and anchor; checks finite WGS84 positions, the anchor and target origin ranges, 5 MB text and 3,000 feature limits, exactly two positions per supported line, and the project coordinate limit. It skips unsupported feature types with a warning and skips lines shorter than 1 mm. It creates new line IDs and revision 1, maps levels by case-insensitive name, and warns/falls back to the target's first level if the source level is absent.
- `src/studio/architect/GeoJsonExchangeControls.tsx` exposes the import and export controls. The project has no georeference, so export requires a known anchor; import maps the file anchor to the entered project origin, defaulting to (0, 0) mm. The UI states that geometry is not rotated and names the unsupported scope.
- `src/studio/architect/ArchitectCadExchange.tsx` checks file byte size before reading, uses GeoJSON-specific busy/cancel wording, confirms the additive change, and logs the downloaded bytes against the architectural design revision.
- `src/studio/exportLog.ts` and `src/studio/exportLog.test.ts` add `architect-geojson` as a design-based export kind. The browser proof independently checks its exact downloaded-byte SHA-256 and byte count.
- `src/studio/architect/architect.css` styles the controls responsively. `src/studio/persistence/adversarialCancelFiles.test.ts` covers the new file chooser and parser.

## Hand checks

The synthetic browser input has anchor longitude 151.2 degrees, latitude -33.86 degrees, a line from local (0, 0) mm to (1,000, 2,000) mm, and a target project origin of (500, -250) mm. Adding the origin gives expected target endpoints (500, -250) and (1,500, 1,750) mm.

For the emitted coordinates, WGS84 ellipsoid constants a = 6,378,137 m and f = 1 / 298.257223563 at latitude -33.86 degrees give 92,536.070292 metres per longitude degree and 110,919.859815 metres per latitude degree. Applying those scales to the file coordinates independently gives:

- [151.200005403298, -33.860002253880] -> (499.999965275, -250.000053439) mm.
- [151.200016209895, -33.859984222843] -> (1,499.999985246, 1,750.000042270) mm.

Both are within 0.1 mm of the entered millimetre endpoints. The browser's downloaded file is 1,046 bytes with SHA-256 `7a135265fe8e0558311988d3e385d1de3085653f0aa04d44d3677e047032a4ac`. This checks the declared local transform for this synthetic sample; it does not establish a georeference for any other project or validate general GIS transforms.

## Tests and gates

- Focused parser/source tests: 8/8 passed (`gates/geojson-focused.log`).
- Full source suite: 5,527 tests, 5,526 passed, 1 skipped, 0 failed, across 14 batches (`gates/source-tests.log`).
- TypeScript: `npx tsc --noEmit`, exit 0 (`gates/typecheck.log`).
- Build: `npm run build`, exit 0 (`gates/build.log`). Database migration was skipped because `DATABASE_URL` is unset; the build completed.
- Planning tests: `node --test $(git ls-files 'planning/*.test.mjs' 'planning/**/*.test.mjs')`, 70/70 passed (`gates/planning-node-test.log`).
- `git diff --check`: passed before commit.
- The initial integration source run recorded three uncovered contracts: the adversarial-store test read colon-delimited X-Ray metadata as persisted key families; the export-basis count lacked the new kind; and the file-entry inventory lacked the new chooser component. The final source run passes after using camelCase metadata, adding the design export kind and covering the chooser (`source-tests-integration-red.log`).
- An early browser assertion caught the generic `Converting CAD...` status during GeoJSON import. The operation now reports `Reading GeoJSON...` and `Cancel GeoJSON`; the expected-red record is `gates/busy-status-regression-red.json`.

## Expiry at delivery

At the I-07 code pin, the default expiry check reports 18 verified rows: 16 current and 2 expired (X-07 and R-02), plus 40 partial pins with 2 fresh and 38 stale. Both unchanged X-07/R-02 harnesses were rerun and passed; the chief still needs to repin their register evidence. The --register scan reports 51 of 51 ticked rows current and 0 expired. Both commands exit 1 because the default verified-row summary still contains the two expired pins. Captured command summaries: gates/delivery-expiry.log.
## Browser proof

Headless Chromium at `http://127.0.0.1:8136/`; six scenarios pass in `gates/browser-run.json`, with zero console and page errors. The expected-red scenario selects an unanchored FeatureCollection, observes the explicit-anchor error, and confirms that zero design objects were added. The green scenarios use a real pointer for navigation and file selection, keyboard Tab/Enter to confirm the additive import, reload the page to check persistence, export and re-read GeoJSON, and inspect the responsive layout.

Direct active-editor checks:

- Desktop 1280 x 800: controls width 560 px, within the viewport. Capture: `runs/04-ui-1280x800.png`.
- Tablet 834 x 1112: controls width 560 px, within the viewport. Capture: `runs/04-ui-834x1112.png`.
- Phone 390 x 844: controls width 344 px, left 23 px and right 367 px, no horizontal overflow. Capture: `runs/04-ui-390x844.png`.

The multi-view audit captures show desktop with phone and tablet frames. The second editor view is read-only because the same project is open in the primary editor window; no Take Over action was used. The active editor's phone and tablet layouts were checked in the direct captures above. All captures are listed in `capture-review.md` and were opened and read.

## Proposed register wording

State: partial, unchecked. GeoJSON exchange supports only the anchored X-Ray reference-line profile. Import is additive, uses an explicit WGS84 anchor and target origin in millimetres, and keeps local +X east / +Y north without rotation. The synthetic downloaded file was independently read back against the declared WGS84 local transform and its exact bytes were revision-logged. LAS, E57, point clouds, general GIS features and rotated plan axes are not supported. No production, native, hardware, survey, engineering or construction claim is made.
