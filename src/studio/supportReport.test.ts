// U-14, Z-08, Z-11: the support report and the ticket on this device. The report holds reproducible failure context and never a
// credential, a chat message, an assistant reply, or the name of the project, its site or its files; the ticket ties the report
// file (by SHA-256) to the build and to the recovery steps.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  PRIVATE_TEXT_REMOVED, SUPPORT_REPORT_EXCLUDES, WITHHELD_UNCHECKED, buildIdentityLabel, buildSupportReport, cleanText, collectPrivateTexts, privatePatterns, readBuildIdentity, recoveryGuidance,
  sealSupportReport, supportTicketFor, supportTicketId, type SupportSnapshot,
} from "./supportReport.ts";
import { SUPPORT_TICKETS_KEY, SUPPORT_TICKET_LIMIT, addSupportTicket, readSupportTickets, resolveSupportTicket, type SupportTicket } from "./supportTickets.ts";

const PROMPT = "Draw the rear extension for Mrs Example at 12 Sample Street. Keep the laundry window where it is.";
const REPLY = "I drew the rear extension along the boundary fence and kept the laundry window.";
const BEARER = "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzdXBwb3J0LXRlc3QifQ.c2lnbmF0dXJlLXN1cHBvcnQtdGVzdA";
const SK = "sk-live-SupportFixtureKey0123456789abcdef";
const BUILD = { releaseId: null, commit: "56f4f9842abc56f4f9842abc56f4f9842abc56f4", changedFiles: 0, changesSha256: null, development: true };
function snapshot(overrides: Partial<SupportSnapshot> = {}): SupportSnapshot {
  return {
    ticketId: "XR-20261029-A1B2C3", createdAt: "2026-10-29T10:00:00.000Z",
    build: BUILD,
    environment: { userAgent: "Mozilla/5.0 test", platform: "Win32", language: "en-AU", timeZone: "Australia/Brisbane", viewport: { width: 1280, height: 800 }, devicePixelRatio: 1, online: true },
    workspace: { projectId: "job-1", projectRevision: 7, pane: "sheets", sheet: 0, hydration: "ready", recoveryBlocked: false, documentReadiness: "ready",
      documents: [{ id: "doc-a", kind: "pdf", pageCount: 2, sha256: "a".repeat(64), name: "Example Street plans.pdf" }], photoCount: 1,
      errors: { "Persistence error": null, "Import error": null } },
    assistant: { provider: "minimax", connected: true, toolCount: 42, connectionError: null, permissionMode: "ask", execution: { maxRounds: 32 },
      chatError: `MiniMax rejected the request for "${PROMPT}" (HTTP 502) using ${BEARER} and ${SK}`, task: { id: "task-1", state: "blocked", nextAction: `Retry: ${PROMPT.split(".")[0]}.`, sequence: 12 } },
    sessionLog: [
      { id: 1, time: Date.parse("2026-10-29T09:58:00.000Z"), level: "info", source: "workspace", message: "Pane: sheets" },
      { id: 2, time: Date.parse("2026-10-29T09:59:00.000Z"), level: "error", source: "console", message: `upstream failure for prompt ${PROMPT} api_key=abcdef0123456789abcdef` },
      { id: 3, time: Date.parse("2026-10-29T09:59:30.000Z"), level: "warn", source: "console", message: `reply was: ${REPLY}` },
      { id: 4, time: Date.parse("2026-10-29T09:59:40.000Z"), level: "error", source: "window", message: "Unhandled promise rejection Opening Example Street plans.pdf failed" },
      { id: 5, time: Date.parse("2026-10-29T09:59:45.000Z"), level: "error", source: "window", message: "GET /files/example%20street%20plans.pdf 404; opening EXAMPLE STREET   PLANS failed" },
    ],
    privateTexts: [PROMPT, REPLY, "Mrs Example extension", "Example Street plans.pdf"],
    person: { whatHappened: `The assistant stopped with an error on Mrs Example extension. My token was ${SK}`, steps: "Opened the plan, asked for the extension, waited." },
    ...overrides,
  };
}

