// Pricing-rows copy (2026-10-29, w-assistant) of proof/growth/2026-10-29-assistant-x14/browser/x14-replay-other-tools.mjs, so this row's commit-pinned verifier reads its newest journey from this package. Outputs go to this package. Nothing else changed.
// X-14, third pass. The 2026-10-27 run showed a drawing repeated under a NEW call ID refused while the design was unchanged; its named
// limit was that the content guard covered drawing only, so a repeated price import, trace or backup relied on the permission prompt.
// This run shows the same guard for two of those tools through the app, at 1280x800 and 834x1112, with real pointer and keyboard events:
//   P1. a price list is imported (the person allows it), the provider then fails, the automatic retry is answered by a provider that
//       reads the price books again and repeats the import under a new call ID: refused before any prompt, one book;
//   P2. a later message repeats it again under another new ID: refused before it asks; P3. two messages later, after a plain exchange
//       and after one refused repeat (only the chat's ledger remembers it): refused; P4. a list with one rate changed still imports;
//   B1-B3. the same for a workspace backup at an unchanged project revision, and a backup under another name still runs.
// The provider is a scripted stand-in behind the app's own route (no live model); the conversation loop, permission gate, tools,
// retry policy, stores and settings are the app's. The price list and the project are synthetic.
//   node x14-replay-other-tools.mjs [--base=...] [--expect-red] [--tag=name]
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { answerPrompts, boot, call, clean, conclude, currentPacketId, eachViewport, finish, hasToolResult, idle, installProvider, lastToolResult, makeEvidence, openAssistant, openSyntheticDrawing, repoRootOf, send, settleTask, shotWriter, startApp, turnOffDeveloperReview, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7) || (process.argv.find((a) => /^https?:\/\//.test(a)) ?? "");
const resultPath = join(import.meta.dirname, red ? `x14-replay-other-tools-red${tag ? "-" + tag : ""}.json` : "x14-replay-other-tools.json");
const evidence = makeEvidence({ schema: "xray.x14.replay-other-tools/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/assistant/conversation.ts", "src/studio/assistant/chatHistory.ts", "src/studio/assistant/useAssistantChat.ts", "src/studio/assistant/priceImportTool.ts", "src/studio/assistant/appTools.ts", "src/studio/assistant/providerRetry.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const OUTAGE = { status: 503, json: { error: "MiniMax rejected the assistant request (HTTP 503). Check provider access, balance and quota.", retryable: true } };
const CSV = "Stock code,Description,Unit,Rate\r\nP100,Treated pine post 100x100,each,18.50\r\nP101,Treated pine rail 75x50,m,6.20\r\nP102,Galvanised bracket,each,3.40\r\n";
const CSV_CHANGED = CSV.replace("18.50", "19.10");
const METADATA = { supplier: "Synthetic Timber Supplies", currency: "AUD", taxBasis: "exclusive", effectiveDate: "2026-10-01", sourceReference: "Synthetic list typed for the X-14 run" };
const allowAll = () => "Allow once";

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.provider = "scripted stand-in behind /api/minimax-ai (no live model)";
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(String(text)).slice(0, 700) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(String(text)).slice(0, 300)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    // What the scripted provider does with each request.
    const world = { mode: "discuss", failedAfter: false, replaySent: false, againId: null, csv: CSV, backupName: "Before the roof" };
    const DONE = { import_price_book: "The list was imported.", capture_project_backup: "The workspace was backed up." };
    const { turns } = await installProvider(page, {
      fail: (_n, body) => {
        const last = lastToolResult(body);
        // The request that follows a successful import or backup fails once, as a provider can right after an action.
        if (["import", "backup"].includes(world.mode) && ["import_price_book", "capture_project_backup"].includes(last?.name) && !last.isError && !world.failedAfter) { world.failedAfter = true; return OUTAGE; }
        return null;
      },
      decide: ({ body, last, jobId, turns: seen }) => {
        if (world.mode === "discuss") return hasToolResult(body) ? null : call("read_workflow_route", { expectedJobId: jobId, workflow: "discussion" });
        if (last === null) return call("read_workflow_route", { expectedJobId: jobId, workflow: "inspect" });
        if (last.name === "read_workflow_route" && !last.isError) return call("read_project_context", {}, "context-" + seen.length);
        const fresh = (prefix) => world.againId ?? (world.failedAfter ? prefix + "-replay-" + seen.length : prefix + "-first");
        if (world.mode === "import") {
          if (last.name === "read_project_context" && !last.isError) return call("read_price_books", { expectedJobId: jobId }, "books-" + seen.length);
          if (last.name === "read_price_books" && !last.isError)
            return call("import_price_book", { expectedJobId: jobId, expectedLibraryRevision: last.json.libraryRevision, bookName: "Synthetic timber", csvText: world.csv, metadata: METADATA }, fresh("import"));
        }
        if (world.mode === "backup" && last.name === "read_project_context" && !last.isError)
          return call("capture_project_backup", { expectedJobId: jobId, expectedRevision: last.json.projectRevision, name: world.backupName }, fresh("backup"));
        if (last.name === "import_price_book" || last.name === "capture_project_backup") {
          // The retried request: the provider reads the state again, as a careful provider does, and repeats the action under a NEW call ID.
          if (!last.isError && world.failedAfter && !world.replaySent) {
            world.replaySent = true;
            return last.name === "import_price_book" ? call("read_price_books", { expectedJobId: jobId }, "reread-" + seen.length) : call("read_project_context", {}, "reread-" + seen.length);
          }
          return [{ text: last.isError ? "That was refused: " + last.text.slice(0, 160) : DONE[last.name] }];
        }
        return null;
      },
    });
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    // The assistant's edit tools need an active, bound source drawing (a synthetic SVG, opened through the real file chooser).
    await openSyntheticDrawing(page);
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    const dir = vp.name;
    const library = () => page.evaluate(async (id) => { const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts"); const v = readBrowserPriceBooks(id).value; return { revision: v.revision, books: v.books.map((b) => ({ name: b.name, revisions: b.revisions.length, rows: b.revisions.map((r) => r.rows.length) })) }; }, jobId);
    const backups = () => page.evaluate(async (id) => { const { listProjectBackups } = await import("/src/studio/projectBackupStorage.ts"); return (await listProjectBackups()).filter((b) => b.jobId === id).map((b) => ({ name: b.name, jobRevision: b.jobRevision })); }, jobId);
    /** What the app sent back to the provider in each request since `since`: the tool result it carried, for the evidence. */
    const trail = (since) => JSON.stringify(turns.slice(since).map((body) => { const last = lastToolResult(body); return last ? `${last.name}${last.isError ? " (error: " + last.text.slice(0, 90) + ")" : ""}` : "user message"; }));
    const callIds = (since, tool) => [...new Set(turns.slice(since).flatMap((t) => t.contents.flatMap((c) => c.parts.filter((p) => p.functionCall?.name === tool).map((p) => p.functionCall.id))))];
    const exportRecord = async (name) => {
      const d = page.locator("details.assistant-work-packet");
      if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click();
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
      const path = join(packageDir, (red ? `runs-red-${tag || "x"}` : "runs") + "/" + dir + "/" + name);
      mkdirSync(dirname(path), { recursive: true });
      await download.saveAs(path);
      if (await d.evaluate((el) => el.open)) await d.locator("summary").click();
      return JSON.parse(readFileSync(path, "utf8"));
    };
    const turn = async (prompt) => {
      const before = turns.length, previous = await currentPacketId(page);
      await send(page, prompt);
      const prompts = await answerPrompts(page, allowAll);
      await settleTask(page, previous); await idle(page, 600);
      return { requests: turns.length - before, prompts: prompts.map((p) => p.title), since: before };
    };
    const lastRefusal = async (tool) => {
      const row = page.locator(`[data-tool="${tool}"][data-failed]`).last();
      const text = clean(await row.innerText());
      await row.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
      return text;
    };

    // P1. Import, outage, automatic retry, replay under a new call ID.
    const lib0 = await library();
    step("the-library-starts-empty", JSON.stringify(lib0), lib0.books.length === 0);
    world.mode = "import";
    const P1 = await turn("Import this synthetic timber price list (Synthetic Timber Supplies, AUD, ex tax, effective 1 October 2026)");
    const lib1 = await library();
    step("the-import-asked-once-and-was-allowed", JSON.stringify(P1.prompts) + " trail " + trail(P1.since), P1.prompts.filter((t) => /Import a price book/.test(t)).length === 1);
    step("the-provider-really-replayed-under-a-new-call-id", JSON.stringify(callIds(P1.since, "import_price_book")), callIds(P1.since, "import_price_book").length === 2);
    step("the-retry-happened-by-itself", `${P1.requests} provider requests, one of them the injected failure`, P1.requests >= 7);
    step("exactly-one-book-after-the-failure-retry-and-replay", JSON.stringify(lib1), lib1.books.length === 1 && lib1.books[0].revisions === 1 && lib1.revision === 1);
    const r1 = await lastRefusal("import_price_book");
    step("the-refusal-is-visible-and-names-the-library-revision", r1, /Same price book import already done; not executed/.test(r1) && /price book library revision 1/.test(r1));
    await shot(page, dir, "01-import-replay-refused.png", "a price list was imported, the provider failed, and its retry repeated the import under a new call ID: refused with no second prompt; one book");

    // P2. A later message repeats it again under another new call ID.
    world.againId = "import-again-from-a-later-message";
    const P2 = await turn("Please import that price list again");
    const lib2 = await library();
    step("a-later-message-repeating-the-import-is-refused-before-it-asks", `books ${JSON.stringify(lib2)}; prompts ${JSON.stringify(P2.prompts)}`, lib2.books.length === 1 && lib2.revision === 1 && !P2.prompts.some((t) => /Import a price book/.test(t)));
    const r2 = await lastRefusal("import_price_book");
    step("and-says-so", r2, /Same price book import already done; not executed/.test(r2));
    const record2 = await exportRecord("task-p2-later-message.json");
    const imports2 = record2.events.filter((e) => e.kind === "tool-result" && e.payload.tool === "import_price_book");
    // The repeat is refused in the conversation loop, before the task's tool gate: the task record holds no import result at all.
    step("the-task-record-holds-no-second-import", `${imports2.length} import results in the task record`, imports2.length === 0);
    await page.locator('[data-tool="import_price_book"][data-failed]').last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "02-import-later-message-refused.png", "a later message made the provider repeat the same import again: refused before any prompt; still one book");

    // P3. Two messages later, after a plain exchange and after one refused repeat: only the chat's ledger still remembers the import.
    world.mode = "discuss"; await turn("What does the Cost pane do with a price book?");
    world.mode = "import"; world.againId = "import-again-two-messages-later";
    const P3 = await turn("Import that list once more");
    const lib3 = await library();
    step("a-repeat-two-messages-later-is-refused-before-it-asks", `books ${JSON.stringify(lib3)}; prompts ${JSON.stringify(P3.prompts)}`, lib3.books.length === 1 && !P3.prompts.some((t) => /Import a price book/.test(t)));
    const r3 = await lastRefusal("import_price_book");
    step("and-says-so-again", r3, /Same price book import already done; not executed/.test(r3));
    await shot(page, dir, "03-import-two-messages-later-refused.png", "two messages after the import, and after one repeat was already refused, the provider repeats it again: refused before any prompt");

    // P4. The guard is about this exact list: a list with one rate changed is a new request, asks, and imports.
    world.againId = "import-changed-list"; world.csv = CSV_CHANGED;
    const P4 = await turn("The post price changed to 19.10; import the updated list");
    const lib4 = await library();
    step("a-changed-list-asks-and-imports", `books ${JSON.stringify(lib4)}; prompts ${JSON.stringify(P4.prompts)}`, P4.prompts.filter((t) => /Import a price book/.test(t)).length === 1 && lib4.books.length === 2 && lib4.revision === 2);
    await page.locator('[data-tool="import_price_book"]').last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "04-changed-list-imported.png", "a list with one rate changed is a different import: the person is asked, it is imported, and the library has two books");

    // B1. Backup, outage, automatic retry, replay under a new call ID at the same project revision.
    world.mode = "backup"; world.failedAfter = false; world.replaySent = false; world.againId = null;
    const bk0 = await backups();
    const B1 = await turn("Back up the workspace as Before the roof");
    const bk1 = await backups();
    step("the-backup-asked-once-and-was-allowed", JSON.stringify(B1.prompts), B1.prompts.filter((t) => /Save a workspace backup/.test(t)).length === 1);
    step("the-provider-really-replayed-the-backup-under-a-new-call-id", JSON.stringify(callIds(B1.since, "capture_project_backup")), callIds(B1.since, "capture_project_backup").length === 2);
    step("exactly-one-new-backup-after-the-failure-retry-and-replay", `${bk0.length} -> ${JSON.stringify(bk1)}`, bk1.length === bk0.length + 1);
    const r4 = await lastRefusal("capture_project_backup");
    step("the-backup-refusal-is-visible-and-names-the-project-revision", r4, /Same backup already stored; not executed\. This exact backup was saved at project revision \d+/.test(r4));
    await shot(page, dir, "05-backup-replay-refused.png", "a backup was stored, the provider failed, and its retry repeated the backup under a new call ID: refused with no second prompt; one new backup");

    // B2. A later message repeats it; B3. a backup under another name is a new request.
    world.againId = "backup-again-from-a-later-message";
    const B2 = await turn("Back that up again please");
    const bk2 = await backups();
    step("a-later-backup-repeat-is-refused-before-it-asks", `${JSON.stringify(bk2)}; prompts ${JSON.stringify(B2.prompts)}`, bk2.length === bk1.length && !B2.prompts.some((t) => /Save a workspace backup/.test(t)));
    await lastRefusal("capture_project_backup");
    await shot(page, dir, "06-backup-later-message-refused.png", "a later message repeats the same backup: refused before any prompt, no new backup");
    world.againId = "backup-other-name"; world.backupName = "After the roof";
    const B3 = await turn("Now back it up as After the roof");
    const bk3 = await backups();
    step("a-backup-under-another-name-asks-and-runs", `${JSON.stringify(bk3)}; prompts ${JSON.stringify(B3.prompts)}`, B3.prompts.filter((t) => /Save a workspace backup/.test(t)).length === 1 && bk3.length === bk2.length + 1);
    const unexpected = errors.filter((e) => !/Failed to load resource|status of (401|502|503)/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "X-14", red, failure, evidence });
