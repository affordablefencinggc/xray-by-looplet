# C-01 and C-02: the two 2026-10-30 harnesses brought up to what changed on purpose, run on the tip, and what each row still lacks

Worker: w-editor (chat xray-engine-64). Date: 2026-11-07. Branch feature/editor-c01-c02-harness-1107, clone C:\repos\xray-engine-w-editor, from the integration tip `508132819` (wave 94). No source file was edited.
The chief's order (after wave 94): update the two harness copies (curves.mjs and review.mjs) as DERIVED copies with the exact diff kept and said loudly, assertions moved to the behaviour changed on purpose (the curve's name as the inspector heading; X-Ray's own marked polylines and clamped cubic splines come back as objects; the "Splines were read as straight segments" warning only for other splines), run them at both sizes on the tip and say whether the 16 checks go green and the others still hold; then read the C-01 and C-02 rows in full and say, analysis first, what acceptance boundary is still missing for each (file:line), whether it is proof only or a build, and what it would expire. Do not tick; report.
Nothing here ticks a row or edits the register. Jev review is pending. Synthetic designs and files only; headless Chromium; no production, native or hardware claim.

## 1. The harness update, said loudly: these are DERIVED copies, not the 2026-10-30 files

| File | Original (SHA-256) | Derived copy | Lines changed |
|---|---|---|---|
| `browser/curves.mjs` | `proof/growth/2026-10-30-c01-c02-polyline-spline/browser/curves.mjs` (`d8e9d85ad2065a2e05e6ade2e0a2bd6ecaa8f353784635a176aa66f6c00a34d2`) | `browser/curves.mjs` | 17 lines changed (+/-) |
| `browser/review.mjs` | `proof/growth/2026-10-30-review-findings-15-17/browser/review.mjs` (`046537dfa2cdd35df7bb807a1b466d4da3eff656b11148bef58fcfd36bfafbb3`) | `browser/review.mjs` | 23 lines changed (+/-) |

Each derived copy carries three kinds of change, all in the diffs (`browser/diffs/curves.mjs.diff`, `browser/diffs/review.mjs.diff`, quoted in section 6):
1. **The one click U-10 added** (`Layers > Move selection` now opens a preview whose Move button applies), the same line as in `proof/growth/2026-11-07-u10-ripple-curves` and `-review`.
2. **Assertions moved to what changed on purpose.** curves.mjs: the inspector text no longer starts with the curve's name (the name is the inspector's heading since `d30a1884d`), so the two regexes lose the `Polyline ` / `Spline ` prefix and the same check now also requires exactly one level-2 heading named Polyline / Spline; the exchange scenario now expects a changed drawing to bring back ONE polyline object (its four exact points, closed, its four edges not among the lines) and ONE spline object (six exact control points, tolerance 0.25, no straight pieces of it), and the import message to say that polylines X-Ray marked and splines in X-Ray's own form were read as objects and NOT to say "Splines were read as straight segments".
3. **review.mjs, finding 16 kept reachable.** The file now writes the finding's cubic as a DEGREE-4 SPLINE (the same curve, the Bezier points raised one degree: Q0 = P0, Qi = i/4 P(i-1) + (1 - i/4) Pi, Q4 = P3), because a clamped uniform cubic is X-Ray's own form and has been read as a spline object since `819fa38f0`: with the old file the finding's own code (the straight-piece flattening in `draftingCurves.ts`, which the harness's break targets) would never run. The original three assertions (the lines run end to end, within 1 mm of the true curve at 20,001 points, drawn on the plan) are unchanged and still measure that. Added: the import says "Splines were read as straight segments within 1 mm of the curve" for this foreign form and not the own-form sentence; the same cubic in X-Ray's own form is imported too and read as ONE spline object with its four control points and no lines, with the own-form sentence and without the "straight segments" one. That is the "warning only for other splines" coverage.
The expected-red mode of both copies was not re-run: every break definition still matches its source exactly once (read-only check, curves polyline and spline, review layers x2, spline, consistency x2), and the exchange break of curves.mjs was not checked.

## 2. Result on the tip (desktop 1280x800 and tablet 834x1112, headless Chromium, real clicks): do the 16 go green, and do the others still hold?

**Yes to both.** All 16 failing checks hold and every other check still holds, at both sizes, with 0 browser errors.

| Harness | Original plus the click, on the tip (baseline) | Derived copy, on the tip |
|---|---|---|
| curves.mjs | FAIL, 12 of 100 checks failed: polyline 24 of 25, spline 13 of 14, exchange 7 of 11 at each size (`proof/growth/2026-11-07-c01-c02-harness-baseline/browser/curves.out.txt`) | **PASS, 100 of 100** (polyline 25, spline 14, exchange 11 at each size; `browser/curves.out.txt`, `browser/curves.json`) |
| review.mjs | FAIL, 4 of 36 checks failed: layers 7 of 7, spline 0 of 2 (the scenario crashed after its first check), consistency 9 of 9 at each size (`...-baseline/browser/review.out.txt`) | **PASS, 46 of 46** (layers 7, spline 7, consistency 9 at each size; `browser/review.out.txt`, `browser/review.json`) |

