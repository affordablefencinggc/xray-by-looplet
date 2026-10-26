# Plan trace time on busy sheets (Topic 4, wave 7)

Synthetic sheets: the matrix house plus drawing shapes that are not walls. Measured on Windows-11-10.0.26300-SP0, Python 3.12.10, 32 logical CPUs; another machine will differ.

## One sheet

| Shapes on the sheet | Stroke pairing indexed (now) | Every stroke against every other (before) | What the trace said |
|---|---|---|---|
| 5,008 | 0.14 s | 0.15 s | read, 8 walls |
| 10,008 | 0.32 s | 0.37 s | read, 8 walls |
| 20,008 | 0.74 s | 0.86 s | read, 8 walls |
| 40,008 | 2.09 s | not run | read, 8 walls |
| 58,008 | 3.66 s | not run | read, 8 walls |

## One sheet of long parallel strokes (hatching 120 mm apart, the worst case for pairing strokes into walls)

| Strokes on the sheet | Stroke pairing indexed (now) | Every stroke against every other (before) | What the trace said |
|---|---|---|---|
| 2,500 | 0.11 s | 0.93 s | read, 8 walls |
| 5,000 | 0.21 s | 3.46 s | read, 8 walls |
| 8,000 | 0.44 s | 8.1 s | read, 8 walls |

## A drawing set of 20 plan sheets (the tracer stops starting new sheets after 70 seconds and counts the rest)

| Sheets | Shapes on each | Seconds | Sheets checked | Sheets not checked |
|---|---|---|---|---|
| 20 | 2,008 | 1.9 | 20 | 0 |
| 20 | 10,008 | 14.6 | 20 | 0 |
| 20 | 30,008 | 35.8 | 20 | 0 |
| 20 | 58,008 | 62.8 | 20 | 0 |
