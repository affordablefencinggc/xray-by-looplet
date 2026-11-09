# BCF camera frame, BCF namespace declarations, LandXML dir: three fixes (chief GO 2026-11-10)

Written 2026-11-10 by wk-r14 on `feature/fix-bcf-camera-namespace-1110`, from integration tip `c3d9b8f2c`, merged with `4b5e8333b` (wave 142, which already holds the I-04 and I-05 analyses). Three commits, each test first (the red log is kept before the change, the green log after). The files are named by no ticked row: `bcfExchange.ts` only by the unticked I-14, `landXmlExchange.ts` and its test only by the unticked I-05, `bcfExchange.test.ts` by no row (`node scripts/who-lists.mjs`). Both test files are already in `scripts/src-test-files.json` (lines 576 and 583): NO new suite path. No register row, manifest or package file was edited.

| Commit | Change | Tests first (red before, green after) |
|---|---|---|
| `8f6d3d82f` | the viewpoint camera is written in the IFC file's frame (plan y negated): one sign in `buildViewpointXml` | `bcfExchange.test.ts`: the existing round trip now asserts camera y = -3 m (was +3), and a new test parses the exported IFC's outline points, takes the centre of their bounds and requires the camera within 50 mm of it and a square of side ViewToWorldScale to hold the whole footprint (`h0/a-camera-red-before.log`: 2 tests red, camera y 3 against -3; `a-camera-green-after.log`: 6 of 6) |
| `2d9466f64` | the XML parser accepts `xmlns:xsi` and `xmlns:xsd` on a file's root element (bound to exactly the two standard URIs) and keeps them on re-export; every other namespace is refused in words | new tests: acceptance (all three roots, either order, kept after a comment is added and the markup rewritten) and a refusal test with 11 cases; plus hostile-input controls (`h0/b-namespace-red-before.log`: the 2 new feature tests red, the controls already green; `b-namespace-green-after.log`: 9 of 9) |
| `853f366a7` | the LandXML export writes each line's `dir` from the coordinates it writes (the I-05 L4 preview, as one expression) | nine tests, one per unit, the four that failed on the tip red first (`h0/c-landxml-dir-red-before.log`: inch, foot, USSurveyFoot, yard red, the five others green; `c-landxml-dir-green-after.log`: 23 of 23) |

Gates run here: `npx tsc --noEmit` exit 0 (`gates/tsc.log`); every `src/studio/architect/*.test.ts` plus `persistence/adversarialCancelFiles.test.ts`: 1069 tests, 1069 pass (`gates/architect-suites.log`). The chief runs the full gates.

## 1. BCF camera frame

The BCF viewpoint now centres on `-(minY + maxY) / 2000` metres, as the IFC export writes plan y negated. Proof, cross-format and in the app:

