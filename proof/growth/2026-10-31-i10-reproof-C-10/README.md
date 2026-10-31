# C-10 unchanged harness re-proof at I-10 code tip

- Current code commit: `b3e1c7cac1c3f3001a0ae408aba4905386712fe9`.
- Changed code paths named by the proof-expiry register: `src/studio/architect/model.ts`.
- Unchanged row harness: [result](<browser/c10.json>); captured viewport state and run details are retained alongside it.
- Direct headless Chromium run on the Codex 1 clone at port 8133: **PASS**. Full block make, redefine, explode and DXF journeys pass: 86 checks across both viewports, including independent ezdxf parsing. The completed full rerun is recorded in `browser/c10.json`; the first isolated attempt lacked the DXF reader and is not counted as a source failure.
- Captures: 14, at desktop 1280×800 and tablet 834×1112. Every capture in this package was opened and visually read.
- Runner output: [browser.log](tests/browser.log).

This package supplies fresh evidence for Chief review and register re-pinning. The register was not edited. The browser scenario uses the unchanged row harness and synthetic project data; it does not claim production, native, hardware, professional sign-off, or engineering compliance.


