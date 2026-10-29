# R-05 Source-linked 3D inspection: pointer picks on the reconstruction (w-services, 2026-10-29)

Acceptance: "Picked object opens matching source evidence and assumptions."

Base: integration e36bd114, branch `feature/review3d-rows`. No product code is changed by this package. The evidence panel is the existing
one in `src/studio/SourceBuildingViewer.tsx` (codex-b's Topic 3 work and earlier).

## What this run adds

The register's remaining boundary says the journey picked through the search box and that the catalogued reconstruction had no way to open
the source page region from a picked object. This run picks with real pointer clicks on the 3D canvas of the bundled Ruffles reconstruction
(public sample) and checks, for every part a click selects, against `public/models/ruffles/source-building.json` read by the harness:

- the part the canvas reports as selected is the part the evidence panel names (its label from the model file);
- the evidence list offers exactly that part's source references, one per reference ("Page N . state");
- the sheet shown is the first referenced page (label and image file) and the highlighted region's box equals that reference's region as a
  share of the sheet, to 0.1 %;
- the reference note is shown, and opening "Source and assumptions" lists the model's assumptions word for word with its PDF SHA-256.

## Runs

`browser/r05-pick-evidence.mjs`, headless Playwright Chromium (walk-lib), desktop 1280x800 and tablet 834x1112, dev server 127.0.0.1:8131.

- Green: `browser/r05-green.json`, `browser/green.log`. Final re-run at aecf38d9b (the branch tip, clean source tree): PASS at both sizes, no
  browser errors. Three pointer picks per size select roof-main-east, roof-front-cross-south and roof-east-south; each offers its two
  references (Page 16 inferred, Page 18 dimensioned), shows Page 16 with the reference's region highlighted, and its note; the assumptions
  panel lists all 8 assumptions with the PDF SHA-256.
- Expected red: `red-break-wrong-reference.diff` makes the panel show the part's last reference instead of the chosen one (restored
  afterwards). `browser/r05-red.json`: RED-AS-EXPECTED at both sizes, failing at "the sheet shown is the referenced page" (Page 18 shown);
  `runs-red/*/01-pick-roof-main-east.png` shows the elevation sheet with a region box.
- Captures read: all eight in `runs/` (three picks and the open assumptions at each size) and both red captures.

## Limits

- The grid of pointer points hit three roof planes on this model; walls, openings and other kinds were not picked by pointer in this run.
- The highlight is a box on the bundled page image, not a mark or zoom on the original PDF.
- Ruffles is a bundled public sample, not a customer plan. The authored design has no source drawing; its panel says so (codex-b's run).

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. PASS at both sizes (`browser/r05-green.json`, `browser/green.log`): the same three pointer picks, references, regions, notes and 8
assumptions. Captures read again.

## Citation for a tick

Code commit `1d8b7ab31`. Code: `src/studio/SourceBuildingViewer.tsx`; `src/studio/sourceBuilding.ts`; `public/models/ruffles/source-building.json`. Proof: `proof/growth/2026-10-29-review3d-R-05/README.md`.

## Proposed register wording (R-05)

partial, proposed for the chief's decision on verified. "On the bundled Ruffles reconstruction at desktop 1280x800 and tablet 834x1112,
real pointer clicks on the 3D canvas select parts whose evidence panel names the picked part, offers exactly its source references, shows the
referenced sheet with the reference's region highlighted (box equal to the model file's region to 0.1 %) and its note, and lists the model's
assumptions word for word with the PDF SHA-256; red when the panel shows a different reference. Proof:
proof/growth/2026-10-29-review3d-R-05/README.md. Limits: the pointer picks landed on roof planes; the highlight is on the page image, not the
original PDF."
