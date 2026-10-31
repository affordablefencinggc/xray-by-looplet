---
name: project-takeoff-from-tagged-build
description: Design intent for the framing/wireframe engine - every generated component gets a running tag at its position and the takeoff is the count of what was built; defaults come from research, are shown with their source, and the user fine-tunes them
metadata:
  node_type: memory
  type: project
  originSessionId: 736754ad-afa1-429b-95eb-cb1dd39d055c
  modified: 2026-10-17T01:55:02.365Z
---

Daniel's intent (2026-10-17): the logic belongs **inside wireframe generation**. Each component generated gets the next running number of its kind (s1, s2, s3 for studs; b1, b2, b3 for bolts) placed at the same position as the part, so "the takeoff is auto generated upon wireframe build". Rules (council limits, spacings, tables) live in a separate cheat-sheet; maths is separate from geometry; build in memory first, then emit drawings.

**Why:** the count then always matches what is drawn, and any number on a sheet can be found on the model.

Supply forms (Daniel, 2026-10-17): the same build is bought as stock lengths (3.6 / 5.4 / 6.0 m), pre-cut set lengths, or prefabricated; prefabricated is priced from rates the user enters and changes often (a dated rate book, inside Settings → Price sheets). Same for steel frame and commercial slotted track and studs: each is a rule sheet plus supply data, not new code. Never guess a missing rate.

Defaults (Daniel, 2026-10-17, "setup defaults based off a deep search.. users can fine tune later"): every number the framing list starts from is a default with its provenance (**your rule** / **researched** / **assumed**), shown in Settings → Framing, editable, kept on the device. Built in `src/studio/framingDefaults.ts`; the researched numbers come from `docs/encyclopedia/variables` (Pekaj 1350 mm noggin gap, lintel bearing 50 mm, etc.). Door/window/carport sizes had no source found beyond standard door leaf 2040 x 820, so they are labelled assumed.

Rules Daniel stated and the app follows: 600 mm centres for 90 mm studs, 450 for 70 mm; **2 studs at every corner** (one corner = 2 studs, carried by the longer of the two walls, standing beside the end stud); extra studs at junctions; windows get doubled jack studs, tripled for bigger windows and carport openings; round everything up.

**How to apply:** quantities come from counting built parts, cross-checked by an independent formula that must agree or the engine refuses to answer. Plan, index and data: `docs/encyclopedia/` in the worktree `...\az-web-bundle-r2\xray-scene-render-claude` (INDEX.md, PLAN.md, catalog.json). The tagged wall builder is `engine/python/xray/wall_frame.py` + `wall_framing_protocol.py`; the app side is `WallFramingPanel.tsx`, `framingGeometry.ts` (finds corners, junctions and openings from the drawn runs and door/window markers) and `WallElevation.tsx` (the tagged wireframe). Open decisions are listed in PLAN.md section 6. Source values are Gemini's and unverified (lintel table, council limits). See [[reference-construction-encyclopedia]] and [[feedback-round-up-always]].
