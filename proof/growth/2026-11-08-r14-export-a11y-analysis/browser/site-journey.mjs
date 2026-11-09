// Journey E: the Looplet site on Visualise > Renders: import a synthetic 3D site, generate the AI visualisation (the image service is a route answering with synthetic
// images), reach "Download visualisation" by Tab, press Enter, read the file. Also the site preview canvas: is it reachable and operable from the keyboard?
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { dragOn, modelPixels, scrollCanvasIntoView } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { axNodesIn, visible } from "./ax.mjs";
import { activeInfo, openVisualiseTab, pillow, saveDownload, tabUntil, tryReadPng } from "./common.mjs";
import { pixelSummary, sha256 } from "./png-tools.mjs";

const fx = (name) => readFileSync(join(import.meta.dirname, "..", "fixtures", name));
const PROVENANCE = "AI-generated visualisation of the captured 3D view; not a measurement, geometry-verification or compliance claim.";

/** A minimal valid GLB site: a 40 m ground square and a 6 x 4 x 6 m box, one material, the looplet.site/v1 scene extras the importer requires. Synthetic. */
export function siteGlb() {
  const v = [-20, 0, -20, 20, 0, -20, 20, 0, 20, -20, 0, 20, -3, 0, -3, 3, 0, -3, 3, 4, -3, -3, 4, -3, -3, 0, 3, 3, 0, 3, 3, 4, 3, -3, 4, 3];
  const idx = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 8, 10, 9, 8, 11, 10, 4, 8, 9, 4, 9, 5, 7, 6, 10, 7, 10, 11, 4, 7, 11, 4, 11, 8, 5, 9, 10, 5, 10, 6];
  const pos = Buffer.from(new Float32Array(v).buffer), ind = Buffer.from(new Uint16Array(idx).buffer), bin = Buffer.concat([pos, ind]);
  const json = JSON.stringify({ asset: { version: "2.0" }, scene: 0,
    scenes: [{ nodes: [0], extras: { loopletSite: { schema: "looplet.site/v1", address: "Synthetic test site", center: [153, -27], coordinateSystem: { unit: "metre", verticalScale: 1, verticalDatum: "synthetic" }, terrain: { source: { label: "Synthetic" } }, notes: [] } } }],
    nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }], materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.2, 0.45, 0.25, 1], metallicFactor: 0, roughnessFactor: 1 } }],
    buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length, target: 34962 }, { buffer: 0, byteOffset: pos.length, byteLength: ind.length, target: 34963 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 12, type: "VEC3", min: [-20, 0, -20], max: [20, 4, 20] }, { bufferView: 1, componentType: 5123, count: idx.length, type: "SCALAR" }] });
  const jsonBytes = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4, " ")), binBytes = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const total = 12 + 8 + jsonBytes.length + 8 + binBytes.length, out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonBytes.length, 12); out.writeUInt32LE(0x4e4f534a, 16); jsonBytes.copy(out, 20);
  const o = 20 + jsonBytes.length; out.writeUInt32LE(binBytes.length, o); out.writeUInt32LE(0x004e4942, o + 4); binBytes.copy(out, o + 8);
  return out;
}

