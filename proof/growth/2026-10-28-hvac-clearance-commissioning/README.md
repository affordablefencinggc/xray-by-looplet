# H-12 maintenance clearances and H-14 revision-linked commissioning (w-services, 2026-10-28)

Branch `feature/services-hvac-clearance-commissioning` in `C:\repos\xray-engine-w-services`,
branched from integration 6bdf2f33 (independent of the plumbing branch).
Code commit: `8279cdfc`.

## What was missing (measured on 6bdf2f33)

- H-12 "Maintenance clearances are checked against actual geometry": the HVAC network already
  checked runs and fittings against beams and ceiling voids, but no equipment had an access
  space and nothing checked one.
- H-14 "As-tested performance links to installed equipment revision": the commissioning
  schedule compared a measured flow with the design range, but no revision was recorded, so a
  measurement taken on superseded equipment passed the installed one.

## What changed

- `hvacNetwork.ts`: an optional `clearances` list on the network. Each clearance is a box in the
  network coordinates with its equipment, purpose and source reference (required). Each is
  checked against the insulated run envelopes (the same envelope test the beam check uses), the
  fitting bounds, the beams and every other clearance; touching counts. An obstruction is a
  `clearance-obstructed` issue naming what enters it. A clearance on a missing or non-equipment
  node is a `clearance-equipment` issue. Equipment and pumps with no declared clearance are
  listed as not checked; no issue is invented and nothing is passed.
- `hvacSchedules.ts`: each equipment or terminal can state its installed revision and the
  revision, date and record of the test. `revisionLink` is linked, other-revision, not-stated
  or not-tested. A measurement on another revision has status `tested-other-revision` and a
  `tested-other-revision` issue; it is not judged within or outside the range. Revision fields
  are in the sealed package (tamper-checked), its CSV and its PDF; clearances too.
- `HvacCoordinationPanel.tsx`: revision fields on each equipment/terminal, a Maintenance
  clearances editor (equipment, purpose, source, the two corners), a clearance result table
  and revision columns in the commissioning table.
- Tests (in existing, registered files): 6 in `hvacNetwork.test.ts`, 4 in `hvacSchedules.test.ts`.

## Evidence

- `tests/red-before-code.log`: the 10 new tests red on 6bdf2f33.
- `tests/red-fix-broken.log`: at 8279cdfc, removing the run loop turns the obstruction test red;
  treating every measurement as linked turns two revision tests red. Restored after each.
- `browser/hvac-clearance-commissioning.mjs`, `browser/hvac-clearance-commissioning.json`,
  `runs/`: green at 1280x800 and 834x1112, 6 checks and 7 captures per viewport, 0 browser
  errors. Journey: sample network, AHU-1 listed Not checked; add clearance MC-1 (Filter
  withdrawal, QA synthetic plant layout, revision A) and it is Clear; raise it to 3 m and across
  the duct line and it is Obstructed by run S-1 with a clearance-obstructed issue; AHU-1
  measured 900 L/s on revision A with B installed reads tested-other-revision, "Tested on
  another revision", with the issue; tested revision corrected to B reads within-tolerance,
  "Tested on the installed revision"; after a reload MC-1 is still Obstructed and AHU-1 linked.
- `tests/browser-red-clearance.log`, `runs-red/*-red-clearance.png`: with the run check removed
  the journey goes red at both sizes; the capture shows MC-1 "Clear, Nothing" with the duct
  through it.
- `tests/browser-red-revision.log`, `runs-red/*-red-revision.png`: with the revision check
  removed it goes red at both sizes; the capture shows revision A against B as "Tested on the
  installed revision".
- `tests/gates.log`.

All 14 green captures were opened and read, and the four red captures that show the failing
figure (03 for the clearance break, 05 for the revision break, each size). The other red
captures are the steps before the failure, identical in content to the green steps; they
were not each opened.

## Limits (both rows stay partial)

- H-12: the geometry is the declared network (coordinates and sizes typed or imported as the
  network schedule), not geometry measured from the project's drawing or a 3D model, and the
  clearance boxes are axis-aligned. Remaining boundary: clearances are not yet checked against
  geometry taken from the drawing or the model.
- H-14: the revision is typed, not read from an equipment register, and the tester is not a
  signed-in person (no sign-in yet). The plus or minus 10 per cent range is the worksheet's
  existing fixed project range, not a stated tolerance with a source. Remaining boundary: the
  installed revision is not tied to an equipment register or submittal record, and the
  tolerance is not user-stated.
- No standard encoded, qualified review outstanding, not a compliance tool. Jev review pending.
- In capture 04 the Tab after the last field leaves keyboard focus on "Remove node AHU-1"; it
  is not pressed (AHU-1 is present in every later capture).
