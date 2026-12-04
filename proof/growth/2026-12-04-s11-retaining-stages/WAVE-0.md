# S-11 wave 0. Groundwater pressure at a staged point

The row requires that "Stages and groundwater conditions bind each result." At baseline `1bf5fc82a7fabf3ae0da579b3bf70c5ee8e40fc2`, the structural worksheet covers schedules, combination, connectivity and supplied member checks. It has no staged two-sided hydrostatic point pressure. This row belongs to Codex under the 11 November work order.

For each named stage and revision, use one declared point elevation, common elevation datum and unit system. Both water observations explicitly name the stage, datum, their revisions and units. All readings and unit weights carry references and revisions. On each side, positive water head equals the observed water elevation minus point elevation, floored at zero. Gauge pressure equals supplied water unit weight times that head. The signed difference is retained-side pressure minus excavation-side pressure.

## Predictions before coding

- Synthetic stage Cut A at elevation -2 m has retained water at +1 m with supplied unit weight 10 kN/m3, and excavation water at -1 m with supplied unit weight 9 kN/m3. The two pressures are 30 and 9 kPa, with signed difference +21 kPa.
- At Cut B, the same point has retained water below it at -3 m and excavation water at +0.5 m with supplied unit weight 10 kN/m3. The two pressures are 0 and 25 kPa. The difference reverses to -25 kPa.
- With both observed water levels at or below the point, both pressures are zero. A missing observation must stay unknown.
- A side from a different stage, datum, revision or unit system and a duplicate stage-revision pair must withhold calculation. Reversing the signed difference or removing the zero-head floor must fail the synthetic reference cases.

The fixture uses synthetic sources for all readings. No soil thrust, total water force, stability, movement, dewatering, seepage or excavation design conclusion follows from point pressure alone.
