import {
  PDFDocument,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  clip,
  endPath,
  PDFHexString,
  PDFName,
  type PDFPage,
} from "pdf-lib";
import { primitives, arcPath, ringsPath, type Primitive } from "./drawing.ts";
import { applyPlotStyles, describePlotStyles } from "./plotStyles.ts";
import { validateProject, type ArchitectProject, type Point } from "./model.ts";
import { fitTextMeasured } from "./titleBlock.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { assertIssueReviewCurrent, issueRegister, type IssueSetReview } from "./issueSet.ts";
import { CALLOUT_RADIUS_MM, calloutGlyph, calloutsForSheet, type Callout, type CalloutGlyph } from "./sheetCallouts.ts";
import { textKit, type TextKit } from "./pdfFonts.ts";
import type { CalloutPlacement } from "./sheetCalloutPlacements.ts";
import type { SheetReference } from "./sheetReferenceRules.ts";
export const paperSize = (p: ArchitectProject): Point =>
  p.sheet.size === "A1" ? [841, 594] : [420, 297];
export function drawingBounds(items: Primitive[]) {
  const pts = items.flatMap(
    (i) =>
      i.rings?.flat() ??
      i.points ??
      (i.center
        ? [
            i.center,
            ...(i.radius
              ? ([
                  [i.center[0] - i.radius, i.center[1] - i.radius],
                  [i.center[0] + i.radius, i.center[1] + i.radius],
                ] as Point[])
              : []),
          ]
        : []),
  );
  return pts.length
    ? {
        min: [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))] as Point,
        max: [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] as Point,
      }
    : { min: [0, 0] as Point, max: [9000, 6000] as Point };
}
export function sheetViewports(p: ArchitectProject) {
  const [w, h] = paperSize(p);
  return p.sheet.viewports.length
    ? p.sheet.viewports
    : [
        {
          id: "default-plan",
          view: "plan" as const,
          levelId: p.levels[0].id,
          x: 12,
          y: 12,
          width: w - 24,
          height: h - 62,
          scale: p.sheet.scale,
        },
      ];
}
export function viewportBox(p: ArchitectProject, v: ReturnType<typeof sheetViewports>[number]) {
  // C-13: the declared plot styles are applied here, once, so the paper preview and the PDF draw from the same marks.
  // C-12 (b): a note is sized at this viewport's scale, so its letters are as tall on paper as it says.
  const items = applyPlotStyles(primitives(p, v.levelId, v.view, Number(v.scale)), p.plotStyles, Number(v.scale)),
    b = drawingBounds(items),
    width = v.width * Number(v.scale),
    height = (v.height - 8) * Number(v.scale);
  return {
    items,
    box: [(b.min[0] + b.max[0] - width) / 2, (b.min[1] + b.max[1] - height) / 2, width, height],
  };
}
const colour = (hex = "#333333") => {
  const h = hex.replace("#", "");
  return rgb(
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  );
};
/** D-12: draw one callout (a bubble, its divider and its text) where the glyph puts it. Sizes are millimetres; `mm` converts them to points. */
function drawCallout(page: PDFPage, kit: TextKit, glyph: CalloutGlyph, paperHeight: number, mm: number) {
  const ink = rgb(0.16, 0.19, 0.21), warning = rgb(0.65, 0.12, 0.12), { circle, divider } = glyph;
  const stroke = circle.dashed ? warning : ink;
  page.drawCircle({ x: circle.cx * mm, y: (paperHeight - circle.cy) * mm, size: circle.r * mm, color: colour(circle.fill), borderColor: stroke, borderWidth: 0.7, borderDashArray: circle.dashed ? [2, 2] : undefined });
  page.drawLine({ start: { x: divider.x1 * mm, y: (paperHeight - divider.y1) * mm }, end: { x: divider.x2 * mm, y: (paperHeight - divider.y2) * mm }, thickness: 0.5, color: stroke });
  for (const t of glyph.texts) {
    const size = t.size * mm, value = kit.printable(t.text);
    kit.draw(page, value, { x: t.x * mm - kit.width(value, size) / 2, y: (paperHeight - t.y) * mm, size, color: t.red ? warning : ink });
  }
}
/** The box a callout's link covers, in points from the page's bottom-left corner: the bubble. */
const calloutLinkBox = (callout: Callout, paperHeight: number, mm: number): [number, number, number, number] =>
  [(callout.x - CALLOUT_RADIUS_MM) * mm, (paperHeight - callout.y - CALLOUT_RADIUS_MM) * mm, (callout.x + CALLOUT_RADIUS_MM) * mm, (paperHeight - callout.y + CALLOUT_RADIUS_MM) * mm];
