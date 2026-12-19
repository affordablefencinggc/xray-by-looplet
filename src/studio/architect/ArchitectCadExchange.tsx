import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useStudio } from "../store";
import { exportDxf, importDxf } from "./exchange";
import { exportIfc } from "./ifc";
import { saveDownload } from "./sheets";
import { formatIfcImportSummary, ifcToArchitectProject, parseIfc } from "../formats/ifcImport.ts";
import { sha256HexFromFile, tagArchitectProjectWithIfcSource } from "../formats/ifcMaterialBridge.ts";
import { logExport } from "../exportLogBrowser";
import type { ArchitectProject } from "./model";
import { CAD_LIMIT, convertCad, getCadStatus, type CadStatus } from "./cadTransport";
import { dwgReport, dxfReport, ifcReport, lossSummary } from "./conversionReport";
import { ConversionReportDetails } from "./ConversionReportDetails";
import { importPreview } from "./importPreview";
import { ImportPreviewFigure } from "./ImportPreviewFigure";
import { exportReferenceGeoJson, importReferenceGeoJson, type GeoJsonAnchor } from "./geoJsonExchange";
import { GeoJsonExchangeControls } from "./GeoJsonExchangeControls";
import { exportLandXml, importLandXml } from "./landXmlExchange.ts";
import { ArchitectExternalReferences } from "./ArchitectExternalReferences.tsx";
import { assertArchitectExternalReferencesReady } from "./externalReferences.ts";

/** I-14: after an export, the notice names every loss the report detected and points at the full list. */
const afterExport = (file: string, summary: string) => `Exported ${file}. ${summary} The full list is under What each export keeps and does not carry.`;

type ImportResult = Awaited<ReturnType<typeof importDxf>>;
type ArchitectCadExchangeScope = { projectId: string; revision: number; generation: number };
type ProjectScoped<T> = { projectId: string; value: T };

/** Capture the exact project revision which started a CAD operation. */
export function createArchitectCadExchangeScope(
  project: Pick<ArchitectProject, "id" | "revision">,
  generation: number,
): ArchitectCadExchangeScope {
  return { projectId: project.id, revision: project.revision, generation };
}

/** Hide project-local exchange UI as soon as another project becomes active. */
export function architectCadExchangeScopedStateForProject<T extends { projectId: string }>(
  value: T | null,
  projectId: string,
): T | null {
  return value?.projectId === projectId ? value : null;
}

/** An asynchronous CAD result may write only while its project, revision, and operation still match. */
export function architectCadExchangeScopeIsCurrent(
  scope: ArchitectCadExchangeScope,
  currentProject: Pick<ArchitectProject, "id" | "revision">,
  activeProjectId: string,
  generation: number,
  mounted: boolean,
): boolean {
  return (
    mounted &&
    scope.projectId === activeProjectId &&
    scope.projectId === currentProject.id &&
    scope.revision === currentProject.revision &&
    scope.generation === generation
  );
}

/**
 * Deliver an async CAD export at one guarded boundary. The checks immediately
 * before the browser download, notice, and error callback prevent a result
 * from the outgoing project crossing into the incoming project.
 */
export async function exportArchitectCadInScope<T>(
  scope: ArchitectCadExchangeScope,
  isCurrent: (scope: ArchitectCadExchangeScope) => boolean,
  createExport: () => Promise<T>,
  downloadExport: (value: T) => void,
  writeNotice: (() => void) | undefined,
  writeError: (error: unknown) => void,
): Promise<boolean> {
  try {
    const value = await createExport();
    if (!isCurrent(scope)) return false;
    downloadExport(value);
    if (!isCurrent(scope)) return false;
    writeNotice?.();
    return true;
  } catch (error) {
    if (isCurrent(scope)) writeError(error);
    return false;
  }
}

/** #217: Use the real project name for CAD export file names when the design still carries a generic placeholder name. */
function cadExportStem(project: Pick<ArchitectProject, "name">): string {
  const isGeneric = (v: string | undefined | null) =>
    !v || !v.trim() || /^(untitled project|new project|new architectural design|architectural design)$/i.test(v.trim());
  const jobName = useStudio.getState().job.name;
  const raw = !isGeneric(project.name) ? project.name : !isGeneric(jobName) ? jobName : project.name || "architect-design";
  return raw.trim().replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "architect-design";
}

