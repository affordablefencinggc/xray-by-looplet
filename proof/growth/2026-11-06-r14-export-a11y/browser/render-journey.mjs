// Journey A: the AI render image on Visualise > Renders, from the assistant tool to the downloaded file, by keyboard.
// Stands in for the PROVIDERS only: /api/assistant-ai (Gemini route, a scripted assistant that calls the app's own tools) and /api/render-ai (the image
// service, answering with synthetic images built here and by Pillow). The app runs its own conversation loop, permission gate, tools, store and page.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openAssistant, send, answerPrompts, call, lastToolResult } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
import { openDesignWorkspace, openDrawing, SYNTHETIC_SVG } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { axNodesIn, unnamedInteractive, visible } from "./ax.mjs";
import { activeInfo, collapseAssistant, openVisualiseTab, pillow, saveDownload, tabUntil, tryReadPng } from "./common.mjs";
import { pixelSummary, sha256 } from "./png-tools.mjs";

const fx = (name) => readFileSync(join(import.meta.dirname, "..", "fixtures", name));
const PROVENANCE = "AI-generated visualisation of the captured 3D view; not a measurement, geometry-verification or compliance claim.";
export const FORMATS = {
  png: { file: "render-fixture.png", mime: "image/png", ext: "png" },
  jpeg: { file: "render-fixture.jpg", mime: "image/jpeg", ext: "jpg" },
  webp: { file: "render-fixture.webp", mime: "image/webp", ext: "webp" },
  large: { file: "render-noise-large.png", mime: "image/png", ext: "png" },
};

/** The two provider routes. `state.mode` picks what the image service answers: png, jpeg, webp, large, over (a response over the app's size limit) or http500. */
export async function installProviders(page, state) {
  state.calls = []; state.turns = [];
  await page.route("**/api/render-ai", async (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ json: { provider: "Gemini", model: "gemini-fixture-image", configured: true, available: true, message: "Synthetic fixture" } });
    const raw = req.postData(), body = JSON.parse(raw);
    state.calls.push({ mode: state.mode, imageChars: body.image.data.length, view: body.view.target, requestId: body.requestId, at: Date.now() % 1000000 });
    if (state.mode === "http500") return route.fulfill({ status: 500, json: { error: "Synthetic provider failure." } });
    const kind = state.mode === "over" ? null : FORMATS[state.mode];
    const data = kind ? fx(kind.file).toString("base64") : Buffer.alloc(7_900_000).toString("base64");
    return route.fulfill({ json: { schema: "xray.render-ai/v1", id: body.requestId, projectId: body.projectId, view: body.view, provider: "Gemini", model: "gemini-fixture-image",
      promptUsed: "Synthetic fixture prompt", text: "Synthetic fixture note", image: { mimeType: kind?.mime ?? "image/png", data }, sourceImageSha256: body.image.sha256,
      requestDigest: createHash("sha256").update(Buffer.from(raw)).digest("hex"), createdAt: new Date().toISOString(), provenance: PROVENANCE } });
  });
  await page.route("**/api/assistant-ai", async (route) => {
    const request = route.request();
    if (request.method() === "GET") return route.fulfill({ json: { provider: "gemini", model: "gemini-fixture", configured: true, available: true, message: "Deterministic test fixture" } });
    const body = JSON.parse(request.postData()); state.turns.push(body);
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const at = body.contents.findIndex((c) => (c.parts ?? []).some((p) => p.text?.includes(state.token)));
    const answered = body.contents.slice(at + 1).flatMap((c) => (c.parts ?? []).filter((p) => p.functionResponse).map((p) => p.functionResponse.name + (p.functionResponse.response?.isError ? ":err" : ":ok")));
    const last = lastToolResult(body);
    let parts = last?.json?.next?.tool ? [{ functionCall: { name: last.json.next.tool, args: last.json.next.args ?? {}, id: "fx-next-" + state.turns.length } }] : null;
    if (!parts && !answered.includes("capture_workspace_image:ok")) parts = call("capture_workspace_image", { expectedJobId: jobId, target: "architect" });
    else if (!parts && !answered.some((a) => a.startsWith("generate_render_visualisation"))) parts = call("generate_render_visualisation", { expectedJobId: jobId, view: "architect" });
    if (!parts || answered.length > 12) parts = [{ text: "Render step finished." }];
    state.lastAnswered = answered;
    return route.fulfill({ json: { requestId: body.requestId, content: { role: "model", parts }, sources: [], model: "gemini-fixture", totalTokens: 10 } });
  });
}

