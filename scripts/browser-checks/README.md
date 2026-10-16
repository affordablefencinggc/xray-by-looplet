# Browser checks

Real-browser checks of the studio's CAD, measuring and takeoff features, driven by Playwright against a
running dev server. They are not part of `npm test` (they need a browser and a server); run them before
shipping a change to anything they cover. Each prints `PASS`/`FAIL` lines and exits non-zero on failure.

```
npm run dev -- --port 8091 --strictPort        # in one terminal
python scripts/browser-checks/prepare.py       # once: fixtures from the real engine
node scripts/browser-checks/shapes-e2e.cjs     # any check below
```

Environment: `BASE` (default `http://127.0.0.1:8091/`), `XRAY_FIXTURES`, `XRAY_SHOTS` (screenshots).

| Script | What it proves |
| --- | --- |
| `cad-view-e2e.cjs` | A DXF is drawn through the engine as a sheet with an exact scale; scale lock; a 14.00 m wall; survives reload |
| `cad-quantities-e2e.cjs` | Engine quantities for the CAD drawing, with their evidence ringed on the sheet |
| `area-ui.cjs` | Area drawing on a plain PDF; refuses a self-crossing outline |
| `items-e2e.cjs` | Takeoff items: assign runs, totals with waste, duplicate refusal, CSV, reload |
| `marker-e2e.cjs` | Count markers on the five doors match the engine's count of 5; double click does not double count |
| `snap-e2e.cjs` | Snapping to the drawing's linework (CAD, plain PDF, scan with no vectors); ortho and polar |
| `undo-e2e.cjs` | Ctrl+Z / Ctrl+Y across runs, areas and markers; group selection and Delete; browser shortcuts not swallowed |
| `shapes-e2e.cjs` | Rectangle, circle, arc, angle and area perimeter: 126.00 m², 46.00 m, takeoff, undo, reload |
| `dblclick-shape.cjs` | A double click on a shape's last point makes exactly one shape |
| `mobile-tools.cjs` | The tool bar fits a 390 px phone with touch-sized buttons |

The demo house is `engine/fixtures/cad/demo-house.dxf` (rebuild with `engine/fixtures/cad/make_demo_house.py`).
