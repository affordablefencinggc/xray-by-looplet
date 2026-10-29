import { useState } from "react";
import { chooseUnitSystem, useUnitSystem, type UnitSystem } from "./units";

const OPTIONS: readonly { value: UnitSystem; label: string; detail: string }[] = [
  { value: "metric", label: "Metric", detail: "Metres, square metres and cubic metres." },
  { value: "imperial", label: "Imperial", detail: "Feet and inches, square feet and cubic yards." },
];

/**
 * U-11: one choice, metric by default. It changes what lengths, areas and volumes are shown in and how a typed figure is read; saved
 * figures stay metric, so nothing already saved changes meaning. Kept on this device until there are accounts.
 */
export function UnitChoice() {
  const units = useUnitSystem();
  const [saved, setSaved] = useState(true);
  return (
    <fieldset className="unit-choice">
      <legend>Units</legend>
      {OPTIONS.map((option) => (
        <label key={option.value}>
          <input type="radio" name="unit-system" value={option.value} checked={units === option.value} onChange={() => setSaved(chooseUnitSystem(option.value))} />
          <span><strong>{option.label}</strong> {option.detail}</span>
        </label>
      ))}
      <p>Saved figures and exports stay metric. This changes what you see and how a typed figure is read. {saved ? "Kept on this device." : "This browser could not keep the choice, so it holds for this visit only."}</p>
    </fieldset>
  );
}
