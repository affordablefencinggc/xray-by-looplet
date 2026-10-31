---
name: feedback-check-live-owner-before-touching-clone
description: "Before working in a worker clone, check that no live chat already owns that worker name; an uncommitted one-line change in src is usually a running --expect-red break, not a leftover"
metadata:
  node_type: memory
  type: feedback
  originSessionId: a9a3e1d6-025b-482e-9f2d-c7f299dc2fe4
  modified: 2026-10-30T10:52:07.601Z
---

On 2026-10-30 Daniel pasted the w-services handover into a new chat (xray-engine-41) while xray-engine-36 was already w-services, with a background --expect-red chain running in C:\repos\xray-engine-w-services. The new chat took the uncommitted `units: "mm"` in glbFederation.ts for a dead session's leftover and reverted it mid-run, which tainted breaks 4 and 5. xray-engine-36 kept the lane and the new chat stood down.

**Why:** the red harnesses (withBreak in r12-glb.mjs and similar) write a break into src, wait, run the browser, then write the clean bytes back. Touching src during that window corrupts the evidence without leaving any visible trace in git.

**How to apply:** when given a worker name, before editing anything in its clone: run ListAgents and see whether another live session already works under that name ([[project-w-editor-lane]] is an example of a chat being switched to a new name); read the board claim; and look for running node harness processes (Get-CimInstance Win32_Process, command lines with the proof folder or --expect-red) and chrome-headless-shell. If a live owner exists, message it and stand down; do not edit, not even to "restore" a line. See [[feedback-no-worktrees-feature-branches]].
