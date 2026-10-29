# T-15 Cost code and classification binding (2026-10-29, worker w-quality)

Branch `feature/takeoff-t15-classification` in `C:\repos\xray-engine-w-quality`, from integration `004329fad`. Code commit `9d92825e4`, test commit `a5f7a9701`, evidence after them.

This follows the chief's option (b). The change expires 9 ticked rows (see `gates/gates.txt`).
- New test file to register: `src/studio/takeoffClassification.test.ts`.
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

The register row is a gap:

> "Every measured item maps to a user-definable classification hierarchy and reports with no unclassified residue."

The 2026-10-28 C/T review (finding 11) found that the Quantity classification worksheet (`industries/quantity-surveying`) already has a user-definable hierarchy: code, label and parent, any depth. It said `TakeoffItem` should bind to those nodes "instead of building a second hierarchy". That is what this delivery does.

## What changed

**One hierarchy.** The takeoff side never copies the hierarchy.
- A takeoff item stores only the key of a node in the project's own Quantity classification worksheet (`industry drafts`, slot `quantity-surveying`).
- The node's code, label and place in the tree are read live from that worksheet.
- The path at the time of binding is kept only so the item can say what it was if the node is removed.
- The worksheet is read on opening, on window focus, and from a "Read the worksheet again" button. The takeoff side never writes to it.

**`domain.ts`.** `takeoffItemSchema` gains an optional, strict `classification`: `nodeKey`, `hierarchyId`, `pathAtBinding`, `boundAt`. Existing jobs are unchanged.

**`takeoffClassification.ts`** (new). These parts are pure:
- **Reading the worksheet.** `readClassificationHierarchy` reads the worksheet record with the worksheet's own schema. It refuses another project's record, and it reports a record that will not parse instead of using it.
- **The tree.** `classificationTree` gives each node its depth, its ancestors and a path such as "B Superstructure > B.2 External walls". These nodes cannot be chosen:
  - a node with a missing parent;
  - a node in a loop of parents;
  - a node with no code or label.
- **`orderedTree`.** Parents come before children, and children are sorted by code.
- **Binding.** `classificationFor` refuses a missing or broken node.
- **Item state.** `itemClassificationState` gives one of three states. "missing" means the item was classified, but its node has been removed or broken in the worksheet; it counts as unclassified and says what it was.
- **The report.** `classificationReport` gives, per node:
  - the quantity of its own items, per unit;
  - a roll-up of everything beneath it, per unit.

  The residue is every measured item that is not classified, plus every measurement assigned to no item. "Complete" means something has been measured and nothing is left over.

**`takeoffItems.ts`.**
- `updateTakeoffItem` takes `classification`. `null` clears it; an unrelated edit keeps it.
- Both CSV exports (the summary and the evidence) gain "ClassificationCode" and "ClassificationPath" columns, but only when the project has a hierarchy, so earlier exports keep their exact columns.
- Every item row and every assigned measurement row carries its item's code and full path. Unclassified and unassigned rows read "(unclassified)".

**`store.ts`.** The update action accepts the classification. The job revision summary says "classified it as <path>".

**`TakeoffItemsPanel.tsx`, `TakeoffItemsView.tsx` and `takeoffClassification.css`.**
- Each item in the takeoff items table gets a "Classification for <item>" choice listing the worksheet's classifications in tree order.
- A new "Classification" section names the hierarchy and its revision, and where to edit it. It shows:
  - the residue in words;
  - a table of each classification with its own items and its roll-up.
- With no hierarchy, the section says where to define one.
- The view takes only plain data, so its existing render test is unchanged.

## Evidence

### Unit tests

All 103 pass (`gates/unit.log`): the 6 new tests in `takeoffClassification.test.ts`, plus the existing takeoffItems, TakeoffItemsView and takeoffAreaDuplicates tests.

1. **Reading the worksheet.** The worksheet is read only for its own project. A missing record, an empty hierarchy, a record that does not parse, and broken JSON are each reported.
2. **The tree.** It checks paths, depth and reading order. A broken parent, a loop and a blank code are kept out of reach, and choosing them is refused.
3. **Storing.** The classification is stored on the job, cleared by `null`, and kept through a rename. Malformed or extra fields are refused.
4. **Roll-ups and residue.**
   - Roll-ups: B.2.1 gives 12.5 m to B.2 and B; B also takes 7 ea from B.1.
   - Residue: an unclassified measured item counts, an unmeasured item does not, and a loose measurement counts.
   - Completeness: it is complete once everything is classified, still incomplete with one loose run, and never complete with nothing measured.
5. **A removed node.** It leaves the item "missing", with "Classified as ..., which is no longer in the worksheet", and its CSV cells read "(unclassified)".
6. **The CSVs.** Both carry the code and path on item, sheet and measurement rows, with "(unclassified)" on the residue, and are unchanged without a hierarchy.

