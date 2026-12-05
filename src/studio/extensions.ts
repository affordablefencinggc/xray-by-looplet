export const CUSTOM_WORKFLOW_STORAGE_KEY = "xray.custom-workflow.v1";

// --- X-01: Plugin & adapter isolation boundary ---
export interface ExtensionAdapter<TResult = unknown> {
  readonly id: string;
  readonly version: string;
  readonly run: (readonlySnapshot: Record<string, unknown>) => TResult;
}

export type ExtensionOutcome<TResult = unknown> =
  | { readonly ok: true; readonly adapterId: string; readonly version: string; readonly value: TResult }
  | { readonly ok: false; readonly adapterId: string; readonly version: string; readonly error: string; readonly storeIntact: true };

function deepFreezeClone<T>(value: T): T {
  const cloned = structuredClone(value);
  const freeze = (obj: unknown) => {
    if (obj && typeof obj === "object" && !Object.isFrozen(obj)) {
      Object.freeze(obj);
      for (const v of Object.values(obj as Record<string, unknown>)) freeze(v);
    }
  };
  freeze(cloned);
  return cloned;
}

/**
 * X-01: Runs an extension/adapter against a deep-frozen clone of project data.
 * Any thrown error or mutation attempt is contained and never corrupts the project store.
 */
export function runIsolatedExtension<TResult>(
  adapter: ExtensionAdapter<TResult>,
  projectSnapshot: Record<string, unknown>,
): ExtensionOutcome<TResult> {
  const frozen = deepFreezeClone(projectSnapshot);
  try {
    const value = adapter.run(frozen);
    return { ok: true, adapterId: adapter.id, version: adapter.version, value };
  } catch (err) {
    return {
      ok: false,
      adapterId: adapter.id,
      version: adapter.version,
      error: err instanceof Error ? err.message : String(err),
      storeIntact: true,
    };
  }
}

// --- X-03: Custom workflows & forms without source-code edits ---
export interface CustomWorkflowStage {
  readonly id: string;
  readonly label: string;
}

export interface CustomWorkflowField {
  readonly id: string;
  readonly label: string;
  readonly type: "text" | "number" | "date";
}

export interface CustomWorkflowConfig {
  readonly version: 1;
  readonly stages: readonly CustomWorkflowStage[];
  readonly fields: readonly CustomWorkflowField[];
  readonly values: Readonly<Record<string, string>>;
}

export function createEmptyCustomWorkflow(): CustomWorkflowConfig {
  return { version: 1, stages: [], fields: [], values: {} };
}

export function addCustomStage(config: CustomWorkflowConfig, label: string): CustomWorkflowConfig {
  const clean = label.trim();
  if (!clean) throw new Error("Stage label is required.");
  const id = `stage-${clean.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${config.stages.length + 1}`;
  return { ...config, stages: [...config.stages, { id, label: clean }] };
}

export function addCustomField(
  config: CustomWorkflowConfig,
  label: string,
  type: CustomWorkflowField["type"] = "text",
): CustomWorkflowConfig {
  const clean = label.trim();
  if (!clean) throw new Error("Field label is required.");
  const id = `field-${clean.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${config.fields.length + 1}`;
  return { ...config, fields: [...config.fields, { id, label: clean, type }] };
}

export function setCustomFieldValue(
  config: CustomWorkflowConfig,
  fieldId: string,
  value: string,
): CustomWorkflowConfig {
  return { ...config, values: { ...config.values, [fieldId]: value } };
}

export function loadCustomWorkflow(storage?: Pick<Storage, "getItem"> | null): CustomWorkflowConfig {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    const raw = store?.getItem(CUSTOM_WORKFLOW_STORAGE_KEY);
    if (!raw) return createEmptyCustomWorkflow();
    const parsed = JSON.parse(raw) as Partial<CustomWorkflowConfig>;
    if (parsed.version !== 1 || !Array.isArray(parsed.stages) || !Array.isArray(parsed.fields)) {
      return createEmptyCustomWorkflow();
    }
    return {
      version: 1,
      stages: parsed.stages,
      fields: parsed.fields,
      values: parsed.values && typeof parsed.values === "object" ? parsed.values : {},
    };
  } catch {
    return createEmptyCustomWorkflow();
  }
}

export function saveCustomWorkflow(config: CustomWorkflowConfig, storage?: Pick<Storage, "setItem"> | null): boolean {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    if (!store) return false;
    store.setItem(CUSTOM_WORKFLOW_STORAGE_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

// --- X-04: Bounded versioned calculation rules ---
export interface VersionedRule {
  readonly ruleId: string;
  readonly ruleVersion: string;
  readonly label: string;
  readonly operation: "multiply" | "percent-markup";
  readonly factor: number;
  readonly unit: string;
  readonly maxInput?: number;
}

export interface BoundedRuleResult {
  readonly ok: true;
  readonly ruleId: string;
  readonly ruleVersion: string;
  readonly label: string;
  readonly input: number;
  readonly output: number;
  readonly unit: string;
  readonly bounded: true;
}

export interface BoundedRuleError {
  readonly ok: false;
  readonly ruleId: string;
  readonly ruleVersion: string;
  readonly error: string;
}

export function evaluateBoundedRule(
  rule: VersionedRule,
  inputValue: number,
): BoundedRuleResult | BoundedRuleError {
  const maxInput = rule.maxInput ?? 1_000_000;
  if (!Number.isFinite(inputValue) || inputValue < 0 || inputValue > maxInput) {
    return {
      ok: false,
      ruleId: rule.ruleId,
      ruleVersion: rule.ruleVersion,
      error: `Input ${inputValue} is outside supported bound [0, ${maxInput}].`,
    };
  }
  if (!Number.isFinite(rule.factor) || rule.factor < 0 || rule.factor > 1000) {
    return {
      ok: false,
      ruleId: rule.ruleId,
      ruleVersion: rule.ruleVersion,
      error: `Rule factor ${rule.factor} is outside supported bound [0, 1000].`,
    };
  }
  const raw =
    rule.operation === "percent-markup"
      ? inputValue * (1 + rule.factor / 100)
      : inputValue * rule.factor;
  const output = Math.round(raw * 1000) / 1000;
  return {
    ok: true,
    ruleId: rule.ruleId,
    ruleVersion: rule.ruleVersion,
    label: rule.label,
    input: inputValue,
    output,
    unit: rule.unit,
    bounded: true,
  };
}
