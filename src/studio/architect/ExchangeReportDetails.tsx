import type { ExchangeReport } from "./exchangeReports";
import "./conversionReport.css";

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** I-14: what a GeoJSON or BCF export keeps and what it does not carry for the design on screen (exchangeReports.ts). Same look as ConversionReportDetails. */
export function ExchangeReportDetails({ title, reports }: { title: string; reports: readonly ExchangeReport[] }) {
  return (
    <details className="conversion-report" data-exchange-report={reports.map((r) => r.format).join(" ")}>
      <summary>{title}</summary>
      {reports.map((report) => (
        <section key={report.format} data-format={report.format} aria-label={`${report.name} export: what it keeps and does not carry`}>
          <h4>{report.name}</h4>
          <p>{report.scope}</p>
          <p className="conversion-report-heading">Keeps</p>
          {report.kept.length ? (
            <ul>
              {report.kept.map((e) => (
                <li key={e.id} data-entry={e.id} data-count={e.count ?? ""}><strong>{capitalise(e.short)}</strong>: {e.detail}</li>
              ))}
            </ul>
          ) : (
            <p>Nothing of this design would be written yet.</p>
          )}
          <p className="conversion-report-heading">Does not carry</p>
          {report.lost.length ? (
            <ul data-lost={report.format}>
              {report.lost.map((e) => (
                <li key={e.id} data-entry={e.id} data-count={e.count ?? ""}><strong>{capitalise(e.short)}</strong>: {e.detail}</li>
              ))}
            </ul>
          ) : (
            <p>No loss detected for this design.</p>
          )}
        </section>
      ))}
    </details>
  );
}
