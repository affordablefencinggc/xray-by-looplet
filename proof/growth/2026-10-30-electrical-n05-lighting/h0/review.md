# N-05 row review

Requirement reviewed against `codex-work/TOPIC-2-electrical.md`: fixture data and measured illuminance match reference cases.

The current engine uses the supplied fixture IDs, room area, fixture count, utilisation factor, maintenance factor, and target. This branch adds all-or-nothing import for a supplied fixture table and optional user-supplied measured average plus an explicit tolerance. Imported lumen entries retain the CSV file and line; table id, revision, and source are retained. The comparison uses exact scaled integer arithmetic and an inclusive tolerance boundary. When inputs are missing, invalid, or not sufficient, the result does not claim a match.

Result remains partial: the browser proof uses synthetic values, and no independently checked reference case is provided. The code does not provide a fixture library, layout, point-by-point or uniformity analysis, measured illuminance instrument, standards check, or qualified review.

This review note is being recorded as the task resumed after the H0 source commits; it does not change source code or the register.
