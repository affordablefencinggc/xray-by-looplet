// U-02 analysis (2026-11-10): open a synthetic SVG drawing through the real "Open drawing" file chooser, on the dev server AND on a production build.
// The shared fixture (proof/growth/2026-10-22-x-assistant-fixture/fixture.mjs) waits for the saved state through `import("/src/studio/store.ts")`, a module path that only exists on the dev server; this helper waits for what a person sees instead
// (the file's name on the page, then a pause for the save), so the same probe runs against both.
export async function openDrawing(page, name, svgText) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click({ force: true })]);
  await chooser.setFiles({ name, mimeType: "image/svg+xml", buffer: Buffer.from(svgText) });
  await page.waitForFunction((n) => document.body.innerText.includes(n), name, { timeout: 60000 });
  await page.waitForTimeout(2500);
}
