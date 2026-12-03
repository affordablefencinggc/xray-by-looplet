# Proof worker brief (chief xray-engine-ad, 2026-11-04). Applies to every proof-only row.

You work UNATTENDED in your own idle clone. The chief is Claude chat xray-engine-ad. Four earlier workers (F-05, F-03, B-11, J-09) delivered with this brief and their READMEs are the model: proof/growth/2026-11-04-f05-closure/README.md and proof/growth/2026-11-04-f03-submittal-route/README.md.

## Rules (read C:/repos/xray-engine/CLAUDE.md first)
- Stage explicit paths only. No worktrees. No installs of any kind (node_modules exists in your clone; if a command fails because a package is missing, STOP and report BLOCKED). ASCII-only proof text. Synthetic fixtures only. Headless Chromium at desktop 1280x800 and tablet 834x1112 ONLY, real pointer events (never tap), open and read every capture you claim.
- Never edit PROFESSIONAL-A-Z-CHECKLIST.md, public/industry-coverage/*, scripts/src-test-files.json, CLAUDE.md or other shared files. Do NOT change application source (src/**) permanently. The only source edits allowed are the temporary deliberate breaks for the expected-red run, restored byte for byte (check `git diff -- src` is empty and compare blob hashes afterwards). If you find a real defect that makes the row's acceptance false, STOP and report it precisely (file, line, input, output); do not fix it.
- Never kill a process you did not start. Record each PID, command line and creation time you start; stop only those after re-checking identity. Use TEMP and TMP inside your clone (`$PWD/node_modules/.cache/w-tmp`). Remove throwaway profiles when done.

## Setup
`cd <your clone> && git status` (must be clean) `&& git fetch origin && git checkout -b <your branch> origin/codex/automatic-live-plan-trace-20261017` (the tip is 0454f5cbb or newer). Dev server: `export PATH="$PWD/node_modules/.bin:$PATH" TEMP="$PWD/node_modules/.cache/w-tmp" TMP="$PWD/node_modules/.cache/w-tmp"; mkdir -p "$TEMP"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port <your port>`. Check the port is free first and that the server log has no 'already in use'. The first page load after a cold start can time out: warm the server with one visit before the run. Claim your folder on the board: `node scripts/coord/board.mjs claim --chat <wk-name> --paths <your proof folder> --plan "<row> proof only" --branch <your branch>`; release at the end.

## The work (proof-only row)
1. Read the row's single line in C:/repos/xray-engine/PROFESSIONAL-A-Z-CHECKLIST.md (all of it: acceptance, newest update, remaining boundary) and the newest proof package it cites.
2. Copy the newest existing harness for the row into a NEW folder proof/growth/2026-11-04-<name>/browser/ UNCHANGED (verify with cmp), run it green at both sizes as the baseline.
3. Extend it with the checks your assignment lists. Each check reads page text or stored state (not only a screenshot). Add an --expect-red mode that makes ONE (or a few named) deliberate break of the source so the matching checks FAIL, runs the journey, requires exactly those to fail, then RESTORES the source. Make sure a break at one layer is not masked by a refusal at another layer (the F-05 worker had to break three layers).
4. Run green and expected-red at BOTH sizes. The green evidence JSON must record source.commit (your HEAD) and empty source.changes.
5. Read every capture you rely on.

## Deliverable
README.md in the new folder with sections: 'What I ran', 'What I read myself' (each capture opened and what it shows), 'What I relied on', 'Limits', 'Self-walk' (empty, duplicate, huge, reload), 'Proposed register wording' (whether the WHOLE acceptance sentence is demonstrated, honestly, and the remaining boundary if not), and a final line exactly in this form, with backticks and the row's own listed source files (the files the register line names; add any source file the journey really exercises): `Pin: Code commit \`<full sha of HEAD at the green run>\`. Code: \`path\`; \`path\`. Re-proof: proof/growth/2026-11-04-<name>/README.md.` Also file the captures: `node C:/repos/xray-coordination/shot-filer.mjs <your proof folder> --row <ROW> --label <name> --apply`. Commit only your proof folder with explicit paths, message ending `# checkpoint: <row>-proof` and the trailer `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Do not push (the chief fetches your branch from your clone).

## Final message (your return value)
Branch, full commit sha, README path, checks passed per size for green and for each expected-red, captures opened, an honest yes/no on whether the whole acceptance sentence is demonstrated and why, any defect or observation (not fixed), and confirmation that your server is stopped and your board claim released.
