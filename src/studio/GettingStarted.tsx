import type { Pane } from "./store";
import { GETTING_STARTED_STEPS } from "./gettingStartedSteps";
import "./gettingStarted.css";

/**
 * Shown only while the project has no drawing. It names the order of work and where each step is, and says plainly that the
 * project starts empty: nothing on these screens is an example standing in for the person's own plan.
 */
export function GettingStarted({ onGo }: { onGo: (pane: Pane) => void }) {
  return (
    <section className="getting-started" aria-label="Getting started" data-conditional-hint="getting-started">
      <h3>How a job goes in X-Ray</h3>
      <p>This project starts empty. Nothing you see is an example: every quantity and price comes from your drawing and your supplier sheets.</p>
      <ol>
        {GETTING_STARTED_STEPS.map((step, index) => (
          <li key={step.id} data-current={index === 0 ? "true" : undefined}>
            <span className="getting-started-title">{step.title}</span>
            <span className="getting-started-detail">{step.detail}</span>
            {step.pane && <button type="button" className="pill" onClick={() => onGo(step.pane as Pane)}>Go there</button>}
          </li>
        ))}
      </ol>
      <p className="getting-started-note">No drawing yet? Supplier price sheets can be imported in <button type="button" className="getting-started-link" onClick={() => onGo("cost")}>Estimate</button> without one.</p>
    </section>
  );
}
