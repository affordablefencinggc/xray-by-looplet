import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Estimate > Priced worksheet: the priced lines started 1899 px down at 1280x800 (0 px of them on the first screen), under the Go to row,
// two help paragraphs, the stock and material-register panels, the draft quote form and the allowance sections.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the priced lines are one labelled region at the top of the worksheet tab, ahead of every section the Go to row jumps to", () => {
  const panel = read("./pricing/PriceBookPanel.tsx");
  const tab = panel.indexOf('{tab === "worksheet" && <>');
  const lines = panel.indexOf('<section className="price-lines" aria-label="Priced lines">', tab);
  const linesEnd = panel.indexOf("</section>", lines);
  const jump = panel.indexOf("<SectionJump", tab);
  const draft = panel.indexOf("<QuoteDraftForm", tab);
  const prelim = panel.indexOf("<PreliminariesSection", tab);
  const supplier = panel.indexOf("<SupplierComparisonSection", tab);
  assert.ok(tab > 0 && lines > tab, "the lines region opens the worksheet tab");
  assert.ok(linesEnd < jump && jump < draft && draft < prelim && prelim < supplier, "lines, then the Go to row, then the sections: " + [lines, linesEnd, jump, draft, prelim, supplier].join(" < "));
  const region = panel.slice(lines, linesEnd);
  for (const part of ["Review priced line", "No priced lines yet", 'className="price-book-card"', "Export priced worksheet CSV", "Worksheet subtotals", "Confirm remove priced line"]) {
    assert.ok(region.includes(part), "the region holds " + part);
  }
  for (const gone of ["<QuoteDraftForm", "<PreliminariesSection", "<FencingStockPanel", "<BomPricingSection"]) assert.ok(!region.includes(gone), gone + " is not inside the lines region");
});

test("the saved-on-this-device note stays on every tab but moves below the lines on the worksheet tab", () => {
  const panel = read("./pricing/PriceBookPanel.tsx");
  assert.match(panel, /const savedNote = <p className="price-help">Saved with this project on this device\./);
  assert.match(panel, /\{tab !== "worksheet" && savedNote\}/);
  const tab = panel.indexOf('{tab === "worksheet" && <>');
  assert.ok(panel.indexOf("{savedNote}", tab) > panel.indexOf("<SectionJump", tab), "on the worksheet tab it follows the Go to row");
});

test("the Price books title and the Reload button share a line", () => {
  const css = read("./pricing/priceBooks.css");
  assert.match(css, /\.price-books > header > div:first-child \{ flex: 1 1 320px; min-width: 0; \}/);
});