test("the report holds the build, the browser, the workspace state, the assistant's settings and failure, the session log in order, the person's account and recovery", () => {
  const report = buildSupportReport(snapshot());
  assert.equal(report.schema, "xray.support-report/v1");
  assert.deepEqual(report.ticket, { id: "XR-20261029-A1B2C3", createdAt: "2026-10-29T10:00:00.000Z" });
  assert.equal(report.build.commit, BUILD.commit);
  assert.equal(report.build.label, "Development server, built from commit 56f4f9842abc with no uncommitted changes");
  assert.deepEqual(report.environment.viewport, { width: 1280, height: 800 });
  assert.deepEqual([report.workspace.pane, report.workspace.sheet, report.workspace.savedWork, report.workspace.projectRevision], ["sheets", 1, "ready", 7]);
  assert.deepEqual(report.workspace.drawings, [{ id: "doc-a", kind: "pdf", pageCount: 2, sha256: "a".repeat(64) }], "drawings by kind, pages and hash, never by name");
  assert.deepEqual(report.sessionLog.map((e) => [e.time, e.level, e.source]), [["2026-10-29T09:58:00.000Z", "info", "workspace"], ["2026-10-29T09:59:00.000Z", "error", "console"],
    ["2026-10-29T09:59:30.000Z", "warn", "console"], ["2026-10-29T09:59:40.000Z", "error", "window"], ["2026-10-29T09:59:45.000Z", "error", "window"]]);
  assert.match(report.assistant.lastFailure ?? "", /HTTP 502/);
  assert.equal(report.person.steps, "Opened the plan, asked for the extension, waited.");
  assert.ok(report.recovery.length >= 2 && /assistant failed/i.test(report.recovery.join(" ")));
  assert.deepEqual(report.excluded, [...SUPPORT_REPORT_EXCLUDES]);
});

test("Z-08: no credential, chat message, assistant reply, project name or file name survives anywhere in the report, in any case, spacing or URL encoding", () => {
  const text = JSON.stringify(buildSupportReport(snapshot()));
  for (const secret of [BEARER.slice(7), SK, "abcdef0123456789abcdef"]) assert.ok(!text.includes(secret), "a credential leaked: " + secret.slice(0, 12));
  const lower = text.toLowerCase();
  for (const privateText of [PROMPT, "Draw the rear extension for Mrs Example at 12 Sample Street", "Keep the laundry window where it is", REPLY, "Example Street plans.pdf",
    "Mrs Example extension", "example%20street%20plans", "example street plans", "example street   plans"])
    assert.ok(!lower.includes(privateText.toLowerCase()), "private text leaked: " + privateText.slice(0, 30));
  assert.ok(text.includes("[redacted]") && text.includes(PRIVATE_TEXT_REMOVED));
  assert.ok(text.includes("upstream failure for prompt"), "the rest of the line stays readable");
  const report = buildSupportReport(snapshot());
  assert.equal(report.person.whatHappened, `The assistant stopped with an error on ${PRIVATE_TEXT_REMOVED}. My token was [redacted]`, "the person's own words are cleaned the same way");
});

test("when this project's chat history cannot be read, the lines that could quote a chat are withheld, not guessed at; the rest of the report stays", () => {
  const report = buildSupportReport(snapshot({ chatChecked: false, privateTexts: ["Example Street plans.pdf"] }));
  const text = JSON.stringify(report);
  for (const leaked of [PROMPT, "Draw the rear extension", REPLY]) assert.ok(!text.includes(leaked), "chat text leaked: " + leaked.slice(0, 20));
  assert.deepEqual(report.sessionLog.map((e) => e.message), ["Pane: sheets", WITHHELD_UNCHECKED, WITHHELD_UNCHECKED, WITHHELD_UNCHECKED, WITHHELD_UNCHECKED], "workspace lines stay, console and window lines are withheld");
  assert.equal(report.assistant.lastFailure, WITHHELD_UNCHECKED);
  assert.equal(report.assistant.task?.nextAction, WITHHELD_UNCHECKED);
  assert.equal(report.chatChecked, false);
  assert.equal(buildSupportReport(snapshot()).chatChecked, true);
});

