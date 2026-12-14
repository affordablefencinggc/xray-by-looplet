import { useRef, useState } from "react";
import { addPreliminary, EMPTY_PRELIMINARY_FORM, preliminaryAmounts, preliminaryFormComplete, removePreliminary, type PreliminaryFormState, type PreliminaryKind } from "./preliminaries.ts";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";
import { checkMoney, checkPercent, checkWeeks } from "../formChecks.ts";
import { FormProblems } from "../FormProblems.tsx";
import { guardNumericInput, type NumericGuardOptions } from "../numericInputGuard.ts";

const money = (minor: bigint) => { const digits = minor.toString().padStart(3, "0"); return `${digits.slice(0, -2)}.${digits.slice(-2)}`; };
const kindText: Record<PreliminaryKind, string> = { fixed: "Fixed", "time-related": "Time-related", "percent-of-measured": "Percentage of measured cost" };

/** E-15: preliminaries and site allowances, built up separately from measured rates. Every figure is typed; none is defaulted. */
export function PreliminariesSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const items = library.preliminaries ?? [], amounts = preliminaryAmounts(library);
  const [label, setLabel] = useState(""), [kind, setKind] = useState<PreliminaryKind>("fixed"), [currency, setCurrency] = useState("");
  const [taxBasis, setTaxBasis] = useState<PreliminaryFormState["taxBasis"]>(EMPTY_PRELIMINARY_FORM.taxBasis), [taxPercent, setTaxPercent] = useState("");
  const [amount, setAmount] = useState(""), [weeklyRate, setWeeklyRate] = useState(""), [weeks, setWeeks] = useState(""), [percent, setPercent] = useState(""), [source, setSource] = useState("");
  const [declared, setDeclared] = useState(false), [error, setError] = useState("");
  // What the last press of Add refused, by field. Typing again clears it: a refusal belongs to what was typed when it was shown.
  const [refused, setRefused] = useState<{ field: "tax" | "amount" | "weeklyRate" | "weeks" | "percent"; message: string }[]>([]);
  const lastValid = useRef<Record<"tax" | "amount" | "weeklyRate" | "weeks" | "percent", string>>({ tax: "", amount: "", weeklyRate: "", weeks: "", percent: "" });
  const clearErrors = () => { if (refused.length) setRefused([]); if (error) setError(""); };
  const invalid = (field: string) => refused.some(r => r.field === field) || undefined;
  const guardBlur = (
    fieldName: "tax" | "amount" | "weeklyRate" | "weeks" | "percent",
    raw: string,
    options: NumericGuardOptions,
    setter: (v: string) => void,
  ) => {
    if (!raw.trim()) {
      lastValid.current[fieldName] = "";
      return;
    }
    const res = guardNumericInput(raw, options);
    if (!res.ok) {
      setRefused(prev => [...prev.filter(r => r.field !== fieldName), { field: fieldName, message: res.error }]);
      setter(lastValid.current[fieldName]);
      return;
    }
    lastValid.current[fieldName] = raw;
    setRefused(prev => prev.filter(r => r.field !== fieldName));
  };
  const run = (next: () => PriceBookLibrary, message: string, after?: () => void) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); after?.(); } }); } catch (e) { setError(priceBookError(e)); }
  };
  const complete = preliminaryFormComplete({ label, kind, currency, taxBasis, taxPercent, amount, weeklyRate, weeks, percent, source, declared });
  const problemsNow = () => [
    taxBasis === "exclusive" ? { field: "tax" as const, message: checkPercent("Tax %", taxPercent) } : null,
    ...(kind === "fixed" ? [{ field: "amount" as const, message: checkMoney("Amount", amount) }]
      : kind === "time-related" ? [{ field: "weeklyRate" as const, message: checkMoney("Weekly rate", weeklyRate) }, { field: "weeks" as const, message: checkWeeks("Weeks", weeks) }]
      : [{ field: "percent" as const, message: checkPercent("Percent of measured cost", percent) }]),
  ].flatMap(p => p && p.message ? [{ field: p.field, message: p.message }] : []);
  const add = () => { const found = problemsNow(); if (found.length) { setRefused(found); return; } addNow(); };
  const figures = () => kind === "fixed" ? { amount: amount.trim() } : kind === "time-related" ? { weeklyRate: weeklyRate.trim(), weeks: weeks.trim() } : { percent: percent.trim() };
  const addNow = () => run(() => addPreliminary(library, { label, kind, currency, taxBasis: taxBasis as "exclusive" | "inclusive", taxPercent: taxBasis === "exclusive" ? Number(taxPercent) : null,
    ...figures(), source, notInMeasuredRates: declared as true }),
    `Preliminary ${label} added.`, () => { setLabel(""); setAmount(""); setWeeklyRate(""); setWeeks(""); setPercent(""); setSource(""); setDeclared(false); setTaxBasis(EMPTY_PRELIMINARY_FORM.taxBasis); setTaxPercent(""); lastValid.current = { tax: "", amount: "", weeklyRate: "", weeks: "", percent: "" }; });
  const field = (name: "amount" | "weeklyRate" | "weeks" | "percent") => ({ "aria-invalid": invalid(name), "aria-describedby": invalid(name) ? "preliminary-problems" : undefined, inputMode: "decimal" as const });
  return <div className="price-review" aria-label="Preliminaries and site allowances">
    <h3>Preliminaries and site allowances</h3>
    <p className="price-help">Site establishment, scaffolding, craneage, supervision and waste, built up apart from the measured rates. You type every figure; none is assumed. A time-related item is a weekly rate times weeks, and a percentage item is a percentage of the measured lines in its own currency and tax group after escalation; both round up to the cent. They enter the estimate after escalation and conversion and before discount, contingency, margin and tax, so those apply once to measured lines plus preliminaries. Confirm each is not already inside a measured rate: an item named like a measured line is refused.</p>
    {items.map(p => <article key={p.id} className="price-book-card" data-preliminary={p.label}>
      <h3>{p.label}: {p.currency} {money(amounts.get(p.id)?.minor ?? 0n)}</h3>
      <p className="price-help">{kindText[p.kind]}{p.kind === "fixed" ? "" : `: ${amounts.get(p.id)?.basis}`} | {p.taxBasis === "exclusive" ? `tax excluded (${p.taxPercent}%)` : "tax included"} | source: {p.source}</p>
      <div className="price-actions"><button className="pill" disabled={disabled} aria-label={`Remove ${p.label}`} onClick={() => run(() => removePreliminary(library, p.id), `Preliminary ${p.label} removed.`)}>Remove</button></div>
    </article>)}
    {!items.length && <p className="price-help">No preliminaries entered. The estimate is measured lines only.</p>}
    <h3>Add a preliminary</h3>
    <div className="price-actions">
      <label>Item<input aria-label="Preliminary label" value={label} maxLength={200} onChange={e => { clearErrors(); setLabel(e.target.value); }} /></label>
      <label>Kind<select aria-label="Preliminary kind" value={kind} onChange={e => { clearErrors(); setKind(e.target.value as PreliminaryKind); }}><option value="fixed">Fixed amount</option><option value="time-related">Time-related (weekly rate x weeks)</option><option value="percent-of-measured">Percentage of measured cost</option></select></label>
      <label>Currency<input aria-label="Preliminary currency" value={currency} maxLength={3} onChange={e => { clearErrors(); setCurrency(e.target.value.toUpperCase()); }} /></label>
      <label>Tax<select aria-label="Preliminary tax basis" value={taxBasis} onChange={e => { clearErrors(); setTaxBasis(e.target.value as PreliminaryFormState["taxBasis"]); }}><option value="" disabled>Choose tax basis</option><option value="exclusive">Tax excluded</option><option value="inclusive">Tax included</option></select></label>
      {taxBasis === "exclusive" && <label>Tax %<input aria-label="Preliminary tax percent" inputMode="decimal" value={taxPercent} aria-invalid={invalid("tax")} aria-describedby={invalid("tax") ? "preliminary-problems" : undefined} onChange={e => { clearErrors(); const v = e.target.value; if (guardNumericInput(v, { mode: "nonnegative", max: 100 }).ok) lastValid.current.tax = v; setTaxPercent(v); }} onBlur={e => guardBlur("tax", e.currentTarget.value, { mode: "nonnegative", max: 100, label: "Tax %", unit: "%" }, setTaxPercent)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} /></label>}
      {kind === "fixed" && <label>Amount<input aria-label="Preliminary amount" {...field("amount")} value={amount} onChange={e => { clearErrors(); const v = e.target.value; if (guardNumericInput(v, { mode: "positive" }).ok) lastValid.current.amount = v; setAmount(v); }} onBlur={e => guardBlur("amount", e.currentTarget.value, { mode: "positive", label: "Amount" }, setAmount)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} /></label>}
      {kind === "time-related" && <><label>Weekly rate<input aria-label="Preliminary weekly rate" {...field("weeklyRate")} value={weeklyRate} onChange={e => { clearErrors(); const v = e.target.value; if (guardNumericInput(v, { mode: "positive" }).ok) lastValid.current.weeklyRate = v; setWeeklyRate(v); }} onBlur={e => guardBlur("weeklyRate", e.currentTarget.value, { mode: "positive", label: "Weekly rate" }, setWeeklyRate)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} /></label>
        <label>Weeks<input aria-label="Preliminary weeks" {...field("weeks")} value={weeks} onChange={e => { clearErrors(); const v = e.target.value; if (guardNumericInput(v, { mode: "positive", max: 999 }).ok) lastValid.current.weeks = v; setWeeks(v); }} onBlur={e => guardBlur("weeks", e.currentTarget.value, { mode: "positive", max: 999, label: "Weeks" }, setWeeks)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} /></label></>}
      {kind === "percent-of-measured" && <label>Percent of measured cost<input aria-label="Preliminary percent of measured cost" {...field("percent")} value={percent} onChange={e => { clearErrors(); const v = e.target.value; if (guardNumericInput(v, { mode: "positive", max: 100 }).ok) lastValid.current.percent = v; setPercent(v); }} onBlur={e => guardBlur("percent", e.currentTarget.value, { mode: "positive", max: 100, label: "Percent of measured cost", unit: "%" }, setPercent)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} /></label>}
      <label>Source<input aria-label="Preliminary source" value={source} onChange={e => { clearErrors(); setSource(e.target.value); }} /></label>
    </div>
    <label className="price-help price-keep"><input type="checkbox" aria-label="Not already in measured rates" checked={declared} onChange={e => { clearErrors(); setDeclared(e.target.checked); }} /> This cost is not already inside a measured rate.</label>
    <div className="price-actions"><button className="pill primary" disabled={disabled || !complete} onClick={add}>Add preliminary</button></div>
    <FormProblems id="preliminary-problems" problems={refused.length ? refused.map(r => r.message) : error ? [error] : []} />
  </div>;
}
