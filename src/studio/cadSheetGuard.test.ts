import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reproducesRecordedSheet, type DrawnCadSheet, type RecordedCadSheet } from "./cadSheetGuard.ts";

const A = "a".repeat(64);
const B = "b".repeat(64);
const drawn = (over: Partial<DrawnCadSheet> = {}): DrawnCadSheet => ({
  pdfSha256: B, widthPt: 2383.937, heightPt: 1683.78, ratio: "1:50", mmPerPt: 17.638888888888886, ...over,
});
const recorded = (over: Partial<RecordedCadSheet> = {}): RecordedCadSheet => ({
  pdfSha256: A, widthPt: 2383.937, heightPt: 1683.78, ratio: "1:50", mmPerPt: 17.638888888888886, ...over,
});

describe("reproducesRecordedSheet", () => {
  it("accepts byte-identical sheets even when no geometry was recorded", () => {
    assert.equal(reproducesRecordedSheet({ pdfSha256: A, ratio: null, mmPerPt: null }, drawn({ pdfSha256: A })), true);
  });

  it("accepts a re-rendered sheet that keeps the same page and scale", () => {
    assert.equal(reproducesRecordedSheet(recorded(), drawn()), true);
  });

  it("tolerates sub-hundredth-point rounding in the page size", () => {
    assert.equal(reproducesRecordedSheet(recorded(), drawn({ widthPt: 2383.9421, heightPt: 1683.7749 })), true);
  });

  it("refuses a different page size, because stored points would land elsewhere", () => {
    assert.equal(reproducesRecordedSheet(recorded(), drawn({ widthPt: 2400 })), false);
    assert.equal(reproducesRecordedSheet(recorded(), drawn({ heightPt: 1700 })), false);
  });

  it("refuses a different ratio or scale", () => {
    assert.equal(reproducesRecordedSheet(recorded(), drawn({ ratio: "1:100", mmPerPt: 35.27777777777777 })), false);
    assert.equal(reproducesRecordedSheet(recorded(), drawn({ mmPerPt: 17.7 })), false);
  });

  it("refuses when units were known and now are not, or the reverse", () => {
    assert.equal(reproducesRecordedSheet(recorded(), drawn({ mmPerPt: null, ratio: null })), false);
    assert.equal(reproducesRecordedSheet(recorded({ mmPerPt: null, ratio: null }), drawn()), false);
  });

  it("accepts two unitless sheets of the same page", () => {
    assert.equal(
      reproducesRecordedSheet(recorded({ mmPerPt: null, ratio: null }), drawn({ mmPerPt: null, ratio: null })),
      true,
    );
  });

  it("refuses a sheet recorded before page geometry was kept unless the bytes match", () => {
    const legacy: RecordedCadSheet = { pdfSha256: A, ratio: "1:50", mmPerPt: 17.638888888888886 };
    assert.equal(reproducesRecordedSheet(legacy, drawn()), false);
    assert.equal(reproducesRecordedSheet(legacy, drawn({ pdfSha256: A })), true);
  });
});
