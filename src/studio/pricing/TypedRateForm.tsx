import { useEffect, useId, useState } from "react";
import { Plus } from "lucide-react";
import { typedRateProblem, type TypedRateInput, type TypedTaxBasis } from "./typedRate.ts";

const UNITS = ["m", "m2", "m3", "each", "hour", "kg", "tonne", "lot"];

/**
 * Walk 37 B1. A builder holding only a plan has no supplier sheet, so this takes what the line is, how much, the unit and their own rate.
 * The line is saved as a rate typed by the person (see typedRate.ts) and is marked that way on the worksheet and the quote.
 */
export function TypedRateForm({ disabled, currency = "AUD", initial, onAdd }: {
  disabled: boolean; currency?: string; initial?: Partial<Pick<TypedRateInput, "description" | "quantity" | "unit">>;
  onAdd: (input: TypedRateInput) => Promise<boolean>;
}) {
  const id = useId();
  const [description, setDescription] = useState(initial?.description ?? ""), [quantity, setQuantity] = useState(initial?.quantity ?? ""), [unit, setUnit] = useState(initial?.unit ?? "");
  const [rate, setRate] = useState(""), [taxBasis, setTaxBasis] = useState<TypedTaxBasis>("unspecified"), [taxPercent, setTaxPercent] = useState("");
  const [problem, setProblem] = useState(""), [working, setWorking] = useState(false);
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
      if (await onAdd(input())) { setDescription(""); setQuantity(""); setRate(""); }
    } finally { setWorking(false); }
  }}>
    <p className="price-help">No supplier price sheet? Type what it is, how much there is and your rate for one unit. The line is saved as a rate you typed, and it says so on the worksheet and on the quote.</p>
    <div className="price-fields">
      <label className="price-wide" htmlFor={`${id}-what`}>What is it<input id={`${id}-what`} value={description} placeholder="For example: Walls" maxLength={300} onChange={event => setDescription(event.target.value)} /></label>
      <label htmlFor={`${id}-qty`}>Quantity<input id={`${id}-qty`} inputMode="decimal" value={quantity} placeholder="For example: 22.13" onChange={event => setQuantity(event.target.value)} /></label>
      <label htmlFor={`${id}-unit`}>Unit<input id={`${id}-unit`} list={`${id}-units`} value={unit} placeholder="For example: m" maxLength={40} onChange={event => setUnit(event.target.value)} /><datalist id={`${id}-units`}>{UNITS.map(name => <option key={name} value={name} />)}</datalist></label>
      <label htmlFor={`${id}-rate`}>Your rate for one unit ({currency})<input id={`${id}-rate`} inputMode="decimal" value={rate} placeholder="For example: 85.00" onChange={event => setRate(event.target.value)} /></label>
      <label htmlFor={`${id}-tax`}>Tax on that rate<select id={`${id}-tax`} value={taxBasis} onChange={event => setTaxBasis(event.target.value as TypedTaxBasis)}>
        <option value="unspecified">Not stated</option><option value="exclusive">Tax not included</option><option value="inclusive">Tax included</option></select></label>
      {taxBasis !== "unspecified" && <label htmlFor={`${id}-pct`}>Tax percent (optional)<input id={`${id}-pct`} inputMode="decimal" value={taxPercent} placeholder="For example: 10" onChange={event => setTaxPercent(event.target.value)} /></label>}
    </div>
    {problem && <p role="alert" className="price-warning" data-typed-rate-problem>{problem}</p>}
    <div className="price-actions"><button type="submit" className="pill primary" disabled={disabled || working}><Plus size={16} />Add priced line</button></div>
  </form>;
}
