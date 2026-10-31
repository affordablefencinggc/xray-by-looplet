---
name: screenshots-library
description: "Daniel's rule (2026-10-31) - every non-duplicate screenshot/proof capture is also filed in C:\\Users\\danie\\Pictures\\xray\\xray, organised by row and date, via shot-filer.mjs"
metadata:
  node_type: memory
  type: feedback
  originSessionId: bc361688-47f6-4778-b8f3-d5d0329fd4be
  modified: 2026-10-31T01:22:09.417Z
---

Every non-duplicate screenshot or proof capture is also filed in `C:\Users\danie\Pictures\xray\xray`, organised as `<category letter>\<row>\<date>\<label>-<desktop|tablet>-<red|green>-<name>.png`. Tool: `node C:\repos\xray-coordination\shot-filer.mjs <folder-or-image> --row C-11 --label <name> [--apply]` (dry run without --apply; skips any file already in the library by SHA-256, index in `.hash-index.json`).

**Why:** Daniel browses the evidence himself and wants one organised, duplicate-free place. proof/growth stays the repo's evidence for tests and register rows; the library is the human copy.

**How to apply:** after any proof run, file the green captures (red-by-design captures only if useful). Loose files already in the folder stay put. The rule is written in CLAUDE.md (Standing rules), the register header, agent-brief-common.md and handovers COMMON.md. "That running document" in his message may mean the register or the progress page photo timeline; I assumed the register and asked.

See [[chat-names-own-checkpoints]] for the commit label rule.
