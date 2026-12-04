# S-02 Wave zero

The register at `c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74` asks that selected values retain their source and design units. The existing member schedule accepts manually entered mass in kg/m, rounds lengths and retains a text source. It has no revision selection, original-unit field or catalog of source rows. The chief's Part 2 order assigns S-02 to Codex milestone two.

The bounded change will store a project's supplied section mass revisions, select a specific revision for a current schedule section, preserve the original signed-off-by-nobody source value and unit as text, and show the kg/m value before applying it to that schedule. No density, material strength or manufacturer table is supplied by the product. The existing schedule supports at most three decimals and 100,000 kg/m.

Predictions before implementation: 10.000 lb/ft means 10 x 0.45359237 / 0.3048 kg/m, which rounds to 14.882 kg/m; two metres should give 29.764 kg in the existing member schedule. A new revision must leave an earlier selection intact. A conflicting existing revision, stale or duplicate target section and another project must refuse the selection. Breaking unit conversion, dropping the original unit or treating a revision as the latest one must fail an independent check. All examples will use synthetic records.
