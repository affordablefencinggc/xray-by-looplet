import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractPdfLinework, joinCollinear, multiply, type PdfPageLike } from "./pdfLinework.ts";
import type { Linework } from "./linework.ts";

type Page = { content: string; width?: number; height?: number; rotate?: number; form?: { matrix: string; content: string }; layers?: { hidden: boolean } };

/** A one page PDF assembled by hand, with a correct cross reference table. */
function buildPdf({ content, width = 200, height = 100, rotate = 0, form, layers }: Page): Uint8Array {
  const objects: string[] = [];
  const props = layers ? "/Properties << /L1 6 0 R >>" : "";
  const resources = form ? `/Resources << /XObject << /F1 5 0 R >> ${props} >>` : `/Resources << ${props} >>`;
  const catalog = layers ? `<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [6 0 R] /D << ${layers.hidden ? "/OFF [6 0 R]" : "/ON [6 0 R]"} >> >> >>` : "<< /Type /Catalog /Pages 2 0 R >>";
  objects.push(catalog);
  objects.push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ${rotate ? `/Rotate ${rotate}` : ""} ${resources} /Contents 4 0 R >>`);
  objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  if (form) {
    objects.push(`<< /Type /XObject /Subtype /Form /BBox [0 0 1000 1000] /Matrix ${form.matrix} /Length ${form.content.length} >>\nstream\n${form.content}\nendstream`);
  }
  if (layers) {
    if (!form) objects.push("<< /Type /XObject /Subtype /Form /BBox [0 0 1 1] /Length 0 >>\nstream\n\nendstream");
    objects.push("<< /Type /OCG /Name (Old revision) >>");
  }
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

async function lineworkOf(page: Page): Promise<Linework> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: buildPdf(page), verbosity: 0 });
  try {
    const doc = await task.promise;
    const layers = page.layers ? await doc.getOptionalContentConfig() : null;
    return await extractPdfLinework((await doc.getPage(1)) as unknown as PdfPageLike, pdfjs as never, layers);
  } finally { await task.destroy(); }
}

const segs = (lw: Linework) => {
  const out: number[][] = [];
  for (let i = 0; i < lw.lines.length; i += 4) out.push([lw.lines[i], lw.lines[i + 1], lw.lines[i + 2], lw.lines[i + 3]].map(v => Math.round(v * 1000) / 1000));
  return out;
};

describe("linework from a PDF page", () => {
  it("returns a stroked line in top-left, y-down page units", async () => {
    // PDF y is up: (10, 20) on a 100 high page is 80 from the top.
    const lw = await lineworkOf({ content: "10 20 m 110 20 l S" });
    assert.deepEqual(segs(lw), [[10, 80, 110, 80]]);
    assert.equal(lw.truncated, false);
  });

  it("applies cm transforms and restores them with Q", async () => {
    const lw = await lineworkOf({ content: "q 2 0 0 2 5 5 cm 0 0 m 10 0 l S Q 0 50 m 30 50 l S" });
    assert.deepEqual(segs(lw), [[5, 95, 25, 95], [0, 50, 30, 50]]);
  });

  it("composes nested transforms in the right order", async () => {
    // Translate by (10, 0), then scale by 3: a point at x = 1 lands at 3 * 1 + 10 ... order matters.
    const lw = await lineworkOf({ content: "q 1 0 0 1 10 0 cm 3 0 0 3 0 0 cm 1 0 m 2 0 l S Q" });
    assert.deepEqual(segs(lw), [[13, 100, 16, 100]]);
  });

  it("a stroked rectangle gives four sides that close", async () => {
    const lw = await lineworkOf({ content: "20 10 60 40 re S" });
    const found = segs(lw);
    assert.equal(found.length, 4);
    const xs = found.flatMap(s => [s[0], s[2]]);
    const ys = found.flatMap(s => [s[1], s[3]]);
    assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [20, 80, 50, 90]);
  });

  it("closePath and s close an open polyline", async () => {
    const lw = await lineworkOf({ content: "0 0 m 40 0 l 40 30 l s" });
    assert.equal(segs(lw).length, 3, "two drawn sides and the closing side");
  });

  it("an open polyline stays open", async () => {
    assert.equal(segs(await lineworkOf({ content: "0 0 m 40 0 l 40 30 l S" })).length, 2);
  });

  it("fills, clips and invisible paths are not linework", async () => {
    assert.deepEqual(segs(await lineworkOf({ content: "0 0 50 50 re f" })), []);
    assert.deepEqual(segs(await lineworkOf({ content: "0 0 50 50 re W n 0 0 m 10 10 l n" })), []);
    assert.deepEqual(segs(await lineworkOf({ content: "5 5 m 60 60 l n" })), []);
  });

  it("a filled and stroked shape counts, with the stroke", async () => {
    assert.equal(segs(await lineworkOf({ content: "0 0 50 50 re B" })).length, 4);
  });

  it("a curve contributes its two true ends and no segments", async () => {
    const lw = await lineworkOf({ content: "10 10 m 20 60 60 60 70 10 c S" });
    assert.deepEqual(segs(lw), []);
    assert.deepEqual(Array.from(lw.points).map(v => Math.round(v * 1000) / 1000), [10, 90, 70, 90]);
  });

  it("a form XObject's own matrix is applied", async () => {
    const lw = await lineworkOf({
      content: "/F1 Do",
      form: { matrix: "[1 0 0 1 30 0]", content: "0 0 m 20 0 l S" },
    });
    assert.deepEqual(segs(lw), [[30, 100, 50, 100]]);
  });

  it("follows the page rotation", async () => {
    // 90 degrees clockwise: a horizontal line near the bottom becomes vertical at the left.
    const lw = await lineworkOf({ content: "0 0 m 100 0 l S", width: 200, height: 100, rotate: 90 });
    const [s] = segs(lw);
    assert.equal(s[0], s[2], "now vertical");
    assert.equal(Math.abs(s[3] - s[1]), 100);
    assert.ok(s[0] >= 0 && s[0] <= 100, "inside the rotated 100 x 200 page");
  });

  it("a page with no paths (a scan or only text) has no linework", async () => {
    const lw = await lineworkOf({ content: "BT /F1 12 Tf 10 10 Td (hello) Tj ET" });
    assert.equal(lw.lines.length, 0);
    assert.equal(lw.points.length, 0);
  });

  it("an offset media box does not shift the page units", async () => {
    // Content drawn at the box's own corner is at the page's top-left or bottom-left, not off the page.
    const lw = await lineworkOf({ content: "0 0 m 100 0 l S", width: 200, height: 100 });
    assert.deepEqual(segs(lw), [[0, 100, 100, 100]]);
  });
});

describe("matrix helper", () => {
  it("multiplies in PDF order: the first matrix is applied first", () => {
    const scale = [2, 0, 0, 2, 0, 0] as const;
    const shift = [1, 0, 0, 1, 10, 0] as const;
    const m = multiply(scale, shift);
    assert.deepEqual([m[0] * 3 + m[4], m[3] * 4 + m[5]], [16, 8]);
  });
});

describe("dashed lines", () => {
  it("a dashed stroke becomes one segment, not one per dash", async () => {
    const dashes = Array.from({ length: 40 }, (_, i) => `${10 + i * 5} 30 m ${10 + i * 5 + 3} 30 l`).join(" ");
    const lw = await lineworkOf({ content: `${dashes} S`, width: 300 });
    assert.deepEqual(segs(lw), [[10, 70, 208, 70]]);
  });
  it("joins in the direction of travel only and keeps corners", () => {
    assert.deepEqual(joinCollinear([0, 0, 5, 0, 6, 0, 9, 0]), [0, 0, 9, 0]);
    assert.deepEqual(joinCollinear([0, 0, 5, 0, 5, 0, 5, 5]), [0, 0, 5, 0, 5, 0, 5, 5], "a corner starts a new segment");
    assert.deepEqual(joinCollinear([0, 0, 5, 0, 4, 0, 2, 0]), [0, 0, 5, 0, 4, 0, 2, 0], "doubling back is not joined");
    assert.deepEqual(joinCollinear([0, 0, 5, 0, 6, 0.5, 9, 0.5]), [0, 0, 5, 0, 6, 0.5, 9, 0.5], "parallel but offset stays separate");
    assert.deepEqual(joinCollinear([]), []);
  });
});

describe("review regressions", () => {
  it("an opening between two collinear walls is not bridged", () => {
    assert.deepEqual(joinCollinear([0, 0, 1000, 0, 1500, 0, 3000, 0]), [0, 0, 1000, 0, 1500, 0, 3000, 0]);
  });
  it("a reversed piece is not swallowed", () => {
    assert.deepEqual(joinCollinear([0, 0, 10, 0, 20, 0, 15, 0]), [0, 0, 10, 0, 20, 0, 15, 0]);
  });
  it("two short separate lines far apart are not one dashed line", () => {
    assert.deepEqual(joinCollinear([0, 0, 10, 0, 50, 0, 60, 0]), [0, 0, 10, 0, 50, 0, 60, 0]);
  });
  it("a long solid line with a vertex in the middle keeps both pieces", () => {
    assert.deepEqual(joinCollinear([0, 0, 500, 0, 500, 0, 1000, 0]), [0, 0, 500, 0, 500, 0, 1000, 0]);
  });

  it("a layer that is switched off is not linework, a visible one is", async () => {
    const stroke = "/OC /L1 BDC 10 10 m 150 10 l S EMC 10 40 m 150 40 l S";
    const hidden = await lineworkOf({ content: stroke, layers: { hidden: true } });
    assert.deepEqual(segs(hidden), [[10, 60, 150, 60]]);
    const shown = await lineworkOf({ content: stroke, layers: { hidden: false } });
    assert.equal(segs(shown).length, 2);
  });

  it("an arc split into several beziers keeps only its two ends", async () => {
    // three quarter-ish pieces of one smooth curve (tangent continuous)
    const c = "100 50 m 100 77.6 77.6 100 50 100 c 22.4 100 0 77.6 0 50 c 0 22.4 22.4 0 50 0 c S";
    const lw = await lineworkOf({ content: c.replace(" c S", " S").replace("50 0 c", "50 0"), width: 200 });
    const pts = Array.from(lw.points);
    assert.equal(pts.length, 4, "two ends (x, y each), no interior joints: " + pts.join(","));
  });

  it("two curves meeting at a corner keep the joint", async () => {
    const lw = await lineworkOf({ content: "0 0 m 20 40 40 40 50 0 c 60 40 80 40 100 0 c S", width: 200 });
    const xs = new Set(Array.from(lw.points).filter((_, i) => i % 2 === 0).map(v => Math.round(v)));
    assert.deepEqual([...xs].sort((a, b) => a - b), [0, 50, 100]);
  });

  it("#223: a circle drawn from 4 cubic Beziers snaps accurately onto its circumference without exposing chord vertices as endpoints", async () => {
    const { buildLineIndex, resolveLinePoint } = await import("./linework.ts");
    // Circle centred at (100, 100) with radius 50 in PDF space (k = 50 * 0.55228475 = 27.6142)
    const cx = 100, cy = 100, r = 50, k = 27.6142375;
    const circlePdf = [
      `${cx + r} ${cy} m`,
      `${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c`,
      `${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c`,
      `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c`,
      `${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c`,
      `S`,
    ].join(" ");
    const lw = await lineworkOf({ content: circlePdf, width: 200, height: 200 });
    assert.ok((lw.curveLines?.length ?? 0) >= 64 * 4, "circle curves flattened into edge chords");
    const index = buildLineIndex(lw);
    // Probe at 45 degrees just outside the circle edge (distance 4 units from rim, pick radius 10)
    const angle = Math.PI / 4;
    const probe = { x: cx + (r + 4) * Math.cos(angle), y: cy + (r + 4) * Math.sin(angle) };
    const resolved = resolveLinePoint(index, probe, { radius: 10, snapEnabled: true });
    assert.ok(resolved.snap, "snaps onto the drawn circle rim");
    assert.equal(resolved.snap!.kind, "nearest", "snaps cleanly as nearest edge, not a false chord endpoint");
    const distFromCenter = Math.hypot(resolved.point.x - cx, resolved.point.y - cy);
    assert.ok(Math.abs(distFromCenter - r) < 0.25, `snapped point lies on r=50 rim (got ${distFromCenter.toFixed(3)})`);
  });
});
