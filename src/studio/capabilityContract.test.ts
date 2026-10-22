import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { CAPABILITY_CONTRACT, VERIFIED_BUILD_ID } from "./capabilityContract.ts";

const record = readFileSync(new URL("../../LATEST-VERIFIED-BUILD.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const register = readFileSync(new URL("../../PROFESSIONAL-A-Z-CHECKLIST.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("Z-13 capability contract shown in the app", () => {
  it("names the same build as the verified build record, so a newer build forces this page to be updated", () => {
    assert.ok(record.includes("Build **" + VERIFIED_BUILD_ID + "**"), "the build record names build " + VERIFIED_BUILD_ID);
    assert.equal(CAPABILITY_CONTRACT.buildId, VERIFIED_BUILD_ID);
  });

  it("every limit it quotes from the build record is still in that record", () => {
    const lower = record.toLowerCase();
    for (const limit of CAPABILITY_CONTRACT.limits.filter((entry) => entry.source === "LATEST-VERIFIED-BUILD.md")) {
      const quoted = limit.text.toLowerCase().split(" (")[0];
      assert.ok(lower.includes(quoted), "limit missing from the build record: " + limit.text);
    }
  });

  it("every limit it quotes from a register row is still in that row", () => {
    for (const limit of CAPABILITY_CONTRACT.limits.filter((entry) => entry.source.startsWith("register row "))) {
      const id = limit.source.replace("register row ", "");
      const row = register.split("\n").find((line) => line.startsWith("- [ ] **" + id + " ") || line.startsWith("- [x] **" + id + " "));
      assert.ok(row, "missing register row " + id);
      assert.ok(row.includes("Windows desktop only"), id + " still says Windows desktop only");
      assert.ok(row.includes("unavailable result"), id + " still says other platforms return an unavailable result");
    }
  });

  it("states a verification status for every platform and never claims an untested one", () => {
    assert.ok(CAPABILITY_CONTRACT.platforms.length >= 4);
    for (const platform of CAPABILITY_CONTRACT.platforms) assert.ok(platform.status.length > 0 && platform.detail.length > 0);
    for (const untested of ["Installed application (the normal shortcut)", "macOS and Linux"]) {
      const platform = CAPABILITY_CONTRACT.platforms.find((entry) => entry.name === untested);
      assert.ok(platform, untested + " is listed");
      assert.ok(platform.status.startsWith("Not "), untested + " must not read as verified");
    }
    assert.ok(record.includes("separately packaged, tested executable"));
    assert.ok(record.includes("normal installed app and its shortcut were not replaced"));
  });
});
