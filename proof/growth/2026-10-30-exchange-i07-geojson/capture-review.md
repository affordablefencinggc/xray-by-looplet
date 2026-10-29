# Capture review

Every final PNG was opened at original resolution and read.

| Capture | Read result |
|---|---|
| `runs/01-expected-red-unanchored-refused.png` | Desktop at 1280 x 800 shows the explicit X-Ray WGS84 anchor error. No objects are present. |
| `runs/02-additive-import-confirmation.png` | Desktop shows a review modal that says one GeoJSON line will be added and existing project content kept. Import is still awaiting confirmation in this capture. |
| `runs/03-imported-reference-line.png` | Desktop shows one imported reference-line item in Design objects and the GeoJSON controls. |
| `runs/04-ui-1280x800.png` | Desktop controls and explanatory copy fit the viewport; the anchor and target-origin fields are visible. |
| `runs/04-ui-834x1112.png` | Tablet controls and explanatory copy fit; both anchor fields and both target-origin fields remain visible and usable. |
| `runs/04-ui-390x844.png` | Phone capture shows the controls stacked to 344 px inside the 390 px viewport, with no horizontal overflow. |
| `runs/05-mva-desktop-with-phone.png` | Multi-view audit shows desktop beside a 390 x 844 phone frame. The frame shows the same-project read-only lease; no takeover was clicked. |
| `runs/06-mva-desktop-with-tablet.png` | Multi-view audit shows desktop beside an 820 x 1180 tablet frame. The frame shows the same-project read-only lease; no takeover was clicked. |

The multi-view device frame could not inspect editable controls because the project lease correctly locks the second view. Direct editable phone and tablet captures provide those responsive checks. No screenshot was treated as proof of coordinate arithmetic; the independent calculation is recorded in `README.md`.
