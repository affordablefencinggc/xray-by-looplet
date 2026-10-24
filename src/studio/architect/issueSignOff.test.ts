import test from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { demonstration, validateProject } from "./model.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { normaliseSignOff, reviewIssueSet } from "./issueSet.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { exportIssueSetPdf } from "./sheets.ts";
import { exportIssuedDrawingPdf } from "./issuedDrawingPdf.ts";

// Q-10: the checker and the declared limitations are frozen with the issue and printed on its outputs; a name alone or limits alone is refused.
const text = (bytes: Uint8Array) => {
  const raw = Buffer.from(bytes).toString("latin1"), out: string[] = [];
  for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    let c: string; try { c = inflateSync(Buffer.from(m[1], "latin1")).toString("latin1"); } catch { continue; }
    for (const t of c.matchAll(/<([0-9A-Fa-f]+)>\s*Tj|\(((?:\.|[^\)])*)\)\s*Tj/g)) out.push(t[1] ? Buffer.from(t[1], "hex").toString("latin1") : (t[2] ?? ""));
  }
  return out.join("\n");
};
const project = () => validateProject(demonstration("job-q10"));
const ids = (p: ReturnType<typeof project>) => authoredSheets(p).sheets.map(s => s.id);

test("a sign-off needs both a name and limitations, both blank means none, and whitespace is tidied", () => {
  assert.equal(normaliseSignOff("", "  "), null);
  assert.deepEqual(normaliseSignOff("  A.  Checker ", " Geometry   only "), { checker: "A. Checker", limitations: "Geometry only" });
  assert.throws(() => normaliseSignOff("A. Checker", ""), /State what this check does not cover/);
  assert.throws(() => normaliseSignOff("", "Geometry only"), /Name who checked this issue/);
  assert.throws(() => normaliseSignOff("x".repeat(121), "y"), /within 120 characters/);
  assert.throws(() => normaliseSignOff("x", "y".repeat(501)), /within 500 characters/);
});

test("the review carries the sign-off and the recorded issue freezes it with the time of issue; no sign-off leaves no key", () => {
  const p = project();
  const signed = reviewIssueSet(p, ids(p), "For tender", { signOff: { checker: "A. Checker", limitations: "Geometry only; not structural" } });
  assert.deepEqual(signed.signOff, { checker: "A. Checker", limitations: "Geometry only; not structural" });
  const issued = recordDrawingIssue(p, signed, new Date("2026-10-24T01:00:00Z"));
  assert.deepEqual(issued.issues![0].signOff, { checker: "A. Checker", limitations: "Geometry only; not structural", signedAt: "2026-10-24T01:00:00.000Z" });
  assert.doesNotThrow(() => validateProject(JSON.parse(JSON.stringify(issued))), "the record survives validation and a round trip");
  const unsigned = recordDrawingIssue(p, reviewIssueSet(p, ids(p), "For tender"), new Date("2026-10-24T01:00:00Z"));
  assert.equal("signOff" in unsigned.issues![0], false);
});

test("the issue register page and the recreated issued sheet both print the checker, the limitations and that the name is not verified", async () => {
  const p = project();
  const review = reviewIssueSet(p, ids(p), "For tender", { signOff: { checker: "A. Checker", limitations: "Geometry only; not structural" } });
  const register = text(await exportIssueSetPdf(p, review, new Date("2026-10-24T01:00:00Z")));
  assert.match(register, /CHECKED BY: A\. Checker \(name typed by the issuer; not an authenticated identity\)\. DECLARED LIMITATIONS: Geometry only; not structural/);
  const issued = recordDrawingIssue(p, review, new Date("2026-10-24T01:00:00Z"));
  const sheet = await exportIssuedDrawingPdf(issued.issues![0], issued.issues![0].sheets[0].sheetId);
  assert.match(text(sheet.bytes), /Checked by A\. Checker \(typed, not verified\) \| Limits: Geometry only; not structural/);
});

test("an issue without a sign-off says so on both outputs instead of staying silent", async () => {
  const p = project();
  const review = reviewIssueSet(p, ids(p), "For tender");
  assert.match(text(await exportIssueSetPdf(p, review, new Date("2026-10-24T01:00:00Z"))), /NO PROFESSIONAL SIGN-OFF RECORDED FOR THIS ISSUE\. No checker or limitations were declared\./);
  const issued = recordDrawingIssue(p, review, new Date("2026-10-24T01:00:00Z"));
  assert.match(text((await exportIssuedDrawingPdf(issued.issues![0], issued.issues![0].sheets[0].sheetId)).bytes), /No professional sign-off recorded for this issue/);
});
