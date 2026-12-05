export const CUSTOM_FIELDS_BUNDLE_SCHEMA = "xray.custom-fields-bundle/v1" as const;

// --- A-13: Custom fields & classifications ---
export interface CustomFieldDef {
  readonly key: string;
  readonly label: string;
  readonly type: "text" | "number" | "enum";
  readonly required: boolean;
  readonly options?: readonly string[];
}

export interface ClassificationRef {
  readonly system: "Uniclass" | "Omniclass" | "NATSPEC";
  readonly code: string;
  readonly title: string;
}

export interface CustomFieldRecord {
  readonly id: string;
  readonly classification: ClassificationRef;
  readonly values: Readonly<Record<string, string | number>>;
}

export interface CustomFieldBundle {
  readonly schema: typeof CUSTOM_FIELDS_BUNDLE_SCHEMA;
  readonly definitions: readonly CustomFieldDef[];
  readonly records: readonly CustomFieldRecord[];
}

const VALID_CLASSIFICATION_SYSTEMS = new Set<ClassificationRef["system"]>(["Uniclass", "Omniclass", "NATSPEC"]);

export function validateCustomFieldRecord(
  defs: readonly CustomFieldDef[],
  record: CustomFieldRecord,
): { readonly ok: true } | { readonly ok: false; readonly errors: readonly string[] } {
  const errors: string[] = [];

  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return { ok: false, errors: ["Record must be an object."] };
  }
  if (typeof record.id !== "string" || record.id.trim().length === 0) {
    errors.push("Record ID is required.");
  }

  if (!record.classification || typeof record.classification !== "object" || Array.isArray(record.classification)) {
    errors.push("Classification reference is required.");
  } else {
    if (!VALID_CLASSIFICATION_SYSTEMS.has(record.classification.system)) {
      errors.push(`Unsupported classification system "${String(record.classification.system)}".`);
    }
    if (typeof record.classification.code !== "string" || record.classification.code.trim().length === 0) {
      errors.push("Classification code is required.");
    }
    if (typeof record.classification.title !== "string") {
      errors.push("Classification title must be a string.");
    }
  }

  const values =
    record.values && typeof record.values === "object" && !Array.isArray(record.values) ? record.values : null;
  if (!values) {
    errors.push("Record values map is required.");
    return { ok: false, errors };
  }

  for (const def of defs) {
    const hasKey = Object.prototype.hasOwnProperty.call(values, def.key);
    const raw = hasKey ? values[def.key] : undefined;
    const isMissingOrEmptyString =
      raw === undefined || raw === null || (typeof raw === "string" && raw.trim().length === 0);

    if (isMissingOrEmptyString) {
      if (def.required) {
        errors.push(`Field "${def.label}" (${def.key}) is required.`);
      }
      continue;
    }

    if (def.type === "text") {
      if (typeof raw !== "string") {
        errors.push(`Field "${def.label}" (${def.key}) must be a text string.`);
      }
    } else if (def.type === "number") {
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        errors.push(`Field "${def.label}" (${def.key}) must be a finite number.`);
      }
    } else if (def.type === "enum") {
      const options = def.options ?? [];
      if (typeof raw !== "string" || !options.includes(raw)) {
        errors.push(`Field "${def.label}" (${def.key}) must be one of: ${options.join(", ")}.`);
      }
    }
  }

  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

export function exportCustomFieldBundle(
  defs: readonly CustomFieldDef[],
  records: readonly CustomFieldRecord[],
): string {
  const seenKeys = new Set<string>();
  for (const def of defs) {
    if (!def.key.trim() || !def.label.trim()) {
      throw new Error("Custom field definitions require non-empty key and label.");
    }
    if (seenKeys.has(def.key)) {
      throw new Error(`Duplicate custom field definition key "${def.key}".`);
    }
    seenKeys.add(def.key);
    if (def.type === "enum" && (!def.options || def.options.length === 0)) {
      throw new Error(`Enum custom field "${def.key}" requires at least one option.`);
    }
  }

  const seenRecordIds = new Set<string>();
  for (const record of records) {
    const check = validateCustomFieldRecord(defs, record);
    if (!check.ok) {
      throw new Error(`Cannot export invalid record "${record?.id ?? "unknown"}": ${check.errors.join("; ")}`);
    }
    if (seenRecordIds.has(record.id)) {
      throw new Error(`Duplicate record ID "${record.id}".`);
    }
    seenRecordIds.add(record.id);
  }

  const bundle: CustomFieldBundle = {
    schema: CUSTOM_FIELDS_BUNDLE_SCHEMA,
    definitions: defs,
    records,
  };
  return JSON.stringify(bundle, null, 2);
}

