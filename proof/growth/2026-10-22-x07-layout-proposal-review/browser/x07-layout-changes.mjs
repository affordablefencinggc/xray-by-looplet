// Pricing-rows copy (2026-10-29, w-assistant) of proof/growth/2026-10-29-assistant-x07/browser/x07-layout-changes.mjs, so this row's commit-pinned verifier reads its newest journey from this package. Outputs go to this package. Nothing else changed.
// X-07: a design proposal is reviewable on its own before it modifies the authored design, now with an overlay of what it changes.
// At 1280x800 and 834x1112 with real pointer events: Design > Architectural workspace > Load demonstration > AI layout > Generate AI
// proposal. A scripted stand-in provider (no live model) returns two proposals in turn:
//   A: the four outer walls only (the demonstration's partition and three openings are not in it);
//   B: the four outer walls and a new partition at x = 4500 mm.
// For each, the review pane shows the current design and the proposal side by side and, under them, the changes overlay with its sentence;
// the authored design record stays byte-identical until Apply. Discard after A; Apply after B, then Undo. The expected kept, removed and
// added counts are worked out by this harness from the saved design and the fixture, by matching wall end points (not by the app's code).
//   node x07-layout-changes.mjs [--base=...] [--expect-red] [--tag=name]
import { createHash } from "node:crypto";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, conclude, eachViewport, finish, makeEvidence, openDesignWithDemonstration, repoRootOf, shotWriter, startApp, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7) || (process.argv.find((a) => /^https?:\/\//.test(a)) ?? "");
const resultPath = join(import.meta.dirname, red ? `x07-layout-changes-red${tag ? "-" + tag : ""}.json` : "x07-layout-changes.json");
const evidence = makeEvidence({ schema: "xray.x07.layout-changes/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/architect/ArchitectAi.tsx", "src/studio/architect/layoutDiff.ts", "src/studio/architect/layoutDiff.css", "src/studio/architect/layoutAi.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const OUTER = [{ a: [0, 0], b: [9000, 0] }, { a: [9000, 0], b: [9000, 6000] }, { a: [9000, 6000], b: [0, 6000] }, { a: [0, 6000], b: [0, 0] }];
const PROPOSALS = [
  { name: "Synthetic open studio", assumptions: ["One open room; the workshop partition is not kept.", "Egress widths are not checked."], walls: OUTER, openings: [], rooms: [{ name: "Studio", point: [4500, 3000] }] },
  { name: "Synthetic split studio", assumptions: ["A partition at the middle of the plan.", "Egress widths are not checked."], walls: [...OUTER, { a: [4500, 0], b: [4500, 6000] }], openings: [],
    rooms: [{ name: "Studio", point: [2250, 3000] }, { name: "Workshop", point: [6750, 3000] }] },
];
const same = (p, q) => Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1;
/** The harness's own expectation: walls kept, removed and added between the saved level and a fixture proposal, by end points. */
function expected(saved, proposal) {
  const walls = saved.walls.filter((w) => w.levelId === saved.levels[0].id), used = new Set();
  let kept = 0;
  for (const w of proposal.walls) { const m = walls.find((c) => !used.has(c.id) && ((same(c.a, w.a) && same(c.b, w.b)) || (same(c.a, w.b) && same(c.b, w.a)))); if (m) { used.add(m.id); kept += 1; } }
  return { kept, removed: walls.length - kept, added: proposal.walls.length - kept, openingsRemoved: saved.openings.length };
}
const sentence = (e) => {
  const n = (c, one) => `${c} ${one}${c === 1 ? "" : "s"}`;
  return [`${n(e.kept, "wall")} kept`, e.removed && `${n(e.removed, "wall")} removed`, e.openingsRemoved && `${n(e.openingsRemoved, "opening")} removed`, e.added ? `${n(e.added, "wall")} added` : "no walls added"].filter(Boolean).join(", ") + ".";
};

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.provider = "scripted stand-in behind /api/architect-ai (no live model)";
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text).slice(0, 900) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text).slice(0, 400)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    const requests = [];
    await page.route("**/api/material-ai", (route) => route.fulfill({ json: { provider: "Gemini", model: "gemini-test-fixture", configured: true, available: true, message: "Deterministic test fixture" } }));
    await page.route("**/api/architect-ai", async (route) => {
      const raw = route.request().postData(), body = JSON.parse(raw);
      const result = PROPOSALS[Math.min(requests.length, PROPOSALS.length - 1)];
      requests.push({ width: body.width, depth: body.depth });
      return route.fulfill({ json: { run: { schema: "xray.architect-ai/v1", id: body.requestId, projectId: body.projectId, designRevision: body.designRevision, result,
        provider: "Gemini (deterministic fixture)", model: "gemini-test-fixture", requestDigest: sha256(raw) } } });
    });
    const stored = () => page.evaluate(() => { const k = Object.keys(localStorage).find((key) => /^xray:architect:v1:[^:]+$/.test(key)); return k ? localStorage.getItem(k) : null; });

    await openDesignWithDemonstration(page);
    const authored = await stored(), saved = JSON.parse(authored);
    step("the-demonstration-design-is-saved", `${saved.walls.length} walls, ${saved.openings.length} openings`, saved.walls.length === 5 && saved.openings.length === 3);
    await page.getByRole("button", { name: "AI layout", exact: true }).click();
    await page.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => /Generate AI proposal/.test(x.textContent || "")); return b && !b.disabled; }, null, { timeout: 30000 });

    const review = async (index) => {
      await page.getByRole("button", { name: "Generate AI proposal" }).click();
      const overlay = page.locator(".arch-ai-changes");
      await page.locator('svg[aria-label="AI layout proposal preview"]').waitFor({ timeout: 30000 });
      await page.waitForTimeout(600);
      const e = expected(saved, PROPOSALS[index]), want = sentence(e);
      const got = (await overlay.count()) ? await overlay.getAttribute("data-layout-changes") : null;
      step(`proposal-${"AB"[index]}-changes-sentence`, `${got} expected ${want}`, got === want);
      const marks = (await overlay.count()) ? await overlay.locator("svg").evaluate((svg) => ({
        removedDashed: [...svg.querySelectorAll("path,line")].filter((n) => n.getAttribute("stroke-dasharray") && /b42318|180, 35, 24/i.test(getComputedStyle(n).stroke + n.getAttribute("style"))).length,
        added: [...svg.querySelectorAll("path,line")].filter((n) => /0f7a3d|15, 122, 61/i.test(getComputedStyle(n).stroke + n.getAttribute("style"))).length,
      })) : { removedDashed: 0, added: 0 };
      step(`proposal-${"AB"[index]}-overlay-marks`, JSON.stringify(marks), marks.removedDashed > 0 && (e.added === 0 ? marks.added === 0 : marks.added > 0));
      step(`proposal-${"AB"[index]}-design-unchanged-while-reviewed`, "stored record identical: " + ((await stored()) === authored), (await stored()) === authored);
      await overlay.scrollIntoViewIfNeeded().catch(() => {});
      await shot(page, vp.name, `0${index + 1}-proposal-${"AB"[index]}-changes.png`, `proposal ${"AB"[index]}: side by side and the changes overlay; the design unchanged`);
      return e;
    };
    await review(0);
    await page.getByRole("button", { name: "Discard" }).click();
    await page.waitForTimeout(600);
    step("discard-leaves-the-design-byte-identical", "stored record identical: " + ((await stored()) === authored), (await stored()) === authored);
    const eb = await review(1);
    await page.getByRole("button", { name: "Apply reviewed proposal to this level" }).click();
    await page.waitForTimeout(2000);
    const after = JSON.parse(await stored());
    step("apply-makes-exactly-the-reviewed-change", `${after.walls.length} walls, ${after.openings.length} openings, revision ${saved.revision} -> ${after.revision}`,
      after.walls.length === eb.kept + eb.added && after.openings.length === 0 && after.revision > saved.revision);
    await page.getByRole("button", { name: "Drawing studio", exact: true }).click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: /^Undo/ }).first().click();
    await page.waitForTimeout(2000);
    const undone = JSON.parse(await stored());
    step("undo-returns-the-authored-walls", `${undone.walls.length} walls, ${undone.openings.length} openings`, undone.walls.length === 5 && undone.openings.length === 3);
    step("one-request-per-generate", String(requests.length), requests.length === 2);
    const unexpected = errors.filter((e) => !/Failed to load resource|pricing-research/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "X-07", red, failure, evidence });
