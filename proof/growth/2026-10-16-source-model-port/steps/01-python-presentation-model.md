# Step 01 — Python presentation model and CLI

## Requirement

Create a display-only model from the selected CAD file's own block placements;
support `xray run --model` and a bounded `--model-height`; mark assumed display
heights; keep the model out of takeoff calculations.

## Source change

- Commit: `081e6947` — `feat(engine): emit source-linked presentation model`.
- Added `engine/python/xray/presentation_model.py`, the CLI options and
  `engine/python/xray/test_presentation_model.py` plus
  `engine/python/xray/test_cli_model.py`.
- The model keeps source SHA-256, symbol identity, path, layer and attributes;
  the type-count round trip is checked against the CAD takeoff symbols.
- Earlier detailed verification: [presentation-model verification](../../2026-10-16-presentation-model-port/VERIFICATION.md).

## Executed checks

- `npm run typecheck` — passed.
- `npm run test:src` — passed.
- `$env:PYTHONPATH='engine/python'; python -m pytest -q engine/python/xray engine/server`
  — 361 passed, 1 skipped, 243 subtests passed.

## Visible evidence

The CLI/model contract is nonvisual. Its model is shown in the separately named
[interactive source-model screenshot](../screenshots/source-model-interactive.png)
linked from step 02.

## Limits

Missing heights are viewing assumptions only. The model contains the source
symbols present in the drawing; it does not create a building shell or change
the quantities.
