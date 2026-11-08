# N-07 analysis: phase-schedule (DERIVED copy of the 2026-10-30 panel schedule re-proof journey)

PASS: 8 checks at desktop 1280x800 and 8 at tablet 834x1112, 4 captures a size, 0 browser errors; the evidence records the run's HEAD 81d74f9e13b8485cc1b2716b022780a4ff4ffccd.

`h1/browser/phase-schedule.mjs` is a DERIVED copy of `proof/growth/2026-10-30-electrical-n07-panel-schedule-reproof/h1/browser/phase-schedule.mjs` (original SHA-256 starts ed106502371f). It differs in exactly one thing: the look-only multi-view-audit device frame block is switched off (`if (false && spec.name === "desktop-1280x800")`), because that frame cannot host the application headless and the journey stalled there after its own checks. The two device-frame captures (07 and 08) and the `mvaAudit` evidence are therefore not produced. The exact change is `h1/browser/diffs/phase-schedule.mjs.diff`; the first line of the copy says it is derived.

It checks: the fixture C1=9 kW on L1, C2=3 kW on L2, C3=6 kW three-phase with way phase not stated, C4=1 kW on L3 (19 kW; L1/L2/L3 11/5/3 kW; the imbalance (11-3)/11 = 72.7 percent against the supplied 20 percent threshold, which is exceeded), DB-1 with six ways and two spares, a 37 A rating whose source is labelled "SYNTHETIC TEST TABLE - not a standard", the unknown 3-phase way sentence, distinct pasted-CSV source names that survive a reload, and no sideways overflow of the cards at both sizes.

Console output of the run:

```
{
  "result": "PASS",
  "source": {
    "branch": "feature/proof-n07-analysis-1108",
    "checkoutCommit": "81d74f9e13b8485cc1b2716b022780a4ff4ffccd",
    "testedCodeCommit": "b614b730c6094de2b12fa9868b89c87b63eecc19",
    "runtimeSourceCommit": "b614b730c6094de2b12fa9868b89c87b63eecc19",
    "runtimeFileSha256": {
      "src/studio/industries/electrical/ElectricalDraftResult.tsx": "ac3fc5903e642d5dfa44c75fc8e05b78e77cf383eef57bb29d4e57d8cf7e87fd",
      "src/studio/industries/electrical/LoadScheduleImportBox.tsx": "ae94530e938a57124aa757d8ceb90cf07dfd987a0cc37f3286de23259dbdaa2b",
      "src/studio/industries/electrical/circuitBoardJoin.ts": "bea1828dcb5d45a1cf6d50a73edad9a11c0693654d667598972bb5bc574982e3",
      "src/studio/industries/electrical/csvTable.ts": "bb9c71ef019f39c4ef726de8530094a990fda6ee3eca9679499c44c8451b2272",
      "src/studio/industries/industryDrafts.css": "28b4df0f4370da17001438c3747661fb482f5524111a1f67d3dd541fccbfc65d"
    },
    "note": "Current integration source at b614b730c6094de2b12fa9868b89c87b63eecc19."
  },
  "runs": [
    {
      "name": "desktop-1280x800",
      "checks": 8,
      "screenshots": 4
    },
    {
      "name": "tablet-834x1112",
      "checks": 8,
      "screenshots": 4
    }
  ],
  "browserErrors": 0,
  "outputFile": "C:\\repos\\xray-engine-w-editor\\proof\\growth\\2026-11-08-n07-analysis-schedule-reproof-derived\\h1\\browser\\green.json"
}
```

Captures in this folder: 8 PNG. Opened: `01-phase-load-cards` and `03-way-equipment-record` at desktop, `02-board-total-and-spares` and `04-phase-unknown-disclosed` at tablet. Not opened: the other four. Run on 2026-11-08 on the integration tip 81d74f9e1: `cd h1/browser` then `node phase-schedule.mjs http://127.0.0.1:8127/` (the chain is `run-chain-derived.sh` in `../2026-11-08-n07-analysis/`). The verdict: `../2026-11-08-n07-analysis/README.md`.
