import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const versions = {
  firstTypedWriter: "ab6e9278db3028f2ba82ccc09d3f84fd56cbb115",
  beforeTerms: "fbc24c3ea133b5df455f09dddbd19bcfee346762",
  withTerms: "0319f7113f0ef04679348922de2bf3a74c3f72f6",
};
const root = new URL("../../../", import.meta.url);
const source = new URL("src/", root);
const jobId = "fixture-p05-historical-clients";
const input = { description: "Fixture cleat", quantity: "3", unit: "each", rate: "12.50", taxBasis: "exclusive", taxPercent: "10" };
const firstPack = { pack: "Carton of 4" };
const nextPack = { pack: "Carton of 6" };

async function clientWorker() {
  const { version, raw, entries } = JSON.parse(readFileSync(0, "utf8"));
  const commit = versions[version];
  assert.ok(commit, "Use a pinned client version");
  // Every runtime TypeScript product import comes from the chosen Git tree.
  // The fresh process uses the existing checkout's Node and installed dependencies.
  registerHooks({
    load(url, context, nextLoad) {
      if (!url.startsWith(source.href) || !url.endsWith(".ts")) return nextLoad(url, context);
      const path = decodeURIComponent(url.slice(root.href.length));
      const contents = execFileSync("git", ["show", commit + ":" + path], { cwd: fileURLToPath(root), encoding: "utf8" });
      return { format: "module-typescript", source: contents, shortCircuit: true };
    },
  });
  const { parsePriceBookLibrary, priceBookKey, readPriceBooks, persistPriceBooks, resolvePricedLine } = await import("../../../src/studio/pricing/priceBooks.ts");
  const { addTypedPricedLine } = await import("../../../src/studio/pricing/typedRate.ts");
  const key = priceBookKey(jobId);
  const values = new Map(raw === null ? [] : [[key, raw]]);
  let writeCount = 0;
  const storage = {
    getItem: name => values.get(name) ?? null,
    setItem(name, value) {
      assert.equal(name, key);
      values.set(name, value);
      writeCount++;
    },
  };
  const read = () => readPriceBooks(storage, jobId);
  const opened = read();
  let unknownFields = [];
  if (opened.blocked) {
    try { parsePriceBookLibrary(raw, jobId); }
    catch (error) {
      unknownFields = error.issues.filter(issue => issue.code === "unrecognized_keys").map(issue => ({
        path: issue.path.join("."), keys: issue.keys,
      }));
    }
  }
  const observed = library => library.worksheet.map(line => {
    const result = resolvePricedLine(library, line);
    return { book: result.book.name, revision: line.bookRevision, amount: result.amount, supplier: result.revision.metadata.supplier,
      sha256: result.revision.source.sha256, conditions: result.row.conditions ?? null };
  });
  let counter = (opened.value.revision + 1) * 10;
  const options = { now: "2026-12-04T00:00:00.000Z", today: "2026-12-04",
    makeId: () => "00000000-0000-4000-8000-" + String(++counter).padStart(12, "0") };
  const steps = [];
  for (const conditions of entries) {
    const before = read();
    assert.equal(before.blocked, false);
    const result = await addTypedPricedLine(before.value, conditions === null ? input : { ...input, conditions }, options);
    const saved = persistPriceBooks(storage, before, result.library);
    const reopened = read();
    assert.equal(reopened.blocked, false);
    assert.equal(reopened.raw, saved.raw);
    steps.push({ raw: reopened.raw, reused: result.reusedRate, revision: result.revision,
      bookCount: reopened.value.books.length, line: observed(reopened.value).at(-1) });
  }
  assert.equal(writeCount, entries.length);
  return { blocked: opened.blocked, rawPreservedOnOpen: opened.raw === raw, openedLines: observed(opened.value),
    finalLines: observed(read().value), steps, writeCount, unknownFields };
}

function runClient(version, raw, entries = []) {
  const out = execFileSync(process.execPath, [fileURLToPath(import.meta.url), "--client"], {
    input: JSON.stringify({ version, raw, entries }), encoding: "utf8",
  });
  return JSON.parse(out);
}

