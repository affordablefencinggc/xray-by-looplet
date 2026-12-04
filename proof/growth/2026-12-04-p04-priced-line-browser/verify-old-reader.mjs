import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  addPricedLine, persistPriceBooks, priceBookKey, readPriceBooks, resolvePricedLine,
} from "../../../src/studio/pricing/priceBooks.ts";
import { acceptedMatchPricingAvailable, priceAcceptedMatch } from "../../../src/studio/procurement/acceptedMatchPricing.ts";
import { fixtureIds, fixtureTime, makeAcceptedMatchPricingFixture } from "../../../src/studio/procurement/acceptedMatchPricing.fixture.ts";

const jobId = "fixture-p04-reader-compatibility";
const key = priceBookKey(jobId);

function stored(raw) {
  const values = new Map([[key, raw]]);
  let writeCount = 0;
  return {
    getItem: name => values.get(name) ?? null,
    setItem(name, value) {
      assert.equal(name, key);
      writeCount++;
      values.set(name, value);
    },
    writes: () => writeCount,
  };
}

function makeSavedLine(linked) {
  assert.equal(acceptedMatchPricingAvailable(), linked);
  const { library } = makeAcceptedMatchPricingFixture({ jobId });
  const storage = stored(JSON.stringify(library));
  const session = readPriceBooks(storage, jobId);
  const lineId = () => fixtureIds.eastLine;
  const next = linked
    ? priceAcceptedMatch(session.value, fixtureIds.eastMatch, lineId, fixtureTime)
    : addPricedLine(session.value, fixtureIds.book, 1, 2, "3", lineId, fixtureTime);
  const saved = persistPriceBooks(storage, session, next);
  assert.equal(storage.writes(), 1);
  assert.equal(saved.raw, storage.getItem(key));
  return saved.raw;
}

function checkOriginalReader() {
  const here = fileURLToPath(import.meta.url);
  const proposedLoader = new URL("../2026-12-04-p04-accepted-match-pricing/register-worksheet.mjs", import.meta.url);
  const producer = spawnSync(process.execPath, ["--import", proposedLoader.href, here, "--linked-writer"], { encoding: "utf8" });
  if (producer.error) throw producer.error;
  assert.equal(producer.status, 0, producer.stderr);
  const linkedRaw = producer.stdout;
  const genericRaw = makeSavedLine(false);
  const linked = JSON.parse(linkedRaw);
  const [linkedLine] = linked.worksheet;
  const { acceptedMatch, ...genericLine } = linkedLine;
  assert.deepEqual(acceptedMatch, { matchId: fixtureIds.eastMatch, itemId: fixtureIds.east });
  assert.deepEqual({ ...linked, worksheet: [genericLine] }, JSON.parse(genericRaw));

  const generic = readPriceBooks(stored(genericRaw), jobId);
  assert.equal(generic.blocked, false);
  assert.equal(generic.value.worksheet.length, 1);
  assert.equal(generic.value.worksheet[0].id, fixtureIds.eastLine);
  const genericAmount = resolvePricedLine(generic.value, generic.value.worksheet[0]).amount;
  assert.equal(genericAmount, "36.00");

  const downgraded = stored(linkedRaw);
  const blocked = readPriceBooks(downgraded, jobId);
  assert.equal(blocked.blocked, true);
  assert.equal(blocked.value.worksheet.length, 0);
  assert.equal(blocked.raw, linkedRaw);
  // The proposed replacement is valid for the empty fallback and its next revision.
  // A blocked session must refuse it before the adapter reaches setItem.
  const replacement = { ...blocked.value, revision: blocked.value.revision + 1 };
  assert.throws(() => persistPriceBooks(downgraded, blocked, replacement), { message: blocked.error });
  assert.equal(downgraded.writes(), 0);
  assert.equal(downgraded.getItem(key), linkedRaw);
  const digest = source => createHash("sha256").update(source).digest("hex");
  return {
    product: "fbc24c3ea133b5df455f09dddbd19bcfee346762",
    storageKey: key,
    generic: { blocked: generic.blocked, visibleLines: generic.value.worksheet.length, amountAUD: genericAmount, sha256: digest(genericRaw) },
    linked: { acceptedMatch, onlyDifferenceFromGeneric: "worksheet[0].acceptedMatch", sha256: digest(linkedRaw) },
    originalReader: { blocked: blocked.blocked, visibleLines: blocked.value.worksheet.length, savingError: blocked.error,
      writesAfterAttempt: downgraded.writes(), rawPreserved: downgraded.getItem(key) === linkedRaw },
  };
}

if (process.argv[2] === "--linked-writer") {
  process.stdout.write(makeSavedLine(true));
} else {
  console.log(JSON.stringify(checkOriginalReader(), null, 2));
}
