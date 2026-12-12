# Service route studies

In the local X-Ray web preview, choose **Design → Sketch & redesign → Coordinate services**.

## Compare a change

* **8-storey office** displays precomputed Python output. Select any level to see both plans, or use the two finding buttons. L04 shows the duct detour. L07 shows a blocked terminal. The +1,190 mm comparison includes only the 32 paths measured in both revisions. The office uses synthetic inputs. [Reproduce the office](SERVICE-BATCH.md) and inspect the report for each zone.
* **Study example** runs an editable synthetic room through the local Python server. Change a route or add a waypoint, calculate and inspect the 3D boxes. This detached example cannot be saved as project geometry.

## Save a design study

1. Choose **Current design**. Replace the starter zone, service IDs, endpoints, sizes and manual obstacles with whole millimetres for the open model. X and Y are plan coordinates. Z is elevation above the project datum. Earlier rows have priority.
2. Add up to eight intermediate points per route with **Add waypoint**. Replace each suggested midpoint as needed. The centreline must visit the points in order, including pins on straight legs. Every point must be distinct. An obstructed pin, reversal or unresolved self-conflict can block a run.
3. Choose **Calculate routes**. Check all endpoints, model exclusions, lengths, bends and clearances. Review the projected paths at their actual heights. If any service is blocked, the preview cannot replace the saved set. Downloads include the input and available outputs. Export before you leave or save, since the preview is temporary.
4. Choose **Review changes**. Inspect added, changed and removed IDs. A path can change while its length stays the same. Cancel to keep the saved set, or choose **Save routes to project** to replace the single active set. A maximum of 32 routes and 4,096 total vertices can be saved. This is a separate project record inside the job. Architectural design JSON alone does not carry it.
5. Use **Show in Design 3D**. The Services checkbox hides or shows the envelopes. In a single level view, risers are clipped at level elevations. The envelopes are visual references, excluded from collision physics, quotes and takeoffs. Inspect the saved coordinates by expanding a route in Coordinate services.

Use **Undo routes** and **Redo routes** in this panel. One reversible route transaction is retained with the project across reloads. These controls are separate from wall and drawing history. Reload saved inputs discards temporary field edits. A duplicated project takes the inputs and requires recalculation before it displays a saved path.

After a physical design change, prior routes remain available as historical records. The model hides them until the geometry matches again or you calculate and save a replacement. The digest detects accidental changes and does not certify authorship. Recheck unmodelled obstacles even when the status is current.

## Boundaries

See [the single-zone guide](SERVICES.md) for supported obstacles, conservative envelope conventions and resource limits. The bounded search can fail to find an alternative. A blocked result is specific to the inputs, priority and search. No sizing, regulatory verification or engineering sign-off is provided. The office, sample and live-design modes have separate inputs. The live panel saves one set, while multi-zone coordination currently runs through Python on the command line.
