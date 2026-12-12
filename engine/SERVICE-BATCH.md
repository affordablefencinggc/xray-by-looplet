# Coordinate ordered service zones offline

Run these commands from `engine/python` with Python 3.12. The example uses the standard library, a deterministic local router and synthetic coordinates. Choose fresh directories for each run.

```sh
python -B -m xray.service_batch_office --out office-inputs
python -B -m xray.service_batch office-inputs/office-A.json --out office-A
python -B -m xray.service_batch office-inputs/office-B.json --compare office-A/report.json --out office-B
python -B -m xray.service_batch_fixture --out review-copy.json
python -B -m unittest -v xray.test_service_batch
```

Revision B deliberately exits **3** because one endpoint is blocked. The [portable review](fixtures/cad/office-review.json) contains the two reports under `before` and `after`. It omits individual file manifests, zone links and generated obstacle aliases. Its comparison digest refers to the complete original A report. The test regenerates the review and compares every byte.

## What to check

The synthetic office has eight 3,600 mm storeys. Each has two overlapping routing zones. A 28,200 mm vertical run in an assumed empty shaft takes priority over the sixteen floor zones. Floor routes are separate point-to-point runs. The example assumes no connecting fittings or floor penetrations. The shaft is only a reserved volume.

| Result | A | B |
| --- | ---: | ---: |
| Routed services | 33 of 33 | 32 of 33 |
| HVAC centreline mm | 62,480 | 63,670 |
| Plumbing centreline mm | 90,040 | 90,040 |
| Electrical centreline mm | 56,000 | 56,000 |
| Fire category centreline mm | 58,400 | 51,100 |
| Total routed mm | 266,920 | 260,810 |

The fourth-floor east beam affects the overlapping west duct `L04-W/D1`, which goes from 7,810 to 9,000 mm. The seventh-floor exclusion `L07-E/TerminalBlock` obstructs `L07-E/F1`. That run had a 7,300 mm route in A and has no measured length in B. Comparing the 32 runs with lengths in both revisions gives **+1,190 mm**. The smaller B total reflects missing work. Treating it as a saving would be misleading.

## Input and priority

Use a JSON object with `schema` set to `xray.service-batch/v1`, a stable `id`, positive integer `revision`, `units` set to `mm` and an ordered `zones` array. Each zone carries its own `id` and a complete [single-zone request](SERVICES.md) under `request`. Keep all zones on one shared XYZ datum, with positive Z up. For a design-bound job, supply `--design plan.json` and the matching design ID and revision in every request.

- Batch and zone IDs follow the single-zone ID rules. Zone IDs must be unique ignoring case. Service IDs can repeat on different floors. Preserve the spelling of each `zone/service` label across revisions to compare the same run.
- All fixed obstacle boxes apply to overlapping zones regardless of order. For each later zone, every relevant leg accepted earlier acts as an obstacle. The clearance between two services uses the higher of the two specified clearances. Each half-size rounds up to a whole millimetre. Equality at the required gap is allowed.
- To retain the single-zone solver, each imported prior envelope expands by any difference between its larger clearance and the current one. A reported nearest gap is measured against this effective exclusion. The batch report resolves cross-zone aliases into readable labels such as `Shaft/R1#1` for the first leg. Each zone's `obstacleReferences` maps its short local IDs back to these labels.
- Earlier accepted routes stay fixed. A blocked or failed route reserves no space. Review all later results after an omission and rerun the whole batch after resolving it. A different priority order may work.

## Outputs and limits

Read the root `report.json` first. It is written last and lists SHA-256 hashes for every other output. The request, design and comparison hashes use sorted compact ASCII JSON followed by one LF. File hashes cover the exact output bytes. Each successful calculation has a `zone-<id>` directory with its effective request, report, schedule, SVG and available CAD files. The root DXF and GLB combine actual routed geometry and obstructions once, excluding the artificial clearance padding. CAD layers use safe shortened labels and GLB node metadata carries the full IDs.

The root `schedule.csv` includes every requested service. With `--compare`, supply a trusted earlier batch report for the same ID. `delta.csv` distinguishes added, removed, changed, status and unchanged rows, including a moved route of equal length. Only runs routed in both revisions have a numeric delta. Comparison checks identities and route lengths but does not attest the original design or authenticate an edited report.

Comparison checks the previous route geometry for immediate reversals and reconciles the reported counts, blocked and failed labels, status and lengths against individual rows. Changes describe route geometry, trade, waypoints, blockage and status. A clearance or bend-cost policy adjustment that leaves the route unchanged does not count as a changed path.

For a matching design, the batch report carries its ID, revision, excluded list counts and geometric scope from the engine. These counts refer to the shared design once across all zones. A failed design check never receives a verified reference.

| Exit | Meaning |
| --- | --- |
| 0 | Every run routed in the supplied geometry. |
| 3 | At least one route blocked. Review the reasons and terminal blockers. |
| 2 | Failed zone or invalid input, comparison, resource or file error. A zone failure is listed in a partial report when possible. Invalid shared obstructions or ambiguous IDs stop the batch before processing. |

The CLI accepts up to 64 zones, 8 MiB of batch input, 16 MiB of design data and 128 MiB of outputs. Each zone inherits the single-zone limits, including 32 services and 256 obstacles after adding nearby prior runs and model geometry. The router checks axis-aligned boxes. Imported design limitations in [SERVICES.md](SERVICES.md) still apply. These are centreline drafts for coordination. Sizing, system connectivity, hydraulic performance, wiring, fire coverage, wall and floor penetrations, construction suitability and compliance remain outside this calculation.
