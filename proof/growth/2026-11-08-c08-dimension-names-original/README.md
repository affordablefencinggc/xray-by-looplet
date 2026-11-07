# The ORIGINAL dimensions scenario, run once against the changed code

`browser/c08-dimensions.mjs` is a **byte-identical copy** of `proof/growth/2026-11-07-c08-dimensions/browser/c08-dimensions.mjs` (SHA-256 starts c33ed4103983). It is NOT edited and it is NOT the derived copy: it is the scenario exactly as it was merged, run once on 2026-11-08 (about 07:10 Brisbane) against the code of `feature/fix-dimension-names-1108` at commit 50fd2d468, where `transforms.ts` names a free dimension by where it is. The copy sits in a folder of its own so that running it could not overwrite the evidence of the merged package.

Result (`browser/c08-dimensions.out.txt`, `browser/c08-dimensions.json`; exit 1 is the expected outcome):

- `richer` 32/32 at desktop 1280x800 and at tablet 834x1112.
- `dimensions` **39/40 at both sizes**. The one failing check is S2, "the attached free dimension alone cannot be moved: the card says it follows Wall 1, which is not selected ...": its regular expression still expects "Free dimension follows Wall 1, ...". The card text the check recorded is the new sentence, "Free dimension from 0, 0 to 9000, 0 follows Wall 1, which is not selected, so it stays where it is. Select that too, or stop the dimension following it. Nothing selected can be changed on its own. Select the wall that carries it as well.", at desktop and at tablet.
- S3 still passed: it checks only the tail of its sentence ("was copied as fixed points, because the element it follows was not copied"), so it did not notice the naming change at all. The derived copy (`../2026-11-08-c08-dimension-names/browser/c08-dimensions.mjs`) checks the whole sentence.

`runs/` holds the captures of this run (18). The capture of the failing step (07) is copied to `runs-red/` as well so that the screenshot library files it as red.

The delivery, the derived copy and its exact diff: `../2026-11-08-c08-dimension-names/README.md`.
