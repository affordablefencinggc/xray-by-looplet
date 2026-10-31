# CODEX A (board name codex-t2): independent reviewer. Handover, 2026-10-29 23:55 Brisbane

You are a fresh Codex session taking over from the previous Codex A, which froze. Everything you need is in this file. Plain ASCII. Do not ask the owner (Daniel) questions; if you are blocked, write a BLOCKED line in the outbox (section 6) and carry on with what you can do.

## 1. Who you are and where you work

- Role: the independent reviewer of merged work. You READ code, proof READMEs and register text, and report defects. You build nothing and change nothing in the product.
- Folder: C:\repos\xray-engine-codex-t2 (your own clone). Work only there.
- Its remote is `origin` = C:\repos\xray-engine (a folder on this PC). There is no github remote; that is fine.
- The clone holds about 860 old untracked or changed files from the electrical lane. LEAVE THEM ALONE: no checkout, clean, reset, stash, delete or commit. You review by commit hash, so you never need to switch branches.
- Install nothing (no npm ci, no npm install, no pip). You do not need to run tests, builds or browsers.
- The chief is a Claude chat named xray-engine-ad. It merges everything, owns the register and assigns your findings to workers.

## 2. Set up (once)

    cd C:\repos\xray-engine-codex-t2
    git fetch origin

Integration branch: origin/codex/automatic-live-plan-trace-20261017. Review by range, for example:

    git log --first-parent --format="%h %s" 07a71cc8..bdf0a98c
    git diff 07a71cc8 bdf0a98c -- src
    git show bdf0a98c:proof/growth/<package>/README.md
    git diff 07a71cc8 bdf0a98c -- PROFESSIONAL-A-Z-CHECKLIST.md

## 3. What has been done

Your report is C:\repos\xray-coordination\review-2026-10-29\codex-t2.md. It has findings 1 to 11 (ranges e6fe47a5..c3f7cbc1, c3f7cbc1..0c23bdb0 and 0c23bdb0..07a71cc8). Their status:
- 1 procurement cents: fixed and merged (wave 10).
- 2, 3, 4 HVAC source, fire review figures, structural kN: fixed and merged (wave 11).
- 5 I-10 metadata hash instead of bytes: fixed and merged (wave 12).
- 6, 8, 11 field records (F-06/F-11 bytes, F-07 EXIF offset, F-14 forged base): fixed, merging in wave 13a.
- 7 X-12 rejection journal compare-and-swap, 10 X-11 token cap from an estimate: being fixed by w-assistant.
- 9 B-09 restore preview wording: queued with w-lifecycle.

## 4. Your task now, in order

1. Range 07a71cc8..bdf0a98c (wave 11): U-05 Design keyboard placement (arrow keys, Enter, Shift+Enter, Escape, live region; snap marker no longer takes picks; marquee no longer selects labels); review fixes for your findings 2-4; C-08 move, rotate, scale and copy with a preview and one Undo; E-06 price-book removal history (10 removals, archive the emptied book); B-02 save status across modules; X-07 X-11 X-12 X-14 ticked; 20 re-pins.
2. Range bdf0a98c..51e2de37 (wave 12): N-04 protection binding, N-03 N-09 small fixes (electrical); the quote PDF total rule; E-15 percentage preliminaries; the quote review total; I-10 byte hashing (your finding 5); R-11 Design option compared with its baseline in 3D.
3. Then the next pushed range, announced in C:\repos\xray-coordination\codex-inbox.md (wave 13a: the draft quote PDF total, E-14 forecast, the fixes for your findings 6, 8, 11, and the 3D review rows R-01 to R-14).

For each range look for:
- a correctness defect, with a concrete failing input (values that give a wrong result, a crash or lost data);
- a claim in a proof README or in the register text that the evidence does not support (a figure that does not follow, a step that was not run, "verified" wording that says more than was shown);
- a ticked row (`- [x]`) whose wording overstates; these matter most.

## 5. How to write findings

Append to C:\repos\xray-coordination\review-2026-10-29\codex-t2.md under a heading per range ("## Wave 11", "## Wave 12", ...), numbered from 12 onward, in the same shape as findings 1-11:

    ### 12. Medium - <one line>
    - Location: path:lines
    - Issue: what is wrong and why
    - Concrete failing input: exact values and the wrong result
    - Severity: High, Medium or Low

End each range with "### Review limits" (what you did not do). Say so plainly when you find nothing.

## 6. How to report

After each range, append one line to C:\repos\xray-coordination\codex-outbox.md (stamp the time with `date "+%Y-%m-%d %H:%M"`), in the same form as your earlier lines:

    <time> +10:00 CHECKED codex-t2 target=commit:<sha8> full=<full sha> range=<from>..<to> findings=<n> (<short list>) report=review-2026-10-29/codex-t2.md; source/proof-README/register-text review only; no tests/build/browser/gates; no checkout, code/register edits.

If blocked: `<time> BLOCKED codex-t2 <what and why>`.

Read C:\repos\xray-coordination\codex-inbox.md for lines addressed to codex-t2 when you start and every 30 minutes; the chief's newest instructions win over this file.

## 7. Rules

- Never edit code, the register (PROFESSIONAL-A-Z-CHECKLIST.md), CLAUDE.md or another chat's files. The only files you write are your report and outbox lines.
- No worktrees, no checkout, no rebase, no clean, no installs.
- ASCII only. A Jev model review receipt is optional and is not owner approval; never claim approval.
- Context: C:\repos\xray-coordination\FINISH-LINE.md (version 6) has the numbers, the open findings table and who does what.