export function importCustomFieldBundle(
  jsonText: string,
): { readonly ok: true; readonly bundle: CustomFieldBundle } | { readonly ok: false; readonly errors: readonly string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      errors: [`Invalid JSON bundle: ${err instanceof Error ? err.message : String(err)}`],
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, errors: ["Bundle root must be a JSON object."] };
  }

  const obj = parsed as Partial<CustomFieldBundle>;
  if (obj.schema !== CUSTOM_FIELDS_BUNDLE_SCHEMA) {
    return {
      ok: false,
      errors: [`Unsupported bundle schema "${String(obj.schema)}". Expected "${CUSTOM_FIELDS_BUNDLE_SCHEMA}".`],
    };
  }

  if (!Array.isArray(obj.definitions) || obj.definitions.length === 0) {
    return { ok: false, errors: ["Bundle must include a non-empty definitions array."] };
  }
  if (!Array.isArray(obj.records)) {
    return { ok: false, errors: ["Bundle must include a records array."] };
  }

  const errors: string[] = [];
  const seenDefKeys = new Set<string>();
  for (let i = 0; i < obj.definitions.length; i += 1) {
    const def = obj.definitions[i] as Partial<CustomFieldDef> | undefined;
    if (!def || typeof def !== "object" || Array.isArray(def)) {
      errors.push(`Definition at index ${i} must be an object.`);
      continue;
    }
    if (typeof def.key !== "string" || def.key.trim().length === 0) {
      errors.push(`Definition at index ${i} requires a non-empty key.`);
    } else if (seenDefKeys.has(def.key)) {
      errors.push(`Duplicate definition key "${def.key}".`);
    } else {
      seenDefKeys.add(def.key);
    }
    if (typeof def.label !== "string" || def.label.trim().length === 0) {
      errors.push(`Definition "${String(def.key ?? i)}" requires a non-empty label.`);
    }
    if (def.type !== "text" && def.type !== "number" && def.type !== "enum") {
      errors.push(`Definition "${String(def.key ?? i)}" has invalid type "${String(def.type)}".`);
    }
    if (typeof def.required !== "boolean") {
      errors.push(`Definition "${String(def.key ?? i)}" requires boolean "required" flag.`);
    }
    if (def.type === "enum" && (!Array.isArray(def.options) || def.options.length === 0)) {
      errors.push(`Enum definition "${String(def.key ?? i)}" requires a non-empty options array.`);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const defs = obj.definitions as readonly CustomFieldDef[];
  const seenRecordIds = new Set<string>();
  for (let i = 0; i < obj.records.length; i += 1) {
    const rec = obj.records[i] as CustomFieldRecord;
    const validation = validateCustomFieldRecord(defs, rec);
    if (!validation.ok) {
      for (const e of validation.errors) {
        errors.push(`Record[${i}] (${rec?.id ?? "unknown"}): ${e}`);
      }
    } else if (seenRecordIds.has(rec.id)) {
      errors.push(`Duplicate record ID "${rec.id}".`);
    } else {
      seenRecordIds.add(rec.id);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    bundle: {
      schema: CUSTOM_FIELDS_BUNDLE_SCHEMA,
      definitions: defs,
      records: obj.records as readonly CustomFieldRecord[],
    },
  };
}

// --- A-14: Organization templates with immutable revisions ---
export interface OrgTemplateDefaults {
  readonly wallHeightMm: number;
  readonly defaultUnit: "mm" | "m";
  readonly taxRatePct: number;
}

export interface OrgTemplateRevision {
  readonly revision: number;
  readonly createdAt: string;
  readonly note: string;
  readonly defaults: OrgTemplateDefaults;
}

export interface OrgTemplate {
  readonly templateId: string;
  readonly name: string;
  readonly revisions: readonly OrgTemplateRevision[];
}

export interface ProjectTemplatePin {
  readonly projectId: string;
  readonly templateId: string;
  readonly pinnedRevision: number;
  readonly appliedDefaults: OrgTemplateDefaults;
}

export interface TemplateDefaultDiff {
  readonly field: keyof OrgTemplateDefaults;
  readonly current: string | number;
  readonly target: string | number;
}

export interface TemplateUpgradePreview {
  readonly templateId: string;
  readonly currentRevision: number;
  readonly targetRevision: number;
  readonly hasUpgrade: boolean;
  readonly diffs: readonly TemplateDefaultDiff[];
}

function validateTemplateDefaults(defaults: OrgTemplateDefaults): void {
  if (!Number.isFinite(defaults.wallHeightMm) || defaults.wallHeightMm <= 0) {
    throw new Error("Template wallHeightMm must be a finite positive number.");
  }
  if (defaults.defaultUnit !== "mm" && defaults.defaultUnit !== "m") {
    throw new Error(`Invalid template defaultUnit "${String(defaults.defaultUnit)}".`);
  }
  if (!Number.isFinite(defaults.taxRatePct) || defaults.taxRatePct < 0 || defaults.taxRatePct > 100) {
    throw new Error("Template taxRatePct must be between 0 and 100.");
  }
}

export function publishOrgTemplateRevision(
  template: OrgTemplate,
  nextDefaults: OrgTemplateDefaults,
  note: string,
  nowIso = new Date().toISOString(),
): OrgTemplate {
  if (!template.templateId.trim() || !template.name.trim()) {
    throw new Error("Template ID and name are required.");
  }
  const cleanNote = note.trim();
  if (!cleanNote) {
    throw new Error("Revision release note is required.");
  }
  validateTemplateDefaults(nextDefaults);

  const latest = template.revisions.reduce((max, rev) => Math.max(max, rev.revision), 0);
  const nextRevision: OrgTemplateRevision = {
    revision: latest + 1,
    createdAt: nowIso,
    note: cleanNote,
    defaults: { ...nextDefaults },
  };

  return {
    ...template,
    revisions: [...template.revisions, nextRevision],
  };
}

export function previewTemplateUpgrade(pin: ProjectTemplatePin, template: OrgTemplate): TemplateUpgradePreview {
  if (pin.templateId !== template.templateId) {
    throw new Error(`Project pin template "${pin.templateId}" does not match "${template.templateId}".`);
  }
  if (template.revisions.length === 0) {
    throw new Error(`Template "${template.templateId}" has no published revisions.`);
  }

  const latest = template.revisions.reduce((best, cur) => (cur.revision > best.revision ? cur : best));
  const diffs: TemplateDefaultDiff[] = [];
  const fields: readonly (keyof OrgTemplateDefaults)[] = ["wallHeightMm", "defaultUnit", "taxRatePct"];
  for (const field of fields) {
    if (pin.appliedDefaults[field] !== latest.defaults[field]) {
      diffs.push({
        field,
        current: pin.appliedDefaults[field],
        target: latest.defaults[field],
      });
    }
  }

  return {
    templateId: template.templateId,
    currentRevision: pin.pinnedRevision,
    targetRevision: latest.revision,
    hasUpgrade: latest.revision > pin.pinnedRevision || diffs.length > 0,
    diffs,
  };
}

export function applyTemplateUpgrade(
  pin: ProjectTemplatePin,
  template: OrgTemplate,
  targetRevision: number,
): ProjectTemplatePin {
  if (pin.templateId !== template.templateId) {
    throw new Error(`Project pin template "${pin.templateId}" does not match "${template.templateId}".`);
  }
  const target = template.revisions.find((r) => r.revision === targetRevision);
  if (!target) {
    throw new Error(`Revision ${targetRevision} not found on template "${template.templateId}".`);
  }
  return {
    projectId: pin.projectId,
    templateId: pin.templateId,
    pinnedRevision: target.revision,
    appliedDefaults: { ...target.defaults },
  };
}

// --- V-08: Role/ownership-scoped assignments & notifications ---
export interface ProjectTaskRecord {
  readonly taskId: string;
  readonly title: string;
  readonly assigneeId: string;
  readonly scopeSummary: string;
  readonly dueDate: string;
  readonly internalMarginAud: number;
  readonly executiveAuditNote: string;
}

export type ViewerRole = "task-owner-installer" | "estimator" | "unauthorized-guest";

export type TaskOwnerNotificationPayload = {
  readonly taskId: string;
  readonly title: string;
  readonly scopeSummary: string;
  readonly dueDate: string;
};

export type EstimatorNotificationPayload = TaskOwnerNotificationPayload & {
  readonly internalMarginAud: number;
};

export type ScopedNotificationResult =
  | {
      readonly authorized: true;
      readonly payload: TaskOwnerNotificationPayload | EstimatorNotificationPayload;
      readonly redactedFields: readonly string[];
      readonly reason: null;
    }
  | {
      readonly authorized: false;
      readonly payload: null;
      readonly redactedFields: readonly string[];
      readonly reason: string;
    };

export function buildAuthorizedNotification(
  task: ProjectTaskRecord,
  viewerId: string,
  viewerRole: ViewerRole,
): ScopedNotificationResult {
  const cleanViewerId = viewerId.trim();
  const cleanAssigneeId = task.assigneeId.trim();

  if (!cleanViewerId || !cleanAssigneeId) {
    return {
      authorized: false,
      payload: null,
      redactedFields: [],
      reason: "Task assignee and recipient ID are required.",
    };
  }

  if (viewerRole === "task-owner-installer") {
    if (cleanViewerId !== cleanAssigneeId) {
      return {
        authorized: false,
        payload: null,
        redactedFields: [],
        reason: "Recipient is not assigned to this task or lacks authorization.",
      };
    }
    const payload: TaskOwnerNotificationPayload = {
      taskId: task.taskId,
      title: task.title,
      scopeSummary: task.scopeSummary,
      dueDate: task.dueDate,
    };
    return {
      authorized: true,
      payload,
      redactedFields: ["internalMarginAud", "executiveAuditNote"],
      reason: null,
    };
  }

  if (viewerRole !== "estimator") {
    return {
      authorized: false,
      payload: null,
      redactedFields: [],
      reason: "Recipient is not assigned to this task or lacks authorization.",
    };
  }

  const payload: EstimatorNotificationPayload = {
    taskId: task.taskId,
    title: task.title,
    scopeSummary: task.scopeSummary,
    dueDate: task.dueDate,
    internalMarginAud: task.internalMarginAud,
  };
  return {
    authorized: true,
    payload,
    redactedFields: ["executiveAuditNote"],
    reason: null,
  };
}
