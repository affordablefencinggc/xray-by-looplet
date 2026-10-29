import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionForm,
  createEmptyConstructionSyncPush,
  createEmptyConstructionSyncServer,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";
import { createHash } from "node:crypto";
import { createEmptyConstructionDsrReport, createEmptyConstructionPunchTask, createEmptyConstructionRfi } from "./constructionForm.ts";
import { FIELD_DEVICE_LOCAL_KEYS, FIELD_SECTIONS } from "./fieldSections.ts";
import { FIELD_COPY_MAX_BYTES, bringBackFieldCopy, fieldExchangeSentence, fieldSectionDifferences, fieldSectionText, openFieldCopy, parseFieldCopyFile, resolveFieldConflict, saveFieldCopy } from "./fieldCopies.ts";

const h = (c: string) => c.repeat(64);
const server = (over = {}) => ({ ...createEmptyConstructionSyncServer(), recordId: "R1", version: "3", sha256: h("a"), ...over });
const push = (over = {}) => ({ ...createEmptyConstructionSyncPush(), device: "Tablet-1", recordId: "R1", baseVersion: "3", sha256: h("c"), editedAt: "2026-10-20T09:00:00+10:00", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), syncServer: [server(), server({ recordId: "R2", version: "1", sha256: h("b") })], syncPushes: [push()], ...over });
const outcome = (result: ReturnType<typeof calculateConstructionForm>, device: string, record: string) => result.syncConflicts!.outcomes.find((entry) => entry.device === device && entry.recordId === record)!.outcome;

test("a push from the current version applies cleanly and needs no one", () => {
  const result = calculateConstructionForm(form());
  assert.equal(outcome(result, "Tablet-1", "R1"), "fast-forward");
  assert.equal(result.syncConflicts!.needsResolution, 0);
  assert.deepEqual(result.syncConflicts!.issues, []);
  assert.equal(result.rfiRegister, null);
});

test("two devices changing a record from the current version differently disagree and neither is applied", () => {
  const result = calculateConstructionForm(form({ syncPushes: [push(), push({ device: "Tablet-2", sha256: h("d") })] }));
  assert.equal(outcome(result, "Tablet-1", "R1"), "disagrees-with-another-device");
  assert.equal(outcome(result, "Tablet-2", "R1"), "disagrees-with-another-device");
  assert.equal(result.syncConflicts!.needsResolution, 2);
  assert.deepEqual(result.syncConflicts!.issues, [{ kind: "devices-disagree", recordId: "R1", devices: ["Tablet-1", "Tablet-2"] }]);
});

test("an edit from an old version is a conflict when it differs and stale with nothing lost when it matches the server", () => {
  const result = calculateConstructionForm(form({ syncPushes: [push({ baseVersion: "2" }), push({ device: "Tablet-2", recordId: "R2", baseVersion: "0", sha256: h("e") }), push({ device: "Tablet-3", recordId: "R2", baseVersion: "0", sha256: h("b") })] }));
  assert.equal(outcome(result, "Tablet-1", "R1"), "conflict");
  assert.equal(outcome(result, "Tablet-2", "R2"), "conflict");
  assert.equal(outcome(result, "Tablet-3", "R2"), "stale-nothing-lost");
  assert.equal(result.syncConflicts!.needsResolution, 2);
});

