# S-09. Review and predictions

At `7ea03112d4c3a07d7ed837389bf012f2e918b5ea` S-09 asks for connection forces linked to a verified member/load case. Structural schedules already store named members, sections, lengths, named load cases and source references. Their calculation record records a typed reviewer and date against a fingerprint of the actual schedule inputs. A recorded worksheet review has a narrower scope than qualified member design verification.

The new record will bind direction-labelled, sourced forces to one connection, base plate or anchor, a single exact reviewed member and a single exact load case on the active project. Changing a project, checked inputs, reviewer, date or a supplied force must invalidate the existing link. Demand magnitude is an independent supplied result. A load-case magnitude cannot give a connection reaction by itself.

Predictions before implementation:

1. A connection with a supplied -3.25 kN axial component and 0 kN shear, linked to a checked synthetic member and 18 kN case, keeps exactly -3.25 and 0. A typed review stays identified as a worksheet review.
2. A copied record on a second project, an edited member length, a newly checked schedule and a changed force reference all refuse the old binding. An unknown ID, whitespace-equivalent duplicate, incompatible dimensions or blank demand source also refuses.
3. Removing the project check, the review fingerprint check or the comparison with the bound demand must fail a matching regression test.
