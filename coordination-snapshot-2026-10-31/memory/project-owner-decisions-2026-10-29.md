---
name: project-owner-decisions-2026-10-29
description: "Daniel's answers of 29 Oct 2026 - imperial AND metric (metric default) replaces \"no imperial\"; S-02/S-03/S-13 milestone 2; remove grok extensions.js; m3/s stays; Unicode PDF font with @pdf-lib/fontkit approved; keyboard point placement yes"
metadata:
  node_type: memory
  type: project
  originSessionId: bc361688-47f6-4778-b8f3-d5d0329fd4be
  modified: 2026-10-29T07:02:42.957Z
---

Daniel answered six open questions on 2026-10-29 (chief chat xray-engine-ad):

1. Units: offer BOTH metric and imperial, metric by default. This replaces the 2026-10-28 decision "imperial not supported" in [[project-owner-decisions-2026-10-28]].
2. S-02, S-03, S-13 (section library, model mass takeoff, bar marks) are milestone 2.
3. Remove the https://grok.com/grok-app-builder/extensions.js script that the grok PWA plugin injects into every page.
4. Stormwater flows stay in m3/s (the default).
5. Embed a Unicode font in drawing PDFs so characters such as macrons print; he approved adding @pdf-lib/fontkit (MIT, npm) to package.json and package-lock.json. That approval covers only that package. Font: Liberation Sans already in public/pdfjs/standard_fonts.
6. Build keyboard point placement for measuring and drawing (U-05).

**Why:** owner decisions; they set lane scope.
**How to apply:** treat imperial as in scope (stored values stay metric); do not ask again about these six. Recorded in C:\repos\xray-coordination\FINISH-LINE.md version 5.
