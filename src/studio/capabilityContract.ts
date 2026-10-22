/**
 * What this build delivers, where it is verified and what it does not do, in words a user can read inside the app (Z-13).
 * Every line is taken from LATEST-VERIFIED-BUILD.md or from a register row it names; capabilityContract.test.ts fails when the build
 * record moves on or a quoted limit disappears from it, so this page cannot quietly go stale.
 */
export const VERIFIED_BUILD_ID = "8e14ac427997";

export const CAPABILITY_CONTRACT = {
  buildId: VERIFIED_BUILD_ID,
  summary:
    "The latest verified build is a separately packaged, tested desktop executable. The normal installed app and its shortcut are not replaced by it, and publishing the code to GitHub does not update an installed copy.",
  delivers: [
    "The live assistant edits design elements by ID, calibrates, traces and approves takeoff evidence for a named person, and imports pasted price books.",
    "DXF, IFC and PDF export with hash receipts.",
    "An AI real life view in the web app.",
    "Wireframes, workbench tools and guardrails from the previous verified build, and the saves, sheets and pricing work of the third wave.",
  ],
  platforms: [
    { name: "Windows desktop (packaged executable)", status: "Verified", detail: "40 production and Windows-native scenario runs passed, and native graceful shutdown passed." },
    { name: "Web app", status: "Verified for the declared journeys only", detail: "Parity with the desktop build is asserted only for the journeys the project has declared." },
    { name: "Installed application (the normal shortcut)", status: "Not verified", detail: "Only the separately packaged executable was tested." },
    { name: "macOS and Linux", status: "Not tested", detail: "No build or test run exists for these systems." },
  ],
  limits: [
    { text: "An eight-tool assistant request pauses once at the eight-step cap", source: "LATEST-VERIFIED-BUILD.md" },
    { text: "AI rendering is web-only (the native build refuses with a clear message)", source: "LATEST-VERIFIED-BUILD.md" },
    { text: "the native two-window stale notice is not drivable through CDP", source: "LATEST-VERIFIED-BUILD.md" },
    { text: "DWG exchange works only in the Windows desktop app; other platforms return an explicit unavailable result", source: "register row I-02" },
  ],
} as const;