/** A link annotation that opens another page of the same PDF, fitted to the window. */
function addPageLink(doc: PDFDocument, from: PDFPage, to: PDFPage, rect: [number, number, number, number], title: string) {
  const link = doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0], Contents: PDFHexString.fromText(title), Dest: [to.ref, "Fit"] }));
  const existing = from.node.Annots();
  if (existing) existing.push(link);
  else from.node.set(PDFName.of("Annots"), doc.context.obj([link]));
}
/** D-12: `callouts` are the placed references of the sheet being exported, from calloutsForSheet. */
export type SheetPdfOptions = { callouts?: readonly Callout[] };
export async function exportDrawingPdf(project: ArchitectProject, options: SheetPdfOptions = {}) {
  const p = validateProject(project),
    doc = await PDFDocument.create(),
    // The font subset is named after what the document holds (the design, its revision, the sheet and how many callouts), so the issue set, which is made of one such document per sheet, never holds two different subsets under one name.
    kit = await textKit(doc, { key: `drawing|${p.id}|${p.revision}|${p.sheetSet?.activeId ?? p.sheet.number}|${options.callouts?.length ?? 0}` }),
    [w, h] = paperSize(p),
    mm = 72 / 25.4,
    page = doc.addPage([w * mm, h * mm]);
  doc.setTitle(p.name + " / " + p.sheet.number);
  doc.setSubject("Authored architectural design. Print at 100%. Review required.");
  doc.setCreator("X-Ray architectural sketch");
  const declaredStyles = describePlotStyles(p.plotStyles);
  if (declaredStyles.length) doc.setKeywords(declaredStyles);
  // Every string that reaches a font passes through the kit's printable (pdfText.ts): a name, address, room label or level name is free text, and may hold a character no font here has.
  const text = (value: string, x: number, y: number, size = 9) =>
    kit.draw(page, value, { x: x * mm, y: (h - y) * mm, size, color: rgb(0.16, 0.19, 0.21) });
  page.drawRectangle({
    x: 8 * mm,
    y: 8 * mm,
    width: (w - 16) * mm,
    height: (h - 16) * mm,
    borderColor: rgb(0.3, 0.3, 0.3),
    borderWidth: 0.5,
  });
  for (const v of sheetViewports(p)) {
    const { items, box } = viewportBox(p, v),
      s = mm / Number(v.scale),
      ox = v.x * mm - box[0] * s,
      oy = (h - v.y) * mm + box[1] * s;
    page.pushOperators(
      pushGraphicsState(),
      rectangle(v.x * mm, (h - v.y - v.height + 8) * mm, v.width * mm, (v.height - 8) * mm),
      clip(),
      endPath(),
    );
    for (const item of items) {
      const stroke = colour(item.stroke),
        // A declared paper weight is drawn exactly; otherwise the weight follows the sheet scale within a legible band.
        thickness = item.weightMm !== undefined ? item.weightMm * mm : Math.max(0.18, Math.min(0.9, (item.width ?? 10) * s));
      if (item.kind === "text") {
        // A declared paper height (a note, C-12 b) is printed exactly, as a declared paper weight is; other text follows the sheet scale within a legible floor.
        const size = item.paperMm !== undefined ? item.paperMm * mm : Math.max(5.5, (item.size ?? 150) * s),
          value = kit.printable(item.text ?? ""),
          width = kit.width(value, size);
        kit.draw(page, value, {
          x: ox + item.center![0] * s - width / 2,
          y: oy - item.center![1] * s,
          size,
          color: colour(item.fill),
        });
      } else if (item.kind === "line") {
        page.drawLine({
          start: { x: ox + item.points![0][0] * s, y: oy - item.points![0][1] * s },
          end: { x: ox + item.points![1][0] * s, y: oy - item.points![1][1] * s },
          thickness,
          color: stroke,
          dashArray: item.dash ? [3, 2] : undefined,
        });
      } else if (item.kind === "circle") {
        page.drawCircle({
          x: ox + item.center![0] * s,
          y: oy - item.center![1] * s,
          size: item.radius! * s,
          borderColor: stroke,
          borderWidth: thickness,
          color: item.fill ? colour(item.fill) : undefined,
        });
      } else
        page.drawSvgPath(item.kind === "arc" ? arcPath(item) : ringsPath(item.rings!), {
          x: ox,
          y: oy,
          scale: s,
          borderColor: stroke,
          borderWidth: thickness / s,
          color: item.fill ? colour(item.fill) : undefined,
        });
    }
    // Finding #77: draw overall width and depth dimension strings on plan viewports when walls exist and no custom dimension annotations were authored.
    if (v.view === "plan") {
      const levelWalls = p.walls.filter((wall) => wall.levelId === v.levelId && wall.lifecycle?.status !== "demolished");
      const levelWallIds = new Set(levelWalls.map((wall) => wall.id));
      const hasCustomDims =
        (p.dimensions ?? []).some((d) => levelWallIds.has(d.wallId)) ||
        (p.freeDimensions ?? []).some((d) => d.levelId === v.levelId);
      if (levelWalls.length >= 2 && !hasCustomDims) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const wall of levelWalls) {
          minX = Math.min(minX, wall.a[0], wall.b[0]);
          maxX = Math.max(maxX, wall.a[0], wall.b[0]);
          minY = Math.min(minY, wall.a[1], wall.b[1]);
          maxY = Math.max(maxY, wall.a[1], wall.b[1]);
        }
        const spanW = Math.round(maxX - minX);
        const spanD = Math.round(maxY - minY);
        const dimColor = rgb(0.22, 0.27, 0.31);
        const offsetPt = 10;
        const tickPt = 3.5;
        if (spanW >= 100) {
          const x0 = ox + minX * s, x1 = ox + maxX * s, yTop = oy - minY * s + offsetPt;
          page.drawLine({ start: { x: x0, y: yTop }, end: { x: x1, y: yTop }, thickness: 0.45, color: dimColor });
          page.drawLine({ start: { x: x0, y: yTop - tickPt }, end: { x: x0, y: yTop + tickPt }, thickness: 0.45, color: dimColor });
          page.drawLine({ start: { x: x1, y: yTop - tickPt }, end: { x: x1, y: yTop + tickPt }, thickness: 0.45, color: dimColor });
          const labelW = `${spanW.toLocaleString("en-US")} mm`;
          const lw = kit.width(labelW, 6.5);
          kit.draw(page, labelW, { x: (x0 + x1) / 2 - lw / 2, y: yTop + 3, size: 6.5, color: dimColor });
        }
        if (spanD >= 100) {
          const y0 = oy - minY * s, y1 = oy - maxY * s, xLeft = ox + minX * s - offsetPt;
          page.drawLine({ start: { x: xLeft, y: y0 }, end: { x: xLeft, y: y1 }, thickness: 0.45, color: dimColor });
          page.drawLine({ start: { x: xLeft - tickPt, y: y0 }, end: { x: xLeft + tickPt, y: y0 }, thickness: 0.45, color: dimColor });
          page.drawLine({ start: { x: xLeft - tickPt, y: y1 }, end: { x: xLeft + tickPt, y: y1 }, thickness: 0.45, color: dimColor });
          const labelD = `${spanD.toLocaleString("en-US")} mm`;
          const ld = kit.width(labelD, 6.5);
          kit.draw(page, labelD, { x: Math.max(v.x * mm + 2, xLeft - ld - 3), y: (y0 + y1) / 2 - 2, size: 6.5, color: dimColor });
        }
      }
    }
    page.pushOperators(popGraphicsState());
    text(
      v.view.toUpperCase() +
        " / " +
        p.levels.find((l) => l.id === v.levelId)!.name +
        " / 1:" +
        v.scale,
      v.x,
      v.y + v.height - 2,
      8,
    );
  }
  for (const callout of options.callouts ?? []) drawCallout(page, kit, calloutGlyph(callout), h, mm);
  page.drawLine({
    start: { x: 8 * mm, y: 42 * mm },
    end: { x: (w - 8) * mm, y: 42 * mm },
    thickness: 0.7,
    color: rgb(0.3, 0.3, 0.3),
  });
  // D-07: fit each linked field to its column using the embedded font's own
  // metrics, so a long name or address cannot run under the sheet number in the
  // exported drawing. Measured in points, matching kit.width.
  const leftAvailable = (w - 100 - 14 - 6) * mm,
    rightAvailable = (100 - 8 - 6) * mm,
    fit = (value: string, size: number, available: number) =>
      fitTextMeasured(kit.printable(value), size, available, (v, s) => kit.width(v, s)).text;
  text(fit(p.name, 13, leftAvailable), 14, h - 32, 13);
  text(fit(p.address || "Project address not specified", 8, leftAvailable), 14, h - 25, 8);
  text(fit("DESIGN REVIEW / not for construction", 8, leftAvailable), 14, h - 17, 8);
  text(
    fit(p.sheet.number + " | REV " + p.designRevision + " | " + p.sheet.size, 11, rightAvailable),
    w - 100,
    h - 31,
    11,
  );
  text(fit("Model revision " + p.revision + " | print at 100%", 8, rightAvailable), w - 100, h - 24, 8);
  const scale = Number(p.sheet.scale),
    bar = 5000 / scale,
    x = Math.min(w - 100, w - 14 - bar),
    y = h - 14;
  page.drawLine({
    start: { x: x * mm, y: (h - y) * mm },
    end: { x: (x + bar) * mm, y: (h - y) * mm },
    thickness: 2,
    color: rgb(0.2, 0.2, 0.2),
  });
  text("0                         5 m / 1:" + scale, x, y + 4, 6);
  const a = ((p.sheet.northAngle - 90) * Math.PI) / 180,
    nx = w - 18,
    ny = h - 29;
  page.drawLine({
    start: { x: nx * mm, y: (h - ny) * mm },
    end: { x: (nx + Math.cos(a) * 9) * mm, y: (h - ny - Math.sin(a) * 9) * mm },
    thickness: 1,
    color: rgb(0.2, 0.2, 0.2),
  });
  text("N", nx - 1, ny - 11, 8);
  await kit.finish();
  return doc.save();
}
/**
 * D-13: export a reviewed issue as one PDF.
 *
 * Each selected sheet is rendered by the same single-sheet path, so an issued
 * drawing is byte-for-byte the drawing the user saw, then the pages are merged
 * and a register page is prepended. The register leads because it is the
 * document that says what the issue contains and at which revision.
 *
 * The review is re-checked against the live design first: an issue assembled
 * from a stale review could contain a sheet the reviewer never approved.
 */
