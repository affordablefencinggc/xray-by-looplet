# S-05. Review and predictions

At `c7a37e11e5704ef73d882e97471206d68740a714` S-05 is a gap. The register asks to inspect modes, damping and hazard assumptions. Existing structural modules cover connectivity, schedules and load combinations. The November handover calls for a small lumped modal model and permits a spectrum only from a person-supplied table.

The bounded case is a fixed-base linear shear building with one horizontal displacement per storey, one or two storeys, positive storey stiffness and positive lumped masses. A single user-supplied viscous modal damping percentage applies to all modes. The optional input spectrum consists of acceleration ordinates in m/s^2 at undamped natural periods in seconds, at the same damping ratio as the study. A source and edition identify the supplied table.

Predictions made before implementation:

1. A synthetic one-storey mass of 1,000 kg and stiffness of 4 kN/m give an undamped angular frequency of 2 rad/s and a period of pi seconds. At 60% critical damping, the damped angular frequency is 1.6 rad/s.
2. Two 1,000 kg floors with storey stiffnesses of 3 and 2 kN/m give eigenvalues 1 and 6 per second squared. With the first displacement positive, the largest-displacement-normalised shapes are (0.5, 1) and (1, -0.5).
3. A supplied linear spectrum rising from 2 to 10 m/s^2 over 0 to 4 seconds gives 2 + 2*pi at the one-storey period. Out-of-range periods have no ordinate. Missing provenance, mixed damping, duplicate periods and unsupported asset types must be reported.
4. Deliberately omitting the kN-to-N conversion makes both known-answer modal cases fail.

The study reproduces these model equations. General seismic or wind design, hazard selection, licensed solver validation and qualified review remain outside this calculation.
