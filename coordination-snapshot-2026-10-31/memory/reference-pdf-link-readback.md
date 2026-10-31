---
name: reference-pdf-link-readback
description: How to prove PDF link annotations and text: read the file back with pdfjs-dist (already a dependency) in node, tamper-test the reader, and never scan stream/endstream with a regex
metadata:
  node_type: memory
  type: reference
  originSessionId: 6a8836eb-d065-4e60-a679-b68dca5b7e81
  modified: 2026-10-27T14:04:35.047Z
---

Used for D-12 (callout links in the issue-set PDF), proof/growth/2026-10-27-d12-callouts-links/tests/pdfjs-links.mjs and pdfjs-links-red.mjs.

- **Independent reader:** `import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"` in plain node. `const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 }); const doc = await task.promise;` then `page.getAnnotations()` (filter `subtype === "Link"`, read `rect` and `dest`), `doc.getPageIndex(dest[0])` for where a link goes, `page.getTextContent()` for text. Teardown is `await task.destroy()` (the document proxy has no `destroy`). Read the file with a different library from the one that wrote it (pdf-lib wrote, pdf.js reads).
- **Prove the reader can fail:** copy the saved PDFs to a temp folder, point one link's `/Dest` at the wrong page with pdf-lib (`dest.set(0, page.ref)`), run the reader with an env var that redirects its folder, expect a non-zero exit with the destination assertion in its output.
- **Do not find content by regex over the raw bytes** ("stream" ... "endstream"): a deflate stream whose last byte is 0x0D loses that byte to the delimiter and the stream silently drops out. Read content through pdf-lib (`page.node.Contents()` + `PDFRawStream`, then `inflateSync`). The existing `contentOperators` in pdfStyleParity.test.ts and C-13's pdf-marks.mjs read bytes the old way.
- PDF-as-plotted captures (render the exported PDF in the app's own viewer at deviceScaleFactor 3 and crop) are in [[reference-design-sheets-browser-capture]].
