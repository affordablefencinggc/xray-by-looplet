import { useState } from "react";
import { ProgrammeCommercialPanel } from "./ProgrammeCommercialPanel";
import { WholeLifeSustainabilityPanel } from "./WholeLifeSustainabilityPanel";
import { OperationsFmPanel } from "./OperationsFmPanel";
import { LandscapeDesignPanel } from "./LandscapeDesignPanel";
import { GeospatialSurveyPanel } from "./GeospatialSurveyPanel";
import { ManufacturingCadPanel } from "./ManufacturingCadPanel";
import { SpecialistAssetsPanel } from "./SpecialistAssetsPanel";

export type DisciplineTabId = "J" | "W" | "O" | "L" | "G" | "M" | "Y";

interface DisciplineTabDef {
  readonly id: DisciplineTabId;
  readonly label: string;
}

const DISCIPLINE_TABS: readonly DisciplineTabDef[] = [
  { id: "J", label: "Module J · Programme & Commercial" },
  { id: "W", label: "W — Whole-life & Sustainability" },
  { id: "O", label: "O — Operations & FM" },
  { id: "L", label: "L — Landscape & Site" },
  { id: "G", label: "G — Geospatial & Survey" },
  { id: "M", label: "M — Manufacturing & CAM" },
  { id: "Y", label: "Y — Specialist Infrastructure" },
];

export function DisciplineModulesHub() {
  const [activeTab, setActiveTab] = useState<DisciplineTabId>("J");

  return (
    <div
      className="discipline-modules-hub"
      data-discipline-hub="true"
      style={{ maxWidth: "100%", overflowWrap: "anywhere" }}
    >
      <h3>Discipline engineering modules</h3>
      <div
        role="tablist"
        aria-label="Discipline engineering modules"
        className="settings-actions"
        style={{ flexWrap: "wrap", maxWidth: "100%" }}
      >
        {DISCIPLINE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            className="pill"
            aria-selected={activeTab === tab.id}
            aria-pressed={activeTab === tab.id}
            data-discipline-tab={tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" style={{ marginTop: "10px", maxWidth: "100%" }}>
        {activeTab === "J" && <ProgrammeCommercialPanel />}
        {activeTab === "W" && <WholeLifeSustainabilityPanel />}
        {activeTab === "O" && <OperationsFmPanel />}
        {activeTab === "L" && <LandscapeDesignPanel />}
        {activeTab === "G" && <GeospatialSurveyPanel />}
        {activeTab === "M" && <ManufacturingCadPanel />}
        {activeTab === "Y" && <SpecialistAssetsPanel />}
      </div>
    </div>
  );
}
