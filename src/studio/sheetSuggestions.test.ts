import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OCR_MIN_CONFIDENCE, ocrLines, suggestSheetName, suggestSheetNameFromOcr, suggestSheetNamesForDocument, type PageTextItem } from "./sheetSuggestions.ts";

// D-11: a suggestion is the largest usable printed text, labelled as from the page text; a page without text says so; nothing is invented.
test("the largest usable printed text is suggested, first in reading order on a tie, and carries no confidence score", () => {
  const s = suggestSheetName([{ str: "Scale 1:100", height: 8 }, { str: "  Ground   floor plan ", height: 24 }, { str: "A-101", height: 24 }, { str: "x", height: 40 }]);
  assert.deepEqual(s, { state: "suggested", text: "Ground floor plan", basis: "page text" });
  assert.ok(!("confidence" in s));
});
test("a page with no text, or only unusable text, yields no suggestion and says why", () => {
  assert.deepEqual(suggestSheetName([]), { state: "none", reason: "no text found on this page" });
  assert.deepEqual(suggestSheetName([{ str: "   ", height: 12 }]), { state: "none", reason: "no text found on this page" });
  assert.deepEqual(suggestSheetName([{ str: "12", height: 12 }, { str: "--", height: 20 }]), { state: "none", reason: "the page text has no usable title" });
});
test("over-long text is not offered as a name, and a long usable line is cut to the register's limit", () => {
  assert.equal(suggestSheetName([{ str: "A".repeat(81), height: 30 }, { str: "Roof plan", height: 10 }]).state === "suggested" && (suggestSheetName([{ str: "A".repeat(81), height: 30 }, { str: "Roof plan", height: 10 }]) as { text: string }).text, "Roof plan");
});
test("the sheet register offers Accept, Edit first and Ignore, and never renames on its own", () => {
  const source = readFileSync(new URL("./SheetManager.tsx", import.meta.url), "utf8");
  assert.match(source, /Suggested name from the page text \(not confirmed\)/);
  assert.ok(source.includes('>Accept</button>') && source.includes('>Edit first</button>') && source.includes('>Ignore</button>'));
  const suggestFn = source.slice(source.indexOf("async function suggest()"), source.indexOf("finally { setSuggesting(false); }"));
  assert.ok(!suggestFn.includes("mutate("), "reading the page text does not rename anything");
});

// D-11 with the bundled OCR: a scanned page (no text layer) has its printed text read from the page image. The suggestion says it was read by OCR and
// with what confidence; text OCR is unsure of is not offered; the page text, when there is any, is always preferred.
test("OCR lines become a suggestion labelled as OCR with its confidence: the tallest line OCR is sure of", () => {
  const s = suggestSheetNameFromOcr([{ text: "Note: all sizes in mm", confidence: 93.2, height: 14 }, { text: "  SCANNED   SITE PLAN ", confidence: 88.6, height: 52 }, { text: "%%#!", confidence: 95, height: 80 }]);
  assert.deepEqual(s, { state: "suggested", text: "SCANNED SITE PLAN", basis: "OCR", confidence: 89 });
});
test("text OCR is unsure of is never offered, and a page image with nothing readable says so", () => {
  assert.deepEqual(suggestSheetNameFromOcr([]), { state: "none", reason: "OCR found no text on the page image" });
  assert.deepEqual(suggestSheetNameFromOcr([{ text: "GR0UND FL00R", confidence: 41, height: 60 }]), { state: "none", reason: "OCR found no text it is sure of" });
  // an unsure tall line does not hide a sure smaller one
  assert.deepEqual(suggestSheetNameFromOcr([{ text: "GR0UND FL00R", confidence: 41, height: 60 }, { text: "Roof plan", confidence: 90, height: 20 }]), { state: "suggested", text: "Roof plan", basis: "OCR", confidence: 90 });
  assert.equal(OCR_MIN_CONFIDENCE, 60);
});
test("tesseract's blocks are flattened to lines with their height in image pixels", () => {
  const line = (text: string, confidence: number, y0: number, y1: number) => ({ text, confidence, bbox: { x0: 0, y0, x1: 10, y1 } });
  const lines = ocrLines([{ paragraphs: [{ lines: [line("A-101\n", 80, 10, 30), line("Ground floor plan", 91, 40, 100)] }] }, { paragraphs: [] }]);
  assert.deepEqual(lines, [{ text: "A-101", confidence: 80, height: 20 }, { text: "Ground floor plan", confidence: 91, height: 60 }]);
  assert.deepEqual(ocrLines(null), []);
});
test("OCR is asked only for pages with no text layer, its result is labelled OCR in the register, and it is never mixed into the page text", () => {
  const pdf = readFileSync(new URL("./sheetSuggestionsPdf.ts", import.meta.url), "utf8");
  assert.match(pdf, /entry\.state === "none" && entry\.reason === "no text found on this page"/, "only a page with no text layer is read by OCR");
  const manager = readFileSync(new URL("./SheetManager.tsx", import.meta.url), "utf8");
  assert.match(manager, /Suggested name read by OCR from the page image \(not confirmed, OCR confidence \{entry\.confidence\}%\)/);
  const suggestFn = manager.slice(manager.indexOf("async function suggest()"), manager.indexOf("finally { setSuggesting(false); }"));
  assert.ok(!suggestFn.includes("mutate("), "reading the pages, by text or by OCR, renames nothing");
  const ocr = readFileSync(new URL("./sheetOcr.ts", import.meta.url), "utf8");
  for (const local of ['"/ocr/worker.min.js"', 'corePath: new URL("/ocr"', 'langPath: new URL("/ocr"']) assert.ok(ocr.includes(local), `the bundled OCR files are used (${local}), nothing is fetched from elsewhere`);
});

