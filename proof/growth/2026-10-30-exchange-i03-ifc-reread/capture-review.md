# I-03 capture review

All ten final browser captures in the run JSON and the diagnostic MVA capture
were opened and visually inspected. The SHA-256 values for the ten final
captures are recorded in `browser/i03-export.json` and
`browser/i03-expected-red.json`.

## Desktop — 1280×800

- `runs/desktop-1280x800/01-before-ifc-export.png`: design workspace and IFC
  control are visible before activation.
- `runs/desktop-1280x800/02-after-ifc-export.png`: successful export notice is
  visible with the listed IFC omissions.
- `runs/desktop-1280x800/mva-desktop-with-phone.png`: desktop workspace remains
  visible alongside a 390×844 phone frame. The frame displays the existing
  read-only lease message; no Take Over action was used.
- `runs/desktop-1280x800/mva-desktop-with-tablet.png`: desktop workspace remains
  visible alongside an 820×1180 tablet frame. The frame displays the same
  read-only lease message; no Take Over action was used.
- `runs/expected-red-desktop/01-before-ifc-export.png` and
  `runs/expected-red-desktop/02-after-ifc-export.png`: the negative-control run
  completes the real export interaction; the deliberate bad count is reported
  in the machine-readable run record rather than the page UI.

## Tablet — 834×1112

- `runs/tablet-834x1112/01-before-ifc-export.png`: the design, inspector, and
  export controls are visible before activation.
- `runs/tablet-834x1112/02-after-ifc-export.png`: the success notice and omission
  list are visible. The harness focused Export IFC and sent Enter.

## Phone — 390×844

- `runs/phone-390x844/01-before-ifc-export.png`: the export controls are visible
  in the phone viewport before activation.
- `runs/phone-390x844/02-after-ifc-export.png`: the export success notice and
  omission list are visible after pointer activation. This capture is scrolled
  to the exchange controls and does not claim a full-page overflow measurement.

## Diagnostic

- `runs/mva-debug.png`: the MVA phone frame shows the read-only lease state. It
  is diagnostic only; the final MVA captures listed above are the retained
  layout evidence.
