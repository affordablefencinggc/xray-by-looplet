import { useEffect, useMemo, useState } from "react";
import {
  evaluateDisciplineLawChecks,
  type EngineeringLawAuditInput,
  type JurisdictionCode,
  type LawAuditSummary,
} from "./standardsLawPack";

export interface JevStandardsGateCardProps {
  auditInput: EngineeringLawAuditInput;
  jurisdiction?: JurisdictionCode;
}

interface JevApiResponse {
  ok: boolean;
  mode: "jev-system-one-live" | "deterministic-law-pack" | "deterministic-fallback";
  jurisdiction?: JurisdictionCode;
  checkedAt: string;
  localDownloadedPdfCount: number;
  bundledClauseCount: number;
  deterministic: LawAuditSummary;
  jev: Record<string, unknown> | null;
  statusNote: string;
}

export function JevStandardsGateCard({ auditInput, jurisdiction }: JevStandardsGateCardProps) {
  const effectiveJurisdiction: JurisdictionCode =
    auditInput.jurisdiction ?? jurisdiction ?? "AU";

  const resolvedAuditInput = useMemo<EngineeringLawAuditInput>(
    () => ({
      ...auditInput,
      jurisdiction: effectiveJurisdiction,
    }),
    [auditInput, effectiveJurisdiction],
  );

  const localAudit = useMemo(
    () => evaluateDisciplineLawChecks(resolvedAuditInput),
    [resolvedAuditInput],
  );
  const [serverResult, setServerResult] = useState<JevApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Clear stale server review whenever design parameters or jurisdiction change
  const inputKey = JSON.stringify(resolvedAuditInput);
  useEffect(() => {
    setServerResult(null);
    setErrorMsg(null);
  }, [inputKey]);

  const runJevLawReview = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const resp = await fetch("/api/jev-standards-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: inputKey,
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as JevApiResponse;
      setServerResult(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not reach /api/jev-standards-review",
      );
    } finally {
      setLoading(false);
    }
  };

  const verdict = localAudit.deterministicVerdict;
  const verdictBg =
    verdict === "fail" ? "#fef2f2" : verdict === "review-required" ? "#fffbeb" : "#f0fdf4";
  const verdictBorder =
    verdict === "fail" ? "#fca5a5" : verdict === "review-required" ? "#fcd34d" : "#86efac";
  const verdictInk =
    verdict === "fail" ? "#991b1b" : verdict === "review-required" ? "#92400e" : "#166534";
  const verdictLabel =
    verdict === "fail"
      ? `HOLD — ${localAudit.failCount} ${effectiveJurisdiction} Law Check${localAudit.failCount > 1 ? "s" : ""} Failed`
      : verdict === "review-required"
        ? effectiveJurisdiction === "NZ"
          ? `CPEng PS1 / Building Consent Authority (BCA, New Zealand) Review Triggered (${localAudit.warnCount} Flag)`
          : `RPEQ / Peer Review Triggered (${localAudit.warnCount} Flag)`
        : `All ${localAudit.passCount} ${effectiveJurisdiction} Reference Checks Passed`;

  return (
    <section
      data-jev-law-gate="true"
      data-jev-verdict={verdict}
      data-jev-jurisdiction={effectiveJurisdiction}
      style={{
        borderRadius: "10px",
        border: `1px solid ${verdictBorder}`,
        background: "var(--color-card, #ffffff)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          padding: "8px 12px",
          background: verdictBg,
          borderBottom: `1px solid ${verdictBorder}`,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          <strong style={{ fontSize: "12px", color: "var(--color-ink, #1c1812)" }}>
            {effectiveJurisdiction === "NZ"
              ? "Jev & New Zealand Standards Reference Gate"
              : "Jev & Australian Standards Reference Gate"}
          </strong>
          <span
            style={{
              fontSize: "12px",
              fontWeight: 700,
              color: verdictInk,
              background: "var(--color-card, #ffffff)",
              border: `1px solid ${verdictBorder}`,
              padding: "2px 8px",
              borderRadius: "9999px",
            }}
          >
            {verdictLabel}
          </span>
        </div>

        <button
          type="button"
          data-run-jev-review="true"
          onClick={runJevLawReview}
          disabled={loading}
          style={{
            padding: "4px 11px",
            borderRadius: "6px",
            border: "1px solid var(--color-navy, #26221c)",
            background: "var(--color-navy, #26221c)",
            color: "var(--color-on-navy, #faf8f3)",
            fontSize: "12px",
            fontWeight: 600,
            cursor: loading ? "wait" : "pointer",
          }}
        >
          {loading ? "Running Jev Review…" : "Run Jev Law Review"}
        </button>
      </div>

      <div style={{ padding: "10px 12px", display: "grid", gap: "7px" }}>
        {localAudit.checks.map((chk) => {
          const badgeColor =
            chk.status === "fail" ? "#b91c1c" : chk.status === "warn" ? "#b45309" : "#15803d";
          const badgeBg =
            chk.status === "fail" ? "#fef2f2" : chk.status === "warn" ? "#fffbeb" : "#f0fdf4";
          return (
            <div
              key={chk.clauseId}
              data-law-clause={chk.clauseId}
              data-law-status={chk.status}
              style={{
                display: "grid",
                gap: "3px",
                padding: "7px 9px",
                borderRadius: "7px",
                border: "1px solid var(--color-line, #d4cbb8)",
                background: "var(--color-context-surface, #faf8f3)",
                fontSize: "12px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "8px",
                  flexWrap: "wrap",
                }}
              >
                <span style={{ fontWeight: 700, color: "var(--color-ink, #1c1812)" }}>
                  {chk.standard} {chk.clause} — {chk.title}
                </span>
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    color: badgeColor,
                    background: badgeBg,
                    border: `1px solid ${badgeColor}`,
                    borderRadius: "4px",
                    padding: "1px 6px",
                  }}
                >
                  {chk.status}
                </span>
              </div>
              <div style={{ color: "var(--color-muted, #5c5347)", fontSize: "12px" }}>
                <strong>Measured:</strong> {chk.measured} · <strong>Limit:</strong> {chk.threshold}
              </div>
              {chk.status !== "pass" && (
                <div style={{ color: badgeColor, fontSize: "12px", fontWeight: 600 }}>
                  Action: {chk.remediation}
                </div>
              )}
            </div>
          );
        })}

        {serverResult && (
          <div
            data-jev-review-result="true"
            style={{
              padding: "8px 10px",
              borderRadius: "7px",
              border: "1px solid var(--color-line, #d4cbb8)",
              background: "var(--color-header, #f3ece0)",
              fontSize: "12px",
              color: "var(--color-ink, #1c1812)",
            }}
          >
            <div>
              <strong style={{ color: "var(--color-action, #075985)" }}>Review Engine:</strong>{" "}
              {serverResult.mode === "jev-system-one-live"
                ? "TypeSafe Jev System One (Live)"
                : `Deterministic ${effectiveJurisdiction} Law Pack`}{" "}
              · <strong>Clauses Checked:</strong> {serverResult.bundledClauseCount} bundled +{" "}
              {serverResult.localDownloadedPdfCount} local downloaded PDFs
            </div>
            <div style={{ marginTop: "3px", color: "var(--color-muted, #5c5347)" }}>
              {serverResult.statusNote}
            </div>
            {serverResult.jev && (
              <pre
                style={{
                  margin: "6px 0 0",
                  padding: "6px 8px",
                  borderRadius: "5px",
                  background: "var(--color-card, #ffffff)",
                  border: "1px solid var(--color-line, #d4cbb8)",
                  fontSize: "12px",
                  overflowX: "auto",
                  color: "var(--color-ink, #1c1812)",
                }}
              >
                {JSON.stringify(serverResult.jev, null, 2)}
              </pre>
            )}
          </div>
        )}

        {errorMsg && (
          <div style={{ fontSize: "12px", color: "#b91c1c" }}>
            Jev server check error: {errorMsg}
          </div>
        )}

        <div style={{ fontSize: "12px", color: "var(--color-muted, #6b6256)", lineHeight: 1.4 }}>
          {localAudit.referenceNotice}
        </div>
      </div>
    </section>
  );
}
