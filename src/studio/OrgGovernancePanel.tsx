import { useState } from "react";
import {
  applyTemplateUpgrade,
  buildAuthorizedNotification,
  exportCustomFieldBundle,
  importCustomFieldBundle,
  previewTemplateUpgrade,
  publishOrgTemplateRevision,
  validateCustomFieldRecord,
  type CustomFieldDef,
  type CustomFieldRecord,
  type OrgTemplate,
  type ProjectTaskRecord,
  type ProjectTemplatePin,
  type ScopedNotificationResult,
  type TemplateUpgradePreview,
  type ViewerRole,
} from "./orgGovernance";

const DEFAULT_FIELD_DEFS: readonly CustomFieldDef[] = [
  { key: "fireRating", label: "Fire rating", type: "enum", required: true, options: ["FRL 60/60/60", "FRL 120/120/120"] },
  { key: "heightMm", label: "Height (mm)", type: "number", required: true },
  { key: "notes", label: "Notes", type: "text", required: false },
];

const INITIAL_TEMPLATE: OrgTemplate = {
  templateId: "tpl-fencing-org",
  name: "AFGC Standard Commercial Spec",
  revisions: [
    {
      revision: 1,
      createdAt: "2026-12-01T00:00:00Z",
      note: "Initial baseline defaults",
      defaults: { wallHeightMm: 1800, defaultUnit: "mm", taxRatePct: 10 },
    },
  ],
};

const INITIAL_PIN: ProjectTemplatePin = {
  projectId: "proj-alpha",
  templateId: "tpl-fencing-org",
  pinnedRevision: 1,
  appliedDefaults: { wallHeightMm: 1800, defaultUnit: "mm", taxRatePct: 10 },
};

const SAMPLE_TASK: ProjectTaskRecord = {
  taskId: "TASK-42",
  title: "Install acoustic boundary posts",
  assigneeId: "installer-07",
  scopeSummary: "Zone B south boundary, 1800mm posts at 2400mm centres",
  dueDate: "2026-12-18",
  internalMarginAud: 4250,
  executiveAuditNote: "Confidential supplier rebate 14% applies to batch.",
};

