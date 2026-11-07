# X-12 Human review and rejection: re-proof on the assistant batch hook (wk-i13, 2026-11-07)

Re-proof only. `src/studio/LiveAssistant.tsx` changed in `155e447bb` (one import and one awaited line in `attachImages`, `proof/growth/2026-11-07-assistant-batch/README.md`). The X-12 register text names that file in its `Code:` list. No harness was edited. Own clone `C:\repos\xray-engine-w-assistant`, branch `feature/fix-assistant-batch-1107`, own dev server 127.0.0.1:8126 (node PIDs 72880 and 79080, created 2026-11-07 09:23:37 and 09:23:38), headless Chromium, desktop 1280x800 and tablet 834x1112, real pointer events. Development build only; the model is a scripted stand-in behind the app's own route, no live model. Jev review is pending.

## Expiry, both methods, on the committed tree

`node scripts/proof-expiry.mjs --register` (`logs/proof-expiry-register-tip.log`): `X-12  current  code unchanged since f18496c0`; 24 verified rows 24 current; 74 ticked rows outside the package 74 current, 0 expired. `rows.mjs` lists no `LiveAssistant.tsx` for X-12 (its package list is `proposalPreview.ts`, `ProposalPreviewFigure.tsx`, `PermissionControls.tsx`, `rejectChange.ts`, `rejectionJournal.ts`, `rejectionJournal.test.ts`, `chatHistory.ts`, `useAssistantChat.ts`, `ConversationView.tsx`). So no tool calls X-12 expired; the file is named only in the register text. The re-proof below was run because the row's text names it.

## What I ran

1. The row's package harness `x12-journal-conflict.mjs` (`rows.mjs` `harness: "x12-journal-conflict"`), copied unchanged from `proof/growth/2026-10-22-x12-permission-reachability/browser/` into `browser/` (`cmp` identical), run against my server (`--base=http://127.0.0.1:8126/`): **PASS, 14 checks (7 of 7 at desktop 1280x800, 7 of 7 at tablet 834x1112), 4 captures, zero browser errors**, `source.commit` `155e447bb`, `source.changes` empty (`browser/x12-journal-conflict.json`). Last recorded run (the same file in the package, commit `f18496c0`): PASS, 7 of 7 per viewport, 4 captures, zero errors. Identical check ids and counts.
2. The older journey `x12-permission-reachability.mjs` (the one that exercises the permission prompt that `LiveAssistant.tsx` hosts: the row's third `Code:` list), also copied unchanged (`cmp` identical) and run: **PASS at both viewports**, five prompts at each: every button inside the viewport and hit by a pointer at its centre; Deny, Escape and collapsing the panel each leave the saved design byte-identical; Allow once draws 1 wall; errors 0; 6 captures per run (`browser/x12-permission-reachability.json`). Last recorded run (`779f13cb`): PASS at both viewports.

No check failed, so nothing was classified.

## What I opened (final captures, `runs/`)

- `runs/desktop-1280x800/01-recorded-after-one-conflict.png`: the assistant panel reads "Rejected by you. The design is back to what it was before this change (design revision 4). Recorded in the task record." under "Drew design elements ... created 2 elements . design revision 3 . saved"; the design header shows 5 walls, 3 openings and "Undid: add 2 walls".
- `runs/tablet-834x1112/02-found-but-not-recorded.png`: "Rejected by you. ... The task that made it was found, but the rejection could not be recorded in its task record (it kept changing in another action or window); the rejection is recorded in this chat."
- `runs/desktop-1280x800/02-draw-prompt-reachable.png`: the permission prompt "The assistant wants to: Draw design elements", with Allow once, Allow for this chat and Deny all inside the viewport.
- `runs/tablet-834x1112/03-keyboard-focus-in-prompt.png`: the same prompt at 834x1112 with the focus ring on Deny.

The other captures of these two runs were not opened and are not claimed.

## Limits

As the row's own: a scripted provider, not a live model; the other window of the journal journey is a fixture write in the same page; development server only; no production, native or hardware claim. This re-proof shows the permission, rejection and journal behaviour unchanged on `155e447bb`; it does not exercise the attachment chooser (that is `proof/growth/2026-11-07-assistant-batch/README.md`).

Pin: Code commit `155e447bb1119b03848857d3e38f14bef6234036`. Code: `src/studio/assistant/PermissionControls.tsx`; `src/studio/assistant/permissionControls.css`; `src/studio/assistant/permissions.ts`; `src/studio/LiveAssistant.tsx`; `src/studio/assistantRail.css`; `src/studio/assistantPanel.css`; `src/studio/assistantRailBounds.test.ts`; `proof/growth/2026-10-22-x-assistant-fixture/fixture.mjs`. Re-proof: proof/growth/2026-11-07-reprove-X-12/README.md.
