import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { createPricingResearchBudgetStore } from "./pricingResearchBudgetStore.server.ts";

const migration = await readFile(new URL("../../migrations/0001_pricing_research_budget.sql", import.meta.url), "utf8");
const key = (value: string) => createHash("sha256").update(value).digest("hex");
const a = key("synthetic-A"), b = key("synthetic-B"), c = key("synthetic-C");

function client(db: PGlite) {
  return createPricingResearchBudgetStore({
    async query<T>(sql: string, params?: unknown[]): Promise<T[]> {
      return (await db.query<T>(sql, params)).rows;
    },
  });
}

async function balance(db: PGlite): Promise<string> {
  const result = await db.query<{ credits: string }>("select accounted_credits::text as credits from pricing_research_budget_account where provider = 'firecrawl'");
  return result.rows[0].credits;
}

let db: PGlite;
before(async () => { db = new PGlite(); await db.exec(migration); });
beforeEach(async () => {
  await db.exec("truncate pricing_research_budget_requests; update pricing_research_budget_account set accounted_credits = 0");
});
after(async () => { await db?.close(); });

test("two clients compete for one allowance and an exhausted key can be admitted later", async () => {
  const first = client(db), second = client(db);
  const results = await Promise.all([first.reserve(a, 2, 2), second.reserve(b, 2, 2)]);
  assert.deepEqual([...results].sort(), ["exhausted", "reserved"]);
  const [admitted, denied] = results[0] === "reserved" ? [a, b] : [b, a];
  assert.equal(await second.reserve(admitted, 2, 0), "duplicate");
  assert.equal(await balance(db), "2");
  await first.settle(admitted, 0);
  assert.equal(await balance(db), "0");
  assert.equal(await first.reserve(denied, 2, 2), "reserved");
  assert.equal(await second.reserve(admitted, 2, 10), "duplicate");
});

test("concurrent retries with one digest admit once and retain the original estimate", async () => {
  const x = client(db), y = client(db);
  const results = await Promise.all([x.reserve(a, 2, 10), y.reserve(a, 2, 10)]);
  assert.deepEqual([...results].sort(), ["duplicate", "reserved"]);
  assert.equal(await y.reserve(a, 5, 10), "duplicate");
  assert.equal(await balance(db), "2");
  assert.equal((await db.query("select * from pricing_research_budget_requests")).rows.length, 1);
});

test("unreported usage stays held, equal factual settlement is idempotent and conflicts are refused", async () => {
  const store = client(db);
  assert.equal(await store.reserve(a, 2, 4), "reserved");
  assert.equal(await store.reserve(b, 2, 4), "reserved");
  await store.settle(a, null);
  await store.settle(a, null);
  assert.equal(await balance(db), "4");
  assert.equal(await store.reserve(c, 0.01, 4), "exhausted");
  await Promise.all([store.settle(a, 0.75), store.settle(a, 0.75)]);
  await store.settle(a, null);
  await assert.rejects(store.settle(a, 0.74));
  await store.settle(b, 4.25);
  await store.settle(b, 4.25);
  await assert.rejects(store.settle(b, 0));
  assert.equal(await balance(db), "5.00");
  assert.equal(await store.reserve(c, 2, 5), "exhausted");
  assert.equal(await store.reserve(c, 2, 7), "reserved");
});