test("a push for an unknown record, from a version the server does not have, or sent twice is rejected or flagged", () => {
  const result = calculateConstructionForm(form({ syncPushes: [push({ recordId: "R9" }), push({ device: "Tablet-2", baseVersion: "9" }), push({ device: "Tablet-3" }), push({ device: "Tablet-3" })] }));
  assert.equal(outcome(result, "Tablet-1", "R9"), "rejected-unknown-record");
  assert.equal(outcome(result, "Tablet-2", "R1"), "rejected-base-ahead-of-server");
  const kinds: string[] = result.syncConflicts!.issues.map((issue) => issue.kind);
  for (const kind of ["push-for-unknown-record", "base-version-ahead-of-server", "device-pushed-record-twice"]) assert.ok(kinds.includes(kind), kind);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ syncPushes: [] }, /Synchronisation: enter at least one push from a device/],
    [{ syncServer: [server({ recordId: " " })] }, /Server record 1 id: enter the identifier/],
    [{ syncServer: [server({ version: "" })] }, /Server record 1 version: enter the revision number/],
    [{ syncServer: [server({ version: "1.5" })] }, /Server record 1 version: enter a whole number, 0 or more/],
    [{ syncServer: [server({ sha256: "xyz" })] }, /Server record 1 fingerprint: enter the 64-character lowercase hex SHA-256/],
    [{ syncPushes: [push({ device: "" })] }, /Push 1 device: enter the identifier/],
    [{ syncPushes: [push({ baseVersion: "-1" })] }, /Push 1 base version: enter a whole number, 0 or more/],
    [{ syncPushes: [push({ sha256: "" })] }, /Push 1 fingerprint: enter the 64-character lowercase hex SHA-256/],
    [{ syncPushes: [push({ editedAt: "yesterday" })] }, /Push 1 edit time: enter a real date and time with its time zone/],
    [{ syncPushes: [push({ editedAt: "" })] }, /Push 1 edit time: enter the date and time with its time zone/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped and an older saved draft without sync fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), syncServer: [createEmptyConstructionSyncServer()], syncPushes: [createEmptyConstructionSyncPush()] };
  assert.equal(calculateConstructionForm(blank).syncConflicts, null);
  const { syncServer, syncPushes, ...older } = createEmptyConstructionForm();
  void syncServer; void syncPushes;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.syncServer, parsed.syncPushes], [[], []]);
});

test("each synchronisation issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-server-record", recordId: "R1" }), "Server record R1 is listed more than once. Only the first entry is used.");
  assert.equal(constructionIssueSentence({ kind: "push-for-unknown-record", device: "Tablet-1", recordId: "R9" }), "Tablet-1 pushed record R9, which is not on the server. It is rejected.");
  assert.equal(constructionIssueSentence({ kind: "device-pushed-record-twice", device: "Tablet-3", recordId: "R1" }), "Tablet-3 pushed record R1 more than once. Only the first push is checked.");
  assert.equal(constructionIssueSentence({ kind: "base-version-ahead-of-server", device: "Tablet-2", recordId: "R1", baseVersion: 9, serverVersion: 3 }), "Tablet-2 edited record R1 from version 9, but the server is only at version 3. It is rejected.");
  assert.equal(constructionIssueSentence({ kind: "stale-base-same-content", device: "Tablet-3", recordId: "R2" }), "Tablet-3 pushed record R2 from an old version, but its content already matches the server. Nothing is lost.");
  assert.equal(constructionIssueSentence({ kind: "conflict-stale-base-different-content", device: "Tablet-2", recordId: "R2", baseVersion: 0, serverVersion: 1 }), "Tablet-2 edited record R2 from version 0, but the server has moved on to version 1 with different content. Both versions are kept for a person to resolve.");
  assert.equal(constructionIssueSentence({ kind: "devices-disagree", recordId: "R1", devices: ["Tablet-1", "Tablet-2"] }), "Tablet-1 and Tablet-2 each changed record R1 from the current version, with different content. Neither is applied; a person must choose.");
});

// F-14: a field copy of the worksheet travels to another device as a file and comes back; each section is compared three ways.
const PROJECT = { projectId: "project-1", projectName: "Synthetic job" };
const office = (): ConstructionForm => ({
  ...createEmptyConstructionForm(), fieldDeviceName: "Office laptop",
  rfis: [{ ...createEmptyConstructionRfi(), rfiId: "RFI-1", subject: "Slab edge" }],
  punchTasks: [{ ...createEmptyConstructionPunchTask(), taskId: "T1", title: "Patch wall", assignee: "Lee" }],
});
// Only the field-copy state: the other sections' own checks are not what these tests are about.
const fieldStateOnly = (form: ConstructionForm): ConstructionForm => ({ ...createEmptyConstructionForm(), fieldCopyOf: form.fieldCopyOf, fieldKept: form.fieldKept, fieldExchanges: form.fieldExchanges });
const at = (minute: number) => `2026-10-29T08:${String(minute).padStart(2, "0")}:00+10:00`;
async function roundTrip() {
  const saved = await saveFieldCopy(office(), { ...PROJECT, now: at(0) });
  const tablet: ConstructionForm = { ...createEmptyConstructionForm(), fieldDeviceName: "Site tablet", offlineDeviceCheckedAt: at(1), rfis: [{ ...createEmptyConstructionRfi(), rfiId: "RFI-9", subject: "Tablet note" }] };
  const opened = await openFieldCopy(tablet, parseFieldCopyFile(saved.text, "project-1"), { now: at(2) });
  const fieldEdited: ConstructionForm = {
    ...opened.form,
    punchTasks: [{ ...opened.form.punchTasks[0]!, assignee: "Sam" }],
    dsrReports: [{ ...createEmptyConstructionDsrReport(), reportId: "R1", siteId: "S1", reportDate: "2026-10-29" }],
  };
  const returned = await saveFieldCopy(fieldEdited, { ...PROJECT, now: at(3) });
  const officeEdited: ConstructionForm = {
    ...saved.form,
    rfis: [{ ...saved.form.rfis[0]!, status: "answered" }],
    punchTasks: [{ ...saved.form.punchTasks[0]!, assignee: "Lee (office)" }],
  };
  const back = await bringBackFieldCopy(officeEdited, parseFieldCopyFile(returned.text, "project-1"), { now: at(4) });
  return { saved, opened, fieldEdited, returned, officeEdited, back };
}

