# NEW-011 — Live plan trace with an estimated roof part

## Requirement and result

The active PDF must generate its own interactive model instead of defaulting to a prepared example. The traced plan now gains a separate selectable roof mesh. Readable roof pitch and form notes are used when available. If pitch is missing or contradictory, the model uses a clearly labelled 5:12 (22.6°) pitch estimate; the default form is an estimated hip roof. The roof is presentation geometry and never enters takeoff quantities.

The viewer renders the actual triangle mesh and its outline edges, rather than enclosing the roof in an axis-aligned box. Selecting it displays its estimate label and source notes. The roof footprint uses the traced wall envelope; complex intersections, framing and overhangs remain outside this estimate.

## Executed evidence

| Check | Result |
| --- | --- |
| `python -m unittest xray.test_plan_trace xray.test_plan_trace_protocol` | 73 passed |
| `node --experimental-strip-types --test src/studio/planTrace.test.ts src/studio/sourceModel.test.ts src/studio/liveWireframe.test.ts` | 14 passed |
| `npm run typecheck` | Passed |
| Targeted ESLint and `git diff --check` | Passed |
| End-to-end deterministic protocol run on `engine/fixtures/shed-manners-aline.pdf` | Automatically selected page 3 from 5 calibrated candidates; 428 wall runs, 35 openings, 464 objects, 4 roof faces; SHA-256 `9a98fdd29bbb36486082b6f1aaf7fc08bdb04c5fbe724acd6b6acae69a6f2cd9` |

The real-PDF run produced `Estimated hip roof · 5:12 (22.6°)` with `evidenceState: inferred`. Its source note says the pitch is an estimate and that the geometry is never used for quantities. Separate tests cover explicit degree and ratio notes, conflicting notes, source links on another sheet, compact-building roof generation, mesh bounds, viewer coordinate conversion, and the live-current-drawing default.

## Visual proof and remaining limits

The running X-Ray tab was checked at `http://localhost:8080/`. It currently has no plan loaded and displays an empty source-model state, so there is no honest screenshot of this roof in the app and no visual acceptance claim for the user's document. The existing Vite preview was left running. A screenshot and the user's different-document run remain pending until a source PDF is loaded in the preview.

This is an automatic approximate presentation model. It needs vector wall geometry and a verified page scale. It does not reconstruct complex roof intersections or generate quantities, certified dimensions, construction details or a takeoff. The source PDF currently visible in the browser was not loaded, replaced or modified by this task.

## Exact diff

The full exact code diff for this branch checkpoint is [estimated-roof-generation.diff](estimated-roof-generation.diff), SHA-256 `BD0AD45CBD1C75A799E8391E8F7DF94652B39B936146BABF7A730D726385C5B8`. It contains the automatic live-trace default and roof generation/viewer changes, with no generated image or prepared-building geometry copied into the implementation.
