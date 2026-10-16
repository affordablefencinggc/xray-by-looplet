import { useState } from "react";
import {
  TIER_LABEL,
  displayUnit,
  groupByTrade,
  resolveEvidence,
  summarizeTakeoff,
  type EngineQuantity,
  type TakeoffView,
} from "./takeoffResult.ts";

/** The engine's source text usually already states the name and rate; never say it twice. */
function describeAllowance(a: { name: string; factor: number; source: string }): string {
  const rate = `${Math.round(a.factor * 1000) / 10}%`;
  const source = a.source.trim();
  if (source && source.toLowerCase().includes(a.name.toLowerCase()) && source.includes(rate)) return source;
  return source ? `${a.name} ${rate} (${source})` : `${a.name} ${rate}`;
}

function formatQty(qty: number, unit: string): string {
  return unit === "ea" ? String(Math.round(qty)) : qty.toFixed(2);
}

export type CadQuantitiesListProps = {
  view: TakeoffView;
  /** Ring these evidence ids on the sheet. */
  onShowEvidence: (label: string, evidenceIds: string[]) => void;
  /** Start with one quantity expanded (used by tests and deep links). */
  defaultOpenId?: string | null;
};

/**
 * What the deterministic engine read from the native CAD file: each quantity
 * with its confidence tier, how it was derived, the allowances and purchase
 * plan applied, and the evidence it rests on. Nothing here is computed or
 * re-derived in the browser.
 */
export function CadQuantitiesList({ view, onShowEvidence, defaultOpenId = null }: CadQuantitiesListProps) {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId);
  const summary = summarizeTakeoff(view);
  const flaggedChecks = view.checks.filter((check) => check.status !== "pass");

  return (
    <section className="cad-quantities" aria-label="Quantities read from the CAD drawing">
      <header className="cad-quantities-summary">
        <div><strong>{summary.quantities}</strong><span>quantities</span></div>
        <div><strong>{summary.byTier.reconciled}</strong><span>reconciled</span></div>
        <div><strong>{summary.byTier["single-source"]}</strong><span>single source</span></div>
        <div data-attention={summary.byTier["needs-human"] > 0 || undefined}>
          <strong>{summary.byTier["needs-human"]}</strong><span>need review</span>
        </div>
      </header>
      <p className="cad-quantities-note">
        Counted and measured by the engine from the original drawing, not from the sheet picture.
        {summary.checksFlagged > 0 ? ` ${summary.checksFlagged} check${summary.checksFlagged === 1 ? "" : "s"} flagged.` : ""}
      </p>

      {view.quantities.length === 0 && (
        <p className="cad-quantities-empty">No trade pack recognised quantities in this drawing.</p>
      )}

      {groupByTrade(view.quantities).map((group) => (
        <section key={group.trade} className="cad-quantity-group" aria-label={group.trade}>
          <h3>{group.trade}</h3>
          <ul>
            {group.items.map((quantity) => (
              <QuantityRow
                key={quantity.id}
                quantity={quantity}
                open={openId === quantity.id}
                evidenceCount={resolveEvidence(view, quantity.evidence).length}
                onToggle={() => setOpenId(openId === quantity.id ? null : quantity.id)}
                onShow={() => onShowEvidence(quantity.item, quantity.evidence)}
              />
            ))}
          </ul>
        </section>
      ))}

      {view.checks.length > 0 && (
        <section className="cad-quantity-group" aria-label="Engine checks">
          <h3>Checks</h3>
          <ul>
            {[...flaggedChecks, ...view.checks.filter((check) => check.status === "pass")].map((check) => (
              <li key={check.id} className="cad-check" data-status={check.status === "pass" ? "pass" : "flag"}>
                <div>
                  <strong>{check.status === "pass" ? "Pass" : "Flag"} · {check.kind}</strong>
                  {resolveEvidence(view, check.evidence).length > 0 && (
                    <button type="button" className="pill" onClick={() => onShowEvidence(check.kind, check.evidence)}>Show</button>
                  )}
                </div>
                <p>{check.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {view.review.length > 0 && (
        <section className="cad-quantity-group" aria-label="Needs review">
          <h3>Needs review · {view.review.length}</h3>
          <ul>
            {view.review.map((item, index) => (
              <li key={`${item.ref}-${index}`} className="cad-check" data-status="flag">
                <p>{item.reason}</p>
                {item.ref && <code>{item.ref}</code>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

function QuantityRow({
  quantity,
  open,
  evidenceCount,
  onToggle,
  onShow,
}: {
  quantity: EngineQuantity;
  open: boolean;
  evidenceCount: number;
  onToggle: () => void;
  onShow: () => void;
}) {
  const unit = displayUnit(quantity.unit);
  return (
    <li className="cad-quantity-row" data-open={open || undefined}>
      <button type="button" className="cad-quantity-head" aria-expanded={open} onClick={onToggle}>
        <span>
          <strong>{quantity.item}</strong>
          <span className="cad-tier" data-tier={quantity.tier}>{TIER_LABEL[quantity.tier]}</span>
        </span>
        <span className="cad-quantity-value">
          {formatQty(quantity.qty, quantity.unit)} {unit}
          {quantity.orderQty !== null && (
            <small>order {formatQty(quantity.orderQty, quantity.unit)} {unit}</small>
          )}
        </span>
      </button>
      {open && (
        <div className="cad-quantity-detail">
          {quantity.formula && <p><span>How</span><code>{quantity.formula}</code></p>}
          {quantity.notes && <p className="cad-quantity-notes">{quantity.notes}</p>}
          {quantity.allowances.length > 0 && (
            <p className="cad-quantity-notes">
              Allowances: {quantity.allowances.map(describeAllowance).join("; ")}
            </p>
          )}
          {quantity.purchase.length > 0 && (
            <ul className="cad-purchase">
              {quantity.purchase.map((line, index) => (
                <li key={index}>
                  Buy {line.count} × {line.stockLengthM} m = {line.orderedM} m, {line.offcutM} m offcut
                </li>
              ))}
            </ul>
          )}
          {evidenceCount > 0 ? (
            <button type="button" className="pill" onClick={onShow}>
              Show {evidenceCount} {evidenceCount === 1 ? "place" : "places"} on the sheet
            </button>
          ) : (
            <p className="cad-quantity-notes">No place on the sheet is cited for this figure (it comes from a table or a rule).</p>
          )}
        </div>
      )}
    </li>
  );
}
