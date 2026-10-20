# Decoded view of the 48 double-encoded historical lines

Reading aid only. Every listed artifact is byte-unchanged and remains authoritative.
The repair is the cp1252 inverse, verified line by line by `decode.mjs --check`.
Very long lines are truncated here; the full decoded text is in `decoded-lines.json`.

## `proof/growth/2026-09-10-tool-audit/provider-fixed.json`

Line 50:

```
    "(async()=>{if(document.querySelector('.live-assistant')?.innerText.includes('Working…'))throw Error('Completed call still marked Working');const id=(await import('/src/studio/store.ts')).useStudio.getState().job.id;const saved=await(await import('/src/studio/assistant/chatHistory.ts')).readChatArchive(id);if(!saved?.threads.some(t=>t.entries.some(e=>e.kind==='assistant'&&e.text.includes('Will ... [truncated; full line in decoded-lines.json]
```

## `proof/growth/2026-09-10-tool-audit/provider-verified.json`

Line 58 (decoded through 2 encoding layers):

```
    "(async()=>{if(document.querySelector('.live-assistant')?.innerText.includes('Working…'))throw Error('Completed call still marked Working');const id=(await import('/src/studio/store.ts')).useStudio.getState().job.id;const saved=await(await import('/src/studio/assistant/chatHistory.ts')).readChatArchive(id);if(!saved?.threads.some(t=>t.entries.some(e=>e.kind==='assistant'&&e.text.includes('Will ... [truncated; full line in decoded-lines.json]
```

## `proof/growth/2026-09-13-industry-agents/hvac/final-tool-claims/changes.patch`

Line 478:

```
+const observedQsFinal = "## classify_draft_quantities — synthetic QA fixture\n\n### Tool receipt (this turn)\n\n- Tool: `classify_draft_quantities`\n- expectedJobId: `job-1f3f51c1-4210-4d76-820b-4508cdf59918`\n- input: hierarchy `qa-user-defined` revision `1`; nodes `building` → `walls`; items `a` = 0.1 m², `b` = 0.2 m² (both evidence `sample`, source `null`); assignment `a → walls`; `b` unassign ... [truncated; full line in decoded-lines.json]
```

## `proof/growth/2026-09-13-industry-agents/quantity-surveying/bundled-native-review-7a55db807d34/delivered-answer.md`

Line 3:

```
This is the new bundled-native receipt request `2d87d4bc-5fb4-4766-b9ee-698be72b34b9`, bound to a synthetic 5 m QA run with no gates; the recipe's maximum bay width is 2400 mm, but the realised bays here are 2400, 2400 and 200 mm (terminal-cut), so two full bays sit at the maximum and the third is a residual cut. The supplied quantities reconcile arithmetically: 2 end + 2 ordinary posts = 4 sites  ... [truncated; full line in decoded-lines.json]
```

## `proof/growth/2026-09-13-industry-agents/quantity-surveying/bundled-native-review-7a55db807d34/prompt.txt`

Line 83:

```
                                          "expression":  "3 bays × 2 rail rows = 6 cuts",
```

Line 102:

```
                                          "expression":  "5 lm net fence × 2 rail rows = 10 lm",
```

## `proof/growth/2026-09-13-industry-agents/quantity-surveying/bundled-native-review-7a55db807d34/sent-input.json`

Line 6:

```
      "prompt": "Review only: do not call any tools or perform any actions. Explain whether these supplied receipt quantities reconcile arithmetically with the supplied full-bays-terminal-cut layout. Give at most six short sentences, then Developer review of this delivered answer. This is a new bundled-native receipt, not the earlier equal-bay test. Distinguish the maximum2400 mm from the actual24 ... [truncated; full line in decoded-lines.json]
```

## `proof/growth/2026-09-13-industry-agents/quantity-surveying/bundled-native-review-7a55db807d34/supplied-evidence.json`

Line 80:

```
                                          "expression":  "3 bays × 2 rail rows = 6 cuts",
```

Line 99:

```
                                          "expression":  "5 lm net fence × 2 rail rows = 10 lm",
```

## `proof/growth/2026-09-13-industry-agents/quantity-surveying/native-bom-review-correction-e173b12b942c/delivered-answer.md`

Line 3:

```
Synthetic QA fixture bound to run `run-d511a32c-265e-4360-bde7-bbc49e3ea0cf`, recipeSet `xray-fencing-candidates-v1` r11, document sha256 `bb6c4525…d40131` (`fencing-5m.svg`). Calibration is a locked synthetic QA two-point, not an independently verified real-world ground truth; the receipt shows recorded internal consistency only.
```

Line 9:

```
- Rail cuts: 6 (`bom-cb-rail-cut`) ✅ matches 3 bays × 2 rows.
```

Line 10:

```
- Rail length: 10 lm (`bom-cb-rail-lm`) ✅ matches 5 m × 2 rows.
```

Line 12:

```
- Gates: none — job has `gates: []`; no gate boundary posts, hinges, latches, drop bolts or gate-opening line emitted.
```

Line 14:

