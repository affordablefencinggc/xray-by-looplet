import assert from "node:assert/strict";
import { test } from "node:test";
import { demonstration } from "./architect/model.ts";
import { addBcfComment, createBcfIssue, ifcComponentsForProject, loadBcfIssueStore, saveBcfIssueStore, bcfIssueStorageKey, type BcfIssueStore } from "./architect/bcfExchange.ts";
import { capabilitiesChecklistStorageKey } from "./capabilitiesChecklistStorage.ts";
import { createFederationRecord, federationStorageKey, readFederationRecord, writeFederationRecord, type FederationRecordMember } from "./modelFederation.ts";
import { emptyLocation, locationKey, readLocation, writeLocation } from "./componentLocation.ts";
import { rememberStoredBytes } from "./lastSeenStoredBytes.ts";
import { applyBcfChange, applyCapabilityTick, rememberRead, writeUnlessChangedElsewhere, BCF_TOPIC_GONE } from "./staleRecordGuards.ts";

// B-12: a stale window must not silently replace a newer record in the BCF issue store, the capabilities checklist, the saved model alignment and a part's
// location details (and, in staleRecordGuardsCamera.test.ts, the recorded model view). "Another window" is a writer with no guard (an older build, or a window
// that lost the lease and kept running) that writes straight into the shared storage, as the browser proof does.

const ID = "project-b12-remaining";
function memory() {
  const data = new Map<string, string>();
  let failNext = false;
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { if (failNext) { failNext = false; throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); } data.set(key, value); },
    refuseNextWrite: () => { failNext = true; },
    dump: () => Object.fromEntries(data),
  };
}
const project = demonstration(ID);
const refs = ifcComponentsForProject(project).filter(item => item.elementId !== null);
const topic = (title: string, guid: string) => createBcfIssue(project, { guid, viewpointGuid: guid.replace(/^./, "b"), title, description: "", createdBy: "Reviewer", createdAt: "2026-11-06T00:00:00.000Z", componentRefs: refs.slice(0, 1) });
const G1 = "9a21d0bf-80ef-4c56-9c5a-12aebfd2c001", G2 = "9a21d0bf-80ef-4c56-9c5a-12aebfd2c002", G3 = "9a21d0bf-80ef-4c56-9c5a-12aebfd2c003";
const titles = (store: BcfIssueStore) => store.issues.map(issue => issue.title);

// ---- BCF issues ---------------------------------------------------------------------------------------------------------------------------------

test("BCF: a stale window's new topic is added to the store another window saved, not put in its place", () => {
  const storage = memory();
  const shown: BcfIssueStore = { issues: [], rootFiles: [] };                      // this window opened when the store was empty
  saveBcfIssueStore(ID, { issues: [topic("Topic from the other window", G2)], rootFiles: [] }, storage);
  const before = storage.getItem(bcfIssueStorageKey(ID));
  const result = applyBcfChange(storage, ID, shown, { kind: "create", issue: topic("Topic from this window", G1) });
  assert.deepEqual(titles(loadBcfIssueStore(ID, storage)), ["Topic from this window", "Topic from the other window"]);
  assert.deepEqual(loadBcfIssueStore(ID, storage).issues.find(issue => issue.guid === G2), JSON.parse(before!).issues[0], "the other window's topic is kept whole");
  assert.equal(result.keptOthers, true, "the screen is told the stored store was not the one it showed");
  assert.deepEqual(titles(result.store), ["Topic from this window", "Topic from the other window"], "the screen is handed what is stored");
  assert.equal(result.issuesBefore, 1);
});

test("BCF: when nothing else was saved the change is stored as before and nobody is told about another window", () => {
  const storage = memory();
  const first = applyBcfChange(storage, ID, { issues: [], rootFiles: [] }, { kind: "create", issue: topic("Only topic", G1) });
  assert.equal(first.keptOthers, false);
  const second = applyBcfChange(storage, ID, first.store, { kind: "create", issue: topic("Second topic", G2) });
  assert.equal(second.keptOthers, false);
  assert.deepEqual(titles(second.store), ["Second topic", "Only topic"]);
});

test("BCF: a stale comment goes on the topic as it is stored now, with the other window's comment kept", () => {
  const storage = memory();
  const base = topic("Shared topic", G1);
  saveBcfIssueStore(ID, { issues: [base], rootFiles: [] }, storage);
  const shown = loadBcfIssueStore(ID, storage);                                      // this window shows the topic without comments
  saveBcfIssueStore(ID, { issues: [addBcfComment(base, { author: "Other Writer", text: "Comment from the other window" })], rootFiles: [] }, storage);
  const result = applyBcfChange(storage, ID, shown, { kind: "comment", guid: G1, comment: { author: "Reviewer", text: "Comment from this window" } });
  const comments = loadBcfIssueStore(ID, storage).issues[0].comments.map(entry => entry.text);
  assert.deepEqual(comments, ["Comment from the other window", "Comment from this window"]);
  assert.equal(result.keptOthers, true);
});

