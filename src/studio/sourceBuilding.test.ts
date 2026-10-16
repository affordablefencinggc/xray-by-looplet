import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { BUILDING_CATALOG, parseSourceBuilding, sourceBytesMatch, fetchBuildingBytes } from "./sourceBuilding.ts";

const fixture = JSON.parse(
  await readFile(
    new URL("../../public/models/ruffles/source-building.json", import.meta.url),
    "utf8",
  ),
);
test("real source geometry validates and original PDF bytes match, not caller-supplied flags", async () => {
  const scene = parseSourceBuilding(fixture),
    bytes = new Uint8Array(
      await readFile(new URL("../../public/models/ruffles/source.pdf", import.meta.url)),
    );
  assert.equal(await sourceBytesMatch(scene, bytes, scene.source.sha256), true);
  const changed = bytes.slice();
  changed[200] ^= 1;
  assert.equal(await sourceBytesMatch(scene, changed, scene.source.sha256), false);
  assert.equal(await sourceBytesMatch(scene, bytes, "0".repeat(64)), false);
  assert.equal(await sourceBytesMatch(scene, new Uint8Array(), scene.source.sha256), false);
  assert.equal(
    await sourceBytesMatch(scene, new Uint8Array(100 * 1024 * 1024 + 1), scene.source.sha256),
    false,
  );
});
test("rejects invalid source geometry before any GPU allocation", () => {
  for (const mutate of [
    (s: any) => (s.objects = []),
    (s: any) => (s.schema = "future"),
    (s: any) => (s.objects[0].positions[0] = NaN),
    (s: any) => (s.objects[0].indices[0] = 999999),
    (s: any) => (s.objects[1].id = s.objects[0].id),
    (s: any) => (s.objects[0].sourceRefs[0].page = 999),
    (s: any) => (s.objects[0].sourceRefs[0].region = [-1, 0, 20, 20]),
    (s: any) => (s.sourceSheets[0].image = "https://example.com/source.png"),
    (s: any) => (s.objects[0].level = "undocumented"),
    (s: any) => (s.objects[0].material = "missing"),
  ]) {
    const altered = structuredClone(fixture);
    mutate(altered);
    assert.throws(() => parseSourceBuilding(altered));
  }
});
test("source stream size gate applies to declared length and actual streamed bytes", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(new Uint8Array(4), { headers: { "content-length": "100" } });
    await assert.rejects(fetchBuildingBytes("/test", 5), /size/);
    globalThis.fetch = async () => new Response(new Uint8Array(10));
    await assert.rejects(fetchBuildingBytes("/test", 5), /size/);
    globalThis.fetch = async () => new Response(new Uint8Array([1, 2, 3]));
    assert.deepEqual(await fetchBuildingBytes("/test", 5), new Uint8Array([1, 2, 3]));
  } finally {
    globalThis.fetch = original;
  }
});
test("Wardoo catalog entry parses its pinned interactive scene without publishing source pages or PDF", async () => {
  const entry = BUILDING_CATALOG.find((item) => item.id === "wardoo");
  assert.ok(entry);
  assert.equal(entry.sha256, "79126aaa2a59dfb835d840e9cbfb97225b2d905046ed6505db27aaabc191f59a");
  assert.equal("sourceUrl" in entry, false);
  const raw = JSON.parse(await readFile(new URL(`../../public${entry.sceneUrl}`, import.meta.url), "utf8"));
  const scene = parseSourceBuilding(raw);
  assert.equal(scene.source.sha256, entry.sha256);
  assert.equal(scene.summary.floors, 1);
  assert.ok(scene.objects.some((item) => item.category === "roof"));
  assert.ok(scene.objects.some((item) => item.category === "window"));
  assert.ok(scene.objects.some((item) => item.category === "room"));
  assert.ok(scene.sourceSheets.every((sheet) => sheet.image === undefined));
});
