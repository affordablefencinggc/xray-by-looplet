# SC-01g — Remove stale, unreviewed public proof images

**Status:** verified; no A–Z assessment or checkbox changed.

## Scope

- Removed two orphaned screenshot outputs from the public industry-coverage proof folder. The generated page did not display them, but their public URLs still served image files.
- Closed the gallery until an image has been reviewed and explicitly allowlisted as synthetic or approved for public use.
- Updated report copy to state that no reviewed synthetic captures are published there yet.
- Changed the roof-facade summary to unassessed because the current public evidence set cannot support that earlier claim; no assessment tick was added.
- Did not open, copy, or inspect either removed image. No customer plan, screenshot, project name, or customer-derived fixture was used.

## Verification

- `planning/professional-coverage/public-assets.test.mjs` verifies the gallery remains closed, no stale images are in the generated output, and the roof-facade row is unassessed.
- `evidence-sc-01g/verification.json` records the earlier synthetic browser capture: report route HTTP 200, both removed asset URLs HTTP 404, zero rendered images, zero browser errors, and unchanged catalogue counts/checkmarks.
- `evidence-sc-01g/static-verification.json` checks the current generated report and catalogue after the public roof-facade summary was changed to unassessed; `source-test-output.txt` records the focused 13/13 pass.
- `evidence-sc-01g/industry-coverage-no-unreviewed-images.png` is a fresh browser screenshot of the report's work-in-progress section.
- The synthetic browser run used a fresh context and the generated generalized catalogue only; it did not read a saved project.

## Limits

This removes stale public outputs from the current branch. The synthetic screenshot predates the roof-summary copy update; the updated content was checked by the current static verifier. This does not rewrite older Git history or claim deployment cleanup.

**Checkpoint:** `public-proof-cleanup`.
