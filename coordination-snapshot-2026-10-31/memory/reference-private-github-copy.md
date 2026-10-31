---
name: reference-private-github-copy
description: "Private GitHub copy of the X-Ray work branch (created 2026-10-18), why a plain push from the work copy fails (shallow clone), and how the push was done"
metadata:
  node_type: memory
  type: reference
  originSessionId: 76fb96ce-6661-4f28-bd37-fa686dee5971
  modified: 2026-10-17T18:26:52.040Z
---

Private repo: https://github.com/affordablefencinggc/xray-by-looplet-claude-work (PRIVATE, holds only branch `claude/scene-render-3js-20261017`, tip `5ae17507` when created). Daniel asked for it so others can look at the work without touching the public `affordablefencinggc/xray-by-looplet` (public, 7 branches, pushedAt 2026-10-14T02:29:28Z: never push there without his word). The history carries real business price data, so it must stay private. Jev is NOT a GitHub user to invite: it is the Grok reviewer (`jev-1.13.0`, see `CODEX-HOVER-LOG.md` in the work copy) that works through Daniel's own login. Asked for "Jev's username" Daniel answered `affordablefencinggc` (the owner) and got angry when I asked again: never ask for a Jev username or offer an invite.

**Fixed 2026-10-18 (later the same day):** the work copy now has remote `github` (this private repo), was un-shallowed from it (`git fetch --unshallow github`, 354 commits, fsck exit 0), and its branch tracks `github/claude/scene-render-3js-20261017`. Plain `git push` from the work copy now goes to the private repo (still needs a named checkpoint). `origin` is still the local mirror (shared with Codex's checkout `C:\repos\xray-engine`), and the mirror itself is still shallow.

**The trap (before that fix):** the Codex work copy and the local mirror (`...\ple\work\mirrors\xray-by-looplet.git`) are shallow clones cut at `ee4372e4`. Pushing straight from them to an empty GitHub repo fails with "did not receive expected object 1934dbcc". The missing parent exists on the public repo.

**How it was done (no change to the shared `C:\repos\xray-engine\.git`):** scratch bare repo; `git fetch <public url> 1934dbcc…` (12 commits, 22 MB, read-only); `git fetch --update-shallow <common git dir> +branch:branch`; delete the scratch repo's own `shallow` file; confirm `rev-list --objects` and `fsck --connectivity-only` pass; push from the scratch repo. The push command carries `# checkpoint: private-share` (the guardrail hook requires a named checkpoint for every push).

See [[project-trace-framing-stage]] and [[project-boundaries-next]] for what the branch contains.
