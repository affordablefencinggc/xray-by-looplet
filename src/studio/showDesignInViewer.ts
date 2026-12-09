import type { ArchitectProject } from "./architect/model.ts";
import { isDesignedBuildingCurrent, type DesignedBuildingScope } from "./designedBuildingScope.ts";
import { sha256Hex } from "./sha256Hex.ts";
import type { SourceBuilding } from "./sourceBuilding.ts";

/**
 * R-07/R-08/R-11: the "Show my design" button on Visualise > 3D viewer. It does what the assistant's show_design_in_model tool does, without the assistant:
 * the same refusals (a pending trace or calibration, a design that is still being recovered, a pending draft, a design of another project), the same scene
 * (buildDesignedScene), and the same mount (setDesignedBuilding, only while the project and drawing are the ones it started with). The design is read from the
 * open Design workspace when it is open (its live state), otherwise from where the Design workspace keeps it on this device, which is what the workspace would
 * load if it were opened.
 */
export type DesignRead = { project?: ArchitectProject; ready?: boolean; blocked?: boolean; error?: string | null; pendingDraft?: boolean };

export type ShowDesignState = {
  job: { id: string; activeDocumentId: string | null };
  activePlanSha256: string | null;
  pending?: readonly unknown[] | null;
  calibrationCapture?: { points: readonly unknown[] } | null;
  persistenceHydrated: boolean;
};

export type ShowDesignPorts = {
  getState: () => ShowDesignState;
  /** The open Design workspace's live design, or null when it is not open. */
  readLive: (jobId: string) => Promise<DesignRead | null>;
  /** The design as kept on this device (loadArchitect). */
  readSaved: (jobId: string) => DesignRead;
  mount: (scene: SourceBuilding) => void;
};

/** The sentences match show_design_in_model's (assistant/appTools.ts), so the button and the assistant say the same thing. */
export const SHOW_DESIGN_REFUSALS = {
  notReady: "Wait for the workspace to finish restoring before showing the design in Model.",
  pendingTrace: "Finish or cancel the pending trace or calibration before opening Model mode.",
  recovery: "Architectural design recovery must finish before showing it in Model.",
  pendingDraft: "Finish or cancel the pending draft before showing the design in Model.",
  otherProject: "The mounted design belongs to another project. Read project context again.",
  drawingChanged: "The active drawing changed while the design was being prepared. The existing model was preserved.",
} as const;

export async function showDesignInViewer(ports: ShowDesignPorts): Promise<{ scene: SourceBuilding; revision: number }> {
  const state = ports.getState();
  if (!state.persistenceHydrated) throw Error(SHOW_DESIGN_REFUSALS.notReady);
  if (state.pending?.length || state.calibrationCapture?.points.length) throw Error(SHOW_DESIGN_REFUSALS.pendingTrace);
  const expectedScope: DesignedBuildingScope = { jobId: state.job.id, documentId: state.job.activeDocumentId, sha256: state.activePlanSha256 };
  const read = (await ports.readLive(state.job.id)) ?? ports.readSaved(state.job.id);
  if (read.ready === false || read.blocked || read.error || !read.project) throw Error(read.error || SHOW_DESIGN_REFUSALS.recovery);
  if (read.pendingDraft) throw Error(SHOW_DESIGN_REFUSALS.pendingDraft);
  if (read.project.id !== state.job.id) throw Error(SHOW_DESIGN_REFUSALS.otherProject);
  const { buildDesignedScene } = await import("./architect/designedScene.ts");
  const scene = buildDesignedScene(read.project);
  const before = ports.getState();
  if (!isDesignedBuildingCurrent(expectedScope, before.job.id, before.job.activeDocumentId, before.activePlanSha256)) throw Error(SHOW_DESIGN_REFUSALS.drawingChanged);
  ports.mount(scene);
  return { scene, revision: read.project.revision };
}

/** The scene digest the design kept on this device would be shown with (the same formula as buildDesignedScene), or null when it has nothing to show. */
export function savedDesignDigest(read: DesignRead): string | null {
  const p = read.project;
  if (!p || read.blocked || read.error || (!p.walls.length && !p.slabs.length && !p.roofs.length)) return null;
  return sha256Hex(`xray.designed/${p.id}/${p.revision}`);
}

/** Show the button while there is a design to show and the viewer does not already show that revision of it. */
export function showDesignOffered(savedDigest: string | null, boundDesignDigest: string | null): boolean {
  return savedDigest !== null && savedDigest !== boundDesignDigest;
}
