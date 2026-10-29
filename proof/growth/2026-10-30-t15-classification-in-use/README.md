# T-15: a classification that takeoff items use cannot be removed from the worksheet (w-field, 2026-10-30)

Register row T-15 "Cost code and classification binding" is partial. One of its named remaining boundaries was "the worksheet does
not block removing a classification that takeoff items use". The chief approved closing it.

Branch `feature/takeoff-t15-classification-in-use`, from integration `418c96e9` (wave 18). Code commit `1b721b25`. Every run and
gate below is on `1b721b25`, with the source tree clean. The register status is the chief's call; nothing here claims verified. Jev
review is pending.

## Before

In Estimate > Industry worksheets > Quantity classification, "Remove classification N" was refused only for a node with child
classifications or with worksheet quantity rows. A node that takeoff items were classified under could be removed. Those items then
pointed at a classification that was gone, and the takeoff reported them as "no longer in the worksheet".

## The change

Code commit `1b721b25`. Worksheet panels never read the store, so the host supplies the information:
- `src/studio/takeoffClassification.ts`: `classificationUse(items)` gives, for each node key, the takeoff items classified under it,
  by name, in the takeoff's order. A parent is not "in use" because a child is; the worksheet already refuses to remove a node with
  children.
- `src/studio/industries/IndustryDraftWorkbench.tsx`: computes it from the job's takeoff items and passes it to the Quantity
  classification worksheet only. One import, one memo, one prop.
- `src/studio/industries/IndustryDraftHost.tsx` and `src/studio/industries/draftPanel.ts`: the new optional prop
  `classificationInUse`, forwarded like the host's other props.
- `src/studio/industries/quantity-surveying/QuantityDraftPanel.tsx`: "Remove classification N" is also refused when takeoff items
  use the node, and the row says so: "Takeoff items External wall and Partition use this classification. Reclassify them in Takeoff
  > Takeoff items before removing it." With one item: "Takeoff item X uses this classification. Reclassify it in ...". Without the
  host's list, or for a node no takeoff item uses, nothing changes.

## Tests, red first, breaks

No new suite: the tests are in two suites already listed.
- `src/studio/takeoffClassification.test.ts`: `classificationUse` maps two items to one node, one to another, and an item whose node
  has gone to that key. An unclassified item and a parent are not in use; an empty list gives nothing.
- `src/studio/industries/quantity-surveying/QuantityReportView.test.ts`: the real panel, rendered.
  - A free leaf node's Remove is enabled.
  - With two takeoff items on it, Remove is disabled and the row names them ("and").
  - With one item, the singular sentence.
  - Without the host's list, nothing is said.

Red on the `418c96e9` code:
- `unit/red-module-on-418c96e9.txt`: `classificationUse` does not exist.
- `unit/red-view-on-418c96e9.txt`: the panel leaves Remove enabled for a node two takeoff items use.

Breaks (`unit/break-*.txt`), each turning a test red:
- A: no item counted as using a node;
- B: Remove not blocked;
- C: no note;
- D: always the singular sentence.

Green: `unit/green.txt`, 23 of 23. Industry suites: 347 of 347.

## Browser (`browser/t15-classification-in-use.mjs`)

Built from the T-15 classification journey (`proof/growth/2026-10-29-t15-classification`). The same synthetic SC10 job is seeded as
setup (a calibrated 5 m run and a 4 m run on a synthetic SVG source), with its seeded worksheet removed. Everything under test is real
clicks and key presses. Headless Chromium at desktop 1280x800 and tablet 834x1112, a fresh profile each.
1. In the worksheet, the hierarchy is typed in: B Superstructure, with B.2 External walls and B.3 Internal walls under it. Remove is
   offered for B.2 and B.3.
2. In Takeoff, two items, External wall and Partition, each get a run, and both are classified B.2.
3. In the worksheet, B.2's Remove is refused, and its row reads "Takeoff items External wall and Partition use this classification.
   Reclassify them in Takeoff > Takeoff items before removing it." B.3's Remove is offered. A forced press on the refused button
   removes nothing.
4. In Takeoff, both items are reclassified to B.3. In the worksheet, B.2's Remove is now offered and B.3's refused. B.2 is removed with
   its own button, leaving B and B.3, and B.3's row names both items.
5. After a reload: the same, and the items keep B.3.

Green (`browser/t15-in-use.json`, log `browser/green.log`, captures under `runs/`): **PASS**, 8 of 8 checks at each size, 0
browser errors.

Expected red (`browser/t15-in-use-red-previous-worksheet.json`, `runs-red-previous-worksheet/`): with the five changed files as
integration `418c96e9` has them, it fails at both sizes at step 3. B.2's Remove is enabled while both items use it, and no row says
anything (`{"b2Disabled":false,"b3Enabled":true,"notes":[]}`).

Captures read:
- desktop: 01 (B.2's Remove greyed out with the sentence under it, B.3's Remove offered); 03 after the reload (B and B.3 left, B.3's
  Remove greyed out with the sentence);
- tablet: 02 (B.2 gone, B.3 refused with the sentence);
- the red state at desktop (the worksheet; its record says why).

## Rows this expires

`node scripts/proof-expiry.mjs --register` on `1b721b25`: 18 of 18 verified rows current. Of the 50 ticked rows outside the pricing
package, 1 is expired: F-02, because `IndustryDraftWorkbench.tsx` changed.
- F-02's journey was re-run unchanged on `1b721b25`: **PASS**, 9 checks at each size, 0 browser errors, the source tree clean.
- The record is `proof/growth/2026-10-29-field-F-02/browser/f02-rfi-register-at-1b721b25.json`, with captures under
  `runs-f02-rfi-register-at-1b721b25/`. Tablet `05-result-superseded.png` read.
- The re-pin text is in F-02's README.

## Gates on `1b721b25` (`gates/`)

- `node scripts/run-src-tests.mjs`: 5501 tests, 5500 pass, 0 fail, 1 skipped. No new suite.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites: 34 pass, 0 fail.
- `proof-expiry`: exit 0. F-02 is the one expired ticked row, re-run above.

## Proposed register wording (for the chief)

In T-15's Remaining:
- delete "the worksheet does not block removing a classification that takeoff items use";
- append to the row's text: "The Quantity classification worksheet refuses to remove a classification that takeoff items use and
  names them ("Takeoff items External wall and Partition use this classification. Reclassify them in Takeoff > Takeoff items before
  removing it."); proved at desktop 1280x800 and tablet 834x1112 with real clicks (8 checks each, red with the previous worksheet),
  4 deliberate breaks. Code commit `1b721b25`. Proof: `proof/growth/2026-10-30-t15-classification-in-use/README.md`."

T-15 stays partial for its other two named boundaries: one classification per item, and no benchmarking or revision comparison by
classification.

## Limits

- The list comes from the takeoff items saved in the project open on this device. A worksheet edited in another window sees a change
  in the takeoff once this window re-reads the job, as for every other project record.
- Renaming a classification, or moving it under another parent, is still allowed while items use it. The takeoff reads the node
  live, as the T-15 proof showed for a rename.
- Headless Chromium on a development server. No production, native or hardware claim. Jev review pending.
