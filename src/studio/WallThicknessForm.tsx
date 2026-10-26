import { useId, useState, type FormEvent } from "react";
import { WALL_THICKNESS_MAX_MM, WALL_THICKNESS_MIN_MM } from "./planTrace.ts";
import { parseWallThickness, wallThicknessHint } from "./wallThickness.ts";

/**
 * Walls drawn as single lines carry no thickness, so the model is only built once the person says how thick they are. `ask` is the first
 * question for a sheet nothing could read; `change` sits under a model already built from single lines, so the figure can be corrected.
 */
export function WallThicknessForm({ mode, suggestedMm, initialMm, onSubmit }: {
  mode: "ask" | "change";
  suggestedMm: number | null;
  initialMm: number | null;
  onSubmit: (thicknessMm: number) => void;
}) {
  const [text, setText] = useState(initialMm !== null ? String(initialMm) : suggestedMm !== null ? String(suggestedMm) : "");
  const [invalid, setInvalid] = useState(false);
  const inputId = useId(), hintId = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = parseWallThickness(text);
    setInvalid(value === null);
    if (value !== null) onSubmit(value);
  };
  return (
    <form className="live-wireframe-notice live-wireframe-thickness" data-testid={mode === "ask" ? "live-trace-thickness-ask" : "live-trace-thickness-change"} onSubmit={submit} noValidate>
      {mode === "ask"
        ? <p id={hintId}><strong>How thick are the walls?</strong> This sheet draws its walls as single lines, which do not say. {wallThicknessHint(suggestedMm)}</p>
        : <p id={hintId}>These walls were built from single lines with the thickness you typed. The drawing does not say how thick they are.</p>}
      <label htmlFor={inputId}>Wall thickness (mm), {WALL_THICKNESS_MIN_MM} to {WALL_THICKNESS_MAX_MM}</label>{" "}
      <input id={inputId} type="text" inputMode="decimal" autoComplete="off" value={text} aria-describedby={hintId} aria-invalid={invalid}
        onChange={(event) => { setText(event.target.value); setInvalid(false); }} />{" "}
      <button type="submit" className="pill primary">{mode === "ask" ? "Build 3D from these lines" : "Rebuild with this thickness"}</button>
      {invalid && <p role="alert" className="live-wireframe-thickness-error">Enter a thickness from {WALL_THICKNESS_MIN_MM} to {WALL_THICKNESS_MAX_MM} mm, as a plain number such as 212.</p>}
    </form>
  );
}
