// A census, not a pass/fail walk: type a wrong value into every numeric-looking box on the screens a person can reach, and record what the screen says.
//   screens    walks every screen the standing smoke gate walks (empty project plus a synthetic drawing), 1280x800, and types "abc" (or -5 into a number box) into each box
//   architect  Design > Architectural workspace with the demonstration design: every number box of every kind of object gets -5, 0 and 99999999
// The result is a JSON summary: how many boxes, and for each wrong entry the text the screen added and whether it is a raw schema dump.
//   node invalid-input-census.mjs <base url> --area=screens|architect --label=before|after
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { MAIN_NAV, TOOLS_NAV, newGroups, isSafeToOpen } from "../../../../scripts/smoke-screens-lib.mjs";
import { boot, clean, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8124/";
const area = (process.argv.find((a) => a.startsWith("--area=")) ?? "--area=screens").slice(7);
const label = (process.argv.find((a) => a.startsWith("--label=")) ?? "--label=run").slice(8);
const out = join(import.meta.dirname, `census-${area}-${label}.json`);
const vp = viewports[0];
const RAW = /expected number|received NaN|Invalid (input|string)|must match pattern|"origin"|too_small|too_big|\[ \{/;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic census source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const NUMERIC_WORDS = /(qty|quantity|percent|%|width|length|height|distance|rate|price|cost|amount|count|waste|margin|markup|tax|spacing|depth|size|hours|days|number of|metres|mm\b|\bm\b|area|pitch|slope|thickness|diameter|offset|radius|angle|budget|total|allowance|contingency|discount|gst|fee)/i;

const browser = await chromium.launch({ headless: true });
const errors = [];
const { context, page } = await boot(browser, vp, baseUrl, errors);
const summary = { schema: "xray.u09.invalid-input-census/v1", area, label, baseUrl, viewport: vp.name, startedAt: new Date().toISOString(), entries: [] };

const snapshot = (p) => p.evaluate(() => ({ lines: document.body.innerText.split(/\n+/).map((s) => s.trim()).filter(Boolean), invalid: document.querySelectorAll('[aria-invalid="true"]').length }));
async function typeBad(loc, text) { await loc.scrollIntoViewIfNeeded({ timeout: 3000 }); await loc.click({ timeout: 3000 }); await page.keyboard.press("Control+A"); await page.keyboard.type(text, { delay: 4 }); await page.keyboard.press("Tab"); await page.waitForTimeout(300); }

if (area === "screens") {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click({ force: true })]);
  await chooser.setFiles({ name: "census.svg", mimeType: "image/svg+xml", buffer: Buffer.from(SVG) });
  await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary !== null && s.lastSavedJobRevision === s.job.revision && s.persistenceError === null; }, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const readGroups = () => page.evaluate(() => {
    const visible = (el) => !!(el.offsetParent || el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden" && !el.closest("details:not([open])");
    const TAB_GROUP = /\b(views?|tabs?|workspaces?)\b/i;
    const text = (b) => (b.getAttribute("aria-label") || b.textContent || "").trim().replace(/\s+/g, " ");
    const groups = [], seen = new Set();
    const add = (container, label) => {
      if (seen.has(container)) return;
      const top = label === "Main workflow" || label === "Workspace tools";
      const tabLike = (b) => top || b.hasAttribute("aria-pressed") || b.hasAttribute("aria-selected") || b.getAttribute("role") === "tab";
      const buttons = [...container.querySelectorAll("button")].filter((b) => visible(b) && !b.disabled && text(b) && tabLike(b)).map(text);
      if (buttons.length >= 1) { seen.add(container); groups.push({ label, buttons }); }
    };
    for (const nav of document.querySelectorAll("nav[aria-label], [role=tablist], [role=group][aria-label]")) {
      if (!visible(nav)) continue;
      const label = nav.getAttribute("aria-label") || "tabs";
      if (nav.matches("[role=group]") && !TAB_GROUP.test(label)) continue;
      add(nav, label);
    }
    return groups.map((g) => ({ ...g, key: g.label + "|" + g.buttons.join("|") }));
  });
  const listInputs = () => page.evaluate((src) => {
    const re = new RegExp(src, "i");
    const visible = (el) => !!(el.offsetParent || el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden" && !el.closest("details:not([open])") && !el.closest("[hidden]");
    const labelOf = (el) => el.getAttribute("aria-label") || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent.trim().replace(/\s+/g, " ")) || el.closest("label")?.textContent.trim().replace(/\s+/g, " ").slice(0, 80) || el.getAttribute("placeholder") || el.name || "";
    const list = [];
    document.querySelectorAll("input").forEach((el, i) => {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (["checkbox", "radio", "file", "hidden", "range", "color", "button", "submit", "date", "search"].includes(type) || !visible(el) || el.disabled || el.readOnly) return;
      const label = labelOf(el), inputmode = el.getAttribute("inputmode") || "";
      if (type === "number" || /decimal|numeric/.test(inputmode) || re.test(label) || re.test(el.getAttribute("placeholder") || "")) list.push({ index: i, label, type, value: el.value, placeholder: el.getAttribute("placeholder") || "" });
    });
    return list;
  }, NUMERIC_WORDS.source);
  const probed = new Set();
  async function probe(path) {
    await page.waitForTimeout(900);
    for (const info of await listInputs()) {
      const key = `${info.label}|${info.type}|${info.placeholder}`; if (probed.has(key)) continue; probed.add(key);
      const loc = page.locator("input").nth(info.index), bad = info.type === "number" ? "-5" : "abc", entry = { screen: path.join(" > "), box: clean(info.label), type: info.type, typed: bad };
      try {
        const before = await snapshot(page); await typeBad(loc, bad); const after = await snapshot(page);
        entry.kept = (await loc.inputValue()) === bad; entry.ariaInvalid = (await loc.getAttribute("aria-invalid")) === "true";
        entry.said = after.lines.filter((l) => !before.lines.includes(l)).slice(0, 4).map((l) => clean(l).slice(0, 160));
        entry.rawSchemaText = entry.said.some((l) => RAW.test(l));
        await loc.click(); await page.keyboard.press("Control+A"); if (info.value) await page.keyboard.type(info.value, { delay: 2 }); else await page.keyboard.press("Delete"); await page.keyboard.press("Tab");
      } catch (error) { entry.error = clean(String(error.message).split("\n")[0]).slice(0, 120); }
      summary.entries.push(entry);
    }
  }
  const press = async (name, within) => (within ? page.locator(`[aria-label="${within}"]`).first() : page).locator(`button:text-is(${JSON.stringify(name)}):visible, button[aria-label=${JSON.stringify(name)}]:visible`).first().click({ timeout: 15000 });
  const visited = new Set();
  async function walkGroups(path, before, depth) {
    if (depth > 4) return;
    for (const group of newGroups(before, await readGroups()).filter((g) => g.label !== MAIN_NAV && g.label !== TOOLS_NAV)) for (const name of group.buttons) {
      if (!isSafeToOpen(name)) continue;
      const next = [...path, name], id = next.join(">") + "|" + group.key; if (visited.has(id)) continue; visited.add(id);
      const prior = await readGroups();
      try { await press(name, group.label === "toggle group" || group.label === "tabs" ? null : group.label); } catch { continue; }
      await probe(next); await walkGroups(next, prior, depth + 1);
    }
  }
  const main = (await readGroups()).find((g) => g.label === MAIN_NAV);
  for (const tab of main.buttons) {
    try { await press(tab, MAIN_NAV); } catch { continue; }
    await probe([tab]);
    const tools = (await readGroups()).find((g) => g.label === TOOLS_NAV)?.buttons ?? [];
    await walkGroups([tab], (await readGroups()).filter((g) => g.label === MAIN_NAV || g.label === TOOLS_NAV), 1);
    for (const tool of tools) {
      if (!isSafeToOpen(tool)) continue;
      try { await press(tool, TOOLS_NAV); } catch { continue; }
      await probe([tab, tool]);
      await walkGroups([tab, tool], (await readGroups()).filter((g) => g.label === MAIN_NAV || g.label === TOOLS_NAV), 1);
    }
  }
  // Settings is a drawer, not a screen: walk its tabs too.
  await page.getByRole("button", { name: "Settings", exact: true }).first().click(); await page.waitForTimeout(700);
  for (const tab of ["Appearance", "Layout", "Measurement", "Framing", "Discipline", "Price sheets", "Administration", "Account", "About this build"]) {
    try { await page.locator("aside").getByRole("button", { name: tab, exact: true }).first().click({ timeout: 5000 }); } catch { continue; }
    await probe(["Settings", tab]);
  }
} else {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);
  await page.locator("details.arch-design-tree > summary").click();
  const items = page.locator("details.arch-design-tree button[aria-pressed]"), n = await items.count(), kinds = new Set();
  const fields = () => page.locator("label.arch-field:visible input[type=number]");
  for (let i = 0; i < n; i++) {
    const objectName = clean((await items.nth(i).innerText()).trim().replace(/\s+/g, " ")), kind = objectName.replace(/[0-9]+/g, "#").slice(0, 12);
    if (kinds.has(kind)) continue; kinds.add(kind);
    await items.nth(i).click(); await page.waitForTimeout(400);
    const count = await fields().count(), names = [];
    for (let k = 0; k < count; k++) names.push(clean(await fields().nth(k).evaluate((e) => e.closest("label").innerText.trim().replace(/\s+/g, " "))));
    for (let k = 0; k < count; k++) for (const bad of ["-5", "0", "99999999"]) {
      const cur = await fields().nth(k).inputValue();
      await typeBad(fields().nth(k), bad);
      // What a person can read: the banner (when it is in view) and the sentence under the box.
      const said = (await page.locator(".arch-error, .arch-field-problem").allInnerTexts()).map((t) => clean(t).replace(/\s+/g, " ").trim()).filter(Boolean);
      const inline = (await page.locator(".arch-field-problem").count()) > 0;
      summary.entries.push({ object: objectName, box: names[k], typed: bad, was: cur, said: [...new Set(said)].map((t) => t.slice(0, 200)), sentenceUnderTheBox: inline, rawSchemaText: said.some((t) => RAW.test(t)), refused: said.length > 0 });
      await page.locator('.arch-error button[aria-label="Dismiss drafting error"]').click().catch(() => {});
      if ((await fields().nth(k).inputValue()) !== cur) { await typeBad(fields().nth(k), cur); }
    }
  }
}
await context.close(); await browser.close();
const e = summary.entries;
summary.counts = area === "screens"
  ? { boxes: e.length, saidSomething: e.filter((x) => x.said?.length).length, markedInvalid: e.filter((x) => x.ariaInvalid).length, rawSchemaText: e.filter((x) => x.rawSchemaText).length, typedTextKept: e.filter((x) => x.kept).length }
  : { entries: e.length, refused: e.filter((x) => x.refused).length, rawSchemaText: e.filter((x) => x.rawSchemaText).length, sentenceUnderTheBox: e.filter((x) => x.sentenceUnderTheBox).length };
summary.browserErrors = errors.map(clean);
summary.finishedAt = new Date().toISOString();
writeFileSync(out, JSON.stringify(summary, null, 2) + String.fromCharCode(10));
console.log(`${area} ${label}: ${JSON.stringify(summary.counts)}`);
