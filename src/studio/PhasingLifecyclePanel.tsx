import { useState } from "react";
import {
  buildDemolitionStripOutSchedule,
  matchExistingInterface,
  type CandidateReplacementProfile,
  type LegacyInterfaceProfile,
  type StripOutItem,
} from "./phasingLifecycle";

const BASE_STRIP_OUT_ITEMS: readonly StripOutItem[] = [
  {
    id: "demo-disp-1",
    description: "Strip existing concrete footing & masonry debris",
    workStream: "demolition",
    category: "disposal",
    netQuantity: 12,
    unit: "m3",
    bulkingFactor: 1.3,
    hazmatType: "none",
    allowancePerUnitAud: 110,
  },
  {
    id: "demo-salv-1",
    description: "Recover reusable steel sliding gates",
    workStream: "demolition",
    category: "salvage",
    netQuantity: 4,
    unit: "ea",
    bulkingFactor: 1,
    hazmatType: "none",
    allowancePerUnitAud: 150,
  },
  {
    id: "new-supp-1",
    description: "Supply replacement Colorbond boundary panels",
    workStream: "new-work",
    category: "new-supply",
    netQuantity: 24,
    unit: "m2",
    allowancePerUnitAud: 140,
  },
];

const ACTIVE_LEGACY: LegacyInterfaceProfile = {
  tieInId: "TIE-01",
  location: "North boundary pier",
  manufacturer: "Lysaght",
  profileCode: "Neetascreen",
  heightMm: 1800,
  thicknessMm: 0.42,
  finish: "Monument",
  status: "active",
};

const ACTIVE_CANDIDATE: CandidateReplacementProfile = {
  sku: "LYS-NEET-1800",
  manufacturer: "Lysaght",
  profileCode: "Neetascreen",
  heightMm: 1800,
  thicknessMm: 0.42,
  finish: "Monument",
};

const DISCONTINUED_LEGACY: LegacyInterfaceProfile = {
  tieInId: "TIE-02",
  location: "East awning tie-in",
  manufacturer: "Lysaght",
  profileCode: "Trimdek",
  heightMm: 1800,
  thicknessMm: 0.42,
  finish: "Monument",
  status: "discontinued",
};

const SUBSTITUTE_CANDIDATE: CandidateReplacementProfile = {
  sku: "LYS-KL700-1750",
  manufacturer: "Lysaght",
  profileCode: "Klip-Lok 700",
  heightMm: 1750,
  thicknessMm: 0.48,
  finish: "Basalt",
  adapterCode: "TRANS-KL700-FLASHING",
};