let run = 0;
/** Ask the assistant for a render the way a person does: open it, choose Gemini once, type, send, answer the permission card with Allow once. */
export async function askForRender(page, state, mode) {
  state.mode = mode; state.token = "R14RUN" + ++run;
  await openAssistant(page);
  if (!state.geminiChosen) { await page.getByRole("button", { name: /MiniMax/ }).last().click(); await page.getByRole("menuitemradio", { name: /Gemini/ }).click(); state.geminiChosen = true; await page.waitForTimeout(400); }
  const before = state.calls.length;
  await send(page, "Make a render of the design " + state.token);
  await answerPrompts(page, () => "Allow once", { idleMs: 2500, timeoutMs: 120000 });
  if (process.env.R14_DEBUG) console.log('calls', JSON.stringify(state.calls.slice(before)), 'turns', state.turns.length);
  return { posted: state.calls.length - before, answered: state.lastAnswered };
}
export async function backToDesign(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  if (!(await page.locator('canvas[aria-label="Live architectural 3D model"]').count())) { await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(1500); }
  await page.locator('canvas[aria-label="Live architectural 3D model"]').first().waitFor({ timeout: 30000 }); await page.waitForTimeout(1500);
}
const renderText = (page) => page.evaluate(() => document.querySelector('section[aria-label="Latest AI render"]')?.innerText ?? "");