- Unit arithmetic (in the test, on every run): demonstration footprint from the exported IFC's own outline points spans y -6.081 to 0.081 m, centre -3.0; the camera is at y -3.0 (was +3.0); within the stated tolerance of 50 mm in x and y (the camera centres on the wall and slab centre lines, the IFC footprint adds half a wall thickness on every side, 0 mm off for this symmetric design); a square of side 9.9 m centred on it holds the footprint, the most generous reading of the scale.
- The I-04 deep journey (real clicks; the BCF read by Python's standard library, the IFC by web-ifc), run UNCHANGED on the fix (`runs/fixed-unchanged/`, `browser-new/i04-bcf-deep-fixed-unchanged-*.json`): 40 of 42 checks at desktop and tablet; the two baseline camera findings ("camera is over the model in the IFC coordinate system", "the model plan fits inside the view") and the namespaced-package finding now PASS; the only red check at each size is the one that repeats the 2026-10-30 reader's hand-checked Y = 3.0 (camera now 4.5, -3), as predicted in the I-04 package.
- The journey updated for the camera frame: `browser-new/i04-bcf-deep-journey-camera-frame.mjs`, a derived copy with that one check changed to Y = -3.0 (diff kept in `drift/journey-updated-for-the-camera-frame.diff`): 42 of 42 at both sizes (`runs/fixed-camera-frame/`).
- The 2026-10-30 reader: `cited-cwd/.../verify/read_bcf_camera_frame.py` is a derived copy of `read_bcf.py` with the hand-checked Y changed to -3.0 and its message saying "journey updated for the camera frame" (diff kept, `drift/read_bcf-to-camera-frame-copy.diff`). The 2026-10-30 harness itself (`i04-bcf.mjs`, byte-identical, run from a folder tree so its hard-coded paths land here) passes UNCHANGED on the fix (`drift/cited-i04-bcf-on-the-fix.log`, exit 0); the derived reader PASSES on the three archives it wrote (`verify/bcf-reader-camera-frame.json`); the ORIGINAL reader now refuses them at exactly the Y assertion (4.5, -3.0 against 3.0), the expected and documented contradiction.
- NO BCF VIEWER WAS AVAILABLE. Nothing here shows a second application opening the viewpoint over its model; the evidence is arithmetic on two files the same app exported, plus the app's own captures.

## 2. BCF namespace declarations

Only `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"` and `xmlns:xsd="http://www.w3.org/2001/XMLSchema"` on a ROOT element (the Version, Markup or VisualizationInfo of a file) are accepted, and they are stored with the node so a re-export keeps them. Everything else is refused, each with a sentence that names the problem, shows a value from the file without markup and at most 60 characters, and never says "equals sign" (`bcfExchange.test.ts`, test "every other namespace is refused ..."; the app adds "No imported topic replaced the project store."):

| In the file | The refusal (abridged) |
|---|---|
| `xmlns:xsi` bound to a hostile URI (or to the xsd URI) | binds the namespace prefix "xsi" to "http://evil.example/ns"; only http://www.w3.org/2001/XMLSchema-instance is accepted for it |
| `xmlns:xsd` bound to the xsi URI (prefix collision) | binds the namespace prefix "xsd" to "...XMLSchema-instance"; only http://www.w3.org/2001/XMLSchema is accepted for it |
| another prefix bound to an allowed URI, or any other prefix | declares the namespace prefix "foo" for "..."; only xmlns:xsi and xmlns:xsd are accepted, on the root element |
| a default namespace | declares a default namespace ("..."); BCF markup declares none |
| a declaration on a nested element | declares the namespace prefix "xsi" on the nested element "Topic"; only the root element may declare |
| the same declaration twice | repeats an attribute |
| a prefixed attribute (xsi:schemaLocation) or element (bcf:Topic) | uses a namespace prefix; not read |
| a URI holding script markup | shown as "http://evil.example/?script?alert(1)?..." with no angle brackets |

Hostile-input controls kept and extended (`bcfExchange.test.ts`, "hostile-input controls stay refused"; green before AND after, `h0/b-namespace-red-before.log` shows them green on the unfixed code): a DOCTYPE with an entity in each of the three XML files ("declares entities"), an archive of 20 MB and one byte, a four-byte zip signature alone, the end-of-directory record of an empty zip alone, a package cut 40 bytes short, half a package; the existing tests (unsupported version, unsafe path, 22 empty bytes, entity declaration) and the adversarial file census (10 of 10) pass. Note: the Q-12 package's own controls are for drawings (SVG, DXF, DWG); these are their BCF equivalents. In the browser, the same I-04 journey's check "a package written with xml namespace declarations is accepted" (red on the tip, the app answered "BCF XML attribute is missing an equals sign") passes on the fix at both sizes. Limit: a file that USES an xsi-prefixed attribute (xsi:schemaLocation) is still refused, by design of this GO.

## 3. LandXML dir

`exportLandXml` now computes each line's `dir` from `Number(meters(point)) * 1000`, the same micrometre-rounded numbers it writes and the importer reads back; the importer's tolerance (about 1.5e-9 degrees) is NOT changed and the test asserts it. How the nine units were shown:

- Unit tests (23 of 23): per unit, three-decimal values in the unit, two oblique lines, import, export, the exported dir within 1.5e-9 degrees of the azimuth of the coordinates written beside it, the export re-imported through the importer's own direction check and coming back within half a micrometre. Red first for inch, foot, USSurveyFoot, yard; the five that never failed (millimeter, centimeter, meter, kilometer, mile) were green before and after.
- The nine-unit browser journey, run UNCHANGED (byte-identical copy, `cmp`) on the fix: 43 of 43 checks at desktop and 43 of 43 at tablet (86 of 86, `browser-new/i05-landxml-deep-fixed-*.json`, `runs/fixed/`): every unit imports, converts to the exact millimetres, exports, reads back independently within 5.1e-7 m, and the app's own export is accepted when offered back, including the four that were refused.
- The nine exports compared before and after (`tests/compare-landxml-exports.mjs`, `.out.txt`): millimeter, centimeter, meter, kilometer and mile are BYTE-IDENTICAL to the files the unchanged tip wrote (32 lines, none differ), which is how the five that always passed were shown to be untouched; inch, foot, USSurveyFoot and yard differ in exactly two lines each, the `<Line dir=...>` lines, by 1.0e-9 to 4.0e-7 degrees (the previously measured offsets); every coordinate, length, station start and TIN line is identical.

## 4. What this does not do

Not (b), (c) or (d) of the earlier lists: no tolerance loosened, TIN ids still renumbered, the import refusal still shown where it was, no second application or viewer installed or run. The fixed code was exercised in headless Chromium at two sizes; Jev review is pending and nothing here claims approval.

Captures: the I-04 journey keeps its `S4` captures per run, the I-05 journey its `X1` captures; the red logs are text. Every non-duplicate capture is also filed in the screenshot library (rows I-04 and I-05, labels camera-fix and landxml-fix).

Pin: Code commit `853f366a74a53e40ad725d526f2d28517be25ce9`. Code: `src/studio/architect/bcfExchange.ts`; `src/studio/architect/bcfExchange.test.ts`; `src/studio/architect/landXmlExchange.ts`; `src/studio/architect/landXmlExchange.test.ts`. Re-proof: `proof/growth/2026-11-10-bcf-camera-namespace-fix/README.md`.
