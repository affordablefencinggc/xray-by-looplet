import {
  createId,
  type FencingJob,
  type RequiredSupportingDocument,
  type SupportingDocumentRegisterEntry,
  type SupportingDocumentScope,
  type SupportingDocumentType,
  type SupportingDrawingReference,
} from "./domain.ts";
import { appendJobRevision } from "./evidenceCommands.ts";
import { sourceDrawingRevisionStatus } from "./sourceDrawingRegisterModel.ts";

export type SupportingDocumentRegisterCommand =
  | {
      type: "register-supporting-document";
      documentId: string;
      documentType: SupportingDocumentType;
      title: string;
      scope: SupportingDocumentScope;
      drawingReferences: SupportingDrawingReference[];
      note: string;
    }
  | {
      type: "update-supporting-document";
      entryId: string;
      documentType: SupportingDocumentType;
      title: string;
      reviewState: SupportingDocumentRegisterEntry["reviewState"];
      scope: SupportingDocumentScope;
      drawingReferences: SupportingDrawingReference[];
      note: string;
    }
  | { type: "remove-supporting-document"; entryId: string }
  | {
      type: "require-supporting-document";
      documentType: SupportingDocumentType;
      label: string;
      scope: SupportingDocumentScope;
    }
  | {
      type: "link-supporting-document-evidence";
      requirementId: string;
      evidenceEntryIds: string[];
    }
  | { type: "remove-supporting-document-requirement"; requirementId: string };

export type SupportingDocumentRequirementStatus = {
  requirementId: string;
  type: SupportingDocumentType;
  label: string;
  scope: SupportingDocumentScope;
  status: "satisfied" | "needs-review" | "superseded" | "missing";
  evidenceDocumentIds: string[];
  targets: Array<{
    drawingId: string | null;
    status: "satisfied" | "needs-review" | "superseded" | "missing";
    evidenceDocumentIds: string[];
  }>;
};

const clean = (value: string): string => value.trim();

function registerOf(job: FencingJob) {
  return job.supportingDocumentRegister ?? { schemaVersion: 1 as const, entries: [], requirements: [] };
}

function validateScope(
  job: FencingJob,
  scope: SupportingDocumentScope,
  drawingReferences?: SupportingDrawingReference[],
): void {
  if (scope.kind === "project") {
    if (drawingReferences && drawingReferences.length !== 0) throw new Error("Project-wide supporting documents must not contain drawing-issue links.");
    return;
  }
  const available = new Set((job.sourceDrawingRegister?.drawings ?? []).map((drawing) => drawing.id));
  const seen = new Set<string>();
  const references = new Map<string, SupportingDrawingReference>();
  for (const reference of drawingReferences ?? []) {
    if (references.has(reference.drawingId)) throw new Error("Choose one exact source issue for each linked drawing.");
    references.set(reference.drawingId, reference);
  }
  for (const drawingId of scope.drawingIds) {
    if (seen.has(drawingId)) throw new Error("Choose each linked drawing only once.");
    seen.add(drawingId);
    if (!available.has(drawingId)) throw new Error("Choose drawings registered in this project.");
    if (drawingReferences) {
      const reference = references.get(drawingId);
      if (!reference) throw new Error("Choose the exact registered plan issue for every linked drawing.");
      const drawing = job.sourceDrawingRegister?.drawings.find((item) => item.id === drawingId);
      const revision = drawing?.revisions.find((item) => item.documentId === reference.sourceDocumentId);
      if (!revision || revision.sourceSha256 !== reference.sourceSha256) {
        throw new Error("Choose a source issue and hash from the selected drawing family.");
      }
    }
  }
  if (drawingReferences && references.size !== seen.size) throw new Error("Drawing issue links must match the selected drawing families exactly.");
}

function requireSource(job: FencingJob, documentId: string): { id: string; sha256: string } {
  const source = job.documents.find((item) => item.id === documentId);
  if (!source || source.source === "sample") {
    throw new Error("Choose an imported source from this project.");
  }
  if (!source.sha256) throw new Error("This source has no verified file hash and cannot be registered yet.");
  const assignedDrawing = (job.sourceDrawingRegister?.drawings ?? []).some((drawing) =>
    drawing.revisions.some((revision) => revision.documentId === documentId));
  if (assignedDrawing) throw new Error("This source is already registered as a drawing issue.");
  if (registerOf(job).entries.some((entry) => entry.documentId === documentId)) {
    throw new Error("This source is already listed in the supporting-document register.");
  }
  return { id: source.id, sha256: source.sha256 };
}

