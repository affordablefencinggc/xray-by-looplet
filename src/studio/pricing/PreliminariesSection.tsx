import { useEffect, useState } from "react";
import { addPreliminary, EMPTY_PRELIMINARY_FORM, preliminaryFormComplete, preliminaryMinor, removePreliminary, type PreliminaryFormState } from "./preliminaries.ts";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";
import { checkMoney, checkPercent, checkWeeks } from "../formChecks.ts";
import { FormProblems } from "../FormProblems.tsx";

const money = (minor: bigint) => { const digits = minor.toString().padStart(3, "0"); return `${digits.slice(0, -2)}.${digits.slice(-2)}`; };

/** E-15: preliminaries and site allowances, built up separately from measured rates. Every figure is typed; none is defaulted. */
export function PreliminariesSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const items = library.preliminaries ?? [];
  const [label, setLabel] = useState(""), [kind, setKind] = useState<"fixed" | "time-related">("fixed"), [currency, setCurrency] = useState("");
  const [taxBasis, setTaxBasis] = useState<PreliminaryFormState["taxBasis"]>(EMPTY_PRELIMINARY_FORM.taxBasis), [taxPercent, setTaxPercent] = useState("");
  const [amount, setAmount] = useState(""), [weeklyRate, setWeeklyRate] = useState(""), [weeks, setWeeks] = useState(""), [source, setSource] = useState("");
  const [declared, setDeclared] = useState(false), [error, setError] = useState("");
  // What the last press of Add refused, by field. Typing again clears it: a refusal belongs to what was typed when it was shown.
  const [refused, setRefused] = useState<{ field: "tax" | "amount" | "weeklyRate" | "weeks"; message: string }[]>([]);
  useEffect(() => { setRefused([]); setError(""); }, [label, kind, currency, taxBasis, taxPercent, amount, weeklyRate, weeks, source, declared]);
  const invalid = (field: string) => refused.some(r => r.field === field) || undefined;
  const run = (next: () => PriceBookLibrary, message: string, after?: () => void) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); after?.(); } }); } catch (e) { setError(priceBookError(e)); }
  };
  const complete = preliminaryFormComplete({ label, kind, currency, taxBasis, taxPercent, amount, weeklyRate, weeks, source, declared });
  const problemsNow = () => [
    taxBasis === "exclusive" ? { field: "tax" as const, message: checkPercent("Tax %", taxPercent) } : null,
    ...(kind === "fixed" ? [{ field: "amount" as const, message: checkMoney("Amount", amount) }]
      : [{ field: "weeklyRate" as const, message: checkMoney("Weekly rate", weeklyRate) }, { field: "weeks" as const, message: checkWeeks("Weeks", weeks) }]),
  ].flatMap(p => p && p.message ? [{ field: p.field, message: p.message }] : []);
  const add = () => { const found = problemsNow(); if (found.length) { setRefused(found); return; } addNow(); };
  const addNow = () => run(() => addPreliminary(library, { label, kind, currency, taxBasis: taxBasis as "exclusive" | "inclusive", taxPercent: taxBasis === "exclusive" ? Number(taxPercent) : null,
    ...(kind === "fixed" ? { amount: amount.trim() } : { weeklyRate: weeklyRate.trim(), weeks: weeks.trim() }), source, notInMeasuredRates: declared as true }),
    `Preliminary ${label} added.`, () => { setLabel(""); setAmount(""); setWeeklyRate(""); setWeeks(""); setSource(""); setDeclared(false); setTaxBasis(EMPTY_PRELIMINARY_FORM.taxBasis); setTaxPercent(""); });
  return <div className="price-review" aria-label="Preliminaries and site allowances">
    <h3>Preliminaries and site allowances</h3>
    <p className="price-help">Site establishment, scaffolding, craneage, supervision and waste, built up apart from the measured rates. You type every figure; none is assumed. A time-related item is a weekly rate times weeks (rounded up to the cent). They enter the estimate after escalation and conversion and before discount, contingency, margin and tax, so those apply once to measured lines plus preliminaries. Confirm each is not already inside a measured rate: an item named like a measured line is refused.</p>
    {items.map(p => <article key={p.id} className="price-book-card" data-preliminary={p.label}>
      <h3>{p.label}: {p.currency} {money(preliminaryMinor(p))}</h3>
      <p className="price-help">{p.kind === "fixed" ? "Fixed" : `Time-related: ${p.weeklyRate} per week x ${p.weeks} weeks`} | {p.taxBasis === "exclusive" ? `tax excluded (${p.taxPercent}%)` : "tax included"} | source: {p.source}</p>
      <div className="price-actions"><button className="pill" disabled={disabled} aria-label={`Remove ${p.label}`} onClick={() => run(() => removePreliminary(library, p.id), `Preliminary ${p.label} removed.`)}>Remove</button></div>
    </article>)}
    {!items.length && <p className="price-help">No preliminaries entered. The estimate is measured lines only.</p>}
    <h3>Add a preliminary</h3>
    <div className="price-actions">
      <label>Item<input aria-label="Preliminary label" value={label} maxLength={200} onChange={e => setLabel(e.target.value)} /></label>
      <label>Kind<select aria-label="Preliminary kind" value={kind} onChange={e => setKind(e.target.value as "fixed" | "time-related")}><option value="fixed">Fixed amount</option><option value="time-related">Time-related (weekly rate x weeks)</option></select></label>
      <label>Currency<input aria-label="Preliminary currency" value={currency} maxLength={3} onChange={e => setCurrency(e.target.value.toUpperCase())} /></label>
      <label>Tax<select aria-label="Preliminary tax basis" value={taxBasis} onChange={e => setTaxBasis(e.target.value as PreliminaryFormState["taxBasis"])}><option value="" disabled>Choose tax basis</option><option value="exclusive">Tax excluded</option><option value="inclusive">Tax included</option></select></label>
      {taxBasis === "exclusive" && <label>Tax %<input aria-label="Preliminary tax percent" inputMode="decimal" value={taxPercent} aria-invalid={invalid("tax")} aria-describedby={invalid("tax") ? "preliminary-problems" : undefined} onChange={e => setTaxPercent(e.target.value)} /></label>}
      {kind === "fixed" ? <label>Amount<input aria-label="Preliminary amount" inputMode="decimal" value={amount} aria-invalid={invalid("amount")} aria-describedby={invalid("amount") ? "preliminary-problems" : undefined} onChange={e => setAmount(e.target.value)} /></label>
        : <><label>Weekly rate<input aria-label="Preliminary weekly rate" inputMode="decimal" value={weeklyRate} aria-invalid={invalid("weeklyRate")} aria-describedby={invalid("weeklyRate") ? "preliminary-problems" : undefined} onChange={e => setWeeklyRate(e.target.value)} /></label>
          <label>Weeks<input aria-label="Preliminary weeks" inputMode="decimal" value={weeks} aria-invalid={invalid("weeks")} aria-describedby={invalid("weeks") ? "preliminary-problems" : undefined} onChange={e => setWeeks(e.target.value)} /></label></>}
      <label>Source<input aria-label="Preliminary source" value={source} onChange={e => setSource(e.target.value)} /></label>
    </div>
    <label className="price-help"><input type="checkbox" aria-label="Not already in measured rates" checked={declared} onChange={e => setDeclared(e.target.checked)} /> This cost is not already inside a measured rate.</label>
    <div className="price-actions"><button className="pill primary" disabled={disabled || !complete} onClick={add}>Add preliminary</button></div>
    <FormProblems id="preliminary-problems" problems={refused.length ? refused.map(r => r.message) : error ? [error] : []} />
  </div>;
}