test("F-14: every worksheet field either travels in one section or stays on this device", () => {
  const carried = FIELD_SECTIONS.flatMap((section) => [...section.keys]);
  assert.equal(new Set(carried).size, carried.length, "no field is in two sections");
  for (const key of Object.keys(constructionFormSchema.shape)) {
    assert.notEqual((carried as readonly string[]).includes(key), (FIELD_DEVICE_LOCAL_KEYS as readonly string[]).includes(key), key);
  }
});

test("F-14: a field copy carries every section with its SHA-256, and another project's or a broken file is refused", async () => {
  const saved = await saveFieldCopy(office(), { ...PROJECT, now: at(0) });
  assert.equal(saved.file.kind, "field-copy");
  assert.equal(saved.file.takenBy, "Office laptop");
  assert.equal(saved.file.base.length, FIELD_SECTIONS.length);
  const punch = saved.file.base.find((entry) => entry.sectionId === "punch-list")!;
  assert.equal(punch.sha256, createHash("sha256").update(fieldSectionText(office(), "punch-list"), "utf8").digest("hex"));
  assert.equal(saved.form.fieldExchanges.at(-1)!.kind, "saved-copy");
  assert.deepEqual(parseFieldCopyFile(saved.text, "project-1"), saved.file);
  assert.throws(() => parseFieldCopyFile(saved.text, "project-2"), /belongs to another project \(Synthetic job\)/);
  assert.throws(() => parseFieldCopyFile("{", "project-1"), /not a worksheet field copy/);
  assert.throws(() => parseFieldCopyFile(JSON.stringify({ ...saved.file, sections: { ...saved.file.sections, "punch-list": { punchTasks: "x" } } }), "project-1"), /not a worksheet field copy/);
});

test("F-14: opening a field copy takes its sections and keeps this device's own differing sections", async () => {
  const { opened } = await roundTrip();
  assert.deepEqual(opened.form.punchTasks, office().punchTasks);
  assert.equal(opened.form.fieldDeviceName, "Site tablet");
  assert.equal(opened.form.offlineDeviceCheckedAt, at(1), "what this device holds is this device's own");
  assert.equal(opened.form.fieldCopyOf!.takenBy, "Office laptop");
  const before = opened.form.fieldKept.filter((entry) => entry.state === "before-field-copy");
  assert.deepEqual(before.map((entry) => entry.sectionId), ["rfi-register"], "only this device's own non-empty differing section is kept");
  assert.equal(JSON.parse(before[0]!.value).rfis[0].rfiId, "RFI-9");
  assert.deepEqual(opened.exchange.taken, ["rfi-register", "punch-list"]);
});

