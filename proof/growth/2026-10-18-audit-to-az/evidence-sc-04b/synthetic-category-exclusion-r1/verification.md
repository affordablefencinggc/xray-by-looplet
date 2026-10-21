# SC-04b synthetic category-exclusion regression

## Requirement

Keep the clean plan's ignored-category assertion meaningful after removing the unavailable public model fixture. The test scene must include invented `fixture`, `roof`, `fence`, and `solar` parts, and the plan test must confirm all four are present in the input but absent from generated plan shapes.

## Source changes

- `src/studio/testFixtures/syntheticWalkBuilding.ts` adds one generic, invented part for each filtered category. Their positions are outside the synthetic room and stair paths.
- `src/studio/cleanWalkPlan.test.ts` asserts the four expected input categories exist before checking that their IDs do not appear in plan output.

No customer plans, images, or derived geometry were read or used. No product source imports the test fixture.

## Executed proof

- `node --experimental-strip-types --test src/studio/cleanWalkPlan.test.ts` — exit code `0`; 3 passed, 0 failed, 0 skipped. Full console output: `cleanWalkPlan.test.log`; exit code: `cleanWalkPlan.test.exit-code.txt`.
- `npm run typecheck` — exit code `0`. Console output: `typecheck.log`; exit code: `typecheck.exit-code.txt`.

## Limits

This proves category filtering against deterministic synthetic geometry only. It does not establish behavior for real source models or customer drawings. No UI screenshot applies to this logic-only regression.
