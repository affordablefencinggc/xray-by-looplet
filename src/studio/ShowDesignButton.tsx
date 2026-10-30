import { useMemo, useState } from "react";
import { loadArchitect } from "./architect/persistence";
import { hasArchitectController, requestArchitectTool } from "./assistant/architectBridge";
import { activePlanForCurrentProject } from "./activePlanScope";
import { savedDesignDigest, showDesignInViewer, showDesignOffered, type DesignRead } from "./showDesignInViewer";
import { useStudio } from "./store";

const deviceStorage = () => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
const readSaved = (jobId: string): DesignRead => {
  const storage = deviceStorage();
  if (!storage) return { blocked: true, error: "This browser is not giving X-Ray any storage, so the design cannot be read." };
  const session = loadArchitect(jobId, storage);
  return { project: session.value, blocked: session.blocked, error: session.error };
};

/** The revision digest of the design kept on this device for this project, re-read whenever the viewer shows another design or project. */
export function useSavedDesignDigest(jobId: string, boundDesignDigest: string | null): string | null {
  return useMemo(() => savedDesignDigest(readSaved(jobId)), [jobId, boundDesignDigest]);
}

/**
 * R-07/R-08/R-11: one button that shows the person's design in this 3D viewer and selects it, the same as asking the assistant to "show the design in the
 * 3D model" (show_design_in_model). Rendered in the model source row of Visualise > 3D viewer only while there is a design to show that the viewer does not
 * already show (see showDesignOffered).
 */
export function ShowDesignButton({ savedDigest, boundDesignDigest, onShown }: { savedDigest: string | null; boundDesignDigest: string | null; onShown: (sceneSha256: string) => void }) {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  if (!showDesignOffered(savedDigest, boundDesignDigest)) return null;
  const show = async () => {
    setBusy(true); setProblem(null);
    try {
      const { scene } = await showDesignInViewer({
        getState: () => { const s = useStudio.getState(); return { job: s.job, activePlanSha256: activePlanForCurrentProject(s)?.sha256 ?? null, pending: s.pending, calibrationCapture: s.calibrationCapture, persistenceHydrated: s.persistenceHydrated }; },
        readLive: async (jobId) => (hasArchitectController() ? (await requestArchitectTool("read", { expectedJobId: jobId })) as DesignRead : null),
        readSaved,
        mount: (scene) => useStudio.getState().setDesignedBuilding(scene),
      });
      onShown(scene.source.sha256);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The design could not be shown.");
    } finally { setBusy(false); }
  };
  return <>
    <button type="button" className="pill" data-testid="show-design-in-viewer" disabled={busy} onClick={() => void show()}>
      {boundDesignDigest ? "Show my latest design" : "Show my design"}
    </button>
    {problem && <span className="text-sm text-red-700" role="alert" data-testid="show-design-problem">{problem}</span>}
  </>;
}
