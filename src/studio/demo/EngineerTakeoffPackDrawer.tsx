import { useMemo, useState } from "react";
import { Download, Printer, X, ArrowUpRight } from "lucide-react";
import type { JurisdictionCode } from "../engineering/standardsLawPack";
import { buildMasterEngineerTakeoffPack, takeoffPackToCsv } from "./modelTakeoffCalculator";
import { dispatchDemoTourAction } from "./engineerDemoMode";

export interface EngineerTakeoffPackDrawerProps {
  open: boolean;
  initialJurisdiction?: JurisdictionCode;
  initialSection?: string;
  onClose: () => void;
}

export function EngineerTakeoffPackDrawer({
  open,
  initialJurisdiction = "AU",
  initialSection,
  onClose,
}: EngineerTakeoffPackDrawerProps) {
  const [jurisdiction, setJurisdiction] = useState<JurisdictionCode>(initialJurisdiction);
  const [filterId, setFilterId] = useState<string>(initialSection ?? "all");

  const groups = useMemo(() => buildMasterEngineerTakeoffPack(jurisdiction), [jurisdiction]);
  const visibleGroups = useMemo(
    () => (filterId === "all" ? groups : groups.filter((g) => g.id === filterId)),
    [groups, filterId],
  );
  const totalLines = useMemo(() => groups.reduce((acc, g) => acc + g.items.length, 0), [groups]);

  if (!open) return null;

  const downloadCsv = () => {
    const csv = takeoffPackToCsv(groups, jurisdiction);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `xray-engineer-takeoff-pack-${jurisdiction}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const openGroup = (groupId: string) => {
    onClose();
    if (groupId === "highrise") {
      dispatchDemoTourAction({ type: "navigate-discipline", discipline: "highrise", jurisdiction });
    } else if (groupId === "electrical") {
      dispatchDemoTourAction({ type: "navigate-worksheet", worksheet: "electrical" });
    } else if (groupId === "crown-wharf") {
      dispatchDemoTourAction({ type: "navigate-building", buildingId: "crown-wharf", jurisdiction });
    } else if (groupId === "structural-civil") {
      dispatchDemoTourAction({ type: "navigate-discipline", discipline: "structural", jurisdiction });
    } else {
      dispatchDemoTourAction({ type: "navigate-discipline", discipline: "roofs", jurisdiction });
    }
  };

  return (
    <div
      className="engineer-takeoff-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Master Engineer Quantity Takeoff and Calculations Pack"
      data-engineer-takeoff-pack="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="engineer-takeoff-modal">
        <header className="engineer-takeoff-header">
          <div>
            <div className="engineer-takeoff-eyebrow">
              X-RAY ENGINE · MULTI-DISCIPLINE QUANTITY TAKEOFF &amp; CALCULATIONS SCHEDULE
            </div>
            <h2>Engineer Takeoff &amp; Calculation Summary ({totalLines} Calculated Items)</h2>
            <p>
              Consolidated numbers from X-Ray&apos;s interactive 3D models and calculation worksheets — switch AU/NZ standards, jump to any live 3D/calculation screen, or export CSV for engineering review.
            </p>
          </div>
          <div className="engineer-takeoff-actions">
            <div className="engineer-jur-toggle" role="group" aria-label="Takeoff jurisdiction">
              {(["AU", "NZ"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={jurisdiction === code}
                  data-takeoff-jurisdiction={code}
                  onClick={() => setJurisdiction(code)}
                >
                  {code === "AU" ? "Australia · NCC 2022 / AS" : "New Zealand · NZBC / NZS"}
                </button>
              ))}
            </div>
            <button type="button" className="engineer-btn-primary" onClick={downloadCsv} data-download-takeoff-csv="true">
              <Download size={14} /> Export CSV
            </button>
            <button type="button" className="engineer-btn-secondary" onClick={() => window.print()}>
              <Printer size={14} /> Print / PDF
            </button>
            <button type="button" className="engineer-btn-close" aria-label="Close takeoff pack" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </header>

        <nav className="engineer-takeoff-filters" aria-label="Filter takeoff sections">
          <button type="button" className={filterId === "all" ? "active" : ""} onClick={() => setFilterId("all")}>
            All Disciplines ({totalLines})
          </button>
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={filterId === g.id ? "active" : ""}
              onClick={() => setFilterId(g.id)}
            >
              {g.title.replace(/^\d+\.\s*/, "").split("(")[0]!.trim()}
            </button>
          ))}
        </nav>

        <div className="engineer-takeoff-body">
          {visibleGroups.map((group) => (
            <section key={group.id} className="engineer-takeoff-group">
              <div className="engineer-takeoff-group-head">
                <div>
                  <h3>{group.title}</h3>
                  <small>{group.subtitle}</small>
                </div>
                <button type="button" className="engineer-btn-secondary" onClick={() => openGroup(group.id)}>
                  Open Live View <ArrowUpRight size={13} />
                </button>
              </div>
              <div className="engineer-takeoff-table-wrap">
                <table className="engineer-takeoff-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Discipline</th>
                      <th>Takeoff Item / Calculation</th>
                      <th className="num">Quantity</th>
                      <th>Unit</th>
                      <th>Formula / Basis</th>
                      <th>Reference Standard</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((item) => (
                      <tr key={item.code}>
                        <td className="mono">{item.code}</td>
                        <td>{item.discipline}</td>
                        <td className="strong">{item.item}</td>
                        <td className="num mono strong">{item.quantity.toLocaleString()}</td>
                        <td className="mono">{item.unit}</td>
                        <td className="muted">{item.formulaBasis}</td>
                        <td className="std">{item.standardRef}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}

          <p className="engineer-takeoff-disclaimer">
            <strong>Q-09 Engineering Reference-Aid Notice:</strong> All quantities, structural checks, electrical voltage-drop calculations, and AU/NZ standards references shown above are design-review reference aids computed from curated demonstration parameters and reconstructed 3D meshes. They do not certify regulatory compliance or replace project-specific RPEQ / CPEng / Registered Building Certifier / BCA sign-off.
          </p>
        </div>
      </div>
    </div>
  );
}