test("BCF: a comment on a topic that is no longer stored says so and writes nothing", () => {
  const storage = memory();
  saveBcfIssueStore(ID, { issues: [topic("Other topic", G2)], rootFiles: [] }, storage);
  const bytes = storage.getItem(bcfIssueStorageKey(ID));
  assert.throws(() => applyBcfChange(storage, ID, { issues: [], rootFiles: [] }, { kind: "comment", guid: G3, comment: { author: "Reviewer", text: "Late comment" } }), (error: Error) => error.message === BCF_TOPIC_GONE);
  assert.equal(storage.getItem(bcfIssueStorageKey(ID)), bytes);
});

test("BCF: a stale import is merged into the stored store, the other window's topics kept", () => {
  const storage = memory();
  saveBcfIssueStore(ID, { issues: [topic("Stored topic", G2)], rootFiles: [{ path: "stored.txt", base64: "AA==" }] }, storage);
  const result = applyBcfChange(storage, ID, { issues: [], rootFiles: [] }, { kind: "import", incoming: { issues: [topic("Imported topic", G1)], rootFiles: [{ path: "imported.txt", base64: "AQ==" }] } });
  assert.deepEqual(titles(result.store).sort(), ["Imported topic", "Stored topic"]);
  assert.deepEqual(result.store.rootFiles.map(file => file.path).sort(), ["imported.txt", "stored.txt"]);
  assert.equal(result.issuesBefore, 1);
  assert.equal(result.keptOthers, true);
});

test("BCF: unreadable stored bytes are never replaced; a storage that refuses the write leaves the bytes as they were", () => {
  const broken = memory();
  broken.setItem(bcfIssueStorageKey(ID), "{not json");
  assert.throws(() => applyBcfChange(broken, ID, { issues: [], rootFiles: [] }, { kind: "create", issue: topic("New", G1) }), /not valid JSON|untouched/);
  assert.equal(broken.getItem(bcfIssueStorageKey(ID)), "{not json");
  const full = memory();
  saveBcfIssueStore(ID, { issues: [topic("Stored", G2)], rootFiles: [] }, full);
  const bytes = full.getItem(bcfIssueStorageKey(ID));
  full.refuseNextWrite();
  assert.throws(() => applyBcfChange(full, ID, loadBcfIssueStore(ID, full), { kind: "create", issue: topic("New", G1) }));
  assert.equal(full.getItem(bcfIssueStorageKey(ID)), bytes);
});

// ---- capabilities checklist ---------------------------------------------------------------------------------------------------------------------

test("capabilities: a stale tick is set on the ticks another window saved, not put in their place", () => {
  const storage = memory();
  const key = capabilitiesChecklistStorageKey(ID);
  storage.setItem(key, JSON.stringify({ "architect-docs": true }));                  // this window opened with this one tick shown
  const shown = { "architect-docs": true };
  storage.setItem(key, JSON.stringify({ "architect-docs": true, "architect-model": true }));   // another window ticked a second item
  const result = applyCapabilityTick(storage, ID, shown, "live-drawings", true);
  assert.deepEqual(JSON.parse(storage.getItem(key)!), { "architect-docs": true, "architect-model": true, "live-drawings": true });
  assert.deepEqual(result.checks, JSON.parse(storage.getItem(key)!));
  assert.equal(result.keptOthers, true);
});

test("capabilities: an unticked box is stored as false and a window that was current is not told about another window", () => {
  const storage = memory();
  const first = applyCapabilityTick(storage, ID, {}, "a", true);
  assert.equal(first.keptOthers, false);
  const second = applyCapabilityTick(storage, ID, first.checks, "a", false);
  assert.deepEqual(JSON.parse(storage.getItem(capabilitiesChecklistStorageKey(ID))!), { a: false });
  assert.equal(second.keptOthers, false);
});

test("capabilities: a storage that refuses the write throws and leaves the stored ticks as they were", () => {
  const storage = memory();
  storage.setItem(capabilitiesChecklistStorageKey(ID), JSON.stringify({ a: true }));
  storage.refuseNextWrite();
  assert.throws(() => applyCapabilityTick(storage, ID, { a: true }, "b", true));
  assert.deepEqual(JSON.parse(storage.getItem(capabilitiesChecklistStorageKey(ID))!), { a: true });
});

// ---- the single-record rule, on the saved alignment and on a part's location details ------------------------------------------------------------

const sha = (c: string) => c.repeat(64);
const member = (modelId: string, version: string): FederationRecordMember => ({ modelId, title: modelId, sourceSha256: sha("a"), sceneSha256: sha("b"), version, discipline: "Architecture", units: "m", origin: [0, 0, 0], rotationDeg: [0, 0, 0] });
const alignment = (versionA: string, versionB: string) => createFederationRecord(ID, [member("designed", versionA), member("caroline", versionB)], "2026-11-06T00:00:00.000Z");