The baseline on the tip fails exactly the 16 checks of the triage (`proof/growth/2026-11-07-u10-naming-ripple/README.md`): nothing the later waves changed added a failure. Evidence commit `508132819`, source status clean, for both runs.
The 88 checks of curves.mjs and the 32 of review.mjs (layers and consistency) that were not touched hold unchanged. The review spline scenario now runs to its end (7 checks; the original reached 2 before it crashed).

What the eight updated checks (each at both sizes) recorded:

| # | Derived check | Where | What it recorded at desktop |
|---|---|---|---|
| 1 | the inspector names it and its length (polyline) | curves.mjs:115 (was :114) | text starts "4 points . 7,400 mm long . closed" and exactly one level-2 heading "Polyline" |
| 2 | the inspector says cubic, within 1 mm (spline) | curves.mjs:208 (was :206) | text starts "6 control points . 6,557.9 mm long . cubic, within 1 mm" and exactly one heading "Spline" |
| 3 | a changed drawing brings X-Ray's own polyline and spline back as ONE polyline object and ONE spline object, and the rest as lines | curves.mjs:277 (was :275) | `{ polylines: 1, splines: 1, lines: 247 }` |
| 4 | the polyline came back as ONE closed polyline of its four exact points, its edges not among the lines | curves.mjs:278 (was :276) | points `[500.5,-1100.25] [3500,-1100.25] [3500,-400.5] [500.5,-400.5]`, closed |
| 5 | the spline came back as ONE spline of its six exact control points, tolerance 0.25, no straight pieces | curves.mjs:283 (was :281) | control points `[12000,2500] ... [18500,2000]`, tolerance 0.25, pieces 0 |
| 6 | and the import says so (own-form sentences, not "straight segments") | curves.mjs:285 (was :282) | "Polylines X-Ray marked as its own were read as polylines; ..." and "Splines in X-Ray's own form (a cubic with clamped uniform knots) were read as splines with their control points." |
| 7 | the spline is read as straight lines, more than two (a degree-4 file: the same curve, not X-Ray's own form) | review.mjs:171 (was :167) with the writer at :67-68 | 4 lines, run end to end from (0, 0) to (1000, 0), worst distance to the true curve 0.372 mm at t 0.1181 (limit 1 mm), all four drawn on the plan |
| 8 | (added) the import says "Splines were read as straight segments ..." for that spline and not the own-form sentence; the same cubic in X-Ray's own form is ONE spline object with four control points and no lines, with the own-form sentence | review.mjs:179, :188, :189 | the foreign spline's sentence verbatim; the own-form spline `[0,0] [333.33,3.52] [666.67,-3.52] [1000,0]` tolerance 1 (the file gives none) |
(The crash check, "the scenario ran to its end", of the baseline is gone because the scenario now ends.)

**The updated assertions are live (red proof).** Four deliberate breaks of the NEW behaviour, each put in once and restored byte for byte (`git status -- src` empty afterwards), at desktop, on the red copies in `proof/growth/2026-11-07-c01-c02-harness-red/browser/` (the derived copies with only their break tables replaced; `curves.red.poly.out.txt`, `curves.red.spline.out.txt`, `review.red.out.txt` and the JSON beside them). **All four were caught.** curves.mjs exchange against "readPolylineObject reads nothing" (a changed drawing no longer brings X-Ray's polyline back as an object): 8 of 11 held, checks 3, 4 and 6 above fail; against "readSplineObject reads nothing": 8 of 11 held, checks 3, 5 and 6 fail. review.mjs spline against "readSplineObject reads nothing": 5 of 7 held, the two own-form checks fail; against the harness's own break of finding 16 ("a piece is accepted on three sample points"): 5 of 7 held, "read as straight lines, more than two" and "within 1 mm of the true curve" fail, which shows the update kept finding 16's code reachable. The original three break targets of both harnesses still match their sources exactly once (read-only check), so their own expected-red modes would still run; I did not re-run them.

## 3. C-01 "Lines, polylines, arcs and circles": "Exact coordinates survive save and CAD exchange." (partial)

I read the whole row (the 2026-09-10 assessment, the 2026-10-30, wave 32, wave 42 and wave 94 updates). Analysis first: which part of the sentence each route proves today, then what is missing.

| Route the sentence names | Lines | Circles, arcs | Polylines | Evidence |
|---|---|---|---|---|
| Save (this device) and reload | not shown for these kinds | not shown | not shown | no journey or test I could find draws these objects, reloads the page and compares; the design is saved as JSON, so very likely true, but unproved |
| Project backup and restore | not shown | not shown | not shown | no unit test and no journey I could find names polylines or splines in a backup or its restore (`projectBackup.ts`, `backupRestorePreflight.ts` do not mention them; the design travels as JSON, so very likely true, but unproved) |
| DXF, the same file back (hash-bound) | exact, ids restored | exact, ids restored | exact, bit for bit | `architect.test.ts` "DXF parametric round trip preserves stable IDs"; curves.mjs "the unchanged file restores ... bit for bit" |
| DXF changed in CAD, then imported | **exact: 0 difference** | **exact: 0 mm; arc angles 0 rad modulo a full turn** (the file's angles come back as -5.969 for 0.314: the same arc) | X-Ray's own (marked): ONE polyline with exact vertices (curves.mjs:278, `dxfPolylineMark.test.ts:66`); any other LWPOLYLINE: separate exact lines (`dxfPolylineMark.test.ts:86`); a polyline with a bulge: SKIPPED | the unit-level probe `probes/changed-dxf-exactness.ts` (awkward decimals: 12345.678901, 321.987654 ...; output next to it); the journey above |
| DWG | not shown | not shown | not shown | `cadTransport.ts:9` `desktopCad()` is true only inside the Windows desktop app (Tauri); in a browser `:14` and `:39` say "DWG conversion is available in the Windows desktop app. Use DXF on the web." and `ArchitectCadExchange.tsx:180, :366-381, :410-435, :525-526` show the button off; the app's own DWG notice (`conversionReport.ts:106-113`) says the translator is local and that whether it keeps a spline (or a block) has not been checked |
| IFC | not carried | not carried | not carried | `conversionReport.ts:56` counts "drafted lines, circles, arcs, polylines and splines" as not carried; `ifc.ts` writes the building elements (its one IFCPOLYLINE, `ifc.ts:84`, is the closed outline of an element's profile, not a drawn line or curve) |

### What is still missing for C-01 (each with file:line, the kind of work, and what it would expire)

"Expire" means the ticked rows whose Code lists name a file the work would change (`proof-expiry --register`), and the package rows of `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` that list it.

| # | Boundary | file:line | Kind | Would expire |
|---|---|---|---|---|
| a | **IFC does not carry drafting geometry** | `conversionReport.ts:56` (the notice), `ifc.ts` (no curve entities) | a DECISION first: say in the register that IFC carries the building model and not 2D drafting (then no work), or a BUILD: IfcAnnotation with IfcPolyline, IfcCircle, IfcTrimmedCurve in `ifc.ts` (its numbers go through `num` at 6 decimals) plus the notice and a read-back by an IFC reader (none is installed: ask Daniel) | no ticked row: `ifc.ts` is listed by I-04 (partial) only and `conversionReport.ts` by no row |
| b | **DWG** | `cadTransport.ts:9-14, :39`; `ArchitectCadExchange.tsx:180, :366-381, :410-435` | PROOF ONLY, but only in the Windows desktop app with the local translator (the installed-app verification is a known blocker, Q-13); not a code change; no web proof is possible | nothing |
| c | **A polyline another program drew, or one whose mark a CAD application drops, is lines** | `exchange.ts:263-267` (the marked ones are objects at `:264-266`; `:267` every other LWPOLYLINE is lines) | the DECISION is recorded (`proof/growth/2026-10-31-c01-polyline-mark/README.md` Limits: "That is the decision, not a gap to close here"): the coordinates DO survive, as exact separate lines; what does not survive is the object. A CAD round trip of the mark needs a CAD application (none available): PROOF ONLY when one is. Reading foreign polylines as objects would be a BUILD in `exchange.ts:263-267` and `dxfCurves.ts:32-38` | a build: `exchange.ts` C-05 C-06 C-10 I-01, `dxfCurves.ts` I-01 (ticked); package rows: none |
| d | **A polyline with a bulge (arc segments) is skipped, so its coordinates do not survive at all** | `exchange.ts:268-271` ("Bulged polylines skipped; explode these curves in CAD before importing.", at `:269`); `dxfCurves.ts` (a marked one with a bulge is read as it always was) | NOT named in the register row: a real gap against "exact coordinates survive CAD exchange" for foreign drawings. BUILD (read the bulge as an arc or flatten it within a tolerance) or DECISION (keep, and name it in the row) | a build: as c |
| e | **save and reload; backup and restore; a changed drawing in inches, feet or metres** | persistence in the design store; `exchange.ts:240` (the unit factors: `{ 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 }`) | PROOF ONLY, cheap: one more scenario in a derived curves journey (draw or seed with awkward numbers, reload and compare; back up, restore, compare) and a unit probe for the unit factors | nothing |

What stops a tick: a and b cannot be closed by proof alone (a needs a decision or a build, b needs the desktop environment), and d is an unnamed gap. c is a decision already taken.

## 4. C-02 "Splines and curves": "Control points and curve tolerance survive supported exchanges." (partial)

I read the whole row (the 2026-10-30, wave 32, wave 39 and wave 41 updates and the wave 94 triage). "Supported exchanges" decides this row: the exchanges that carry a spline today are the DXF (X-Ray's own form), the project's own saves and the issue snapshots (`2026-10-30-issue-snapshots`); IFC does not (`conversionReport.ts:56`), GeoJSON does not (`exchangeReports.ts:19-33`: "only straight two-point lines are exported; curves and multi-point lines are left out"); LandXML I did not check; DWG is the desktop translator, and the app's own DWG notice (`conversionReport.ts:113`) says that whether it keeps a SPLINE as a spline "has not been checked".

What the updated journeys now prove that they did not before (this delivery): through a CHANGED drawing, X-Ray's own spline comes back as one spline object with its six control points exact and its tolerance 0.25 (curves.mjs:283), and a spline that is not X-Ray's form comes back as straight pieces within 1 mm, 0.372 mm worst, with the "straight segments" sentence (review.mjs:171-179); before, the control points and the tolerance were proved through a changed drawing only by unit tests (`dxfSplineImport.test.ts:33-85`) and the 2026-10-31 package.

### What is still missing for C-02

| # | Boundary | file:line | Kind | Would expire |
|---|---|---|---|---|
| a | **A spline that is not X-Ray's form is pieces or left out** (other knots, other degree, rational, fit points only, closed or periodic, fewer than 4 or more than 200 control points) | `dxfCurves.ts:102-110` (`readSplineObject` returns nothing), `:113-122` (`readSpline`: rational and fit-point splines are named and left out at `:114` and `:116`), `exchange.ts:307-318`; the model holds only a cubic with clamped uniform knots, 4 to 200 points: `draftingCurves.ts:11-15` | a DECISION first: define "supported" as X-Ray's own form (the proof exists, the row's wording changes, no work). A BUILD to carry a general B-spline (degree, knots, weights) is the widest change in this lane: the model schema, drawing, the inspector, both DXF directions | `model.ts` C-05 C-06 C-10 I-10 R-03; `drawing.ts` C-06 C-07 C-10; `exchange.ts` C-05 C-06 C-10 I-01; `dxfCurves.ts` I-01; `ArchitectCadExchange.tsx` I-01 I-10 (ticked); package rows C-12, C-13 (`drawing.ts`, `model.ts`) and Q-07 (`ArchitectCadExchange.tsx`) |
| b | **IFC and GeoJSON do not carry a spline** (LandXML not checked) | `conversionReport.ts:56`; `exchangeReports.ts:19-33` | a DECISION (say in the row that these are not supported exchanges for curves; the notices already say so) or a BUILD (IfcBSplineCurveWithKnots; GeoJSON has no spline) | none ticked for `ifc.ts` (I-04 partial); `exchangeReports.ts` I-14 (partial) |
| c | **DWG** | `cadTransport.ts:9-14, :39`; `ArchitectCadExchange.tsx:180, :366-381`; `conversionReport.ts:113` (the app's own "has not been checked") | PROOF ONLY in the Windows desktop app (as C-01 b): export the spline to DWG and read it back with a DWG reader | nothing |
| d | **save and reload; backup and restore; a changed drawing in other units** | as C-01 e | PROOF ONLY, cheap | nothing |
| e | not in the sentence: weights, closed and periodic splines are not offered; snaps are the two ends only | `draftingCurves.ts`; the snap code | features, listed in the row's Remaining | not proposed |

What stops a tick: the owner defining "supported exchanges" (a, b); then the proof-only items (d) and, if DWG counts as supported, the desktop environment (c).

## 5. What I would do next, in order (nothing built, nothing ticked)

1. Proof only, no expiry, no decision needed: one derived scenario for both rows (reload, backup and restore, units) and the unit probe for units. It closes C-01 e and C-02 d.
2. Decisions for the chief's owner list (each changes what the rows can claim): (i) is IFC expected to carry 2D drafting (C-01 a, C-02 b)? (ii) should a polyline with a bulge be read (C-01 d) and a foreign LWPOLYLINE become an object (C-01 c)? (iii) does "supported exchanges" in C-02 mean X-Ray's own form (C-02 a)?
3. Environment: DWG in the Windows desktop app (C-01 b, C-02 c), with the installed-app verification that is already a known blocker.
4. Builds only after the decisions: C-01 d (bulge) is the smallest real gap (`exchange.ts` and `dxfCurves.ts`: four ticked rows to re-prove, C-05, C-06, C-10 and I-01); the IFC build touches no ticked row but needs a reader that is not installed.

## 6. The diffs

### curves.mjs

```diff
--- 2026-10-30-c01-c02-polyline-spline/browser/curves.mjs	2026-10-30 08:26:49.318162900 +1000
+++ 2026-11-07-c01-c02-harness/browser/curves.mjs	2026-11-07 13:34:28.510647200 +1000
@@ -4,7 +4,8 @@
 //   spline    the Spline tool: control points picked and finished with Enter; the inspector takes exact millimetres and a tolerance; the curve drawn is within that tolerance of the true B-spline (checked here
 //             with an independent evaluation of the curve against the marks on the page); the least is kept; the spline's two ends snap and its inner control points do not
 //   exchange  the DXF holds the polyline as one LWPOLYLINE with its vertices exact and the spline as one SPLINE with its control points, knots and tolerance, the unchanged file restores both, a changed file
-//             reads the polyline as separate exact lines and the spline as pieces within a millimetre, and the IFC export says it does not carry them
+//             brings X-Ray's own marked polyline back as one polyline and X-Ray's own cubic spline as one spline (DERIVED COPY 2026-11-07: the 2026-10-30 file expected separate lines and pieces; that changed on purpose
+//             in C-01 and C-02 on 2026-10-31), and the IFC export says it does not carry them
 // Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks are real pointer events; typing is real keyboard input.
 //
 //   node curves.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
@@ -111,7 +112,7 @@
     let { poly, p } = await t.only();
     check("four clicks and Close polyline make one polyline of four points, closed, selected", p.polylines.length === 1 && poly.points.length === 4 && poly.closed === true && (await selectionText(page)) === "Selected: 1 polyline", { points: poly?.points.length, selection: await selectionText(page) });
     check("its points are where the clicks were, to the pixel the plan is drawn at (within 20 mm)", [[500, -1100], [3500, -1100], [3500, -400], [500, -400]].every((c, i) => distance(c, poly.points[i]) < 20), poly.points);
-    check("the inspector names it and its length", /^Polyline 4 points . [\d,.]+ mm long . closed/.test(await t.text()), (await t.text()).slice(0, 80));
+    check("the inspector names it and its length", /^4 points . [\d,.]+ mm long . closed/.test(await t.text()) && (await page.getByRole("heading", { level: 2, name: "Polyline", exact: true }).count()) === 1, { text: (await t.text()).slice(0, 80), headings: await page.getByRole("heading", { level: 2, name: "Polyline", exact: true }).count() });
     for (const [i, [x, y]] of POLY.entries()) await t.setPoint(`Point ${i + 1}`, x, y);
     ({ poly, p } = await t.only());
     check("typed into the inspector, every point is stored to the digit: 500.5, -1100.25 / 3500, -1100.25 / 3500, -400.5 / 500.5, -400.5", JSON.stringify(poly.points) === JSON.stringify(POLY), poly.points);
@@ -172,6 +173,7 @@
     await typeInto(page, layers.getByLabel("New layer name"), "Drafting"); await press(page, layers.getByRole("button", { name: "Add layer", exact: true }));
     await chooseTool(page, "Select"); await dragPlan(page, [-300, -1500], [4000, -300]);
     await press(page, layers.getByRole("button", { name: "Move selection", exact: true }));
+    await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true }));
     p = await storedProject(page);
     const drafting = p.drawingLayers.find((l) => l.name === "Drafting");
     check("the polyline is on the layer Drafting, like any object", p.polylines[0].layerId === drafting.id);
@@ -203,7 +205,7 @@
     await t.draw("Spline", CLICKED, "Enter");
     let { spline, p } = await t.only();
     check("six clicks and Enter make one spline of six control points, selected", p.splines.length === 1 && spline.controlPoints.length === 6 && (await selectionText(page)) === "Selected: 1 spline", { n: spline?.controlPoints.length, selection: await selectionText(page) });
-    check("the inspector says cubic, within 1 mm", /^Spline 6 control points . [\d,.]+ mm long . cubic, within 1 mm/.test(await t.text()), (await t.text()).slice(0, 90));
+    check("the inspector says cubic, within 1 mm", /^6 control points . [\d,.]+ mm long . cubic, within 1 mm/.test(await t.text()) && (await page.getByRole("heading", { level: 2, name: "Spline", exact: true }).count()) === 1, { text: (await t.text()).slice(0, 90), headings: await page.getByRole("heading", { level: 2, name: "Spline", exact: true }).count() });
     for (const [i, [x, y]] of CPS.entries()) await t.setPoint(`Control point ${i + 1}`, x, y);
     ({ spline, p } = await t.only());
     check("typed into the inspector, every control point is stored to the digit", JSON.stringify(spline.controlPoints) === JSON.stringify(CPS), spline.controlPoints);
@@ -272,14 +274,15 @@
     const edited = file.text.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n");
     await importDxf(page, { name: "architect-design-curves-edited.dxf", mimeType: "application/dxf", buffer: Buffer.from(edited) });
     const q = await storedProject(page), key = (a, b) => `${a[0] + 0},${a[1] + 0}>${b[0] + 0},${b[1] + 0}`, have = new Set(q.lines.map((l) => key(l.a, l.b)));
-    check("a changed drawing is read as geometry: no polyline and no spline object, only lines", (q.polylines ?? []).length === 0 && (q.splines ?? []).length === 0 && q.lines.length > 20, q.lines.length);
-    check("the polyline came back as its four separate lines, exact", POLY.every((a, i) => { const b = POLY[(i + 1) % 4]; return have.has(key(a, b)) || have.has(key(b, a)); }), POLY.map((a, i) => key(a, POLY[(i + 1) % 4])));
+    check("a changed drawing brings X-Ray's own polyline and spline back as ONE polyline object and ONE spline object, and the rest (the design's outlines, the added line) as lines", (q.polylines ?? []).length === 1 && (q.splines ?? []).length === 1 && q.lines.length > 20, { polylines: (q.polylines ?? []).length, splines: (q.splines ?? []).length, lines: q.lines.length });
+    check("the polyline came back as ONE closed polyline of its four exact points, and its four edges are not among the lines", JSON.stringify(q.polylines?.[0]?.points) === JSON.stringify(POLY) && q.polylines?.[0]?.closed === true && POLY.every((a, i) => { const b = POLY[(i + 1) % 4]; return !have.has(key(a, b)) && !have.has(key(b, a)); }), q.polylines?.[0]);
     const known = new Set([...POLY.map((a, i) => key(a, POLY[(i + 1) % 4])), ...POLY.map((a, i) => key(POLY[(i + 1) % 4], a)), key(design.section.a, design.section.b), key([100, -100], [200, -100])]);
     const pieces = q.lines.filter((l) => !known.has(key(l.a, l.b)) && l.a[0] >= 11000 && l.b[0] >= 11000);
     const samples = curveSamples(CPS);
     const worst = pieces.reduce((m, l) => Math.max(m, nearestOnCurve(samples, [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]), nearestOnCurve(samples, l.a), nearestOnCurve(samples, l.b)), 0);
-    check("the spline came back as straight pieces, every end and every middle within 1 mm of the true curve", pieces.length > 8 && worst <= 1.05, { pieces: pieces.length, worst });
-    check("and the import says so", /Splines were read as straight segments within 1 mm of the curve/.test(await page.locator(".arch-saved").innerText()), (await page.locator(".arch-saved").innerText()).slice(0, 120));
+    check("the spline came back as ONE spline of its six exact control points with tolerance 0.25, and no straight pieces of it are among the lines", JSON.stringify(q.splines?.[0]?.controlPoints) === JSON.stringify(CPS) && q.splines?.[0]?.tolerance === 0.25 && pieces.length === 0, { spline: q.splines?.[0], pieces: pieces.length, worst });
+    const said = await page.locator(".arch-saved").innerText();
+    check("and the import says so: the polylines X-Ray marked and the splines in X-Ray's own form were read as objects, and it does not say 'straight segments' (that sentence is only for other splines)", /Polylines X-Ray marked as its own were read as polylines/.test(said) && /Splines in X-Ray's own form \(a cubic with clamped uniform knots\) were read as splines with their control points/.test(said) && !/Splines were read as straight segments/.test(said), said.slice(0, 320));
     // IFC: named as not carried.
     await press(page, page.getByRole("button", { name: "Load demonstration", exact: true }));
     await page.getByRole("button", { name: "Confirm design change" }).click().catch(() => {}); await page.waitForTimeout(1500);
```

### review.mjs

```diff
--- 2026-10-30-review-findings-15-17/browser/review.mjs	2026-10-31 00:03:49.322846200 +1000
+++ 2026-11-07-c01-c02-harness/browser/review.mjs	2026-11-07 13:35:12.546542700 +1000
@@ -3,7 +3,8 @@
 //   layers      (15) the finding's DXF: three layers whose names agree in their first 60 characters (A shown, B frozen, C locked), one line on each, imported through Import DXF: three layers in the
 //               Layers panel, each line on its own, B's hidden and not drawn, C's locked, A's drawn; names at most 60 characters and kept apart (A keeps its first 60, B and C end _2 and _3)
 //   spline      (16) the finding's cubic at a thousandth of its size (1000 mm long, 1.016 mm from its chord at most) in a DXF SPLINE, imported: the lines the design draws for it stay within the import
-//               tolerance of 1 mm of the true curve, computed here, and run from its start to its end
+//               tolerance of 1 mm of the true curve, computed here, and run from its start to its end. DERIVED COPY 2026-11-07: the file now writes the same curve as a DEGREE-4 SPLINE (not X-Ray's own form), because
+//               since 2026-10-31 (C-02) a clamped uniform cubic is read as ONE spline object and only any other SPLINE as straight pieces; the same cubic in X-Ray's own form is imported as well and read as a spline
 //   consistency (17) Wall 2 on a layer Existing that is hidden when the drawing set is issued, shown since: Checks > Evidence & exports counts the layer shown differently; with the layer table
 //               taken out of the saved issue (as a wave-28 issue has it) the check says the drawing layers were not measured, in a note, and never that the sheets still show the model
 // Headless Chromium at desktop 1280x800 and tablet 834x1112.
@@ -62,8 +63,11 @@
 const NAME_B = "X".repeat(58) + "_2", NAME_C = "X".repeat(58) + "_3";
 /** The finding's cubic, x = 1,000,000 t and y = 2112 t (1 - t) (t - 1/2), at a thousandth of its size: 1000 mm long, at most 1.016 mm from its chord, against the import tolerance of 1 mm. */
 const SPLINE_FILE = [[0, 0], [1000 / 3, -3.52], [2000 / 3, 3.52], [1000, 0]];
-const splineDxf = () => asDxf([{ name: "0" }], [["0", "SPLINE", "8", "0", "100", "AcDbSpline", "70", "8", "71", "3", "72", "8", "73", "4", ...[0, 0, 0, 0, 1, 1, 1, 1].flatMap((k) => ["40", String(k)]),
-  ...SPLINE_FILE.flatMap(([x, y]) => ["10", String(x), "20", String(y), "30", "0"])].join("\n")]);
+/** The same curve as a degree-4 B-spline: the cubic's Bezier points raised one degree (Q0 = P0, Qi = i/4 P(i-1) + (1 - i/4) Pi, Q4 = P3), knots 0 0 0 0 0 1 1 1 1 1. Not X-Ray's own form, so the import reads it as straight pieces. */
+const ELEVATED = [0, 1, 2, 3, 4].map((i) => [0, 1].map((k) => (i === 0 ? SPLINE_FILE[0][k] : i === 4 ? SPLINE_FILE[3][k] : (i / 4) * SPLINE_FILE[i - 1][k] + (1 - i / 4) * SPLINE_FILE[i][k])));
+const splineDxf = (form = "elevated") => asDxf([{ name: "0" }], [["0", "SPLINE", "8", "0", "100", "AcDbSpline", "70", "8", ...(form === "own" ? ["71", "3", "72", "8", "73", "4"] : ["71", "4", "72", "10", "73", "5"]),
+  ...(form === "own" ? [0, 0, 0, 0, 1, 1, 1, 1] : [0, 0, 0, 0, 0, 1, 1, 1, 1, 1]).flatMap((k) => ["40", String(k)]),
+  ...(form === "own" ? SPLINE_FILE : ELEVATED).flatMap(([x, y]) => ["10", String(x), "20", String(y), "30", "0"])].join("\n")]);
 /** The true curve in the design's coordinates (the design's y runs south, the file's north), as a cubic Bezier: the four control points of a clamped cubic with one span. */
 const curveAt = (t) => { const p = SPLINE_FILE.map(([x, y]) => [x, -y]), u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1].map((k) => w.reduce((s, wi, i) => s + wi * p[i][k], 0)); };
 const toSegment = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy, t = len2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / len2)) : 0; return Math.hypot(q[0] - (a[0] + t * dx), q[1] - (a[1] + t * dy)); };
@@ -161,9 +165,9 @@
     const t = tools(page);
     await t.start();
     const file = splineDxf();
-    keepFile("finding-16-spline.dxf", Buffer.from(file), "the finding's cubic at a thousandth of its size as one SPLINE: 1000 mm long, 1.016 mm from its chord at most");
+    keepFile("finding-16-spline.dxf", Buffer.from(file), "the finding's cubic at a thousandth of its size as one degree-4 SPLINE (the same curve; not X-Ray's own form): 1000 mm long, 1.016 mm from its chord at most");
     await importDxf(page, { name: "finding-16-spline.dxf", mimeType: "application/dxf", buffer: Buffer.from(file) });
-    const q = await t.stored(), segments = q.lines.map((l) => [l.a, l.b]);
+    const q = await t.stored(), segments = q.lines.map((l) => [l.a, l.b]), saidFirst = await page.locator(".arch-saved").innerText();
     check("the spline is read as straight lines, more than two", segments.length > 2, segments.length);
     const ordered = segments.every((s, i) => i === 0 || sameXY(s[0], segments[i - 1][1]));
     check("the lines run end to end from the curve's start (0, 0) to its end (1000, 0)", ordered && sameXY(segments[0][0], [0, 0]) && sameXY(segments.at(-1)[1], [1000, 0]), { first: segments[0]?.[0], last: segments.at(-1)?.[1], ordered });
@@ -172,9 +176,17 @@
     check("everywhere along the true curve (20,001 points, computed here) the drawn lines are within the import tolerance of 1 mm", worst <= 1, { worstMm: Math.round(worst * 1e6) / 1e6, atT: where, lines: segments.length });
     const drawn = (await Promise.all(q.lines.map((l) => marksOf(page, l.id)))).filter((n) => n > 0).length;
     check("the plan draws every one of those lines", drawn === q.lines.length, { drawn, lines: q.lines.length });
+    check("the import says the spline was read as straight segments within 1 mm of the curve, and does not say it was read as a spline of X-Ray's own form (DERIVED COPY check)", /Splines were read as straight segments within 1 mm of the curve/.test(saidFirst) && !/Splines in X-Ray's own form/.test(saidFirst), saidFirst.slice(0, 300));
     await t.fit();
     await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
     await shot(page, vp.name, "02-spline-imported.png", "the imported spline drawn as its lines: at this scale a straight metre, the 1 mm bend is far below a pixel; the check above measures it");
+    // DERIVED COPY: the same cubic in X-Ray's own form (degree 3, clamped uniform knots) is read as ONE spline object, with the sentence that says so and without the 'straight segments' sentence (which is only for other splines).
+    const own = splineDxf("own");
+    keepFile("finding-16-spline-own-form.dxf", Buffer.from(own), "the same cubic in X-Ray's own form: degree 3, clamped uniform knots, four control points");
+    await importDxf(page, { name: "finding-16-spline-own-form.dxf", mimeType: "application/dxf", buffer: Buffer.from(own) });
+    const r = await t.stored(), saidOwn = await page.locator(".arch-saved").innerText();
+    check("the same cubic in X-Ray's own form is read as ONE spline object with its four control points (y turned) and no lines (DERIVED COPY check)", (r.splines ?? []).length === 1 && r.lines.length === 0 && r.splines[0].controlPoints.length === 4 && r.splines[0].controlPoints.every(([x, y], i) => Math.abs(x - SPLINE_FILE[i][0]) < 1e-9 && Math.abs(y + SPLINE_FILE[i][1]) < 1e-9), r.splines?.[0]);
+    check("and the import says so, without the 'straight segments' sentence (DERIVED COPY check)", /Splines in X-Ray's own form \(a cubic with clamped uniform knots\) were read as splines with their control points/.test(saidOwn) && !/Splines were read as straight segments/.test(saidOwn), saidOwn.slice(0, 300));
   },
 
   async consistency({ page, vp, check }) {
@@ -186,6 +198,7 @@
     await press(page, t.layers.getByRole("button", { name: "Add layer", exact: true }));
     await t.pick(wall2.id);
     await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true }));
+    await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true }));
     await press(page, t.layers.getByRole("button", { name: "Hide layer Existing", exact: true }));
     let p = await t.stored();
     const existing = p.drawingLayers?.find((l) => l.name === "Existing");
```

## What I opened

Desktop `01-polyline-drawn.png` (the closed polyline above the building, selected, "4 points . 7,398.5 mm long . closed", its four points typed to the digit; the heading is above the card's scroll in this capture, so the heading check is the numeric one), tablet `03-spline-drawn.png` (the spline east of the building, its six control points in the inspector) and desktop `02-spline-imported.png` (the imported degree-4 spline as its four lines: at this scale a straight metre, the design named "Imported DXF reference geometry"). Not opened: the other captures (the layer, checks and IFC-notice ones are unchanged steps of the old journeys) and the red captures. The new checks are text and number checks read from the stored design and the page, recorded in the evidence JSON (section 2).

## What I ran, read and relied on

Ran: the two original-plus-click copies (baseline) and the two derived copies at both sizes; the four red proof runs of the new assertions (the red copies); a unit-level probe (`probes/changed-dxf-exactness.ts`); read-only checks that the harnesses' breaks still match their sources.
Read: `PROFESSIONAL-A-Z-CHECKLIST.md` rows C-01 and C-02 (every update), `proof/growth/2026-10-30-c01-c02-polyline-spline/browser/curves.mjs` (whole), `proof/growth/2026-10-30-review-findings-15-17/browser/review.mjs` (the spline and layers parts), `exchange.ts` (the DXF import), `dxfCurves.ts`, `draftingCurves.ts` (limits), `cadTransport.ts`, `ArchitectCadExchange.tsx` (DWG), `conversionReport.ts` and `exchangeReports.ts` (the IFC and other reports), `ifc.ts`, the Limits of `2026-10-31-c01-polyline-mark` and `2026-10-31-c02-spline-import`.
Relied on: the app and the page's own modules as they are on the tip; the earlier triage (`proof/growth/2026-11-07-u10-naming-ripple/README.md`).
