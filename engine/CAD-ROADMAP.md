# X-Ray CAD delivery map

The acceptance test is a project that survives revision. A designer can make a change, inspect its consequences across drawings, services and cost, reject the change or issue a reviewed version, then reopen it offline with AI disabled. The engine must explain every derived quantity and flag every missing input.

## Decide what owns each result

* **Python owns repeatable work.** Start with validated geometry, constraints, routing, recalculation, schedules, drawing generation and deterministic exports. Call a tested native library for exact solids or heavy spatial indexing when profiling demonstrates a need. Keep units, tolerances, revisions, stable identities and dependency tracking in the versioned model.
* **The editor owns interaction.** TypeScript handles snapping previews, forms, cameras, undo controls and review. WebGL renders the generated data. Preserve working calculators until cross-language fixtures prove parity. One operation produces a candidate model and a list of changes. An accepted operation commits once. A rejected or stale candidate cannot alter the project.
* **AI is optional.** It can translate a request into a proposed command or explain receipts. An unsigned command from a person, a script or an assistant uses the same checks. A quantity must come from a traceable calculation. Unknown dimensions stay unknown. Sample assumptions remain visible.
* **Treat saved projects as the source of truth.** Preserve original drawings, hashes and units. Track authored, inferred and verified values separately. Use local snapshots and explicit exports. No private plan is needed by a model provider to run the core tools.

## What to build and how to judge it

The middle column lists places to reuse code. It does not certify feature completeness. The last column is a proposed acceptance test.

| Area | Existing starting point | Next required proof |
| --- | --- | --- |
| Source capture and georeferencing | Python sources, plan_trace, scale, dimension_strings | Register a vector PDF, scan, DXF and IFC to the same levels. Compare control points to ground truth and refuse an ambiguous scale. |
| Desktop CAD drafting | Architectural curves, blocks, parameters and snaps | Round-trip constrained arcs, splines, hatches, arrays, dimensions, blocks, external references, layers, paper space and line weights. Inspect a plot and editable objects in a second reader. Report unsupported entities by ID. |
| Constraint and solid modelling | Python solid, wireframe and the authored model | Rebuild sketches, extrusions, booleans, sweeps, lofts, fillets, assemblies and mates from recorded inputs. Keep references stable after a dimension changes. Explain under- and over-constrained edits. |
| Architecture and BIM | Architectural levels, rooms, openings, stairs, slabs and sheets | Recreate the three-storey stress case with a straight and a turned stair, landings, headroom volumes, associative voids, one roof network and a skillion. Reconcile every opening tag and cut. |
| Building services | Python coordinate, HVAC networks and trade calculators | Use an actual multi-level model with risers, shafts, terminals, branches, maintenance zones, fittings and falls. Route in several priority orders. Compare manual and automated solutions, including unsolved cases. |
| Engineering and analysis | Structural, electrical, HVAC, plumbing and fire modules | Separate geometry from loads, circuit data, pressure, flow and calculations. Require explicitly sourced input sets and compare each result to an independently reviewed reference. Missing standards or inputs block the affected claim. |
| Civil, survey and infrastructure | LandXML exchange and geospatial survey | Round-trip datums, coordinate systems, surfaces, alignments, corridors, drainage and cut/fill. Compare sections and volumes against surveyed fixtures. |
| Coordination and change control | Clash reports, BCF, issue sets and revision comparison | Move one beam. Recompute only affected routes, surfaces, schedules and costs. Reopen each finding on the original IDs. Run a separate collision check on the exported result. Preserve waivers with author and reason. |
| Drawings and publishing | Architectural sheets, issued drawing PDFs, Python DXF | Regenerate dimensions, elevations, sections, details, schedules and title blocks from one revision. Compare a plotted issue against a frozen reference. Mark missing references and prevent stale issue. |
| Materials, estimating and procurement | Python quantity and rollup code, takeoff and pricing | Trace a priced line through waste, supplier, rate, tax, source and revision. Change one opening and reconcile the delta in materials, labour and gross versus net run lengths. Preserve the issued quote. |
| Manufacturing and fabrication | Manufacturing CAD, cut lists and nesting | Establish stock, kerf and tool constraints. Validate flat patterns, tolerances and waste. Simulate machining before any machine handoff. Keep machine control separate from CAD approvals. |
| Visualisation and site use | Source model, designed scene and walk mode | Compare a section, drawing, walkthrough and 3D exchange on the same revision. Test multi-floor circulation, clearances, daylight and material selections on real hardware. |
| Interchange and collaboration | IFC, DXF, BCF, archives, drawing register | Round-trip properties, units, object IDs and revision history in independent readers. Conflict-test simultaneous edits, interrupted writes and restore from backup. Expose any format losses before release. |
| Automation and extensibility | Python CLI, typed local protocols, desktop host, work records | Record a human workflow, substitute a new plan and replay it offline without prompts. Compare geometry hashes and bills of materials. Reject stale approvals, unsupported commands and untrusted script execution. |

## Delivery order

1. **Close the current design loop.** The local browser now supports [one editable set with review and route history](SERVICE-STUDIES.md). Extend it to linked zones, exportable project bundles and independent checks in a second reader. Put the same Python request behind the desktop host. Schema, geometry and schedule must agree between command line, browser and desktop.
2. **Solve the house benchmark.** Start with only the source plan in an empty project. Independently record calibration, height and alignment assumptions. Add actual associative L/U stairs, landing geometry, void and roof junctions. Test with a change to a level and check the openings, sheets and cost deltas.
3. **Solve the office benchmark.** The [synthetic eight-storey example](SERVICE-BATCH.md) tests ordered features with known outcomes. Next use eight storeys with independently surveyed services and a withheld set of clashes and blocked passages. Require the raw model, revision, run time, hardware, input assumptions, rejected paths, collision pairs and corrected output. Recheck with a separate reader. A visually convincing animation earns no accuracy credit.
4. **Expand by trade and site.** Pull scenarios from the [professional checklist](../PROFESSIONAL-A-Z-CHECKLIST.md) and its coverage register. Add a reproducible failing fixture before expanding any claimed capability. Test each discipline with and without AI.
5. **Benchmark before claiming leadership.** Use the same input files, trained operators, same deliverable and blind grading. Record wall time, active operator time, p95 edit latency, peak memory, rework, lost objects, false positives, missed planted conflicts and quantity error. A faster result with missing deliverables fails the comparison. Publish results per task, version and hardware.

Suggested release gates for the test corpus are zero unreported format losses, zero silent writes, zero missed planted hard clashes in the supported geometry, no stale issue or price after a revision, repeatable output hashes on the pinned runtime, and an explicit blocked result for every infeasible case. These are proposed gates. Full CAD parity and market leadership are unproven.

## Reference workflows

Use [AutoCAD drafting](https://www.autodesk.com/products/autocad/compare) for drawing workflows, [Revit](https://www.autodesk.com/products/revit/overview) for parametric building objects, [Civil 3D](https://www.autodesk.com/products/civil-3d/product-details) for civil design, [Navisworks](https://www.autodesk.com/products/navisworks/overview) for coordinated review and [Fusion](https://www.autodesk.com/uk/products/fusion-360/cnc-machining) for machining workflows. These vendor pages define comparison areas. No head-to-head performance measurements have been made here.