export async function siteJourney({ page, check, observe, group, shot, outDir }) {
  const mode = { current: "png" };
  const kinds = { png: ["render-fixture.png", "image/png"], jpeg: ["render-fixture.jpg", "image/jpeg"] };
  await page.route("**/api/render-ai", async (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ json: { provider: "Gemini", model: "gemini-fixture-image", configured: true, available: true, message: "Synthetic fixture" } });
    const raw = req.postData(), body = JSON.parse(raw), [file, mime] = kinds[mode.current];
    return route.fulfill({ json: { schema: "xray.render-ai/v1", id: body.requestId, projectId: body.projectId, view: body.view, provider: "Gemini", model: "gemini-fixture-image", promptUsed: "Synthetic fixture prompt", text: null,
      image: { mimeType: mime, data: fx(file).toString("base64") }, sourceImageSha256: body.image.sha256, requestDigest: createHash("sha256").update(Buffer.from(raw)).digest("hex"), createdAt: new Date().toISOString(), provenance: PROVENANCE } });
  });
  await openVisualiseTab(page, "Renders");
  await group("E-import", async () => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByText("Import 3D site", { exact: true }).click()]);
    await chooser.setFiles({ name: "Synthetic site.glb", mimeType: "model/gltf-binary", buffer: siteGlb() });
    await page.waitForFunction(() => /Site ready/.test(document.body.innerText), null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const canvas = await page.evaluate(() => { const c = document.querySelector(".render-workspace canvas"); const r = c?.getBoundingClientRect(); return c ? { w: c.width, h: c.height, cssW: Math.round(r.width), tabIndex: c.tabIndex, ariaLabel: c.getAttribute("aria-label"), role: c.getAttribute("role") } : null; });
    check("E:site-preview-canvas-is-drawn", !!canvas && canvas.w > 100 && canvas.h > 100, `canvas ${canvas?.w}x${canvas?.h}`);
    await shot(page, "site-preview", "the imported synthetic site in its 3D preview");
    // The preview canvas: by Tab, named and described in the accessibility tree, driven by the shared orbit keys, Home returns to the opening view, drag still works.
    const sel = ".render-workspace canvas";
    await scrollCanvasIntoView(page, sel);
    const m = () => modelPixels(page, sel, { tolerance: 40 });
    const m0 = await m();
    check("E:site-model-is-in-the-preview", !!m0.box && m0.count > 2000, `${m0.count} model pixels, box ${m0.box ? `${m0.box.x0},${m0.box.y0}-${m0.box.x1},${m0.box.y1}` : "none"} in ${m0.w}x${m0.h}`);
    await page.evaluate(() => { document.activeElement?.blur?.(); });
    await page.locator("body").evaluate(() => { const s = document.createElement("span"); s.tabIndex = 0; s.id = "__o"; document.body.prepend(s); s.focus(); window.scrollTo(0, 0); });
    let reached = -1;
    for (let i = 1; i <= 120 && reached < 0; i++) { await page.keyboard.press("Tab"); if (await page.evaluate(() => document.activeElement?.tagName === "CANVAS")) reached = i; }
    await page.evaluate(() => document.getElementById("__o")?.remove());
    check("E:site-preview-canvas-is-reached-by-tab", reached > 0, reached > 0 ? `${reached} Tab presses from the top of the page` : "120 Tab presses from the top of the page never put keyboard focus on the site preview canvas");
    if (reached > 0) {
      const info = await activeInfo(page);
      check("E:site-preview-canvas-shows-a-focus-indicator", info.outline && info.onScreen, `outline/shadow ${info.outline}, on screen ${info.onScreen}`);
      const ax = visible((await axNodesIn(page, sel)).nodes)[0];
      check("E:ax-site-preview-has-role-name-and-keyboard-description", !!ax && ax.role === "application" && ax.name.includes("3D site preview") && /arrow keys pan/i.test(ax.description) && ax.focusable, ax ? `role ${ax.role}; name "${ax.name}"; description "${ax.description.slice(0, 80)}"; focusable ${ax.focusable}` : "no accessibility node for the canvas");
      await shot(page, "site-preview-focused", "the site preview canvas has keyboard focus");
      const press = async (key, times = 1) => { for (let i = 0; i < times; i++) { await page.keyboard.press(key); await page.waitForTimeout(30); } await page.waitForTimeout(500); };
      await press("ArrowLeft", 6); const kLeft = await m();
      check("E:site-arrow-left-pans", !!kLeft.box && Math.abs(kLeft.box.cx - m0.box.cx) >= 8, `centre x ${Math.round(m0.box.cx)} -> ${Math.round(kLeft.box?.cx ?? -1)}`);
      await press("Shift+ArrowLeft", 6); const kOrbit = await m();
      check("E:site-shift-arrow-orbits", kOrbit.hash !== kLeft.hash, `image hash ${kLeft.hash} -> ${kOrbit.hash}`);
      await press("Home"); const kHome = await m();
      check("E:site-home-returns-to-the-opening-view", kHome.hash === m0.hash, `image hash ${m0.hash} at opening, ${kHome.hash} after Home`);
      // Each zoom is judged against the view just before it, so a check tests the zoom key and nothing else (not Home).
      const area = (k) => (k.box ? k.box.bw * k.box.bh : 0);
      const zBefore = await m(); await press("+", 3); const kIn = await m();
      check("E:site-plus-zooms-in", area(kIn) > area(zBefore) * 1.3, `box area ${area(zBefore)} -> ${area(kIn)}`);
      const zOutBefore = await m(); await press("-", 3); const kOut = await m();
      check("E:site-minus-zooms-out", area(kOut) < area(zOutBefore) * 0.8, `box area ${area(zOutBefore)} -> ${area(kOut)}`);
      await press("Home");
      await page.keyboard.press("Tab"); await page.waitForTimeout(200);
      check("E:site-preview-is-not-a-keyboard-trap", (await page.evaluate(() => document.activeElement?.tagName)) !== "CANVAS", "Tab moves focus on from the canvas");
    }
    const before = await m(); await dragOn(page, sel, 120, 30); const after = await m();
    check("E:site-mouse-drag-still-orbits", after.hash !== before.hash, `image hash ${before.hash} -> ${after.hash} after a real pointer drag`);
  });

  for (const [label, format, ext] of [["png", "png", "png"], ["jpeg", "jpeg", "jpg"]]) {
    await group("E-generate-" + label, async () => {
      mode.current = format;
      await page.getByRole("button", { name: "Generate AI visualisation" }).click();
      await page.locator('img[alt="AI visualisation of the imported site"]').waitFor({ timeout: 60000 });
      await page.waitForTimeout(800);
      const img = await page.evaluate(() => { const i = document.querySelector('img[alt="AI visualisation of the imported site"]'); const r = i.getBoundingClientRect(); return { w: i.naturalWidth, h: i.naturalHeight, cssW: Math.round(r.width), inside: r.right <= innerWidth + 1 && r.left >= -1 }; });
      check(`E:${label}:picture-decodes-and-is-visible`, img.w === 640 && img.h === 480 && img.cssW > 100 && img.inside, `natural ${img.w}x${img.h}, shown ${img.cssW}px wide, inside the screen ${img.inside}`);
      await shot(page, "site-visualisation-" + label, "the AI visualisation of the imported site (" + label + ")");
      const tabs = await tabUntil(page, { tag: "A", label: "Download visualisation" });
      check(`E:${label}:download-visualisation-is-reached-by-tab`, tabs > 0, `${tabs} Tab presses from the top of the page`);
      const info = await activeInfo(page);
      check(`E:${label}:download-shows-a-focus-indicator-and-is-on-screen`, info.outline && info.onScreen, `outline/shadow ${info.outline}, on screen ${info.onScreen}`);
      const ax = visible((await axNodesIn(page, "body")).nodes).find((n) => n.role === "link" && n.name.trim() === "Download visualisation");
      check(`E:${label}:ax-link-is-named-and-focusable`, !!ax && ax.focusable, JSON.stringify(ax));
      const file = await saveDownload(page, outDir, () => page.keyboard.press("Enter"), { wait: 30000, rename: `site-visualisation-${label}.bin` });
      const fixture = fx(kinds[format][0]);
      check(`E:${label}:file-is-exactly-what-the-service-returned`, sha256(file.bytes) === sha256(fixture), `${file.name}, ${file.bytes.length} bytes, sha256 ${sha256(file.bytes).slice(0, 16)} vs provider ${sha256(fixture).slice(0, 16)}`);
      const pil = pillow(file.path, 50), real = pil.format;
      check(`E:${label}:pillow-reads-the-file`, pil.size.join("x") === "640x480", `Pillow ${pil.pillow}: ${pil.format} ${pil.size.join("x")}`);
      if (format === "png") { const { png, error } = tryReadPng(file.bytes); check("E:png:own-reader-accepts-the-png", !!png, error ?? `every chunk CRC valid, ${png?.width}x${png?.height}`); }
      check(`E:${label}:file-name-matches-the-image-type`, file.name === `site-visualisation.${ext}`, `downloaded as ${file.name}; the bytes are a ${real} file, so the name should end .${ext}`);
    });
  }
}
