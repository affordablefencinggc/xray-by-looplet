// Change only the migration bytes read by this test process. The source on disk stays intact.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";

const migration = new URL("../../../migrations/0001_pricing_research_budget.sql", import.meta.url).href;
const read = fs.readFile.bind(fs);
fs.readFile = async (path, ...options) => {
  const value = await read(path, ...options);
  if (!(path instanceof URL) || path.href !== migration) return value;
  const arm = "accounted_credits - reserved + p_actual";
  assert.equal(value.split(arm).length, 2);
  return value.replace(arm, "accounted_credits");
};
syncBuiltinESMExports();
