---
name: reference-construction-encyclopedia
description: "Where Daniel's \"encyclopedia\" (a Gemini chat on parametric CAD/BOM) lives, and which formats are readable"
metadata:
  node_type: memory
  type: reference
  originSessionId: 736754ad-afa1-429b-95eb-cb1dd39d055c
  modified: 2026-10-16T23:05:01.697Z
---

The "encyclopedia" is a five-turn Gemini chat titled *Parametric CAD and BOM Generator*: rule matrix, universal cheat sheet, openings algorithm, 14-entry equation catalogue, and an 11-section rulebook with a docx builder.

- PDF: `C:\Users\danie\Documents\encylopedia.pdf` (42 pp). Printed with "Microsoft Print To PDF", so it has **no text layer**; it must be read as images.
- Text version (best): Google Doc id `1nejQq0fDvhrCpEj9sMNb_mSwb-WDSKPHVx5l45Pbehg`, readable with the Google Drive connector; saved as `docs/encyclopedia/source/parametric-cad-bom-generator.gdoc.txt` (Markdown-escaped; unescape `\\(.)` before parsing).
- Index and plan: `docs/encyclopedia/INDEX.md`, `PLAN.md`, `catalog.json` (rebuilt by `scripts/encyclopedia/extract_catalog.py`, `--check` to verify).

Daniel asked what format is best: plain text, `.md`, `.json`, `.csv` or the original `.py` files. Related: [[project-takeoff-from-tagged-build]].
