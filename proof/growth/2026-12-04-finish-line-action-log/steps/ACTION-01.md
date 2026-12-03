# ACTION-01. Preserve every finish-line checkpoint as a CSV record

The action history must start with a nine-column header. Each halted or completed attempt must occupy one logical record, including attempts whose titles or details contain commas, quotes or line breaks.

## Historical repair

The first line of `finish-line/ACTIONS.csv` joined the last column name, `detail`, directly to the timestamp of the first FL-01 attempt. The repair inserts one LF at zero-based byte offset 60. Every timestamp, field, separator and record byte following that position is identical.

| Measurement | Before | After |
|---|---|---|
| File size | 3,198 bytes | 3,199 bytes |
| CSV widths, including the header | 1 row with 17 fields and 23 rows with 9 fields | 25 rows with 9 fields |
| SHA-256 of the whole file | `69c88e30688d4ac00b35adb5a7a349579f57a08fc6eea7a531793bffad3b88ee` | `e735eef5ccbe6990215a8ee9cb537581b1e04911afa7652f44b8a60378b1699d` |

Python's standard CSV reader with `strict=True` decoded the 24 original records after the header boundary and compared them in order with the repaired file. All 24 matched, including 20 completed attempts and four halted attempts. The 20 distinct completed section IDs matched `finish-line/state.json`. The action bytes on both sides have SHA-256 `e0a95d67b2392057891d9bc26fff11d7b84c87e0354baca9bffc6f0bd506fdde`.

## Writer and executed checks

Both the gate-failure and success paths in `scripts/finish-line.mjs` call the same append function. It now emits a header for a new or empty log, checks the last byte before appending to an existing log and escapes CSV fields. Each retry remains a separate recorded attempt.

The focused suite ran on Windows with Node v24.19.0 using `node --test --test-reporter=tap scripts/finish-line-smoke.test.mjs`. Against the original log and the previous writer exposed to a temporary test path, all four new checks failed and the six existing checks passed. With the fix all ten passed. The red transcript drops trailing alignment spaces from the reporter. [Red run](../red.tap) and [green run](../green.tap).

A separate test invoked the writer twice against a temporary log and read the bytes through Python's CSV reader. Both nine-field records preserved their commas, double quotes, CR, LF and CRLF. The read-only CLI command `node scripts/finish-line.mjs --status` exited 0, displayed 20 section rows and preserved the SHA-256 of both the action history and state. `node --check scripts/finish-line.mjs` and `git diff --cached --check` passed.

## Exact diff and scope

Baseline `2025f4beb2c31ba4068c1ba89d31d4cb9f7cca3e`. Code and history repair `f22119dbd29874ee27f0c8ba6ad0a62703b87ee9`. Reproduce the diff with `git show f22119dbd -- finish-line/ACTIONS.csv scripts/finish-line.mjs scripts/finish-line-smoke.test.mjs`.

This proof covers the historical file and single-writer appends made by the finish-line runner. Live conveyor execution, deployment, product UI and release acceptance are outside these checks.