test("F-14: on return each section is taken, kept, the same, or kept twice for a person to choose", async () => {
  const { back, fieldEdited } = await roundTrip();
  const exchange = back.form.fieldExchanges.at(-1)!;
  assert.equal(exchange.kind, "brought-back");
  assert.equal(exchange.from, "Site tablet");
  assert.deepEqual(exchange.taken, ["daily-site-reports"]);
  assert.deepEqual(exchange.kept, ["rfi-register"]);
  assert.deepEqual(exchange.conflicts, ["punch-list"]);
  assert.equal(exchange.same.length, FIELD_SECTIONS.length - 3);
  assert.deepEqual(back.form.dsrReports, fieldEdited.dsrReports, "a section changed only in the field is taken");
  assert.equal(back.form.rfis[0]!.status, "answered", "a section changed only here is kept");
  assert.equal(back.form.punchTasks[0]!.assignee, "Lee (office)", "this device's version stays in place until a person chooses");
  const awaiting = back.form.fieldKept.filter((entry) => entry.state === "awaiting-review");
  assert.equal(awaiting.length, 1);
  assert.equal(awaiting[0]!.from, "Site tablet");
  assert.equal(JSON.parse(awaiting[0]!.value).punchTasks[0].assignee, "Sam", "the field copy's version is stored, not dropped");
  assert.deepEqual(fieldSectionDifferences(back.form, awaiting[0]!), [{ where: "Task 1 assignee", here: "Lee (office)", there: "Sam" }]);
  const result = calculateConstructionForm(fieldStateOnly(back.form));
  assert.deepEqual(result.fieldCopies!.issues, [{ kind: "field-conflict-awaiting", sectionLabel: "Punch list", from: "Site tablet" }]);
  assert.equal(constructionIssueSentence(result.fieldCopies!.issues[0]!), "Punch list was changed differently on this device and in the field copy from Site tablet; both versions are kept until you choose one.");
});

test("F-14: choosing a version keeps the other one, either way", async () => {
  const { back } = await roundTrip();
  const awaiting = back.form.fieldKept.find((entry) => entry.state === "awaiting-review")!;
  const useField = resolveFieldConflict(back.form, awaiting.keptId, "field-copy", at(5));
  assert.equal(useField.punchTasks[0]!.assignee, "Sam");
  assert.equal(useField.fieldKept.find((entry) => entry.keptId === awaiting.keptId)!.state, "chosen");
  const notChosen = useField.fieldKept.filter((entry) => entry.state === "not-chosen");
  assert.equal(notChosen.length, 1);
  assert.equal(notChosen[0]!.from, "Office laptop");
  assert.equal(JSON.parse(notChosen[0]!.value).punchTasks[0].assignee, "Lee (office)");
  assert.deepEqual(calculateConstructionForm(fieldStateOnly(useField)).fieldCopies!.issues, []);
  const keepHere = resolveFieldConflict(back.form, awaiting.keptId, "this-device", at(5));
  assert.equal(keepHere.punchTasks[0]!.assignee, "Lee (office)");
  assert.equal(keepHere.fieldKept.find((entry) => entry.keptId === awaiting.keptId)!.state, "not-chosen");
  assert.equal(JSON.parse(keepHere.fieldKept.find((entry) => entry.keptId === awaiting.keptId)!.value).punchTasks[0].assignee, "Sam");
  assert.throws(() => resolveFieldConflict(useField, awaiting.keptId, "this-device", at(6)), /already been chosen/);
});

test("F-14: a second return from the same copy takes what changed since the first", async () => {
  const { back, returned } = await roundTrip();
  const office2 = resolveFieldConflict(back.form, back.form.fieldKept.find((entry) => entry.state === "awaiting-review")!.keptId, "field-copy", at(5));
  const field2: ConstructionForm = { ...returned.form, dsrReports: [{ ...returned.form.dsrReports[0]!, siteId: "S2" }] };
  const second = await saveFieldCopy(field2, { ...PROJECT, now: at(6) });
  const again = await bringBackFieldCopy(office2, parseFieldCopyFile(second.text, "project-1"), { now: at(7) });
  const exchange = again.form.fieldExchanges.at(-1)!;
  assert.deepEqual(exchange.taken, ["daily-site-reports"]);
  assert.deepEqual(exchange.conflicts, []);
  assert.equal(again.form.dsrReports[0]!.siteId, "S2");
});