// Finding #9 regression: 12-sheet architectural drawing set with huge repeated project headers + lot numbers
test("multi-page title-block parser ignores repeated project headers & lot numbers and extracts A0.0-A2.2 titles", () => {
  const ebdenSheets: Array<{ code: string; title: string; extra?: string }> = [
    { code: "A0.0", title: "Cover page", extra: "PROPOSED NEW DWELLING" },
    { code: "A0.1", title: "General notes", extra: "STANDARD SPECIFICATIONS" },
    { code: "A0.2", title: "Existing site plan", extra: "(SP145328)" },
    { code: "A0.3", title: "Proposed site plan", extra: "(SP145328)" },
    { code: "A0.4", title: "Driveway and carpark", extra: "(P145329)" },
    { code: "A0.5", title: "Stormwater layout" },
    { code: "A1.0", title: "Roof plan" },
    { code: "A1.1", title: "Floor plan" },
    { code: "A1.2", title: "Schedule" },
    { code: "A2.0", title: "Elevations" },
    { code: "A2.1", title: "Elevations" },
    { code: "A2.2", title: "Perspectives" },
  ];

  const pages: PageTextItem[][] = ebdenSheets.map((sheet) => {
    const items: PageTextItem[] = [
      // Huge repeated project banner at top of every sheet (height 26)
      { str: "NEW DWELLING", height: 26, x: 80, y: 780, pageWidth: 1191, pageHeight: 842 },
      { str: "27 EBDEN STREET", height: 18, x: 80, y: 750, pageWidth: 1191, pageHeight: 842 },
      { str: "SCALE 1:100 @ A3", height: 10, x: 960, y: 70, pageWidth: 1191, pageHeight: 842 },
      // Bottom-right title block (smaller font than banner, height 13-14)
      { str: "DRAWING TITLE", height: 8, x: 950, y: 120, pageWidth: 1191, pageHeight: 842 },
      { str: sheet.title, height: 13, x: 950, y: 102, pageWidth: 1191, pageHeight: 842 },
      { str: "SHEET NO.", height: 8, x: 1100, y: 120, pageWidth: 1191, pageHeight: 842 },
      { str: sheet.code, height: 14, x: 1100, y: 102, pageWidth: 1191, pageHeight: 842 },
    ];
    if (sheet.extra) {
      items.push({ str: sheet.extra, height: 22, x: 120, y: 650, pageWidth: 1191, pageHeight: 842 });
    }
    return items;
  });

  const results = suggestSheetNamesForDocument(pages);
  assert.equal(results.length, 12);
  ebdenSheets.forEach((sheet, idx) => {
    const res = results[idx];
    assert.equal(res.state, "suggested", `Page ${idx + 1} should suggest a title`);
    assert.equal(res.text, `${sheet.code} — ${sheet.title}`, `Page ${idx + 1} expected ${sheet.code} — ${sheet.title}, got ${res.text}`);
  });
});
