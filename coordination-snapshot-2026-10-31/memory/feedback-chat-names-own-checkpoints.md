---
name: feedback-chat-names-own-checkpoints
description: "Daniel's rule (2026-10-22) that the chat itself names the checkpoint, so commits no longer wait for Daniel to name one"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 69c04918-a95e-4a90-9a05-e742b30c2d15
  modified: 2026-10-25T09:06:22.254Z
---

Daniel said "new rule. chat makes named checkpoint": the chat names the checkpoint itself and may commit, using `# checkpoint: <row>-h1` / `-h2` in the commit message and command.

**Why:** the SessionStart hook blocks commits without a named checkpoint, and waiting for Daniel to name each one stalled the per-row H0/H1/H2 flow.

**How to apply:** commit at H0, H1 and H2 of each row with explicit paths only and a `# checkpoint:` tag (done for d15-h1 and d15-h2); H2 ends with a push to the `github` remote. Still never `git add -A`, reset --hard, rebase or force-push. See [[xray-two-codebases]].

**Update 2026-10-25:** the hook (scripts/guardrails/hook.mjs) used to ask Daniel for a permission click whenever a git commit, push or merge lacked the label, which left other chats sitting on "waiting" for hours. It no longer asks for commit, push or merge (merged 0e4d995c); rebase, stash, reset --hard, force push and checkout -- . still ask unless labelled. Caution: the hook scans the whole Bash command text, so a heredoc or test string that merely contains the words of a blocked command gets the whole command blocked; use the Edit/Write tools for such text.