test("a long chat: only the private pieces present are compiled, with exactly the result of compiling them all, in well under a second or two", () => {
  const words = "alpha beta gamma delta wall gate post rail sheet scale plan level roof door window fence panel sleeper footing".split(" ");
  const run = (n: number) => Array.from({ length: n }, (_, i) => words[(i * 7 + n) % words.length]).join(" ");
  const chat = (count: number) => Array.from({ length: count }, (_, i) => Array.from({ length: 8 }, (_, j) => `Sentence ${i} ${j} ${run(10 + j)}.`).join(" "));
  const log = (texts: string[]) => Array.from({ length: 200 }, (_, i) => `line ${i} ${run(30)} ${texts[(i * 13) % texts.length].slice(0, 120).toUpperCase()} Example%20Street`);
  const small = chat(60), smallLines = log(small);
  const filtered = privatePatterns([...small, "Example Street"], smallLines.join("\n")), all = privatePatterns([...small, "Example Street"]);
  const fast = smallLines.map((line) => cleanText(line, filtered));
  assert.deepEqual(fast, smallLines.map((line) => cleanText(line, all)), "the same text comes out");
  assert.ok(fast.every((line) => line.includes(PRIVATE_TEXT_REMOVED)) && !fast.join("").includes("Example%20Street"));
  assert.ok(filtered.length < all.length, `${filtered.length} patterns instead of ${all.length}`);
  const large = chat(400), largeLines = log(large), started = performance.now();
  const largePatterns = privatePatterns([...large, "Example Street"], largeLines.join("\n"));
  const cleaned = largeLines.map((line) => cleanText(line, largePatterns));
  const took = performance.now() - started;
  assert.ok(cleaned.every((line) => line.includes(PRIVATE_TEXT_REMOVED)));
  assert.ok(took < 2000, `400 messages of 8 sentences and 200 log lines cleaned in ${Math.round(took)} ms`);
});

test("a short private name is removed only as a whole word, so ordinary words around it stay readable", () => {
  const report = buildSupportReport(snapshot({ privateTexts: ["Shed"], sessionLog: [{ id: 1, time: 0, level: "info", source: "workspace", message: "Opened shed; sheds and Shedding stay; SHED goes" }] }));
  assert.equal(report.sessionLog[0].message, `Opened ${PRIVATE_TEXT_REMOVED}; sheds and Shedding stay; ${PRIVATE_TEXT_REMOVED} goes`);
});

test("a private text echoed inside JSON (after an escaped line break, or with escaped quotes) is still removed", () => {
  const said = 'Please check the "Quokka" plans before Friday.';
  const echoed = `upstream failure for prompt [{"text":"Project ID: job-1\\n${said.replaceAll('"', '\\"')}\\nShed\\tnotes"}]`;
  const report = buildSupportReport(snapshot({ privateTexts: [said, "Shed"], chatChecked: true,
    assistant: { ...snapshot().assistant, chatError: echoed } }));
  assert.equal(report.assistant.lastFailure, `upstream failure for prompt [{"text":"Project ID: job-1\\n${PRIVATE_TEXT_REMOVED}\\n${PRIVATE_TEXT_REMOVED}\\tnotes"}]`);
});

test("a private text that held a key is removed whole even where the key in it was already redacted (the chat's own failure line)", () => {
  const message = `Check the shed plans. My key is ${SK}`;
  const report = buildSupportReport(snapshot({ privateTexts: [message], assistant: { ...snapshot().assistant, chatError: `upstream failure for prompt ${message.replace(SK, "[redacted]")} (HTTP 502)` } }));
  assert.equal(report.assistant.lastFailure, `upstream failure for prompt ${PRIVATE_TEXT_REMOVED} (HTTP 502)`);
});

