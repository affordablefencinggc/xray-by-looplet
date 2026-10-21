# Brief for OpenCode: plumbing and drainage draft engine (H-06, H-07, H-08, H-10, H-11)

You are building a new, self-contained engine. No other session works in your folders. Read `CLAUDE.md`, `AGENTS.md`, `.agents/skills/ledger/SKILL.md` and `planning/industry-work/electrical.md` first. The electrical files in `src/studio/industries/electrical/` are the pattern to copy; `src/studio/industries/hvac/straightDuct.ts` is the older one.

## Your boundary
- Create only under `src/studio/industries/plumbing/**`, `planning/industry-work/plumbing.md`, and add your suites to `scripts/src-test-files.json` (re-read that file immediately before editing; other sessions add lines to it, and add only your own lines).
- Do NOT touch `src/studio/architect/**`, `src/studio/pricing/**`, `src/studio/industries/electrical/**`, `src/studio/industries/hvac/**`, `CLAUDE.md`, `PROFESSIONAL-A-Z-CHECKLIST.md` or any proof folder. No UI, no persistence, no new dependencies (zod is already available).
- Branch is `codex/automatic-live-plan-trace-20261017`. Stage explicit paths only (never `git add -A` or `.`). Do not commit, push, merge, reset or stash until Daniel names a checkpoint; end any commit command with `# checkpoint: <name>`.

## What to build, in order (one slice at a time, each fully green before the next)
Every module is a pure function: `calculateXDraft(input: unknown)`, strict zod schema, `.strict()` objects, positive finite operands that each carry a `sourceReference`, `status: "draft-unverified"`, `verifiedQuoteEligible: false`, a `ruleset` id, an `exclusions` list, and a policy file `plumbingPolicy.ts` with an estimate label and scope rule ("draft, not plumbing engineering sign-off; no standard or compliance encoded").

1. **SC-01 pipe schedule and material takeoff (H-06, H-11).** Pipe runs with id, material, nominal diameter (operands), length. Output total length per material and diameter, fittings count as entered, insulation length where supplied. Order length rounds UP to a whole metre; never down. Missing optional quantities stay `null`, never zero.
2. **SC-02 fixture units and demand (H-06).** Fixtures with a supplied loading-unit value and a supplied simultaneous-demand factor or table lookup entered by the user. Sum per branch and per riser. A missing factor leaves demand `null` for that branch, and a later fixture with a factor must not turn it back into a number (the electrical load schedule had exactly this bug in its test gap; copy the fix and its test).
3. **SC-03 pipe sizing check against supplied limits (H-06, H-07).** Given flow, internal diameter and a supplied maximum velocity, report velocity = flow / area and whether it is within the supplied limit (equal counts as within). Pressure loss per metre is an operand supplied from a cited table; total loss = per-metre value x length plus supplied fitting equivalent lengths. No friction-factor solver, no built-in tables.
4. **SC-04 drainage fall and level check (H-08).** Runs with upstream and downstream invert levels and length; compute fall and gradient (1 in N). Compare with a supplied minimum gradient. Flag a negative fall (uphill) as an issue. Check connected runs: a downstream run's start invert must not be above the upstream run's end invert, and report the drop at each junction.
5. **SC-05 stormwater roof catchment (H-08).** Roof catchment areas (operands) and a supplied design rainfall intensity: flow = area x intensity / 3600 (state units in the formula string). Sum per outlet. No intensity is ever defaulted.
6. **SC-06 network connectivity (H-06, H-07).** Nodes and pipes; report unknown nodes, duplicate ids, disconnected components, and pipes whose two ends are the same node. Pure graph check, no hydraulics.
7. **SC-07 plumbing industry spec.** Draft `planning/industry-specs/plumbing.md` from `TEMPLATE.md`, then run `node planning/industry-specs/validate.mjs` and fix what it reports. Availability must stay computed, never authored.

## Test rules for every slice
- `node:test` + `node:assert/strict`, same style as `circuitRegistry.test.ts`.
- Cover: the worked numeric example, each rejected input (zero, negative, extra keys, empty arrays, duplicate ids), input not mutated, equal-to-limit boundary, and every issue kind.
- **Break the fix on purpose** for each rule (change `<=` to `<`, `ceil` to `floor`, remove a check), confirm exactly the matching test goes red, restore, confirm green. If a break stays green, your tests have a gap: add the missing case before moving on. Do not keep code that cannot be reached (an overflow guard was removed for that reason).
- Register each `*.test.ts` in `scripts/src-test-files.json`; `node scripts/run-src-tests.mjs` refuses an incomplete manifest.

## Gates before you report a slice done
`node --experimental-strip-types --test src/studio/industries/plumbing/*.test.ts`, `npx tsc --noEmit`, `node scripts/run-src-tests.mjs` (all shards, 0 failures). Quote the counts. If a gate cannot run, say so; do not claim it.

## Honesty rules
- Nothing is verified takeoff, sizing, or compliance. Results are arithmetic over what the user supplied.
- No jurisdiction values, no standard tables, no guessed defaults, no customer plans or addresses. Synthetic fixtures only, ASCII text.
- Record each slice, its break-on-purpose result and what is still open in `planning/industry-work/plumbing.md` (copy the layout of `electrical.md`).
- Open items you must list: no UI, no source-binding adapter, no qualified plumbing review, no browser proof. Do not tick any register row.

## Report back (one block per slice)
Slice id, changed paths, test counts, which deliberate break turned which test red, and what is still open.
