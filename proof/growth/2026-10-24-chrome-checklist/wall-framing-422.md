# Repeated HTTP 422 from POST /api/wall-framing on plan pages (read-only diagnosis)

Evidence only. No app code was changed. Walked on 2026-10-25 at commit 63fc7011 on the running dev server, desktop 1280x800.
The plan was a 24-page residential PDF that is not a synthetic fixture; it is described in words and none of its captures or request
bodies are committed. Every request below that I quote exactly is a small synthetic reproduction I wrote myself (numbers invented), run
straight against the Python protocol, and each gives the same answer the browser got.

## What the person sees

After a plan sheet builds (Visualise > 3D viewer, source page 6 or 9 of the 24-page plan), the browser console fills with
"Failed to load resource: the server responded with a status of 422". In a full page-6 run there were 64 framing requests (the effect ran the
framing twice) and 14 of them were 422: 8 KeyError and 6 junction refusals. (An earlier shorter run of mine counted 7 before it stopped listening.) The 3D model and "Framing - 2342 parts" still appear and no error is shown on screen.

## The request

POST /api/wall-framing, JSON, schema "xray.wall-framing-request/v2": a list of walls (each: id, label, lengthM, frameDepthM, corners,
junctions as metres along the wall, openings with atM, widthM, headM, sillM, jacksPerSide) plus heightM, studSize ("90x45" or "70x35"),
doubleTopPlate, staggerStuds, staggerNoggings, noggingRows, kerfM, cornerStuds, junctionStuds. About 3.5 to 4.3 KB for a whole sheet,
about 350 to 700 bytes for one wall.

## Who sends it and why there are so many

src/studio/traceFraming.ts `framedBatch`: it sends the whole batch of traced walls in one request. If the answer is a refusal
(WallFramingError reason "refused", which is any HTTP 422), it then probes each wall on its own, in up to three attempts per wall: as drawn,
then without its junctions, then without its openings and junctions. A wall that passes is kept and a warning note says it was framed
without what did not fit; a wall that fails all three is not framed. Finally it asks again for the walls it kept. Each probe that fails is
one more 422 in the console. This is a designed fallback, so a single bad wall does not lose the whole sheet.

## The responses seen (three different texts)

1. Designed refusal, junction: `{"error":"Wall 1: A junction at 6.473 m falls on the studs of Opening 1; move one of them."}`
   Reproduced with a synthetic wall (8 m, junction at 2.2 m, opening at 2.0 m, 90x45): `Wall 1: A junction at 2.2 m falls on the studs of Opening 1; move one of them.`
   Source: engine/python/xray/wall_frame.py (validate_openings). The traced plan has a junction closer to an opening than the jack and king studs allow.
2. Designed refusal, opening does not fit: `{"error":"Wall 9: Opening 4: it needs 180 mm of jack and king studs each side, which does not fit inside the 9.286 m wall; move it along."}`
   engine/python/xray/wall_frame.py line 105 (validate_openings). Synthetic reproduction (1.2 m wall, 0.9 m opening at 0.6 m):
   `Wall 1, opening 1 runs past the end of the 1.2 m wall (it starts 0.6 m along and is 0.9 m wide).` Also designed.
3. **A crash reported as a refusal:** `{"error":"Wall framing failed (KeyError); nothing was calculated."}` (8 of the 64 requests on page 6, always single-wall probes).

## Is it a defect? Two answers

- Responses 1 and 2 are designed refusals of the framing rules (the drawing really does put an opening or junction where studs cannot go).
  The only issue is that the browser logs every one of them as a red console error because they travel as HTTP 422.
- Response 3 is a real defect. Cause, found by running the Python protocol directly with a traceback:
  `KeyError: 'wall studs 70x35'` at engine/python/xray/wall_framing_protocol.py `_rows_for_wall`, line 295:
  `stud = by_item[item_name("stud", section)]`. `section` is the requested stud size (here "70x35"), but the recipe rows built for the same
  wall by `expand_wall` are named after the default 90x45 recipe: `['wall studs 90x45', 'wall plates 120x35', 'wall noggins 90x45', 'stud-to-plate fixings']`.
  So the lookup finds no stud row and raises. It only happens for a wall that has at least one opening (the lookup sits inside `if item.openings`)
  and only when the request is 70x35 with a wall frame depth of 0.12 m (the 70x35 batch the studio builds for the thinner walls).
  The catch-all in `main()` (lines 447 to 449) turns it into the generic sentence above with exit code 2, and src/lib/wallFraming.server.ts
  (lines 60 to 69) turns that into HTTP 422.

  Synthetic reproduction (run directly, no browser): one wall, 6 m, frameDepthM 0.12, one door opening at 2 m, 0.9 m wide, studSize "70x35"
  returns `{"error":"Wall framing failed (KeyError); nothing was calculated."}`; the same wall with studSize "90x45" and frameDepthM 0.14 frames fine.
  The request file is kept in the scratchpad as syn-keyerror.json (not in the repo).

## Consequence for the person

Because `framedBatch` treats every 422 as "refused", the KeyError case is handled like a framing-rule refusal: the wall is retried without its
junctions, then without its openings (which works, since the crash needs an opening), and the viewer records "the framing rules refused it
as drawn, so it was framed without its openings and junctions". So in a 70x35 batch every wall with an opening is silently framed as a blank
wall with a warning that blames the drawing, when the cause is the engine bug. The totals therefore leave out those openings' jack, king and
lintel studs. I did not check the exact wording or count of the warnings in the on-screen notes.

## Answer for Chief

- A real defect: yes, the KeyError (70x35 walls with openings). Suggested direction, not done here: look up the stud row by the name the recipe
  actually produced (or make `expand_wall` honour the requested section), and add a test with a 70x35 wall with an opening at frame depth 0.12 m.
  If the crash can still happen it should say so in plain words, not "KeyError".
- A designed refusal logged as a console error: the junction and opening-fit cases. Optional tidy-up: have the server return the refusal as a
  typed 200 answer (as the plan trace now does for "needs a scale") so the console stays clean.