/** Everything on the Renders page for a render that is present: the picture, its words, the keyboard path, the file. Returns the saved file. */
async function walkPresentRender({ page, check, shot, outDir, format, key, label }) {
  const kind = FORMATS[format], fixture = fx(kind.file);
  const view = await page.evaluate(() => {
    const img = document.querySelector('section[aria-label="Latest AI render"] img'); const r = img?.getBoundingClientRect();
    return { present: !!img, alt: img?.getAttribute("alt") ?? "", w: img?.naturalWidth ?? 0, h: img?.naturalHeight ?? 0, complete: !!img?.complete, cssW: r ? Math.round(r.width) : 0, inViewportWidth: r ? r.right <= innerWidth + 1 && r.left >= -1 : false,
      overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  const text = await renderText(page);
  check(`${label}:picture-has-a-text-alternative`, view.present && view.alt.length > 10, `alt "${view.alt}"`);
  check(`${label}:picture-decodes-and-is-visible`, view.complete && view.w > 0 && view.cssW > 100 && view.inViewportWidth, `natural ${view.w}x${view.h}, shown ${view.cssW}px wide, inside the screen ${view.inViewportWidth}`);
  check(`${label}:no-horizontal-overflow`, !view.overflowX, `page scroll width within ${await page.evaluate(() => innerWidth)}`);
  check(`${label}:says-what-it-is`, text.includes("AI VISUALISATION") && text.includes("not a measurement") && text.includes("session memory only"), "AI VISUALISATION, provenance sentence and 'session memory only' on the page");
  await shot(page, "render-present-" + label, "Visualise > Renders with an AI render present (" + label + ")");
  const tabs = await tabUntil(page, { tag: "BUTTON", label: "Download image" });
  check(`${label}:download-is-reached-by-tab`, tabs > 0, `${tabs} Tab presses from the top of the page`);
  if (tabs <= 0) throw Error("Download image is not reachable by Tab, so the keyboard download cannot be walked");
  const info = await activeInfo(page);
  check(`${label}:download-shows-a-focus-indicator-and-is-on-screen`, info.outline && info.onScreen, `outline/shadow ${info.outline}, on screen ${info.onScreen}`);
  await shot(page, "render-download-focused-" + label, "the Download image button has keyboard focus (" + label + ")");
  const t0 = Date.now(), file = await saveDownload(page, outDir, () => page.keyboard.press(key));
  check(`${label}:${key.toLowerCase()}-downloads-a-file`, file.bytes.length > 0, `${file.name}, ${file.bytes.length} bytes in ${Date.now() - t0} ms`);
  check(`${label}:file-name-matches-the-image-type`, file.name === `xray-ai-render-sheet-1.${kind.ext}`, `named ${file.name}, expected xray-ai-render-sheet-1.${kind.ext} for ${kind.mime}`);
  check(`${label}:file-is-exactly-what-the-service-returned`, sha256(file.bytes) === sha256(fixture), `sha256 ${sha256(file.bytes).slice(0, 16)} vs provider ${sha256(fixture).slice(0, 16)}`);
  const pil = pillow(file.path, 50);
  if (kind.mime === "image/png") {
    const { png, error } = tryReadPng(file.bytes);
    check(`${label}:own-reader-accepts-the-png`, !!png, error ?? `every chunk CRC valid, ${png?.width}x${png?.height}`);
    if (png && format !== "large") {
      const s = pixelSummary(png, { tolerance: 50 });
      check(`${label}:scene-is-legible-in-the-pixels`, s.fraction > 0.15 && s.box.bw > png.width * 0.4, `${(s.fraction * 100).toFixed(1)} percent of pixels unlike the sky, box ${s.box?.bw}x${s.box?.bh} in ${png.width}x${png.height}`);
    }
    check(`${label}:pillow-agrees-on-size`, pil.format === "PNG" && pil.size[0] === png?.width && pil.size[1] === png?.height, `Pillow ${pil.pillow}: ${pil.format} ${pil.size.join("x")}`);
  } else {
    check(`${label}:pillow-reads-the-file`, pil.format === (kind.ext === "jpg" ? "JPEG" : "WEBP") && pil.size.join("x") === "640x480", `Pillow ${pil.pillow}: ${pil.format} ${pil.size.join("x")}`);
    check(`${label}:scene-is-legible-in-the-pixels`, pil.unlike_bg > 640 * 480 * 0.15 && pil.box && pil.box[2] - pil.box[0] > 640 * 0.4, `${pil.unlike_bg} pixels unlike the sky, box ${pil.box}`);
  }
  const status = await page.evaluate(() => [...document.querySelectorAll('[role="status"]')].map((e) => e.textContent.trim()).filter(Boolean));
  check(`${label}:download-is-announced`, status.some((s) => s === "AI render image downloaded. It is an illustration, not evidence."), `role=status text: ${status.join(" | ")}`);
  return file;
}

export async function renderJourney({ page, check, observe, group, shot, outDir, state, vp }) {
  // Setup: a synthetic drawing and the demonstration design, so the assistant can capture the architectural canvas and the render is bound to a drawing.
  await openDrawing(page, "viewpoint-source.svg", "image/svg+xml", Buffer.from(SYNTHETIC_SVG), 3000);
  await openDesignWorkspace(page);
  await installProviders(page, state);

  await group("A0-empty", async () => {
    await openVisualiseTab(page, "Renders");
    const t = await renderText(page);
    check("A0:empty-says-no-render", t.includes("NONE") && t.includes("No AI render in this session"), "section reads NONE / No AI render in this session");
    check("A0:no-download-image-button-when-nothing-rendered", (await page.getByRole("button", { name: "Download image" }).count()) === 0, "no Download image button in the page");
    const gen = page.getByRole("button", { name: "Generate unavailable" });
    check("A0:generate-button-is-disabled-and-explained", (await gen.count()) === 1 && (await gen.isDisabled()) && (await gen.getAttribute("title")) === "No image renderer is implemented", "Generate unavailable is disabled with its title");
    check("A0:brief-download-is-disabled-until-a-camera-is-recorded", await page.getByRole("button", { name: /Download local brief/ }).isDisabled(), "Download local brief disabled");
    await shot(page, "render-empty", "Visualise > Renders with no AI render");
    await collapseAssistant(page);
  });

  await group("A1-refused", async () => {
    for (const mode of ["over", "http500"]) {
      await backToDesign(page);
      const r = await askForRender(page, state, mode);
      check(`A1:${mode}:service-was-asked`, r.posted === 1, `${r.posted} request(s) reached the image service`);
      check(`A1:${mode}:the-tool-reported-an-error`, (r.answered ?? []).includes("generate_render_visualisation:err"), `tool results: ${(r.answered ?? []).join(", ")}`);
      await collapseAssistant(page);
      await openVisualiseTab(page, "Renders");
      const t = await renderText(page);
      check(`A1:${mode}:nothing-is-stored-or-offered`, t.includes("NONE") && (await page.getByRole("button", { name: "Download image" }).count()) === 0, "page still reads NONE with no Download image button");
    }
    await shot(page, "render-refused", "Renders after a refused (too large) and a failed (500) service answer: still nothing stored");
  });

  for (const [label, mode, key] of [["png", "png", "Enter"], ["jpeg", "jpeg", "Enter"], ["webp", "webp", "Space"], ["large", "large", "Enter"]]) {
    await group("A-" + label, async () => {
      await backToDesign(page);
      const r = await askForRender(page, state, mode);
      check(`${label}:render-was-made`, r.posted === 1 && (r.answered ?? []).includes("generate_render_visualisation:ok"), `service requests ${r.posted}, tool results ${(r.answered ?? []).join(", ")}`);
      await collapseAssistant(page);
      await openVisualiseTab(page, "Renders");
      await page.locator('section[aria-label="Latest AI render"] img').waitFor({ timeout: 30000 });
      const file = await walkPresentRender({ page, check, shot, outDir, format: mode, key, label });
      state.lastFile = file;
    });
  }

  await group("C-ax-renders", async () => {
    const { nodes, scopeCount } = await axNodesIn(page, ".render-workspace");
    const vis = visible(nodes), unnamed = unnamedInteractive(nodes);
    const download = vis.find((n) => n.role === "button" && n.name.trim() === "Download image");
    const discard = vis.find((n) => n.role === "button" && n.name.trim() === "Discard");
    const img = vis.find((n) => n.role === "image" || n.role === "img");
    const region = vis.find((n) => n.name === "Latest AI render");
    check("C:renders-scope-found", scopeCount === 1 && vis.length > 20, `${vis.length} accessible nodes in the Render page`);
    check("C:download-image-is-a-named-focusable-button", !!download && download.focusable && !download.disabled, `${JSON.stringify(download)}`);
    check("C:discard-is-a-named-focusable-button", !!discard && discard.focusable, `${JSON.stringify(discard)}`);
    check("C:render-picture-has-an-accessible-name", !!img && img.name.length > 10, `${img?.role} "${img?.name}"`);
    check("C:render-region-is-named", !!region, `node named Latest AI render: ${region?.role}`);
    check("C:no-unnamed-interactive-element-on-the-render-page", unnamed.length === 0, unnamed.length ? JSON.stringify(unnamed) : `${vis.filter((n) => ["button", "link", "textbox", "combobox", "slider"].includes(n.role)).length} controls, all named`);
    state.axRenders = { nodes: vis.length, controls: vis.filter((n) => ["button", "link", "textbox", "combobox"].includes(n.role)).map((n) => n.role + ": " + n.name) };
  });

  await group("A-discard-and-reload", async () => {
    const tabs = await tabUntil(page, { tag: "BUTTON", label: "Discard" });
    check("D:discard-is-reached-by-tab", tabs > 0, `${tabs} Tab presses from the top`);
    await page.keyboard.press("Space"); await page.waitForTimeout(700);
    const t = await renderText(page);
    check("D:discard-by-keyboard-removes-the-render", t.includes("NONE") && (await page.getByRole("button", { name: "Download image" }).count()) === 0, "page reads NONE, no Download image button");
    const status = await page.evaluate(() => [...document.querySelectorAll('[role="status"]')].map((e) => e.textContent.trim()).filter(Boolean));
    observe("D:status-after-discard", status.some((s) => s === "AI render discarded from session memory.") ? "announced" : "NOT announced", `role=status elements after Discard: ${status.join(" | ")}. The app sets the sentence 'AI render discarded from session memory.' but RenderStudio.tsx only draws the status span while a camera is recorded or a render exists, so with no recorded camera it is never drawn.`);
    const info = await activeInfo(page);
    observe("D:focus-after-discard", `${info.tag} ${info.label}`.trim(), "where keyboard focus is after the focused Discard button is pressed and removed (BODY means the keyboard user is sent back to the top of the page)");
    await shot(page, "render-discarded", "after Discard by keyboard");
    // Make a render again, then reload: session memory only.
    await backToDesign(page);
    await askForRender(page, state, "png"); await collapseAssistant(page); await openVisualiseTab(page, "Renders");
    await page.locator('section[aria-label="Latest AI render"] img').waitFor({ timeout: 30000 });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
    await openVisualiseTab(page, "Renders");
    const after = await renderText(page);
    check("D:reload-leaves-no-stale-render-or-download", after.includes("NONE") && (await page.getByRole("button", { name: "Download image" }).count()) === 0, "after a reload the page reads NONE with no Download image button (session memory only)");
    await shot(page, "render-after-reload", "Renders after a reload");
  });
}
