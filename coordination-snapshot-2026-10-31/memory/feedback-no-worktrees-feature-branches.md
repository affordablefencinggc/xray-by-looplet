---
name: feedback-no-worktrees-feature-branches
description: "Daniel's rule from 2026-10-24 - no git worktrees at all, feature branches only, every chat checks the others' plans and files before editing and waits for a message on collision"
metadata:
  node_type: memory
  type: feedback
  originSessionId: bc361688-47f6-4778-b8f3-d5d0329fd4be
  modified: 2026-10-24T06:17:01.520Z
---

No git worktrees, at all. Work on feature branches. Every chat checks the other chats' plans and work before editing, and if it would collide it stops and waits for a message from the other chat.

**Why:** several chats (Chat 2, OpenCode, this one, spare ones) share one folder and one branch; worktrees, Vibe agent worktrees and re-proof runs that rewrite proof files caused collisions and left a stray unmerged commit in a Vibe worktree (found 2026-10-24). Daniel wants no overlap in files.

**How to apply:** the rule is in CLAUDE.md ("Working rules for chats") and enforced in `scripts/guardrails/hook.mjs` (denies `git worktree add|move|lock|repair`, EnterWorktree, Agent isolation "worktree"). Before editing run `node scripts/coord/board.mjs status`, then `claim` your files with a plan; if another chat holds them, message it and wait; `release` when committed. The board lives outside the repo at `..\xray-coordination\board.json`. A folder holds one branch, so parallel work needs its own `git clone`, never a worktree. Never edit, restore or stage another chat's files. Related: [[feedback-chat-names-own-checkpoints]], [[feedback-fewer-layers-clear-choices]].
