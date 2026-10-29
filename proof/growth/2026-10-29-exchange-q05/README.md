# Q-05 Information requirement checking

Worker `w-exchange`, branch `feature/exchange-imports-exports`, own clone `C:\repos\xray-engine-w-assistant`. The register was not edited: the wording at the end is a proposal for the chief. Synthetic design only (the app's own demonstration design). Development browser only. Jev review is pending; nothing here is an approval.

## The row

State before: planned. "Introduce a versioned information-requirement contract that names required properties by element category with a source/edition, evaluate the selected rule set against the project's element properties, and report each missing property with the element, property and rule. Acceptance target: a synthetic project missing one required property fails the selected rule set with that exact finding, a complete project passes, and desktop/tablet browser proof shows the finding and reload preservation."

## What was built (code `e835f93e`)

- `src/studio/architect/informationRequirements.ts` (new): the contract `xray.information-requirements/v1`. A rule set has an id, a version, a title, a purpose, a source and an edition, and a list of requirements, each naming an element category (project, wall, solid wall layer, opening, slab, roof), a property and a label. Four built-in rule sets, each marked "X-Ray built-in rule set (not a published standard)", edition 2026-10:
  - Design handover v1: project address, drawing revision, slab material.
  - Cost estimate v1: rate per m2, supplier reference and rate revision of every solid wall layer; slab material.
  - Alteration record v1: the existing/new status of every wall, opening, slab and roof.
  - Structural mass v1: the density of every solid wall layer; slab material.
  `evaluate(design, ruleSet)` checks every requirement against every element of its category and returns each missing property (empty or blank counts as missing) as a finding naming the element, the property and the rule: "Project: project address is missing (IR-DH-01, Design handover v1)." A void (cavity) layer is not a solid layer and is not asked for a rate.
- The selection is stored per project (`xray:information-requirements:v1:<project>`, rule set id and version only). Hostile bytes, another project's record, an unknown rule set or version, and a store that refuses reads or writes all read as no selection and never throw; a refused write is reported in the panel.
- `src/studio/InformationRequirementsPanel.tsx`, `informationRequirements.css` (new), `src/studio/ModelCheckPanel.tsx`: in Checks > Review issues, under the Design model check, a rule set chooser, the rule set's purpose and source, "Fails <rule set>: N required properties are missing in M elements" or "Passes <rule set>: all N required properties are present in M elements", every finding, and what the rule set requires.
- `src/studio/persistence/adversarialStores.test.ts`: the new key family is listed with the preference stores (losing it costs choosing the rule set again), with the reason.
- Tests: `src/studio/architect/informationRequirements.test.ts` (new, 6 tests; register it in `scripts/src-test-files.json`): the contract shape and that every requirement can be met by a complete design; the exact finding for the one missing property; the pass once it is filled, and a blank address counted as missing; findings named by element (5 solid layers, no cavity); the stored selection per project and its fail-closed reads; the panel's place in the model check.

## Evidence

Headless Chromium, fresh context per viewport, real pointer and keyboard events (the rule set is chosen by clicking the list open, arrow keys and Enter; the address is typed), at 1280x800 and 834x1112, on the app's own dev server (port 8133, started and stopped by the harness). Journey `browser/q05-information-requirements.mjs`, evidence `browser/q05-information-requirements.json`. Every expected finding and count is derived by the harness from the design record the app saved.

Green, on code commit `e835f93e` with no uncommitted change to the source paths it exercises: **18 checks, 10 captures, PASS at both viewports**, zero browser errors.

At each viewport: load the demonstration design (its saved address is empty, its revision "A", its slab "Concrete"); Checks > Review issues: no rule set chosen; choose Design handover v1: "Fails Design handover v1: 1 required property is missing in 1 element." and the one finding "Project: project address is missing (IR-DH-01, Design handover v1)."; reload: the same rule set is chosen and the same finding shown; Design: type "1 Synthetic Street, Exampletown" in Project address and press Enter (the saved record holds it); Checks: "Passes Design handover v1: all 3 required properties are present in 2 elements." (hand check: the project's address and revision, and the one slab's material = 3 properties in 2 elements); reload: still chosen, still passes; choose Cost estimate v1: 15 findings, one for each of rate per m2, supplier reference and rate revision on each of the 5 solid wall layers (Wall 1 to 4 Brickwork, Wall 5 Internal lining; the four cavities are not asked), in the harness's expected order.

Captures (`runs/<viewport>/`), each opened and read: `01` Design handover v1 fails with the address finding; `02` after the reload, the same; `03` after the address is typed, it passes; `04` after a reload, still passes; `05` Cost estimate v1 with its findings (desktop shows the first six; tablet the first twelve; the check reads all fifteen).

### Red runs

Each fails at BOTH viewports. Reproduce by applying the edit by hand, running the journey with `--expect-red --tag=<tag>`, then `git checkout` the file. `tests/breaks.mjs` applies each break, runs the guard and restores the file; results in `tests/breaks.json`.

| Tag | Break | What failed |
|---|---|---|
| `not-mounted` | `ModelCheckPanel.tsx` does not render the panel | the Information requirements section never appears (20 s wait) |
| `blank-counts-as-present` | `informationRequirements.ts`: an empty string counts as present | Design handover v1 passes the design with no address |
| `choice-not-kept` | `InformationRequirementsPanel.tsx` does not store the choice | after the reload the chooser reads "None selected" |
| `void-layers-checked` | `informationRequirements.ts` asks the cavity layers for a rate too | 27 findings in 9 elements where 15 in 5 are right |

Each red run keeps only `runs-red-<tag>/<viewport>/red-at-the-failed-check.png` (all eight opened) and `browser/q05-information-requirements-red-<tag>.json`.

Unit breaks (same script, against `informationRequirements.test.ts`): an empty property counted as present, a blank address counted as present, cavity layers asked for a rate, a finding without its rule, another project's selection adopted, an unknown version adopted, a refused write thrown, the opening status dropped from the alteration record, and the panel not mounted: all 9 red. With the four browser reds, 13 of 13.

## Gates

Logs in `tests/`, each headed with the tip it ran on (`e835f93e`).

| Gate | Result |
|---|---|
| Source tests | the repo runner logic with the manifest plus the two unregistered files of this branch (`conversionReport.test.ts`, `informationRequirements.test.ts`): 514 files, 5,068 tests, 5,067 pass, 0 fail, 1 skipped as before (`src-tests.log`) |
| `npx tsc --noEmit` | exit 0 (`tsc.log`) |
| `npm run build` | exit 0; 3,031 client modules transformed (`build.log`) |
| Planning suites (five files) | 34 of 34 (`planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | no ticked row newly expired by this row; the five D rows expired by I-14 are re-run in that package (`proof-expiry.log`) |

Regression of Q-04 (partial; it shares `ModelCheckPanel.tsx`): its own harness `proof/growth/2026-10-27-quality-model-check/browser/model-check.mjs`, unchanged, on this branch: PASS, 2 runs, 24 checks, 6 captures (`tests/q04-regression.mjs`, `.log`). Its evidence and changed captures are kept in `tests/q04-regression/` and that row's own package was restored, not overwritten. Read: the sound design "No problems found in 5 walls and 2 rooms" with the new Information requirements section below it, closed to "None selected"; the five problems explained at tablet; a refused design explained, where the requirements section is not shown (nothing could be read).

## Proposed register wording (Q-05: planned -> partial)

State: partial. Checks > Review issues now checks the saved design against a selected information-requirement rule set: a versioned contract (`xray.information-requirements/v1`) naming required properties by element category, with its source and edition, and four built-in rule sets (design handover, cost estimate, alteration record, structural mass). Each missing property is reported with its element, property and rule ("Project: project address is missing (IR-DH-01, Design handover v1)."); the choice is kept per project and fails closed on bad stored bytes. Browser run at 1280x800 and 834x1112 with real input: the demonstration design missing its address fails Design handover v1 with that exact finding, the same design with the address typed passes, both survive a reload, and Cost estimate v1 names all 15 missing rate properties of the 5 solid wall layers; red when the panel, the blank check, the stored choice or the void-layer exclusion is removed (`e835f93e`, `proof/growth/2026-10-29-exchange-q05/README.md`). Remaining: the rule sets are X-Ray's own built-in sets, not a published standard (no LOIN, COBie or IDS rule set is shipped), they cannot be edited or imported, the categories cover the authored architectural design only (not drawings, takeoff items or imported models), and a missing property is all that is checked (not its value range or units).

## Limits

- Built-in rule sets only; no editor, no import of a rule set file, no IDS or COBie.
- Presence only: a rate of 0, a nonsense address or a wrong unit passes.
- The authored design only. Imported reference geometry, takeoff items and services elements are not checked.
- The selection is a browser preference per project, not part of the project backup.

## Commits

- `e835f93e` code and tests.
- The proof commit that adds this package.