test("alignment: a stale save is refused, the newer bytes stay exactly as they were, and the window can save after it reads again", () => {
  const storage = memory();
  const key = federationStorageKey(ID);
  assert.equal(rememberRead(storage, key), null);                                    // this window opened when no alignment was saved
  assert.equal(writeFederationRecord(storage, alignment("newer", "newer")), true);   // another window saved one
  const newerBytes = storage.getItem(key);
  const refused = writeUnlessChangedElsewhere(storage, key, () => writeFederationRecord(storage, alignment("stale", "stale")));
  assert.deepEqual(refused, { saved: false, newer: true });
  assert.equal(storage.getItem(key), newerBytes, "byte for byte");
  assert.equal(readFederationRecord(storage, ID)?.members[0].version, "newer");
  // the window reads the stored alignment again (as its panel does after a refusal) and the same save then goes through
  assert.equal(rememberRead(storage, key), newerBytes);
  assert.deepEqual(writeUnlessChangedElsewhere(storage, key, () => writeFederationRecord(storage, alignment("mine", "mine"))), { saved: true });
  assert.equal(readFederationRecord(storage, ID)?.members[0].version, "mine");
});

test("alignment: a window that wrote the record itself may write it again, and one that never read it is let through", () => {
  const storage = memory();
  const key = federationStorageKey(ID);
  assert.deepEqual(writeUnlessChangedElsewhere(storage, key, () => writeFederationRecord(storage, alignment("one", "one"))), { saved: true });   // never read: let through
  assert.deepEqual(writeUnlessChangedElsewhere(storage, key, () => writeFederationRecord(storage, alignment("two", "two"))), { saved: true });   // wrote it itself
  assert.equal(readFederationRecord(storage, ID)?.members[0].version, "two");
});

test("alignment: a refused plain write is not reported as a newer copy, and the window may try again", () => {
  const storage = memory();
  const key = federationStorageKey(ID);
  rememberRead(storage, key);
  storage.refuseNextWrite();
  assert.deepEqual(writeUnlessChangedElsewhere(storage, key, () => writeFederationRecord(storage, alignment("one", "one"))), { saved: false, newer: false });
  assert.equal(storage.getItem(key), null);
  assert.deepEqual(writeUnlessChangedElsewhere(storage, key, () => writeFederationRecord(storage, alignment("one", "one"))), { saved: true });
});

test("a writer that throws lets its own error through and leaves the stored bytes as they were", () => {
  const storage = memory();
  const key = federationStorageKey(ID);
  storage.setItem(key, "bytes");
  rememberRead(storage, key);
  storage.refuseNextWrite();
  assert.throws(() => writeUnlessChangedElsewhere(storage, key, () => { storage.setItem(key, "new"); return true; }), /quota/i);
  assert.equal(storage.getItem(key), "bytes");
  assert.deepEqual(writeUnlessChangedElsewhere(storage, key, () => { storage.setItem(key, "new"); return true; }), { saved: true }, "the window may try again");
});

test("location details: a stale save is refused and the other window's details stay", () => {
  const storage = memory();
  const model = { source: { sha256: sha("c") } } as Parameters<typeof locationKey>[2];
  const part = { id: "part-1" } as Parameters<typeof locationKey>[3];
  const key = locationKey(ID, "doc-a", model, part);
  rememberRead(storage, key);
  const mine = { ...emptyLocation(), note: "Details from this window", updatedAt: "2026-11-06T00:00:00.000Z" };
  const theirs = { ...emptyLocation(), note: "Details from the other window", updatedAt: "2026-11-06T00:01:00.000Z" };
  writeLocation(storage, ID, "doc-a", model, part, theirs);
  const newerBytes = storage.getItem(key);
  const refused = writeUnlessChangedElsewhere(storage, key, () => { writeLocation(storage, ID, "doc-a", model, part, mine); return true; });
  assert.deepEqual(refused, { saved: false, newer: true });
  assert.equal(storage.getItem(key), newerBytes);
  assert.equal(readLocation(storage, ID, "doc-a", model, part).note, "Details from the other window");
});

test("the remembered bytes are per storage object and per key", () => {
  const a = memory(), b = memory();
  rememberStoredBytes(a, "k", "one");
  assert.deepEqual(writeUnlessChangedElsewhere(b, "k", () => { b.setItem("k", "x"); return true; }), { saved: true }, "another storage object has nothing to compare with");
  a.setItem("k", "two");
  assert.deepEqual(writeUnlessChangedElsewhere(a, "other", () => { a.setItem("other", "y"); return true; }), { saved: true }, "another key has nothing to compare with");
  assert.deepEqual(writeUnlessChangedElsewhere(a, "k", () => { a.setItem("k", "z"); return true; }), { saved: false, newer: true });
  assert.equal(a.getItem("k"), "two");
});
