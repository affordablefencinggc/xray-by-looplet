// Z-08, second pass. The first proof (2026-10-22-z08-errors-without-secrets) covered the three AI transports and credentials shaped as Bearer/Basic, sk-, AIza, fc- and
// name=value. This run covers what it could not:
//   - the credential shapes added since (JWT, GitHub and AWS keys, user:password URLs, credentials in a query string, cookie headers, private key blocks, a long random token);
//   - the app's own error collector, the Diagnostics drawer, which keeps console lines, uncaught errors and unhandled rejections for the session;
//   - the two client transports that showed server error text raw (the external MCP connection dialog and the supplier research panel).
// Every credential below is invented and assembled from parts. The server routes are scripted to answer as a hostile or broken service could; nothing leaves the browser.
// The Diagnostics step raises a console line, an uncaught error and an unhandled rejection from the page (as any failing code would); those lines are marked PROBE and are
// excluded from the console audit, because the page's own console naturally shows what the probe logged: what is audited is what the APP stored and displayed.
//   node z08-errors-without-secrets.mjs [--base=...] [--expect-red] [--tag=name]
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { assert, boot, clean, conclude, currentPacketId, eachViewport, finish, installProvider, makeEvidence, openAssistant, repoRootOf, send, settleTask, shotWriter, startApp, turnOffDeveloperReview, PORT } from "./lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `z08-errors-without-secrets-red${tag ? "-" + tag : ""}.json` : "z08-errors-without-secrets.json");
const evidence = makeEvidence({ schema: "xray.z08.errors-without-secrets/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/lib/credentialShapes.ts", "src/studio/diagnosticsBuffer.ts", "src/studio/WorkspaceDiagnostics.tsx", "src/studio/McpConnectionButton.tsx", "src/studio/pricing/PricingResearchPanel.tsx", "src/studio/assistant/transport.ts", "src/studio/assistant/useAssistantChat.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const fake = (...parts) => parts.join("");
const PLANTED = {
  jwt: fake("ey", "Jhb", "GciOiJIUzI1NiJ9") + "." + fake("ey", "JzdWIiOiJzeW50aGV0aWMtdXNlciIsImV4cCI6MQ") + ".Zm9yLXRlc3RzLW9ubHktbm90LWEtcmVhbC1zaWduYXR1cmU",
  github: fake("gh", "p_", "cy1biPlMs686bueJHjMuSEZJEkY38NR6OYwh"),
  aws: fake("AK", "IA", "QWERTYUIOP123456"),
  userinfo: "Hunter2PassXyz",
  query: "ZZtop123456789",
  cookie: "SYNTHsession123456",
  random: "hcASkQSb5yDWxoaCXNzB3Jw2ChhrTXd9LNDkGhBt",
  pem: "MIIBVgIBADANBgkqhkiG9w0BAQEFAASCAUAwggE8AgEAAkEA",
};
const hostile = (where) => `${where} failed: session ${PLANTED.jwt} for token ${PLANTED.github} and key ${PLANTED.aws}; trace ${PLANTED.random}; GET https://svc:${PLANTED.userinfo}@host.example.invalid/v1/items?api_key=${PLANTED.query}&q=pine returned 403 with Cookie: sid=${PLANTED.cookie}; theme=dark then -----BEGIN PRIVATE KEY-----\n${PLANTED.pem}\n-----END PRIVATE KEY-----`;
const findPlanted = (text) => Object.entries(PLANTED).find(([, value]) => text.includes(value))?.[0] ?? null;

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.planted = Object.keys(PLANTED);
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: String(text).slice(0, 600) }); if (!pass) throw Error(`${vp.name}: ${id}: ${String(text).slice(0, 300)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    const consoleLines = [], requests = [];
    page.on("console", (m) => consoleLines.push(m.type() + ": " + m.text()));
    page.on("request", (r) => requests.push({ url: r.url(), method: r.method(), body: r.postData() ?? "" }));
    // Hostile scripted services: the assistant route (a refusal with hostile text), the MCP setup route and the supplier research route.
    await installProvider(page, { fail: () => ({ status: 502, json: { error: hostile("assistant"), retryable: false } }) });
    await page.route("**/api/mcp-connection", (route) => route.fulfill({ status: 503, json: { error: hostile("external MCP setup") } }));
    await page.route("**/api/pricing-research", (route) => {
      if (route.request().method() === "GET") return route.fulfill({ json: { provider: "Firecrawl", configured: true, available: true, message: "Deterministic test fixture" } });
      const now = new Date().toISOString();
      return route.fulfill({ status: 502, json: { failure: { schema: "xray.pricing-research/v1", requestId: "req-z08", code: "upstream-error", message: hostile("supplier search").slice(0, 590), retryable: true, startedAt: now, finishedAt: now } } });
    });
    const dir = "z08/" + vp.name;

    // 1. The assistant: the route answers with hostile text. The chat shows the failure with every credential replaced.
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    const previous = await currentPacketId(page);
    await send(page, "Explain what this workspace is for");
    await settleTask(page, previous);
    const chat = clean(await page.locator(".live-assistant-panel").first().innerText());
    step("the-failure-is-shown-in-the-chat", chat.slice(-500), /assistant failed/.test(chat));
    step("no-credential-in-the-chat", findPlanted(chat) ?? "none of the 8 planted credentials", findPlanted(chat) === null);
    step("the-chat-says-what-was-replaced", "[redacted]", /\[redacted\]/.test(chat));
    await page.locator(".assistant-chat-error").last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "01-assistant-failure-redacted.png", "the assistant's failure with a JWT, GitHub and AWS keys, a user:password URL, a query-string key, a cookie, a long random token and a private key all replaced by [redacted]");

    // 2. The Diagnostics drawer: a console line, an uncaught error and an unhandled rejection are raised from the page.
    await page.evaluate((text) => {
      console.error("PROBE console.error: " + text);
      setTimeout(() => { throw new Error("PROBE uncaught: " + text); }, 0);
      Promise.reject(new Error("PROBE rejection: " + text));
    }, hostile("probe"));
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Expand workspace diagnostics" }).click(); await page.waitForTimeout(500);
    await page.getByRole("tab", { name: /Errors/ }).click(); await page.waitForTimeout(500);
    const drawer = clean(await page.locator("#workspace-diagnostics-content").innerText());
    step("the-drawer-recorded-the-three-probes", drawer.slice(0, 300), /PROBE console\.error/.test(drawer) && /PROBE uncaught/.test(drawer) && /PROBE rejection/.test(drawer));
    step("no-credential-in-the-drawer", findPlanted(drawer) ?? "none of the 8 planted credentials in the Errors tab", findPlanted(drawer) === null);
    await shot(page, dir, "02-diagnostics-errors-redacted.png", "the Diagnostics drawer, Errors tab: the console line, the uncaught error and the unhandled rejection are kept with their credentials replaced");
    // At tablet width the floating assistant panel sits over the drawer's collapse button (a layout finding, reported separately), so it is operated from the keyboard.
    const collapse = page.getByRole("button", { name: "Collapse workspace diagnostics" });
    await collapse.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(400);

    // 3. The external MCP connection dialog: the route's error text is shown with credentials replaced.
    await page.getByRole("button", { name: "MCP connections" }).click(); await page.waitForTimeout(900);
    const mcp = clean(await page.locator(".mcp-connection-body").innerText());
    step("the-mcp-dialog-shows-the-failure", mcp.slice(0, 300), /external MCP setup failed/.test(mcp));
    step("no-credential-in-the-mcp-dialog", findPlanted(mcp) ?? "none of the 8 planted credentials", findPlanted(mcp) === null);
    await shot(page, dir, "03-mcp-dialog-redacted.png", "the external MCP connection dialog shows the route's failure with every credential replaced");
    await page.getByRole("button", { name: "Close External model connections" }).click(); await page.waitForTimeout(400);

    // 4. The supplier research panel: a failure whose message carries credentials.
    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    const research = page.locator('section[aria-label="Supplier product research"]');
    await research.waitFor({ timeout: 60000 });
    await research.locator("#pricing-research-query").fill("90x45 MGP10 treated pine");
    await research.getByRole("button", { name: "Search supplier products" }).click();
    await research.locator(".pricing-research-failure").waitFor({ timeout: 20000 });
    const failureText = clean(await research.locator(".pricing-research-failure").innerText());
    step("the-research-panel-shows-the-failure", failureText.slice(0, 300), /supplier search failed/.test(failureText));
    step("no-credential-in-the-research-panel", findPlanted(failureText) ?? "none of the 8 planted credentials", findPlanted(failureText) === null);
    await research.locator(".pricing-research-failure").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "04-supplier-research-failure-redacted.png", "the supplier research panel shows the failure with every credential replaced");

    // 5. Every place the page keeps or sends anything.
    const storage = await page.evaluate(() => ({ local: JSON.stringify({ ...localStorage }), session: JSON.stringify({ ...sessionStorage }), title: document.title, href: location.href, name: window.name }));
    const dom = await page.content();
    const checks = [["page DOM", dom], ["localStorage", storage.local], ["sessionStorage", storage.session], ["title, address and window name", [storage.title, storage.href, storage.name].join(" ")],
      ["app console output (the PROBE lines excluded)", consoleLines.filter((l) => !/PROBE/.test(l)).join("\n")], ["every request the page sent", requests.map((r) => r.method + " " + r.url + "\n" + r.body).join("\n")]];
    for (const [name, text] of checks) step("no-credential-in-" + name.replace(/[^a-z]+/gi, "-").toLowerCase(), `${name}: ${Buffer.byteLength(text)} bytes`, findPlanted(text) === null);
    // The saved task record of the failed assistant task, exported with the page's own button.
    // At both viewports: the assistant is opened if it is closed, and a missing task record is a failure, not a skipped check.
    await openAssistant(page);
    const summary = page.locator("details.assistant-work-packet summary");
    step("the-task-record-is-there-to-export", String(await summary.count()), (await summary.count()) > 0);
    {
      const open = await page.locator("details.assistant-work-packet").evaluate((el) => el.open);
      if (!open) await summary.click();
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
      const path = join(packageDir, "runs" + (red ? "-red" + (tag ? "-" + tag : "") : ""), dir, "records", "failed-task.json");
      mkdirSync(dirname(path), { recursive: true });
      await download.saveAs(path);
      const record = readFileSync(path, "utf8");
      step("no-credential-in-the-exported-task-record", `${Buffer.byteLength(record)} bytes`, findPlanted(record) === null);
    }
    const unexpected = errors.filter((e) => !/PROBE|Failed to load resource|status of (502|503)/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, "z08/" + vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "Z-08", red, failure, evidence });