export function PhasingLifecyclePanel() {
  const [includeHazmat, setIncludeHazmat] = useState(true);
  const [hazmatQtyText, setHazmatQtyText] = useState("10");
  const [scenario, setScenario] = useState<"active-exact" | "discontinued-substitute">(
    "discontinued-substitute",
  );

  const hazmatQty = Number(hazmatQtyText);
  const validHazmatQty = Number.isFinite(hazmatQty) && hazmatQty > 0;

  let scheduleError: string | null = null;
  let schedule: ReturnType<typeof buildDemolitionStripOutSchedule> | null = null;
  try {
    const items: StripOutItem[] = [...BASE_STRIP_OUT_ITEMS];
    if (includeHazmat && validHazmatQty) {
      items.push({
        id: "demo-haz-1",
        description: "Licensed bonded asbestos sheet strip-out",
        workStream: "demolition",
        category: "hazardous",
        netQuantity: hazmatQty,
        unit: "m2",
        bulkingFactor: 1.1,
        hazmatType: "asbestos",
        allowancePerUnitAud: 165,
      });
    } else if (includeHazmat && hazmatQtyText.trim() !== "" && !validHazmatQty) {
      throw new Error("Hazardous allowance quantity must be a positive finite number.");
    }
    schedule = buildDemolitionStripOutSchedule(items);
  } catch (err) {
    scheduleError = err instanceof Error ? err.message : String(err);
  }

  const legacyProfile = scenario === "active-exact" ? ACTIVE_LEGACY : DISCONTINUED_LEGACY;
  const candidateProfile = scenario === "active-exact" ? ACTIVE_CANDIDATE : SUBSTITUTE_CANDIDATE;
  const matchReport = matchExistingInterface(legacyProfile, candidateProfile);

  return (
    <div className="phasing-lifecycle-panel" data-phasing-lifecycle-panel="true">
      <h3>Phasing &amp; existing fabric lifecycle (PH-02, PH-03)</h3>

      <div data-ph02-panel="true">
        <h4>PH-02: Demolition, salvage, hazardous &amp; new-work schedule</h4>
        <div className="settings-actions">
          <label>
            <input
              type="checkbox"
              checked={includeHazmat}
              onChange={(e) => setIncludeHazmat(e.target.checked)}
            />
            Include hazardous asbestos strip-out
          </label>
          <label>
            Hazardous allowance quantity (m2)
            <input
              type="number"
              min="0"
              step="any"
              aria-label="Hazardous allowance quantity (m2)"
              value={hazmatQtyText}
              onChange={(e) => setHazmatQtyText(e.target.value)}
            />
          </label>
        </div>
        {scheduleError && (
          <p role="alert" data-ph02-error="true">
            {scheduleError}
          </p>
        )}
        {schedule && (
          <div>
            <p role="status">
              Disposal:{" "}
              <strong data-ph02-disposal-total={schedule.totalsAud.disposal.toFixed(2)}>
                ${schedule.totalsAud.disposal.toFixed(2)}
              </strong>{" "}
              · Salvage:{" "}
              <strong data-ph02-salvage-total={schedule.totalsAud.salvage.toFixed(2)}>
                ${schedule.totalsAud.salvage.toFixed(2)}
              </strong>{" "}
              · Hazardous:{" "}
              <strong data-ph02-hazardous-total={schedule.totalsAud.hazardous.toFixed(2)}>
                ${schedule.totalsAud.hazardous.toFixed(2)}
              </strong>{" "}
              · Total demolition:{" "}
              <strong data-ph02-demolition-total={schedule.totalsAud.totalDemolition.toFixed(2)}>
                ${schedule.totalsAud.totalDemolition.toFixed(2)}
              </strong>{" "}
              · New work:{" "}
              <strong data-ph02-new-work-total={schedule.totalsAud.newWork.toFixed(2)}>
                ${schedule.totalsAud.newWork.toFixed(2)}
              </strong>
            </p>
            <ul>
              {schedule.unitSubtotals.map((sub) => (
                <li key={`${sub.category}-${sub.unit}`}>
                  {sub.category} ({sub.unit}): net {sub.netQuantity}, bulked {sub.bulkedQuantity} — $
                  {sub.allowanceAud.toFixed(2)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div data-ph03-panel="true">
        <h4>PH-03: Existing interface &amp; tie-in matching</h4>
        <div className="settings-actions">
          <label>
            Interface replacement scenario
            <select
              aria-label="Interface replacement scenario"
              value={scenario}
              onChange={(e) =>
                setScenario(e.target.value as "active-exact" | "discontinued-substitute")
              }
            >
              <option value="discontinued-substitute">Discontinued substitute</option>
              <option value="active-exact">Active exact match</option>
            </select>
          </label>
        </div>
        <p>
          Legacy tie-in ({legacyProfile.tieInId}, {legacyProfile.location}):{" "}
          {legacyProfile.manufacturer} {legacyProfile.profileCode} ({legacyProfile.heightMm} mm,{" "}
          {legacyProfile.thicknessMm} mm, {legacyProfile.finish}, status: {legacyProfile.status})
        </p>
        <p role="status">
          Match status:{" "}
          <strong data-ph03-match-status={matchReport.matchStatus}>
            {matchReport.matchStatus}
          </strong>
        </p>
        <p data-ph03-disclosure={matchReport.disclosureMessage}>
          {matchReport.disclosureMessage}
        </p>
      </div>
    </div>
  );
}
