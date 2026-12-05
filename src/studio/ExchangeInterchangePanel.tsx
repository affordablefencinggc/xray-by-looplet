import { useState } from "react";
import {
  API_VERSION,
  computeIdempotencyKey,
  createEmptyWebhookLog,
  dispatchWebhookEvent,
  exportStepAp214Solid,
  loadWebhookLog,
  parseAndVerifyStepAp214,
  reconcileConsultantReturn,
  saveWebhookLog,
  type ConsultantReconciliationResult,
  type IssuedExchangePackage,
  type SolidBoxSpec,
  type StepVerifyResult,
  type WebhookLogState,
} from "./exchangeInterchange";

const ISSUED_PACKAGE: IssuedExchangePackage = {
  packageId: "pkg-str-01",
  issuedRevision: 2,
  discipline: "Structural",
  elements: [
    { id: "B-101", label: "Perimeter Beam", spec: "250UB31.4", quantity: 12 },
    { id: "C-204", label: "Corner Column", spec: "150SHS5.0", quantity: 4 },
  ],
};

const wrapStyle = { display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" } as const;
const preStyle = { whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxWidth: "100%", margin: "4px 0" } as const;

export function ExchangeInterchangePanel() {
  // --- V-13 state ---
  const [v13Result, setV13Result] = useState<ConsultantReconciliationResult | null>(null);

  const runCurrentReturn = () => {
    setV13Result(
      reconcileConsultantReturn(ISSUED_PACKAGE, {
        packageId: "pkg-str-01",
        baseRevision: 2,
        consultantName: "Apex Structural",
        elements: [
          { id: "B-101", label: "Perimeter Beam", spec: "310UB40.4", quantity: 12 },
          { id: "C-204", label: "Corner Column", spec: "150SHS5.0", quantity: 4 },
          { id: "F-301", label: "Base Plate Anchor", spec: "M20 8.8", quantity: 16 },
        ],
      }),
    );
  };

  const runStaleReturn = () => {
    setV13Result(
      reconcileConsultantReturn(ISSUED_PACKAGE, {
        packageId: "pkg-str-01",
        baseRevision: 1,
        consultantName: "Apex Structural",
        elements: [{ id: "B-101", label: "Perimeter Beam", spec: "250UB31.4", quantity: 14 }],
      }),
    );
  };

  const runInvalidPackageReturn = () => {
    setV13Result(
      reconcileConsultantReturn(ISSUED_PACKAGE, {
        packageId: "pkg-wrong-99",
        baseRevision: 2,
        consultantName: "Unknown Consultant",
        elements: [],
      }),
    );
  };

  // --- I-06 state ---
  const [widthMm, setWidthMm] = useState("2400");
  const [depthMm, setDepthMm] = useState("65");
  const [heightMm, setHeightMm] = useState("1800");
  const [toleranceMm, setToleranceMm] = useState("0.05");
  const [stepOutput, setStepOutput] = useState("");
  const [stepVerify, setStepVerify] = useState<StepVerifyResult | null>(null);

  const buildSpec = (): SolidBoxSpec => ({
    id: "POST-65-2400",
    name: "Fence Bay Solid",
    widthMm: Number(widthMm),
    depthMm: Number(depthMm),
    heightMm: Number(heightMm),
    toleranceMm: Number(toleranceMm),
  });

  const handleExportAndVerifyStep = () => {
    try {
      const spec = buildSpec();
      const text = exportStepAp214Solid(spec);
      setStepOutput(text);
      setStepVerify(parseAndVerifyStepAp214(text, spec));
    } catch (err) {
      setStepOutput("");
      setStepVerify({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleVerifyCorruptedStep = () => {
    const spec = buildSpec();
    try {
      const valid = exportStepAp214Solid(spec);
      const corrupted = valid.replace("SI_UNIT(.MILLI.,.METRE.)", "SI_UNIT($,.METRE.)");
      setStepOutput(corrupted);
      setStepVerify(parseAndVerifyStepAp214(corrupted, spec));
    } catch (err) {
      setStepVerify({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  };

  // --- I-12 state ---
  const [webhookLog, setWebhookLog] = useState<WebhookLogState>(() => loadWebhookLog());
  const [eventType, setEventType] = useState("takeoff.revision.issued");
  const [entityId, setEntityId] = useState("PROJ-101");
  const [revision, setRevision] = useState("1");

  const parsedRevision = Number.isInteger(Number(revision)) && Number(revision) >= 0 ? Number(revision) : 0;
  let previewKey = "";
  try {
    previewKey = computeIdempotencyKey(API_VERSION, eventType, entityId, parsedRevision);
  } catch {
    previewKey = "invalid-input";
  }

  const dispatchWith = (transportResult: "transient-503" | "200-ok") => {
    const next = dispatchWebhookEvent(
      webhookLog,
      { eventType, entityId, revision: parsedRevision },
      transportResult,
    );
    setWebhookLog(next);
  };

  const clearLog = () => {
    const empty = createEmptyWebhookLog();
    saveWebhookLog(empty);
    setWebhookLog(empty);
  };

  const lastDelivery = webhookLog.deliveries[webhookLog.deliveries.length - 1] ?? null;

  return (
    <div className="exchange-interchange-panel" data-exchange-interchange-panel="true">
      <section data-v13-panel="true">
        <h3>External consultant exchange reconciliation (V-13)</h3>
        <p>
          Issued package <strong>{ISSUED_PACKAGE.packageId}</strong> at Rev {ISSUED_PACKAGE.issuedRevision} (
          {ISSUED_PACKAGE.elements.length} elements).
        </p>
        <div className="settings-actions" style={wrapStyle}>
          <button type="button" className="pill" onClick={runCurrentReturn}>
            Reconcile current-base return
          </button>
          <button type="button" className="pill" onClick={runStaleReturn}>
            Reconcile stale-base return
          </button>
          <button type="button" className="pill" onClick={runInvalidPackageReturn}>
            Reconcile invalid package return
          </button>
        </div>
        {v13Result && (
          <div
            role="status"
            data-v13-status="true"
            data-v13-ok={String(v13Result.ok)}
            data-v13-stale={v13Result.ok ? String(v13Result.staleBaseConflict) : "false"}
            data-v13-added={v13Result.ok ? v13Result.added.length : 0}
            data-v13-removed={v13Result.ok ? v13Result.removed.length : 0}
            data-v13-modified={v13Result.ok ? v13Result.modified.length : 0}
          >
            {v13Result.ok ? (
              <p>
                Package {v13Result.packageId} (base Rev {v13Result.baseRevision} vs issued Rev {v13Result.issuedRevision}):{" "}
                {v13Result.added.length} added, {v13Result.removed.length} removed, {v13Result.modified.length} modified
                {v13Result.staleBaseConflict ? " [STALE BASE CONFLICT — review required]" : " [Review required]"}.
              </p>
            ) : (
              <p>{v13Result.error}</p>
            )}
          </div>
        )}
      </section>

      <section data-i06-panel="true">
        <h3>ISO 10303-21:2016 AP214 ASCII STEP solid exchange (I-06)</h3>
        <p>Draft solid geometry exchange formatted for ISO 10303-21:2016 AP214 ASCII text interchange (not externally certified).</p>
        <div className="settings-actions" style={wrapStyle}>
          <label>
            Width (mm)
            <input aria-label="STEP solid width mm" value={widthMm} onChange={(e) => setWidthMm(e.target.value)} />
          </label>
          <label>
            Depth (mm)
            <input aria-label="STEP solid depth mm" value={depthMm} onChange={(e) => setDepthMm(e.target.value)} />
          </label>
          <label>
            Height (mm)
            <input aria-label="STEP solid height mm" value={heightMm} onChange={(e) => setHeightMm(e.target.value)} />
          </label>
          <label>
            Tolerance (mm)
            <input aria-label="STEP solid tolerance mm" value={toleranceMm} onChange={(e) => setToleranceMm(e.target.value)} />
          </label>
        </div>
        <div className="settings-actions" style={wrapStyle}>
          <button type="button" className="pill" onClick={handleExportAndVerifyStep}>
            Export &amp; verify STEP AP214 solid
          </button>
          <button type="button" className="pill" onClick={handleVerifyCorruptedStep}>
            Verify corrupted STEP sample
          </button>
        </div>
        {stepVerify && (
          <div
            role="status"
            data-i06-status="true"
            data-i06-ok={String(stepVerify.ok)}
            data-i06-faces={stepVerify.ok ? stepVerify.faceCount : 0}
            data-i06-vertices={stepVerify.ok ? stepVerify.vertexCount : 0}
            data-i06-dims={
              stepVerify.ok
                ? `${stepVerify.recoveredWidthMm}x${stepVerify.recoveredDepthMm}x${stepVerify.recoveredHeightMm}`
                : ""
            }
          >
            {stepVerify.ok ? (
              <p>
                {stepVerify.note} Faces: {stepVerify.faceCount}, vertices: {stepVerify.vertexCount}, dimensions:{" "}
                {stepVerify.recoveredWidthMm} x {stepVerify.recoveredDepthMm} x {stepVerify.recoveredHeightMm} mm (±
                {stepVerify.recoveredToleranceMm} mm).
              </p>
            ) : (
              <p>Verification failed: {stepVerify.error}</p>
            )}
          </div>
        )}
        {stepOutput && (
          <details>
            <summary>Inspect STEP ASCII output ({stepOutput.split("\n").length} lines)</summary>
            <pre data-i06-step-text="true" style={preStyle}>
              {stepOutput}
            </pre>
          </details>
        )}
      </section>

      <section data-i12-panel="true">
        <h3>Versioned API &amp; durable webhook ack log (I-12)</h3>
        <p style={preStyle}>
          API version: <strong>{API_VERSION}</strong> · Idempotency key: <code>{previewKey}</code>
        </p>
        <div className="settings-actions" style={wrapStyle}>
          <label>
            Event type
            <input aria-label="Webhook event type" value={eventType} onChange={(e) => setEventType(e.target.value)} />
          </label>
          <label>
            Entity ID
            <input aria-label="Webhook entity ID" value={entityId} onChange={(e) => setEntityId(e.target.value)} />
          </label>
          <label>
            Revision
            <input aria-label="Webhook revision" value={revision} onChange={(e) => setRevision(e.target.value)} />
          </label>
        </div>
        <div className="settings-actions" style={wrapStyle}>
          <button type="button" className="pill" onClick={() => dispatchWith("transient-503")}>
            Dispatch transient 503
          </button>
          <button type="button" className="pill" onClick={() => dispatchWith("200-ok")}>
            Dispatch 200 OK
          </button>
          <button type="button" className="pill" onClick={clearLog}>
            Clear webhook log
          </button>
        </div>
        <p
          role="status"
          data-i12-status="true"
          data-i12-api-version={API_VERSION}
          data-i12-ack-count={Object.keys(webhookLog.acks).length}
          data-i12-delivery-count={webhookLog.deliveries.length}
          data-i12-last-status={lastDelivery?.status ?? "idle"}
          data-i12-last-backoff={lastDelivery?.backoffMs ?? 0}
        >
          Durable acks: {Object.keys(webhookLog.acks).length} · Deliveries: {webhookLog.deliveries.length} · Last:{" "}
          {lastDelivery ? `${lastDelivery.status} (attempt ${lastDelivery.attempt}, backoff ${lastDelivery.backoffMs} ms)` : "idle"}.
        </p>
        {webhookLog.deliveries.length > 0 && (
          <ul data-i12-deliveries="true">
            {webhookLog.deliveries.map((d, idx) => (
              <li key={`${d.idempotencyKey}-${idx}`} style={preStyle}>
                [{d.status}] {d.eventType} #{d.revision} · attempt {d.attempt} · backoff {d.backoffMs} ms
                {d.ackId ? ` · ack ${d.ackId}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
