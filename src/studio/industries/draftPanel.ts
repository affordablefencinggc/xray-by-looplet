import type { IndustrySourceState } from "./sourceBinding.ts";
import type { SourceAreaMeasurement } from "../domain.ts";
import type { Calibration } from "../calibration.ts";
import type { ContainmentPlanRouteState } from "./electrical/containmentRoute.ts";
import type { IndustryProjectRecords } from "./projectRecords.ts";

/** A real project entity that a worksheet may bind to. The geometry inputs are
 * hashed by the consumer; no verification verdict is stored here. */
export type IndustryGeometryEntitySource = {
  entityId: string;
  entityType: "wall-run" | "room-area" | "roof-plane" | "duct-run" | "construction-run";
  label: string;
  revision: number;
  points: readonly { x: number; y: number }[];
  measuredQuantity: string;
  unit: string;
  calibrationId: string | null;
  sourceSha256: string | null;
  areaGeometry?: {
    holes: readonly (readonly { x: number; y: number }[])[];
    pitchDegrees: number | null;
    azimuthDegrees: number | null;
    basis: SourceAreaMeasurement;
    calibrationOperands: Calibration | null;
  };
};

/** Controlled industry forms. The shared host owns project-scoped draft storage, and supplies the
 * current project source state so a worksheet can report whether its binding is still current.
 * Panels read no project store themselves.
 */
export type IndustryDraftPanelProps<T> = {
  value: T;
  onChange: (value: T) => void;
  disabled: boolean;
  projectId?: string;
  projectName?: string;
  draftRevision?: number;
  draftPending?: boolean;
  source: IndustrySourceState;
  /** Only the active project's hash-addressable sources are passed to a panel. */
  projectSources?: readonly { id: string; sha256: string; name?: string }[];
  geometryEntities?: readonly IndustryGeometryEntitySource[];
  /** Current source-bound plan runs available to the electrical containment worksheet. */
  planRoutes?: ContainmentPlanRouteState;
  /** The project's own records a worksheet may link to (its drawing register), built by the host from the project. */
  projectRecords?: IndustryProjectRecords;
  /** Opens one of the project's drawing issues in Measure. Supplied by the host; a panel never reads the store. */
  openSourceDocument?: (documentId: string) => Promise<void>;
  /** T-15: the takeoff items classified under each node of the Quantity classification worksheet, by name; supplied by the host. */
  classificationInUse?: ReadonlyMap<string, readonly string[]>;
  /** Reads which of these project files this device's own storage holds, each hash-checked; supplied by the host. */
  checkDeviceCopies?: (documentIds: readonly string[]) => Promise<Array<{ documentId: string; sha256: string; sizeBytes: string }>>;
};
