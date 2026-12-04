# TICK-READY: U-01 Role-specific workspace presets (proposed by OpenCode, 2026-11-11)

OpenCode never ticks a row. This is the text the chief pastes into the register and into
`proof/growth/2026-10-22-az-pricing-rows/rows.mjs` after the gates pass on the merge.

Proof package: `proof/growth/2026-11-11-u01-roles-preset/` (README.md, the widened harness, the unchanged 2026-10-22
harness, three red runs, 8 inspected captures).
Branch: `feature/oc-u01-q05` in `C:/repos/xray-engine-oc-a`. Source commit of the run: `1e2f82194ab6a068b4b317f2a3c687ee046f130d`
(the integration tip `464fdc6f3` merged in, no rebase). Owner answer: question 12 of 2026-11-10, "a role only picks the opening
screen; every tool stays visible". Dev server: `http://127.0.0.1:8142/`, started through `scripts/with-app-env.mjs` so the app
runs with the repository's own `VITE_AUTH_ENABLED=false` (the same state the chief's `npm run dev` starts); 0 browser console
or page errors at both sizes.

## 1. The register line (replace the whole U-01 line in PROFESSIONAL-A-Z-CHECKLIST.md)

```
- [x] **U-01 Role-specific workspace presets** - Architect and estimator get useful tools without separate data copies. State: verified (assessed 2026-11-11, OpenCode's tick-prep for the chief; Jev review pending). Settings > Layout starts with 'Where the app opens': Everyone, Architect and Estimator, each with a sentence saying what it does. A preset chooses where the app opens and nothing else - every screen, panel and command stays visible, which is the owner's answer of 2026-11-10 to question 12 ('a role only picks the opening screen; every tool stays visible'). Everyone opens on Drawings, Architect on Design > Sketch & redesign, Estimator on Estimate > Costs & pricing. The choice belongs to this browser profile and not to a person: there are no accounts yet, so anyone using this browser profile gets the same preset, and the screen says so; when the browser cannot keep the choice the screen says 'This choice is for this visit only' instead. No separate data copies: the same project is open under every preset (the same project id), the saved project record is byte-identical after switching, and choosing a preset writes nothing else - every localStorage key, every sessionStorage key and every IndexedDB record of the browser profile were compared before and after the click, and only the preset key and the remembered-screen keys changed. In the browser at desktop 1280x800 and tablet 834x1112 with real clicks and reloads: with no preset the app opens on Drawings; choosing Architect and reloading opens Design > Sketch & redesign; choosing Estimator and reloading opens Estimate > Costs & pricing; under the estimator preset all six main screens are still reachable; an explicit link (?pane=model) wins over a preset; and Everyone returns the app to Drawings. The reopen precedence is now stated here too: the remembered last screen of the project wins over the preset after the first open, and choosing a preset clears the remembered screens so the preset decides the next open. Three expected-red runs, no source edit, red exactly where the broken behaviour lives: the preset branch removed, the remembered screens not cleared, and a preset that writes a second project record. Code: `src/studio/rolePreset.ts`; `src/studio/rolePreset.test.ts`; `src/studio/SettingsRail.tsx`; `src/studio/Studio.tsx`; `src/studio/lastPane.ts`. Proof: `proof/growth/2026-11-11-u01-roles-preset/README.md`. No production, native or customer-data claim. [section 03]
```

Note for the chief: the old line carried a duplicated "Earlier assessment (partial, 2026-09-10)" paragraph and named two old
code commits (`a4918205`, `8d378fd7`) that are older than the proof. The text above drops the duplicate and names the
behaviour, not a commit. The old line's proof pointer `proof/growth/2026-10-22-u01-role-presets/steps/U-01.md` stays on disk
untouched.

## 2. The register's totals that move with this tick

- `planning/professional-coverage/validation.json`: `"verifiedRequirements": 102` -> `103`.
- The register prose line: "**102 A-Z rows carry a verified state, and 102 rows are ticked:**" -> "**103 A-Z rows carry a verified
  state, and 103 rows are ticked:**", and `U-01` added to the list of ticked ids in that same sentence (the crosswalk test
  `planning/professional-coverage/audit-crosswalk.test.mjs` line 278 compares that list with the ticked rows).