test("competing contradictory actual charges commit only the first accepted charge", async () => {
  const store = client(db);
  assert.equal(await store.reserve(a, 2, 2), "reserved");
  const amounts = [0.1, 0.2];
  const results = await Promise.allSettled(amounts.map(value => store.settle(a, value)));
  assert.deepEqual(results.map(r => r.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(Number(await balance(db)), amounts[results.findIndex(r => r.status === "fulfilled")]);
});

test("decimal headroom stays exact and malformed parameters cannot allocate or alter credit", async () => {
  const store = client(db);
  for (const invalid of [NaN, Infinity, -Infinity, -1]) {
    await assert.rejects(store.reserve(a, invalid, 2));
    await assert.rejects(store.reserve(a, 2, invalid));
    await assert.rejects(store.settle(a, invalid));
  }
  for (const invalid of ["raw request", a.toUpperCase(), a.slice(1), a + "\n"]) {
    await assert.rejects(store.reserve(invalid, 2, 2));
    await assert.rejects(store.settle(invalid, 1));
  }
  await assert.rejects(store.reserve(a, 0, 2));
  await assert.rejects(store.settle(a, null));
  await assert.rejects(store.settle(a, 1));
  assert.equal(await store.reserve(a, 1, 0), "exhausted");
  assert.equal(await store.reserve(a, 0.1, 0.3), "reserved");
  assert.equal(await store.reserve(b, 0.2, 0.3), "reserved");
  assert.equal(await balance(db), "0.3");
});

test("a failing balance update rolls back the request insert or its proposed settlement", async () => {
  const store = client(db);
  await db.exec("alter table pricing_research_budget_account add constraint fixture_balance_failure check (accounted_credits <> 1.25)");
  try {
    await assert.rejects(store.reserve(a, 1.25, 4), /fixture_balance_failure/);
    assert.equal(await balance(db), "0");
    assert.deepEqual((await db.query("select * from pricing_research_budget_requests")).rows, []);
    assert.equal(await store.reserve(a, 2, 4), "reserved");
    await assert.rejects(store.settle(a, 1.25), /fixture_balance_failure/);
    assert.equal(await balance(db), "2");
    assert.deepEqual((await db.query("select actual_credits from pricing_research_budget_requests")).rows, [{ actual_credits: null }]);
  } finally {
    await db.exec("alter table pricing_research_budget_account drop constraint fixture_balance_failure");
  }
  await store.settle(a, 1.25);
  assert.equal(await balance(db), "1.25");
});

test("the SQL boundary also refuses malformed digests and nonfinite or negative numeric input", async () => {
  await assert.rejects(db.query("select public.pricing_research_reserve($1, 2, 4)", ["raw request"]));
  for (const invalid of ["NaN", "Infinity", "-Infinity", "-0.5"]) {
    await assert.rejects(db.query("select public.pricing_research_reserve($1, $2, 4)", [a, invalid]));
    await assert.rejects(db.query("select public.pricing_research_reserve($1, 2, $2)", [a, invalid]));
  }
  assert.equal(await client(db).reserve(a, 2, 4), "reserved");
  for (const invalid of ["NaN", "Infinity", "-Infinity", "-0.5"]) {
    await assert.rejects(db.query("select public.pricing_research_settle($1, $2)", [a, invalid]));
  }
  assert.equal(await balance(db), "2");
});

test("reopening a private database retains unresolved and settled keys and stores only budget fields", async () => {
  const temp = await realpath(tmpdir());
  const directory = await mkdtemp(join(temp, "xray-p09-store-"));
  let disk = new PGlite(directory);
  try {
    await disk.exec(migration);
    const first = client(disk);
    assert.equal(await first.reserve(a, 2, 4), "reserved");
    assert.equal(await first.reserve(b, 2, 4), "reserved");
    await first.settle(b, 0);
    await disk.close();
    disk = new PGlite(directory);
    await disk.exec(migration);
    const reopened = client(disk);
    assert.equal(await reopened.reserve(a, 2, 4), "duplicate");
    assert.equal(await reopened.reserve(b, 2, 4), "duplicate");
    assert.equal(await reopened.reserve(c, 1, 2), "exhausted");
    const persisted = await disk.query<{ request_key: string; reserved_credits: string; actual_credits: string | null }>(
      "select * from pricing_research_budget_requests order by request_key",
    );
    assert.deepEqual(persisted.rows, [
      { request_key: a, reserved_credits: "2", actual_credits: null },
      { request_key: b, reserved_credits: "2", actual_credits: "0" },
    ].sort((x, y) => x.request_key.localeCompare(y.request_key)));
    await reopened.settle(a, 1.25);
    assert.equal(await balance(disk), "1.25");
    assert.equal(await reopened.reserve(c, 0.75, 2), "reserved");
  } finally {
    await disk.close();
    const owned = await realpath(directory);
    assert.equal(dirname(owned), temp);
    assert.ok(basename(owned).startsWith("xray-p09-store-"));
    await rm(owned, { recursive: true });
  }
});
