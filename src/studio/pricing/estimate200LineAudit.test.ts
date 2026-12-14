import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addPricedLine,
  appendPriceBookRevision,
  emptyPriceBookLibrary,
  type PriceBookLibrary,
  type PriceImport,
} from "./priceBooks.ts";
import { setEstimateAdjustments } from "./estimateAdjustments.ts";
import { breakdownRows, composeEstimate, verifyComposedGroup } from "./estimateComposition.ts";
import { buildQuoteDraft, quoteDraftPdf } from "./quotePdf.ts";
import { quoteRate } from "./quoteRecord.ts";
import { pdfTexts } from "../architect/pdfTestReader.ts";

const NOW = "2026-12-14T08:00:00.000Z";
const DETAILS = {
  from: "Audit Builders Pty Ltd",
  customer: "200-Line Audit Client",
  siteAddress: "100 Audit Way, Brisbane QLD",
  reference: "Q-AUDIT-200",
  validDays: 30,
  notes: "200-line rounding, GST, and PDF parity audit.",
};

const toMinor = (amount: string): bigint => {
  const [whole, frac = ""] = amount.split(".");
  return BigInt(whole + frac.slice(0, 2).padEnd(2, "0"));
};

const formatMoney = (value: string): string => {
  const match = /^([+-]?)(\d+)(\.\d+)?$/.exec(value.trim());
  if (!match) return value;
  const [, sign, whole, frac = ""] = match;
  return `${sign}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${frac}`;
};

const formatMinorMoney = (minor: bigint): string => {
  const abs = minor < 0n ? -minor : minor;
  const text = abs.toString().padStart(3, "0");
  return `${minor < 0n ? "-" : ""}${formatMoney(`${text.slice(0, -2)}.${text.slice(-2)}`)}`;
};

