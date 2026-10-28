# R-14 current-code proof

Code under reproof: `e13086e0a1d5d5f4eec3c5f806dd20521bf6081c`.

The headless Chromium walk covers the traced plan model, Design workspace demonstration, and authored model in Visualise at desktop 1280x800 and tablet 834x1112. It records 126 checks, 24 screenshots and six downloaded PNG exports, with zero browser errors. The checks cover keyboard focus, pan, orbit, zoom, Home recovery, view/mode buttons and PNG download decoding against the visible canvas.

The expected-red run removes the 3D canvas from the Tab order. The canvas reachability assertion fails on both viewport sizes. All 30 green captures and exports were opened and inspected; the expected-red runs fail before taking a capture. The focused keyboard suite passed 12/12 and typecheck passed.

This is a browser proof of the listed model/view controls. Video export, AI-render download, screen-reader behavior, and broader production, native or hardware behavior were not tested, so the row remains partial.