function verify() {
  const legacy = runClient("firstTypedWriter", null, [null]).steps[0];
  const current = runClient("withTerms", legacy.raw, [null]);
  const prior = current.openedLines[0];
  assert.equal(current.blocked, false);
  assert.equal(current.rawPreservedOnOpen, true);
  assert.deepEqual(prior, legacy.line);
  assert.equal(prior.book, "Typed rate: Fixture cleat");
  assert.equal(prior.supplier, "Typed by you");
  assert.equal(prior.amount, "37.50");
  assert.equal(prior.conditions, null);
  assert.equal(prior.sha256, "717efe00ef6b3843cc74851a03b948629d75142ad8e204839f32a61bb8286fd9");
  const newBook = current.steps[0];
  assert.equal(newBook.bookCount, 2);
  assert.equal(newBook.reused, false);
  assert.equal(newBook.line.book, "Typed rate: Fixture cleat (each)");
  assert.equal(newBook.revision, 1);
  assert.deepEqual(current.finalLines[0], prior);

  const previous = runClient("beforeTerms", null, [null]).steps[0];
  const updated = runClient("withTerms", previous.raw, [null, firstPack, nextPack, nextPack, { pack: "  " }]);
  assert.equal(updated.blocked, false);
  assert.equal(updated.rawPreservedOnOpen, true);
  assert.deepEqual(updated.openedLines, [previous.line]);
  const revisions = updated.steps.map(step => step.revision);
  const reused = updated.steps.map(step => step.reused);
  const conditions = updated.steps.map(step => step.line.conditions);
  assert.deepEqual(revisions, [1, 2, 3, 3, 4]);
  assert.deepEqual(reused, [true, false, false, true, false]);
  assert.deepEqual(conditions, [null, firstPack, nextPack, nextPack, null]);
  assert.ok(updated.steps.every(step => step.bookCount === 1));
  assert.ok(updated.finalLines.every(line => line.amount === "37.50"));
  assert.deepEqual(updated.finalLines.map(line => line.conditions), [null, null, firstPack, nextPack, nextPack, null]);
  assert.equal(updated.steps.at(-1).line.sha256, previous.line.sha256);

  const enriched = updated.steps[2];
  const older = runClient("beforeTerms", enriched.raw, [null]);
  assert.equal(older.blocked, false);
  assert.equal(older.rawPreservedOnOpen, true);
  assert.deepEqual(older.openedLines.at(-1), enriched.line);
  assert.equal(older.steps[0].reused, true);
  assert.equal(older.steps[0].revision, 3);
  assert.deepEqual(older.steps[0].line.conditions, nextPack);
  assert.equal(older.steps[0].line.amount, "37.50");
  assert.deepEqual(older.finalLines.slice(0, -1), older.openedLines);
  const oldestBlank = runClient("firstTypedWriter", updated.steps[0].raw);
  assert.equal(oldestBlank.blocked, false);
  assert.deepEqual(oldestBlank.openedLines.map(line => line.conditions), [null, null]);
  const oldest = runClient("firstTypedWriter", enriched.raw);
  assert.equal(oldest.blocked, true);
  assert.equal(oldest.rawPreservedOnOpen, true);
  assert.equal(oldest.writeCount, 0);
  assert.ok(oldest.unknownFields.some(issue => issue.keys.includes("conditions")));
  assert.ok(oldest.unknownFields.some(issue => issue.keys.includes("pack")));

  return { versions,
    firstTypedRecordOnCurrent: { original: prior, storedRecordPreserved: true, sameRateEnteredAgain: newBook.line,
      reused: newBook.reused, booksAfterEntry: newBook.bookCount },
    precedingRecordOnCurrent: { entries: ["absent", firstPack.pack, nextPack.pack, nextPack.pack, "whitespace only"],
      revisions, reused, conditions, amountAUDPerLine: "37.50", originalSourcePreservedOnClearing: true },
    enrichedRecordOnPreceding: { read: "opened", originalTerms: older.openedLines.at(-1).conditions,
      samePriceEnteredWithoutTerms: { reused: older.steps[0].reused, revision: older.steps[0].revision, resolvedTerms: older.steps[0].line.conditions },
      earlierLinesPreserved: true },
    enrichedRecordOnFirstTypedWriter: { noTermsControl: "opened", populatedProject: "blocked",
      unknownFields: oldest.unknownFields, rawPreservedOnOpen: oldest.rawPreservedOnOpen, writesDuringRead: oldest.writeCount },
  };
}

if (process.argv[2] === "--client") {
  process.stdout.write(JSON.stringify(await clientWorker()));
} else {
  console.log(JSON.stringify(verify(), null, 2));
}
