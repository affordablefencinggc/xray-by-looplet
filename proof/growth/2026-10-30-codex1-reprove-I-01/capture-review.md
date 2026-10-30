# I-01 capture review

All final captures were opened and read after the last browser run.

## Green captures

- runs/desktop-1280x800/01-cad-exchange-buttons.png: Design workspace, drawing and CAD exchange controls visible.
- runs/desktop-1280x800/02-after-export.png: export completion notice; no error.
- runs/tablet-834x1112/01-cad-exchange-buttons.png: tablet layout; CAD exchange controls visible below the plan and model.
- runs/tablet-834x1112/02-after-export.png: keyboard-focused Export IFC and the export completion notice.
- runs/phone-390x844/01-cad-exchange-buttons.png: phone layout; Export DXF and Import DXF on the first row, Export IFC on a second row, all visible.
- runs/phone-390x844/02-after-export.png: phone layout after export; completion text wraps within the exchange panel.

## Expected-red captures

- runs-red-wrong-units/desktop-1280x800/01-cad-exchange-buttons.png: starting desktop view for the intentional wrong-units expectation.
- runs-red-wrong-units/desktop-1280x800/red-at-wrong-units.png: desktop after DXF download; the test stops at the deliberate expectation of units 3 against reader result 4.
- runs-red-wrong-units/tablet-834x1112/01-cad-exchange-buttons.png: starting tablet view.
- runs-red-wrong-units/tablet-834x1112/red-at-wrong-units.png: tablet after DXF download; same intentional unit assertion failure.
- runs-red-wrong-units/phone-390x844/01-cad-exchange-buttons.png: starting phone view.
- runs-red-wrong-units/phone-390x844/red-at-wrong-units.png: phone after DXF download; same intentional unit assertion failure.

## Multi-view audit captures

- mva/desktop-with-phone-frame.png: desktop Design view with phone frame. The phone iframe shows the read-only project lease modal; it was not taken over.
- mva/desktop-with-tablet-frame.png: desktop Design view with tablet frame. The tablet iframe shows the same read-only project lease modal; it was not taken over.

All captures show the synthetic demonstration only. The direct browser runs provide the editable project state; the multi-view iframe remains look-only.
