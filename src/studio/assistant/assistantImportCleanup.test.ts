import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withFakeIndexedDb } from "../persistence/indexedDbFake.ts";
import { storeAssistantFile, listAssistantFiles } from "./attachmentFiles.ts";
import { assertAssistantBatchStorable, discardStoredOriginalOnFailure, removeAssistantFile } from "./assistantImportCleanup.ts";

/**
 * I-13: an invalid import leaves the current project unchanged. Two assistant file entries stored something before the content was known to be good
 * (src/studio/persistence/adversarialCancelFiles.test.ts named both as gaps): the NCC reference PDF import stored the original and THEN opened it, so a PDF
 * that cannot be read left an orphan original behind; and a selection of several files stored the good ones before reaching the bad one.
 */
const DB = "xray-assistant-files-v1";
const pdf = (name: string, body: string) => new File([body], name, { type: "application/pdf" });
const rowsOf = (fake: { rows(db: string, store: string): unknown[] }) => ({ metadata: fake.rows(DB, "metadata").length, content: fake.rows(DB, "content").length });

test("removing a stored assistant file deletes its record and its bytes, and only for its own project", async () => {
  await withFakeIndexedDb(async (fake) => {
    const keep = await storeAssistantFile("project-a", new File(["keep me"], "keep.txt", { type: "text/plain" }));
    const drop = await storeAssistantFile("project-a", pdf("drop.pdf", "%PDF-1.4 body"));
    assert.deepEqual(rowsOf(fake), { metadata: 2, content: 2 });
    assert.equal(await removeAssistantFile("project-b", drop.id), false, "another project's id removes nothing");
    assert.deepEqual(rowsOf(fake), { metadata: 2, content: 2 });
    assert.equal(await removeAssistantFile("project-a", drop.id), true);
    assert.deepEqual(rowsOf(fake), { metadata: 1, content: 1 });
    assert.deepEqual((await listAssistantFiles("project-a")).map((f) => f.id), [keep.id], "the other file is untouched");
    assert.equal(await removeAssistantFile("project-a", drop.id), false, "removing twice is harmless");
  });
});

test("a failed import removes the original it stored, passes the original error on, and a good import keeps it", async () => {
  await withFakeIndexedDb(async (fake) => {
    const stored = await storeAssistantFile("library", pdf("unreadable.pdf", "%PDF-1.4 truncated"));
    await assert.rejects(discardStoredOriginalOnFailure("library", stored.id, async () => { throw Error("Invalid PDF structure."); }), /Invalid PDF structure\./);
    assert.deepEqual(rowsOf(fake), { metadata: 0, content: 0 }, "the orphan original is gone");
    const good = await storeAssistantFile("library", pdf("good.pdf", "%PDF-1.4 body"));
    assert.equal(await discardStoredOriginalOnFailure("library", good.id, async () => "indexed"), "indexed");
    assert.deepEqual(rowsOf(fake), { metadata: 1, content: 1 }, "a good import keeps its original");
  });
});

test("a failure to remove does not hide the import error", async () => {
  await withFakeIndexedDb(async () => {
    await assert.rejects(discardStoredOriginalOnFailure("library", "never-stored", async () => { throw Error("Invalid PDF structure."); }), /Invalid PDF structure\./);
  });
});

test("a selection is checked as a whole before anything is stored: one bad file saves none", async () => {
  const good = new File(["a note"], "note.txt", { type: "text/plain" });
  await assertAssistantBatchStorable([good]);
  await Promise.all([
    assert.rejects(assertAssistantBatchStorable([good, new File(["x"], "setup.exe")]), /Choose PDF, PNG, JPEG, WebP, TXT, Markdown, CSV, JSON, DXF, IFC or SVG files\. No file from this selection was saved\./),
    assert.rejects(assertAssistantBatchStorable([good, new File([], "empty.txt")]), /non-empty and no larger than 500 MB\. No file from this selection was saved\./),
    assert.rejects(assertAssistantBatchStorable([good, pdf("fake.pdf", "this is not a pdf")]), /does not contain a PDF header\. No file from this selection was saved\./),
  ]);
});

test("the NCC import discards the original it stored when reading or indexing fails (pinned in the source)", () => {
  const ncc = readFileSync(new URL("./nccLibrary.ts", import.meta.url), "utf8");
  const stored = ncc.indexOf("await storeAssistantFile(LIBRARY, file)"), guard = ncc.indexOf("discardStoredOriginalOnFailure(LIBRARY, stored.id");
  assert.ok(stored > 0 && guard > stored, "the stored original is discarded when the PDF cannot be read");
  assert.match(ncc.slice(guard), /No searchable text found\. This PDF needs OCR/, "the scanned-PDF sentence that says the original is retained stays outside the discard");
  assert.ok(ncc.indexOf("No searchable text found") > ncc.indexOf("discardStoredOriginalOnFailure(LIBRARY, stored.id"), "retaining a readable scanned PDF is a stated behaviour, not a failure");
});

// The assistant's attachment loop (LiveAssistant.tsx, listed by the ticked row X-12) is NOT hooked to assertAssistantBatchStorable by this change; the hook is
// one line, `await assertAssistantBatchStorable(Array.from(files));`, before the `for (const file of Array.from(files))` loop in attachImages. It is recorded in the
// I-13 package for the chief to batch with the next change to that file.
