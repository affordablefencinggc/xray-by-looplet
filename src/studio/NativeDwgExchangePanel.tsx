import { useState } from "react";

const SAMPLE_MM_DXF = [
  "0", "SECTION",
  "2", "HEADER",
  "9", "$INSUNITS",
  "70", "4",
  "0", "ENDSEC",
  "0", "SECTION",
  "2", "TABLES",
  "0", "TABLE",
  "2", "LAYER",
  "70", "2",
  "0", "LAYER",
  "2", "WALLS",
  "70", "0",
  "62", "7",
  "6", "CONTINUOUS",
  "0", "LAYER",
  "2", "CONSTRUCTION",
  "70", "0",
  "62", "8",
  "6", "CONTINUOUS",
  "0", "ENDTAB",
  "0", "ENDSEC",
  "0", "SECTION",
  "2", "ENTITIES",
  "0", "LINE",
  "8", "WALLS",
  "10", "0.0", "20", "0.0", "30", "0.0",
  "11", "6000.0", "21", "0.0", "31", "0.0",
  "0", "LINE",
  "8", "WALLS",
  "10", "6000.0", "20", "0.0", "30", "0.0",
  "11", "6000.0", "21", "4500.0", "31", "0.0",
  "0", "RAY",
  "8", "CONSTRUCTION",
  "10", "0.0", "20", "0.0", "30", "0.0",
  "11", "1.0", "21", "0.0", "31", "0.0",
  "0", "ENDSEC",
  "0", "EOF",
].join("\n");

interface DwgSummary {
  signature: string;
  byteLength: number;
  entityCount: number;
  units: number;
  readbackEntityCount: number;
  unsupportedDisclosures: string[];
  translator: string;
}

export function NativeDwgExchangePanel() {
  const [status, setStatus] = useState("Ready to test local ACadSharp native Windows DWG exchange.");
  const [summary, setSummary] = useState<DwgSummary | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  const runRoundTrip = async () => {
    setStatus("Running native Windows DWG export + independent ACadSharp readback...");
    const base64Dxf = btoa(SAMPLE_MM_DXF);
    const expRes = await fetch("/api/cad-dwg", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "to-dwg", bytesBase64: base64Dxf }),
    });
    const exp = await expRes.json();
    if (!exp.ok) {
      setStatus(`Export failed (${expRes.status}): ${exp.error}`);
      return;
    }
    const impRes = await fetch("/api/cad-dwg", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "to-dxf", bytesBase64: exp.bytesBase64 }),
    });
    const imp = await impRes.json();
    if (!imp.ok) {
      setStatus(`Readback failed (${impRes.status}): ${imp.error}`);
      return;
    }
    setSummary({
      signature: exp.dwgSignature ?? "unknown",
      byteLength: exp.byteLength,
      entityCount: exp.entityCount,
      units: imp.units,
      readbackEntityCount: imp.entityCount,
      unsupportedDisclosures: (imp.unsupportedObjects ?? []).map((o: { disclosure: string }) => o.disclosure),
      translator: imp.translator,
    });
    setStatus(`Binary DWG (${exp.dwgSignature}, ${exp.byteLength} bytes) verified independently via ${imp.translator}.`);
  };

  const testInvalidSignature = async () => {
    const badRes = await fetch("/api/cad-dwg", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "to-dxf", bytesBase64: btoa("INVALID-DWG-HEADER") }),
    });
    const bad = await badRes.json();
    setRefusal(`${badRes.status} (${bad.code}): ${bad.error}`);
  };

  return (
    <section
      className="native-dwg-exchange-panel"
      data-native-dwg-panel="true"
      style={{ marginTop: "14px", paddingTop: "12px", borderTop: "1px solid var(--border-subtle, #334155)", maxWidth: "100%", overflowWrap: "anywhere" }}
    >
      <h3>Native Windows DWG exchange (ACadSharp)</h3>
      <p data-dwg-status="true" role="status">{status}</p>
      <div className="settings-actions" style={{ flexWrap: "wrap", gap: "6px" }}>
        <button type="button" className="pill" data-dwg-action="round-trip" onClick={runRoundTrip}>
          Export &amp; verify binary DWG
        </button>
        <button type="button" className="pill" data-dwg-action="test-bad-magic" onClick={testInvalidSignature}>
          Test invalid DWG signature refusal
        </button>
      </div>
      {summary && (
        <div data-dwg-summary="true" data-dwg-signature={summary.signature} data-dwg-entities={summary.readbackEntityCount}>
          <strong>{summary.translator}</strong> · Signature: <code>{summary.signature}</code> · {summary.byteLength} bytes ·
          Readback: {summary.readbackEntityCount} entities (INSUNITS={summary.units})
          {summary.unsupportedDisclosures.length > 0 && (
            <ul data-dwg-unsupported="true">
              {summary.unsupportedDisclosures.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {refusal && <p data-dwg-refusal="true">{refusal}</p>}
    </section>
  );
}