export async function exportIssueSetPdf(
  project: ArchitectProject,
  review: IssueSetReview,
  issuedAt: Date,
  /** D-12: the project's cross-sheet references and where they are placed. With none given, no callouts are drawn and no links made. */
  options: { references?: readonly SheetReference[]; placements?: readonly CalloutPlacement[] } = {},
) {
  assertIssueReviewCurrent(project, review);
  const set = authoredSheets(project),
    out = await PDFDocument.create(),
    kit = await textKit(out, { key: `register|${project.id}|${project.revision}|${review.designRevision}` });

  const issuing = { sheetIds: new Set(review.sheets.map((s) => s.sheetId)), sheetNumbers: new Set(review.sheets.map((s) => s.number)), designRevision: review.designRevision };
  const sheetPages = new Map<string, number>();
  const linkJobs: { fromSheetId: string; callout: Callout; paperHeight: number }[] = [];
  for (const entry of review.sheets) {
    const sheet = set.sheets.find((row) => row.id === entry.sheetId)!;
    // Render this sheet through the single-sheet path by making it the active
    // sheet on a copy. activeId and sheet must move together or
    // validateAuthoredSheets rightly refuses the inconsistent pair. The stored
    // design is never mutated.
    const single = structuredClone(project);
    single.sheet = structuredClone(sheet.layout);
    single.sheetSet = { ...structuredClone(set), activeId: sheet.id };
    // D-12: this sheet's placed callouts are drawn by the same single-sheet path; the ones to another sheet of this issue are linked below.
    const callouts = calloutsForSheet(project, entry.sheetId, options.references ?? [], options.placements ?? [], issuing, paperSize(single));
    const rendered = await PDFDocument.load(await exportDrawingPdf(single, { callouts }));
    const pages = await out.copyPages(rendered, rendered.getPageIndices());
    sheetPages.set(entry.sheetId, out.getPageCount());
    for (const page of pages) out.addPage(page);
    for (const callout of callouts)
      if (callout.toIssueId === null && callout.state !== "unavailable") linkJobs.push({ fromSheetId: entry.sheetId, callout, paperHeight: paperSize(single)[1] });
  }
  // A callout to the live sheet of another page in this PDF opens that page. One to a sheet that is not in this issue, or to an older issued
  // revision (whose pages are not in this PDF), is still printed with its number and revision but goes nowhere.
  for (const job of linkJobs) {
    const from = sheetPages.get(job.fromSheetId), to = sheetPages.get(job.callout.toSheetId);
    if (from === undefined || to === undefined) continue;
    addPageLink(out, out.getPage(from), out.getPage(to), calloutLinkBox(job.callout, job.paperHeight, 72 / 25.4), `Go to sheet ${job.callout.sheetNumber}`);
  }

  const register = issueRegister(review, issuedAt),
    /* The register page is A1 portrait regardless of the sheets it lists, so its own millimetre scale is
       fixed here rather than taken from any sheet's paper. */
    mm = 72 / 25.4,
    page = out.insertPage(0, [595.276, 841.89]),
    line = (value: string, y: number, size = 9) =>
      kit.draw(page, value, { x: 35, y, size, color: rgb(0.16, 0.19, 0.21) });
  line("DRAWING ISSUE REGISTER", 800, 14);
  line(register.project.slice(0, 90), 780, 11);
  line(`Purpose: ${register.purpose}`, 764);
  line(
    `Design revision ${register.designRevision} / model revision ${register.modelRevision} / issued ${register.issuedAt}`,
    750,
  );
  line(`${register.sheetCount} drawing sheet${register.sheetCount === 1 ? "" : "s"} in this issue`, 736);
  line("This issue requires design review. Print at 100%, without fit-to-page.", 722, 8);
  line("No.  Sheet      Size  Views  Scale printed  Name", 700, 8);
  register.sheets.forEach((row, index) => {
    const y = 686 - index * 13;
    if (y < 40) return;
    line(
      `${String(row.position).padStart(3, " ")}  ${row.number.slice(0, 9).padEnd(9, " ")}  ` +
        `${row.size.padEnd(4, " ")}  ${String(row.viewports).padStart(5, " ")}  ` +
        `${row.scaleLabel.padEnd(14, " ")}  ` + row.name.slice(0, 34),
      y,
      8,
    );
  });

  /* One bar per printed scale, under the table, each labelled with the ratio and the paper it belongs to
     (SC-02). A bar without its ratio beside it is a length nobody can use, and two sheets at the same ratio
     on different paper share a bar because the bar is the same length on both.
     The register page's own coordinates are points from its bottom-left, like every other line on it; only
     the bar's length is a millimetre measurement, so only that is converted. */
  const barsTop = Math.max(120, 674 - register.sheets.length * 13);
  register.scales.forEach((entry, index) => {
    const y = barsTop - index * 22,
      barPt = entry.barMm * mm,
      left = 35,
      mark = (x: number, height: number) =>
        page.drawLine({
          start: { x, y },
          end: { x, y: y - height },
          thickness: 0.75,
          color: rgb(0.16, 0.19, 0.21),
        });
    page.drawLine({
      start: { x: left, y },
      end: { x: left + barPt, y },
      thickness: 1,
      color: rgb(0.16, 0.19, 0.21),
    });
    mark(left, 4);
    mark(left + barPt / 2, 4);
    mark(left + barPt, 4);
    kit.draw(page, `${entry.label} — 0 to 5 m as drawn (${entry.sheets} sheet${entry.sheets === 1 ? "" : "s"})`, {
      x: left + barPt + 6,
      y: y + 2,
      size: 7,
      color: rgb(0.16, 0.19, 0.21),
    });
  });
  // Q-10: the declared checker and limitations travel with the issue. A name is typed, not verified, and the page says so.
  const signOffText = review.signOff
    ? `CHECKED BY: ${review.signOff.checker} (name typed by the issuer; not an authenticated identity). DECLARED LIMITATIONS: ${review.signOff.limitations}`
    : "NO PROFESSIONAL SIGN-OFF RECORDED FOR THIS ISSUE. No checker or limitations were declared.";
  // The note is wrapped by the kit, which measures each line in the fonts it will be drawn in, and written from y downwards one line at a time.
  kit.wrap(signOffText, 7, 525).forEach((signOffLine, index) => kit.draw(page, signOffLine, { x: 35, y: 34 - index * 9, size: 7, color: rgb(0.16, 0.19, 0.21) }));
  out.setTitle(`${register.project} / ${register.purpose}`);
  out.setSubject(
    `Drawing issue, design revision ${register.designRevision}. Requires design review.`,
  );
  out.setCreator("X-Ray architectural sketch");
  // C-13: the issued set names the table its sheets were plotted with, as a single sheet does, so a printed issue can be checked against what was declared.
  const declaredStyles = describePlotStyles(project.plotStyles);
  if (declaredStyles.length) out.setKeywords(declaredStyles);
  await kit.finish();
  return out.save();
}

