import { useEffect, useMemo, useState } from "react";
import { loadArchitectFromIdb, loadArchitectSyncPreferred, subscribeCachedArchitect } from "./architect/architectIdb";
import { hasArchitectController, requestArchitectTool } from "./assistant/architectBridge";
import { activePlanForCurrentProject } from "./activePlanScope";
import { savedDesignDigest, showDesignInViewer, showDesignOffered, type DesignRead } from "./showDesignInViewer";
import { useStudio } from "./store";

const readSaved = (jobId: string): DesignRead => {
  const session = loadArchitectSyncPreferred(jobId);
  return { project: session.value, blocked: session.blocked, error: session.error };
};

/** The revision digest of the design kept on this device for this project, re-read whenever the viewer shows another design or project (IndexedDB-backed, #226). */
export function useSavedDesignDigest(jobId: string, boundDesignDigest: string | null): string | null {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let active = true;
    const unsub = subscribeCachedArchitect((changedId) => {
      if (active && changedId === jobId) setTick((n) => n + 1);
    });
    void loadArchitectFromIdb(jobId).then(() => {
      if (active) setTick((n) => n + 1);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [jobId]);
  return useMemo(() => {
    void tick;
    return savedDesignDigest(readSaved(jobId));
  }, [jobId, boundDesignDigest, tick]);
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
