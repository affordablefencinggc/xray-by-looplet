import test from "node:test";
import assert from "node:assert/strict";
import {
  SELECTED_TRADE_KEY,
  TRADE_DEFINITIONS,
  TRADE_IDS,
  filterByTrade,
  formatTradeLabel,
  getRelevantWorksheets,
  getRelevantWorkspaceModes,
  isTradeId,
  isWorkflowRelevantToTrade,
  normalizeTradeId,
  readSelectedTrade,
  writeSelectedTrade,
  type TradeId,
} from "./tradeFilter.ts";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    dump: () => Object.fromEntries(data.entries()),
  };
}

test("trade definitions cover all required trades, default to residential-builder, and persist under xray:selected-trade:v1", () => {
  for (const required of [
    "all",
    "residential-builder",
    "quantity-surveying",
    "architect",
    "structural",
    "civil",
    "mep",
    "roofing",
    "electrical",
    "plumbing",
    "hvac",
    "fire",
  ] satisfies TradeId[]) {
    assert.ok(TRADE_IDS.includes(required), `${required} is in TRADE_IDS`);
    assert.ok(TRADE_DEFINITIONS.some((def) => def.id === required), `${required} has a definition`);
    assert.equal(isTradeId(required), true);
  }
  assert.equal(isTradeId("fencing"), false, "Fencing / Trade Contractor is removed from the trade switcher");

  const storage = memoryStorage();
  assert.equal(readSelectedTrade(storage), "residential-builder", "starts off as Builder");
  writeSelectedTrade("quantity-surveying", storage, undefined);
  assert.equal(storage.dump()[SELECTED_TRADE_KEY], "quantity-surveying");
  assert.equal(readSelectedTrade(storage), "quantity-surveying");

  writeSelectedTrade("architect", storage, undefined);
  assert.equal(readSelectedTrade(storage), "architect");

  // Unknown, corrupted, or legacy fencing storage safely falls back to Builder
  const bad = memoryStorage({ [SELECTED_TRADE_KEY]: "nonexistent-trade" });
  assert.equal(readSelectedTrade(bad), "residential-builder");
  assert.equal(normalizeTradeId("fencing"), "residential-builder");
  assert.equal(normalizeTradeId("QS"), "quantity-surveying");
  assert.equal(normalizeTradeId("builder"), "residential-builder");
  assert.equal(formatTradeLabel("quantity-surveying"), "Estimator / Quantity Surveyor");
});

test("workspace mode & workflow relevance filtering hides unrelated modes unless showAll is set", () => {
  const qsModes = getRelevantWorkspaceModes("quantity-surveying");
  assert.ok(qsModes.includes("sheets"));
  assert.ok(qsModes.includes("measure"));
  assert.ok(qsModes.includes("cost"));
  assert.ok(!qsModes.includes("render"), "quantity surveyor does not default to AI renders");
  assert.equal(isWorkflowRelevantToTrade("quantity-surveying", "Takeoff"), true);
  assert.equal(isWorkflowRelevantToTrade("quantity-surveying", "Estimate"), true);
  assert.equal(isWorkflowRelevantToTrade("quantity-surveying", "Design"), false);
  assert.equal(isWorkflowRelevantToTrade("quantity-surveying", "Design", true), true);

  const architectModes = getRelevantWorkspaceModes("architect");
  assert.ok(architectModes.includes("sketch"));
  assert.ok(architectModes.includes("model"));
  assert.ok(architectModes.includes("render"));
  assert.ok(architectModes.includes("measure"), "architect keeps Takeoff visible for quantity checks");
  assert.ok(architectModes.includes("cost"), "architect keeps Estimate visible for project pricing");
  assert.equal(isWorkflowRelevantToTrade("architect", "Design"), true);
  assert.equal(isWorkflowRelevantToTrade("architect", "Visualise"), true);
  assert.equal(isWorkflowRelevantToTrade("architect", "Takeoff"), true);
  assert.equal(isWorkflowRelevantToTrade("architect", "Estimate"), true);

  const allModes = getRelevantWorkspaceModes("quantity-surveying", true);
  assert.ok(allModes.includes("sketch") && allModes.includes("render") && allModes.includes("cost"));
});

test("worksheets and generic items filter and prioritize deterministically by trade", () => {
  const mepWorksheets = getRelevantWorksheets("mep").map((w) => w.id);
  assert.deepEqual(mepWorksheets, ["electrical", "plumbing", "hvac", "fire", "quantity-surveying"]);

  const roofingWorksheets = getRelevantWorksheets("roofing").map((w) => w.id);
  assert.equal(roofingWorksheets[0], "roofing");
  assert.ok(getRelevantWorksheets("roofing", true).length > roofingWorksheets.length);

  const items: { id: string; trades: TradeId[] }[] = [
    { id: "universal", trades: ["all"] },
    { id: "arch", trades: ["architect"] },
    { id: "elec", trades: ["electrical"] },
    { id: "qs", trades: ["quantity-surveying"] },
  ];

  const qsFiltered = filterByTrade(items, "quantity-surveying", (item) => item.trades).map((i) => i.id);
  assert.deepEqual(qsFiltered, ["qs", "universal"]);

  // MEP parent matches electrical, plumbing, hvac, fire items before universal items
  const mepFiltered = filterByTrade(items, "mep", (item) => item.trades).map((i) => i.id);
  assert.deepEqual(mepFiltered, ["elec", "universal"]);

  // showAll retains every item while still putting direct matches first
  const qsPrioritized = filterByTrade(items, "quantity-surveying", (item) => item.trades, { showAll: true }).map((i) => i.id);
  assert.deepEqual(qsPrioritized, ["qs", "universal", "arch", "elec"]);
});
