# S-08 wave 0. Declared material methods and limits

At base `c0231696d323b04724fdfc2cc2e2d65b6b0406c0`, the register asks that the declared material method and limitations accompany results for timber, masonry and composite work. The structural modules cover schedules, combinations, connectivity and a supplied steel ratio. They do not attach a timber, masonry or composite method and its limitations to a calculated member result. The 11 November Codex order includes S-08.

## Expected arithmetic and provenance

- Timber with supplied demand 6 kN, capacity 12 kN and explicit factor 0.75 has adjusted capacity 9 kN and utilization 2/3.
- Masonry at supplied stress 7.5 MPa against supplied 6 MPa gives 1.25 under the direct comparison.
- Composite demand 18 kip ft against 15 kip ft times the supplied 1.2 modifier gives 18 kip ft and utilization exactly 1.
- Each emitted result carries the member, load case, material condition, declared method, issuer, revision, reference, limitations, input sources and chosen equation.
- A missing limitation, missing or inappropriate multiplier, inconsistent unit or incomplete method withholds the result. Each material retains its own draft after switching the selection.
- Removing the declared limitation from the emitted result must fail the provenance benchmark. Ignoring the supplied multiplier must fail the adjusted-capacity benchmarks.

This is arithmetic over user records. Material-specific design equations, jurisdictional rules, catalogue strengths and factors have no defaults in this scope. A qualified engineer reviews the supplied method and its applicability.
