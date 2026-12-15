// Pricing-rows copy (2026-10-29, w-assistant) of proof/growth/2026-10-29-assistant-review-7-10/browser/x12-journal-conflict.mjs, so this row's commit-pinned verifier reads its newest journey from this package. Outputs go to this package. Nothing else changed.
// X-12, review finding 7: a rejection's journal save that meets a compare-and-swap conflict is retried after reading the task again;
// if every try is refused, the chat says the task was found but the rejection could not be recorded. The review's input: the matching
// task is at sequence n; after this tab reads it, another window appends an event (n + 1), so this tab's save from n is refused.
// At 1280x800 and 834x1112, real pointer events, a scripted stand-in behind the app's own /api/minimax-ai route (no live model):
//   A. a drawing allowed once, then Reject this change, with "another window" appending one event to that task just before the
//      rejection's save: the rejection is recorded on top of that event; the receipt says "Recorded in the task record."; the exported
//      journal holds the drawing's result, the other window's event and the rejection, and its hash chain verifies to the head;
//   B. a second drawing allowed and rejected, with the other window appending before EVERY save (three times): nothing is recorded,
//      and the receipt says the task was found but the rejection could not be recorded, never that the task is not on this device;
//      the stored journal holds the three other-window events and no rejection, and its hash chain still verifies.
// The "other window" is a fixture: just before the app opens its compare-and-swap transaction on the task store, the harness opens its
// own write transaction on the same stores (so it runs first), appending an event made with the app's own hashEvent. Each such event is
// a well-formed link of the task's hash chain, as another window's write would be.
//   node x12-journal-conflict.mjs [--base=...] [--expect-red] [--tag=name]
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, call, clean, conclude, currentPacketId, designContent, eachViewport, finish, idle, installProvider, makeEvidence, openAssistant, openDesignWithDemonstration, openSyntheticDrawing, repoRootOf, send, settleTask, shotWriter, startApp, storedDesign, turnOffDeveloperReview, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7) || (process.argv.find((a) => /^https?:\/\//.test(a)) ?? "");
const resultPath = join(import.meta.dirname, red ? `x12-journal-conflict-red${tag ? "-" + tag : ""}.json` : "x12-journal-conflict.json");
const evidence = makeEvidence({ schema: "xray.x12.journal-conflict/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/assistant/rejectionJournal.ts", "src/studio/assistant/useAssistantChat.ts", "src/studio/assistant/ConversationView.tsx", "src/studio/assistant/chatHistory.ts", "src/studio/assistant/rejectChange.ts", "src/studio/assistant/workPacketStore.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const sha = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const chainOf = (packet, events) => {
  let previousHash = null;
  for (const [index, event] of events.entries()) {
    const { hash, ...rest } = event;
    if (event.sequence !== index + 1 || event.previousHash !== previousHash || sha(JSON.stringify(rest)) !== hash) return { ok: false, at: index + 1 };
    previousHash = hash;
  }
  return { ok: packet.sequence === events.length && previousHash === packet.auditHead, events: events.length, sequence: packet.sequence };
};

/** In the page: arm `times` other-window appends to the newest task of the project, each made just before the app's next task-store write. */
async function armOtherWindow(page, times) {
  return page.evaluate(async (count) => {
    const store = await import("/src/studio/assistant/workPacketStore.ts");
    const { useStudio } = await import("/src/studio/store.ts");
    const [task] = await store.listWorkPackets(useStudio.getState().job.id);
    // A chain of `count` events another window would append, each linked to the one before, made with the app's own hashEvent.
    const chain = [];
    let packet = task;
    for (let i = 0; i < count; i++) {
      const at = new Date(Date.now() + i).toISOString();
      const base = { id: crypto.randomUUID(), packetId: packet.id, projectId: packet.projectId, sequence: packet.sequence + 1, at, kind: "task-checkpoint", payload: { by: "another window (test fixture)", n: i + 1 }, previousHash: packet.auditHead };
      const event = { ...base, hash: await store.hashEvent(base) };
      packet = { ...packet, sequence: event.sequence, auditHead: event.hash, updatedAt: at };
      chain.push({ event, packet });
    }
    const original = IDBDatabase.prototype.transaction;
    const state = window.__otherWindow = { pending: chain, written: 0 };
    IDBDatabase.prototype.transaction = function (names, mode, ...rest) {
      const list = Array.isArray(names) ? names : [names];
      if (this.name === store.WORK_PACKET_DATABASE && mode === "readwrite" && list.includes("packets") && list.includes("events") && state.pending.length) {
        const { event, packet: advanced } = state.pending.shift();
        const tx = original.call(this, ["packets", "events"], "readwrite");
        tx.objectStore("packets").put(advanced); tx.objectStore("events").add(event);
        tx.oncomplete = () => { state.written++; };
        if (!state.pending.length) IDBDatabase.prototype.transaction = original;
      }
      return original.call(this, names, mode, ...rest);
    };
    return { packetId: task.id, sequence: task.sequence };
  }, times);
}
const storedTask = (page, packetId) => page.evaluate(async (id) => {
  const store = await import("/src/studio/assistant/workPacketStore.ts");
  const { useStudio } = await import("/src/studio/store.ts");
  const packet = (await store.listWorkPackets(useStudio.getState().job.id)).find((p) => p.id === id);
  return { packet, events: await store.readWorkEvents(id), written: window.__otherWindow?.written ?? 0 };
}, packetId);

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
        if (last === null) return world.queue.length ? call("read_workflow_route", { expectedJobId: jobId, workflow: "architecture" }) : [{ text: "Applied." }];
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
    const drawAt = (y, label) => ({ label, tool: "draw_architect_elements", args: (p, revision) => ({ expectedJobId: jobId, expectedRevision: revision, operations: [
      wall(p.levels[0].id, [0, y], [4000, y], "wa"), wall(p.levels[0].id, [4000, y], [4000, y + 2000], "wb")] }) });
    const card = page.locator('.assistant-permission-card[role="alertdialog"]').first();
    const allowDrawing = async (proposal, text) => {
      world.queue = [proposal]; const previous = await currentPacketId(page); await send(page, text);
      await card.waitFor({ timeout: 60000 }); await page.waitForTimeout(400);
      await card.getByRole("button", { name: "Allow once", exact: true }).click();
      await settleTask(page, previous); await idle(page, 500);
    };
    const rejectNewest = async () => {
      const reject = page.getByRole("button", { name: "Reject this change" });
      await reject.first().evaluate((el) => el.scrollIntoView({ block: "center" }));
      await reject.first().click();
      // Wait for the newest receipt to say where its rejection went (the journal step runs after the undo).
      await page.waitForFunction(() => /Recorded in|recorded in this chat|could not be recorded|could not be read/.test([...document.querySelectorAll("[data-rejected]")].at(-1)?.textContent ?? ""), null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(400);
    };
    const receipts = () => page.locator("[data-rejected]").allInnerTexts().then((all) => all.map(clean));
    const showReceipt = async (index, file, kind) => {
      const article = page.locator("article.assistant-chat-entry", { has: page.locator("[data-rejected]") }).nth(index);
      await article.evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(600);
      await article.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await shot(page, vp.name, file, kind);
    };

    // A. One conflict: another window appends one event between this tab's read and its save.
    const before = await storedDesign(page, jobId);
    await allowDrawing(drawAt(7000, "first-drawing"), "Draw two walls below the plan");
    const armedA = await armOtherWindow(page, 1);
    await rejectNewest();
    const rowA = (await receipts())[0] ?? "";
    step("a-the-design-content-is-back-exactly", "content equal: " + (designContent(await storedDesign(page, jobId)) === designContent(before)), designContent(await storedDesign(page, jobId)) === designContent(before));
    step("a-the-receipt-says-it-is-recorded-in-the-task-record", rowA, /Rejected by you\./.test(rowA) && /Recorded in the task record\./.test(rowA) && !/not in this device/.test(rowA));
    const storedA = await storedTask(page, armedA.packetId);
    const kindsA = storedA.events.map((e) => e.kind), otherA = storedA.events.filter((e) => e.payload?.by), rejectionA = storedA.events.filter((e) => e.kind === "person-rejected-change");
    step("a-the-other-window-wrote-first-and-the-rejection-is-on-top-of-it", JSON.stringify({ armedAt: armedA.sequence, written: storedA.written, last: kindsA.slice(-3), other: otherA.map((e) => e.sequence), rejection: rejectionA.map((e) => e.sequence) }),
      storedA.written === 1 && otherA.length === 1 && otherA[0].sequence === armedA.sequence + 1 && rejectionA.length === 1 && rejectionA[0].sequence === armedA.sequence + 2);
    // Export with the panel's own button: the chat's copy of the task record was replaced by the saved one, so the export verifies.
    const summary = page.locator("details.assistant-work-packet summary");
    if (!(await page.locator("details.assistant-work-packet").evaluate((el) => el.open))) await summary.click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
    const dir = join(packageDir, (red ? `runs-red-${tag || "x"}` : "runs") + "/" + vp.name); mkdirSync(dir, { recursive: true });
    const file = join(dir, "task-record-a.json"); await download.saveAs(file);
    const exported = JSON.parse(readFileSync(file, "utf8"));
    const chainA = chainOf(exported.packet, exported.events);
    step("a-the-exported-journal-verifies-to-the-packet-head", JSON.stringify(chainA), chainA.ok && exported.events.some((e) => e.kind === "person-rejected-change"));
    if (await page.locator("details.assistant-work-packet").evaluate((el) => el.open)) await summary.click();
    await showReceipt(0, "01-recorded-after-one-conflict.png", "the receipt after a rejection whose first save met another window's write: recorded in the task record");

    // B. A conflict on every try: the task is found, but the rejection cannot be recorded.
    await allowDrawing(drawAt(9500, "second-drawing"), "Draw two more walls further below");
    const armedB = await armOtherWindow(page, 3);
    await rejectNewest();
    const all = await receipts(), rowB = all.at(-1) ?? "";
    step("b-the-receipt-says-the-task-was-found-but-the-rejection-could-not-be-recorded", rowB,
      /Rejected by you\./.test(rowB) && /The task that made it was found, but the rejection could not be recorded in its task record/.test(rowB) && !/not in this device/.test(rowB));
    const storedB = await storedTask(page, armedB.packetId);
    const otherB = storedB.events.filter((e) => e.payload?.by), rejectionsB = storedB.events.filter((e) => e.kind === "person-rejected-change");
    const chainB = chainOf(storedB.packet, storedB.events);
    step("b-three-tries-were-refused-and-nothing-was-recorded", JSON.stringify({ armedAt: armedB.sequence, written: storedB.written, other: otherB.map((e) => e.sequence), rejections: rejectionsB.length, chain: chainB }),
      storedB.written === 3 && otherB.length === 3 && rejectionsB.length === 0 && chainB.ok);
    await showReceipt(all.length - 1, "02-found-but-not-recorded.png", "the receipt after a rejection whose every save met another window's write: the task was found, the rejection could not be recorded");
    const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "X-12 journal conflict", red, failure, evidence });
