---
name: feedback-round-up-always
description: "Daniel's framing and takeoff rules - always round materials and tolerances up, spacings are maximums, 600 mm centres for 90 mm studs and 450 mm for 70 mm"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 736754ad-afa1-429b-95eb-cb1dd39d055c
  modified: 2026-10-16T23:04:53.188Z
---

Always round **up** on materials and tolerances; never down. Spacings are **maximums** ("it's called max spacings for a reason"), so counts are `ceil(length / centre) + 1`. Stud centres: **600 mm for 90 mm studs, 450 mm for 70 mm studs**. Corners take **2 studs each** plus extra studs where a wall connects (a junction). Windows get doubled jack studs; bigger windows and carport openings are tripled. Start measuring from one 9 m wall, then allow for returns, windows and doors.

**Why:** a short order is a failed job; Daniel corrected a plate length that was rounded to nearest and a recipe that rounded down. The source encyclopedia uses `round`, `int(//)` and `floor` in places (see `docs/encyclopedia/INDEX.md` F3).

**How to apply:** use one round-up helper (`ceil(x*10^p - 1e-9)/10^p`; the epsilon only absorbs float dust). Check every `round`, `//`, `floor`, `int()` in any quantity code. Lengths from the takeoff round up to the next millimetre. Pack real cut pieces into stock rather than ordering from a sum. Related: [[project-takeoff-from-tagged-build]].