const wrapStyle = { display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" } as const;
const preStyle = { whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxWidth: "100%", margin: "4px 0" } as const;

export function OrgGovernancePanel() {
  // --- A-13 state ---
  const [classCode, setClassCode] = useState("Pr_20_85_32_30");
  const [fireRating, setFireRating] = useState("FRL 60/60/60");
  const [heightInput, setHeightInput] = useState("1800");
  const [notesInput, setNotesInput] = useState("Perimeter acoustic boundary");
  const [bundleJson, setBundleJson] = useState("");
  const [a13Error, setA13Error] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<{ readonly state: "idle" | "ok" | "error"; readonly message: string }>({
    state: "idle",
    message: "No bundle imported yet.",
  });

  const buildCurrentRecord = (): CustomFieldRecord => {
    const parsedHeight = heightInput.trim() === "" ? "" : Number(heightInput);
    const values: Record<string, string | number> = {
      fireRating,
      notes: notesInput,
    };
    if (parsedHeight !== "") {
      values.heightMm = parsedHeight;
    }
    return {
      id: "rec-wall-01",
      classification: { system: "Uniclass", code: classCode, title: "Acoustic barrier post" },
      values,
    };
  };

  const handleValidateAndExport = () => {
    const record = buildCurrentRecord();
    const check = validateCustomFieldRecord(DEFAULT_FIELD_DEFS, record);
    if (!check.ok) {
      setA13Error(check.errors.join(" "));
      return;
    }
    setA13Error(null);
    setBundleJson(exportCustomFieldBundle(DEFAULT_FIELD_DEFS, [record]));
  };

  const handleImportBundle = (jsonToImport: string) => {
    const res = importCustomFieldBundle(jsonToImport);
    if (!res.ok) {
      setImportStatus({ state: "error", message: res.errors.join(" ") });
    } else {
      setImportStatus({
        state: "ok",
        message: `Imported ${res.bundle.records.length} validated record(s) (${res.bundle.schema}).`,
      });
    }
  };

  const handleTestInvalidImport = () => {
    const badBundle = JSON.stringify({
      schema: "xray.custom-fields-bundle/v1",
      definitions: DEFAULT_FIELD_DEFS,
      records: [
        {
          id: "rec-missing-req",
          classification: { system: "Uniclass", code: "Pr_20_85_32_30", title: "Barrier" },
          values: { notes: "Missing required fireRating and heightMm" },
        },
      ],
    });
    handleImportBundle(badBundle);
  };

  // --- A-14 state ---
  const [template, setTemplate] = useState<OrgTemplate>(INITIAL_TEMPLATE);
  const [pin, setPin] = useState<ProjectTemplatePin>(INITIAL_PIN);
  const [upgradePreview, setUpgradePreview] = useState<TemplateUpgradePreview | null>(null);

  const latestRevision = template.revisions[template.revisions.length - 1];

  const handlePublishRev2 = () => {
    const next = publishOrgTemplateRevision(
      template,
      { wallHeightMm: 2100, defaultUnit: "mm", taxRatePct: 10 },
      "Raise standard boundary height to 2100mm",
      "2026-12-06T00:00:00Z",
    );
    setTemplate(next);
  };

  const handlePreviewUpgrade = () => {
    setUpgradePreview(previewTemplateUpgrade(pin, template));
  };

  const handleApplyUpgrade = () => {
    const updatedPin = applyTemplateUpgrade(pin, template, latestRevision.revision);
    setPin(updatedPin);
    setUpgradePreview(previewTemplateUpgrade(updatedPin, template));
  };

  // --- V-08 state ---
  const [viewerId, setViewerId] = useState("installer-07");
  const [viewerRole, setViewerRole] = useState<ViewerRole>("task-owner-installer");
  const [notificationResult, setNotificationResult] = useState<ScopedNotificationResult>(() =>
    buildAuthorizedNotification(SAMPLE_TASK, "installer-07", "task-owner-installer"),
  );

  const handleBuildNotification = () => {
    setNotificationResult(buildAuthorizedNotification(SAMPLE_TASK, viewerId, viewerRole));
  };

  return (
    <div className="org-governance-panel" data-org-governance-panel="true">
      <section data-a13-panel="true">
        <h3>Custom fields &amp; classifications (A-13)</h3>
        <div className="settings-actions" style={wrapStyle}>
          <label>
            Classification code
            <input aria-label="Classification code" value={classCode} onChange={(e) => setClassCode(e.target.value)} />
          </label>
          <label>
            Fire rating (required)
            <select aria-label="Fire rating" value={fireRating} onChange={(e) => setFireRating(e.target.value)}>
              <option value="FRL 60/60/60">FRL 60/60/60</option>
              <option value="FRL 120/120/120">FRL 120/120/120</option>
              <option value="">(missing)</option>
            </select>
          </label>
          <label>
            Height mm (required)
            <input aria-label="Panel height mm" value={heightInput} onChange={(e) => setHeightInput(e.target.value)} />
          </label>
          <label>
            Notes
            <input aria-label="Custom field notes" value={notesInput} onChange={(e) => setNotesInput(e.target.value)} />
          </label>
        </div>
        <div className="settings-actions" style={wrapStyle}>
          <button type="button" className="pill" onClick={handleValidateAndExport}>
            Validate &amp; export JSON bundle
          </button>
          <button type="button" className="pill" disabled={!bundleJson} onClick={() => handleImportBundle(bundleJson)}>
            Import exported bundle
          </button>
          <button type="button" className="pill" onClick={handleTestInvalidImport}>
            Test missing-required import
          </button>
        </div>
        <p role="status" data-a13-status="true" data-a13-valid={String(a13Error === null)}>
          {a13Error ? `Validation error: ${a13Error}` : "Custom field record valid."}
        </p>
        <p
          role="status"
          data-a13-import-status="true"
          data-a13-import-ok={importStatus.state === "idle" ? "idle" : String(importStatus.state === "ok")}
        >
          {importStatus.message}
        </p>
        {bundleJson && (
          <pre data-a13-bundle="true" style={preStyle}>
            {bundleJson}
          </pre>
        )}
      </section>

      <section data-a14-panel="true">
        <h3>Organization template revisions (A-14)</h3>
        <p
          role="status"
          data-a14-latest-rev={latestRevision.revision}
          data-a14-pinned-rev={pin.pinnedRevision}
          data-a14-pinned-height={pin.appliedDefaults.wallHeightMm}
        >
          Template {template.name}: latest Rev {latestRevision.revision} ({latestRevision.defaults.wallHeightMm} mm) · Project{" "}
          {pin.projectId} pinned at Rev {pin.pinnedRevision} ({pin.appliedDefaults.wallHeightMm} mm).
        </p>
        <div className="settings-actions" style={wrapStyle}>
          <button
            type="button"
            className="pill"
            disabled={latestRevision.revision >= 2}
            onClick={handlePublishRev2}
          >
            Publish template Rev 2
          </button>
          <button type="button" className="pill" onClick={handlePreviewUpgrade}>
            Preview upgrade
          </button>
          <button
            type="button"
            className="pill"
            disabled={pin.pinnedRevision >= latestRevision.revision}
            onClick={handleApplyUpgrade}
          >
            Apply upgrade to Rev {latestRevision.revision}
          </button>
        </div>
        {upgradePreview && (
          <p role="status" data-a14-preview="true" data-a14-diffs={upgradePreview.diffs.length}>
            {upgradePreview.hasUpgrade
              ? `Upgrade preview Rev ${upgradePreview.currentRevision} -> Rev ${upgradePreview.targetRevision}: ${upgradePreview.diffs.map((d) => `${d.field} ${d.current} -> ${d.target}`).join(", ")}`
              : `Project pin is up to date at Rev ${upgradePreview.currentRevision}.`}
          </p>
        )}
      </section>

      <section data-v08-panel="true">
        <h3>Role &amp; ownership-scoped notifications (V-08)</h3>
        <div className="settings-actions" style={wrapStyle}>
          <label>
            Viewer ID
            <input aria-label="Notification viewer ID" value={viewerId} onChange={(e) => setViewerId(e.target.value)} />
          </label>
          <label>
            Viewer role
            <select
              aria-label="Notification viewer role"
              value={viewerRole}
              onChange={(e) => setViewerRole(e.target.value as ViewerRole)}
            >
              <option value="task-owner-installer">task-owner-installer</option>
              <option value="estimator">estimator</option>
              <option value="unauthorized-guest">unauthorized-guest</option>
            </select>
          </label>
          <button type="button" className="pill" onClick={handleBuildNotification}>
            Build scoped notification
          </button>
        </div>
        <div
          role="status"
          data-v08-result="true"
          data-v08-authorized={String(notificationResult.authorized)}
          data-v08-redacted={notificationResult.redactedFields.join(",")}
        >
          {notificationResult.authorized ? (
            <pre style={preStyle}>{JSON.stringify(notificationResult.payload)}</pre>
          ) : (
            <p>{notificationResult.reason}</p>
          )}
        </div>
      </section>
    </div>
  );
}
