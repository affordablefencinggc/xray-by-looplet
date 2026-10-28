// X-12, second pass. The first proof (2026-10-22-x12-permission-reachability) showed that a person can reach Allow once, Allow for this chat and Deny, and that declining leaves the
// design byte-identical. Its named limit was that rejecting a change that was already applied relied on undo. This run shows:
//   1. the prompt for a design proposal shows what it would do BEFORE the person decides: a plan of the result with what is new or changed in green, what is removed in red and dashed,
//      in words ("add 2 walls and door"), and for a proposal the app would refuse, the refusal;
//   2. Deny leaves the saved design byte-identical (the buttons are still inside the viewport and hit by a pointer with the preview showing);
//   3. an applied change can be rejected from its own receipt in the chat: the design content returns to exactly what it was before, the row says so, and the model is told once;
//   4. only the newest applied change can be rejected, newest first, and not at all once the design has moved on: a rejection the design cannot honour is refused in words and changes nothing.
// The provider is a scripted stand-in behind the app's own route; the permission gate, tools, architect workspace, undo and stores are the app's.
//   node x12-human-review.mjs [--base=...] [--expect-red] [--tag=name]
import { chromium } from "playwright";
import { answerPrompts, boot, call, clean, conclude, currentPacketId, designContent, eachViewport, finish, idle, installProvider, makeEvidence, openAssistant, openDesignWithDemonstration, openSyntheticDrawing, repoRootOf, send, settleTask, shotWriter, startApp, storedDesign, turnOffDeveloperReview, PORT } from "./lib.mjs";
import { join } from "node:path";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `x12-human-review-red${tag ? "-" + tag : ""}.json` : "x12-human-review.json");
const evidence = makeEvidence({ schema: "xray.x12.human-review/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/assistant/proposalPreview.ts", "src/studio/assistant/ProposalPreviewFigure.tsx", "src/studio/assistant/PermissionControls.tsx", "src/studio/assistant/permissionControls.css", "src/studio/assistant/retryNotice.css", "src/studio/assistant/rejectChange.ts", "src/studio/assistant/ConversationView.tsx", "src/studio/assistant/useAssistantChat.ts", "src/studio/LiveAssistant.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const GREEN = "rgb(15, 122, 61)", RED = "rgb(180, 35, 24)";
let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: String(text).slice(0, 700) }); if (!pass) throw Error(`${vp.name}: ${id}: ${String(text).slice(0, 300)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    // The scripted provider. Each message that reaches the draw/edit stage takes the next proposal from the queue; a plain message (no tool needed) is just answered.
    const world = { queue: [], seenUserText: [], mode: "propose" };
    const { turns } = await installProvider(page, {
      decide: ({ body, last, jobId }) => {
        if (last === null) {
          world.seenUserText.push(String(body.contents.at(-1).parts[0].text));
          return call("read_workflow_route", { expectedJobId: jobId, workflow: world.mode === "propose" ? "architecture" : "discussion" });
        }
        if (world.mode === "propose" && last.name === "read_architect_design" && !last.isError) {
          const proposal = world.queue.shift();
          return proposal ? call(proposal.tool, proposal.args(last.json.project, last.json.project.revision), "fx-" + proposal.label + "-" + turns.length) : [{ text: "Nothing to propose." }];
        }
        if (world.mode === "propose" && (last.name === "draw_architect_elements" || last.name === "edit_architect_elements")) return [{ text: last.isError ? "That was not applied: " + last.text.slice(0, 100) : "Applied." }];
        return null;
      },
    });
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    await openSyntheticDrawing(page);
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    await openDesignWithDemonstration(page);
    const dir = "x12/" + vp.name;
    const design = async () => JSON.parse((await storedDesign(page, jobId)) ?? "{}");
    const wall = (level, a, b, ref) => ({ kind: "wall", levelId: level, a, b, ref });
    const drawTwoWallsAndADoor = { label: "two-walls-and-a-door", tool: "draw_architect_elements", args: (p, revision) => ({ expectedJobId: jobId, expectedRevision: revision, operations: [
      wall(p.levels[0].id, [0, 7000], [4000, 7000], "wa"), wall(p.levels[0].id, [4000, 7000], [4000, 9000], "wb"),
      { kind: "door", wallRef: "wa", offsetMm: 2000, widthMm: 900, heightMm: 2100, tag: "D9", hinge: "left", swing: "in" }] }) };
    const drawOneMore = (y) => ({ label: "one-more-" + y, tool: "draw_architect_elements", args: (p, revision) => ({ expectedJobId: jobId, expectedRevision: revision, operations: [wall(p.levels[0].id, [5000, y], [9000, y], "w" + y)] }) });
    const staleDraw = { label: "stale", tool: "draw_architect_elements", args: (p, revision) => ({ expectedJobId: jobId, expectedRevision: revision + 5, operations: [wall(p.levels[0].id, [0, 7000], [4000, 7000], "x")] }) };
    const removeLining = { label: "remove-lining", tool: "edit_architect_elements", args: (p, revision) => ({ expectedJobId: jobId, expectedRevision: revision, operations: [{ kind: "remove", id: p.walls[4].id }] }) };

    // Reachability of the three buttons with the preview showing, and what a pointer would hit at each centre.
    async function reachable(label) {
      const card = page.locator('.assistant-permission-card[role="alertdialog"]').first();
      await card.waitFor({ timeout: 30000 }); await page.waitForTimeout(500);
      const report = await page.evaluate(() => ["Allow once", "Allow for this chat", "Deny"].map((name) => {
        const el = document.querySelector('.assistant-permission-card button[aria-label="' + name + '"]');
        if (!el) return { name, present: false };
        const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { name, present: true, inside: r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, hitSelf: hit === el || el.contains(hit) };
      }));
      for (const b of report) step(`${label}: ${b.name} is inside the viewport and is what a pointer hits`, JSON.stringify(b), b.present && b.inside && b.hitSelf);
      // Nothing else is drawn over the card: a pointer at any sampled point of it lands on the card (the rail's own toggle used to sit over its top-left).
      const covered = await page.evaluate(() => {
        const card = document.querySelector(".assistant-permission-card"), r = card.getBoundingClientRect(), hits = [];
        for (let x = Math.max(r.x + 4, 1); x < Math.min(r.right - 4, innerWidth - 1); x += 14) for (let y = Math.max(r.y + 4, 1); y < Math.min(r.bottom - 4, innerHeight - 1); y += 14) {
          const el = document.elementFromPoint(x, y); if (!el || !card.contains(el)) hits.push([Math.round(x), Math.round(y), el?.className?.toString().slice(0, 40)]);
        }
        return hits;
      });
      step(`${label}: nothing is drawn over the card`, JSON.stringify(covered.slice(0, 4)), covered.length === 0);
    }
    async function previewOf() {
      return page.evaluate(([green, redColour]) => {
        const fig = document.querySelector(".assistant-permission-card .assistant-proposal-preview");
        if (!fig) { const refusal = document.querySelector(".assistant-permission-card .assistant-proposal-refusal"); return refusal ? { status: "refused", text: refusal.textContent } : null; }
        const marked = new Set(), removed = new Set();
        for (const el of fig.querySelectorAll("svg [data-entity-id]")) {
          const cs = getComputedStyle(el), id = el.getAttribute("data-entity-id");
          if (cs.stroke === green || cs.fill === "rgb(214, 239, 221)") marked.add(id);
          if (cs.stroke === redColour) removed.add(id);
        }
        const svg = fig.querySelector("svg").getBoundingClientRect();
        return { status: fig.dataset.previewStatus, added: Number(fig.dataset.previewAdded), changed: Number(fig.dataset.previewChanged), removed: Number(fig.dataset.previewRemoved), marked: marked.size, removedDrawn: removed.size, caption: fig.querySelector("figcaption").textContent, svg: [Math.round(svg.width), Math.round(svg.height)] };
      }, [GREEN, RED]);
    }
    const walls = async () => (await design()).walls.length;
    const propose = async (prompt, proposals) => { world.queue = proposals; world.mode = "propose"; const previous = await currentPacketId(page); await send(page, prompt); return previous; };
    const finishTask = async (previous) => { await settleTask(page, previous); await idle(page, 500); };

    // 1. The proposal is previewed before the person decides. Deny leaves the saved design byte-identical.
    const before = await storedDesign(page, jobId);
    const wallsBefore = await walls();
    let previous = await propose("Draw two walls and a door below the plan", [drawTwoWallsAndADoor]);
    await reachable("draw prompt with preview");
    const preview = await previewOf();
    step("the-prompt-shows-a-ready-preview", JSON.stringify(preview), preview?.status === "ready");
    step("it-says-what-would-be-added", preview.caption, /If allowed: add 2 walls and door/.test(preview.caption) && preview.added === 3 && preview.changed === 0 && preview.removed === 0);
    step("the-new-elements-are-drawn-green-among-the-existing-grey", `${preview.marked} marked elements`, preview.marked === 3);
    step("the-preview-is-a-real-drawing-not-a-blank-box", `svg ${preview.svg.join("x")}`, preview.svg[0] > 150 && preview.svg[1] >= 100);
    step("nothing-has-been-saved-while-the-prompt-is-open", `walls ${await walls()}`, (await storedDesign(page, jobId)) === before);
    await shot(page, dir, "01-prompt-with-preview.png", "the prompt for drawing two walls and a door: a plan of the result with the new elements in green, and the words above the three buttons");
    await page.locator('.assistant-permission-card button[aria-label="Deny"]').click();
    await finishTask(previous);
    step("deny-leaves-the-saved-design-byte-identical", `walls ${wallsBefore} -> ${await walls()}`, (await storedDesign(page, jobId)) === before);

    // A proposal the app would refuse is shown as a refusal, and a removal is shown as a removal.
    previous = await propose("Draw a wall (the design revision in this proposal is stale)", [staleDraw]);
    await reachable("stale proposal");
    const refusal = await previewOf();
    step("a-proposal-the-app-would-refuse-says-so-before-the-decision", JSON.stringify(refusal), refusal?.status === "refused" && /design revision changed/.test(refusal.text) && /Nothing would change/.test(refusal.text));
    await shot(page, dir, "02-prompt-says-the-app-would-refuse.png", "the prompt for a drawing based on an out-of-date design revision says the app would refuse it, before the person decides");
    await page.locator('.assistant-permission-card button[aria-label="Deny"]').click();
    await finishTask(previous);
    previous = await propose("Remove the internal lining wall", [removeLining]);
    await reachable("removal proposal");
    const removal = await previewOf();
    step("a-removal-is-drawn-red-and-dashed-and-counted", JSON.stringify(removal), removal?.status === "ready" && removal.removed >= 2 && removal.removedDrawn >= 1 && /remove wall/.test(removal.caption));
    await shot(page, dir, "03-prompt-for-a-removal.png", "the prompt for removing a wall: the wall and its hosted openings are drawn red and dashed, and the words say what would be removed");
    await page.locator('.assistant-permission-card button[aria-label="Deny"]').click();
    await finishTask(previous);
    step("both-denials-left-the-design-byte-identical", `walls ${await walls()}`, (await storedDesign(page, jobId)) === before);

    // 2. Allow once applies the change; its receipt offers Reject this change; rejecting restores the content and says so.
    previous = await propose("Draw two walls and a door below the plan, please", [drawTwoWallsAndADoor]);
    await reachable("second draw prompt");
    await page.locator('.assistant-permission-card button[aria-label="Allow once"]').click();
    await finishTask(previous);
    const afterDraw = await design();
    step("allow-once-applied-exactly-what-the-preview-showed", `walls ${wallsBefore} -> ${afterDraw.walls.length}, openings ${JSON.parse(before).openings.length} -> ${afterDraw.openings.length}`, afterDraw.walls.length === wallsBefore + 2 && afterDraw.openings.length === JSON.parse(before).openings.length + 1);
    const rejectButtons = page.getByRole("button", { name: "Reject this change" });
    step("the-receipt-offers-reject-this-change-once", String(await rejectButtons.count()), (await rejectButtons.count()) === 1);
    await rejectButtons.first().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "04-applied-change-offers-reject.png", "the applied drawing's receipt in the chat offers Reject this change", page.locator('article.assistant-chat-entry[data-tool="draw_architect_elements"]').last());
    await rejectButtons.first().click();
    await page.waitForFunction(() => document.querySelector("[data-rejected]"), null, { timeout: 20000 });
    await page.waitForTimeout(600);
    const afterReject = await design();
    step("rejecting-restores-the-design-content-exactly", `walls ${afterDraw.walls.length} -> ${afterReject.walls.length}`, designContent(JSON.stringify(afterReject)) === designContent(before));
    step("it-is-saved-as-two-further-revisions-not-by-rewriting-history", `revision ${JSON.parse(before).revision} -> ${afterReject.revision}`, afterReject.revision === JSON.parse(before).revision + 2);
    const rejectedRow = clean(await page.locator("[data-rejected]").first().innerText());
    step("the-row-says-so-and-the-button-is-gone", rejectedRow, /Rejected by you/.test(rejectedRow) && (await rejectButtons.count()) === 0);
    await page.locator("[data-rejected]").first().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "05-rejected-change.png", "after Reject this change the receipt says it was rejected and the design is back to what it was; the drawing shows five walls again");
    await shot(page, dir, "05b-rejected-receipt.png", "the receipt row after rejection: Rejected by you, with the design revision it was restored to, and no button", page.locator("article.assistant-chat-entry", { has: page.locator("[data-rejected]") }).first());

    // The model is told once.
    world.mode = "discuss";
    previous = await currentPacketId(page);
    await send(page, "What does the design look like now?"); await settleTask(page, previous); await idle(page, 400);
    const told = world.seenUserText.at(-1);
    step("the-model-is-told-what-the-person-rejected", told.slice(0, 260), /Note from X-Ray \(not typed by the user\): the user rejected and undid 1 earlier change/.test(told) && /draw_architect_elements/.test(told) && /Read the design before relying/.test(told));
    previous = await currentPacketId(page);
    await send(page, "And the sheets?"); await settleTask(page, previous); await idle(page, 400);
    step("and-not-told-again", world.seenUserText.at(-1).slice(0, 120), !/Note from X-Ray/.test(world.seenUserText.at(-1)));

    // 3. Newest first. Two changes are applied; only the newer row offers the action; rejecting it makes the older one the newest.
    const base = await storedDesign(page, jobId);
    previous = await propose("Draw one more wall at 7000", [drawOneMore(7000)]);
    await page.locator('.assistant-permission-card button[aria-label="Allow once"]').waitFor({ timeout: 30000 });
    await page.locator('.assistant-permission-card button[aria-label="Allow once"]').click(); await finishTask(previous);
    const afterA = await storedDesign(page, jobId);
    previous = await propose("And another wall at 8000", [drawOneMore(8000)]);
    await page.locator('.assistant-permission-card button[aria-label="Allow once"]').waitFor({ timeout: 30000 });
    await page.locator('.assistant-permission-card button[aria-label="Allow once"]').click(); await finishTask(previous);
    step("two-changes-applied-only-the-newest-offers-reject", String(await rejectButtons.count()), (await rejectButtons.count()) === 1);
    const newestRow = page.locator('[data-tool="draw_architect_elements"]').last();
    step("and-it-is-on-the-newest-receipt", String(await newestRow.getByRole("button", { name: "Reject this change" }).count()), (await newestRow.getByRole("button", { name: "Reject this change" }).count()) === 1);
    await rejectButtons.first().click(); await page.waitForFunction(() => document.querySelectorAll("[data-rejected]").length >= 2, null, { timeout: 20000 }); await page.waitForTimeout(600);
    step("rejecting-the-newest-restores-the-design-after-the-older-one", "", designContent((await storedDesign(page, jobId)) ?? "{}") === designContent(afterA));
    step("the-older-change-is-now-the-newest-and-offers-reject", String(await rejectButtons.count()), (await rejectButtons.count()) === 1);
    await rejectButtons.first().click(); await page.waitForFunction(() => document.querySelectorAll("[data-rejected]").length >= 3, null, { timeout: 20000 }); await page.waitForTimeout(600);
    step("rejecting-the-older-one-restores-the-design-before-both", "", designContent((await storedDesign(page, jobId)) ?? "{}") === designContent(base));
    step("nothing-is-left-to-reject", String(await rejectButtons.count()), (await rejectButtons.count()) === 0);

    // 4. The design moves on by the person's own hand: the change can no longer be rejected from the chat, and the attempt changes nothing.
    previous = await propose("Draw one more wall at 9500", [drawOneMore(9500)]);
    await page.locator('.assistant-permission-card button[aria-label="Allow once"]').waitFor({ timeout: 30000 });
    await page.locator('.assistant-permission-card button[aria-label="Allow once"]').click(); await finishTask(previous);
    step("a-new-change-offers-reject", String(await rejectButtons.count()), (await rejectButtons.count()) === 1);
    // The person undoes with the Sketch toolbar's own Undo: a change to the design made outside the chat.
    const undoButton = page.getByRole("button", { name: /^Undo:/ });
    await undoButton.first().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await undoButton.first().click(); await page.waitForTimeout(900);
    const moved = await storedDesign(page, jobId);
    await rejectButtons.first().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })).catch(() => {});
    if (await rejectButtons.count()) {
      await rejectButtons.first().click(); await page.waitForTimeout(900);
      const outcomeShown = await page.locator(".assistant-tool-reject-outcome").count();
      const outcome = outcomeShown ? clean(await page.locator(".assistant-tool-reject-outcome").last().innerText()) : "no refusal was shown: the app went ahead and undid another change";
      step("a-rejection-the-design-cannot-honour-is-refused-in-words", outcome, /design has changed since that edit/.test(outcome));
      await shot(page, dir, "06-reject-refused-after-the-design-moved.png", "the design was changed by hand after the assistant's edit: Reject this change says the design has changed and does nothing", page.locator('article.assistant-chat-entry[data-tool="draw_architect_elements"]').last());
    } else step("a-rejection-the-design-cannot-honour-is-not-offered", "the button is gone once the design moved", true);
    step("nothing-was-undone-twice", `revision ${JSON.parse(moved).revision}`, (await storedDesign(page, jobId)) === moved);
    step("no-unexpected-browser-errors", errors.slice(0, 3).join(" | "), errors.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, "x12/" + vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "X-12", red, failure, evidence });
