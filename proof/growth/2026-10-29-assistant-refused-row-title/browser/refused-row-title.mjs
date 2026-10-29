// A tool row that has not completed says what was attempted, not the done title. Before this change a refused row read
// "Imported a price book" beside its red "not executed" sentence, and a row waiting at the permission prompt read the same.
// At 1280x800 and 834x1112, with real pointer and keyboard events, through the app's own chat, permission gate, tools and stores:
//   the stand-in asks to import a synthetic price list; while the permission prompt waits, the row reads "Import a price book";
//   Allow once: the row reads "Imported a price book"; the stand-in then repeats the import under a new call ID, which the app
//   refuses before any prompt (X-14's content guard): that row reads "Import a price book" with the refusal beside it.
// The provider is a scripted stand-in behind the app's own route (no live model). The price list is synthetic.
//   node refused-row-title.mjs [--base=...] [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { answerPrompts, boot, call, clean, conclude, currentPacketId, eachViewport, finish, hasToolResult, idle, installProvider, makeEvidence, openAssistant, openSyntheticDrawing, repoRootOf, send, settleTask, shotWriter, startApp, turnOffDeveloperReview, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `refused-row-title-red${tag ? "-" + tag : ""}.json` : "refused-row-title.json");
const evidence = makeEvidence({ schema: "xray.assistant.refused-row-title/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/assistant/toolReceipt.ts", "src/studio/assistant/ConversationView.tsx", "src/studio/assistant/permissions.ts", "src/studio/assistant/conversation.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const CSV = "Stock code,Description,Unit,Rate\r\nP100,Treated pine post 100x100,each,18.50\r\nP101,Treated pine rail 75x50,m,6.20\r\n";
const METADATA = { supplier: "Synthetic Timber Supplies", currency: "AUD", taxBasis: "exclusive", effectiveDate: "2026-10-01", sourceReference: "Synthetic list typed for the refused-row run" };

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
    let repeated = false;
    await installProvider(page, {
      decide: ({ last, jobId, turns: seen }) => {
        if (last === null) return call("read_workflow_route", { expectedJobId: jobId, workflow: "inspect" });
        if (last.name === "read_workflow_route" && !last.isError) return call("read_project_context", {}, "context-" + seen.length);
        if (last.name === "read_project_context" && !last.isError) return call("read_price_books", { expectedJobId: jobId }, "books-" + seen.length);
        if (last.name === "read_price_books" && !last.isError)
          return call("import_price_book", { expectedJobId: jobId, expectedLibraryRevision: last.json.libraryRevision, bookName: "Synthetic timber", csvText: CSV, metadata: METADATA }, "import-first");
        if (last.name === "import_price_book" && !last.isError && !repeated) {
          // The provider repeats the same import under a NEW call ID, with the library revision it read before.
          repeated = true;
          return call("import_price_book", { expectedJobId: jobId, expectedLibraryRevision: 0, bookName: "Synthetic timber", csvText: CSV, metadata: METADATA }, "import-again-" + seen.length);
        }
        if (last.name === "import_price_book") return [{ text: last.isError ? "That was refused: " + last.text.slice(0, 160) : "The list was imported." }];
        return null;
      },
    });
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    await openSyntheticDrawing(page);
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    const books = () => page.evaluate(async (id) => { const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts"); return readBrowserPriceBooks(id).value.books.length; }, jobId);
    const rowTitle = (selector) => page.locator(selector).last().locator(".assistant-tool-title").innerText().then((t) => t.trim());

    // 1. The stand-in asks to import; while the prompt waits, the row says what is being attempted.
    const previous = await currentPacketId(page);
    await send(page, "Import this synthetic timber price list (Synthetic Timber Supplies, AUD, ex tax, effective 1 October 2026)");
    const card = page.locator('.assistant-permission-card[role="alertdialog"]').first();
    await card.waitFor({ timeout: 90000 });
    const asked = (await card.locator("strong").first().innerText()).trim();
    const waiting = await rowTitle('[data-tool="import_price_book"]');
    const waitingText = clean(await page.locator('[data-tool="import_price_book"]').last().innerText());
    step("while-the-prompt-waits-the-row-says-what-is-attempted", `prompt "${asked}" | row "${waiting}" | ${waitingText}`, waiting === "Import a price book" && /Import a price book/.test(asked));
    await shot(page, vp.name, "01-waiting-row-says-import.png", "the permission prompt for the import, with the waiting row reading Import a price book");

    // 2. Allow once; the import is done and that row says so; the repeat under a new ID is refused before any prompt.
    await card.getByRole("button", { name: "Allow once", exact: true }).click();
    const more = await answerPrompts(page, () => "Allow once");
    await settleTask(page, previous); await idle(page, 600);
    step("one-prompt-only", JSON.stringify(more), more.length === 0);
    const done = await rowTitle('[data-tool="import_price_book"]:not([data-failed])');
    step("the-completed-row-says-it-was-done", done, done === "Imported a price book");
    const refusedRow = page.locator('[data-tool="import_price_book"][data-failed]').last();
    const refusedText = clean(await refusedRow.innerText());
    const refused = await rowTitle('[data-tool="import_price_book"][data-failed]');
    step("the-refused-row-says-what-was-attempted", `title "${refused}" | ${refusedText}`, refused === "Import a price book" && /Same price book import already done; not executed/.test(refusedText));
    const count = await books();
    step("one-book", String(count), count === 1);
    await refusedRow.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "02-refused-row-says-import.png", "the done row reads Imported a price book; the refused repeat reads Import a price book beside the refusal");
    const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "refused-row title", red, failure, evidence });
