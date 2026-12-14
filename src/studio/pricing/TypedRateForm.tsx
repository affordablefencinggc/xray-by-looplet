import { useEffect, useId, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { guardNumericInput, guardOptionalNumericInput } from "../numericInputGuard.ts";
import { typedRateProblem, type TypedRateInput, type TypedTaxBasis } from "./typedRate.ts";
import { readTypedRateDraft, writeTypedRateDraft, type TypedRateDraft } from "./typedRateDraft.ts";
import { linkFor, type TakeoffQuantityOffer } from "./takeoffQuantities.ts";
import { offerQuantity, shownQuantity, typedRateToMetric, type TypedRateConversion } from "./typedRateUnits.ts";
import { useUnitSystem } from "../units.ts";
import { PRICE_CONDITION_FIELDS } from "./priceBooks.ts";
import { typedConditionLabels, TYPED_CONDITION_LIMIT } from "../procurement/typedRateConditions.ts";
import "../procurement/typedRateConditions.css";

const UNITS = ["m", "m2", "m3", "each", "hour", "kg", "tonne", "lot"];
/** U-11: with imperial chosen the list offers ft, sq ft and cu yd first; the line is still saved per m, m2 or m3. */
const IMPERIAL_UNITS = ["ft", "sq ft", "cu yd", "each", "hour", "kg", "tonne", "lot"];
/**
 * Walk 37 B1. A builder holding only a plan has no supplier sheet, so this takes what the line is, how much, the unit and their own rate.
 * The line is saved as a rate typed by the person (see typedRate.ts) and is marked that way on the worksheet and the quote.
 * The unit and the tax choice stay for the next line; what it is, the quantity and the rate are cleared.
 */
export function TypedRateForm({ jobId, disabled, currency = "AUD", initial, offers = [], onAdd }: {
  jobId: string; disabled: boolean; currency?: string; initial?: Partial<Pick<TypedRateInput, "description" | "quantity" | "unit">>;
  /** Takeoff items with a counted quantity: choosing one fills in what it is, the quantity and the unit, and the line remembers it. */
  offers?: TakeoffQuantityOffer[];
  /** Resolves to null when the line was added, or to the sentence that says why not (shown beside the button). */
  onAdd: (input: TypedRateInput) => Promise<string | null>;
}) {
  const id = useId();
  const [draft, setDraft] = useState<TypedRateDraft>(() => readTypedRateDraft(localStorage, jobId, initial));
  const { description, quantity, unit, rate, taxBasis, taxPercent, conditions } = draft;
  const [problem, setProblem] = useState(""), [working, setWorking] = useState(false), [fromItem, setFromItem] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ quantity?: string; rate?: string; taxPercent?: string }>({});
  const lastValid = useRef({
    quantity: guardNumericInput(draft.quantity, { mode: "positive" }).ok ? draft.quantity : "",
    rate: guardNumericInput(draft.rate, { mode: "positive" }).ok ? draft.rate : "",
    taxPercent: guardOptionalNumericInput(draft.taxPercent, { mode: "nonnegative", max: 100 }).ok ? draft.taxPercent : "",
  });
  const change = (patch: Partial<TypedRateDraft>) => setDraft(current => { const next = { ...current, ...patch }; writeTypedRateDraft(localStorage, jobId, next); return next; });
  // A refusal belongs to what was typed when it was shown; typing again clears it.
  useEffect(() => { setProblem(""); }, [description, quantity, unit, rate, taxBasis, taxPercent, conditions]);
  const units = useUnitSystem();
  const validateQtyBlur = (raw: string) => {
    if (!raw.trim()) return;
    if (units === "imperial" && /['"]/.test(raw)) {
      const check = typedRateToMetric({ description: description || "Item", quantity: raw, unit: unit || "ft", rate: rate || "1", taxBasis, taxPercent, currency, conditions });
      if (!check.ok) {
        setFieldErrors(prev => ({ ...prev, quantity: check.reason }));
        change({ quantity: lastValid.current.quantity });
        return;
      }
      setFieldErrors(prev => ({ ...prev, quantity: undefined }));
      lastValid.current.quantity = raw;
      return;
    }
    const res = guardNumericInput(raw, { mode: "positive", label: "Quantity" });
    if (!res.ok) {
      setFieldErrors(prev => ({ ...prev, quantity: res.error }));
      change({ quantity: lastValid.current.quantity });
      return;
    }
    setFieldErrors(prev => ({ ...prev, quantity: undefined }));
    lastValid.current.quantity = raw;
  };
  const validateRateBlur = (raw: string) => {
    if (!raw.trim()) return;
    const cleaned = raw.trim().replace(/^\$\s*/, "");
    const res = guardNumericInput(cleaned, { mode: "positive", label: "Rate" });
    if (!res.ok) {
      setFieldErrors(prev => ({ ...prev, rate: res.error }));
      change({ rate: lastValid.current.rate });
      return;
    }
    setFieldErrors(prev => ({ ...prev, rate: undefined }));
    lastValid.current.rate = raw;
  };
  const validateTaxPctBlur = (raw: string) => {
    const res = guardOptionalNumericInput(raw, { mode: "nonnegative", max: 100, label: "Tax percent", unit: "%" });
    if (!res.ok) {
      setFieldErrors(prev => ({ ...prev, taxPercent: res.error }));
      change({ taxPercent: lastValid.current.taxPercent });
      return;
    }
    setFieldErrors(prev => ({ ...prev, taxPercent: undefined }));
    lastValid.current.taxPercent = raw;
  };
  // U-11: a line typed per ft, sq ft or cu yd is converted to the metric line that is saved; the takeoff link compares the metric quantity.
  const prepared = (): TypedRateConversion => {
    const converted = typedRateToMetric({ description, quantity, unit, rate, taxBasis, taxPercent, currency, conditions });
    return converted.ok ? { ok: true, input: { ...converted.input, takeoff: linkFor(offers.find(o => o.itemId === fromItem), converted.input.quantity) } } : converted;
  };
  return <form className="price-review price-typed" aria-label="Price a line with your own rate" data-typed-rate noValidate onSubmit={async event => {
    event.preventDefault();
    if (disabled || working) return;
    const ready = prepared();
    if (!ready.ok) { setProblem(ready.reason); return; }
    const found = typedRateProblem(ready.input);
    if (found) { setProblem(found); return; }
    setProblem(""); setWorking(true);
    try {
      const refused = await onAdd(ready.input);
      if (refused === null) {
        lastValid.current.quantity = "";
        lastValid.current.rate = "";
        setFieldErrors({});
        change({ description: "", quantity: "", rate: "", conditions: undefined });
        setFromItem("");
      } else setProblem(refused);
    } finally { setWorking(false); }
  }}>
    <p className="price-help">No supplier price sheet? Type what it is, how much there is and your rate for one unit. The line is saved as your own rate, and it says so on the worksheet and on the quote.</p>
    <div className="price-fields">
      {offers.length > 0 && <label className="price-wide" htmlFor={`${id}-from`}>Start from the takeoff<select id={`${id}-from`} aria-label="Start from the takeoff" value={fromItem} onChange={event => {
        const picked = offers.find(o => o.itemId === event.target.value); setFromItem(event.target.value);
        if (picked) {
          const offered = offerQuantity(picked.quantity, picked.unit, units);
          lastValid.current.quantity = offered.quantity;
          setFieldErrors(prev => ({ ...prev, quantity: undefined }));
          change({ description: picked.label, ...offered });
        }
      }}><option value="">Type it myself</option>{offers.map(o => <option key={o.itemId} value={o.itemId}>{o.label}: {shownQuantity(o.quantity, o.unit, units)}</option>)}</select></label>}
      <label className="price-wide" htmlFor={`${id}-what`}>What is it<input id={`${id}-what`} value={description} placeholder="For example: Walls" onChange={event => change({ description: event.target.value })} /></label>
      <label htmlFor={`${id}-qty`}>Quantity<input id={`${id}-qty`} inputMode="decimal" value={quantity} placeholder={units === "imperial" ? "For example: 72.6 or 72' 7\"" : "For example: 22.13"} aria-invalid={fieldErrors.quantity ? true : undefined} aria-describedby={fieldErrors.quantity ? `${id}-qty-err` : undefined} onChange={event => { const raw = event.target.value; setFieldErrors(prev => ({ ...prev, quantity: undefined })); if (guardNumericInput(raw, { mode: "positive" }).ok) lastValid.current.quantity = raw; change({ quantity: raw }); }} onBlur={event => validateQtyBlur(event.currentTarget.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />{fieldErrors.quantity && <span id={`${id}-qty-err`} role="alert" className="price-warning">{fieldErrors.quantity}</span>}</label>
      <label htmlFor={`${id}-unit`}>Unit<input id={`${id}-unit`} list={`${id}-units`} value={unit} placeholder={units === "imperial" ? "For example: ft" : "For example: m"} onChange={event => change({ unit: event.target.value })} /><datalist id={`${id}-units`}>{(units === "imperial" ? IMPERIAL_UNITS : UNITS).map(name => <option key={name} value={name} />)}</datalist></label>
      <label htmlFor={`${id}-rate`}>Your rate for one unit ({currency})<input id={`${id}-rate`} inputMode="decimal" value={rate} placeholder="For example: 85.00" aria-invalid={fieldErrors.rate ? true : undefined} aria-describedby={fieldErrors.rate ? `${id}-rate-err` : undefined} onChange={event => { const raw = event.target.value; setFieldErrors(prev => ({ ...prev, rate: undefined })); if (guardNumericInput(raw.trim().replace(/^\$\s*/, ""), { mode: "positive" }).ok) lastValid.current.rate = raw; change({ rate: raw }); }} onBlur={event => validateRateBlur(event.currentTarget.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />{fieldErrors.rate && <span id={`${id}-rate-err`} role="alert" className="price-warning">{fieldErrors.rate}</span>}</label>
      <label htmlFor={`${id}-tax`}>Is tax in that rate?<select id={`${id}-tax`} value={taxBasis} onChange={event => change({ taxBasis: event.target.value as TypedTaxBasis })}>
        <option value="unspecified">Not sure</option><option value="exclusive">No, tax is extra</option><option value="inclusive">Yes, tax is included</option></select></label>
      {taxBasis !== "unspecified" && <label htmlFor={`${id}-pct`}>Tax percent (optional)<input id={`${id}-pct`} inputMode="decimal" value={taxPercent} placeholder="For example: 10" aria-invalid={fieldErrors.taxPercent ? true : undefined} aria-describedby={fieldErrors.taxPercent ? `${id}-pct-err` : undefined} onChange={event => { const raw = event.target.value; setFieldErrors(prev => ({ ...prev, taxPercent: undefined })); if (guardOptionalNumericInput(raw, { mode: "nonnegative", max: 100 }).ok) lastValid.current.taxPercent = raw; change({ taxPercent: raw }); }} onBlur={event => validateTaxPctBlur(event.currentTarget.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />{fieldErrors.taxPercent && <span id={`${id}-pct-err`} role="alert" className="price-warning">{fieldErrors.taxPercent}</span>}</label>}
    </div>
    <details><summary>Pack, stock and delivery (optional)</summary>
      <p className="price-help">Enter the supplier terms you have. Leave a field blank if the supplier has not stated it.</p>
      <div className="price-fields">{PRICE_CONDITION_FIELDS.map(field =>
        <label className="price-wide" key={field} htmlFor={`${id}-${field}`}>{typedConditionLabels[field]}
          <textarea id={`${id}-${field}`} data-typed-rate-condition={field} rows={2} maxLength={TYPED_CONDITION_LIMIT} disabled={disabled || working}
            value={conditions?.[field] ?? ""} onChange={event => change({ conditions: { ...conditions, [field]: event.target.value } })} />
        </label>)}</div>
    </details>
    {units === "imperial" && <p className="price-help" data-typed-rate-units>A line typed per ft, sq ft or cu yd is saved per m, m2 or m3, converted exactly; the amount is the same.</p>}
    {problem && <p role="alert" className="price-warning" data-typed-rate-problem>{problem}</p>}
    <div className="price-actions"><button type="submit" className="pill primary" disabled={disabled || working}><Plus size={16} />Add priced line</button></div>
  </form>;
}
