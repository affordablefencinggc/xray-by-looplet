# STORE-01 Project draft writes and recovery

At `82468d88d`, run `node proof/growth/2026-12-04-structural-project-storage/verify.mjs` from the repository root. Node 24.19.0 exited 0. The production `saveIndustryDraft` and `readIndustryDraftLibrary` functions ran in separate module instances against shared, in-memory Web Storage and FIFO exclusive locks. The executable compares the entire winning forms, the sibling slot, both project keys and the unaffected project's serialized bytes.

| Synthetic project | Library revision | Structural revision | Mass and undamped period | Steel and concrete members |
| --- | ---: | ---: | --- | --- |
| synthetic-structural-alpha | 4 | 3 | 4,000 kg and 2*pi s | ST-24 and A-PC-41 |
| synthetic-structural-beta | 2 | 2 | 1,000 kg and pi s | B-ST-7 and PC-14 |

Eight exclusive requests led to six adapter writes, four to `xray.industry-drafts.v1:synthetic-structural-alpha` and two to `xray.industry-drafts.v1:synthetic-structural-beta`. All six used localStorage. Session storage received zero writes. At structural revision 1, the first alpha writer won with 4,000 kg and the competing 9,000 kg edit was refused. Beta's independent update and alpha's roofing slot revision 1 survived. Reopening alpha allowed the second session to save A-PC-41 with the winning inputs.

Production backup capture and fresh archive import preserved the adapter's bytes. The restore planner selected the alpha localStorage key and assigned a fresh generation. The harness applied this one planned mutation in memory. A delayed writer with the correct structural revision and old generation was refused. The named alpha schedule review survived the study changes, then became out of date when its member length changed. The two pinned fingerprints, `9670c77380680ef7` and `3e4378741155504c`, were also computed from the same fixtures using the pre-study source at `1351c9ac0`.

Three one-change runtime substitutions of the queried adapter module each made the verification exit 1. Redirecting writes to sessionStorage lost the first saved forms, bypassing the slot revision allowed both competing writes, and bypassing the generation check admitted the delayed writer. These substitutions ran through a Node module load hook with the tracked product source untouched.

The existing browser proof seeds a draft through `updateIndustryDraft` and `localStorage.setItem`, then opens and reloads the project. The structural form test also uses `updateIndustryDraft`. This check exercises the actual production save adapter called by `IndustryDraftHost`. Browser Web Locks scheduling, React edit events, the IndexedDB backup catalogue and the full restore journal are outside this proof. The backup records port supplied only the synthetic project's recorded draft bytes.
