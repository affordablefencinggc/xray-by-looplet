# TICK-READY: Q-05 Information requirement checking (proposed by OpenCode, 2026-11-11)

OpenCode never ticks a row. This is the text the chief pastes into the register and into
`proof/growth/2026-10-22-az-pricing-rows/rows.mjs` after the gates pass on the merge.

Proof package: `proof/growth/2026-11-11-q05-iq-checking/` (README.md, three green journeys, the 13-break red driver, the
Q-04 shared-panel regression, the captures that were opened).
Branch: `feature/oc-u01-q05` in `C:/repos/xray-engine-oc-a`. Source commit of the run: `1e2f82194ab6a068b4b317f2a3c687ee046f130d`
(the integration tip `464fdc6f3` merged in, no rebase). Owner answer: questions 8 and 16 of 2026-11-10, "the built-in checklists
are enough, stated as the app's own". Dev server: `http://127.0.0.1:8142/`, started through `scripts/with-app-env.mjs` so the
app runs with the repository's own `VITE_AUTH_ENABLED=false` (the same state the chief's `npm run dev` starts); 0 browser
console or page errors in every green run.

## 1. The register line (replace the whole Q-05 line in PROFESSIONAL-A-Z-CHECKLIST.md)

```
- [x] **Q-05 Information requirement checking** - Missing required properties fail the selected rule set. State: verified (assessed 2026-11-11, OpenCode's tick-prep for the chief; Jev review pending). Checks > Review issues checks the saved design against a selected information-requirement rule set: a versioned contract (`xray.information-requirements/v1`) naming required properties by element category, with its source and edition, and four built-in rule sets (design handover, cost estimate, alteration record, structural mass). Each missing property is reported with its element, property and rule ("Project: project address is missing (IR-DH-01, Design handover v1)."); the choice is kept per project and fails closed on bad stored bytes. The four rule sets are X-Ray's own built-in sets, not a published standard, not editable and not importable: every rule set's line on the screen says "Source: X-Ray built-in rule set (not a published standard), edition 2026-10", which is the owner's answer of 2026-11-10 to questions 8 and 16 ("the built-in checklists are enough, stated as the app's own"). Re-run unchanged at the tip 464fdc6f3 in the development browser at desktop 1280x800 and tablet 834x1112: the row's own journey (18 checks, 9 per size) and the shared Q-04 panel journey (24 checks, 12 per size) pass with 0 browser errors, and the independent journey (248 checks, 124 per size) authors its own designs and its own hand-typed list of required properties and passes at both sizes: a design that misses exactly N properties fails each of the four rule sets with its own count and its own named objects (3 in 3, 10 in 6, 7 in 7, 4 in 4), switching rule set changes the result, the choice survives reloads with a non-default rule set, typing the missing drawing revision removes exactly that one finding, the complete design passes all four (6, 22, 13 and 10 properties), seven single defects each fail exactly the rule sets that ask for the property and pass the rest, and an empty design, duplicate-name slabs and a 700-element design are handled (1,500 findings read without a timeout). The deliberate breaks are red at both sizes with exactly the predicted checks and the source restored byte for byte, and the geometry check stays quiet about the sound demonstration design. Limits kept in the wording: the rule sets are X-Ray's own built-in sets, not a published standard, not editable or importable, the categories cover the authored architectural design only (not drawings, takeoff items or imported models), and a missing property is all that is checked (not its value range or units); the selection is a browser preference, not in the backup and not per person. Observations left unfixed: the existing unit tests do not catch four of the thirteen breaks (the browser journey catches all four); a design with nothing in it passes three rule sets as "all 0 required properties are present in 0 elements", which could read as complete; at 834 px the Readiness card button overlaps the ENTITY DECISIONS label (cosmetic, outside this row). Code: `src/studio/architect/informationRequirements.ts`; `src/studio/InformationRequirementsPanel.tsx`; `src/studio/informationRequirements.css`; `src/studio/ModelCheckPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/persistence.ts`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/modelCheck.ts`; `src/studio/Studio.tsx`. Proof: `proof/growth/2026-11-11-q05-iq-checking/README.md`. No production, native or customer-data claim. [section 06]
```

## 2. The register's totals that move with this tick

- `planning/professional-coverage/validation.json`: `"verifiedRequirements": 102` -> `103` (or 104 if U-01 is ticked in the same
  wave).
- The register prose line: "**102 A-Z rows carry a verified state, and 102 rows are ticked:**" -> 103 (or 104), and `Q-05` added
  to the list of ticked ids in that same sentence (the crosswalk test compares that list with the ticked rows).
- The state table in the register: verified +1, partial -1, gap unchanged.
- `node planning/professional-coverage/generate.mjs` regenerates `public/industry-coverage/*` (the chief's file).

## 3. The rows.mjs entry (chief's file) - the whole proposed entry

```js
  "Q-05": {
      "title": "Information requirement checking",
      "state": "verified",
      "pkg": "proof/growth/2026-11-11-q05-iq-checking",
      "harness": "q05-information-requirements",
      "acceptance": "Missing required properties fail the selected rule set.",
      "priorState": "partial",
      "reading": "I read it as: pick one of the rule sets the app ships with, and the saved design is checked against it, and every required property the design does not carry is named with its element and its rule. The row was held partial by the owner's question (is X-Ray's own built-in rule set 'the selected rule set'?) and by the proof being older than a change to a listed file. The owner answered on 2026-11-10 (questions 8 and 16): the built-in checklists are enough, stated as the app's own. The rest was a fresh run on the tip.",
      "summary": "Checks > Review issues has an Information requirements section: a rule-set chooser with the four built-in sets, the rule set's description with its source and edition ('X-Ray built-in rule set (not a published standard), edition 2026-10'), and every missing property named with its element, its property and its rule id (IR-DH-01, IR-CE-01, IR-AR-01, IR-SM-01). The choice is kept per project under xray:information-requirements:v1:<project> and read back fails closed. On the tip 464fdc6f3 the row's own journey (18 checks) and the shared Q-04 panel journey (24 checks) pass unchanged at 1280x800 and 834x1112, and the independent journey (248 checks, 124 per size, 0 browser errors) passes: it writes its own designs and its own hand-typed list of required properties, and the screen agrees with it on every count, every named object and every finding id.",
      "changed": [
          "No source file was changed for this proof. The package is proof only.",
          "`proof/growth/2026-11-11-q05-iq-checking/browser/*.mjs`: byte-identical copies of the three journeys and the break driver of proof/growth/2026-11-05-q05-rerun/browser/ (sha256 af1a2305...0975d8, e4a5617f...525f44, d30792e4...6d1dc2, af70f2d2...724bad), plus the Q-04 wall-solids journey copied unchanged so the old package is not written to."
      ],
      "code": [
          "src/studio/architect/informationRequirements.ts",
          "src/studio/InformationRequirementsPanel.tsx",
          "src/studio/informationRequirements.css",
          "src/studio/ModelCheckPanel.tsx",
          "src/studio/architect/model.ts",
          "src/studio/architect/persistence.ts",
          "src/studio/architect/ArchitectInspector.tsx",
          "src/studio/architect/modelCheck.ts",
          "src/studio/Studio.tsx"
      ],
      "suites": [
          {
              "name": "information requirements",
              "log": "tests/information-requirements-suite.log",
              "note": "informationRequirements.test.ts, run on the tip by the chief"
          }
      ],
      "red": [
          "Five deliberate breaks are red at both sizes with exactly the predicted checks (0 missing, 0 unexpected) and the source restored byte for byte: the missing-property rule finds nothing missing (47 of 47 at each size), an empty or blank string counts as present (31 of 31), choosing any rule set selects the first one (62 of 62), the first rule set is stored whichever was chosen (9 of 9), and the panel shows the count but not the findings (25 of 25). Each break is applied by the harness itself to one source line, run at both sizes and restored; the sha256 of every touched file and the git status are recorded in every red evidence file and git diff -- src is empty afterwards. The other six breaks of the 2026-11-05 package (null-present, undefined-present, first-finding-only, void-layers-checked, eval-ignores-rule-set, selection-read-null, selection-write-noop) were red at both sizes in that package on the same harness bytes and were not re-run here; one of them (null-present) was started at this tip and stopped by hand, so it is not claimed."
      ],
      "browser": [
          "At 1280x800 and 834x1112 with real clicks and keyboard events, headless Chromium against the dev server of the clone. Click paths: Checks > Review issues > Information requirements, the rule-set chooser opened and chosen with the keyboard, the project's address typed in Design, a drawing restored through the real file chooser for the Q-04 regression. 18 + 24 + 248 checks, 0 browser errors. The captures that were opened and read are named in the package README."
      ],
      "limits": [
          "The four rule sets are X-Ray's own built-in sets, not a published standard, not a buildingSMART IDS set, not COBie and not LOIN. The app says so on every rule set's line. This is the owner's answer of 2026-11-10 (questions 8 and 16).",
          "The rule sets cannot be edited or imported, and the categories cover the authored architectural design only: not drawings, not takeoff items, not imported models.",
          "Presence only: a property is missing or present; a rate of zero is present. No value range and no unit check.",
          "The selection is a browser preference: it is not in the backup and it is not per person.",
          "Verified in the live development browser on this PC at desktop 1280x800 and tablet 834x1112 only: no production build, native build or hardware claim, and Jev review is pending."
      ]
  },
```

## 4. Every other file that names Q-05 as partial (grep of the whole repository)

Files the chief edits with the tick:

- `PROFESSIONAL-A-Z-CHECKLIST.md` (the row above, the totals, the ticked-id sentence).
- `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` (the entry above).
- `planning/professional-coverage/validation.json` (`verifiedRequirements`).
- `public/industry-coverage/*` (generated by `node planning/professional-coverage/generate.mjs`).

Files that record history and must NOT be edited: `walkthrough.md`, `CHANGES-2026-10-22-TO-24.md`, `FINISH-LINE.md`,
`NEXT-CHAT-HANDOVER.md`, `coordination-snapshot-2026-10-31/**`, `codex-work/deliveries/**`,
`proof/growth/2026-11-05-q05-rerun/**` and `proof/growth/2026-10-29-exchange-q05/**` (the old packages stay as they are).

## 5. What the chief does

1. Merge `feature/oc-u01-q05` (no rebase; the integration tip is merged in).
2. `node scripts/run-src-tests.mjs`, `npx tsc --noEmit`, `npm run build`, the planning suites, and both expiry checks.
3. `node planning/professional-coverage/generate.mjs` after the register edit (the gate fails closed if a row names a path that
   does not exist, so the proof package must be committed first).
4. Paste the register line and the rows.mjs entry, update the totals, tick the box.