describe("#11: 200-line estimate rounding, GST & PDF audit", () => {
  it("audits 200 mixed-tax decimal lines with discount, contingency, and margin to exact cent BigInt and PDF parity", async () => {
    const bookExcl10Id = "00000000-0000-4000-8000-000000001001";
    const bookExcl0Id = "00000000-0000-4000-8000-000000001002";
    const bookIncl10Id = "00000000-0000-4000-8000-000000001003";

    let seq = 1;
    const makeId = () =>
      `00000000-0000-4000-9000-${String(seq++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;

    const mkBookImport = (
      tag: string,
      taxBasis: "exclusive" | "inclusive",
      taxPercent: number,
      count: number,
      shaChar: string,
    ): PriceImport => ({
      metadata: {
        supplier: `Audit Supplier ${tag}`,
        currency: "AUD",
        amountDecimals: 2,
        taxBasis,
        taxPercent,
        effectiveDate: "2026-12-01",
        sourceReference: `Sheet-${tag}`,
      },
      source: {
        fileName: `audit-${tag}.csv`,
        sizeBytes: 4096,
        sha256: shaChar.repeat(64),
        delimiter: ",",
        headers: ["Code", "Description", "Unit", "Rate"],
        mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 },
      },
      rows: Array.from({ length: count }, (_, idx) => {
        const n = idx + 1;
        // Varied rates with cents/sub-cent precision to stress half-up rounding
        const rate = Number((12.345 + n * 1.37).toFixed(3));
        return {
          sourceLine: n + 1,
          stockCode: `${tag}-${String(n).padStart(3, "0")}`,
          description: `AuditItem_${tag}_${String(n).padStart(3, "0")}`,
          unit: n % 3 === 0 ? "m2" : n % 2 === 0 ? "m" : "ea",
          rate,
        };
      }),
    });

    // 100 exclusive 10% lines + 50 exclusive 0% (GST-free) lines + 50 inclusive 10% lines = 200 lines
    let lib: PriceBookLibrary = emptyPriceBookLibrary("audit-200");
    lib = appendPriceBookRevision(lib, mkBookImport("EX10", "exclusive", 10, 100, "a"), "Book Excl 10%", null, () => bookExcl10Id, NOW);
    lib = appendPriceBookRevision(lib, mkBookImport("EX00", "exclusive", 0, 50, "b"), "Book Excl 0%", null, () => bookExcl0Id, NOW);
    lib = appendPriceBookRevision(lib, mkBookImport("IN10", "inclusive", 10, 50, "c"), "Book Incl 10%", null, () => bookIncl10Id, NOW);

    const decimalQuantities = ["1.25", "2.333", "0.5", "4.75", "10.125", "3.4", "7.875", "1.1", "6.66", "15.05"];

    for (let i = 0; i < 100; i++) {
      lib = addPricedLine(lib, bookExcl10Id, 1, i + 2, decimalQuantities[i % decimalQuantities.length]!, makeId, NOW);
    }
    for (let i = 0; i < 50; i++) {
      lib = addPricedLine(lib, bookExcl0Id, 1, i + 2, decimalQuantities[(i + 3) % decimalQuantities.length]!, makeId, NOW);
    }
    for (let i = 0; i < 50; i++) {
      lib = addPricedLine(lib, bookIncl10Id, 1, i + 2, decimalQuantities[(i + 7) % decimalQuantities.length]!, makeId, NOW);
    }

    lib = setEstimateAdjustments(lib, {
      discountPercent: "3.5",
      contingencyPercent: "5",
      marginPercent: "12.5",
      note: "Audit discount 3.5%, contingency 5%, margin 12.5%",
    });

    assert.equal(lib.worksheet.length, 200, "worksheet must contain exactly 200 lines");

    const composed = composeEstimate(lib, "AUD");
    assert.equal(composed.unconverted.length, 0);
    assert.equal(composed.groups.length, 3, "three tax treatment groups before unified total");
    for (const group of composed.groups) {
      assert.equal(verifyComposedGroup(group), true, `group ${group.taxBasis} ${group.taxPercent}% must verify`);
      assert.equal(breakdownRows(group).reconciles, true, `group ${group.taxBasis} ${group.taxPercent}% breakdown must reconcile`);
    }

    const draft = buildQuoteDraft(lib, DETAILS, null, new Date(NOW));
    assert.equal(draft.lines.length, 200);
    assert.equal(draft.totals.length, 1, "one unified AUD total");

    // Every exclusive line is consistently ex-GST (exGstAmount === amount) and lines sum to exact cent of subtotal
    let sumExMinor = 0n;
    let sumGstMinor = 0n;
    let sumIncMinor = 0n;
    for (const line of draft.lines) {
      assert.ok(line.exGstAmount !== undefined, "exGstAmount must be present");
      assert.ok(line.gstAmount !== undefined, "gstAmount must be present");
      assert.ok(line.incGstAmount !== undefined, "incGstAmount must be present");
      const ex = toMinor(line.exGstAmount);
      const gst = toMinor(line.gstAmount);
      const inc = toMinor(line.incGstAmount);
      const amt = toMinor(line.amount);
      assert.equal(ex + gst, inc, `line ${line.description} ex + gst must equal inc`);
      if (line.taxBasis === "exclusive") {
        assert.equal(line.exGstAmount, line.amount, `exclusive line ${line.description} must print ex-GST amount`);
        assert.equal(ex, amt);
        if (line.taxPercent === 0) {
          assert.equal(gst, 0n, "GST-free line must have 0.00 GST");
        }
      } else {
        assert.equal(inc, amt, `inclusive line ${line.description} raw amount must equal inc`);
      }
      sumExMinor += ex;
      sumGstMinor += gst;
    }

    // Recompute exact expected draft totals using the same BigInt group-level exclusive GST + inclusive GST sum
    const excl10Sum = draft.lines
      .filter((l) => l.taxBasis === "exclusive" && l.taxPercent === 10)
      .reduce((acc, l) => acc + toMinor(l.exGstAmount!), 0n);
    const excl10Gst = (excl10Sum * 10_000_000n + 50_000_000n) / 100_000_000n;
    const incl10Gst = draft.lines
      .filter((l) => l.taxBasis === "inclusive")
      .reduce((acc, l) => acc + toMinor(l.gstAmount!), 0n);
    const expectedDraftGst = excl10Gst + incl10Gst;
    sumIncMinor = sumExMinor + expectedDraftGst;

    assert.equal(toMinor(draft.totals[0]!.amount), sumExMinor, "draft subtotal must match sum of 200 line ex-GST cents");
    assert.equal(toMinor(draft.totals[0]!.taxAmount!), expectedDraftGst, "draft GST must match exact BigInt GST");
    assert.equal(toMinor(draft.totals[0]!.totalWithTax!), sumIncMinor, "draft grand total must match subtotal + GST");

    // 1. Audit PDF generated from QuoteDraft + ComposedEstimate (with discount, contingency, margin)
    const composedPdfBytes = await quoteDraftPdf(draft, composed);
    const composedText = (await pdfTexts(composedPdfBytes)).join(" ").replace(/\s+/g, " ");

    // Compute expected unified composed totals in BigInt
    let compEx = 0n;
    let compGst = 0n;
    let compInc = 0n;
    for (const g of composed.groups) {
      if (g.taxBasis === "inclusive") {
        const inc = BigInt(g.totalMinor);
        const denom = 100_000_000n + BigInt(Math.round((g.taxPercent ?? 10) * 1_000_000));
        const ex = (inc * 100_000_000n + denom / 2n) / denom;
        compEx += ex;
        compGst += inc - ex;
        compInc += inc;
      } else {
        compEx += BigInt(g.netMinor);
        compGst += BigInt(g.taxMinor);
        compInc += BigInt(g.totalMinor);
      }
    }

    for (const line of draft.lines) {
      const expectedDesc = `${line.description} (${line.stockCode})`;
      assert.ok(composedText.includes(expectedDesc), `PDF missing line description ${expectedDesc}`);
      assert.ok(composedText.includes(line.quantity), `PDF missing quantity ${line.quantity} for ${expectedDesc}`);
      assert.ok(composedText.includes(formatMoney(quoteRate(line.rate))), `PDF missing rate ${line.rate} for ${expectedDesc}`);
      const shownEx = `AUD ${formatMoney(line.exGstAmount!)}`;
      assert.ok(composedText.includes(shownEx), `PDF missing ex-GST amount ${shownEx} for ${expectedDesc}`);
    }
    assert.ok(composedText.includes(`Subtotal (ex GST) AUD ${formatMinorMoney(compEx)}`), "PDF missing exact composed Subtotal (ex GST)");
    assert.ok(composedText.includes(`GST (10%) AUD ${formatMinorMoney(compGst)}`), "PDF missing exact composed GST");
    assert.ok(composedText.includes(`Total (inc GST) AUD ${formatMinorMoney(compInc)}`), "PDF missing exact composed Total (inc GST)");

    // 2. Also audit unadjusted QuoteDraft PDF totals against QuoteDraft.totals line-for-line
    const plainDraftPdfBytes = await quoteDraftPdf(draft, null);
    const plainText = (await pdfTexts(plainDraftPdfBytes)).join(" ").replace(/\s+/g, " ");
    assert.ok(plainText.includes(`Subtotal (ex GST) AUD ${formatMoney(draft.totals[0]!.amount)}`), "plain draft PDF missing exact Subtotal");
    assert.ok(plainText.includes(`GST (10%) AUD ${formatMoney(draft.totals[0]!.taxAmount!)}`), "plain draft PDF missing exact GST");
    assert.ok(plainText.includes(`Total (inc GST) AUD ${formatMoney(draft.totals[0]!.totalWithTax!)}`), "plain draft PDF missing exact Total");
  });
});