test("the private texts are gathered from the project, its site, files, photos and takeoff names, every project on this device and every chat thread", () => {
  const job = {
    name: "Quokka Ridge Residence", site: { address: "1 Synthetic Way", estimator: "Pat Estimator", notes: "Gate code is on the fridge." },
    documents: [{ name: "Quokka plans.pdf" }], photos: [{ name: "front.jpg", caption: "Front boundary" }],
    supportingDocumentRegister: { entries: [{ title: "Soil report", note: "From the neighbour" }] },
    takeoffItems: [{ name: "Rear fence" }], componentRegistry: [{ name: "Post type A", note: "Galvanised" }],
  };
  const archive = { threads: [{ error: null, entries: [{ text: "Hello there, draw it", projectName: "Quokka Ridge Residence" }],
    contents: [{ parts: [{ text: "model said this" }, { functionCall: {} }] }], workPacket: { objective: "Draw the rear fence please", snapshot: { projectName: "Old name" } } }] };
  const texts = collectPrivateTexts(job, ["Another Project", "Quokka Ridge Residence"], archive);
  for (const expected of ["Quokka Ridge Residence", "1 Synthetic Way", "Pat Estimator", "Gate code is on the fridge.", "Quokka plans.pdf", "front.jpg", "Front boundary", "Soil report",
    "From the neighbour", "Rear fence", "Post type A", "Galvanised", "Another Project", "Hello there, draw it", "model said this", "Draw the rear fence please", "Old name"])
    assert.ok(texts.includes(expected), "missing " + expected);
  assert.equal(new Set(texts).size, texts.length, "each text once");
  assert.deepEqual(collectPrivateTexts({ name: "Only" }, [], null), ["Only"], "a project with no files and no chat");
});

