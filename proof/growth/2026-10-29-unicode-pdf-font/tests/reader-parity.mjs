// The pdf.js reader the tests now use, against the way they used to read text: on PDFs written in Helvetica (the code before this branch), the old way (decode the hex string of every Tj as bytes)
// and the new way (pdf.js, pdfTestReader.ts) must find the same words. Run it with the previous writers in the tree. Prints JSON.
//   node --experimental-strip-types proof/growth/2026-10-29-unicode-pdf-font/tests/reader-parity.mjs
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { inflateSync } from "node:zlib";
import { makePdfs, root } from "./pdf-fixtures.mjs";

const require = createRequire(path.join(root, "package.json"));
const { PDFArray, PDFDocument, PDFRawStream } = require("pdf-lib");
const { pdfTexts } = await import(pathToFileURL(path.join(root, "src/studio/architect/pdfTestReader.ts")).href);

const windows1252 = new TextDecoder("windows-1252");
async function oldWay(bytes) {
  const doc = await PDFDocument.load(bytes), out = [];
  for (const page of doc.getPages()) {
    const contents = page.node.Contents();
    const parts = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
    for (const part of parts) {
      const stream = doc.context.lookup(part);
      if (!(stream instanceof PDFRawStream)) continue;
      for (const line of inflateSync(Buffer.from(stream.contents)).toString("latin1").split(/\r?\n/)) {
        const tj = line.match(/^<([0-9A-Fa-f]+)> Tj$/);
        if (tj) out.push(windows1252.decode(Buffer.from(tj[1], "hex")));
      }
    }
  }
  return out;
}
// The two readers draw the line between one string and the next in different places: the old way gives every string that was drawn, pdf.js joins two that sit close together on one baseline
// (the grid letters "A" and "B" over the plan come back as "A B"). So the words are compared, as the sorted list of whitespace-separated pieces of everything on the pages.
const words = (list) => list.flatMap((text) => text.split(/\s+/)).filter(Boolean).sort();
const made = await makePdfs();
const report = {};
for (const [label, bytes] of [["sheet", made.sheet], ["issueSet", made.issueSet], ["materialSnapshot", made.snapshot], ["recreatedIssuedSheet", made.issued]]) {
  const before = words(await oldWay(bytes)), after = words(await pdfTexts(bytes));
  const missingFromNew = before.filter((word, i) => after[i] !== word).slice(0, 10), extraInNew = after.filter((word, i) => before[i] !== word).slice(0, 10);
  report[label] = { oldWayWords: before.length, pdfJsWords: after.length, firstDifferencesOldWay: missingFromNew, firstDifferencesPdfJs: extraInNew, same: before.length === after.length && before.every((word, i) => word === after[i]) };
}
console.log(JSON.stringify(report, null, 2));
if (!Object.values(report).every((entry) => entry.same)) process.exit(1);