- The state table in the register: verified 102 -> 103, partial 107 -> 106, gap 146 unchanged.
- `node planning/professional-coverage/generate.mjs` regenerates `public/industry-coverage/*` (the chief's file).

## 3. The rows.mjs entry (chief's file) - the whole proposed entry

```js
  "U-01": {
      "title": "Role-specific workspace presets",
      "state": "verified",
      "pkg": "proof/growth/2026-11-11-u01-roles-preset",
      "harness": "u01-role-presets",
      "acceptance": "Architect and estimator get useful tools without separate data copies.",
      "priorState": "partial",
      "reading": "I read it as: an architect and an estimator can each be put straight in front of the tools they use, and neither needs their own copy of the project. The presets exist and choose where the app opens; the owner's answer of 2026-11-10 to question 12 settles that a role only picks the opening screen and every tool stays visible. What was left was the proof: a fresh run on the current tip, and a wider no-copy check than the one project key the old run compared.",
      "summary": "Settings > Layout starts with 'Where the app opens': Everyone, Architect and Estimator, each with a sentence saying what it does. Everyone opens on Drawings, Architect on Design > Sketch & redesign, Estimator on Estimate > Costs & pricing. A preset chooses where the app opens and nothing else: no screen is hidden, no project data is copied and nothing in the project changes; an explicit link (?pane=model) wins over it; unknown or unreadable stored values read as Everyone; and the choice belongs to this browser profile, which the screen says, with 'This choice is for this visit only' when the browser could not keep it. The reopen precedence: an explicit link first, then the remembered last screen of the project, then the role preset, then Drawings; choosing a preset clears the remembered screens so the preset decides the next open. On the tip 464fdc6f3 (merge b4c3279b8) the 2026-10-22 journey passed unchanged at 1280x800 and 834x1112, and a widened journey passed 21 of 21 checks at each size: the three fixed roles, the words on screen, the architect and estimator openings after a reload, the same project id and a byte-identical saved record under every preset, all six main screens still reachable, the explicit link winning, every localStorage key, every sessionStorage key and every IndexedDB record of the browser profile unchanged by the choice of a preset, the remembered screen winning after the first open, and the visit-only sentence when the storage refuses the write.",
      "changed": [
          "No source file was changed for this proof. The package is proof only.",
          "`proof/growth/2026-11-11-u01-roles-preset/browser/u01-role-presets.mjs` (new): the 2026-10-22 journey with the census's widened checks added - the full-store comparison (localStorage, sessionStorage and IndexedDB), the reopen precedence and the visit-only sentence. Every assertion of the 2026-10-22 file is kept, in the same order and with the same words; `DIFF-vs-2026-10-22.md` holds the diff.",
          "`proof/growth/2026-11-11-u01-roles-preset/browser/u01-role-presets-2026-10-22-unchanged.mjs` (new): a byte-identical copy of the 2026-10-22 harness (sha256 19d6d32b2b8b8e6805f65625b3d79557d9f3e22c4a46f1a9128304330924cb1b) with only the name of the file it writes changed, so it cannot overwrite the wide run's result."
      ],
      "code": [
          "src/studio/rolePreset.ts",
          "src/studio/rolePreset.test.ts",
          "src/studio/SettingsRail.tsx",
          "src/studio/Studio.tsx",
          "src/studio/lastPane.ts"
      ],
      "suites": [
          {
              "name": "role presets",
              "log": "tests/role-presets-suite.log",
              "note": "rolePreset.test.ts, run on the tip by the chief"
          }
      ],
      "red": [
          "Three expected-red runs, no source edit, each one module rewritten in the TRANSFORMED module the dev server sends and served through a Playwright route; the rewrite had to be found exactly once or the route failed the request. 'no-preset-branch' (the preset branch in Studio.tsx emptied): the app opened on Drawings instead of Design and the two preset openings and the no-remembered-screen check went red (36 of 42 records pass). 'no-clear-last-panes' (clearLastPanes removed in SettingsRail.tsx): the remembered screen won over the estimator preset and the clearing check went red (36 of 42). 'second-project-record' (the preset click also writes a second project record): 'no second project record was created' and 'choosing a preset changes nothing else in the browser storage' went red (38 of 42). The rewritten module was served 8 to 10 times per viewport with no problems."
      ],
      "browser": [
          "At 1280x800 and 834x1112 with real clicks and reloads, headless Chromium against the dev server of the clone. Click paths: Settings > Layout > Architect and reload; Settings > Layout > Estimator and reload; each of the six main tabs; reload with ?pane=model; Settings > Layout > Everyone and reload; a second browser profile whose localStorage refuses the preset key. 21 of 21 checks at each size, 42 records, 0 browser console or page errors. Eight captures were opened and read: the Layout control with the Architect preset and the browser-profile sentence, the app reopened on Design, the app reopened on Estimate, and the visit-only sentence with a refusing storage, at both sizes."
      ],
      "limits": [
          "There are no accounts, so a role cannot belong to a person; the preset belongs to the browser profile and is shared by anyone using it. This is the owner's answer of 2026-11-10 (question 12), not a claim that roles are per person.",
          "A preset chooses the opening screen only. It does not change which tools, panels or commands are shown, so an architect and an estimator see the same app.",
          "The remembered last screen of the project wins over the preset after the first open; the preset decides the first open after it is chosen, or any project with no remembered screen.",
          "The role names are three fixed choices; there is no engineer, surveyor or builder preset and no way to define one.",
          "Verified in the live development browser on this PC at desktop 1280x800 and tablet 834x1112 only: no production build, native build or hardware claim, and Jev review is pending."
      ]
  },
```

## 4. Every other file that names U-01 as partial (grep of the whole repository)

Files the chief edits with the tick:

- `PROFESSIONAL-A-Z-CHECKLIST.md` (the row above, the totals, the ticked-id sentence).
- `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` (the entry above).
- `planning/professional-coverage/validation.json` (`verifiedRequirements`).
- `public/industry-coverage/*` (generated by `node planning/professional-coverage/generate.mjs`; `catalogue.json` carries the old
  U-01 assessment text and the old proof path).
- `planning/WHERE-TO-SEE-IT.md` line 112: the U-01 row points at
  `proof/growth/2026-10-22-u01-role-presets/runs/tablet-834x1112/01-role-preset-architect.png`; the new capture is
  `proof/growth/2026-11-11-u01-roles-preset/runs/tablet-834x1112/01-role-preset-architect.png`.

Files that record history and must NOT be edited: `CHANGES-2026-10-22-TO-24.md`, `walkthrough.md`, `FINISH-LINE.md`,
`NEXT-CHAT-HANDOVER.md`, `coordination-snapshot-2026-10-31/**`, `codex-work/deliveries/**`,
`proof/growth/2026-10-22-u01-role-presets/**` (the old package stays as it is).

## 5. What the chief does

1. Merge `feature/oc-u01-q05` (no rebase; the integration tip is merged in).
2. `node scripts/run-src-tests.mjs`, `npx tsc --noEmit`, `npm run build`, the planning suites, and both expiry checks.
3. `node planning/professional-coverage/generate.mjs` after the register edit (the gate fails closed if a row names a path that
   does not exist, so the proof package must be committed first).
4. Paste the register line and the rows.mjs entry, update the totals, tick the box.
