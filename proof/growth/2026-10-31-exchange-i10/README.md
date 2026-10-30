# I-10: external references

## Delivered boundary

Architectural designs can link supported PDF, DXF, DWG and SVG files to an exact SHA-256 revision. The existing project-scoped document store keeps the original bytes in this browser; the design record keeps the source identity, size, hash and import details. A saved file can be checked, re-linked or reloaded. Missing, unreadable or stale source bytes are shown by status and block drawing PDF, issue PDF, DXF, DWG, IFC and GeoJSON exports until every linked source is current.

When the exact selected file matches a saved hash but conflicts with bytes already stored under the saved document identity, the link is repaired under a new document identity. The conflicting row is preserved, the new bytes are checked, and the external reference retains the same content hash. A changed file requires confirmation before it becomes a new source revision; declining leaves the saved link and stored bytes unchanged.

The design schema remains compatible with earlier records that have no `externalReferences` field. No checklist, coverage register, package manifest or test manifest was edited. This proof supports an I-10 evidence review; the Chief owns register re-pinning and integration.

## Gates

- Focused `ArchitectCadExchange.scope.test.ts`: 15 passed, 0 failed.
- `npm run test:src`: 15 batches, 5,796 passed, 0 failed.
- `npm run typecheck`: passed.
- `npm run build`: passed. The migration step reported that `DATABASE_URL` is unset and skipped the external database migration.
- Headless Chromium on port 8133: 36 checks passed across 1280×800, 834×1112 and 390×844; 11 captures; no unexpected browser errors. The run links a synthetic DXF through the browser file picker, reloads the project, verifies the saved hash, corrupts one stored byte, checks that sheet and issue PDF export are blocked without a download or issue record, then re-links the exact original and confirms recovery.
- Expected-red browser run: a temporary mutation makes a failed byte validation report `present`. The stale check fails as expected at all three viewport sizes. The runner restored `externalReferences.ts` byte-for-byte (SHA-256 `401e411da0791977029e2becd16d0fb8204558ccefdf00b3bc728425eabb93dc`).
- Multi-view audit: desktop is shown with phone and tablet frames. Those same-origin frames display the app's read-only single-writer guard, so no takeover was performed; the direct phone and tablet viewport runs exercise and capture the external-reference panel separately.

## Evidence files

- Green result and per-check details: [i10-external-references.json](browser/i10-external-references.json).
- Expected-red result: [i10-external-references.red.json](browser/i10-external-references.red.json).
- Reproducible expected-red source-restoration wrapper: [run-expected-red.ps1](browser/run-expected-red.ps1).
- Green browser output: [browser-green.log](tests/browser-green.log).
- Expected-red browser output: [browser-red.log](tests/browser-red.log).
- Source-test output: [src-tests.log](tests/src-tests.log).
- Typecheck output: [tsc.log](tests/tsc.log).
- Production-build output: [build.log](tests/build.log).
- Desktop, tablet, phone and multi-view captures are under [runs](runs/).

## Fresh proofs for adjacent rows affected by I-10

The I-10 source change touched paths used by 14 already-ticked rows. The unchanged browser harness for each was run again at code commit `b3e1c7cac1c3f3001a0ae408aba4905386712fe9` against this clone at port 8133. All 14 runs passed at desktop 1280×800 and tablet 834×1112. The 144 resulting captures were opened and read. Per-row READMEs include each row's code path, result JSON, exact capture count, and runner output.

| Row | I-10 changed code path named by expiry scan | Fresh evidence |
| --- | --- | --- |
| C-03 | `src/studio/architect/ArchitectWorkspace.tsx` | [C-03](../2026-10-31-i10-reproof-C-03/README.md) |
| C-04 | `src/studio/architect/ArchitectWorkspace.tsx` | [C-04](../2026-10-31-i10-reproof-C-04/README.md) |
| C-05 | `src/studio/architect/ArchitectWorkspace.tsx`, `src/studio/architect/model.ts` | [C-05](../2026-10-31-i10-reproof-C-05/README.md) |
| C-06 | `src/studio/architect/ArchitectWorkspace.tsx`, `src/studio/architect/model.ts` | [C-06](../2026-10-31-i10-reproof-C-06/README.md) |
| C-09 | `src/studio/architect/ArchitectWorkspace.tsx` | [C-09](../2026-10-31-i10-reproof-C-09/README.md) |
| C-10 | `src/studio/architect/model.ts` | [C-10](../2026-10-31-i10-reproof-C-10/README.md) |
| C-14 | `src/studio/architect/ArchitectWorkspace.tsx` | [C-14](../2026-10-31-i10-reproof-C-14/README.md) |
| D-03 | `src/studio/architect/ArchitectSheets.tsx` | [D-03](../2026-10-31-i10-reproof-D-03/README.md) |
| D-07 | `src/studio/architect/ArchitectSheets.tsx` | [D-07](../2026-10-31-i10-reproof-D-07/README.md) |
| D-08 | `src/studio/architect/ArchitectSheets.tsx` | [D-08](../2026-10-31-i10-reproof-D-08/README.md) |
| D-13 | `src/studio/architect/ArchitectSheets.tsx` | [D-13](../2026-10-31-i10-reproof-D-13/README.md) |
| D-15 | `src/studio/architect/ArchitectSheets.tsx` | [D-15](../2026-10-31-i10-reproof-D-15/README.md) |
| T-07 | `src/studio/architect/ArchitectWorkspace.tsx` | [T-07](../2026-10-31-i10-reproof-T-07/README.md) |
| T-12 | `src/studio/architect/ArchitectWorkspace.tsx` | [T-12](../2026-10-31-i10-reproof-T-12/README.md) |

The planning suite was also rerun at this tip: `node --test` over the tracked `planning/*.test.mjs` and `planning/**/*.test.mjs` files, 70 passed and 0 failed. Its output is [planning-suite.log](tests/planning-suite.log).

For C-10, the first isolated rerun lacked the committed companion DXF reader; the exact reader was restored to the proof package (SHA-256 `388B9F4E93635E39BF4C0145F0D44BE1FA7A47F6DDB8C5CA1E6002CE6B305E9E`) and the full four-scenario harness was rerun. Only the completed full green rerun is the fresh C-10 result.

The proof-expiry register's existing pins are still expired until the Chief re-pins them. These runs supply new evidence; they do not edit or change the register. I-10 remains proposed for Chief review and is not marked verified here.
## Limits

The browser proof uses synthetic DXF bytes and the existing browser project store. It does not claim cloud synchronization, production deployment, native or hardware support, professional sign-off, or engineering compliance. The register was not changed.