// Review finding 11 (2026-10-29): a return file's base hashes are not trusted. Bringing a return back compares each section with
// the base this device recorded when it issued the copy; a base edited in the file can never make the field's version win.
test("F-14 finding 11: a return whose punch-list base was changed to this device's own edit is a conflict that keeps both", async () => {
  const { fieldEdited, officeEdited } = await roundTrip();
  const returned = await saveFieldCopy(fieldEdited, { ...PROJECT, now: at(3) });
  const officePrint = createHash("sha256").update(fieldSectionText(officeEdited, "punch-list"), "utf8").digest("hex");
  const forgedBase = returned.file.base.map((entry) => entry.sectionId === "punch-list" ? { ...entry, sha256: officePrint } : entry);
  const forged = parseFieldCopyFile(JSON.stringify({ ...returned.file, base: forgedBase }), "project-1");
  const back = await bringBackFieldCopy(officeEdited, forged, { now: at(4) });
  const exchange = back.form.fieldExchanges.at(-1)!;
  assert.deepEqual(exchange.conflicts, ["punch-list"], "never taken");
  assert.deepEqual(exchange.taken, ["daily-site-reports"], "a section the field alone changed is still taken");
  assert.equal(back.form.punchTasks[0]!.assignee, "Lee (office)", "the office edit stays in place");
  const awaiting = back.form.fieldKept.filter((entry) => entry.state === "awaiting-review");
  assert.equal(JSON.parse(awaiting[0]!.value).punchTasks[0].assignee, "Sam", "the field version is kept for a choice");
  assert.deepEqual(exchange.unmatched, ["punch-list"]);
  assert.match(fieldExchangeSentence(exchange), /The base this return carries does not match the copy this device issued for: Punch list; this device's own record was used\.$/);
});

test("F-14 finding 11: a return of a copy this device has no record of issuing keeps every differing section twice", async () => {
  const { fieldEdited, officeEdited } = await roundTrip();
  const returned = await saveFieldCopy(fieldEdited, { ...PROJECT, now: at(3) });
  const noRecord: ConstructionForm = { ...officeEdited, fieldExchanges: officeEdited.fieldExchanges.filter((entry) => entry.kind !== "saved-copy") };
  const back = await bringBackFieldCopy(noRecord, parseFieldCopyFile(returned.text, "project-1"), { now: at(4) });
  const exchange = back.form.fieldExchanges.at(-1)!;
  assert.deepEqual(exchange.taken, [], "nothing is taken on the file's word alone");
  assert.deepEqual(exchange.conflicts, ["rfi-register", "daily-site-reports", "punch-list"]);
  assert.equal(back.form.rfis[0]!.status, "answered");
  assert.deepEqual(back.form.dsrReports, noRecord.dsrReports);
  assert.match(fieldExchangeSentence(exchange), /This device has no record of issuing this field copy, so every section that differs is kept twice for your choice\.$/);
});

test("F-14: a field copy is not brought back as a return, nor a return opened as a copy", async () => {
  const { saved, returned, officeEdited } = await roundTrip();
  await assert.rejects(bringBackFieldCopy(officeEdited, parseFieldCopyFile(saved.text, "project-1"), { now: at(9) }), /is a field copy to open on another device, not a return/);
  await assert.rejects(openFieldCopy(officeEdited, parseFieldCopyFile(returned.text, "project-1"), { now: at(9) }), /is a field copy coming back/);
});

test("F-14: a hostile or oversized file is refused in words, never in the parser's voice, and pollutes nothing", async () => {
  const saved = await saveFieldCopy(office(), { ...PROJECT, now: at(0) });
  const hostile: Array<[string, string]> = [
    ["empty", ""], ["an open brace", "{"], ["the literal null", "null"], ["an empty array", "[]"], ["a number", "7"], ["a string", '"x"'],
    ["NUL bytes", "\u0000\u0001\u0002 not a file"],
    ["a prototype-pollution attempt", '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}}}'],
    ["wrong field types", JSON.stringify({ ...saved.file, base: "none", sections: 5 })],
    ["cut in half", saved.text.slice(0, saved.text.length >> 1)],
    ["too large", " ".repeat(FIELD_COPY_MAX_BYTES + 1)],
  ];
  for (const [label, text] of hostile) {
    assert.throws(() => parseFieldCopyFile(text, "project-1"), (error: unknown) => error instanceof Error && /^This file is not a worksheet field copy/.test(error.message)
      && !/Unexpected (token|end)|in JSON at position|is not valid JSON|Cannot read properties|undefined/.test(error.message), label);
    assert.equal(({} as Record<string, unknown>).polluted, undefined, `${label}: Object.prototype is not polluted`);
  }
});
