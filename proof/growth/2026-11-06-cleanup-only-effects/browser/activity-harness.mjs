// Loaded into the running app's page as a blob by hide-show-journey.mjs. It mounts the REAL components (the hook, the panels: whatever the journey names) on the app's own React, either
//   activity  under <Activity mode>: the page offers real "Hide ... panel" and "Show ... panel" buttons that switch the mode (React hides the tree: every cleanup, state kept; shows it: only the setups), or
//   strict    under <StrictMode> (what the web entry of the app does in development: setup, cleanup, setup at mount), with nothing hidden.
// The app itself never hides a tree (probe-app-hides-nothing.mjs), so this is the harness's own mount, drawn over the app on a white overlay. The journey presses its buttons with real pointer events.
// The parents the components have in the app are played here: ProjectLibrary owns the archive's busy flag and SourceTakeoffPanel the transfer panel's; both are printed so the journey can read them.
export function mountHarness({ React, createRoot, mods, panels, wrap }) {
  const { Activity, StrictMode, useState, createElement: h, Fragment } = React;
  const { useDesignConfirmation } = mods.confirm, { TakeoffTransferPanel } = mods.takeoff, { restoreTakeoff } = mods.altitude, { ProjectPortableArchive } = mods.archive, { NccLibrary } = mods.ncc;

  function ConfirmHost({ onResult }) {
    const { confirmDesign, confirmation } = useDesignConfirmation();
    return h(Fragment, null,
      h("button", { type: "button", className: "pill", "data-harness": "ask", onClick: () => { onResult("waiting for an answer"); void confirmDesign("Replace the roof? (synthetic design question)").then((accepted) => onResult(accepted ? "answered yes" : "answered no")); } }, "Ask a design question"),
      confirmation);
  }
  const session = restoreTakeoff(window.localStorage, "hide-show-harness");

  function Harness() {
    const [mode, setMode] = useState({ confirm: "visible", takeoff: "visible", archive: "visible", ncc: "visible" });
    // The same switch the buttons use, for a panel that is modal (the page behind a modal dialog cannot be clicked): called from the page, the way a router or a tab layer would hide a tree.
    window.__harnessSet = (key, value) => setMode((m) => ({ ...m, [key]: value }));
    const [confirmResult, setConfirmResult] = useState("not asked");
    const [takeoffBusy, setTakeoffBusy] = useState(false);
    const [archiveBusy, setArchiveBusy] = useState(false);
    const section = (key, title, body, status) => h("section", { key, "data-harness-panel": key, style: { border: "1px solid #888", borderRadius: 8, padding: 12, marginBottom: 14 } },
      h("h2", { style: { margin: "0 0 8px", font: "600 15px system-ui" } }, title),
      wrap === "activity" ? h("div", { style: { display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" } },
        h("button", { type: "button", className: "pill", "data-harness": `hide-${key}`, onClick: () => setMode((m) => ({ ...m, [key]: "hidden" })) }, `Hide ${key} panel`),
        h("button", { type: "button", className: "pill", "data-harness": `show-${key}`, onClick: () => setMode((m) => ({ ...m, [key]: "visible" })) }, `Show ${key} panel`),
        h("span", { "data-harness": `mode-${key}`, style: { alignSelf: "center", font: "13px system-ui" } }, `mode: ${mode[key]}`)) : null,
      status ? h("p", { "data-harness": status[0], style: { margin: "0 0 8px", font: "13px system-ui" } }, status[1]) : null,
      wrap === "activity" ? h(Activity, { mode: mode[key] }, body) : body);
    const sections = [];
    if (panels.includes("confirm")) sections.push(section("confirm", "useDesignConfirmation (the design-change question)", h(ConfirmHost, { onResult: setConfirmResult }), ["confirm-result", `The question: ${confirmResult}`]));
    if (panels.includes("takeoff")) sections.push(section("takeoff", "TakeoffTransferPanel (import and backup)", h(TakeoffTransferPanel, { session, disabled: false, sourceReady: true, onBusyChange: setTakeoffBusy, onApply: () => null }), ["takeoff-parent-busy", `The parent's busy flag: ${takeoffBusy}`]));
    if (panels.includes("archive")) sections.push(section("archive", "ProjectPortableArchive (export and import)", h(ProjectPortableArchive, { busy: archiveBusy, ready: true, onBusyChange: setArchiveBusy }), ["archive-parent-busy", `The parent's busy flag: ${archiveBusy}`]));
    if (panels.includes("ncc")) sections.push(section("ncc", "NccLibrary (NCC reference library)", h(NccLibrary, { onAttach: () => {}, initialTopic: "" }), null));
    return h("div", { "data-harness-root": wrap, style: { maxWidth: 820, margin: "0 auto" } },
      h("p", { style: { font: "13px system-ui", margin: "0 0 12px" } }, wrap === "activity" ? "Harness: the real components under React Activity (Hide and Show buttons switch it)." : "Harness: the real components under StrictMode (development: setup, cleanup, setup at mount), nothing hidden."),
      sections);
  }
  const host = document.createElement("div");
  host.id = "hide-show-harness";
  Object.assign(host.style, { position: "fixed", inset: "0", overflow: "auto", background: "#fff", color: "#111", padding: "16px", zIndex: "2147483000" });
  document.body.append(host);
  createRoot(host).render(wrap === "strict" ? h(StrictMode, null, h(Harness)) : h(Harness));
}
