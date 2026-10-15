/** Host-agnostic bridge — same contract as desktop/renderer/engine-client.js. */

export type XRayHost = "electron" | "tauri" | "web";

function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function detectHost(): XRayHost {
  if (typeof window === "undefined") return "web";
  const w = window as Window & {
    xray?: { runTakeoff?: (p: string) => Promise<unknown> };
  };
  if (w.xray?.runTakeoff) return "electron";
  if (isTauri()) return "tauri";
  return "web";
}

const PLAN_FILTER = {
  name: "Plans (PDF / DXF / SVG / IFC)",
  extensions: ["pdf", "dxf", "svg", "ifc"],
};

export async function pickAndRunTakeoff(): Promise<{
  name: string;
  takeoff: unknown | null;
  model: import("./sourceModel").PresentationModel | null;
  sourcePreviewUrl: string | null;
  sourceFile: Blob | null;
  viewMap: import("./viewMap").ViewMap | null;
  note: string;
}> {
  const host = detectHost();
  if (host === "tauri") {
    const { invoke } = await import("@tauri-apps/api/core");
    let picked: string | null = await invoke("xray_pick_plan");
    if (!picked) {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const viaPlugin = await open({ multiple: false, filters: [PLAN_FILTER] });
      picked = !viaPlugin || Array.isArray(viaPlugin) ? null : String(viaPlugin);
    }
    if (!picked) return { name: "", takeoff: null, model: null, sourcePreviewUrl: null, sourceFile: null, viewMap: null, note: "cancelled" };
    const result = await invoke<unknown>("xray_run_model", { pdfPath: picked });
    const envelope = result as { takeoff?: unknown; model?: unknown; view?: { map?: unknown; pdf?: string } | null };
    const { parsePresentationModel } = await import("./sourceModel");
    const model = parsePresentationModel(envelope?.model);
    const name = String(picked).split(/[/\\]/).pop() || String(picked);
    // A CAD source comes back with a PDF view of its sheet, as on the web path.
    const { parseViewMap } = await import("./viewMap");
    const viewMap = parseViewMap(envelope?.view?.map);
    const viewBlob = viewMap && envelope?.view?.pdf ? base64ToPdfBlob(envelope.view.pdf) : null;
    return {
      name,
      takeoff: envelope.takeoff ?? null,
      model,
      sourcePreviewUrl: viewBlob ? URL.createObjectURL(viewBlob) : null,
      sourceFile: viewBlob,
      viewMap: viewBlob ? viewMap : null,
      note: viewBlob
        ? "Deterministic engine · sheet drawn from the CAD file"
        : "Deterministic engine · source-linked components only",
    };
  }

  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,.pdf,.dxf,.svg,image/svg+xml,.ifc,model/ifc";
    input.setAttribute("aria-hidden", "true");
    input.tabIndex = -1;
    input.style.position = "fixed";
    input.style.left = "-10000px";
    input.style.top = "0";
    document.body.append(input);
    input.onchange = () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) {
        resolve({ name: "", takeoff: null, model: null, sourcePreviewUrl: null, sourceFile: null, viewMap: null, note: "cancelled" });
        return;
      }
      void (async () => {
        try {
          const response = await fetch(`/api/takeoff?name=${encodeURIComponent(f.name)}`, {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: f,
          });
          const payload = await response.json().catch(() => ({})) as {
            takeoff?: unknown; model?: unknown; view?: { map?: unknown; pdf?: string } | null; error?: string;
          };
          if (!response.ok) throw new Error(payload.error || "The local engine could not process this plan.");
          const { parsePresentationModel } = await import("./sourceModel");
          // A CAD source arrives with a PDF view of its sheet. That PDF becomes
          // the previewed (and persisted) source so it can be shown and measured.
          const { parseViewMap } = await import("./viewMap");
          const viewMap = parseViewMap(payload.view?.map);
          const viewBlob = viewMap && payload.view?.pdf ? base64ToPdfBlob(payload.view.pdf) : null;
          const sourceFile = viewBlob ?? f;
          resolve({
            name: f.name,
            takeoff: payload.takeoff ?? null,
            model: parsePresentationModel(payload.model),
            sourcePreviewUrl: URL.createObjectURL(sourceFile),
            sourceFile,
            viewMap: viewBlob ? viewMap : null,
            note: viewBlob
              ? "Deterministic engine · sheet drawn from the CAD file"
              : "Deterministic engine · source-linked components only",
          });
        } catch (error) {
          resolve({
            name: f.name,
            takeoff: null,
            model: null,
            sourcePreviewUrl: URL.createObjectURL(f),
            sourceFile: f,
            viewMap: null,
            note: error instanceof Error ? error.message : "The local engine could not process this plan.",
          });
        }
      })();
    };
    input.click();
  });
}

function base64ToPdfBlob(base64: string): Blob | null {
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: "application/pdf" });
  } catch {
    return null;
  }
}
