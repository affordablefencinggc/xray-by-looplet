import { PDFDocument, degrees, rgb } from "pdf-lib";
import type { IssueRecord } from "./issueHistory.ts";
import { issuedDrawing } from "./issuedDrawing.ts";
import { exportDrawingPdf } from "./sheets.ts";
import { fitTextMeasured } from "./titleBlock.ts";
import { textKit } from "./pdfFonts.ts";
import type { Callout } from "./sheetCallouts.ts";

export const ISSUE_SUPERSEDED_WATERMARK_OPACITY = 0.16;

/** Recreates a saved issue; never represents these bytes as the original issued file. */
export async function exportIssuedDrawingPdf(issue: IssueRecord, sheetId: string, options: { callouts?: Callout[] } = {}) {
  const model = issuedDrawing(issue, sheetId);
  const sheet = issue.sheets.find(sheet => sheet.sheetId === sheetId)!;
  const document = await PDFDocument.load(await exportDrawingPdf(model, { callouts: options.callouts }));
  const page = document.getPage(0), kit = await textKit(document, { bold: true, key: `issued|${issue.id}|${sheetId}` });
  const superseded = sheet.status === "superseded", mm = 72 / 25.4;
  const status = superseded ? "SUPERSEDED" : "HISTORICAL ISSUE";
  const date = issue.issuedAt.slice(0, 10);
  // The revision and the sign-off were typed by a person: every string below passes through the kit's printable (pdfText.ts), as on the drawing itself, because it may hold a character no font here has.
  const fit = (value: string, size: number, available = page.getWidth() - 24 * mm) => fitTextMeasured(kit.printable(value), size, available, (text, textSize) => kit.width(text, textSize)).text;
  kit.draw(page, fit(`${status} | Rev ${issue.designRevision} | issued ${date} | Recreated from saved issue`, 8), { x: 12 * mm, y: page.getHeight() - 6 * mm, size: 8, color: superseded ? rgb(.65, .12, .12) : rgb(.2, .25, .3) });
  if (superseded) {
    const size = page.getWidth() / 13;
    const width = kit.font.widthOfTextAtSize("SUPERSEDED", size);
    page.drawText("SUPERSEDED", { x: (page.getWidth() - width * Math.cos(Math.PI / 7.2)) / 2, y: page.getHeight() / 2 - width * Math.sin(Math.PI / 7.2) / 2, size, font: kit.font, rotate: degrees(25), color: rgb(.75, .12, .12), opacity: ISSUE_SUPERSEDED_WATERMARK_OPACITY });
    kit.draw(page, fit(`Superseded by Rev ${sheet.supersededByRevision ?? "unknown"} on ${sheet.supersededAt?.slice(0, 10) ?? "date not recorded"}`, 7), { x: 12 * mm, y: 4 * mm, size: 7, color: rgb(.65, .12, .12) });
  }
  const signOff = issue.signOff
    ? `Checked by ${issue.signOff.checker} (typed, not verified) | Limits: ${issue.signOff.limitations}`
    : "No professional sign-off recorded for this issue";
  // The sign-off sits inside the sheet frame (its bottom edge is 8 mm up), left of the scale bar and the north arrow, so the frame line does not run through it.
  kit.draw(page, fit(signOff, 6.5, page.getWidth() - 135 * mm), { x: 12 * mm, y: 10 * mm, size: 6.5, color: rgb(.2, .25, .3) });
  document.setTitle(`${model.name} / ${sheet.number} / Rev ${issue.designRevision} / ${status}`);
  document.setSubject(`Recreated from saved issue ${issue.id}; issued ${issue.issuedAt}; sheet ${sheet.sheetId}; layout SHA-256 ${sheet.layoutHash}. ${status}. Design review required.`);
  const safe = (value: string) => value.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80);
  await kit.finish();
  return { bytes: await document.save(), filename: `xray-${safe(sheet.number)}-rev-${safe(issue.designRevision)}-${safe(date)}-${superseded ? "superseded" : "issued"}.pdf` };
}
