import { useMemo, useState } from "react";
import { addScenario, compareScenarios, decideScenario, removeScenario, type Scenario } from "./scenarios.ts";
import { priceBookError, resolvePricedLine, type PriceBookLibrary } from "./priceBooks.ts";

type Draft = Scenario["adds"][number];

/** E-11: tender alternates and options. Each runs through the same composed estimate; the base worksheet is never changed. */
export function ScenariosSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const [name, setName] = useState(""), [kind, setKind] = useState<"alternate" | "option">("option"), [reason, setReason] = useState(""), [source, setSource] = useState("");
  const [adds, setAdds] = useState<Draft[]>([]), [omits, setOmits] = useState<string[]>([]), [pick, setPick] = useState(""), [quantity, setQuantity] = useState("");
  const [decidedBy, setDecidedBy] = useState(""), [decisionSource, setDecisionSource] = useState(""), [error, setError] = useState("");
  const rates = useMemo(() => library.books.filter(b => !b.archived).flatMap(b => { const r = b.revisions.at(-1)!; return r.rows.map(row => ({ key: `${b.id}|${r.revision}|${row.sourceLine}`, bookId: b.id, bookRevision: r.revision, sourceLine: row.sourceLine, text: `${b.name} | ${row.description} | ${r.metadata.currency} ${row.rate}` })); }), [library]);
  const comparison = useMemo(() => { try { return compareScenarios(library); } catch { return null; } }, [library]);
  if (!library.worksheet.length) return null;
  const run = (next: () => PriceBookLibrary, message: string, after?: () => void) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); after?.(); } }); } catch (e) { setError(priceBookError(e)); }
  };
  const describe = (add: Draft) => rates.find(r => r.bookId === add.bookId && r.sourceLine === add.sourceLine)?.text ?? `rate ${add.sourceLine}`;
  const lineName = (id: string) => { const line = library.worksheet.find(l => l.id === id); try { return line ? resolvePricedLine(library, line).row.description : "a removed line"; } catch { return "a line"; } };
  const addDraft = () => { const r = rates.find(x => x.key === pick); if (!r) return; setAdds([...adds, { bookId: r.bookId, bookRevision: r.bookRevision, sourceLine: r.sourceLine, quantity: quantity.trim() }]); setPick(""); setQuantity(""); };
  const create = () => run(() => addScenario(library, { name, kind, reason, source, adds, omits }), `Scenario ${name} added.`, () => { setName(""); setReason(""); setSource(""); setAdds([]); setOmits([]); });
  return <div className="price-review" aria-label="Tender alternates and scenarios">
    <h3>Tender alternates and scenarios</h3>
    <p className="price-help">Each scenario adds or omits lines and is run through the same estimate (escalation, conversion, discount, contingency, margin, tax once). It is compared with the base and never changes the base worksheet. Only an accepted scenario moves the accepted total, and every accepted scenario is applied together through that one estimate. A decision is made once.</p>
    {comparison && <dl className="price-facts" data-accepted-count={comparison.accepted.count}>
      {comparison.accepted.rows.map(r => <div key={r.key} data-accepted-row={r.currency}><dt>Base {r.currency}</dt><dd>{r.base}</dd><dt>Accepted total {r.currency}</dt><dd><strong>{r.scenario}</strong> ({r.delta})</dd></div>)}
    </dl>}
    {comparison?.scenarios.map(({ scenario, status, rows, problem }) => <article key={scenario.id} className="price-book-card" data-scenario-status={status} data-scenario={scenario.name}>
      <h3>{scenario.name} ({scenario.kind}, {status})</h3>
      <p className="price-help">{scenario.reason} | source: {scenario.source}{scenario.decision ? ` | ${scenario.decision.decision} by ${scenario.decision.decidedBy} (${scenario.decision.source})` : ""}</p>
      <p className="price-help">{scenario.adds.map(a => `Adds ${a.quantity} x ${describe(a)}`).concat(scenario.omits.map(id => `Omits ${lineName(id)}`)).join(" | ")}</p>
      {problem && <p role="status">{problem}</p>}
      {rows.map(r => <p key={r.key} data-scenario-row={r.currency}>Base {r.currency} {r.base} | with this scenario <strong>{r.scenario}</strong> | change {r.delta}</p>)}
      {!scenario.decision && <div className="price-actions">
        <label>Decided by<input aria-label={`Decided by for ${scenario.name}`} value={decidedBy} onChange={e => setDecidedBy(e.target.value)} /></label>
        <label>Decision source<input aria-label={`Decision source for ${scenario.name}`} value={decisionSource} onChange={e => setDecisionSource(e.target.value)} /></label>
        {(["accepted", "rejected"] as const).map(decision => <button key={decision} className="pill" disabled={disabled || !decidedBy || !decisionSource}
          onClick={() => run(() => decideScenario(library, scenario.id, { decision, decidedBy, source: decisionSource }), `${scenario.name} ${decision}.`, () => setDecisionSource(""))}>{decision === "accepted" ? "Accept" : "Reject"} {scenario.name}</button>)}
        <button className="pill" disabled={disabled} aria-label={`Remove ${scenario.name}`} onClick={() => run(() => removeScenario(library, scenario.id), `${scenario.name} removed.`)}>Remove</button>
      </div>}
    </article>)}
    {!comparison?.scenarios.length && <p className="price-help">No scenarios yet. The accepted total is the base.</p>}
    <h3>Add a scenario</h3>
    <div className="price-actions">
      <label>Name<input aria-label="Scenario name" value={name} maxLength={120} onChange={e => setName(e.target.value)} /></label>
      <label>Kind<select aria-label="Scenario kind" value={kind} onChange={e => setKind(e.target.value as "alternate" | "option")}><option value="option">Option (extra)</option><option value="alternate">Alternate (substitute)</option></select></label>
      <label>Reason<input aria-label="Scenario reason" value={reason} onChange={e => setReason(e.target.value)} /></label>
      <label>Source<input aria-label="Scenario source" value={source} onChange={e => setSource(e.target.value)} /></label>
    </div>
    <div className="price-actions">
      <label>Add a rate<select aria-label="Scenario rate" value={pick} onChange={e => setPick(e.target.value)}><option value="">Choose a rate</option>{rates.map(r => <option key={r.key} value={r.key}>{r.text}</option>)}</select></label>
      <label>Quantity<input aria-label="Scenario quantity" inputMode="decimal" value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
      <button className="pill" disabled={disabled || !pick || !quantity} onClick={addDraft}>Add line to scenario</button>
    </div>
    {adds.map((a, i) => <p key={i} className="price-help" data-draft-add>Adds {a.quantity} x {describe(a)}</p>)}
    <fieldset><legend>Omit base lines</legend>{library.worksheet.map(line => <label key={line.id}><input type="checkbox" aria-label={`Omit ${lineName(line.id)}`} checked={omits.includes(line.id)}
      onChange={e => setOmits(e.target.checked ? [...omits, line.id] : omits.filter(id => id !== line.id))} /> {lineName(line.id)}</label>)}</fieldset>
    <div className="price-actions"><button className="pill primary" disabled={disabled || !name || !reason || !source || (!adds.length && !omits.length)} onClick={create}>Add scenario</button></div>
    {error && <p role="alert">{error}</p>}
  </div>;
}
