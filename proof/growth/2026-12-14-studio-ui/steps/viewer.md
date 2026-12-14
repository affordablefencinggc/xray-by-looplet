# Open local studies without adding measured evidence

Changes in bddd598e9 add the Local study action, `StudyViewer.tsx`, `studyModel.ts`, `studySky.ts` and scoped handling in `SourceBuildingViewer.tsx`. The picker accepts bounded, inferred study JSON. It rejects calibrated evidence, schedules and oversized or malformed meshes. The session has its own renderer lifecycle and suppresses publication of a project camera. No application sample or customer document is needed.

[Desktop](../after-study-desktop.png) · [Phone](../after-study-phone.png) · [Tablet](../after-study-tablet.png) · [Morning with HUD hidden](../after-study-facade.png) · [Golden](../after-study-golden.png) · [Dusk](../after-study-dusk.png)

The [browser record](../after-study.json) shows a changed orbit camera and closed study on Exit. The test visited Reframe and the HUD keyboard shortcut. The screenshots show live lighting and the inferred label. The reader and invalid evidence cases run in the registered `adversarialCancelFiles.test.ts` suite. See [test totals](../test-summary.txt).

No project save, render download, geometry pass export, quote or publication was executed during the read-only audit. Screenshots are captured WebGL frames. The web build uses a local entry, [explained here](gates.md).
