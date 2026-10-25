import { useEffect, useId, useState } from "react";
import { Plus } from "lucide-react";
import { typedRateProblem, type TypedRateInput, type TypedTaxBasis } from "./typedRate.ts";

const UNITS = ["m", "m2", "m3", "each", "hour", "kg", "tonne", "lot"];
const draftKey = (jobId: string) => `xray:typed-rate-draft:v1:${encodeURIComponent(jobId)}`;
type Draft = { description: string; quantity: string; unit: string; rate: string; taxBasis: TypedTaxBasis; taxPercent: string };
const emptyDraft: Draft = { description: "", quantity: "", unit: "", rate: "", taxBasis: "unspecified", taxPercent: "" };
/** A half-typed line is kept with the project on this device, so a reload or a closed tab does not lose it. Storage can be missing or full; the form then simply starts empty. */
function readDraft(jobId: string, initial?: Partial<Draft>): Draft {
  try {
    const raw = localStorage.getItem(draftKey(jobId));
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Draft>;
      const text = (v: unknown) => typeof v === "string" ? v.slice(0, 400) : "";
      const basis = saved.taxBasis === "exclusive" || saved.taxBasis === "inclusive" ? saved.taxBasis : "unspecified";
      return { description: text(saved.description), quantity: text(saved.quantity), unit: text(saved.unit), rate: text(saved.rate), taxBasis: basis, taxPercent: text(saved.taxPercent) };
    }
  } catch { /* an unreadable draft is ignored */ }
  return { ...emptyDraft, ...initial };
}
function writeDraft(jobId: string, draft: Draft) {
  try {
    if (!draft.description && !draft.quantity && !draft.rate && !draft.unit && draft.taxBasis === "unspecified" && !draft.taxPercent) localStorage.removeItem(draftKey(jobId));
    else localStorage.setItem(draftKey(jobId), JSON.stringify(draft));
  } catch { /* storage unavailable: the draft is not kept */ }
}

/**
 * Walk 37 B1. A builder holding only a plan has no supplier sheet, so this takes what the line is, how much, the unit and their own rate.
 * The line is saved as a rate typed by the person (see typedRate.ts) and is marked that way on the worksheet and the quote.
 * The unit and the tax choice stay for the next line; what it is, the quantity and the rate are cleared.
 */
export function TypedRateForm({ jobId, disabled, currency = "AUD", initial, onAdd }: {
  jobId: string; disabled: boolean; currency?: string; initial?: Partial<Pick<TypedRateInput, "description" | "quantity" | "unit">>;
  onAdd: (input: TypedRateInput) => Promise<boolean>;
}) {
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => readDraft(jobId, initial));
  const { description, quantity, unit, rate, taxBasis, taxPercent } = draft;
  const [problem, setProblem] = useState(""), [working, setWorking] = useState(false);
  const change = (patch: Partial<Draft>) => setDraft(current => { const next = { ...current, ...patch }; writeDraft(jobId, next); return next; });
  // A refusal belongs to what was typed when it was shown; typing again clears it.
  useEffect(() => { setProblem(""); }, [description, quantity, unit, rate, taxBasis, taxPercent]);
  const input = (): TypedRateInput => ({ description, quantity, unit, rate, taxBasis, taxPercent, currency });
  return <form className="price-review price-typed" aria-label="Price a line with your own rate" data-typed-rate noValidate onSubmit={async event => {
    event.preventDefault();
    if (disabled || working) return;
    const found = typedRateProblem(input());
    if (found) { setProblem(found); return; }
    setProblem(""); setWorking(true);
    try {
      if (await onAdd(input())) change({ description: "", quantity: "", rate: "" });
    } finally { setWorking(false); }
  }}>
    <p className="price-help">No supplier price sheet? Type what it is, how much there is and your rate for one unit. The line is saved as your own rate, and it says so on the worksheet and on the quote.</p>
    <div className="price-fields">
      <label className="price-wide" htmlFor={`${id}-what`}>What is it<input id={`${id}-what`} value={description} placeholder="For example: Walls" onChange={event => change({ description: event.target.value })} /></label>
      <label htmlFor={`${id}-qty`}>Quantity<input id={`${id}-qty`} inputMode="decimal" value={quantity} placeholder="For example: 22.13" onChange={event => change({ quantity: event.target.value })} /></label>
      <label htmlFor={`${id}-unit`}>Unit<input id={`${id}-unit`} list={`${id}-units`} value={unit} placeholder="For example: m" onChange={event => change({ unit: event.target.value })} /><datalist id={`${id}-units`}>{UNITS.map(name => <option key={name} value={name} />)}</datalist></label>
      <label htmlFor={`${id}-rate`}>Your rate for one unit ({currency})<input id={`${id}-rate`} inputMode="decimal" value={rate} placeholder="For example: 85.00" onChange={event => change({ rate: event.target.value })} /></label>
      <label htmlFor={`${id}-tax`}>Is tax in that rate?<select id={`${id}-tax`} value={taxBasis} onChange={event => change({ taxBasis: event.target.value as TypedTaxBasis })}>
        <option value="unspecified">Not sure</option><option value="exclusive">No, tax is extra</option><option value="inclusive">Yes, tax is included</option></select></label>
      {taxBasis !== "unspecified" && <label htmlFor={`${id}-pct`}>Tax percent (optional)<input id={`${id}-pct`} inputMode="decimal" value={taxPercent} placeholder="For example: 10" onChange={event => change({ taxPercent: event.target.value })} /></label>}
    </div>
    {problem && <p role="alert" className="price-warning" data-typed-rate-problem>{problem}</p>}
    <div className="price-actions"><button type="submit" className="pill primary" disabled={disabled || working}><Plus size={16} />Add priced line</button></div>
  </form>;
}