test("the recovery steps follow the state: a failed load, a failed save, a refused import, a failed measurement, the assistant", () => {
  const base = snapshot();
  const steps = (w: Partial<SupportSnapshot["workspace"]>, a: Partial<SupportSnapshot["assistant"]> = { chatError: null, connectionError: null }) =>
    recoveryGuidance({ workspace: { ...base.workspace, ...w }, assistant: { ...base.assistant, ...a } }).join(" | ");
  assert.match(steps({ recoveryBlocked: true }), /could not be opened safely\. Do not clear this site's data\. Open Project > Backups/);
  assert.match(steps({ errors: { "Persistence error": "Storage full" } }), /The last save did not complete/);
  assert.match(steps({ documentReadiness: "missing" }), /Referenced files/);
  assert.match(steps({ errors: { "Import error": "Not a PDF" } }), /A drawing could not be opened\. Check the file opens in another viewer, then open it again with Open drawing/);
  assert.match(steps({ errors: { "Calibration error": "Scale not locked" } }), /Takeoff > Measure/);
  assert.doesNotMatch(steps({}), /assistant failed|could not be opened|last save|A drawing could not/);
  assert.match(steps({}), /save a project backup/, "a backup first is always advised");
});

test("the build: what this copy exposes today (the release build id, development or not) and the source commit and changes once the build wrapper records them", () => {
  assert.deepEqual(readBuildIdentity({ DEV: true }), { releaseId: null, commit: null, changedFiles: null, changesSha256: null, development: true });
  assert.deepEqual(readBuildIdentity({ DEV: false, VITE_XRAY_BUILD_ID: "7ffa125d3ef5" }), { releaseId: "7ffa125d3ef5", commit: null, changedFiles: null, changesSha256: null, development: false });
  const sha = "c".repeat(64), commit = "7ffa125d3ef542b6fa724e1fe6419f0ed91a7561";
  assert.deepEqual(readBuildIdentity({ DEV: true, VITE_XRAY_SOURCE_COMMIT: commit, VITE_XRAY_SOURCE_CHANGED_FILES: "3", VITE_XRAY_SOURCE_DIFF_SHA256: sha }),
    { releaseId: null, commit, changedFiles: 3, changesSha256: sha, development: true });
  assert.deepEqual(readBuildIdentity({ DEV: false, VITE_XRAY_BUILD_ID: "not hex", VITE_XRAY_SOURCE_COMMIT: "abc", VITE_XRAY_SOURCE_CHANGED_FILES: "x" }),
    { releaseId: null, commit: null, changedFiles: null, changesSha256: null, development: false }, "malformed values are not believed");
  assert.equal(buildIdentityLabel({ releaseId: "7ffa125d3ef5", commit: null, changedFiles: null, changesSha256: null, development: false }), "Build 7ffa125d3ef5");
  assert.equal(buildIdentityLabel({ releaseId: null, commit, changedFiles: 3, changesSha256: sha, development: false }),
    "Built from commit 7ffa125d3ef5 plus uncommitted changes in 3 files (changes SHA-256 cccccccccccc)");
  assert.equal(buildIdentityLabel({ releaseId: "7ffa125d3ef5", commit, changedFiles: 0, changesSha256: null, development: false }), "Built from commit 7ffa125d3ef5 with no uncommitted changes; build 7ffa125d3ef5");
  assert.equal(buildIdentityLabel({ releaseId: null, commit: null, changedFiles: null, changesSha256: null, development: true }), "Development server; the source commit was not recorded");
  assert.equal(buildIdentityLabel({ releaseId: null, commit: null, changedFiles: null, changesSha256: null, development: false }), "Build not identified");
  assert.match(supportTicketId(new Date("2026-10-29T23:59:00Z"), new Uint8Array([0xa1, 0xb2, 0x0c, 0xff])), /^XR-20261029-A1B20C$/);
});

test("Diagnostics identifies a locally built copy by its source and keeps the packaged reference separate", async () => {
  const drawer = readFileSync(new URL("./WorkspaceDiagnostics.tsx", import.meta.url), "utf8");
  assert.ok(drawer.includes("diagnosticBuild(readBuildIdentity(import.meta.env))"), "Diagnostics must use the same build identity as the support report");
  assert.ok(drawer.includes("data-xray-build={build.id}") && drawer.includes("{build.label}</span>"));
  assert.ok(drawer.includes("<dt>This copy</dt>") && drawer.includes("<dd>{build.detail}</dd>"));
  assert.ok(drawer.includes("Latest verified desktop package") && drawer.includes("{VERIFIED_BUILD_ID}"));
  const { diagnosticBuild } = await import("./diagnosticBuild.ts");
  const env = { VITE_XRAY_SOURCE_COMMIT: "0123456789abcdef0123456789abcdef01234567", VITE_XRAY_SOURCE_CHANGED_FILES: "0" };
  const clean = diagnosticBuild(readBuildIdentity(env));
  assert.equal(clean.id, "0123456789ab");
  assert.equal(clean.label, "Commit 0123456789ab");
  assert.equal(clean.detail, "Built from commit 0123456789ab with no uncommitted changes");
  const dirty = diagnosticBuild(readBuildIdentity({ ...env, VITE_XRAY_SOURCE_CHANGED_FILES: "2", VITE_XRAY_SOURCE_DIFF_SHA256: "f".repeat(64) }));
  assert.match(dirty.label, /0123456789ab \+ edits/);
  assert.match(dirty.detail, /uncommitted changes in 2 files .*ffffffffffff/);
  const release = diagnosticBuild(readBuildIdentity({ ...env, VITE_XRAY_BUILD_ID: "a123456789ab" }));
  assert.equal(release.id, "a123456789ab");
  assert.equal(release.label, "Build a123456789ab");
  assert.match(release.detail, /commit 0123456789ab .*build a123456789ab/);
  const dev = diagnosticBuild(readBuildIdentity({ ...env, DEV: true }));
  assert.equal(dev.id, "development");
  assert.equal(dev.label, "Development");
  assert.match(dev.detail, /Development server, built from commit 0123456789ab/);
  const malformed = diagnosticBuild(readBuildIdentity({ VITE_XRAY_SOURCE_COMMIT: "bad", VITE_XRAY_BUILD_ID: "old" }));
  assert.equal(malformed.id, "unknown");
  assert.equal(malformed.label, "Build not identified");
});

test("the sealed report: the downloaded file's name, its exact bytes and their SHA-256, and the ticket that names them with the build and recovery", async () => {
  const report = buildSupportReport(snapshot());
  const sealed = await sealSupportReport(report);
  assert.equal(sealed.fileName, "xray-support-XR-20261029-A1B2C3.json");
  assert.equal(sealed.sha256, createHash("sha256").update(sealed.text, "utf8").digest("hex"));
  assert.equal(sealed.bytes, Buffer.byteLength(sealed.text, "utf8"));
  assert.deepEqual(JSON.parse(sealed.text), report);
  const ticket = supportTicketFor(report, sealed);
  assert.deepEqual([ticket.id, ticket.reportFile, ticket.reportSha256, ticket.reportBytes, ticket.status], [report.ticket.id, sealed.fileName, sealed.sha256, sealed.bytes, "open"]);
  assert.deepEqual(ticket.build, report.build);
  assert.deepEqual(ticket.recovery, report.recovery);
  assert.deepEqual(ticket.failures, ["Assistant"]);
  assert.equal(ticket.summary, report.person.whatHappened.slice(0, 300));
  const storage = memory();
  assert.equal(addSupportTicket(storage, ticket).ok, true, "the ticket made from a real report passes the stored schema");
});

const memory = (initial: Record<string, string> = {}, refuse = false) => {
  const map = new Map(Object.entries(initial));
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { if (refuse) throw new DOMException("full", "QuotaExceededError"); map.set(k, v); } };
};
const ticket = (n: number): SupportTicket => ({ id: `XR-20261029-${n.toString(16).toUpperCase().padStart(6, "0")}`, createdAt: "2026-10-29T10:00:00.000Z",
  build: { ...BUILD, label: "Development server, built from commit 56f4f9842abc with no uncommitted changes" }, reportFile: `xray-support-XR-20261029-${n.toString(16).toUpperCase().padStart(6, "0")}.json`,
  reportSha256: "b".repeat(64), reportBytes: 1234, summary: "The assistant stopped", failures: ["Assistant"], recovery: ["Save a backup"], status: "open" });

