# S-06 wave 0. Steel and cold-formed member checks

At baseline `c7a37e11e5704ef73d882e97471206d68740a714`, the S-06 acceptance sentence asks for utilization and governing checks to match benchmarks. The 17 files in `src/studio/industries/structural/` cover connectivity, load combinations, member and bar schedules and review records. None takes a supplied member demand and capacity and identifies governing utilization. The register records a gap. The 11 November coordination order assigns S-06 to Codex.

## Bounded calculation

For one named member, section, material family, load case and versioned method, compare non-negative demand magnitudes with positive supplied capacities in the same action and unit. Each side retains a source reference. All checks use the declared demand/capacity equation. Rank the exact decimal fractions and report every joint maximum. One incomplete check withholds the whole member result. Keep draft inputs in the host worksheet.

## Predictions recorded before implementation

- For a synthetic hot-rolled member, tension 60/120, shear 54/60 and bending 12/8 produce 0.5, 0.9 and 1.5. Bending governs.
- For a synthetic cold-formed member, compression 1200/1600 and shear 720/960 jointly govern at 0.75. A zero torsional demand over a supplied positive capacity gives zero.
- Zero capacity, negative magnitude, missing method revision or operand source, incompatible units, a duplicate check name and incomplete rows withhold the governing result.
- Reversing the governing comparison must make the benchmark red. Calculations use exact decimal comparisons even where the displayed ratios round to the same value.

The supplied capacities must already represent the named member, action, direction and method. Independent strength derivation, buckling and combined actions need separate engineering calculations. The acceptance boundary includes qualified engineering review.
