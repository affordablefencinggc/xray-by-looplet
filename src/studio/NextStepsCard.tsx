import { useState } from "react";
import type { Pane } from "./store";
import { NEXT_STEPS, readNextStepsHidden, writeNextStepsHidden } from "./nextSteps";
import "./nextSteps.css";

const browserStorage = (): Storage | undefined => { try { return typeof window === "undefined" ? undefined : window.localStorage; } catch { return undefined; } };

/** Shown on the Drawings screen once a drawing is open: says the drawing is in and offers the three next things. It can be hidden; a line where it was brings it back. */
export function NextSteps({ onGo }: { onGo: (pane: Pane) => void }) {
  const [hidden, setHidden] = useState(() => readNextStepsHidden(browserStorage()));
  const [saved, setSaved] = useState(true);
  const choose = (next: boolean) => { setSaved(writeNextStepsHidden(browserStorage(), next)); setHidden(next); };
  if (hidden) {
    return <p className="next-steps-hidden" data-testid="next-steps-hidden">
      <button type="button" className="next-steps-link" onClick={() => choose(false)}>Show what to do next</button>
      {!saved && <span> (this browser could not save the choice)</span>}
    </p>;
  }
  return <section className="next-steps" aria-label="What to do next" data-testid="next-steps">
    <div className="next-steps-head"><strong>Your drawing is in. What next?</strong>
      <button type="button" className="next-steps-link" onClick={() => choose(true)}>Hide</button></div>
    <ul>
      {NEXT_STEPS.map((step) => <li key={step.id}>
        <button type="button" className="pill next-steps-action" onClick={() => onGo(step.pane)}>{step.action}</button>
        <span>{step.detail}</span>
      </li>)}
    </ul>
  </section>;
}