function download(data: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ArchitectCadExchange({
  project,
  confirm,
  onImport,
  onProjectChange,
  onError,
}: {
  project: ArchitectProject;
  confirm: (message: string, detail?: ReactNode) => Promise<boolean>;
  onImport: (result: ImportResult) => void;
  onProjectChange: (project: ArchitectProject) => boolean;
  onError: (message: string) => void;
}) {
  const [status, setStatus] = useState<CadStatus>({ available: false });
  const [busyLabel, setBusyLabel] = useState("Converting CAD…");
  const [busyOperation, setBusyOperation] = useState<ArchitectCadExchangeScope | null>(null);
  const [noticeState, setNoticeState] = useState<ProjectScoped<string> | null>(null);
  const [importDiagnosticsState, setImportDiagnosticsState] = useState<ProjectScoped<string[]> | null>(null);
  const pending = useRef<{ controller: AbortController; scope: ArchitectCadExchangeScope } | null>(null);
  const latest = useRef(project);
  const reports = useMemo(() => [dxfReport(project), dwgReport(project), ifcReport(project)], [project]);
  const mounted = useRef(true);
  const operationGeneration = useRef(0);
  latest.current = project;

  function operationIsCurrent(scope: ArchitectCadExchangeScope) {
    return architectCadExchangeScopeIsCurrent(
      scope,
      latest.current,
      useStudio.getState().job.id,
      operationGeneration.current,
      mounted.current,
    );
  }
  function writeNotice(scope: ArchitectCadExchangeScope, value: string | null) {
    if (!operationIsCurrent(scope)) return false;
    setNoticeState(value === null ? null : { projectId: scope.projectId, value });
    return true;
  }
  function writeImportDiagnostics(scope: ArchitectCadExchangeScope, value: string[] | null) {
    if (!operationIsCurrent(scope)) return false;
    setImportDiagnosticsState(value === null ? null : { projectId: scope.projectId, value });
    return true;
  }
  function reportError(scope: ArchitectCadExchangeScope, error: unknown) {
    if (!operationIsCurrent(scope)) return false;
    onError(String(error));
    return true;
  }
  function assertOperationCurrent(scope: ArchitectCadExchangeScope, signal: AbortSignal) {
    if (signal.aborted) throw Error("CAD conversion cancelled.");
    if (!operationIsCurrent(scope))
      throw Error(
        "Your design changed during CAD exchange. Run the exchange again against the current design.",
      );
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operationGeneration.current += 1;
      pending.current?.controller.abort();
      pending.current = null;
    };
  }, []);
  useEffect(() => {
    // Project A's state is hidden immediately by the scoped render below; this
    // effect also clears it and invalidates any async result that arrives later.
    operationGeneration.current += 1;
    pending.current?.controller.abort();
    pending.current = null;
    setBusyOperation(null);
    setNoticeState(null);
    setImportDiagnosticsState(null);
  }, [project.id]);
  useEffect(() => {
    let live = true;
    void getCadStatus()
      .then((s) => {
        if (live) setStatus(s);
      })
      .catch(() => {
        if (live)
          setStatus({
            available: false,
            reason:
              "Local DWG translator unavailable. Use DXF or reinstall the current desktop build.",
          });
      });
    return () => {
      live = false;
    };
  }, []);

  async function run(
    snapshot: ArchitectProject,
    task: (signal: AbortSignal, scope: ArchitectCadExchangeScope) => Promise<void>,
    label = "Converting CAD…",
  ) {
    if (pending.current) return;
    const scope = createArchitectCadExchangeScope(snapshot, ++operationGeneration.current);
    if (!operationIsCurrent(scope)) return;
    const controller = new AbortController();
    pending.current = { controller, scope };
    if (!operationIsCurrent(scope)) {
      pending.current = null;
      return;
    }
    setBusyLabel(label);
    setBusyOperation(scope);
    writeNotice(scope, null);
    writeImportDiagnostics(scope, null);
    try {
      await task(controller.signal, scope);
    } catch (error) {
      if (!operationIsCurrent(scope)) return;
      if (controller.signal.aborted)
        writeNotice(scope, "CAD conversion cancelled. Your design is unchanged.");
      else reportError(scope, error);
    } finally {
      if (pending.current?.scope === scope) pending.current = null;
      // By identity: a confirmed import changes the design revision, so "current" would be false and the footer would stay busy for good.
      if (mounted.current) setBusyOperation((current) => (current === scope ? null : current));
    }
  }

  const activeBusyOperation = architectCadExchangeScopedStateForProject(busyOperation, project.id);
  const activeNotice = architectCadExchangeScopedStateForProject(noticeState, project.id);
  const activeImportDiagnostics = architectCadExchangeScopedStateForProject(
    importDiagnosticsState,
    project.id,
  );
  const busy = activeBusyOperation !== null;
  const notice = activeNotice?.value ?? "";
  const importDiagnostics = activeImportDiagnostics?.value ?? [];

  function exportGeoJson(anchor: GeoJsonAnchor) {
    const snapshot = project;
    void run(snapshot, async (signal, scope) => {
      assertOperationCurrent(scope, signal);
      await assertArchitectExternalReferencesReady(snapshot);
      assertOperationCurrent(scope, signal);
      const geoJson = exportReferenceGeoJson(snapshot, anchor);
      assertOperationCurrent(scope, signal);
      download(geoJson, "architect-reference-lines.geojson", "application/geo+json");
      logExport("architect-geojson", snapshot.id, "architect-reference-lines.geojson", snapshot.revision, geoJson);
      writeNotice(scope, `Exported ${snapshot.lines.length} reference line(s) as anchored GeoJSON.`);
    }, "Preparing GeoJSON…");
  }

  function exportLandXmlFile() {
    const snapshot = project;
    void run(snapshot, async (signal, scope) => {
      assertOperationCurrent(scope, signal);
      const xml = exportLandXml(snapshot);
      assertOperationCurrent(scope, signal);
      download(xml, "architect-civil.landxml", "application/xml;charset=utf-8");
      logExport("architect-landxml", snapshot.id, "architect-civil.landxml", snapshot.revision, xml);
      const alignmentCount = snapshot.landXml?.alignments.length ?? 0;
      const surfaceCount = snapshot.landXml?.surfaces.length ?? 0;
      writeNotice(scope, `Exported ${alignmentCount} straight alignment(s) and ${surfaceCount} TIN surface(s) as metric LandXML 1.2.`);
    }, "Preparing LandXML…");
  }

  function importGeoJsonFile(file: File, targetOrigin: [number, number]) {
    const snapshot = project;
    void run(snapshot, async (signal, scope) => {
      if (!file.size || file.size > 5 * 1024 * 1024)
        throw Error("GeoJSON file is empty or exceeds 5 MB.");
      const text = await file.text();
      assertOperationCurrent(scope, signal);
      const imported = importReferenceGeoJson(text, snapshot, targetOrigin);
      assertOperationCurrent(scope, signal);
      const count = imported.importedLines;
      const message = `Add ${count} GeoJSON reference line${count === 1 ? "" : "s"} to the current design? Existing project content will be kept.`;
      if (!(await confirm(message))) return;
      assertOperationCurrent(scope, signal);
      if (!operationIsCurrent(scope)) return;
      onImport({
        project: imported.project,
        parametric: false,
        warnings: [`Added ${count} GeoJSON reference line${count === 1 ? "" : "s"}.`, ...imported.warnings],
      });
    }, "Reading GeoJSON…");
  }

  function importLandXmlFile(file: File) {
    const snapshot = project;
    void run(snapshot, async (signal, scope) => {
      if (!file.size || file.size > 5 * 1024 * 1024)
        throw Error("LandXML file is empty or exceeds 5 MB.");
      const xml = await file.text();
      assertOperationCurrent(scope, signal);
      const result = importLandXml(xml, snapshot);
      assertOperationCurrent(scope, signal);
      const summary = `Add ${result.alignmentsImported} straight alignment(s) and ${result.surfacesImported} TIN surface(s) to this project? Existing LandXML civil data will be kept.`;
      const detail = (
        <>
          <p>Coordinates are converted from the declared linear unit to project millimetres. Imported coordinates keep their numeric values; a coordinate-system transformation is not applied.</p>
          {result.warnings.length > 0 && <ul>{result.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
          <p>Curves, vertical profiles, grid surfaces and non-civil project sections are outside this supported subset.</p>
        </>
      );
      if (!(await confirm(summary, detail))) return;
      assertOperationCurrent(scope, signal);
      if (operationIsCurrent(scope))
        onImport({
          project: result.project,
          parametric: false,
          warnings: [
            `Imported ${result.alignmentsImported} straight alignment(s) and ${result.surfacesImported} TIN surface(s). Existing LandXML civil data was kept.`,
            ...result.warnings,
          ],
        });
    }, "Reading LandXML…");
  }

  return (
    <footer className="arch-exchange">
      <span>CAD exchange</span>
      <button
        disabled={busy}
        onClick={() =>
          void run(project, async (signal, scope) => {
            const delivered = await exportArchitectCadInScope(
              scope,
              (candidate) => !signal.aborted && operationIsCurrent(candidate),
              async () => {
                await assertArchitectExternalReferencesReady(project);
                assertOperationCurrent(scope, signal);
                return exportDxf(project);
              },
              (dxf) => {
                const dxfFileName = `${cadExportStem(project)}.dxf`;
                download(dxf, dxfFileName, "application/dxf");
                logExport("architect-dxf", project.id, dxfFileName, project.revision, dxf);
              },
              () => {
                const dxfFileName = `${cadExportStem(project)}.dxf`;
                writeNotice(scope, afterExport(dxfFileName, lossSummary(dxfReport(project))));
              },
              (error) => reportError(scope, error),
            );
            if (!delivered && signal.aborted && operationIsCurrent(scope))
              writeNotice(scope, "CAD conversion cancelled. Your design is unchanged.");
          })
        }
      >
        Export DXF
      </button>
      <button
        disabled={busy || !status.available}
        title={status.reason}
        onClick={() =>
          void run(project, async (signal, scope) => {
            let entityCount = 0;
            const delivered = await exportArchitectCadInScope(
              scope,
              (candidate) => !signal.aborted && operationIsCurrent(candidate),
              async () => {
                await assertArchitectExternalReferencesReady(project);
                assertOperationCurrent(scope, signal);
                const dxf = await exportDxf(project);
                assertOperationCurrent(scope, signal);
                const result = await convertCad("to-dwg", new TextEncoder().encode(dxf), signal);
                assertOperationCurrent(scope, signal);
                entityCount = result.entityCount;
                return result;
              },
              (result) => {
                const dwgFileName = `${cadExportStem(project)}.dwg`;
                download(result.bytes, dwgFileName, "application/acad");
                logExport("architect-dwg", project.id, dwgFileName, project.revision, result.bytes as BlobPart);
              },
              () =>
                writeNotice(
                  scope,
                  "DWG exported locally: " +
                    entityCount +
                    " drawing entities. Keep a DXF or backup to retain editable assemblies. " +
                    lossSummary(dwgReport(project)),
                ),
              (error) => reportError(scope, error),
            );
            if (!delivered && signal.aborted && operationIsCurrent(scope))
              writeNotice(scope, "CAD conversion cancelled. Your design is unchanged.");
          })
        }
      >
        Export DWG
      </button>
      <label className="arch-file-button">
        {status.available ? "Import DXF / DWG" : "Import DXF"}
        <input
          type="file"
          accept={status.available ? ".dxf,.dwg" : ".dxf"}
          hidden
          disabled={busy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            const snapshot = project;
            void run(snapshot, async (signal, scope) => {
              if (!file.size || file.size > CAD_LIMIT)
                throw Error("CAD file is empty or exceeds 12 MB.");
              const bytes = new Uint8Array(await file.arrayBuffer());
              assertOperationCurrent(scope, signal);
              const isDwg =
                /\.dwg$/i.test(file.name) ||
                /^AC10\d\d/.test(new TextDecoder().decode(bytes.subarray(0, 6)));
              const converted = isDwg ? await convertCad("to-dxf", bytes, signal) : null;
              assertOperationCurrent(scope, signal);
              const result = await importDxf(
                new TextDecoder().decode(converted?.bytes ?? bytes),
                snapshot.id,
              );
              assertOperationCurrent(scope, signal);
              // What the file itself could not bring (skipped entity types, bulges): the preview lists these as not imported.
              const fileWarnings = [...result.warnings];
              if (isDwg) {
                result.project.name = "Imported DWG reference geometry";
                if (converted)
                  writeNotice(
                    scope,
                    "Parsed " + converted.entityCount + " drawing entities.",
                  );
                result.warnings.unshift(
                  converted
                    ? "Parsed " + converted.entityCount + " drawing entities."
                    : "DWG conversion did not report an entity count.",
                  "DWG imported as 2D reference geometry; assemblies and original level structure are not restored.",
                );
                writeImportDiagnostics(scope, converted?.warnings ?? []);
                if (converted?.warnings.length)
                  result.warnings.push(
                    converted.warnings.length +
                      " CAD compatibility warning(s) recorded in Import diagnostics.",
                  );
              }
              assertOperationCurrent(scope, signal);
              // The counts and what was not imported are in the preview below; the sentence keeps only what the DWG conversion itself reported.
              const summary = result.parametric
                ? "This restores the X-Ray parametric design."
                : [...result.warnings.filter((w) => !fileWarnings.includes(w)), "What this file holds and what was not imported are shown below."].join(" ");
              // I-13: the confirmation shows what the file would bring, drawn, before anything is replaced; Cancel drops the candidate and the design stays as it was.
              const preview = importPreview({ ...result, warnings: fileWarnings }, snapshot, isDwg ? "DWG" : "DXF");
              if (
                !(await confirm(
                  summary +
                    "\n\nReplace the current design? Export a backup first if needed. Undo remains available.",
                  <ImportPreviewFigure preview={preview} />,
                ))
              )
                return;
              assertOperationCurrent(scope, signal);
              if (operationIsCurrent(scope)) onImport(result);
            });
          }}
        />
      </label>
      <button
        disabled={busy}
        onClick={() =>
          void run(project, async (signal, scope) => {
            assertOperationCurrent(scope, signal);
            await assertArchitectExternalReferencesReady(project);
            assertOperationCurrent(scope, signal);
            const ifc = exportIfc(project);
            if (!operationIsCurrent(scope)) return;
            const ifcFileName = `${cadExportStem(project)}.ifc`;
            download(ifc, ifcFileName, "application/x-step");
            logExport("architect-ifc", project.id, ifcFileName, project.revision, ifc);
            writeNotice(scope, afterExport(ifcFileName, lossSummary(ifcReport(project))));
          }, "Preparing IFC…")
        }
      >
        Export IFC
      </button>
      <button
        disabled={busy}
        onClick={() =>
          void run(project, async (signal, scope) => {
            assertOperationCurrent(scope, signal);
            await assertArchitectExternalReferencesReady(project);
            assertOperationCurrent(scope, signal);
            const { buildEnterpriseCostPlanWorkbook } = await import("./enterpriseWorkbook");
            assertOperationCurrent(scope, signal);
            const wb = buildEnterpriseCostPlanWorkbook(project);
            if (!operationIsCurrent(scope)) return;
            const xlsxFileName = `${cadExportStem(project)}-AIQS-Cost-Engineering.xlsx`;
            saveDownload(wb.bytes, xlsxFileName, wb.mimeType);
            logExport("architect-xlsx", project.id, xlsxFileName, project.revision, wb.bytes as BlobPart);
            writeNotice(
              scope,
              `Exported ${xlsxFileName} (${wb.sheetNames.length} sheets: AIQS Cost Plan AUD $${Math.round(wb.totalIncGstAud).toLocaleString()}, Structural ${wb.structuralStatus}, NCC Egress ${wb.egressStatus}, MEP ${wb.mepStatus}).`,
            );
          }, "Building AIQS Cost & Engineering workbook…")
        }
      >
        Export AIQS &amp; Engineering (.xlsx)
      </button>
      <label className="arch-file-button" data-testid="arch-import-ifc">
        Import IFC
        <input
          type="file"
          accept=".ifc,application/x-step"
          hidden
          disabled={busy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            const snapshot = project;
            void run(snapshot, async (signal, scope) => {
              if (!file.size || file.size > 500 * 1024 * 1024)
                throw Error("IFC file is empty or exceeds 500 MB.");
              const text = await file.text();
              assertOperationCurrent(scope, signal);
              const parsed = parseIfc(text);
              const sha256 = await sha256HexFromFile(file);
              assertOperationCurrent(scope, signal);
              const importedProject = tagArchitectProjectWithIfcSource(
                ifcToArchitectProject(parsed, snapshot.id),
                { fileName: file.name, sha256 },
              );
              const warnings = [
                formatIfcImportSummary(parsed, file.name),
                ...parsed.warnings,
              ];
              if (
                !(await confirm(
                  warnings[0] +
                    "\n\nReplace the current design? Export a backup first if needed. Undo remains available.",
                ))
              )
                return;
              assertOperationCurrent(scope, signal);
              if (operationIsCurrent(scope)) {
                onImport({
                  project: importedProject,
                  parametric: false,
                  warnings,
                } as ImportResult);
              }
            }, "Importing IFC…");
          }}
        />
      </label>
      <GeoJsonExchangeControls
        project={project}
        disabled={busy}
        onExport={exportGeoJson}
        onImportFile={importGeoJsonFile}
      />
      <details className="arch-landxml-exchange">
        <summary>LandXML 1.2 civil exchange</summary>
        <p>Exchange straight horizontal alignments and TIN surfaces. Import converts declared linear units to project millimetres; export writes metric metres and Northing/Easting coordinates.</p>
        <p role="status">
          {project.landXml?.alignments.length ?? 0} alignment(s), {project.landXml?.surfaces.length ?? 0} TIN surface(s) stored in this project.
        </p>
        <div className="arch-landxml-actions">
          <button disabled={busy} onClick={exportLandXmlFile}>Export LandXML</button>
          <label className="arch-landxml-import">
            Import LandXML
            <input
              type="file"
              accept=".xml,.landxml,application/xml,text/xml"
              disabled={busy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) importLandXmlFile(file);
              }}
            />
          </label>
        </div>
      </details>
      <ArchitectExternalReferences
        project={project}
        onProjectChange={onProjectChange}
        confirm={(message) => confirm(message)}
        onError={onError}
      />
      {busy && (
        <>
          <span role="status">{busyLabel}</span>
          <button onClick={() => pending.current?.controller.abort()}>
            Cancel {busyLabel.includes("GeoJSON") ? "GeoJSON" : busyLabel.includes("LandXML") ? "LandXML" : "CAD"}
          </button>
        </>
      )}
      {notice && (
        <p className="arch-note" role="status">
          {notice}
        </p>
      )}
      {importDiagnostics.length > 0 && (
        <details>
          <summary>Import diagnostics ({importDiagnostics.length})</summary>
          <ul>{importDiagnostics.map((message, index) => <li key={index}>{message}</li>)}</ul>
        </details>
      )}
      <ConversionReportDetails title="What each export keeps and does not carry" reports={reports} />
      <details>
        <summary>Exchange coverage</summary>
        <p>
          DXF: plan vectors and unchanged X-Ray parametric round trips. DWG: local Windows desktop
          conversion, R14–2018 format import and 2013 format export. DWG exchanges drawing geometry;
          retain a DXF or backup for editable assemblies. External CAD imports supported 2D lines
          and curves as references. Blocks, text and unsupported entities are reported when skipped.
          IFC: modelled walls, openings, slabs and roof surfaces. Web users can exchange DXF. No
          structural or regulatory certification is implied.
        </p>
        {!status.available && status.reason && <p>{status.reason}</p>}
      </details>
    </footer>
  );
}
