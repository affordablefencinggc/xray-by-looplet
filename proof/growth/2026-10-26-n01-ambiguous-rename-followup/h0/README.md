N-01 ambiguous rename regression test

The fixture contains two registry entries named DUP-1, a linked load, a linked way, a containment route, and calculated=true. It asks to rename one row to UNIQUE-1. The expected result is the plain ambiguity refusal and the exact original form object with every linked record unchanged.

Baseline source: c008d8a388f1f5184e811a1ba4db4167defe57b2:src/studio/industries/electrical/electricalCircuitRename.ts. The snapshot changes only its type-import path so the proof harness can load it from this directory. The baseline red test exits 1 and shows the selected id changing to UNIQUE-1 and calculated changing to false.

Current implementation: focused electrical tests pass 9/9; the complete source suite passes 203/203; TypeScript check exits 0.