export function saveDownload(data: string | Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(
      new Blob([typeof data === "string" ? data : new Uint8Array(data).buffer], { type }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
import { designQuantities } from "./geometry.ts";
export async function exportMaterialSnapshotPdf(p: ArchitectProject) {
  const doc = await PDFDocument.load(await exportDrawingPdf(p)),
    kit = await textKit(doc, { key: `snapshot|${p.id}|${p.revision}` }),
    rows = designQuantities(p).rows.filter((r) => r.areaM2 > 1e-9);
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));
  for (let start = 0; start < rows.length; start += 12) {
    const page = doc.addPage([595.276, 841.89]);
    kit.draw(page, "AUTHORED DESIGN / QUANTITY EVIDENCE", { x: 35, y: 805, size: 13 });
    kit.draw(page, `Model revision ${p.revision} / requires design review`, {
      x: 35,
      y: 785,
      size: 9,
    });
    for (let i = start; i < Math.min(start + 12, rows.length); i++) {
      const r = rows[i],
        y = 750 - (i - start) * 57;
      kit.draw(page, `${i + 1}. ${r.name.slice(0, 86)}`, { x: 35, y, size: 9 });
      kit.draw(
        page,
        `${r.areaM2.toFixed(6)} m2 net | material ${r.materialVolumeM3?.toFixed(6) ?? "unknown"} m3 | ${r.weightKg?.toFixed(3) ?? "unknown"} kg`,
        { x: 35, y: y - 13, size: 8 },
      );
      kit.draw(page, `Physical design key: ${r.id}`, { x: 35, y: y - 25, size: 6 });
      kit.draw(
        page,
        "Net solid geometry; hosted openings deducted, wall junction overlaps removed.",
        { x: 35, y: y - 37, size: 7 },
      );
    }
    kit.draw(
      page,
      "Design quantities only. Packing, hidden assembly members and compliance are not inferred.",
      { x: 35, y: 32, size: 8 },
    );
  }
  await kit.finish();
  return { bytes: await doc.save(), pageCount: doc.getPageCount() };
}
