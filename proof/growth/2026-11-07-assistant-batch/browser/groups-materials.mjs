// Takeoff: the material imports (the Altitude takeoff's CSV and backup, and the project material register's backup).
import { join } from "node:path";
import { MAIN } from "./engine.mjs";

const FIX = (name) => join(import.meta.dirname, "..", "fixtures", name);
const TMP = join(import.meta.dirname, "..", "..", "..", "..", "node_modules", ".cache", "w-tmp");
const ALTITUDE_SHA = "0136bfd4e943f648a74ce0877e5c20ea835b045a679483f465f0a1738a6805a7";

export async function groupMaterials(env) {
  const { want, run } = env;
  // ---- A: the Altitude takeoff's own CSV and backup (Import materials CSV, Restore backup). That panel opens for one fixed source (ALTITUDE_SHA): the drawing's recorded
  //         hash is set to it in the store, exactly as the B-13 harness does (the only scaffolding).
  {
    const ctx = await env.freshContext({ drawing: true });
    const { page } = ctx;
    await page.evaluate(async (sha) => {
      const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(), docId = s.job.activeDocumentId;
      useStudio.setState({ job: { ...s.job, documents: s.job.documents.map((d) => (d.id === docId ? { ...d, sha256: sha } : d)) }, activePlanBinary: s.activePlanBinary ? { ...s.activePlanBinary, sha256: sha } : s.activePlanBinary });
    }, ALTITUDE_SHA);
    const region = page.getByRole("region", { name: "Altitude source takeoff" });
    const openTransfer = async (p) => {
      await MAIN(p, "Takeoff").click(); await p.waitForTimeout(600);
      await p.getByRole("button", { name: /Quantities & components/ }).first().click(); await p.waitForTimeout(600);
      const sw = p.getByRole("button", { name: "Components & source trials" }); if (await sw.count()) await sw.click().catch(() => {});
      await region.waitFor({ timeout: 30000 }); await p.waitForTimeout(400);
    };
    await openTransfer(page);
    const backupPath = join(TMP, `i13-${env.vp.name.slice(0, 3)}-inventory-backup.json`);
    const [dl] = await Promise.all([page.waitForEvent("download"), region.getByRole("button", { name: "Download backup", exact: true }).click()]);
    await dl.saveAs(backupPath);
    await page.waitForTimeout(2500);
    const transferCase = (o) => ({
      open: openTransfer, tabName: "Takeoff", timeoutMs: 30000,
      read: (p) => p.evaluate(() => {
        const s = document.querySelector('section[aria-label="Import and backup"]'); const alert = s?.querySelector('p[role="alert"]')?.innerText ?? ""; const prev = s?.querySelector('[aria-label="Transfer preview"]');
        return { text: prev ? prev.innerText : alert, review: !!prev, alert };
      }),
      done: (seen) => !!seen.alert || seen.review,
      cancel: async (p) => { await p.getByRole("button", { name: "Cancel import" }).click(); },
      ...o,
    });
    const viaAria = (label, path) => async (p) => { const [ch] = await Promise.all([p.waitForEvent("filechooser"), p.locator(`input[aria-label="${label}"]`).evaluate((i) => i.click())]); await ch.setFiles(path); };
    for (const [c, expect] of [
      [transferCase({ id: "transfer-csv-garbage", label: "Import materials CSV: a CSV with an unclosed quote", choose: viaAria("Materials CSV file", FIX("garbage.csv")), words: [], shot: "40-transfer-csv-garbage-refused.png" }), "refused"],
      [transferCase({ id: "transfer-csv-wrong-columns", label: "Import materials CSV: a CSV with other columns", choose: viaAria("Materials CSV file", FIX("not-a-price-sheet.csv")), words: ["Use the template headings"], shot: "41-transfer-csv-wrong-columns-refused.png" }), "refused"],
      [transferCase({ id: "transfer-csv-valid-cancel", label: "Import materials CSV: a valid CSV, Cancel import", choose: viaAria("Materials CSV file", FIX("synthetic-materials.csv")), reviewWords: ["Preview material import", "synthetic-materials.csv"], shotReview: "42-transfer-csv-review-before-cancel.png", shotAfter: "43-transfer-csv-after-cancel.png" }), "review"],
      [transferCase({ id: "transfer-backup-text-file", label: "Restore backup: a text file named .json", choose: viaAria("Inventory backup file", FIX("text-named.json")), words: [], shot: "44-transfer-backup-text-file-refused.png" }), "refused"],
      [transferCase({ id: "transfer-backup-not-a-backup", label: "Restore backup: JSON that is not an inventory backup", choose: viaAria("Inventory backup file", FIX("shopping-list.json")), words: [], shot: "45-transfer-backup-json-refused.png" }), "refused"],
      [transferCase({ id: "transfer-backup-valid-cancel", label: "Restore backup: the backup this app wrote, Cancel import", choose: viaAria("Inventory backup file", backupPath), reviewWords: ["Preview backup restore"], shotReview: "46-transfer-backup-review-before-cancel.png", shotAfter: "47-transfer-backup-after-cancel.png" }), "review"],
    ]) { if (want(c.id)) await run(ctx, c, expect); }
    await ctx.context.close();
  }
  // ---- B: the project material register (Project material takeoff > Restore backup)
  {
    const ctx = await env.freshContext({ drawing: true });
    const { page } = ctx;
    const panel = page.locator('section[aria-label="Project material takeoff"]');
    const openPanel = async (p) => {
      if (await panel.count()) return;
      await MAIN(p, "Takeoff").click(); await p.waitForTimeout(600);
      await p.getByRole("button", { name: "Quantities & components", exact: true }).first().click(); await p.waitForTimeout(600);
      await p.getByRole("button", { name: "Project material takeoff", exact: true }).first().click();
      await panel.waitFor({ timeout: 30000 });
    };
    await openPanel(page);
    await panel.getByRole("button", { name: "Source documents", exact: true }).click();
    await panel.getByRole("button", { name: "Register active drawing", exact: true }).click();
    await panel.getByText("Project material inventory saved.").waitFor({ timeout: 30000 });
    const registerBackup = join(TMP, `i13-${env.vp.name.slice(0, 3)}-materials-backup.json`);
    const [dl] = await Promise.all([page.waitForEvent("download"), panel.getByRole("button", { name: /Backup & report/ }).click()]);
    await dl.saveAs(registerBackup);
    await page.waitForTimeout(2500);
    const registerCase = (o) => ({
      open: openPanel, tabName: "Takeoff", timeoutMs: 30000,
      read: (p) => p.evaluate(() => {
        const s = document.querySelector('section[aria-label="Project material takeoff"]'); const prev = [...(s?.querySelectorAll(".takeoff-inspector") ?? [])].find((n) => /Restore preview/.test(n.innerText));
        const notices = [...(s?.querySelectorAll('[role="alert"], [role="status"], .takeoff-notice') ?? [])].map((n) => n.innerText.trim()).filter(Boolean).join(" | ");
        return { text: prev ? prev.innerText : notices, review: !!prev, alert: notices };
      }),
      done: (seen, before) => seen.review || (seen.alert && seen.alert !== before.alert),
      cancel: async (p) => { await p.getByRole("button", { name: "Cancel restore" }).click(); },
      ...o,
    });
    const viaLabelText = async (p, path) => { const [ch] = await Promise.all([p.waitForEvent("filechooser"), panel.locator("label.material-import").click()]); await ch.setFiles(path); };
    for (const [c, expect] of [
      [registerCase({ id: "register-text-file", label: "Restore backup (material register): a text file named .json", choose: (p) => viaLabelText(p, FIX("text-named.json")), words: [], shot: "48-register-text-file-refused.png" }), "refused"],
      [registerCase({ id: "register-json-not-a-backup", label: "Restore backup (material register): JSON that is not a register backup", choose: (p) => viaLabelText(p, FIX("shopping-list.json")), words: [], shot: "49-register-json-refused.png" }), "refused"],
      [registerCase({ id: "register-valid-cancel", label: "Restore backup (material register): the backup this app wrote, Cancel restore", choose: (p) => viaLabelText(p, registerBackup), reviewWords: ["Restore preview", "This replaces this project's material register only"], shotReview: "50-register-review-before-cancel.png", shotAfter: "51-register-after-cancel.png" }), "review"],
    ]) { if (want(c.id)) await run(ctx, c, expect); }
    await ctx.context.close();
  }
}
