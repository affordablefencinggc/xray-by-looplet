---
name: reference-takeoffitems-nul-byte
description: takeoffItems.ts held one raw NUL byte (marker group key separator); fix delivered as markerGroupKey with a code point 0 escape (cf9f21e5). Git diff and merge never treated it as binary (NUL past byte 8000); grep and ripgrep did. Measure before claiming
metadata:
  node_type: memory
  type: reference
  originSessionId: 6a8836eb-d065-4e60-a679-b68dca5b7e81
  modified: 2026-10-27T19:37:45.353Z
---

`src/studio/takeoffItems.ts` held one raw NUL byte (0x00) as the separator in the marker group key (`${measurement.sheet}<NUL>${measurement.itemId}`, line 538 at 3847b027). **Fixed 2026-10-28** on feature/editing-nul-key (code cf9f21e5, proof 94728f2a): exported `markerGroupKey(sheet, itemId)` with a `\u0000` escape, same key value (117 pairs compared against the old template, bytes included), tests pin it and check the file has no NUL; 0 of 1,758 text-type files under src, scripts, planning, engine/python, contracts hold a NUL now.

**What it really did (measured):** `git ls-files --eol` said `i/-text`; grep and ripgrep (the Grep tool) read the file as binary ("Binary file matches", no lines); a tool that rewrites the file could drop the byte and silently change the key. **What it did NOT do:** git's own diff, `--numstat` and merges treated it as text, because git inspects only the first 8000 bytes for a NUL and this one was at byte 24,648 (scratch-repo control: NUL before 8000 gives `- -`, after gives `1 0`).

**Why this note exists:** I first told the chief, in four places (T-05 README and gates, delivery 4, the Topic 1 review, my own memory), that "git prints Binary files differ". I had inferred it from `git ls-files --eol` and the Grep tool's message and never ran `git diff`. The chief scheduled a fix on that report. I corrected all of it on 2026-10-28. Lesson: when a claim is the stated reason for work someone else schedules, run the one command that shows it (here `git diff --numstat`) before reporting. See [[feedback-regex-backslashes-in-generated-edits]] for why the patch was a Write-tool script with exact-once matching.
