import assert from "node:assert/strict";
import { test } from "node:test";
import { start } from "./clients.mjs";

test("a budget of two must prevent a second worker from dispatching a different two-credit request while the first is held", async () => {
  const a = await start("request-worker.mjs", ["stock"]), b = await start("request-worker.mjs", ["stock"]);
  try {
    const first = a.call("post", { id: "unique-a", hold: true });
    await first.waitForDispatch();
    const second = await b.call("post", { id: "unique-b", usage: 0 }).done;
    first.release(); await first.done;
    assert.deepEqual([second.status, second.dispatches], [429, 0]);
  } finally { await Promise.all([a.stop(), b.stop()]); }
});

test("a completed request ID with missing usage must refuse a second provider dispatch after a real process restart", async () => {
  const original = await start("request-worker.mjs", ["stock"]);
  try {
    const first = await original.call("post", { id: "same" }).done;
    assert.equal(first.actual, null);
  } finally { await original.stop(); }
  const reopened = await start("request-worker.mjs", ["stock"]);
  try {
    const retry = await reopened.call("post", { id: "same", usage: 1 }).done;
    assert.deepEqual([retry.status, retry.dispatches], [409, 0]);
  } finally { await reopened.stop(); }
});
