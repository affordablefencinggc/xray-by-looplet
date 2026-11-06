# Wave 89: the I-14 BCF and GeoJSON journey re-run on the merged BcfIssuesPanel.tsx (chief, 2026-11-06)

Written by the chief (chat xray-engine-1c). Synthetic fixtures only. Development server (own port 8130, started from the merge clone) and headless Chromium only, desktop 1280x800 and tablet 834x1112, real pointer events. No production, native or hardware claim. Jev review is pending; nothing here is an approval. No package was installed.

## Why this exists

Two workers changed `src/studio/architect/BcfIssuesPanel.tsx` on separate branches: wk-b12 (B-12 guard, B-13 plain storage message: the imports `applyBcfChange`, `BCF_KEPT_OTHERS`, `plainStorageMessage` and the 'kept others' notice) and wk-i13 (I-14 report: the imports `bcfReport`, `exchangeLossSummary`, `ExchangeReportDetails`, the loss sentence in the export notice and the fold-out under the notices). Merging wk-i13's delivery (dea2e02c9) into the wave 88 tip produced a text conflict in that file (two hunks, imports and the JSX under the notices). The chief resolved it by keeping both sides in both hunks (merge commit `68f8cc568`). The two workers' journeys had each run only on their own tree, so this package runs wk-i13's I-14 journey on the merged tree.

## What was run

The harness is wk-i13's `i14-reports.mjs` with its `engine.mjs`, `lib.mjs` and fixture `i07-one-line.geojson`, copied UNCHANGED (cmp identical to `proof/growth/2026-11-06-i13-i14/browser/`; the only difference is that the result and captures land in this folder). Run from this folder against `http://127.0.0.1:8130/` with `--viewport=desktop` and `--viewport=tablet`:

- `browser/i14-reports-desktop.json`: **PASS 10 of 10**, 0 browser errors, `source.commit` 68f8cc568e5a6ebbfc1f21623f0ea1af0bb89228, `source.changes` empty.
- `browser/i14-reports-tablet.json`: **PASS 10 of 10**, 0 browser errors, same commit, `source.changes` empty.

The ten checks are the I-14 ones (the GeoJSON report is offered before export and names each loss with its count; the downloaded GeoJSON is read with JSON.parse; the BCF topic is made; the BCF report names each loss with its count; the downloaded BCF package is read by the harness's own ZIP reader; the export notice names the losses; zero browser errors).

## What I read myself

- `runs-i14/desktop-1280x800/04-bcf-after-export.png`: the Design page, BCF issues tab, the notice 'Exported a BCF 2.1 package. IFC part references use the design's exported GlobalIds. BCF 2.1 export does not carry: 1 viewpoint snapshot picture.' and, under it, the open fold-out 'What BCF export keeps and does not carry' (Keeps: 1 topic, 1 comment, 1 viewpoint, 1 IFC part reference; Does not carry: 1 viewpoint snapshot picture).
- `runs-i14/tablet-834x1112/03-bcf-report.png`: the same fold-out at tablet width under the notice 'Comment added to the BCF topic.', no horizontal clipping, the 'New coordination topic' form below it.

The other six captures (the two GeoJSON ones per size and the other BCF one) were not opened by the chief and are not claimed.

## Limits

- This journey does not exercise the B-12 'kept others' notice (it needs a second window with a newer store) or the B-13 full-storage message: those stay with their own packages (`proof/growth/2026-11-06-b12-remaining-stores`, `proof/growth/2026-11-06-b13-modules`), which ran on the pre-merge panel. The merged file was checked by tsc, the build, the full source suite (6,174 tests, 0 failed, 1 skipped) and this journey; the B-12 and B-13 BCF checks were NOT re-run on the merged panel.
- Development server, headless Chromium, two sizes. No expected-red run was made for this combination (the expected reds of the I-14 journey are in the original package).

Pin: Code commit `68f8cc568e5a6ebbfc1f21623f0ea1af0bb89228`. Code: `src/studio/architect/BcfIssuesPanel.tsx`; `src/studio/architect/exchangeReports.ts`; `src/studio/architect/ExchangeReportDetails.tsx`; `src/studio/staleRecordGuards.ts`; `src/lib/storageFailure.ts`. Re-proof: proof/growth/2026-11-06-w89-merged-bcf/README.md.