function saveRegister(
  job: FencingJob,
  register: ReturnType<typeof registerOf>,
  summary: string,
  now?: string,
): FencingJob {
  return appendJobRevision(
    { ...job, supportingDocumentRegister: register },
    { entityType: "job", entityId: job.id, action: "update", summary },
    now,
  );
}

export function applySupportingDocumentRegisterCommand(
  job: FencingJob,
  command: SupportingDocumentRegisterCommand,
  now?: string,
): FencingJob {
  const register = registerOf(job);
  switch (command.type) {
    case "register-supporting-document": {
      const source = requireSource(job, command.documentId);
      validateScope(job, command.scope, command.drawingReferences);
      const title = clean(command.title);
      if (!title) throw new Error("Enter the supporting document title shown on the source.");
      const entry: SupportingDocumentRegisterEntry = {
        id: createId("supporting-document"),
        documentId: source.id,
        sourceSha256: source.sha256,
        type: command.documentType,
        title,
        reviewState: "needs-review",
        scope: command.scope,
        drawingReferences: command.drawingReferences,
        note: clean(command.note),
      };
      return saveRegister(job, {
        ...register,
        entries: [...register.entries, entry],
      }, "Added an imported source to the project supporting-document register.", now);
    }
    case "update-supporting-document": {
      const current = register.entries.find((entry) => entry.id === command.entryId);
      if (!current) throw new Error("That supporting document is no longer in this project register.");
      const source = job.documents.find((item) => item.id === current.documentId);
      if (!source || source.source === "sample" || source.sha256 !== current.sourceSha256) {
        throw new Error("The source identity changed. Reopen the project and review its source before editing this record.");
      }
      validateScope(job, command.scope, command.drawingReferences);
      const title = clean(command.title);
      if (!title) throw new Error("Enter the supporting document title shown on the source.");
      const editedDrawingIds = command.scope.kind === "drawings" ? command.scope.drawingIds : [];
      for (const requirement of register.requirements) {
        if (!requirement.evidenceEntryIds.includes(current.id)) continue;
        if (requirement.type !== command.documentType) {
          throw new Error(`Unlink this document from “${requirement.label}” before changing its recorded type.`);
        }
        if (requirement.scope.kind === "project" && command.scope.kind !== "project") {
          throw new Error(`Unlink this document from “${requirement.label}” before narrowing it to selected drawings.`);
        }
        if (requirement.scope.kind === "drawings" && command.scope.kind === "drawings" &&
            !requirement.scope.drawingIds.some((drawingId) => editedDrawingIds.includes(drawingId))) {
          throw new Error(`Unlink this document from “${requirement.label}” before changing its drawing scope.`);
        }
      }
      return saveRegister(job, {
        ...register,
        entries: register.entries.map((entry) => entry.id === current.id
          ? {
              ...entry,
              type: command.documentType,
              title,
              reviewState: command.reviewState,
              scope: command.scope,
              drawingReferences: command.drawingReferences,
              note: clean(command.note),
            }
          : entry),
      }, "Updated a project supporting-document record.", now);
    }
    case "remove-supporting-document": {
      if (!register.entries.some((entry) => entry.id === command.entryId)) {
        throw new Error("That supporting document is no longer in this project register.");
      }
      return saveRegister(job, {
        ...register,
        entries: register.entries.filter((entry) => entry.id !== command.entryId),
        requirements: register.requirements.map((requirement) => ({
          ...requirement,
          evidenceEntryIds: requirement.evidenceEntryIds.filter((entryId) => entryId !== command.entryId),
        })),
      }, "Removed a supporting-document record from this project.", now);
    }
    case "require-supporting-document": {
      validateScope(job, command.scope);
      const label = clean(command.label);
      if (!label) throw new Error("Name the required supporting document shown on the project checklist.");
      const requirement: RequiredSupportingDocument = {
        id: createId("required-document"),
        type: command.documentType,
        label,
        scope: command.scope,
        evidenceEntryIds: [],
      };
      return saveRegister(job, {
        ...register,
        requirements: [...register.requirements, requirement],
      }, "Added an explicit required-document check to this project.", now);
    }
    case "link-supporting-document-evidence": {
      const requirement = register.requirements.find((item) => item.id === command.requirementId);
      if (!requirement) throw new Error("That required-document check is no longer in this project.");
      if (new Set(command.evidenceEntryIds).size !== command.evidenceEntryIds.length) {
        throw new Error("Choose each supporting document only once for this check.");
      }
      const linkedEntries = command.evidenceEntryIds.map((entryId) => {
        const entry = register.entries.find((item) => item.id === entryId);
        if (!entry) throw new Error("Choose supporting documents registered in this project.");
        if (entry.type !== requirement.type) throw new Error("Evidence must have the same explicit document type as this check.");
        if (requirement.scope.kind === "project" && entry.scope.kind !== "project") {
          throw new Error("A project-wide check needs a project-wide supporting document.");
        }
        if (requirement.scope.kind === "drawings" && entry.scope.kind === "drawings") {
          const evidenceDrawingIds = entry.scope.drawingIds;
          if (!requirement.scope.drawingIds.some((drawingId) => evidenceDrawingIds.includes(drawingId))) {
            throw new Error("The supporting document must apply to at least one drawing included in this check.");
          }
        }
        return entry;
      });
      return saveRegister(job, {
        ...register,
        requirements: register.requirements.map((item) => item.id === requirement.id
          ? { ...item, evidenceEntryIds: linkedEntries.map((entry) => entry.id) }
          : item),
      }, "Linked the selected supporting documents to this required-document check.", now);
    }
    case "remove-supporting-document-requirement": {
      if (!register.requirements.some((requirement) => requirement.id === command.requirementId)) {
        throw new Error("That required-document check is no longer in this project.");
      }
      return saveRegister(job, {
        ...register,
        requirements: register.requirements.filter((requirement) => requirement.id !== command.requirementId),
      }, "Removed an explicit required-document check from this project.", now);
    }
  }
}