test("Z-11: a ticket keeps the report's file, size and SHA-256, the build and the recovery steps; newest first; marked resolved; kept to the limit", () => {
  const storage = memory();
  assert.deepEqual(readSupportTickets(storage), { readable: true, tickets: [] });
  for (let n = 1; n <= SUPPORT_TICKET_LIMIT + 2; n++) assert.equal(addSupportTicket(storage, ticket(n)).ok, true);
  const list = readSupportTickets(storage);
  assert.ok(list.readable && list.tickets.length === SUPPORT_TICKET_LIMIT && list.tickets[0].id === ticket(SUPPORT_TICKET_LIMIT + 2).id);
  assert.equal(resolveSupportTicket(storage, ticket(52).id, "2026-10-30T09:00:00.000Z").ok, true);
  const after = readSupportTickets(storage);
  assert.ok(after.readable && after.tickets[0].status === "resolved" && after.tickets[0].resolvedAt === "2026-10-30T09:00:00.000Z");
  assert.equal(resolveSupportTicket(storage, "XR-20991231-FFFFFF", "2026-10-30T09:00:00.000Z").ok, false);
});

test("a ticket list that cannot be read is left as it is and adding is refused in words; a full store changes nothing", () => {
  const hostile = memory({ [SUPPORT_TICKETS_KEY]: "{not json" });
  assert.equal(readSupportTickets(hostile).readable, false);
  const refused = addSupportTicket(hostile, ticket(1));
  assert.equal(refused.ok, false);
  assert.match(!refused.ok ? refused.reason : "", /could not be read; it was left as it is/);
  assert.equal(hostile.map.get(SUPPORT_TICKETS_KEY), "{not json");
  const wrongShape = memory({ [SUPPORT_TICKETS_KEY]: JSON.stringify({ schema: "xray.support-tickets/v1", tickets: [{ id: "x" }] }) });
  assert.equal(readSupportTickets(wrongShape).readable, false);
  const full = memory({}, true);
  const result = addSupportTicket(full, ticket(1));
  assert.equal(result.ok, false);
  assert.equal(full.map.size, 0);
  assert.throws(() => addSupportTicket(memory(), { ...ticket(1), reportSha256: "not a hash" }));
});

