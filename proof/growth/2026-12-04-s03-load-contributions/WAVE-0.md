# S-03 wave 0. Applied loads and model mass

The acceptance sentence is "Applied load totals and combination factors reconcile." The October load-combination calculation already applies supplied factors to case magnitudes or to mass converted with supplied gravity. It does not identify the applied forces or member masses underlying a case sum. Product base is `c841e8dfd`.

The new worksheet selects an existing combination and follows its existing case IDs, declared case values, factor values and sources. It compares separately sourced signed force records and the weight of selected schedule members with each case. Member weight uses the actual scheduled length and section mass per metre, both source revisions, and supplied signed direction and gravity with source and revision. The normal schedule's common-unit rule applies to its case totals. Individual applied force records may use N, kN, lbf or kip. No load factor, member mass or gravity is assumed.

## Predictions before implementation

- Synthetic case DL has 2000 N applied and a 2.5 m member at 40 kg/m. Supplied gravity is 10 m/s2, positive in the case direction. The member contributes 100 kg and 1 kN. The 3 kN total must agree with its scheduled 3 kN.
- Synthetic case W has -1000 N and a scheduled -1 kN. At case factors 1.2 and 0.8 the signed contributions are 3.6 and -0.8 kN. Their sum is 2.8 kN.
- Changing the member's mass, omitting a case, duplicating a member in a case, supplying a moment unit, losing a source revision or copying a bound record to another project must not produce a reconciled result. Changing a scheduled value must invalidate the old binding and, after recheck, expose the disagreement.
- A deliberate sign error and a lost factor must each fail the benchmark. A second arithmetic implementation will compare finite decimal outputs with rational calculations.
