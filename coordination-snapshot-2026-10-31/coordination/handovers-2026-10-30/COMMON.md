# Common to every handover, 2026-10-30 18:55 (the chief, xray-engine-ad)

- Integration branch is codex/automatic-live-plan-trace-20261017 at bc2477a36 (wave 35, pushed to github). 75 of 375 rows verified; 20 of 20 and 55 of 55 ticked rows are current. Merge it into your branch before anything else (merge, never rebase).
- Disk is 99 percent full: no new clones, TEMP and TMP inside your own clone, remove headless browser profiles after every run, never copy capture folders.
- Headless browser only, desktop 1280x800 and tablet 834x1112, real pointer and keyboard events. Open and read every capture before you claim anything about it.
- Per row: tests first and red, fix, break the fix and watch it go red, browser journey green and expected-red at both sizes, gates (node scripts/run-src-tests.mjs, npx tsc --noEmit, npm run build, planning suites), then node scripts/proof-expiry.mjs and --register; re-run any ticked row you expire in the same branch with its harness copied unchanged and give a pin line (Code commit sha. Code: files. Re-proof: path).
- Claim files on the board before editing: node scripts/coord/board.mjs status, then claim; release when you deliver. Stage explicit paths only. No worktrees, no rebase, no reset --hard, no clean, no force-push. Commit messages end with a checkpoint label.
- Never edit the register, public/industry-coverage, scripts/src-test-files.json, package.json or CLAUDE.md: they are the chief's. List new test suites in your delivery.
- Install nothing without Daniel's yes (npm ci in your own clone only if package-lock.json changed and the message that started you allowed it).
- Jev review is pending: never claim approval. No production, native or hardware claim. Never claim a row is verified: that is the chief's call.
- Ask Daniel nothing. Write OWNER-QUESTION with a safe default you applied and carry on.
- Codex chats report with DELIVERED, CHECKED or BLOCKED lines in C:\repos\xray-coordination\codex-outbox.md and read codex-inbox.md every 30 minutes. Claude chats report to xray-engine-ad by message. Stamp every line with date "+%Y-%m-%d %H:%M".

- Screenshots (Daniel, 2026-10-31): every non-duplicate screenshot or proof capture is also filed in C:/Users/danie/Pictures/xray/xray, organised as <category letter>/<row>/<date>/<label>-<desktop|tablet>-<red|green>-<name>.png. File them with `node C:/repos/xray-coordination/shot-filer.mjs <folder-or-image> --row C-11 --label <name> --apply` (without --apply it only previews; any file already in the library by SHA-256 is skipped). proof/growth still holds the evidence that tests and the register name; the library is the browsable copy. Loose files already in that folder stay where they are.
