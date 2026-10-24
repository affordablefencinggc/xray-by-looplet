import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { STALE_HOURS, ageHours, claim, conflicts, describe, emptyBoard, normalise, overlaps, release } from "./board.mjs";

test("a path collides with itself, with a folder that contains it and with a file inside it, but not with a sibling", () => {
  assert.equal(overlaps("src/a.ts", "src/a.ts"), true);
  assert.equal(overlaps("src/studio/pricing/priceBooks.ts", "src/studio/pricing"), true);
  assert.equal(overlaps("src/studio/pricing/", "src/studio/pricing/priceBooks.ts"), true);
  assert.equal(overlaps("src/studio/pricing", "src/studio/pricingExtra/x.ts"), false);
  assert.equal(overlaps("src/a.ts", "src/b.ts"), false);
  assert.equal(overlaps("", "src/a.ts"), false);
});

test("paths are compared with forward slashes and no leading dot-slash or trailing slash", () => {
  assert.equal(normalise(".\\src\\studio\\"), "src/studio");
  assert.equal(overlaps("src\\studio\\a.ts", "./src/studio/"), true);
});

test("a chat's own claim never blocks it, another chat's claim does, and the message names who and why", () => {
  const first = claim(emptyBoard(), { chat: "chat-a", paths: ["src/studio/pricing/"], plan: "re-prove the pricing rows", branch: "feature/pricing", now: "2026-10-24T00:00:00Z" });
  assert.equal(first.ok, true);
  assert.deepEqual(conflicts(first.board, "chat-a", ["src/studio/pricing/priceBooks.ts"]), []);
  const clash = conflicts(first.board, "chat-b", ["src/studio/pricing/priceBooks.ts", "src/other.ts"]);
  assert.equal(clash.length, 1);
  assert.equal(clash[0].chat, "chat-a");
  assert.equal(clash[0].plan, "re-prove the pricing rows");
  assert.equal(clash[0].branch, "feature/pricing");
});

test("a claim that would collide is refused and leaves the board as it was", () => {
  const first = claim(emptyBoard(), { chat: "chat-a", paths: ["src/a.ts"], plan: "x" });
  const second = claim(first.board, { chat: "chat-b", paths: ["src/a.ts", "src/c.ts"], plan: "y" });
  assert.equal(second.ok, false);
  assert.deepEqual(second.board, first.board);
  assert.equal(second.clash[0].chat, "chat-a");
});

test("a claim needs a chat, paths and a plan that says something", () => {
  assert.throws(() => claim(emptyBoard(), { chat: "", paths: ["a"], plan: "x" }), /--chat/);
  assert.throws(() => claim(emptyBoard(), { chat: "c", paths: [], plan: "x" }), /--paths/);
  assert.throws(() => claim(emptyBoard(), { chat: "c", paths: ["a"], plan: "   " }), /--plan/);
});

test("claiming more files adds to the chat's claim instead of replacing it", () => {
  const one = claim(emptyBoard(), { chat: "chat-a", paths: ["src/a.ts"], plan: "x" });
  const two = claim(one.board, { chat: "chat-a", paths: ["src/b.ts", "src/a.ts"], plan: "x more" });
  assert.equal(two.ok, true);
  assert.deepEqual(two.board.claims[0].paths, ["src/a.ts", "src/b.ts"]);
  assert.equal(two.board.claims.length, 1);
});

test("release drops everything for a chat, or just the named paths, and removes an empty claim", () => {
  const board = claim(claim(emptyBoard(), { chat: "chat-a", paths: ["src/a.ts", "src/b.ts"], plan: "x" }).board, { chat: "chat-b", paths: ["src/c.ts"], plan: "y" }).board;
  assert.deepEqual(release(board, "chat-a", ["src/a.ts"]).claims[0].paths, ["src/b.ts"]);
  assert.equal(release(board, "chat-a").claims.length, 1);
  assert.equal(release(board, "chat-a").claims[0].chat, "chat-b");
  assert.deepEqual(release(emptyBoard(), "nobody"), { claims: [] });
});

test("a claim older than the stale limit is flagged so the next chat messages instead of assuming", () => {
  const board = claim(emptyBoard(), { chat: "chat-a", paths: ["src/a.ts"], plan: "x", now: "2026-10-24T00:00:00Z" }).board;
  const soon = Date.parse("2026-10-24T01:00:00Z"), late = Date.parse("2026-10-24T00:00:00Z") + (STALE_HOURS + 1) * 3_600_000;
  assert.ok(ageHours("2026-10-24T00:00:00Z", soon) < STALE_HOURS);
  assert.ok(!/STALE/.test(describe(board, soon)));
  assert.match(describe(board, late), /STALE/);
});

test("the command line shares one board file, refuses a colliding claim with exit 1, and a check agrees", () => {
  const dir = mkdtempSync(join(tmpdir(), "xray-board-test-"));
  const run = (...args) => spawnSync("node", ["scripts/coord/board.mjs", ...args], { encoding: "utf8", env: { ...process.env, XRAY_COORD_DIR: dir } });
  try {
    assert.equal(run("claim", "--chat", "chat-a", "--paths", "src/x/", "--plan", "work on x").status, 0);
    const clash = run("claim", "--chat", "chat-b", "--paths", "src/x/y.ts", "--plan", "also x");
    assert.equal(clash.status, 1);
    assert.match(clash.stdout, /WAIT/);
    assert.match(clash.stdout, /chat-a/);
    assert.equal(run("check", "--chat", "chat-b", "--paths", "src/x/y.ts").status, 1);
    assert.equal(run("check", "--chat", "chat-a", "--paths", "src/x/y.ts").status, 0);
    assert.equal(run("check", "--chat", "chat-b", "--paths", "src/elsewhere.ts").status, 0);
    assert.equal(run("release", "--chat", "chat-a").status, 0);
    assert.equal(run("check", "--chat", "chat-b", "--paths", "src/x/y.ts").status, 0);
    assert.match(run("status").stdout, /No chat has claimed anything/);
    assert.equal(run("bogus").status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
