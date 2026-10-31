---
name: feedback-ask-before-installing
description: "Owner rule 2026-10-26: ask Daniel before installing, adding or upgrading ANY package or tool on the xray project, npm ci in a clone included; corrected 2026-10-27 (an older version of this note called npm ci an exception, which was wrong)"
metadata:
  node_type: memory
  type: feedback
  originSessionId: bc361688-47f6-4778-b8f3-d5d0329fd4be
  modified: 2026-10-27T11:17:36.365Z
---

Daniel follows a rule of asking before installing packages and wanted it on the xray project after a Codex session ran an install (it was `npm ci` from my own setup brief, which adds nothing beyond package-lock.json). After that he removed the npm ci exception: CLAUDE.md rule 6 says "This includes `npm ci` in your own clone", and codex-work/README.md and WORK-MAP.md say there is no exception.

**Why:** installs change the machine and the dependency lists without the owner knowing; he wants to approve them.

**How to apply:** do not run npm/pnpm/yarn install, add or ci, pip install, winget, choco, scoop, brew, `npx -y`, `playwright install`, or add anything to package.json, package-lock.json or engine/python/requirements.txt without his yes in chat (say what, from where, why; use AskUserQuestion for a clear yes). A yes covers only what was named (for example "npm ci from package-lock.json into each worker clone's own node_modules").

**What went wrong 2026-10-27:** I briefed six workers that `npm ci` in their own clone was allowed, trusting this note and the SessionStart hook text ("npm ci is allowed"), both stale against CLAUDE.md rule 6. A peer session (xray-engine-36) caught it before it ran its own install. I corrected the brief (C:\repos\xray-coordination\agent-brief-common.md), asked Daniel directly, and he said yes to npm ci in each worker clone (about 21:12). Workers may have run npm ci minutes earlier under the wrong brief; that was reported to him. LESSON: when a memory note, a hook or a brief disagrees with CLAUDE.md, CLAUDE.md (the owner's written rule, newest date) wins; re-read the rule before writing a brief that tells others to do something it covers. The guardrail hook (scripts/guardrails/hook.mjs, `installsPackage`) still lets npm ci pass silently: that disagrees with the written rule and is Daniel's file to change.
