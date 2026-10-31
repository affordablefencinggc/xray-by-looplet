---
name: reference-engine-fencing-post-count
description: "Legacy engine fencing pack undercounts posts (floor+1, 1 post for a 2 m run); executed proof 2026-10-17; engine/python is pinned so not fixed; the frozen BOM kernel already uses ceil"
metadata:
  node_type: memory
  type: reference
  originSessionId: 736754ad-afa1-429b-95eb-cb1dd39d055c
  modified: 2026-10-17T13:33:24.038Z
---

`engine/python/xray/packs_fencing.py` `_posts_for_run` is `int(L/spacing + 1e-9) + 1`. Executed 2026-10-17 with 2.4 m spacing: 2.0 m run gives 1 post (should be 2), 5.0 m gives 3 (centres 2.5 m, over the 2.4 m maximum; round-up rule gives 4), 7.3 m gives 4 (round-up gives 5); exact multiples such as 2.4 m and 48.0 m are right. The pack marks a spacing-derived count `needs-human`, so it is flagged, but the number is still low.

**Why it matters:** it contradicts [[feedback-round-up-always]] (spacings are maximums, `ceil(length / centre) + 1`). The frozen job-to-BOM contract (`XRAY-BOM-CONTRACT.md`, `bomRules.ts`, `job_bom.py`) already uses `bays = ceil(span / limit)`, so the studio's BOM path is not affected; only the legacy `engine.run` fencing pack is.

**How to apply:** `engine/python` is pinned by the qualified build, so do not edit it without Daniel naming a checkpoint and re-qualifying. Not fixed as of this note. If asked to fix: change to `ceil(L/spacing - 1e-9) + 1`, update the formula text in the quantity and `test_*` expectations, and re-run the engine parity gate.
