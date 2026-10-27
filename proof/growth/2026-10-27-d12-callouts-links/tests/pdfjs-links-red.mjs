// D-12: show that tests/pdfjs-links.mjs can fail. Copy the saved runs/ to a temporary folder, point the Rev A link at the sheet's own page instead of the
// S-002 page (what the writer would do if it linked to the wrong page), and read the copy with pdf.js. The reader must reject it.
// Usage: node proof/growth/2026-10-27-d12-callouts-links/tests/pdfjs-links-red.mjs [out.json]
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PDFArray, PDFDict, PDFDocument, PDFName } from "pdf-lib";

const here = import.meta.dirname, runs = path.join(here, "..", "runs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "d12-tampered-"));
const tampered = [];
try {
  fs.cpSync(runs, tmp, { recursive: true });
  for (const vp of fs.readdirSync(tmp)) {
    const file = path.join(tmp, vp, "issue-set-rev-A.pdf");
    const doc = await PDFDocument.load(fs.readFileSync(file));
    const page = doc.getPage(1);
    const link = doc.context.lookup(page.node.Annots().get(0), PDFDict);
    const dest = link.get(PDFName.of("Dest"));
    assert.ok(dest instanceof PDFArray, "the link has an explicit destination array");
    dest.set(0, page.ref);
    fs.writeFileSync(file, await doc.save());
    tampered.push(vp);
  }
  const run = spawnSync(process.execPath, [path.join(here, "pdfjs-links.mjs")], { encoding: "utf8", env: { ...process.env, D12_RUNS_DIR: tmp } });
  const output = `${run.stdout}\n${run.stderr}`;
  const rejected = run.status !== 0 && /the Rev A link resolves to the third page/.test(output);
  console.log(`tampered ${tampered.join(", ")}; the pdf.js reader exited ${run.status} and ${rejected ? "rejected the wrong destination" : "DID NOT reject it"}`);
  const actual = (output.match(/actual: (\d+)/) ?? [])[1], expected = (output.match(/expected: (\d+)/) ?? [])[1];
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ tamperedViewports: tampered, readerExitCode: run.status, rejected, resolvedPageIndex: Number(actual), expectedPageIndex: Number(expected) }, null, 2) + "\n");
  assert.ok(rejected, "the reader must fail on a link that goes to the wrong page");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