function entryMatchesTarget(entry: SupportingDocumentRegisterEntry, drawingId: string | null): boolean {
  if (drawingId === null) return entry.scope.kind === "project";
  return entry.scope.kind === "project" || entry.scope.drawingIds.includes(drawingId);
}

function statusForTarget(
  job: FencingJob,
  entries: SupportingDocumentRegisterEntry[],
  requirement: RequiredSupportingDocument,
  drawingId: string | null,
): SupportingDocumentRequirementStatus["targets"][number] {
  const linkedIds = new Set(requirement.evidenceEntryIds);
  const related = entries.filter((entry) => linkedIds.has(entry.id) && entry.type === requirement.type && entryMatchesTarget(entry, drawingId));
  const evidenceDocumentIds = related.map((entry) => entry.documentId);
  const stateForEntry = (entry: SupportingDocumentRegisterEntry): "satisfied" | "needs-review" | "superseded" => {
    if (entry.reviewState === "needs-review") return "needs-review";
    if (entry.reviewState === "superseded") return "superseded";
    if (drawingId === null || entry.scope.kind === "project") return "satisfied";
    const drawing = job.sourceDrawingRegister?.drawings.find((item) => item.id === drawingId);
    const reference = entry.drawingReferences.find((item) => item.drawingId === drawingId);
    if (!drawing || !reference || !drawing.currentDocumentId) return "needs-review";
    if (reference.sourceDocumentId !== drawing.currentDocumentId) return "superseded";
    if (sourceDrawingRevisionStatus(drawing, drawing.currentDocumentId) !== "current") return "needs-review";
    return "satisfied";
  };
  if (related.some((entry) => stateForEntry(entry) === "satisfied")) {
    return { drawingId, status: "satisfied", evidenceDocumentIds };
  }
  if (related.some((entry) => stateForEntry(entry) === "needs-review")) {
    return { drawingId, status: "needs-review", evidenceDocumentIds };
  }
  if (related.some((entry) => stateForEntry(entry) === "superseded")) {
    return { drawingId, status: "superseded", evidenceDocumentIds };
  }
  return { drawingId, status: "missing", evidenceDocumentIds };
}

export function getSupportingDocumentRequirementStatus(job: FencingJob): SupportingDocumentRequirementStatus[] {
  const register = registerOf(job);
  return register.requirements.map((requirement) => {
    const targets = requirement.scope.kind === "project"
      ? [statusForTarget(job, register.entries, requirement, null)]
      : requirement.scope.drawingIds.map((drawingId) => statusForTarget(job, register.entries, requirement, drawingId));
    const status = targets.every((target) => target.status === "satisfied")
      ? "satisfied"
      : targets.some((target) => target.status === "missing")
        ? "missing"
        : targets.some((target) => target.status === "needs-review")
          ? "needs-review"
          : "superseded";
    return {
      requirementId: requirement.id,
      type: requirement.type,
      label: requirement.label,
      scope: requirement.scope,
      status,
      evidenceDocumentIds: [...new Set(targets.flatMap((target) => target.evidenceDocumentIds))],
      targets,
    };
  });
}
