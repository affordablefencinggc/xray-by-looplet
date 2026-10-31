---
name: reference-pdf-reader-link-proof
description: How to prove a PDF link in real reader windows, headless: a standalone pdf.js viewer page served by a node http server, and Chrome's own built-in viewer driven through Playwright (frame, page selector, zoom field, ring detection); the traps that cost a run each
metadata:
  node_type: memory
  type: reference
  originSessionId: 6a8836eb-d065-4e60-a679-b68dca5b7e81
  modified: 2026-10-29T15:29:09.146Z
---

Built 2026-10-30 for D-12 (proof/growth/2026-10-30-d12-callout-spacing/browser/reader-links.mjs). Complements [[reference-pdf-link-readback]] (reads link annotations from the file) and [[reference-design-sheets-browser-capture]].

**pdf.js viewer in a plain page (no app, no install):** serve node_modules/pdfjs-dist (build/pdf.mjs, build/pdf.worker.mjs, web/pdf_viewer.mjs, web/pdf_viewer.css, standard_fonts/) and the PDF from a node `http` server on port 0; the page script must set `globalThis.pdfjsLib = await import("/pdfjs/build/pdf.mjs")` BEFORE `await import("/pdfjs/web/pdf_viewer.mjs")` (the viewer reads the global at load). `new PDFViewer({container, viewer, eventBus, linkService, annotationMode: AnnotationMode.ENABLE})`, `linkService.setViewer(viewer)`, `setDocument` on both. Link elements are `.annotationLayer section.linkAnnotation > a`; a real `page.mouse` click on one moves `viewer.currentPageNumber`. The harness's own CSS may outline them for captures. Move the pointer away before a capture or the hovered link gets pdf.js's yellow hover tint. Wait for `getPageView(n-1).renderingState === 3` and the annotation layer before reading.

**Chrome's own PDF viewer, headless:** `chromium.launch({channel:"chrome", headless:true})` and `page.goto(<url ending .pdf, content-type application/pdf>)` (a 404 from the harness server shows no viewer: serve the exact path). The viewer is an extension frame `chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/index.html`; Playwright CSS pierces its shadow DOM: `viewer-page-selector input` (type a number + Enter to go to a page; read `.inputValue()` for the page), `viewer-page-selector #pagelength` (page count; `innerText` of the host is empty), `input[aria-label='Zoom level']` (type 100 + Enter). Click bubbles with `page.mouse` at positions found by detecting rings in a screenshot (decode the PNG in a canvas of a page in ANOTHER browser context; a second tab in the same context steals the keyboard focus and typing into the page selector silently does nothing). Ring detection must not assume a zoom: components of pixels darker than 225 in luminance, round, 14 to 90 px, 12 to 40 percent of their box, then keep those at least 85 percent as wide as the widest (grid-line bubbles are smaller; walls touching a ring merge it out).
**Trap:** at the width-fitting zoom of an 834x1112 window the second and third pages are both in view and the document cannot scroll further, so a link to page 3 changes neither the screen nor the page selector. Read at 100% zoom, where one page is taller than the window.
**Tamper test:** rewrite one link's `/Dest` with pdf-lib (`dest.set(0, doc.getPage(0).ref)`) and expect each reader to stop at its destination check (it lands on page 1).

Versions seen: pdfjs-dist 6.3.289, installed Chrome 155.0.8059.82, Playwright's Chromium 151.0.7922.34.
