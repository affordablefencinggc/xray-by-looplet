import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { demonstration } from "./architect/model.ts";
import { createBcfIssue, ifcComponentsForProject, loadBcfIssueStore, saveBcfIssueStore, bcfIssueStorageKey } from "./architect/bcfExchange.ts";
import { applyBcfChange } from "./staleRecordGuards.ts";
import { plainStorageMessage } from "../lib/storageFailure.ts";
import { emptyLocation, locationKey, readLocation, writeLocation } from "./componentLocation.ts";

// B-13: with the browser's storage full, the BCF panel and the part location dialog must say so in plain words, never the raw browser exception (it names the API and the
// storage key), and a refused save must leave the stored bytes as they were.

const ID = "project-b13-bcf-location";
const QUOTA_RAW = (key: string) => `Failed to execute 'setItem' on 'Storage': Setting the value of '${key}' exceeded the quota.`;
function fullStorage() {
  const data = new Map<string, string>();
  let full = false;
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { if (full) throw new DOMException(QUOTA_RAW(key), "QuotaExceededError"); data.set(key, value); },
    fill: () => { full = true; }, free: () => { full = false; },
  };
}
const source = (relative: string) => readFileSync(join(import.meta.dirname, relative), "utf8");

test("BCF: a save the browser refuses throws the raw exception, and the panel's display guard turns it into the plain sentence", () => {
  const storage = fullStorage();
  const project = demonstration(ID), refs = ifcComponentsForProject(project).filter(item => item.elementId !== null).slice(0, 1);
  const issue = createBcfIssue(project, { title: "Topic", description: "", createdBy: "Reviewer", componentRefs: refs });
  const first = applyBcfChange(storage, ID, { issues: [], rootFiles: [] }, { kind: "create", issue });
  const bytes = storage.getItem(bcfIssueStorageKey(ID));
  storage.fill();
  const second = createBcfIssue(project, { title: "Second topic", description: "", createdBy: "Reviewer", componentRefs: refs });
  let thrown: unknown = null;
  try { applyBcfChange(storage, ID, first.store, { kind: "create", issue: second }); } catch (error) { thrown = error; }
  assert.ok(thrown instanceof Error, "the refused write throws");
  assert.match((thrown as Error).message, /setItem/, "what the browser said is raw");
  const shown = plainStorageMessage((thrown as Error).message, "The BCF operation failed.");
  assert.match(shown, /storage is full/i);
  assert.doesNotMatch(shown, /setItem|Failed to execute|xray:|exceeded the quota/);
  assert.equal(storage.getItem(bcfIssueStorageKey(ID)), bytes, "the stored store is byte for byte as it was");
  storage.free();
  assert.equal(applyBcfChange(storage, ID, loadBcfIssueStore(ID, storage), { kind: "create", issue: second }).store.issues.length, 2, "the same save works once space is free");
});

test("location details: a save the browser refuses throws the raw exception and leaves the stored details as they were", () => {
  const storage = fullStorage();
  const model = { source: { sha256: "c".repeat(64) }, objects: [] } as unknown as Parameters<typeof locationKey>[2];
  const part = { id: "part-1" } as Parameters<typeof locationKey>[3];
  const key = locationKey(ID, "doc-a", model, part);
  writeLocation(storage, ID, "doc-a", model, part, { ...emptyLocation(), note: "First details", updatedAt: "2026-11-06T00:00:00.000Z" });
  const bytes = storage.getItem(key);
  storage.fill();
  let thrown: unknown = null;
  try { writeLocation(storage, ID, "doc-a", model, part, { ...emptyLocation(), note: "Second details", updatedAt: "2026-11-06T00:01:00.000Z" }); } catch (error) { thrown = error; }
  assert.ok(thrown instanceof Error);
  const shown = plainStorageMessage((thrown as Error).message, "The location details could not be saved.");
  assert.match(shown, /storage is full/i);
  assert.doesNotMatch(shown, /setItem|Failed to execute|xray\.component-location|exceeded the quota/);
  assert.equal(storage.getItem(key), bytes);
  assert.equal(readLocation(storage, ID, "doc-a", model, part).note, "First details");
});

test("the BCF panel and the location dialog put every failure message through the display guard", () => {
  const panel = source("architect/BcfIssuesPanel.tsx");
  assert.match(panel, /import \{ plainStorageMessage \} from "\.\.\/\.\.\/lib\/storageFailure\.ts";/);
  assert.match(panel, /function safeMessage\(error: unknown\) \{\n  return error instanceof Error \? plainStorageMessage\(error\.message, "The BCF operation failed\."\) : "The BCF operation failed\.";/);
  const maps = source("ComponentLocationMaps.tsx");
  assert.match(maps, /setError\(plainStorageMessage\(e instanceof Error \? e\.message : String\(e\), "The location details could not be saved\."\)\);/);
  assert.equal(maps.split("setError(e instanceof Error ? e.message : String(e))").length - 1, 0, "no raw message reaches the screen");
});