All 15 break-on-purpose mutations turn the tests red (`gates/mutations.json`). One further mutation was dropped as equivalent: it returned early without a classification, so it changed nothing.

### Browser runs

`browser/t15-classification.mjs` writes `browser/t15.json`: PASS, 2 runs, 16 checks, 6 captures, 0 browser errors, source `a5f7a9701`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time.

**Setup** (not the behaviour under test): the synthetic SC10 job from the E-08/E-09 package is seeded. It has a calibrated 5 m run and a 4 m run on a synthetic SVG source. Its seeded worksheet is removed, so the hierarchy starts empty.

**Under test,** with real clicks and key presses:

1. In Estimate > Industry worksheets > Quantity classification, build "Synthetic elements" R1 with three classifications: B Superstructure, then B.2 External walls and B.3 Internal walls with B as their parent.
2. In Takeoff > Measure, add the items "External wall" and "Partition", and assign the 5 m run to External wall. The residue reads: "Unclassified residue: 1 measured item is not classified (External wall, 5.00 m), and 1 measurement belongs to no item (4.00 m)."
3. Classify External wall as B.2. The roll-ups are B 5.00 m, B.2 5.00 m and B.3 nothing yet.
4. Assign the 4 m run to Partition and classify it as B.3. The section reads "Every measured quantity is classified: 2 of 2 measured items, no unclassified residue." The roll-ups are B 9.00 m, B.2 5.00 m and B.3 4.00 m, and `data-classification-complete="yes"`.
5. Download the summary CSV. The External wall total row reads "B.2, B Superstructure > B.2 External walls"; the Partition row reads "B.3, B Superstructure > B.3 Internal walls".
6. Rename B.3's label to "Partitions" in the worksheet. Back in Takeoff, Partition's choice reads "B.3 Partitions": one hierarchy, read live.
7. After a reload, the job's items keep their classifications.

**Captures** (`runs/*`). I inspected all six:
- `01-worksheet-hierarchy.png`: the hierarchy typed into the worksheet.
- `02-residue-before.png`: the residue sentence and an empty roll-up.
- `03-no-residue.png`: the complete sentence in green, the 9.00, 5.00 and 4.00 m roll-ups, and both item choices.

On desktop, the measurements table under the section is scrolled sideways, which is its existing layout.

### Red runs

Both fail at both sizes, as expected:
- `browser/t15-red-no-roll-up.json`: `takeoffClassification.ts` adds a quantity only to its own node. B then shows "nothing yet" instead of 5.00 m.
- `browser/t15-red-worksheet-not-read.json`: the panel does not read the worksheet. The section says "No classification hierarchy yet", and the residue check cannot be found; see `runs-red-worksheet-not-read/*/99`, which I inspected.

### Gates

See `gates/gates.txt`. The repo runner needs `takeoffClassification.test.ts` registered first, so it was run with the file added to its list.

## Limits

- **One classification per item.** An item takes exactly one classification. A measurement inherits its item's classification; it is not classified on its own.
- **Removing a node.** The worksheet does not stop the estimator removing a classification that takeoff items use. The worksheet's own guard covers only its own quantity rows. The takeoff side then shows those items as "missing" and counts them as residue; nothing is silently dropped.
- **No revision comparison.** The hierarchy revision is shown but not compared between estimate revisions, and there are no benchmarks.
- **Hierarchy order.** Children sort by code; siblings with codes like "B.10" sort numerically.
- **Same tab.** The worksheet is read in the same browser tab and project only.

## OWNER-QUESTIONs (safe defaults applied)

- **Can a measurement carry a classification different from its item's?** Default: no. The item is the unit of classification, which keeps one hierarchy and one answer per item.
- **Should removing a worksheet classification that takeoff items use be blocked in the worksheet?** Default: not blocked, because that is the worksheet's file. The takeoff side shows the items as missing and keeps them as residue.

## Proposed register wording

**T-15: gap to partial.**

Proposed text: "Takeoff items are classified against the project's own Quantity classification worksheet (one user-defined hierarchy: code, label and parent, any depth); the takeoff keeps only the node, so there is no second hierarchy. The takeoff shows each classification's quantities and its roll-up through every level, and states the residue (measured items not classified and measurements assigned to no item) until it is zero. Both CSV exports carry each row's classification code and full path. In the browser a three-level hierarchy built in the worksheet classifies two runs, the residue goes from one item and one run to none, B rolls up 9.00 m, and a rename in the worksheet shows on the takeoff side."

- Code: `9d92825e4`, `a5f7a9701`.
- Proof: `proof/growth/2026-10-29-t15-classification/README.md`.
- Remaining: "One classification per item; no benchmarking or revision comparison by classification; the worksheet does not block removing a classification that takeoff items use."