```
Concrete / footing volume: not emitted. The recipe's role-keyed footing schedule (ordinary/end Ø250 d600; corner/junction/gate Ø300 d800) is present, but the component schedule for this recipe includes only post, rail and gate-base items — there is no concrete or footing-volume component configured. The receipt's absence of a footing line is therefore a configured-scope outcome, not evidence that  ... [truncated; full line in decoded-lines.json]
```

## `proof/growth/2026-09-13-industry-agents/quantity-surveying/native-bom-review-e173b12b942c/native-evidence.json`

Line 108:

```
                                                                                                "label":  "Needs human confirmation — maximum spacing and selected bay division",
```

Line 114:

```
                                                                                                "acceptedBy":  "QA automation — synthetic fixture only",
```

Line 120:

```
                                                                                                "label":  "Needs human confirmation — 762 mm effective sheet cover and two rail rows",
```

Line 126:

```
                                                                                                "acceptedBy":  "QA automation — synthetic fixture only",
```

Line 132:

```
                                                                                                "label":  "Needs human confirmation — role-specific footing diameters and depths",
```

Line 138:

```
                                                                                                "acceptedBy":  "QA automation — synthetic fixture only",
```

Line 144:

```
                                                                                                "label":  "Needs human confirmation — 2,000 mm double-gate component schedule",
```

Line 150:

```
                                                                                                "acceptedBy":  "QA automation — synthetic fixture only",
```

Line 156:

```
                                                                                                "label":  "Needs human confirmation — bay layout: equal",
```

Line 159:

```
                                                                                                "source":  "Candidate preparation value only; not site, engineering, supplier, or manufacturer approval. Verify against the selected product schedule; layout selected by QA automation — synthetic fixture only at 2026-09-13T11:08:01.987Z.",
```

Line 162:

```
                                                                                                "acceptedBy":  "QA automation — synthetic fixture only",
```

Line 418:

```
                                                                                                "label":  "Needs human confirmation — maximum post and bay spacing",
```

Line 430:

```
                                                                                                "label":  "Needs human confirmation — 90 mm paling cover and two rail rows",
```

Line 442:

```
                                                                                                "label":  "Needs human confirmation — role-specific footing diameters and depths",
```

Line 454:

```
                                                                                                "label":  "Needs human confirmation — 2,000 mm timber double-gate component schedule",
```

Line 706:

```
                                                                                                "label":  "Needs human confirmation — maximum line-post and bay spacing",
```

Line 718:

```
                                                                                                "label":  "Needs human confirmation — 1,800 mm mesh, 10,000 mm roll, one top rail and incident-strainer bracing policy",
```

Line 730:

```
                                                                                                "label":  "Needs human confirmation — role-specific footing diameters and depths",
```

Line 742:

```
                                                                                                "label":  "Needs human confirmation — 2,000 mm chain-wire double-gate component schedule",
```

Line 1039:

```
                                                               "decidedBy":  "QA automation — synthetic fixture only",
```

Line 1378:

```
                                                                                       "expression":  "3 bays × 2 rail rows = 6 cuts",
```

Line 1413:

```
                                                                                       "expression":  "5 lm net fence × 2 rail rows = 10 lm",
```

Line 1475:

```
                                                                         "label":  "Needs human confirmation — maximum spacing and selected bay division",
```

Line 1481:

```
                                                                         "acceptedBy":  "QA automation — synthetic fixture only",
```

Line 1487:

```
                                                                         "label":  "Needs human confirmation — 762 mm effective sheet cover and two rail rows",
```

Line 1493:

```
                                                                         "acceptedBy":  "QA automation — synthetic fixture only",
```

Line 1499:

```
                                                                         "label":  "Needs human confirmation — role-specific footing diameters and depths",
```

Line 1505:

```
                                                                         "acceptedBy":  "QA automation — synthetic fixture only",
```

Line 1511:

```
                                                                         "label":  "Needs human confirmation — 2,000 mm double-gate component schedule",
```

Line 1517:

```
                                                                         "acceptedBy":  "QA automation — synthetic fixture only",
```

Line 1523:

```
                                                                         "label":  "Needs human confirmation — bay layout: equal",
```

Line 1526:

```
                                                                         "source":  "Candidate preparation value only; not site, engineering, supplier, or manufacturer approval. Verify against the selected product schedule; layout selected by QA automation — synthetic fixture only at 2026-09-13T11:08:01.987Z.",
```

Line 1529:

```
                                                                         "acceptedBy":  "QA automation — synthetic fixture only",
```

## `proof/growth/2026-09-13-industry-agents/quantity-surveying/native-bom-review-final-e173b12b942c/delivered-answer.md`

Line 3:

```
On the synthetic 5 m QA run, recipe `recipe-colorbond-good-neighbour` lays the run out as equal bays of 1667, 1667 and 1666 mm; 2400 mm is the recipe's maximum bay width, not the realised spacing. Receipt 626fbc14-476c-4a92-8016-05c3b409e249 records 4 posts (2 end + 2 ordinary), 6 rail cuts, 10 lm of rail and 9 sheets — selected component quantities only, all numerically consistent with the three  ... [truncated; full line in decoded-lines.json]
```
