// Pricing-rows copy (2026-10-29, w-assistant) of proof/growth/2026-10-29-assistant-x12/browser/x12-rejection-recorded.mjs, so this row's commit-pinned verifier reads its newest journey from this package. Outputs go to this package. One change: capture 01 is the viewport, with the rejected receipt scrolled to the top of the chat, instead of the receipt element, because the verifier requires every capture at its viewport size.
// X-12: a rejected proposal leaves the authoritative design unchanged, and a rejection of an applied change is part of the task's audit record.
// At 1280x800 and 834x1112, real pointer events, a scripted stand-in provider behind the app's own route (no live model):
//   1. the assistant proposes two walls and a door; the prompt draws the result; Deny: the saved design is byte-identical;
//   2. the same proposal, Allow once: applied; Reject this change on its receipt: the design content is back exactly as before, and the
//      receipt says "Recorded in the task record.";
//   3. Export task record (the task panel's own button): the exported journal holds the drawing's tool result and then the event
//      person-rejected-change with the two design revisions, and the hash chain is re-computed here (SHA-256 of each event, linked by
//      previousHash, ending at the packet's auditHead), independently of the app's verifier.
//   node x12-rejection-recorded.mjs [--base=...] [--expect-red] [--tag=name]
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, call, clean, conclude, currentPacketId, designContent, eachViewport, finish, idle, installProvider, makeEvidence, openAssistant, openDesignWithDemonstration, openSyntheticDrawing, repoRootOf, send, settleTask, shotWriter, startApp, storedDesign, turnOffDeveloperReview, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `x12-rejection-recorded-red${tag ? "-" + tag : ""}.json` : "x12-rejection-recorded.json");
const evidence = makeEvidence({ schema: "xray.x12.rejection-recorded/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/assistant/rejectionJournal.ts", "src/studio/assistant/useAssistantChat.ts", "src/studio/assistant/rejectChange.ts", "src/studio/assistant/ConversationView.tsx", "src/studio/assistant/chatHistory.ts", "src/studio/assistant/workPacketStore.ts", "src/studio/assistant/proposalPreview.ts", "src/studio/assistant/PermissionControls.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const sha = (text) => createHash("sha256").update(text, "utf8").digest("hex");

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.provider = "scripted stand-in behind /api/minimax-ai (no live model)";
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text).slice(0, 900) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text).slice(0, 400)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    const world = { queue: [] };
    const { turns } = await installProvider(page, {
      decide: ({ last, jobId }) => {
        if (last === null) return call("read_workflow_route", { expectedJobId: jobId, workflow: "architecture" });
        if (last.name === "read_architect_design" && !last.isError) { const p = world.queue.shift(); return p ? call(p.tool, p.args(last.json.project, last.json.project.revision), "fx-" + p.label + "-" + turns.length) : [{ text: "Nothing to propose." }]; }
        if (last.name === "draw_architect_elements") return [{ text: last.isError ? "Not applied." : "Applied." }];
        return null;
      },
    });
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    await openSyntheticDrawing(page);
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    await openDesignWithDemonstration(page);
    const wall = (level, a, b, ref) => ({ kind: "wall", levelId: level, a, b, ref });
    const draw = { label: "two-walls-and-a-door", tool: "draw_architect_elements", args: (p, revision) => ({ expectedJobId: jobId, expectedRevision: revision, operations: [
      wall(p.levels[0].id, [0, 7000], [4000, 7000], "wa"), wall(p.levels[0].id, [4000, 7000], [4000, 9000], "wb"),
      { kind: "door", wallRef: "wa", offsetMm: 2000, widthMm: 900, heightMm: 2100, tag: "D9", hinge: "left", swing: "in" }] }) };
    const propose = async (text) => { world.queue = [draw]; const previous = await currentPacketId(page); await send(page, text); return previous; };
    const card = page.locator('.assistant-permission-card[role="alertdialog"]').first();

    // 1. Preview, then Deny: byte-identical.
    const before = await storedDesign(page, jobId);
    let previous = await propose("Draw two walls and a door below the plan");
    await card.waitFor({ timeout: 60000 }); await page.waitForTimeout(500);
    const preview = await card.locator(".assistant-proposal-preview").getAttribute("data-preview-added").catch(() => null);
    step("the-prompt-draws-what-would-be-added", `added ${preview}`, preview === "3");
    await card.getByRole("button", { name: "Deny", exact: true }).click();
    await settleTask(page, previous); await idle(page, 500);
    step("deny-leaves-the-saved-design-byte-identical", "identical: " + ((await storedDesign(page, jobId)) === before), (await storedDesign(page, jobId)) === before);

    // 2. Allow once, then Reject this change.
    previous = await propose("Draw two walls and a door below the plan, please");
    await card.waitFor({ timeout: 60000 }); await page.waitForTimeout(400);
    await card.getByRole("button", { name: "Allow once", exact: true }).click();
    await settleTask(page, previous); await idle(page, 500);
    const applied = JSON.parse(await storedDesign(page, jobId));
    step("allow-once-applies-the-drawing", `walls ${JSON.parse(before).walls.length} -> ${applied.walls.length}`, applied.walls.length === JSON.parse(before).walls.length + 2);
    const reject = page.getByRole("button", { name: "Reject this change" });
    await reject.first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    await reject.first().click();
    await page.waitForFunction(() => document.querySelector("[data-rejected]")?.textContent?.includes("Recorded in"), null, { timeout: 30000 }).catch(() => {});
    const row = clean(await page.locator("[data-rejected]").first().innerText().catch(() => ""));
    const restored = JSON.parse(await storedDesign(page, jobId));
    step("the-design-content-is-back-exactly", `walls ${applied.walls.length} -> ${restored.walls.length}`, designContent(JSON.stringify(restored)) === designContent(before));
    step("the-receipt-says-it-is-recorded-in-the-task-record", row, /Rejected by you\./.test(row) && /Recorded in the task record\./.test(row));
    const receipt = page.locator("article.assistant-chat-entry", { has: page.locator("[data-rejected]") }).first();
    await receipt.evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(600);
    await receipt.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await shot(page, vp.name, "01-rejected-and-recorded.png", "the receipt after Reject this change, at the top of the chat: rejected, design back, recorded in the task record");

    // 3. Export the task record with the panel's own button and check the journal independently.
    const summary = page.locator("details.assistant-work-packet summary");
    if (!(await page.locator("details.assistant-work-packet").evaluate((el) => el.open))) await summary.click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
    const dir = join(packageDir, (red ? `runs-red-${tag || "x"}` : "runs") + "/" + vp.name); mkdirSync(dir, { recursive: true });
    const file = join(dir, "task-record.json"); await download.saveAs(file);
    const record = JSON.parse(readFileSync(file, "utf8"));
    const kinds = record.events.map((e) => e.kind);
    const rejection = record.events.find((e) => e.kind === "person-rejected-change");
    const drawResult = record.events.find((e) => e.kind === "tool-result" && e.payload?.tool === "draw_architect_elements");
    const resultRevision = drawResult ? JSON.parse(drawResult.payload.result.content[0].text).designRevision : null;
    step("the-exported-journal-holds-the-change-and-its-rejection", JSON.stringify({ last: kinds.slice(-3), rejection: rejection?.payload }),
      !!rejection && !!drawResult && rejection.sequence > drawResult.sequence && rejection.payload.fromDesignRevision === resultRevision && rejection.payload.toDesignRevision === restored.revision);
    let previousHash = null, chain = true;
    for (const [index, event] of record.events.entries()) {
      const { hash, ...rest } = event;
      if (event.sequence !== index + 1 || event.previousHash !== previousHash || sha(JSON.stringify(rest)) !== hash) { chain = false; break; }
      previousHash = hash;
    }
    step("the-hash-chain-verifies-to-the-packet-head", JSON.stringify({ events: record.events.length, sequence: record.packet.sequence, chain, head: previousHash === record.packet.auditHead }),
      chain && record.packet.sequence === record.events.length && previousHash === record.packet.auditHead);
    await page.locator("details.assistant-work-packet").evaluate((el) => el.scrollIntoView({ block: "start" }));
    await shot(page, vp.name, "02-task-record-open.png", "the task record panel with Export task record, after the rejection");
    const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "X-12", red, failure, evidence });
