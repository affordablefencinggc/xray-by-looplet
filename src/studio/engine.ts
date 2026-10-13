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
    if (!picked) return { name: "", takeoff: null, model: null, sourcePreviewUrl: null, sourceFile: null, note: "cancelled" };
    const result = await invoke<unknown>("xray_run_model", { pdfPath: picked });
    const envelope = result as { takeoff?: unknown; model?: unknown };
    const { parsePresentationModel } = await import("./sourceModel");
    const model = parsePresentationModel(envelope?.model);
    const name = String(picked).split(/[/\\]/).pop() || String(picked);
    return {
      name,
      takeoff: envelope.takeoff ?? null,
      model,
      sourcePreviewUrl: null,
      sourceFile: null,
      note: "Deterministic engine · source-linked components only",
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
        resolve({ name: "", takeoff: null, model: null, sourcePreviewUrl: null, sourceFile: null, note: "cancelled" });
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
            takeoff?: unknown; model?: unknown; error?: string;
          };
          if (!response.ok) throw new Error(payload.error || "The local engine could not process this plan.");
          const { parsePresentationModel } = await import("./sourceModel");
          resolve({
            name: f.name,
            takeoff: payload.takeoff ?? null,
            model: parsePresentationModel(payload.model),
            sourcePreviewUrl: URL.createObjectURL(f),
            sourceFile: f,
            note: "Deterministic engine · source-linked components only",
          });
        } catch (error) {
          resolve({
            name: f.name,
            takeoff: null,
            model: null,
            sourcePreviewUrl: URL.createObjectURL(f),
            sourceFile: f,
            note: error instanceof Error ? error.message : "The local engine could not process this plan.",
          });
        }
      })();
    };
    input.click();
  });
}
