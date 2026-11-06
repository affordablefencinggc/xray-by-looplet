import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SITE_PREVIEW_CANVAS_LABEL, siteVisualisationFileName } from "./siteVisualisationFile.ts";

// R-14 (wk-r14, 2026-11-06): the AI visualisation of an imported site was always saved as site-visualisation.png, even when the service returned a JPEG or a
// WebP, so the file's name said one image type and its bytes were another. The name now follows the image type, as the Render page's own download already did.
test("the site visualisation file name follows the image type the service returned", () => {
  assert.equal(siteVisualisationFileName("data:image/png;base64,AAAA"), "site-visualisation.png");
  assert.equal(siteVisualisationFileName("data:image/jpeg;base64,AAAA"), "site-visualisation.jpg");
  assert.equal(siteVisualisationFileName("data:image/webp;base64,AAAA"), "site-visualisation.webp");
});

test("an unreadable or unexpected image address still gets a safe png name", () => {
  assert.equal(siteVisualisationFileName(""), "site-visualisation.png");
  assert.equal(siteVisualisationFileName("data:text/html;base64,PHNjcmlwdD4="), "site-visualisation.png");
  assert.equal(siteVisualisationFileName("https://example.invalid/x.jpg"), "site-visualisation.png");
});

test("the site preview canvas has a name a screen reader can say", () => {
  assert.match(SITE_PREVIEW_CANVAS_LABEL, /3D site preview/);
});

const source = readFileSync(new URL("./SiteImport.tsx", import.meta.url), "utf8");
test("the site preview takes the shared orbit keyboard and the download uses the typed name", () => {
  assert.match(source, /from ["']\.\/orbitKeyboard\.ts["']/);
  assert.match(source, /attachOrbitKeyboard\(\{/);
  assert.match(source, /detachKeys\(\)/);
  assert.match(source, /setAttribute\("aria-label",SITE_PREVIEW_CANVAS_LABEL\)/);
  assert.match(source, /download=\{siteVisualisationFileName\(image\)\}/);
  assert.doesNotMatch(source, /download="site-visualisation\.png"/);
});
