import { chromium } from "playwright";
import { join } from "node:path";

const proofDir = join(process.cwd(), "proof/growth/project-photo-isolation");
const backupPath = join(proofDir, "synthetic-b-photo-backup.xray-backup.json");
const browser = await chromium.connectOverCDP("ws://127.0.0.1:52658/devtools/browser/14e6297f-d7cd-4266-8907-a596a00378cd");
const context = browser.contexts()[0];
const page = context.pages().find(item => item.url().includes("127.0.0.1:8080"));
if (!page) throw new Error("Isolated photo-test browser tab was not found.");

const downloadPromise = page.waitForEvent("download", { timeout: 10_000 });
await page.getByRole("button", { name: "Download", exact: true }).click();
const download = await downloadPromise;
await download.saveAs(backupPath);
console.log(JSON.stringify({ step: "download", suggestedFilename: download.suggestedFilename(), saved: backupPath }));

const input = page.getByLabel("Import project backup file");
const chooserPromise = page.waitForEvent("filechooser", { timeout: 10_000 });
await page.getByRole("button", { name: "Import backup", exact: true }).click();
const chooser = await chooserPromise;
await chooser.setFiles(backupPath);
console.log(JSON.stringify({ step: "file-chooser", acceptedFiles: chooser.isMultiple() ? "multiple" : "single" }));
await page.getByRole("heading", { name: "Review imported backup", exact: true }).waitFor();
await page.getByRole("button", { name: "Cancel import", exact: true }).click();
console.log(JSON.stringify({ step: "cancel-import", previewCleared: await page.getByRole("heading", { name: "Review imported backup", exact: true }).count() === 0 }));

const chooserPromise2 = page.waitForEvent("filechooser", { timeout: 10_000 });
await page.getByRole("button", { name: "Import backup", exact: true }).click();
const chooser2 = await chooserPromise2;
await chooser2.setFiles(backupPath);
await page.getByRole("heading", { name: "Review imported backup", exact: true }).waitFor();
const importedText = await page.locator(".backup-preview").innerText();
if (!importedText.includes("1 original photos")) throw new Error("Imported preview did not contain the expected single photo.");
await page.getByRole("button", { name: "Add to backup library", exact: true }).click();
await page.getByText("Verified package added to the library. The open workspace was not changed.", { exact: true }).waitFor();
await page.getByRole("button", { name: "Active (2)", exact: true }).waitFor();
console.log(JSON.stringify({ step: "add-imported-backup", previewPhotoCount: 1, activeBackups: 2, currentProject: await page.getByText("Synthetic Isolation Project B", { exact: true }).count() > 0 }));

await page.screenshot({ path: join(proofDir, "backups-after-import-desktop.png"), fullPage: false });
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: join(proofDir, "backups-after-import-mobile.png"), fullPage: false });
console.log(JSON.stringify({ step: "viewport", width: page.viewportSize().width, documentWidth: await page.evaluate(() => document.documentElement.scrollWidth) }));
process.exit(0);
