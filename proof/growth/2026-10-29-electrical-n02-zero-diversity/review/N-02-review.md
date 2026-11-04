# N-02 row review: sourced zero diversity factor

## Requirement and current state

Register acceptance: "Diversity and connected demand reconcile checked inputs." N-02 is partial and unticked. This review keeps it partial because the inputs are not reconciled to an independently checked calculation or diagram, no sourced diversity rule is applied, and no qualified electrical review is available.

## Baseline examined

- Delivery branch base: 7b6a107202ebedd2f3a2a0c2e6a23cbc6a66a99a.
- Latest integration: 07a71cc8db27767c271dc31b47a77cfc414f8853; it is an ancestor of the delivery branch.
- Read loadSchedule.ts, loadSchedule.test.ts, ElectricalDraftPanel.tsx, ElectricalDraftResult.tsx, and the current N-02 register entry.
- Ran node --test src/studio/industries/electrical/loadSchedule.test.ts: 15 passed, 0 failed. Log: review/baseline-focused-tests.log.
- The form labels circuit diversity as 0 to 1 and requires a source reference. The schema applies operand(1), whose positive-number rule rejects zero for circuit and board-feed factors. An existing test explicitly expects zero to be rejected.

## Finding and bounded change

The accepted input range in the UI does not match the schema. A sourced factor of zero should remain a valid user-entered factor within the displayed 0-to-1 range. When zero is supplied with a source, the derived demand is zero. When a factor is missing, demand remains Unknown; no value is defaulted. Negative and greater-than-one factors remain invalid. Apply the same range to circuit factors and child-board feed factors.

This change does not supply or encode a diversity rule or standard. It only allows an explicitly sourced value the form already says it accepts.

## Remaining boundary

N-02 stays partial and unticked. The schedule still does not read values from an independently checked calculation or diagram, apply a sourced diversity rule, or receive qualified review. No register or coverage file will be changed by this branch.