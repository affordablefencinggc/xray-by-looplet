import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { busyReasons, setBusy } from "./busyIndicator.ts";

describe("busy indicator", () => {
  it("is busy while any reason is set and idle when all are cleared", () => {
    assert.deepEqual(busyReasons(), []);
    setBusy("trace", true);
    setBusy("hydration", true);
    assert.deepEqual(busyReasons(), ["hydration", "trace"]);
    setBusy("trace", false);
    assert.deepEqual(busyReasons(), ["hydration"]);
    setBusy("hydration", false);
    assert.deepEqual(busyReasons(), []);
  });

  it("reporting twice or clearing something never set cannot leave it stuck on", () => {
    setBusy("trace", true);
    setBusy("trace", true);
    setBusy("trace", false);
    assert.deepEqual(busyReasons(), [], "one clear is enough");
    setBusy("never-set", false);
    assert.deepEqual(busyReasons(), []);
  });
});
