import { designPrefix } from "./materialBridge.ts";
import type { ArchitectProject } from "./model.ts";
import type { ProjectMaterials } from "../construction/projectMaterials.ts";

/**
 * Where a design quantity came from and how far it has been reviewed. Every line of the design
 * breakdown is model-derived: it is computed from the authored geometry, never measured on a
 * source plan and never typed in by an assistant. Review is a separate step in the material
 * register, so the origin says nothing about approval.
 */
export type RegisterStatus = "not-synced" | "out-of-date" | "review-pending" | "reviewed" | "register-unavailable";

export type ModelLineProvenance = {
  lineId: string;
  origin: "model";
  originLabel: string;
  designRevision: number;
  status: RegisterStatus;
  statusLabel: string;
};

const STATUS_LABEL: Record<RegisterStatus, string> = {
  "not-synced": "Not in the material register yet",
  "out-of-date": "In the register, but from an earlier design revision",
  "review-pending": "In the register, review pending",
  reviewed: "In the register and reviewed",
  "register-unavailable": "Register status unavailable",
};

export function registerStatusLabel(status: RegisterStatus): string {
  return STATUS_LABEL[status];
}

export function modelLineProvenance(p: ArchitectProject, register: ProjectMaterials | null, lineId: string): ModelLineProvenance {
  const base = {
    lineId,
    origin: "model" as const,
    originLabel: `Model-derived from authored geometry, design revision ${p.revision}`,
    designRevision: p.revision,
  };
  let status: RegisterStatus;
  if (!register || register.projectId !== p.id) status = "register-unavailable";
  else {
    const row = register.materials.find((m) => m.physicalKey === designPrefix(p) + lineId);
    if (!row) status = "not-synced";
    else if (!row.calculation.startsWith(`Design revision ${p.revision};`)) status = "out-of-date";
    else status = row.review === "reviewed" ? "reviewed" : "review-pending";
  }
  return { ...base, status, statusLabel: STATUS_LABEL[status] };
}

export function modelProvenanceSummary(p: ArchitectProject, register: ProjectMaterials | null, lineIds: readonly string[]): Record<RegisterStatus, number> {
  const counts: Record<RegisterStatus, number> = { "not-synced": 0, "out-of-date": 0, "review-pending": 0, reviewed: 0, "register-unavailable": 0 };
  for (const id of lineIds) counts[modelLineProvenance(p, register, id).status] += 1;
  return counts;
}
