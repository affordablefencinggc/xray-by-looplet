import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "document-preview-test-"));
const compiledPath = join(compiledDir, "DocumentPreview.cjs");
const source = readFileSync(join(here, "DocumentPreview.tsx"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
  fileName: "DocumentPreview.tsx",
}).outputText;
writeFileSync(compiledPath, compiled);
writeFileSync(join(compiledDir, "documentViewport.js"), ts.transpileModule(readFileSync(join(here,"documentViewport.ts"),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText);
writeFileSync(join(compiledDir, "blobUrlRelease.js"), ts.transpileModule(readFileSync(join(here,"blobUrlRelease.ts"),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText);
const require = createRequire(import.meta.url);
const { dxfToSvgGeometry } = require(compiledPath) as typeof import("./DocumentPreview");

after(() => rmSync(compiledDir, { recursive: true, force: true }));

const wrapEntities = (entities: string) => `0\nSECTION\n2\nENTITIES\n${entities}\n0\nENDSEC\n0\nEOF\n`;

describe("DXF document preview geometry", () => {
  it("converts LINE and closed LWPOLYLINE entities into bounded SVG paths", () => {
    const dxf = wrapEntities([
      "0", "LINE", "10", "0", "20", "0", "11", "10", "21", "5",
      "0", "LWPOLYLINE", "70", "1", "10", "0", "20", "0", "10", "4", "20", "0", "10", "4", "20", "3",
    ].join("\n"));
    const geometry = dxfToSvgGeometry(dxf);

    assert.ok(geometry);
    assert.equal(geometry.entityCount, 2);
    assert.equal(geometry.pointCount, 5);
    assert.equal(geometry.paths[0].closed, false);
    assert.equal(geometry.paths[1].closed, true);
    assert.match(geometry.paths[1].d, / Z$/);
    assert.match(geometry.viewBox, /^0 0 [\d.]+ [\d.]+$/);
    assert.doesNotMatch(geometry.paths.map((path) => path.d).join(""), /[<>"']/);
  });

  it("reads classic POLYLINE and VERTEX sequences from Uint8Array bytes", () => {
    const dxf = wrapEntities([
      "0", "POLYLINE", "70", "1",
      "0", "VERTEX", "10", "1", "20", "2",
      "0", "VERTEX", "10", "5", "20", "2",
      "0", "VERTEX", "10", "5", "20", "8",
      "0", "SEQEND",
    ].join("\n"));
    const geometry = dxfToSvgGeometry(new TextEncoder().encode(dxf));

    assert.ok(geometry);
    assert.equal(geometry.entityCount, 1);
    assert.equal(geometry.pointCount, 3);
    assert.equal(geometry.paths[0].closed, true);
    assert.match(geometry.paths[0].d, /^M /);
  });

  it("fails closed for malformed or unsupported ASCII DXF content", () => {
    assert.equal(dxfToSvgGeometry("not a dxf"), null);
    assert.equal(dxfToSvgGeometry(wrapEntities("0\nCIRCLE\n10\n5\n20\n5\n40\n2")), null);
    assert.equal(dxfToSvgGeometry(wrapEntities("0\nLINE\n10\nNaN\n20\n0\n11\n4\n21\n4")), null);
  });
});

// A rendered page's blob: URL and the image that shows it (blobUrlRelease.ts). The fake image loads or fails when told to, like an <img> whose request is in flight.
class FakeImage extends EventTarget {
  complete = false;
  src: string;
  constructor(src: string) { super(); this.src = src; }
  getAttribute(name: string) { return name === "src" ? this.src : null; }
  show(src: string) { this.src = src; this.complete = false; }
  finish(how: "load" | "error") { this.complete = true; this.dispatchEvent(new Event(how)); }
}

describe("a page's blob: URL is revoked only once no image is still loading it", async () => {
  const { createBlobUrlRelease } = await import("./blobUrlRelease.ts");
  const setUp = () => { const revoked: string[] = []; return { revoked, urls: createBlobUrlRelease((url) => revoked.push(url)) }; };

  it("T-09: the image is removed still loading and the clean-up releases its URL; the URL is revoked when the image loads, not before", () => {
    const { revoked, urls } = setUp();
    const image = new FakeImage("blob:page-1");
    urls.watch(image as unknown as HTMLImageElement, "blob:page-1");
    urls.release("blob:page-1");
    assert.deepEqual(revoked, [], "revoking now would fail the image's load (net::ERR_FILE_NOT_FOUND)");
    assert.equal(urls.held(), 1);
    image.finish("load");
    assert.deepEqual(revoked, ["blob:page-1"]);
    assert.equal(urls.held(), 0);
  });

  it("a failed load also lets the URL go, and a URL no image is loading is revoked at once", () => {
    const { revoked, urls } = setUp();
    const failing = new FakeImage("blob:page-2");
    urls.watch(failing as unknown as HTMLImageElement, "blob:page-2");
    urls.release("blob:page-2");
    failing.finish("error");
    urls.release("blob:never-shown");
    const loaded = new FakeImage("blob:page-3");
    loaded.complete = true;
    urls.watch(loaded as unknown as HTMLImageElement, "blob:page-3");
    urls.release("blob:page-3");
    assert.deepEqual(revoked, ["blob:page-2", "blob:never-shown", "blob:page-3"]);
  });

  it("an image given another URL stops holding the old one, whose load the browser abandons, and holds the new one", () => {
    const { revoked, urls } = setUp();
    const image = new FakeImage("blob:old");
    urls.watch(image as unknown as HTMLImageElement, "blob:old");
    image.show("blob:new");
    urls.watch(image as unknown as HTMLImageElement, "blob:new");
    urls.release("blob:old");
    assert.deepEqual(revoked, ["blob:old"]);
    urls.release("blob:new");
    assert.deepEqual(revoked, ["blob:old"], "the new URL is still loading");
    image.finish("load");
    assert.deepEqual(revoked, ["blob:old", "blob:new"]);
  });

  it("watching the same image twice holds the URL once, and two images loading one URL both have to finish", () => {
    const { revoked, urls } = setUp();
    const first = new FakeImage("blob:shared"), second = new FakeImage("blob:shared");
    urls.watch(first as unknown as HTMLImageElement, "blob:shared");
    urls.watch(first as unknown as HTMLImageElement, "blob:shared");
    urls.watch(second as unknown as HTMLImageElement, "blob:shared");
    urls.release("blob:shared");
    first.finish("load");
    assert.deepEqual(revoked, []);
    second.finish("load");
    assert.deepEqual(revoked, ["blob:shared"]);
  });

  it("the preview releases its page URL through the keeper and watches the image that shows it; it never revokes one itself", () => {
    const preview = readFileSync(join(here, "DocumentPreview.tsx"), "utf8");
    assert.match(preview, /const pageUrls = createBlobUrlRelease\(\);/);
    assert.match(preview, /return\(\)=>\{cancelled=true;if\(url\)pageUrls\.release\(url\);/);
    assert.match(preview, /ref=\{\(element\)=>\{sourceImageRef\.current=element;if\(element&&ready\.url\)pageUrls\.watch\(element,ready\.url\);\}\}/);
    assert.doesNotMatch(preview, /URL\.revokeObjectURL/);
  });
});
