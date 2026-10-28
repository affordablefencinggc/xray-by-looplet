// D-12: read the exported PDFs back with pdf.js (pdfjs-dist, the reader the app itself uses to show a PDF), not with the library that wrote them.
// pdf.js lists each page's link annotations and resolves where a link goes, so this checks what a person with the PDF would get when they click a bubble.
// Usage: node proof/growth/2026-10-27-d12-callouts-links/tests/pdfjs-links.mjs [out.json]   (reads runs/<viewport>/*.pdf written by browser/d12-callouts.mjs)
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const here = import.meta.dirname, runs = process.env.D12_RUNS_DIR ?? path.join(here, "..", "runs"); // D12_RUNS_DIR: read another copy of the runs folder (used to show the reader goes red on a tampered PDF)
const MM = 72 / 25.4;
// The sheet the Rev A link must land on. D12_TARGET_SHEET changes it, which is how tests/pdfjs-links-red.mjs shows that the identity check below can fail.
const TARGET = process.env.D12_TARGET_SHEET ?? "S-002";

async function readPdf(file) {
  const task = getDocument({ data: new Uint8Array(fs.readFileSync(file)), useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise, numPages = doc.numPages;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const annotations = await page.getAnnotations();
    const links = [];
    for (const a of annotations) {
      if (a.subtype !== "Link") continue;
      let goesTo = null;
      if (Array.isArray(a.dest)) goesTo = await doc.getPageIndex(a.dest[0]);
      else if (typeof a.dest === "string") { const dest = await doc.getDestination(a.dest); goesTo = dest ? await doc.getPageIndex(dest[0]) : null; }
      links.push({ rect: a.rect.map((n) => Math.round(n * 100) / 100), widthMm: Math.round(((a.rect[2] - a.rect[0]) / MM) * 100) / 100, heightMm: Math.round(((a.rect[3] - a.rect[1]) / MM) * 100) / 100, goesToPageIndex: goesTo, url: a.url ?? null });
    }
    const text = (await page.getTextContent()).items.map((t) => t.str).filter(Boolean);
    pages.push({ page: i, links, text });
  }
  await task.destroy();
  return { numPages, pages };
}

const summary = { reader: "pdfjs-dist 6.3.289 (legacy build, node)", viewports: [] };
for (const vp of fs.readdirSync(runs).sort()) {
  const dir = path.join(runs, vp);
  if (!fs.statSync(dir).isDirectory()) continue;
  const result = { viewport: vp, files: {} };
  const revA = await readPdf(path.join(dir, "issue-set-rev-A.pdf"));
  const revB = await readPdf(path.join(dir, "issue-set-rev-B.pdf"));
  const sheet = await readPdf(path.join(dir, "sheet-A-101.pdf"));
  result.files = { "issue-set-rev-A.pdf": revA, "issue-set-rev-B.pdf": revB, "sheet-A-101.pdf": sheet };

  // A single sheet's PDF has one page: nothing to open, so no link, but the bubbles are printed with the target's sheet number.
  assert.equal(sheet.numPages, 1, `${vp}: the single-sheet PDF has one page`);
  assert.equal(sheet.pages[0].links.length, 0, `${vp}: the single-sheet PDF has no link`);
  assert.ok(sheet.pages[0].text.includes("Detail 3") && sheet.pages[0].text.includes("S-002"), `${vp}: the sheet PDF prints Detail 3 and S-002`);
  assert.ok(sheet.pages[0].text.includes("Section A") && sheet.pages[0].text.includes("S-003"), `${vp}: the sheet PDF prints Section A and S-003`);

  // Rev A: the register page, then A-101 and S-002 (S-003 is not in the issue). pdf.js must find exactly one link, on A-101, and it must resolve to the S-002 page.
  assert.equal(revA.numPages, 3, `${vp}: Rev A is a register page and two sheets`);
  const revALinks = revA.pages.map((p) => p.links);
  assert.deepEqual(revALinks.map((l) => l.length), [0, 1, 0], `${vp}: Rev A has one link, on the first sheet`);
  const [link] = revALinks[1];
  assert.equal(link.goesToPageIndex, 2, `${vp}: the Rev A link resolves to the third page, the S-002 sheet`);
  assert.equal(link.url, null, `${vp}: the link is inside the PDF, not an address`);
  assert.ok(Math.abs(link.widthMm - 12) < 0.02 && Math.abs(link.heightMm - 12) < 0.02, `${vp}: the link box is the 12 mm bubble (${link.widthMm} x ${link.heightMm})`);
  assert.ok(revA.pages[1].text.includes("Detail 3") && revA.pages[1].text.includes("Section A"), `${vp}: both callouts are printed on the first sheet`);
  // pdf.js returns a sheet's title block as one run, "S-002 | REV A | A3", so the sheet number is the part before the first bar. (Until 2026-10-28 this asserted
  // text.includes("S-002") || text.length > 0, which held for any page with text: the first half is false for that one run.)
  const titleBlock = revA.pages[2].text.find((t) => t.split(" | ")[0] === TARGET);
  assert.ok(titleBlock, `${vp}: the page the Rev A link lands on is the ${TARGET} sheet (its text: ${revA.pages[2].text.filter((t) => t.includes(" | ")).join("; ")})`);

  // Rev B: A-101 carries a callout pinned to Rev A (superseded by this issue). It is printed with "Rev A" and "SUPERSEDED" and is not a link; the two live ones still are.
  assert.equal(revB.numPages, 3, `${vp}: Rev B is a register page and two sheets`);
  const revBLinks = revB.pages.map((p) => p.links.length);
  assert.deepEqual(revBLinks, [0, 1, 0], `${vp}: Rev B has one link on the first sheet (the pinned callout and the one to S-003 are not links)`);
  assert.ok(revB.pages[1].text.includes("SUPERSEDED") && revB.pages[1].text.includes("Rev A"), `${vp}: the pinned callout is printed as superseded`);
  assert.equal(revB.pages[1].links[0].goesToPageIndex, 2, `${vp}: the Rev B link resolves to the S-002 page`);
  summary.viewports.push({ viewport: vp, revA: { pages: revA.numPages, linksPerPage: revALinks.map((l) => l.length), link }, revB: { pages: revB.numPages, linksPerPage: revBLinks, link: revB.pages[1].links[0] }, sheet: { pages: sheet.numPages, links: 0 } });
  console.log(`${vp}: Rev A link on page 2 -> page ${link.goesToPageIndex + 1}, box ${link.widthMm} x ${link.heightMm} mm; Rev B link -> page ${revB.pages[1].links[0].goesToPageIndex + 1}; single sheet: no link. All assertions hold.`);
}
assert.ok(summary.viewports.length >= 2, "both viewports were read");
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