// Q-12's contract for a store that holds a record, applied to the ticket list (its standing suite, persistence/adversarialStores.test.ts, is
// held by another chat): loading never throws and never changes what is stored; unreadable bytes are never overwritten; a failed write
// leaves the stored bytes as they were; the list is read fresh on every write, so two windows adding tickets keep both.
test("Q-12 contract on the ticket list: hostile stored bytes are read as unreadable, never thrown on, never rewritten, and every write is refused over them", () => {
  const valid = JSON.stringify({ schema: "xray.support-tickets/v1", tickets: [ticket(1)] });
  const hostile: Array<[string, string]> = [
    ["empty", ""], ["null", "null"], ["array", "[]"], ["object", "{}"], ["truncated", valid.slice(0, valid.length - 7)], ["byte order mark", "﻿" + valid],
    ["another schema", valid.replace("xray.support-tickets/v1", "xray.support-tickets/v2")], ["extra field", valid.replace('"status":"open"', '"status":"open","note":"x"')],
    ["prototype key", valid.replace('{"schema"', '{"__proto__":{"polluted":true},"schema"')], ["bad hash", valid.replace("b".repeat(64), "B".repeat(64))],
    ["too many", JSON.stringify({ schema: "xray.support-tickets/v1", tickets: Array.from({ length: SUPPORT_TICKET_LIMIT + 1 }, (_, i) => ticket(i + 1)) })],
    ["large", "x".repeat(3_000_000)], ["number", "42"], ["nested escape", '{"schema":"xray.support-tickets/v1","tickets":[{"id":"XR-20261029-00000\\u0031"}]}'],
  ];
  for (const [label, bytes] of hostile) {
    const store = memory({ [SUPPORT_TICKETS_KEY]: bytes });
    let read: ReturnType<typeof readSupportTickets> | undefined;
    assert.doesNotThrow(() => { read = readSupportTickets(store); }, label);
    assert.equal(read?.readable, false, label + " reads as unreadable");
    assert.equal(addSupportTicket(store, ticket(2)).ok, false, label + ": adding is refused");
    assert.equal(resolveSupportTicket(store, ticket(1).id, "2026-10-30T09:00:00.000Z").ok, false, label + ": resolving is refused");
    assert.equal(store.map.get(SUPPORT_TICKETS_KEY), bytes, label + ": the stored bytes are unchanged");
    assert.equal(store.map.size, 1, label + ": nothing else was written");
  }
  assert.equal(({} as Record<string, unknown>).polluted, undefined, "no prototype was polluted");
  const throwing = { getItem: () => { throw new DOMException("denied", "SecurityError"); }, setItem: () => { throw new Error("must not write"); } };
  assert.equal(readSupportTickets(throwing).readable, false, "a store that throws on read is unreadable, not a crash");
  assert.equal(addSupportTicket(throwing, ticket(1)).ok, false);
  assert.deepEqual(readSupportTickets(null), { readable: true, tickets: [] }, "no storage at all reads as an empty list");
  const store = memory({ [SUPPORT_TICKETS_KEY]: valid });
  let fail = true;
  const failing = { getItem: store.getItem, setItem: (k: string, v: string) => { if (fail) throw new DOMException("full", "QuotaExceededError"); store.setItem(k, v); } };
  assert.equal(addSupportTicket(failing, ticket(2)).ok, false);
  assert.equal(store.map.get(SUPPORT_TICKETS_KEY), valid, "a refused write leaves the stored bytes as they were");
  fail = false;
  const windowA = { getItem: store.getItem, setItem: store.setItem }, windowB = { getItem: store.getItem, setItem: store.setItem };
  assert.equal(addSupportTicket(windowA, ticket(3)).ok, true);
  assert.equal(addSupportTicket(windowB, ticket(4)).ok, true);
  const both = readSupportTickets(store);
  assert.ok(both.readable && both.tickets.map((t) => t.id).join() === [ticket(4).id, ticket(3).id, ticket(1).id].join(), "two windows adding keep every ticket");
});

test("the Diagnostics strip offers one Report a problem control; the panel builds the report from the stores with every private text named, downloads it and records the ticket", () => {
  const drawer = readFileSync(new URL("./WorkspaceDiagnostics.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("./SupportReportPanel.tsx", import.meta.url), "utf8");
  assert.match(drawer, /const TABS = \["Logs", "Console", "Errors", "Status", "Report a problem"\] as const;/);
  assert.match(drawer, /<SupportReportPanel entries=\{entries\} \/>/);
  assert.match(drawer, /\{!expanded && <button[^>]*className="workspace-report-problem"/, "the collapsed strip shows the same control, which opens the form");
  assert.match(panel, /buildSupportReport\(/);
  assert.match(panel, /collectPrivateTexts\(state\.job, readRegistry\(localStorage\)\.entries\.map\(\(entry\) => entry\.name\), archive\)/);
  assert.match(panel, /readChatArchive\(state\.job\.id\)/);
  assert.match(panel, /readBuildIdentity\(import\.meta\.env\)/);
  assert.match(panel, /sealSupportReport\(/);
  assert.match(panel, /addSupportTicket\(localStorage, /);
});
