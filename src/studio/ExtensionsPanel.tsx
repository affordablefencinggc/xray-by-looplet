import { useState } from "react";
import {
  addCustomField,
  addCustomStage,
  evaluateBoundedRule,
  loadCustomWorkflow,
  runIsolatedExtension,
  saveCustomWorkflow,
  setCustomFieldValue,
  type BoundedRuleError,
  type BoundedRuleResult,
  type CustomWorkflowConfig,
  type ExtensionOutcome,
} from "./extensions";

const DEMO_RULE = {
  ruleId: "rule-waste-10",
  ruleVersion: "v1.2.0",
  label: "10% Timber Waste Allowance",
  operation: "percent-markup" as const,
  factor: 10,
  unit: "m",
  maxInput: 10000,
};

export function ExtensionsPanel() {
  const [extOutcome, setExtOutcome] = useState<ExtensionOutcome | null>(null);
  const [workflow, setWorkflow] = useState<CustomWorkflowConfig>(() => loadCustomWorkflow());
  const [stageInput, setStageInput] = useState("");
  const [fieldInput, setFieldInput] = useState("");
  const [ruleInput, setRuleInput] = useState("40");
  const [ruleOutcome, setRuleOutcome] = useState<BoundedRuleResult | BoundedRuleError | null>(null);

  const updateWorkflow = (next: CustomWorkflowConfig) => {
    setWorkflow(next);
    saveCustomWorkflow(next);
  };

  return (
    <div className="extensions-panel" data-extensions-panel="true">
      <h3>Plugin &amp; adapter isolation (X-01)</h3>
      <p>Adapters run against a deep-frozen snapshot; failures or mutation attempts cannot corrupt the project store.</p>
      <div className="settings-actions">
        <button
          type="button"
          className="pill"
          onClick={() => {
            const raw = localStorage.getItem("xray:fencing-job:v2");
            const snap = raw ? (JSON.parse(raw) as Record<string, unknown>) : { id: "empty", revision: 0 };
            setExtOutcome(
              runIsolatedExtension(
                {
                  id: "fault-test-adapter",
                  version: "0.1.0",
                  run: (s) => {
                    (s as { revision: number }).revision = -1;
                    throw new Error("Simulated adapter failure");
                  },
                },
                snap,
              ),
            );
          }}
        >
          Test isolated adapter failure
        </button>
      </div>
      {extOutcome && (
        <p role="status" data-extension-outcome={extOutcome.ok ? "ok" : "contained"}>
          {extOutcome.ok
            ? `Adapter ${extOutcome.adapterId}@${extOutcome.version} succeeded.`
            : `Adapter ${extOutcome.adapterId}@${extOutcome.version} contained: ${extOutcome.error} (project store intact).`}
        </p>
      )}

      <h3>Custom workflows &amp; fields (X-03)</h3>
      <p>Add custom workflow stages and project fields without editing source code.</p>
      <div className="settings-actions">
        <label>
          New stage
          <input
            aria-label="New custom stage"
            value={stageInput}
            onChange={(e) => setStageInput(e.target.value)}
            placeholder="Council Sign-off"
          />
        </label>
        <button
          type="button"
          className="pill"
          disabled={!stageInput.trim()}
          onClick={() => {
            updateWorkflow(addCustomStage(workflow, stageInput));
            setStageInput("");
          }}
        >
          Add custom stage
        </button>
      </div>
      <div className="settings-actions">
        <label>
          New field
          <input
            aria-label="New custom field"
            value={fieldInput}
            onChange={(e) => setFieldInput(e.target.value)}
            placeholder="Permit Number"
          />
        </label>
        <button
          type="button"
          className="pill"
          disabled={!fieldInput.trim()}
          onClick={() => {
            updateWorkflow(addCustomField(workflow, fieldInput, "text"));
            setFieldInput("");
          }}
        >
          Add custom field
        </button>
      </div>
      {workflow.stages.length > 0 && (
        <ul data-custom-stages={workflow.stages.length}>
          {workflow.stages.map((st) => (
            <li key={st.id}>{st.label}</li>
          ))}
        </ul>
      )}
      {workflow.fields.length > 0 && (
        <div data-custom-fields={workflow.fields.length}>
          {workflow.fields.map((f) => (
            <label key={f.id}>
              {f.label}
              <input
                aria-label={`Custom field ${f.label}`}
                type={f.type}
                value={workflow.values[f.id] ?? ""}
                onChange={(e) => updateWorkflow(setCustomFieldValue(workflow, f.id, e.target.value))}
              />
            </label>
          ))}
        </div>
      )}

      <h3>Bounded versioned rules (X-04)</h3>
      <p>Calculation extensions run inside declared bounds and tag every output with rule ID and version.</p>
      <div className="settings-actions">
        <label>
          Rule input (m)
          <input
            aria-label="Rule input (m)"
            type="number"
            value={ruleInput}
            onChange={(e) => setRuleInput(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="pill"
          onClick={() => setRuleOutcome(evaluateBoundedRule(DEMO_RULE, Number(ruleInput)))}
        >
          Evaluate versioned rule
        </button>
      </div>
      {ruleOutcome && (
        <p
          role="status"
          data-rule-outcome={ruleOutcome.ok ? "ok" : "rejected"}
          data-rule-version={ruleOutcome.ruleVersion}
        >
          {ruleOutcome.ok
            ? `${ruleOutcome.label} (${ruleOutcome.ruleId} ${ruleOutcome.ruleVersion}): ${ruleOutcome.input} -> ${ruleOutcome.output} ${ruleOutcome.unit} [bounded]`
            : `${ruleOutcome.ruleId} ${ruleOutcome.ruleVersion} refused: ${ruleOutcome.error}`}
        </p>
      )}
    </div>
  );
}
